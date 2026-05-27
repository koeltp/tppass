import { VaultEntry, Vault, EncryptedVault, DEFAULT_SETTINGS, AppSettings } from '../types';
import { encrypt, decrypt, generateSalt, hashPassword } from './crypto';

const STORAGE_KEYS = {
  ENCRYPTED_VAULT: 'tppass_encrypted_vault',
  PASSWORD_HASH: 'tppass_password_hash',
  SETTINGS: 'tppass_settings',
  SALT: 'tppass_salt',
  ENCRYPTED_MASTER_PASSWORD: 'tppass_encrypted_master_password',
  MASTER_PASSWORD_IV: 'tppass_master_password_iv',
};

function generateId(): string {
  return crypto.randomUUID();
}

export async function isVaultInitialized(): Promise<boolean> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.ENCRYPTED_VAULT);
  return !!result[STORAGE_KEYS.ENCRYPTED_VAULT];
}

export async function createVault(masterPassword: string): Promise<void> {
  const salt = await generateSalt();
  const vault: Vault = { entries: [], version: 1 };
  const plaintext = JSON.stringify(vault);

  const { iv, data } = await encrypt(plaintext, masterPassword, salt);
  const passwordHash = await hashPassword(masterPassword);

  const encryptedVault: EncryptedVault = { salt, iv, data };

  await chrome.storage.local.set({
    [STORAGE_KEYS.ENCRYPTED_VAULT]: encryptedVault,
    [STORAGE_KEYS.PASSWORD_HASH]: passwordHash,
    [STORAGE_KEYS.SALT]: salt,
  });
}

export async function unlockVault(masterPassword: string): Promise<boolean> {
  const result = await chrome.storage.local.get([
    STORAGE_KEYS.ENCRYPTED_VAULT,
    STORAGE_KEYS.PASSWORD_HASH,
  ]);

  const encryptedVault: EncryptedVault | undefined = result[STORAGE_KEYS.ENCRYPTED_VAULT];
  const storedHash: string | undefined = result[STORAGE_KEYS.PASSWORD_HASH];

  if (!encryptedVault) {
    return false;
  }

  if (storedHash) {
    const inputHash = await hashPassword(masterPassword);
    if (inputHash !== storedHash) {
      return false;
    }
  }

  try {
    const plaintext = await decrypt(
      encryptedVault.data,
      encryptedVault.iv,
      masterPassword,
      encryptedVault.salt
    );
    JSON.parse(plaintext);
    return true;
  } catch {
    return false;
  }
}

export async function getEncryptedVaultData(): Promise<{ salt: string; iv: string; data: string; version: number } | null> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.ENCRYPTED_VAULT);
  const vault: EncryptedVault | undefined = result[STORAGE_KEYS.ENCRYPTED_VAULT];
  if (!vault) return null;
  return { salt: vault.salt, iv: vault.iv, data: vault.data, version: 1 };
}

export async function restoreEncryptedVault(salt: string, iv: string, data: string): Promise<void> {
  const encryptedVault: EncryptedVault = { salt, iv, data };
  await chrome.storage.local.set({ [STORAGE_KEYS.ENCRYPTED_VAULT]: encryptedVault });
  await chrome.storage.local.set({ [STORAGE_KEYS.SALT]: salt });
}

async function getVault(masterPassword: string): Promise<{ vault: Vault; encryptedVault: EncryptedVault }> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.ENCRYPTED_VAULT);
  const encryptedVault: EncryptedVault = result[STORAGE_KEYS.ENCRYPTED_VAULT];

  if (!encryptedVault) {
    throw new Error('Vault not initialized');
  }

  const plaintext = await decrypt(
    encryptedVault.data,
    encryptedVault.iv,
    masterPassword,
    encryptedVault.salt
  );
  const vault: Vault = JSON.parse(plaintext);

  return { vault, encryptedVault };
}

async function saveVault(vault: Vault, masterPassword: string, salt: string): Promise<void> {
  const plaintext = JSON.stringify(vault);
  const { iv, data } = await encrypt(plaintext, masterPassword, salt);

  const encryptedVault: EncryptedVault = { salt, iv, data };
  await chrome.storage.local.set({ [STORAGE_KEYS.ENCRYPTED_VAULT]: encryptedVault });
}

export async function getEntries(masterPassword: string): Promise<VaultEntry[]> {
  const { vault } = await getVault(masterPassword);
  return vault.entries;
}

export async function addEntry(masterPassword: string, entry: Omit<VaultEntry, 'id' | 'createdAt' | 'updatedAt'>): Promise<VaultEntry> {
  const { vault, encryptedVault } = await getVault(masterPassword);

  const now = Date.now();
  const newEntry: VaultEntry = {
    ...entry,
    id: generateId(),
    createdAt: now,
    updatedAt: now,
  };

  vault.entries.push(newEntry);
  await saveVault(vault, masterPassword, encryptedVault.salt);

  return newEntry;
}

export async function updateEntry(masterPassword: string, entry: VaultEntry): Promise<VaultEntry> {
  const { vault, encryptedVault } = await getVault(masterPassword);

  const index = vault.entries.findIndex((e) => e.id === entry.id);
  if (index === -1) {
    throw new Error('Entry not found');
  }

  const updatedEntry: VaultEntry = {
    ...entry,
    updatedAt: Date.now(),
  };

  vault.entries[index] = updatedEntry;
  await saveVault(vault, masterPassword, encryptedVault.salt);

  return updatedEntry;
}

