import { MESSAGE_TYPES } from '../lib/messages';

export async function sendMessage(type: string, payload?: any): Promise<any> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type, payload }, (response) => {
      if (chrome.runtime.lastError) {
        resolve({ success: false, error: chrome.runtime.lastError.message });
      } else {
        resolve(response);
      }
    });
  });
}

export async function isVaultInitialized(): Promise<boolean> {
  const res = await sendMessage(MESSAGE_TYPES.IS_INITIALIZED);
  return res?.data || false;
}

export async function unlockVault(password: string, remember?: boolean): Promise<boolean> {
  const res = await sendMessage(MESSAGE_TYPES.UNLOCK, { masterPassword: password, remember });
  return res?.data || false;
}

export async function tryAutoUnlock(): Promise<string | null> {
  const res = await sendMessage(MESSAGE_TYPES.TRY_AUTO_UNLOCK);
  return res?.success ? res.data : null;
}

export async function getUnlockStatus(): Promise<{ unlocked: boolean; masterPassword: string | null } | null> {
  const res = await sendMessage(MESSAGE_TYPES.GET_UNLOCK_STATUS);
  return res?.success ? res.data : null;
}

export async function initVault(password: string): Promise<boolean> {
  const res = await sendMessage(MESSAGE_TYPES.INIT_VAULT, { masterPassword: password });
  return res?.success || false;
}

export async function lockVault(): Promise<void> {
  await sendMessage(MESSAGE_TYPES.LOCK);
}

export async function getEntries(password: string): Promise<any[]> {
  const res = await sendMessage(MESSAGE_TYPES.GET_ENTRIES, { masterPassword: password });
  return res?.data || [];
}

export async function addEntry(password: string, entry: any): Promise<any> {
  const res = await sendMessage(MESSAGE_TYPES.ADD_ENTRY, { masterPassword: password, entry });
  return res?.data || null;
}

export async function updateEntry(password: string, entry: any): Promise<any> {
  const res = await sendMessage(MESSAGE_TYPES.UPDATE_ENTRY, { masterPassword: password, entry });
  return res?.data || null;
}

export async function deleteEntry(password: string, entryId: string): Promise<void> {
  await sendMessage(MESSAGE_TYPES.DELETE_ENTRY, { masterPassword: password, entryId });
}

export async function searchEntries(password: string, query: string): Promise<any[]> {
  const res = await sendMessage(MESSAGE_TYPES.SEARCH_ENTRIES, { masterPassword: password, query });
  return res?.data || [];
}

export async function getSettings(): Promise<any> {
  const res = await sendMessage(MESSAGE_TYPES.GET_SETTINGS);
  return res?.data || {};
}

export async function saveSettings(settings: any): Promise<void> {
  await sendMessage(MESSAGE_TYPES.SAVE_SETTINGS, { settings });
}

export async function checkAutoLock(): Promise<boolean> {
  const res = await sendMessage(MESSAGE_TYPES.CHECK_AUTOLOCK);
  return res?.data !== false;
}

export async function setUnlockTime(): Promise<void> {
  await sendMessage(MESSAGE_TYPES.SET_UNLOCK_TIME);
}

export async function getSyncStatus(): Promise<{ connected: boolean; email: string | null; lastSyncAt: number | null }> {
  const res = await sendMessage(MESSAGE_TYPES.SYNC_GET_STATUS);
  return res?.data || { connected: false, email: null, lastSyncAt: null };
}

export async function getPendingCredentials(): Promise<{ url: string; username: string; password: string; timestamp: number } | null> {
  const res = await sendMessage(MESSAGE_TYPES.GET_PENDING_CREDENTIALS);
  return res?.data || null;
}

export async function clearPendingCredentials(): Promise<void> {
  await sendMessage(MESSAGE_TYPES.CLEAR_PENDING_CREDENTIALS);
}