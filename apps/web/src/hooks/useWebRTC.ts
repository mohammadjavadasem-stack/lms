'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import * as mediasoupClient from 'mediasoup-client';
import { apiClient } from '@/lib/api-client';
import {
  ClassroomParticipant,
  ClassroomStream,
  MediaPermissions,
} from '@/stores/classroom.store';

export interface RoomSettings {
  allowStudentMic: boolean;
  allowStudentCam: boolean;
  allowStudentScreenShare: boolean;
  whiteboardEnabled: boolean;
  isRecording: boolean;
}

export function useWebRTC(sessionId: string, accessToken: string) {
  const deviceRef = useRef<mediasoupClient.Device | null>(null);
  const sendTransportRef = useRef<mediasoupClient.types.Transport | null>(null);
  const recvTransportRef = useRef<mediasoupClient.types.Transport | null>(null);

  const [socket, setSocket] = useState<Socket | null>(null);
  const [classId, setClassId] = useState<string>('');
  const [permissions, setPermissions] = useState<MediaPermissions>({
    canSpeak: false,
    canShowVideo: false,
  });
  const [roomSettings, setRoomSettings] = useState<RoomSettings>({
    allowStudentMic: false,
    allowStudentCam: false,
    allowStudentScreenShare: false,
    whiteboardEnabled: false,
    isRecording: true,
  });
  const [existingParticipants, setExistingParticipants] = useState<ClassroomParticipant[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<ClassroomStream[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const consumeProducer = useCallback(
    async (activeSocket: Socket, producerId: string, appData: any) => {
      const device = deviceRef.current;
      const recvTransport = recvTransportRef.current;
      if (!device || !recvTransport) return;

      const data: any = await activeSocket.emitWithAck('consume', {
        transportId: recvTransport.id,
        producerId,
        rtpCapabilities: device.rtpCapabilities,
      });

      const consumer = await recvTransport.consume({
        id: data.id,
        producerId: data.producerId,
        kind: data.kind,
        rtpParameters: data.rtpParameters,
      });

      // بهینه‌سازی بافر مرورگر برای کمترین تاخیر صدا
      if ('contentHint' in consumer.track) {
        consumer.track.contentHint = consumer.kind === 'audio' ? 'speech' : 'motion';
      }

      consumer.track.onended = () => {
        setRemoteStreams((prev) => prev.filter((s) => s.producerId !== producerId));
      };

      const stream = new MediaStream([consumer.track]);
      setRemoteStreams((prev) => [
        ...prev.filter(
          (s) =>
            s.producerId !== producerId &&
            !(s.userId === appData.userId && s.source === appData.source),
        ),
        {
          producerId,
          userId: appData.userId,
          fullName: appData.fullName,
          role: appData.role,
          source: appData.source,
          stream,
        },
      ]);
    },
    [],
  );

  useEffect(() => {
    if (!sessionId || !accessToken) return;
    let mounted = true;
    let activeSocket: Socket | null = null;

    async function initClassroom() {
      try {
        const { data: iceRes } = await apiClient.get('/webrtc/ice-servers');
        const iceServers = iceRes.data;
        if (!mounted) return;

        const wsBase = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';
        activeSocket = io(`${wsBase}/classroom`, {
          auth: { token: accessToken },
          transports: ['websocket'],
        });
        setSocket(activeSocket);

        activeSocket.on('connect', async () => {
          if (!activeSocket || !mounted) return;
          const joinRes = await activeSocket.emitWithAck('joinRoom', { sessionId });
          if (joinRes.error) {
            setJoinError(joinRes.error);
            return;
          }
          if (!mounted) return;

          if (joinRes.classId) {
            setClassId(joinRes.classId);
          }
          setPermissions(joinRes.permissions);
          if (joinRes.roomSettings) {
            setRoomSettings(joinRes.roomSettings);
          }
          if (Array.isArray(joinRes.existingParticipants)) {
            setExistingParticipants(joinRes.existingParticipants);
          }

          const device = new mediasoupClient.Device();
          await device.load({ routerRtpCapabilities: joinRes.rtpCapabilities });
          deviceRef.current = device;

          const recvParams = await activeSocket.emitWithAck('createTransport', {
            direction: 'recv',
          });
          const recvTransport = device.createRecvTransport({ ...recvParams, iceServers });
          recvTransport.on('connect', ({ dtlsParameters }, callback, errback) => {
            activeSocket!
              .emitWithAck('connectTransport', {
                transportId: recvTransport.id,
                dtlsParameters,
              })
              .then(() => callback())
              .catch(errback);
          });
          recvTransportRef.current = recvTransport;

          const sendParams = await activeSocket.emitWithAck('createTransport', {
            direction: 'send',
          });
          const sendTransport = device.createSendTransport({ ...sendParams, iceServers });
          sendTransport.on('connect', ({ dtlsParameters }, callback, errback) => {
            activeSocket!
              .emitWithAck('connectTransport', {
                transportId: sendTransport.id,
                dtlsParameters,
              })
              .then(() => callback())
              .catch(errback);
          });
          sendTransport.on('produce', ({ kind, rtpParameters, appData }, callback, errback) => {
            activeSocket!
              .emitWithAck('produce', {
                transportId: sendTransport.id,
                kind,
                rtpParameters,
                appData,
              })
              .then((res) => {
                if (res.error) errback(new Error(res.error));
                else callback({ id: res.producerId });
              })
              .catch(errback);
          });
          sendTransportRef.current = sendTransport;

          for (const prod of joinRes.existingProducers || []) {
            await consumeProducer(activeSocket, prod.producerId, prod.appData);
          }

          setIsConnected(true);
        });

        activeSocket.on('newProducer', ({ producerId, appData }) => {
          if (activeSocket) {
            void consumeProducer(activeSocket, producerId, appData);
          }
        });

        activeSocket.on('producerClosed', ({ producerId }) => {
          setRemoteStreams((prev) => prev.filter((s) => s.producerId !== producerId));
        });

        activeSocket.on('disconnect', () => {
          setIsConnected(false);
        });
      } catch (err: any) {
        if (mounted) setJoinError(err?.message || 'خطا در اتصال به کلاس زنده');
      }
    }

    initClassroom();

    return () => {
      mounted = false;
      sendTransportRef.current?.close();
      recvTransportRef.current?.close();
      activeSocket?.disconnect();
    };
  }, [sessionId, accessToken, consumeProducer]);

  const publishMedia = async (source: 'mic' | 'webcam' | 'screen') => {
    const sendTransport = sendTransportRef.current;
    if (!sendTransport) throw new Error('اتصال مدیا هنوز آماده نیست');

    const stream =
      source === 'screen'
        ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
        : await navigator.mediaDevices.getUserMedia({
            audio:
              source === 'mic'
                ? {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                  }
                : false,
            video:
              source === 'webcam'
                ? {
                    width: { ideal: 640 },
                    height: { ideal: 360 },
                    frameRate: { ideal: 15, max: 20 },
                  }
                : false,
          });

    const track =
      source === 'mic' ? stream.getAudioTracks()[0] : stream.getVideoTracks()[0];
    if ('contentHint' in track) {
      track.contentHint = source === 'mic' ? 'speech' : 'detail';
    }

    if (source === 'mic') {
      return sendTransport.produce({
        track,
        appData: { source },
        codecOptions: {
          opusDtx: true,
          opusFec: true,
          opusMaxPlaybackRate: 48000,
        },
      });
    }

    if (source === 'webcam') {
      return sendTransport.produce({
        track,
        appData: { source },
        encodings: [{ maxBitrate: 450_000 }],
      });
    }

    return sendTransport.produce({ track, appData: { source } });
  };

  return {
    isConnected,
    joinError,
    classId,
    permissions,
    roomSettings,
    existingParticipants,
    remoteStreams,
    publishMedia,
    socket,
  };
}
