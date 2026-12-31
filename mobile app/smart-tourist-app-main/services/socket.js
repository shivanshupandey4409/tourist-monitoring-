import AsyncStorage from '@react-native-async-storage/async-storage';
import { io } from 'socket.io-client';
import { API_BASE, TOKEN_KEY } from './api';

// Socket.IO lives on the same server as the API, without the /api path
const SERVER_URL = API_BASE.replace(/\/api\/?$/, '');

let socket = null;

/**
 * Shared real-time connection to the backend. Created on first use and reused by
 * every screen; Socket.IO reconnects by itself after network drops.
 * The login token is sent on every (re)connect so the server can deliver this
 * tourist's private events (chat messages from the control room).
 */
export const getSocket = () => {
  if (!socket) {
    socket = io(SERVER_URL, {
      transports: ['websocket'], // long-polling is unreliable in React Native
      reconnection: true,
      reconnectionDelay: 2000,
      auth: (cb) => {
        AsyncStorage.getItem(TOKEN_KEY)
          .then((token) => cb(token ? { token } : {}))
          .catch(() => cb({}));
      },
    });
    socket.on('connect_error', (err) => console.log('Socket connect error:', err.message));
  }
  return socket;
};

// Called on logout so the next user doesn't inherit this connection (and its private room)
export const disconnectSocket = () => {
  socket?.disconnect();
  socket = null;
};
