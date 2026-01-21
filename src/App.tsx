import { useEffect, useRef, useState } from 'react';
import io from 'socket.io-client';

const socket = io('https://video-chat-backend-7od8.onrender.com'); // This is fine

export default function App() {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const remoteIdRef = useRef<string | null>(null);

  const [roomId, setRoomId] = useState('');
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    const ready = async () => {

      if (!navigator.mediaDevices?.getUserMedia) {
        console.error("getUserMedia unsupported on this origin or browser");
        return;
      }

      const localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (localVideoRef.current) localVideoRef.current.srcObject = localStream;
    }
    ready()

  }, [])


  const joinRoom = async () => {
    if (!roomId.trim()) {
      console.error("Invalid roomId");
      return;
    }

    // Check media
    if (!navigator.mediaDevices?.getUserMedia) {
      console.error("getUserMedia unsupported on this origin or browser");
      return;
    }

    const localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    if (localVideoRef.current) localVideoRef.current.srcObject = localStream;

    const peer = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });

    localStream.getTracks().forEach(track => peer.addTrack(track, localStream));

    peer.ontrack = (event) => {
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = event.streams[0];
    };

    peer.onicecandidate = (event) => {
      if (event.candidate && remoteIdRef.current) {
        socket.emit('ice-candidate', { roomId, candidate: event.candidate, to: remoteIdRef.current });
      }
    };
    pcRef.current = peer;

    socket.emit('join-room', roomId);
    setJoined(true);
  };

  const createOffer = async () => {
    const pc = pcRef.current;
    if (!pc || !remoteIdRef.current) return;

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    socket.emit('offer', { roomId, offer, to: remoteIdRef.current });
  };

  useEffect(() => {
    socket.on('user-joined', (id: string) => {
      remoteIdRef.current = id;
      createOffer();
    });

    socket.on('offer', async ({ offer, from }) => {
      remoteIdRef.current = from;
      const pc = pcRef.current;
      if (!pc) return;

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('answer', { roomId, answer, to: from });
    });

    socket.on('answer', async ({ answer }) => {
      const pc = pcRef.current;
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
    });

    socket.on('ice-candidate', async ({ candidate }) => {
      const pc = pcRef.current;
      if (!pc) return;
      await pc.addIceCandidate(candidate);
    });

    return () => {
      socket.off('user-joined');
      socket.off('offer');
      socket.off('answer');
      socket.off('ice-candidate');
    };
  }, [roomId]);

  return (
    <div>
      <h1>Simple Video Call</h1>

      {!joined && (
        <div>
          <input
            type="text"
            placeholder="Enter roomId"
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
          />
          <button onClick={joinRoom}>Join</button>
        </div>
      )}

      <div style={{ display: 'flex', gap: '20px', marginTop: '20px' }}>
        <div>
          <h3>Local</h3>
          <video ref={localVideoRef} autoPlay muted style={{ width: '300px' }} />
        </div>
        <div>
          <h3>Remote</h3>
          <video ref={remoteVideoRef} autoPlay style={{ width: '300px' }} />
        </div>
      </div>
    </div>
  );
}
