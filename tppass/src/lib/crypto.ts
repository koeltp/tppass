const ALGORITHM = 'AES-GCM';
const KEY_LENGTH = 256;
const PBKDF2_ITERATIONS = 600000;
const SALT_LENGTH = 32;
const IV_LENGTH = 12;

function buf2hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hex2buf(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

function str2buf(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

async function deriveKey(masterPassword: string, salt: Uint8Array): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    str2buf(masterPassword) as BufferSource,
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: ALGORITHM, length: KEY_LENGTH },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function generateSalt(): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
  return buf2hex(salt.buffer);
}

export async function encrypt(
  plaintext: string,
  masterPassword: string,
  saltHex: string
): Promise<{ iv: string; data: string }> {
  const salt = hex2buf(saltHex);
  const key = await deriveKey(masterPassword, salt);
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));

  const encrypted = await crypto.subtle.encrypt(
    { name: ALGORITHM, iv: iv as BufferSource },
    key,
    str2buf(plaintext) as BufferSource
  );

  return {
    iv: buf2hex(iv.buffer),
    data: buf2hex(encrypted),
  };
}

export async function decrypt(
  encryptedData: string,
  ivHex: string,
  masterPassword: string,
  saltHex: string
): Promise<string> {
  const salt = hex2buf(saltHex);
  const key = await deriveKey(masterPassword, salt);
  const iv = hex2buf(ivHex);
  const data = hex2buf(encryptedData);

  const decrypted = await crypto.subtle.decrypt(
    { name: ALGORITHM, iv: iv as BufferSource },
    key,
    data as BufferSource
  );

  return new TextDecoder().decode(decrypted);
}

export async function hashPassword(masterPassword: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', str2buf(masterPassword) as BufferSource);
  return buf2hex(hash);
}