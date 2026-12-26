import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import * as mediasoup from 'mediasoup';
import { types as mediasoupTypes } from 'mediasoup';
import { mediasoupConfig } from '../../config/mediasoup.config';

interface PeerState {
  socketId: string;
  transports: Map<string, mediasoupTypes.WebRtcTransport>;
  producers: Map<string, mediasoupTypes.Producer>;
  consumers: Map<string, mediasoupTypes.Consumer>;
}

interface RoomState {
  sessionId: string;
  router: mediasoupTypes.Router;
  peers: Map<string, PeerState>;
}

@Injectable()
export class MediasoupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MediasoupService.name);
  private workers: mediasoupTypes.Worker[] = [];
  private nextWorkerIdx = 0;
  private rooms = new Map<string, RoomState>();

  async onModuleInit() {
    await this.createWorkers();
  }

  async onModuleDestroy() {
    for (const sessionId of this.rooms.keys()) {
      this.closeRoom(sessionId);
    }
    for (const worker of this.workers) {
      worker.close();
    }
    this.workers = [];
  }

  private async createWorkers() {
    const count = Math.max(1, mediasoupConfig.numWorkers);
    for (let i = 0; i < count; i++) {
      const worker = await this.spawnSingleWorker(i);
      this.workers.push(worker);
    }
    this.logger.log(`Mediasoup initialized with ${this.workers.length} worker(s).`);
  }

  private async spawnSingleWorker(index: number): Promise<mediasoupTypes.Worker> {
    const worker = await mediasoup.createWorker({
      rtcMinPort: mediasoupConfig.worker.rtcMinPort,
      rtcMaxPort: mediasoupConfig.worker.rtcMaxPort,
      logLevel: mediasoupConfig.worker.logLevel,
      logTags: mediasoupConfig.worker.logTags,
    });

    worker.on('died', (error) => {
      this.logger.error(`Mediasoup worker #${index} died: ${error.message}`);
      setTimeout(async () => {
        try {
          this.workers[index] = await this.spawnSingleWorker(index);
        } catch (err: any) {
          this.logger.error(`Worker respawn failed: ${err.message}`);
        }
      }, 2000);
    });

    return worker;
  }

  private getNextWorker(): mediasoupTypes.Worker {
    const worker = this.workers[this.nextWorkerIdx];
    this.nextWorkerIdx = (this.nextWorkerIdx + 1) % this.workers.length;
    return worker;
  }

  private getOrCreatePeer(room: RoomState, socketId: string): PeerState {
    let peer = room.peers.get(socketId);
    if (!peer) {
      peer = {
        socketId,
        transports: new Map(),
        producers: new Map(),
        consumers: new Map(),
      };
      room.peers.set(socketId, peer);
    }
    return peer;
  }

  async getOrCreateRouter(sessionId: string): Promise<mediasoupTypes.Router> {
    const existing = this.rooms.get(sessionId);
    if (existing) return existing.router;

    const worker = this.getNextWorker();
    const router = await worker.createRouter({
      mediaCodecs: mediasoupConfig.router.mediaCodecs,
    });
    this.rooms.set(sessionId, { sessionId, router, peers: new Map() });
    return router;
  }

  async createWebRtcTransport(sessionId: string, socketId: string, direction: 'send' | 'recv') {
    const room = this.rooms.get(sessionId);
    if (!room) throw new NotFoundException('اتاق کلاس یافت نشد');

    const transport = await room.router.createWebRtcTransport({
      listenInfos: mediasoupConfig.webRtcTransport.listenInfos,
      enableUdp: mediasoupConfig.webRtcTransport.enableUdp,
      enableTcp: mediasoupConfig.webRtcTransport.enableTcp,
      preferUdp: mediasoupConfig.webRtcTransport.preferUdp,
      initialAvailableOutgoingBitrate:
        mediasoupConfig.webRtcTransport.initialAvailableOutgoingBitrate,
      appData: { direction, socketId },
    });

    if (direction === 'send' && mediasoupConfig.webRtcTransport.maxIncomingBitrate) {
      await transport.setMaxIncomingBitrate(mediasoupConfig.webRtcTransport.maxIncomingBitrate);
    }

    transport.on('dtlsstatechange', (dtlsState) => {
      if (dtlsState === 'closed' || dtlsState === 'failed') transport.close();
    });

    const peer = this.getOrCreatePeer(room, socketId);
    peer.transports.set(transport.id, transport);
    transport.on('@close', () => peer.transports.delete(transport.id));

    return {
      id: transport.id,
      iceParameters: transport.iceParameters,
      iceCandidates: transport.iceCandidates,
      dtlsParameters: transport.dtlsParameters,
    };
  }

  async connectTransport(
    sessionId: string,
    socketId: string,
    transportId: string,
    dtlsParameters: mediasoupTypes.DtlsParameters,
  ): Promise<void> {
    const transport = this.rooms.get(sessionId)?.peers.get(socketId)?.transports.get(transportId);
    if (!transport) throw new NotFoundException('Transport یافت نشد');
    await transport.connect({ dtlsParameters });
  }

  async produce(
    sessionId: string,
    socketId: string,
    transportId: string,
    kind: mediasoupTypes.MediaKind,
    rtpParameters: mediasoupTypes.RtpParameters,
    appData: Record<string, any>,
  ): Promise<mediasoupTypes.Producer> {
    const peer = this.rooms.get(sessionId)?.peers.get(socketId);
    const transport = peer?.transports.get(transportId);
    if (!peer || !transport) throw new NotFoundException('Send Transport یافت نشد');

    const producer = await transport.produce({ kind, rtpParameters, appData });
    peer.producers.set(producer.id, producer);
    producer.on('transportclose', () => {
      producer.close();
      peer.producers.delete(producer.id);
    });
    return producer;
  }

  async consume(
    sessionId: string,
    socketId: string,
    transportId: string,
    producerId: string,
    rtpCapabilities: mediasoupTypes.RtpCapabilities,
  ) {
    const room = this.rooms.get(sessionId);
    const peer = room?.peers.get(socketId);
    const transport = peer?.transports.get(transportId);
    if (!room || !peer || !transport) throw new NotFoundException('Recv Transport یافت نشد');

    if (!room.router.canConsume({ producerId, rtpCapabilities })) {
      throw new BadRequestException('کدک این استریم پشتیبانی نمی‌شود');
    }

    const consumer = await transport.consume({
      producerId,
      rtpCapabilities,
      paused: false,
    });
    peer.consumers.set(consumer.id, consumer);

    if (consumer.kind === 'video') {
      await consumer.requestKeyFrame().catch(() => undefined);
    }

    consumer.on('transportclose', () => peer.consumers.delete(consumer.id));
    consumer.on('producerclose', () => {
      consumer.close();
      peer.consumers.delete(consumer.id);
    });

    return {
      id: consumer.id,
      producerId: consumer.producerId,
      kind: consumer.kind,
      rtpParameters: consumer.rtpParameters,
    };
  }

  getRoomProducers(sessionId: string, excludeSocketId: string) {
    const room = this.rooms.get(sessionId);
    if (!room) return [];

    const result: Array<{
      producerId: string;
      kind: mediasoupTypes.MediaKind;
      appData: Record<string, any>;
    }> = [];

    for (const [peerSocketId, peer] of room.peers.entries()) {
      if (peerSocketId === excludeSocketId) continue;
      for (const producer of peer.producers.values()) {
        if (!producer.closed) {
          result.push({
            producerId: producer.id,
            kind: producer.kind,
            appData: producer.appData,
          });
        }
      }
    }
    return result;
  }

  closeProducer(sessionId: string, socketId: string, producerId: string): boolean {
    const peer = this.rooms.get(sessionId)?.peers.get(socketId);
    const producer = peer?.producers.get(producerId);
    if (!peer || !producer) return false;
    producer.close();
    peer.producers.delete(producerId);
    return true;
  }

  closeUserProducersByKind(
    sessionId: string,
    targetUserId: string,
    kind: mediasoupTypes.MediaKind,
    source?: 'mic' | 'webcam' | 'screen',
  ): string[] {
    const room = this.rooms.get(sessionId);
    if (!room) return [];

    const closedIds: string[] = [];
    for (const peer of room.peers.values()) {
      for (const [producerId, producer] of peer.producers.entries()) {
        const sourceMatches = !source || producer.appData?.source === source;
        if (producer.appData?.userId === targetUserId && producer.kind === kind && sourceMatches) {
          producer.close();
          peer.producers.delete(producerId);
          closedIds.push(producerId);
        }
      }
    }
    return closedIds;
  }

  closeAllStudentProducersBySource(
    sessionId: string,
    source: 'mic' | 'webcam' | 'screen',
  ): string[] {
    const room = this.rooms.get(sessionId);
    if (!room) return [];

    const closedIds: string[] = [];
    for (const peer of room.peers.values()) {
      for (const [producerId, producer] of peer.producers.entries()) {
        if (producer.appData?.role === 'STUDENT' && producer.appData?.source === source) {
          producer.close();
          peer.producers.delete(producerId);
          closedIds.push(producerId);
        }
      }
    }
    return closedIds;
  }

  cleanupPeer(sessionId: string, socketId: string): void {
    const room = this.rooms.get(sessionId);
    const peer = room?.peers.get(socketId);
    if (!room || !peer) return;

    for (const transport of peer.transports.values()) transport.close();
    peer.transports.clear();
    peer.producers.clear();
    peer.consumers.clear();
    room.peers.delete(socketId);
  }

  closeRoom(sessionId: string): void {
    const room = this.rooms.get(sessionId);
    if (!room) return;
    room.router.close();
    room.peers.clear();
    this.rooms.delete(sessionId);
  }

  getMetrics() {
    let totalPeers = 0;
    let totalProducers = 0;
    let totalConsumers = 0;
    for (const room of this.rooms.values()) {
      totalPeers += room.peers.size;
      for (const peer of room.peers.values()) {
        totalProducers += peer.producers.size;
        totalConsumers += peer.consumers.size;
      }
    }
    return {
      workers: this.workers.length,
      activeRooms: this.rooms.size,
      totalPeers,
      totalProducers,
      totalConsumers,
    };
  }
}
