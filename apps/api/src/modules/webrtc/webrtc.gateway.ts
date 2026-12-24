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

    const initialPerm = {
      canSpeak: isClassTeacher ? true : session.defaultMicAllowed,
      canShowVideo: isClassTeacher ? true : session.defaultCamAllowed,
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

    return {
      rtpCapabilities: router.rtpCapabilities,
      permissions: initialPerm,
      existingProducers: this.mediasoup.getRoomProducers(session.id, client.id),
      existingParticipants: activeParticipants.map((p) => ({
        userId: p.user.id,
        fullName: `${p.user.firstName} ${p.user.lastName}`,
        role: p.user.role.name,
        permissions: { canSpeak: p.canSpeak, canShowVideo: p.canShowVideo },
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
      if (payload.appData.source === 'screen') {
        return { error: 'فقط معلم اجازه اشتراک صفحه دارد' };
      }
      if (payload.kind === 'audio' && !perm?.canSpeak) {
        return { error: 'دسترسی میکروفن شما توسط معلم غیرفعال است' };
      }
      if (payload.kind === 'video' && !perm?.canShowVideo) {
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

    if (isClassTeacher) {
      await this.recorder.attachTeacherProducer(sessionId, producer);
    }

    client.to(sessionId).emit('newProducer', {
      producerId: producer.id,
      kind: producer.kind,
      appData: producer.appData,
    });

    return { producerId: producer.id };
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
      );
      closedIds.forEach((id) => this.server.to(sessionId).emit('producerClosed', { producerId: id }));
    }

    this.server.to(sessionId).emit('permissionUpdated', {
      userId: payload.targetUserId,
      permissions: updated,
    });

    return { ok: true, permissions: updated };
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
