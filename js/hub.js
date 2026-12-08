const HUB_URL_KEY = 'domino_hub_url_v1';
const HUB_TOKEN_KEY = 'gaming_hub_token_v1';

function initFromQuery() {
  try {
    const params = new URLSearchParams(window.location.search);
    const hub = params.get('hub');
    const token = params.get('hub_token');
    if (hub) localStorage.setItem(HUB_URL_KEY, hub.replace(/\/+$/, ''));
    if (token) localStorage.setItem(HUB_TOKEN_KEY, token);
  } catch {
    // ignore
  }
}

initFromQuery();

export function getHubUrl() {
  try {
    const saved = localStorage.getItem(HUB_URL_KEY);
    if (saved) return saved;
  } catch {
    // ignore
  }
  const isLocal = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  return isLocal ? 'http://127.0.0.1:3001' : 'https://hub.lk-br.com';
}

export function setHubUrl(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  if (clean) localStorage.setItem(HUB_URL_KEY, clean);
}

export function getHubToken() {
  try {
    return localStorage.getItem(HUB_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setHubToken(token) {
  try {
    if (token) localStorage.setItem(HUB_TOKEN_KEY, token);
    else localStorage.removeItem(HUB_TOKEN_KEY);
  } catch {
    // ignore
  }
}

async function hubFetch(path, { method = 'GET', body = null, auth = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = getHubToken();
    if (!token) throw new Error('Não conectado ao Gaming Hub.');
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${getHubUrl()}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : null
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erro HTTP ${res.status}`);
  return data;
}

export async function hubLogin(username, pin) {
  const data = await hubFetch('/api/auth/login', {
    method: 'POST',
    body: { username, pin }
  });
  setHubToken(data.token);
  return data;
}

export async function hubRegister({ username, displayName, avatar, pin }) {
  const data = await hubFetch('/api/auth/register', {
    method: 'POST',
    body: { username, displayName, avatar, pin }
  });
  setHubToken(data.token);
  return data;
}

export async function hubGetMe() {
  return hubFetch('/api/me', { auth: true });
}

export async function hubSubmitMatch({ won, pointsDelta, extra = {} }) {
  if (!getHubToken()) return null;
  return hubFetch('/api/matches', {
    method: 'POST',
    auth: true,
    body: { gameId: 'domino', won, pointsDelta, extra }
  });
}

export async function hubGetLeaderboard(limit = 20) {
  return hubFetch(`/api/leaderboard?game=domino&limit=${limit}`);
}
