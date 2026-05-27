import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'tppass.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS vaults (
    user_id INTEGER NOT NULL UNIQUE,
    salt TEXT NOT NULL DEFAULT '',
    iv TEXT NOT NULL DEFAULT '',
    data TEXT NOT NULL DEFAULT '',
    version INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token TEXT UNIQUE NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_vaults_user_id ON vaults(user_id);
  CREATE INDEX IF NOT EXISTS idx_reset_tokens_user_id ON password_reset_tokens(user_id);
  CREATE INDEX IF NOT EXISTS idx_reset_tokens_token ON password_reset_tokens(token);
`);

const insertUser = db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)');
const getUserByEmail = db.prepare('SELECT * FROM users WHERE email = ?');
const getUserById = db.prepare('SELECT * FROM users WHERE id = ?');
const updateUserPassword = db.prepare('UPDATE users SET password_hash = ? WHERE id = ?');
const upsertVault = db.prepare(`
  INSERT INTO vaults (user_id, salt, iv, data, version, updated_at)
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(user_id) 
  DO UPDATE SET salt = excluded.salt, iv = excluded.iv,
                data = excluded.data, version = excluded.version,
                updated_at = excluded.updated_at
`);
const getVaultByUserId = db.prepare('SELECT * FROM vaults WHERE user_id = ?');
const insertResetToken = db.prepare('INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES (?, ?, ?)');
const getResetToken = db.prepare('SELECT * FROM password_reset_tokens WHERE token = ?');
const deleteResetToken = db.prepare('DELETE FROM password_reset_tokens WHERE token = ?');
const deleteExpiredTokens = db.prepare('DELETE FROM password_reset_tokens WHERE expires_at < ?');

export function createUser(email, passwordHash) {
  const result = insertUser.run(email, passwordHash);
  return result.lastInsertRowid;
}

export function findUserByEmail(email) {
  return getUserByEmail.get(email);
}

export function findUserById(id) {
  return getUserById.get(id);
}

export function updatePassword(userId, passwordHash) {
  updateUserPassword.run(passwordHash, userId);
}

export function saveVault(userId, { salt, iv, data, version }) {
  const now = Math.floor(Date.now() / 1000);
  upsertVault.run(userId, salt, iv, data, version, now);
}

export function getVault(userId) {
  return getVaultByUserId.get(userId);
}

export function createResetToken(userId, token, expiresAt) {
  deleteExpiredTokens.run(Math.floor(Date.now() / 1000));
  insertResetToken.run(userId, token, expiresAt);
}

export function findResetToken(token) {
  deleteExpiredTokens.run(Math.floor(Date.now() / 1000));
  return getResetToken.get(token);
}

export function removeResetToken(token) {
  deleteResetToken.run(token);
}

export default db;
