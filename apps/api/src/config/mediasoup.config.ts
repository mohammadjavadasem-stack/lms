import { types as mediasoupTypes } from 'mediasoup';
import * as os from 'os';

export const mediasoupConfig = {
  numWorkers: Math.min(os.cpus().length, Number(process.env.MEDIASOUP_WORKERS || 2)),
  worker: {
    rtcMinPort: Number(process.env.MEDIASOUP_MIN_PORT || 40000),
    rtcMaxPort: Number(process.env.MEDIASOUP_MAX_PORT || 40100),
    logLevel: (process.env.NODE_ENV === 'production' ? 'warn' : 'debug') as mediasoupTypes.WorkerLogLevel,
    logTags: ['info', 'ice', 'dtls', 'rtp', 'srtp', 'rtcp'] as mediasoupTypes.WorkerLogTag[],
  },
  router: {
    mediaCodecs: [
      {
        kind: 'audio',
        mimeType: 'audio/opus',
        clockRate: 48000,
        channels: 2,
      },
      {
        kind: 'video',
        mimeType: 'video/VP8',
        clockRate: 90000,
        parameters: { 'x-google-start-bitrate': 1000 },
      },
      {
        kind: 'video',
        mimeType: 'video/H264',
        clockRate: 90000,
        parameters: {
          'packetization-mode': 1,
          'profile-level-id': '42e01f',
          'level-asymmetry-allowed': 1,
          'x-google-start-bitrate': 1000,
        },
      },
    ] as mediasoupTypes.RtpCodecCapability[],
  },
  webRtcTransport: {
    listenInfos: [
      {
        protocol: 'udp' as const,
        ip: '0.0.0.0',
        announcedAddress: process.env.MEDIASOUP_ANNOUNCED_IP || '127.0.0.1',
      },
      {
        protocol: 'tcp' as const,
        ip: '0.0.0.0',
        announcedAddress: process.env.MEDIASOUP_ANNOUNCED_IP || '127.0.0.1',
      },
    ],
    initialAvailableOutgoingBitrate: 1_200_000,
    maxIncomingBitrate: 2_500_000,
    enableUdp: true,
    enableTcp: true,
    preferUdp: true,
  },
};
