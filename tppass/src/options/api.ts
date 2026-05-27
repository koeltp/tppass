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

export async function getSettings(): Promise<any> {
  const res = await sendMessage(MESSAGE_TYPES.GET_SETTINGS);
  return res?.data || {};
}

export async function saveSettings(settings: any): Promise<void> {
  await sendMessage(MESSAGE_TYPES.SAVE_SETTINGS, { settings });
}