export async function deleteEntry(masterPassword: string, entryId: string): Promise<void> {
  const { vault, encryptedVault } = await getVault(masterPassword);

  vault.entries = vault.entries.filter((e) => e.id !== entryId);
  await saveVault(vault, masterPassword, encryptedVault.salt);
}

export async function getEntriesByUrl(masterPassword: string, url: string): Promise<VaultEntry[]> {
  const entries = await getEntries(masterPassword);
  const { hostname } = new URL(url);
  return entries.filter((e) => {
    try {
      return new URL(e.url).hostname === hostname;
    } catch {
      return false;
    }
  });
}

export async function searchEntries(masterPassword: string, query: string): Promise<VaultEntry[]> {
  const entries = await getEntries(masterPassword);
  const lowerQuery = query.toLowerCase();
  return entries.filter(
    (e) =>
      e.name.toLowerCase().includes(lowerQuery) ||
      e.username.toLowerCase().includes(lowerQuery) ||
      e.url.toLowerCase().includes(lowerQuery)
  );
}

export async function getSettings(): Promise<AppSettings> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  return result[STORAGE_KEYS.SETTINGS] || DEFAULT_SETTINGS;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
}

export async function lockVault(): Promise<void> {
  (chrome.runtime as any).lastUnlockTime = 0;
}

export function setUnlockTime(): void {
  (chrome.runtime as any).lastUnlockTime = Date.now();
}

export function getUnlockTime(): number {
  return (chrome.runtime as any).lastUnlockTime || 0;
}

export async function changeMasterPassword(
  oldPassword: string,
  newPassword: string
): Promise<boolean> {
  try {
    const { vault } = await getVault(oldPassword);

    const newSalt = await generateSalt();
    await saveVault(vault, newPassword, newSalt);

    const newHash = await hashPassword(newPassword);
    await chrome.storage.local.set({
      [STORAGE_KEYS.PASSWORD_HASH]: newHash,
      [STORAGE_KEYS.SALT]: newSalt,
    });

    const storedPasswordResult = await chrome.storage.local.get([
      STORAGE_KEYS.ENCRYPTED_MASTER_PASSWORD,
      STORAGE_KEYS.MASTER_PASSWORD_IV,
    ]);
    
    if (storedPasswordResult[STORAGE_KEYS.ENCRYPTED_MASTER_PASSWORD]) {
      const { iv, data } = await encrypt(newPassword, newHash, newSalt);
      await chrome.storage.local.set({
        [STORAGE_KEYS.ENCRYPTED_MASTER_PASSWORD]: data,
        [STORAGE_KEYS.MASTER_PASSWORD_IV]: iv,
      });
    }

    return true;
  } catch {
    return false;
  }
}

export async function saveMasterPassword(masterPassword: string): Promise<void> {
  const storedHash = await hashPassword(masterPassword);
  const result = await chrome.storage.local.get(STORAGE_KEYS.SALT);
  const vaultSalt = result[STORAGE_KEYS.SALT];
  
  if (!vaultSalt) {
    throw new Error('Vault salt not found');
  }
  
  const { iv, data } = await encrypt(masterPassword, storedHash, vaultSalt);
  
  await chrome.storage.local.set({
    [STORAGE_KEYS.ENCRYPTED_MASTER_PASSWORD]: data,
    [STORAGE_KEYS.MASTER_PASSWORD_IV]: iv,
  });
}

export async function tryAutoUnlock(): Promise<string | null> {
  const result = await chrome.storage.local.get([
    STORAGE_KEYS.ENCRYPTED_MASTER_PASSWORD,
    STORAGE_KEYS.MASTER_PASSWORD_IV,
    STORAGE_KEYS.SALT,
    STORAGE_KEYS.PASSWORD_HASH,
    STORAGE_KEYS.ENCRYPTED_VAULT,
  ]);

  const encryptedPassword = result[STORAGE_KEYS.ENCRYPTED_MASTER_PASSWORD];
  const iv = result[STORAGE_KEYS.MASTER_PASSWORD_IV];
  const salt = result[STORAGE_KEYS.SALT];
  const storedHash = result[STORAGE_KEYS.PASSWORD_HASH];
  const encryptedVault = result[STORAGE_KEYS.ENCRYPTED_VAULT];

  if (!encryptedPassword || !iv || !salt || !storedHash || !encryptedVault) {
    return null;
  }

  try {
    const decrypted = await decrypt(encryptedPassword, iv, storedHash, salt);
    const hash = await hashPassword(decrypted);
    
    if (hash === storedHash) {
      const vaultDecryptResult = await decrypt(
        encryptedVault.data,
        encryptedVault.iv,
        decrypted,
        encryptedVault.salt
      );
      
      try {
        JSON.parse(vaultDecryptResult);
        return decrypted;
      } catch {
        return null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export async function clearStoredMasterPassword(): Promise<void> {
  await chrome.storage.local.remove([
    STORAGE_KEYS.ENCRYPTED_MASTER_PASSWORD,
    STORAGE_KEYS.MASTER_PASSWORD_IV,
  ]);
}