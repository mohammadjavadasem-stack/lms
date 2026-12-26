import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'crypto';
import { MediasoupService } from './mediasoup.service';
import { RecorderService } from './recorder.service';
import { PrismaService } from '../../prisma/prisma.service';

interface SocketUser {
  userId: string;
  role: 'ADMIN' | 'TEACHER' | 'STUDENT';
  fullName: string;
}

interface RoomSettings {
  allowStudentMic: boolean;
  allowStudentCam: boolean;
  allowStudentScreenShare: boolean;
  whiteboardEnabled: boolean;
  isRecording: boolean;
}

@WebSocketGateway({
  namespace: '/classroom',
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  },
})
export class WebRtcGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;

  private roomPermissions = new Map<
    string,
    Map<string, { canSpeak: boolean; canShowVideo: boolean }>
  >();

  private roomRaisedHands = new Map<string, Set<string>>();
  private roomSettings = new Map<string, RoomSettings>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly mediasoup: MediasoupService,
    private readonly recorder: RecorderService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token;
      if (!token) throw new Error('Missing JWT token');
      const payload = await this.jwtService.verifyAsync(token);
      client.data.user = {
        userId: payload.sub,
        role: payload.role,
        fullName: payload.fullName,
      } as SocketUser;
    } catch {
      client.emit('error', { message: 'احراز هویت نامعتبر است' });
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: Socket) {
    const { sessionId, user } = client.data;
    if (!sessionId || !user) return;

    this.mediasoup.cleanupPeer(sessionId, client.id);
    this.roomRaisedHands.get(sessionId)?.delete(user.userId);
    client.to(sessionId).emit('peerLeft', { userId: user.userId });

    await this.prisma.sessionParticipant.updateMany({
      where: { sessionId, userId: user.userId },
      data: { leftAt: new Date() },
    });
  }

  @SubscribeMessage('joinRoom')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { sessionId: string },
  ) {
    const user: SocketUser = client.data.user;
    if (!user) return { error: 'کاربر احراز هویت نشده است' };

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sessionId },
      include: { class: { include: { teacher: true } } },
    });

    if (!session || session.status !== 'LIVE') {
      return { error: 'این جلسه در حال حاضر فعال نیست' };
    }

    const isClassTeacher =
      user.role === 'ADMIN' || session.class.teacher.userId === user.userId;

    if (!isClassTeacher && user.role === 'STUDENT') {
      const enrolled = await this.prisma.enrollment.findFirst({
        where: { classId: session.classId, student: { userId: user.userId } },
      });
      if (!enrolled) return { error: 'شما در این کلاس ثبت‌نام نکرده‌اید' };
    }

    const router = await this.mediasoup.getOrCreateRouter(session.id);

    if (!this.roomSettings.has(session.id)) {
      this.roomSettings.set(session.id, {
        allowStudentMic: session.defaultMicAllowed,
        allowStudentCam: session.defaultCamAllowed,
        allowStudentScreenShare: false,
        whiteboardEnabled: false,
        isRecording: session.autoRecord,
      });
    }
    const settings = this.roomSettings.get(session.id)!;

    const initialPerm = {
      canSpeak: isClassTeacher ? true : settings.allowStudentMic,
      canShowVideo: isClassTeacher ? true : settings.allowStudentCam,
    };

    if (!this.roomPermissions.has(session.id)) {
      this.roomPermissions.set(session.id, new Map());
    }
    this.roomPermissions.get(session.id)!.set(user.userId, initialPerm);

    await this.prisma.sessionParticipant.upsert({
      where: { sessionId_userId: { sessionId: session.id, userId: user.userId } },
      update: { leftAt: null, ...initialPerm },
      create: { sessionId: session.id, userId: user.userId, ...initialPerm },
    });

    client.data.sessionId = session.id;
    client.data.isClassTeacher = isClassTeacher;
    await client.join(session.id);

    client.to(session.id).emit('peerJoined', {
      userId: user.userId,
      fullName: user.fullName,
      role: user.role,
      permissions: initialPerm,
    });

    const activeParticipants = await this.prisma.sessionParticipant.findMany({
      where: { sessionId: session.id, leftAt: null },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            role: { select: { name: true } },
          },
        },
      },
    });

    const raisedSet = this.roomRaisedHands.get(session.id) || new Set<string>();

    return {
      classId: session.classId,
      rtpCapabilities: router.rtpCapabilities,
      permissions: initialPerm,
      roomSettings: settings,
      existingProducers: this.mediasoup.getRoomProducers(session.id, client.id),
      existingParticipants: activeParticipants.map((p) => ({
        userId: p.user.id,
        fullName: `${p.user.firstName} ${p.user.lastName}`,
        role: p.user.role.name,
        permissions: { canSpeak: p.canSpeak, canShowVideo: p.canShowVideo },
        handRaised: raisedSet.has(p.user.id),
      })),
    };
  }

  @SubscribeMessage('createTransport')
  async handleCreateTransport(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { direction: 'send' | 'recv' },
  ) {
    return this.mediasoup.createWebRtcTransport(
      client.data.sessionId,
      client.id,
      payload.direction,
    );
  }

  @SubscribeMessage('connectTransport')
  async handleConnectTransport(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { transportId: string; dtlsParameters: any },
  ) {
    await this.mediasoup.connectTransport(
      client.data.sessionId,
      client.id,
      payload.transportId,
      payload.dtlsParameters,
    );
    return { connected: true };
  }

  @SubscribeMessage('produce')
  async handleProduce(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      transportId: string;
      kind: 'audio' | 'video';
      rtpParameters: any;
      appData: { source: 'mic' | 'webcam' | 'screen' };
    },
  ) {
    const { sessionId, user, isClassTeacher } = client.data;
    const perm = this.roomPermissions.get(sessionId)?.get(user.userId);

    if (!isClassTeacher) {
      const settings = this.roomSettings.get(sessionId);
      if (payload.appData.source === 'screen' && !settings?.allowStudentScreenShare) {
        return { error: 'اشتراک صفحه برای دانش‌آموزان توسط معلم غیرفعال است' };
      }
      if (payload.kind === 'audio' && !perm?.canSpeak) {
        return { error: 'دسترسی میکروفن شما توسط معلم غیرفعال است' };
      }
      if (payload.kind === 'video' && payload.appData.source === 'webcam' && !perm?.canShowVideo) {
        return { error: 'دسترسی دوربین شما توسط معلم غیرفعال است' };
      }
    }

    const producer = await this.mediasoup.produce(
      sessionId,
      client.id,
      payload.transportId,
      payload.kind,
      payload.rtpParameters,
      { ...payload.appData, userId: user.userId, fullName: user.fullName, role: user.role },
    );

    const settings = this.roomSettings.get(sessionId);
    if (isClassTeacher && settings?.isRecording !== false) {
      await this.recorder.attachTeacherProducer(sessionId, producer);
    }

    client.to(sessionId).emit('newProducer', {
      producerId: producer.id,
      kind: producer.kind,
      appData: producer.appData,
    });

    return { producerId: producer.id };
  }

  @SubscribeMessage('closeProducer')
  handleCloseProducer(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { producerId: string },
  ) {
    const { sessionId } = client.data;
    if (!sessionId || !payload?.producerId) return { ok: false };

    const closed = this.mediasoup.closeProducer(sessionId, client.id, payload.producerId);
    if (closed) {
      this.server.to(sessionId).emit('producerClosed', { producerId: payload.producerId });
    }
    return { ok: closed };
  }

  @SubscribeMessage('consume')
  async handleConsume(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { transportId: string; producerId: string; rtpCapabilities: any },
  ) {
    return this.mediasoup.consume(
      client.data.sessionId,
      client.id,
      payload.transportId,
      payload.producerId,
      payload.rtpCapabilities,
    );
  }

  @SubscribeMessage('setStudentMediaPermission')
  async handleSetPermission(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { targetUserId: string; canSpeak?: boolean; canShowVideo?: boolean },
  ) {
    if (!client.data.isClassTeacher) {
      return { error: 'فقط معلم کلاس مجاز به تغییر دسترسی‌ها است' };
    }

    const sessionId: string = client.data.sessionId;
    const roomMap = this.roomPermissions.get(sessionId);
    const current = roomMap?.get(payload.targetUserId) ?? {
      canSpeak: false,
      canShowVideo: false,
    };

    const updated = {
      canSpeak: payload.canSpeak ?? current.canSpeak,
      canShowVideo: payload.canShowVideo ?? current.canShowVideo,
    };
    roomMap?.set(payload.targetUserId, updated);

    await this.prisma.sessionParticipant.updateMany({
      where: { sessionId, userId: payload.targetUserId },
      data: updated,
    });

    if (!updated.canSpeak) {
      const closedIds = this.mediasoup.closeUserProducersByKind(
        sessionId,
        payload.targetUserId,
        'audio',
      );
      closedIds.forEach((id) => this.server.to(sessionId).emit('producerClosed', { producerId: id }));
    }
    if (!updated.canShowVideo) {
      const closedIds = this.mediasoup.closeUserProducersByKind(
        sessionId,
        payload.targetUserId,
        'video',
        'webcam',
      );
      closedIds.forEach((id) => this.server.to(sessionId).emit('producerClosed', { producerId: id }));
    }

    this.server.to(sessionId).emit('permissionUpdated', {
      userId: payload.targetUserId,
      permissions: updated,
    });

    return { ok: true, permissions: updated };
  }

  @SubscribeMessage('updateRoomSettings')
  async handleUpdateRoomSettings(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: Partial<RoomSettings>,
  ) {
    if (!client.data.isClassTeacher) {
      return { error: 'فقط معلم کلاس مجاز به تغییر تنظیمات اتاق است' };
    }

    const sessionId: string = client.data.sessionId;
    const prev = this.roomSettings.get(sessionId) || {
      allowStudentMic: false,
      allowStudentCam: false,
      allowStudentScreenShare: false,
      whiteboardEnabled: false,
      isRecording: false,
    };

    const next: RoomSettings = {
      allowStudentMic: payload.allowStudentMic ?? prev.allowStudentMic,
      allowStudentCam: payload.allowStudentCam ?? prev.allowStudentCam,
      allowStudentScreenShare: payload.allowStudentScreenShare ?? prev.allowStudentScreenShare,
      whiteboardEnabled: payload.whiteboardEnabled ?? prev.whiteboardEnabled,
      isRecording: payload.isRecording ?? prev.isRecording,
    };
    this.roomSettings.set(sessionId, next);

    if (payload.allowStudentMic !== undefined || payload.allowStudentCam !== undefined) {
      await this.prisma.session.update({
        where: { id: sessionId },
        data: {
          defaultMicAllowed: next.allowStudentMic,
          defaultCamAllowed: next.allowStudentCam,
        },
      });

      const roomMap = this.roomPermissions.get(sessionId);
      if (roomMap) {
        const studentParticipants = await this.prisma.sessionParticipant.findMany({
          where: { sessionId, leftAt: null, user: { role: { name: 'STUDENT' } } },
          select: { userId: true },
        });
        const studentIds = new Set(studentParticipants.map((p) => p.userId));
        for (const [uid, perm] of roomMap.entries()) {
          if (!studentIds.has(uid)) continue;
          const updated = {
            canSpeak: payload.allowStudentMic ?? perm.canSpeak,
            canShowVideo: payload.allowStudentCam ?? perm.canShowVideo,
          };
          roomMap.set(uid, updated);
          this.server.to(sessionId).emit('permissionUpdated', {
            userId: uid,
            permissions: updated,
          });
        }
      }

      if (payload.allowStudentMic === false) {
        const closed = this.mediasoup.closeAllStudentProducersBySource(sessionId, 'mic');
        closed.forEach((id) => this.server.to(sessionId).emit('producerClosed', { producerId: id }));
      }
      if (payload.allowStudentCam === false) {
        const closed = this.mediasoup.closeAllStudentProducersBySource(sessionId, 'webcam');
        closed.forEach((id) => this.server.to(sessionId).emit('producerClosed', { producerId: id }));
      }
    }

    if (payload.allowStudentScreenShare === false) {
      const closed = this.mediasoup.closeAllStudentProducersBySource(sessionId, 'screen');
      closed.forEach((id) => this.server.to(sessionId).emit('producerClosed', { producerId: id }));
    }

    if (payload.isRecording !== undefined && payload.isRecording !== prev.isRecording) {
      await this.prisma.session.update({
        where: { id: sessionId },
        data: { autoRecord: next.isRecording },
      });
      if (!next.isRecording) {
        await this.recorder.stopAndEnqueueRecording(sessionId).catch(() => undefined);
      }
    }

    this.server.to(sessionId).emit('roomSettingsUpdated', next);
    return { ok: true, roomSettings: next };
  }

  @SubscribeMessage('whiteboardDraw')
  handleWhiteboardDraw(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: any,
  ) {
    const { sessionId } = client.data;
    if (!sessionId) return;
    client.to(sessionId).emit('whiteboardDraw', payload);
  }

  @SubscribeMessage('whiteboardClear')
  handleWhiteboardClear(@ConnectedSocket() client: Socket) {
    if (!client.data.isClassTeacher) return;
    const { sessionId } = client.data;
    if (!sessionId) return;
    this.server.to(sessionId).emit('whiteboardClear');
  }

  @SubscribeMessage('sendReaction')
  handleSendReaction(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { emoji: string },
  ) {
    const { sessionId, user } = client.data;
    if (!sessionId || !user) return;
    const allowed = new Set(['😂', '👍', '❤️', '👏', '🌸', '🎉', '🤔', '🔥']);
    const emoji = allowed.has(payload?.emoji) ? payload.emoji : '👍';

    this.server.to(sessionId).emit('reactionReceived', {
      id: crypto.randomUUID(),
      userId: user.userId,
      fullName: user.fullName,
      emoji,
    });
  }

  @SubscribeMessage('fileShared')
  handleFileShared(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { fileName: string },
  ) {
    if (!client.data.isClassTeacher) return;
    const { sessionId, user } = client.data;
    if (!sessionId) return;
    const safeName = String(payload?.fileName || 'فایل جدید').slice(0, 120);
    this.server.to(sessionId).emit('chatMessage', {
      id: crypto.randomUUID(),
      userId: user.userId,
      fullName: user.fullName,
      role: user.role,
      text: `📎 فایل جدید بارگذاری شد: ${safeName}`,
      timestamp: new Date().toISOString(),
    });
  }

  @SubscribeMessage('toggleHandRaise')
  handleToggleHandRaise(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { raised: boolean },
  ) {
    const { sessionId, user } = client.data;
    if (!sessionId || !user) return { error: 'نشست نامعتبر است' };

    if (!this.roomRaisedHands.has(sessionId)) {
      this.roomRaisedHands.set(sessionId, new Set());
    }
    const raisedSet = this.roomRaisedHands.get(sessionId)!;
    const raised = Boolean(payload?.raised);
    if (raised) raisedSet.add(user.userId);
    else raisedSet.delete(user.userId);

    this.server.to(sessionId).emit('handRaiseUpdated', {
      userId: user.userId,
      fullName: user.fullName,
      raised,
    });

    return { ok: true, raised };
  }

  @SubscribeMessage('lowerStudentHand')
  handleLowerStudentHand(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { targetUserId: string },
  ) {
    if (!client.data.isClassTeacher) {
      return { error: 'فقط معلم کلاس مجاز است' };
    }
    const sessionId: string = client.data.sessionId;
    this.roomRaisedHands.get(sessionId)?.delete(payload.targetUserId);

    this.server.to(sessionId).emit('handRaiseUpdated', {
      userId: payload.targetUserId,
      raised: false,
    });
    return { ok: true };
  }

  @SubscribeMessage('sendChatMessage')
  handleChat(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { text: string },
  ) {
    const cleanText = payload.text?.trim().slice(0, 1000);
    if (!cleanText || !client.data.sessionId) return;

    this.server.to(client.data.sessionId).emit('chatMessage', {
      id: crypto.randomUUID(),
      userId: client.data.user.userId,
      fullName: client.data.user.fullName,
      role: client.data.user.role,
      text: cleanText,
      timestamp: new Date().toISOString(),
    });
  }
}
