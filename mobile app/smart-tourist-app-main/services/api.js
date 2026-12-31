import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';

// Set EXPO_PUBLIC_API_URL in "mobile app/smart-tourist-app-main/.env.local" (e.g. http://192.168.1.7:5000/api
// or your ngrok / hosted URL + /api). Expo inlines EXPO_PUBLIC_* variables at build time.
//
// While developing, the backend runs on the same computer as Expo, and that computer's Wi-Fi address changes
// whenever the router hands out a new one. So in development a local-network address in EXPO_PUBLIC_API_URL is
// pointed at the computer Expo is running on right now (the phone just loaded the app from it).
// Public URLs (ngrok, a hosted server) and release builds use EXPO_PUBLIC_API_URL exactly as written.
const LAN_IP = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const LOCAL_HOST = /^(localhost$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

const resolveApiBase = () => {
  const configured = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5000/api';
  if (!__DEV__) return configured;
  const devHost = (Constants.expoConfig?.hostUri || Constants.expoGoConfig?.debuggerHost || '').split(':')[0];
  const url = configured.match(/^(https?:\/\/)([^/:]+)(:\d+)?(.*)$/);
  // Only swap a local address for the dev computer's LAN address (not in tunnel or USB/localhost mode)
  if (!url || !LAN_IP.test(devHost) || !LOCAL_HOST.test(url[2])) return configured;
  return `${url[1]}${devHost}${url[3] || ''}${url[4]}`;
};

export const API_BASE = resolveApiBase();

export const TOKEN_KEY = 'user_token';

const client = axios.create({ baseURL: API_BASE, timeout: 15000 });

// App.js registers a handler so an expired/invalid token sends the user back to Login
let onUnauthorized = null;
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler;
};

/**
 * Calls the backend. On failure throws an Error whose message is the server's
 * error text (e.g. "Invalid email or password") instead of axios' generic one.
 */
export const apiRequest = async (endpoint, method = 'GET', body = null) => {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const response = await client.request({ url: endpoint, method, headers, data: body ?? undefined });
    return response.data;
  } catch (error) {
    const status = error.response?.status;
    const serverMessage = error.response?.data?.error;
    console.warn(`API Error on ${method} ${endpoint}:`, status, serverMessage || error.message);

    // A 401 on an authenticated call means the session is no longer valid
    if (status === 401 && token && onUnauthorized) onUnauthorized();

    const message = serverMessage
      || (error.code === 'ECONNABORTED' ? 'The server took too long to respond.' : null)
      || (!error.response ? `Cannot reach the server at ${API_BASE}. Check your connection.` : null)
      || error.message;
    const wrapped = new Error(message);
    wrapped.status = status;
    wrapped.data = error.response?.data;
    throw wrapped;
  }
};
