export interface VaultEntry {
  id: string;
  url: string;
  name: string;
  username: string;
  password: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface Vault {
  entries: VaultEntry[];
  version: number;
}

export interface EncryptedVault {
  salt: string;
  iv: string;
  data: string;
}

export interface AppSettings {
  autoLockMinutes: number;
  autoLockOnBrowserClose: boolean;
  autoLockEnabled: boolean;
  autoFillEnabled: boolean;
  autoCaptureEnabled: boolean;
  rememberMasterPassword: boolean;
}

export interface PasswordGeneratorOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeSimilar: boolean;
}

export type PopupView = 'unlock' | 'vault' | 'edit' | 'add' | 'generator';

export const DEFAULT_SETTINGS: AppSettings = {
  autoLockMinutes: 0,
  autoLockOnBrowserClose: false,
  autoLockEnabled: false,
  autoFillEnabled: true,
  autoCaptureEnabled: true,
  rememberMasterPassword: false,
};

export const DEFAULT_PASSWORD_OPTIONS: PasswordGeneratorOptions = {
  length: 16,
  uppercase: true,
  lowercase: true,
  numbers: true,
  symbols: true,
  excludeSimilar: false,
};