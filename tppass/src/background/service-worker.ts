import { MESSAGE_TYPES } from '../lib/messages';
import {
  isVaultInitialized,
  createVault,
  unlockVault,
  getEntries,
  addEntry,
  updateEntry,
  deleteEntry,
  searchEntries,
  getEntriesByUrl,
  getSettings,
  saveSettings,
  lockVault,
  setUnlockTime,
  getUnlockTime,
  changeMasterPassword,
  getEncryptedVaultData,
  restoreEncryptedVault,
  tryAutoUnlock,
  saveMasterPassword,
  clearStoredMasterPassword,
} from '../lib/vault';
import { generatePassword, checkPasswordStrength } from '../lib/password-gen';
import { AppSettings, VaultEntry, PasswordGeneratorOptions } from '../types';
import {
  syncRegister,
  syncLogin,
  syncUpload,
  syncDownload,
  syncGetStatus,
  syncLogout,
  syncGetAccount,
} from '../lib/sync';

let vaultUnlocked = false;
let currentMasterPassword: string | null = null;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'tppass-fill',
    title: 'TPPass - 自动填充',
    contexts: ['editable'],
  });
});

chrome.runtime.onStartup.addListener(async () => {
  const initialized = await isVaultInitialized();
  if (!initialized) return;

  const settings = await getSettings();
  
  // 如果设置了"浏览器关闭后锁定"，则不自动解锁
  if (settings.autoLockOnBrowserClose) {
    return;
  }

  // 尝试自动解锁，不需要检查 rememberMasterPassword 设置
  // 只要用户曾经保存过加密的主密码，就自动解锁
  // 只有用户主动点击锁定或设置了浏览器关闭后锁定，才需要重新输入密码
  const autoUnlockedPassword = await tryAutoUnlock();
  if (autoUnlockedPassword) {
    vaultUnlocked = true;
    currentMasterPassword = autoUnlockedPassword;
    setUnlockTime();
  }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'tppass-fill' && tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: MESSAGE_TYPES.AUTOFILL });
  }
});

chrome.notifications.onClicked.addListener(async () => {
  chrome.action.openPopup();
});

