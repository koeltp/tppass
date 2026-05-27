export interface SyncAccount {
  email: string;
  token: string;
  userId: number;
}

export interface SyncStatus {
  connected: boolean;
  email: string | null;
  lastSyncAt: number | null;
}

export interface SyncServerVault {
  salt: string;
  iv: string;
  data: string;
  version: number;
  updatedAt: number;
}

const STORAGE_KEYS = {
  SYNC_TOKEN: 'tppass_sync_token',
  SYNC_EMAIL: 'tppass_sync_email',
  SYNC_USER_ID: 'tppass_sync_user_id',
  SYNC_LAST_SYNC: 'tppass_sync_last_sync',
};

export async function getSyncServerUrl(): Promise<string> {
  const result = await chrome.storage.local.get('tppass_sync_server_url');
  return result.tppass_sync_server_url || 'http://localhost:3000';
}

export async function setSyncServerUrl(url: string): Promise<void> {
  await chrome.storage.local.set({ tppass_sync_server_url: url });
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const result = await chrome.storage.local.get(STORAGE_KEYS.SYNC_TOKEN);
  if (result[STORAGE_KEYS.SYNC_TOKEN]) {
    headers['Authorization'] = `Bearer ${result[STORAGE_KEYS.SYNC_TOKEN]}`;
  }
  return headers;
}

export async function syncRegister(email: string, password: string): Promise<SyncAccount> {
  const baseUrl = await getSyncServerUrl();
  const res = await fetch(`${baseUrl}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || '注册失败');
  }

  const account: SyncAccount = json.data;
  await chrome.storage.local.set({
    [STORAGE_KEYS.SYNC_TOKEN]: account.token,
    [STORAGE_KEYS.SYNC_EMAIL]: account.email,
    [STORAGE_KEYS.SYNC_USER_ID]: account.userId,
    [STORAGE_KEYS.SYNC_LAST_SYNC]: Date.now(),
  });

  return account;
}

export async function syncLogin(email: string, password: string): Promise<SyncAccount> {
  const baseUrl = await getSyncServerUrl();
  const res = await fetch(`${baseUrl}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || '登录失败');
  }

  const account: SyncAccount = json.data;
  await chrome.storage.local.set({
    [STORAGE_KEYS.SYNC_TOKEN]: account.token,
    [STORAGE_KEYS.SYNC_EMAIL]: account.email,
    [STORAGE_KEYS.SYNC_USER_ID]: account.userId,
    [STORAGE_KEYS.SYNC_LAST_SYNC]: Date.now(),
  });

  return account;
}

export async function syncUpload(salt: string, iv: string, data: string, version: number): Promise<void> {
  const baseUrl = await getSyncServerUrl();
  const headers = await getAuthHeaders();

  const res = await fetch(`${baseUrl}/api/vault`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ salt, iv, data, version }),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || '上传失败');
  }

  await chrome.storage.local.set({ [STORAGE_KEYS.SYNC_LAST_SYNC]: Date.now() });
}

export async function syncDownload(): Promise<SyncServerVault | null> {
  const baseUrl = await getSyncServerUrl();
  const headers = await getAuthHeaders();

  const res = await fetch(`${baseUrl}/api/vault`, {
    method: 'GET',
    headers,
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || '下载失败');
  }

  if (!json.data) {
    return null;
  }

  await chrome.storage.local.set({ [STORAGE_KEYS.SYNC_LAST_SYNC]: Date.now() });

  return json.data;
}

export async function syncGetAccount(): Promise<SyncAccount | null> {
  const result = await chrome.storage.local.get([
    STORAGE_KEYS.SYNC_TOKEN,
    STORAGE_KEYS.SYNC_EMAIL,
    STORAGE_KEYS.SYNC_USER_ID,
  ]);

  if (!result[STORAGE_KEYS.SYNC_TOKEN]) {
    return null;
  }

  return {
    email: result[STORAGE_KEYS.SYNC_EMAIL],
    token: result[STORAGE_KEYS.SYNC_TOKEN],
    userId: result[STORAGE_KEYS.SYNC_USER_ID],
  };
}

export async function syncGetStatus(): Promise<SyncStatus> {
  const result = await chrome.storage.local.get([
    STORAGE_KEYS.SYNC_TOKEN,
    STORAGE_KEYS.SYNC_EMAIL,
    STORAGE_KEYS.SYNC_LAST_SYNC,
  ]);

  return {
    connected: !!result[STORAGE_KEYS.SYNC_TOKEN],
    email: result[STORAGE_KEYS.SYNC_EMAIL] || null,
    lastSyncAt: result[STORAGE_KEYS.SYNC_LAST_SYNC] || null,
  };
}

export async function syncLogout(): Promise<void> {
  await chrome.storage.local.remove([
    STORAGE_KEYS.SYNC_TOKEN,
    STORAGE_KEYS.SYNC_EMAIL,
    STORAGE_KEYS.SYNC_USER_ID,
  ]);
}

export async function syncForgotPassword(email: string): Promise<void> {
  const baseUrl = await getSyncServerUrl();
  const res = await fetch(`${baseUrl}/api/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });

  const text = await res.text();
  if (!res.ok) {
    try {
      const json = JSON.parse(text);
      throw new Error(json.error || '请求失败');
    } catch (e) {
      if (e instanceof Error) throw e;
      throw new Error(`请求失败: ${res.status}`);
    }
  }
}

export async function syncResetPassword(token: string, newPassword: string): Promise<void> {
  const baseUrl = await getSyncServerUrl();
  const res = await fetch(`${baseUrl}/api/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, newPassword }),
  });

  const text = await res.text();
  if (!res.ok) {
    try {
      const json = JSON.parse(text);
      throw new Error(json.error || '重置失败');
    } catch (e) {
      if (e instanceof Error) throw e;
      throw new Error(`重置失败: ${res.status}`);
    }
  }
}
