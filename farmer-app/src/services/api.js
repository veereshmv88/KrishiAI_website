import { ENV } from '../../config/env.js';

const TOKENS_KEY = 'krishiai_farmer_tokens';
let socket = null;

export function getTokens() {
  try {
    return JSON.parse(localStorage.getItem(TOKENS_KEY) || 'null');
  } catch {
    return null;
  }
}

export function setTokens(tokens) {
  if (!tokens) localStorage.removeItem(TOKENS_KEY);
  else localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
}

export async function apiRequest(path, { method = 'GET', body = null, retry = true } = {}) {
  const base = (localStorage.getItem('krishiai_api_url') || ENV.API_BASE_URL).replace(/\/$/, '');
  const tokens = getTokens();
  const headers = { 'Content-Type': 'application/json' };
  if (tokens?.accessToken) headers.Authorization = `Bearer ${tokens.accessToken}`;

  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && retry && tokens?.refreshToken) {
    const r = await fetch(`${base}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: tokens.refreshToken }),
    });
    if (r.ok) {
      const nextTokens = await r.json();
      setTokens(nextTokens);
      return apiRequest(path, { method, body, retry: false });
    }
    setTokens(null);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `API Error ${res.status}`);
  return data;
}

export function connectSocket(onEvent) {
  const tokens = getTokens();
  if (!tokens?.accessToken || !window.io) return null;
  if (socket) socket.disconnect();
  const url = localStorage.getItem('krishiai_socket_url') || ENV.SOCKET_URL;
  socket = window.io(url, { auth: { token: tokens.accessToken } });
  socket.on('notification', (d) => onEvent('notification', d));
  socket.on('purchase_request_created', (d) => onEvent('purchase_request_created', d));
  socket.on('order_updated', (d) => onEvent('order_updated', d));
  socket.on('new_message', (d) => onEvent('new_message', d));
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

export async function askCopilot({ prompt, conversationId, contextModule, language, imageDataUrl }) {
  return apiRequest('/ai/copilot', {
    method: 'POST',
    body: {
      prompt,
      conversationId: conversationId || undefined,
      appSource: ENV.APP_SOURCE,
      contextModule,
      language,
      imageDataUrl: imageDataUrl || undefined,
    },
  });
}