async function checkAutoLock(): Promise<boolean> {
  const settings = await getSettings();
  
  // 如果没有启用自动锁定，或者设置为0分钟（不锁定），则不锁定
  if (!settings.autoLockEnabled || settings.autoLockMinutes === 0) {
    return false;
  }

  const unlockTime = await getUnlockTime();
  if (!unlockTime) {
    return false;
  }

  const now = Date.now();
  const minutesSinceUnlock = (now - unlockTime) / 1000 / 60;
  
  // 如果闲置时间超过设置的分钟数，则锁定
  return minutesSinceUnlock >= settings.autoLockMinutes;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      const { type, payload } = message;

      switch (type) {
        case MESSAGE_TYPES.IS_INITIALIZED: {
          const initialized = await isVaultInitialized();
          sendResponse({ success: true, data: initialized });
          break;
        }

        case MESSAGE_TYPES.INIT_VAULT: {
          await createVault(payload.masterPassword);
          
          // 创建密码库后自动保存密码并解锁
          // 用户不需要再输入一次密码
          vaultUnlocked = true;
          currentMasterPassword = payload.masterPassword;
          setUnlockTime();
          
          await saveMasterPassword(payload.masterPassword);
          const settings = await getSettings();
          settings.rememberMasterPassword = true;
          await saveSettings(settings);
          
          sendResponse({ success: true });
          break;
        }

        case MESSAGE_TYPES.CHECK_AUTOLOCK: {
          sendResponse({ success: true, data: false });
          break;
        }

        case MESSAGE_TYPES.UNLOCK: {
          const unlocked = await unlockVault(payload.masterPassword);
          if (unlocked) {
            vaultUnlocked = true;
            currentMasterPassword = payload.masterPassword;
            setUnlockTime();

            // 自动保存主密码，下次浏览器启动时自动解锁
            // 只有用户主动点击锁定按钮，才需要重新输入密码
            await saveMasterPassword(payload.masterPassword);
            const settings = await getSettings();
            settings.rememberMasterPassword = true;
            await saveSettings(settings);
          }
          sendResponse({ success: true, data: unlocked });
          break;
        }

        case MESSAGE_TYPES.LOCK: {
          vaultUnlocked = false;
          currentMasterPassword = null;
          await lockVault();
          sendResponse({ success: true });
          break;
        }

        case MESSAGE_TYPES.SET_UNLOCK_TIME: {
          setUnlockTime();
          vaultUnlocked = true;
          sendResponse({ success: true });
          break;
        }

        case MESSAGE_TYPES.GET_ENTRIES: {
          const entries = await getEntries(payload.masterPassword);
          sendResponse({ success: true, data: entries });
          break;
        }

        case MESSAGE_TYPES.ADD_ENTRY: {
          const entry = await addEntry(payload.masterPassword, payload.entry);
          sendResponse({ success: true, data: entry });
          break;
        }

        case MESSAGE_TYPES.UPDATE_ENTRY: {
          const entry = await updateEntry(payload.masterPassword, payload.entry);
          sendResponse({ success: true, data: entry });
          break;
        }

        case MESSAGE_TYPES.DELETE_ENTRY: {
          await deleteEntry(payload.masterPassword, payload.entryId);
          sendResponse({ success: true });
          break;
        }

        case MESSAGE_TYPES.SEARCH_ENTRIES: {
          const entries = await searchEntries(payload.masterPassword, payload.query);
          sendResponse({ success: true, data: entries });
          break;
        }

        case MESSAGE_TYPES.GET_ENTRIES_BY_URL: {
          const entries = await getEntriesByUrl(payload.masterPassword, payload.url);
          sendResponse({ success: true, data: entries });
          break;
        }

        case MESSAGE_TYPES.GET_SETTINGS: {
          const settings = await getSettings();
          sendResponse({ success: true, data: settings });
          break;
        }

        case MESSAGE_TYPES.SAVE_SETTINGS: {
          await saveSettings(payload.settings);

          if (!payload.settings.rememberMasterPassword) {
            await clearStoredMasterPassword();
          }

          sendResponse({ success: true });
          break;
        }

        case MESSAGE_TYPES.CHANGE_MASTER_PASSWORD: {
          const success = await changeMasterPassword(payload.oldPassword, payload.newPassword);
          sendResponse({ success: true, data: success });
          break;
        }

        case MESSAGE_TYPES.GET_VAULT_ENTRIES_FOR_URL: {
          if (!vaultUnlocked || !currentMasterPassword) {
            sendResponse({ success: false, error: 'Vault is locked' });
            break;
          }
          const entries = await getEntriesByUrl(
            currentMasterPassword,
            payload.url
          );
          sendResponse({ success: true, data: entries });
          break;
        }

        case MESSAGE_TYPES.SYNC_REGISTER: {
          const account = await syncRegister(payload.email, payload.password);
          sendResponse({ success: true, data: account });
          break;
        }

        case MESSAGE_TYPES.SYNC_LOGIN: {
          const account = await syncLogin(payload.email, payload.password);
          sendResponse({ success: true, data: account });
          break;
        }

        case MESSAGE_TYPES.SYNC_UPLOAD: {
          const encryptedData = await getEncryptedVaultData();
          if (!encryptedData) {
            sendResponse({ success: false, error: '密码库未初始化' });
            break;
          }
          await syncUpload(encryptedData.salt, encryptedData.iv, encryptedData.data, encryptedData.version);
          sendResponse({ success: true });
          break;
        }

        case MESSAGE_TYPES.SYNC_DOWNLOAD: {
          const serverData = await syncDownload();
          if (!serverData) {
            sendResponse({ success: true, data: null });
            break;
          }

          if (payload.merge && payload.masterPassword) {
            const localEntries = await getEntries(payload.masterPassword);

            if (serverData.salt && serverData.iv && serverData.data) {
              await restoreEncryptedVault(serverData.salt, serverData.iv, serverData.data);

              try {
                const mergedEntries = await getEntries(payload.masterPassword);
                const localIds = new Set(localEntries.map((e) => e.id));
                for (const entry of mergedEntries) {
                  if (!localIds.has(entry.id)) {
                    await addEntry(payload.masterPassword, {
                      url: entry.url,
                      name: entry.name,
                      username: entry.username,
                      password: entry.password,
                      notes: entry.notes,
                    });
                  }
                }
              } catch {
                await restoreEncryptedVault(serverData.salt, serverData.iv, serverData.data);
              }
            }
          } else if (serverData.salt && serverData.iv && serverData.data) {
            await restoreEncryptedVault(serverData.salt, serverData.iv, serverData.data);
          }

          sendResponse({ success: true, data: serverData });
          break;
        }

        case MESSAGE_TYPES.SYNC_GET_STATUS: {
          const status = await syncGetStatus();
          sendResponse({ success: true, data: status });
          break;
        }

        case MESSAGE_TYPES.SYNC_LOGOUT: {
          await syncLogout();
          sendResponse({ success: true });
          break;
        }

        case MESSAGE_TYPES.SYNC_GET_ACCOUNT: {
          const account = await syncGetAccount();
          sendResponse({ success: true, data: account });
          break;
        }

        case MESSAGE_TYPES.CAPTURE_CREDENTIALS: {
          const { url, username, password } = payload;
          chrome.storage.local.set({
            pendingCredentials: { url, username, password, timestamp: Date.now() },
          });
          chrome.notifications.create({
            type: 'basic',
            iconUrl: 'icons/icon48.png',
            title: 'TPPass',
            message: '检测到新的登录凭证，点击保存到密码库',
            priority: 2,
          });
          sendResponse({ success: true });
          break;
        }

        case MESSAGE_TYPES.SAVE_CREDENTIALS: {
          console.log('TPPass Service Worker: SAVE_CREDENTIALS received', {
            vaultUnlocked,
            hasPassword: !!currentMasterPassword
          });
          
          if (!vaultUnlocked || !currentMasterPassword) {
            console.log('TPPass Service Worker: Vault is locked');
            sendResponse({ success: false, error: '密码库未解锁' });
            break;
          }
          const { url, username, password } = payload;
          console.log('TPPass Service Worker: Saving', { url, username });
          try {
            const hostname = new URL(url).hostname;
            
            const existingEntries = await getEntriesByUrl(currentMasterPassword, url);
            const existingEntry = existingEntries.find(e => e.username === username);
            
            if (existingEntry) {
              console.log('TPPass Service Worker: Updating existing entry');
              await updateEntry(currentMasterPassword, {
                ...existingEntry,
                password,
                updatedAt: Date.now(),
              });
            } else {
              console.log('TPPass Service Worker: Adding new entry');
              await addEntry(currentMasterPassword, {
                url,
                name: hostname,
                username,
                password,
                notes: '',
              });
            }
            console.log('TPPass Service Worker: Save successful');
            sendResponse({ success: true });
          } catch (err: any) {
            console.error('TPPass Service Worker: Save failed', err);
            sendResponse({ success: false, error: err.message || '保存失败' });
          }
          break;
        }

        case MESSAGE_TYPES.GET_PENDING_CREDENTIALS: {
          const result = await chrome.storage.local.get('pendingCredentials');
          sendResponse({ success: true, data: result.pendingCredentials || null });
          break;
        }

        case MESSAGE_TYPES.CLEAR_PENDING_CREDENTIALS: {
          await chrome.storage.local.remove('pendingCredentials');
          sendResponse({ success: true });
          break;
        }

        case MESSAGE_TYPES.TRY_AUTO_UNLOCK: {
          const autoUnlockedPassword = await tryAutoUnlock();
          if (autoUnlockedPassword) {
            vaultUnlocked = true;
            currentMasterPassword = autoUnlockedPassword;
            setUnlockTime();
            sendResponse({ success: true, data: autoUnlockedPassword });
          } else {
            sendResponse({ success: false, data: null });
          }
          break;
        }

        case MESSAGE_TYPES.GET_UNLOCK_STATUS: {
          sendResponse({ success: true, data: { unlocked: vaultUnlocked, masterPassword: currentMasterPassword } });
          break;
        }

        default: {
          sendResponse({ success: false, error: 'Unknown message type' });
        }
      }
    } catch (err: any) {
      sendResponse({ success: false, error: err.message || 'Unknown error' });
    }
  })();

  return true;
});