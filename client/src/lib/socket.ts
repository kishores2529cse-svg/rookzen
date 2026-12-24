import { io, type Socket } from 'socket.io-client';
import { apiFetch } from './api';

const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL ?? window.location.origin).replace(/\/+$/, '');

let socketInstance: Socket | null = null;
let connectingPromise: Promise<Socket> | null = null;

export async function getAuthedSocket(): Promise<Socket> {
  if (socketInstance?.connected) {
    return socketInstance;
  }
  if (connectingPromise) {
    return connectingPromise;
  }

  connectingPromise = (async () => {
    const { token } = await apiFetch<{ token: string }>('/api/auth/socket-token', {
      method: 'POST',
    });

    if (socketInstance) {
      socketInstance.auth = { token };
      if (!socketInstance.connected) {
        socketInstance.connect();
      }
      return socketInstance;
    }

    const sock = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    // Refresh short-lived socket token automatically before reconnect attempts
    sock.on('connect_error', async (err) => {
      if (err.message === 'UNAUTHORIZED') {
        try {
          const fresh = await apiFetch<{ token: string }>('/api/auth/socket-token', {
            method: 'POST',
          });
          sock.auth = { token: fresh.token };
        } catch {
          // Will retry on next reconnect tick
        }
      }
    });

    socketInstance = sock;
    return sock;
  })();

  try {
    return await connectingPromise;
  } finally {
    connectingPromise = null;
  }
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
