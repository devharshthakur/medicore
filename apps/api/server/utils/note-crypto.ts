import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

import { AppError } from './app-error.ts';

const ALGORITHM = 'aes-256-gcm';
const FORMAT_VERSION = 'v1';
const KEY_BYTES = 32;
const IV_BYTES = 12;

let cachedKey: Buffer | undefined;

function encryptionKey(): Buffer {
  if (cachedKey) {
    return cachedKey;
  }

  const configured = process.env.EMR_ENCRYPTION_KEY;
  const key = configured ? Buffer.from(configured, 'base64') : Buffer.alloc(0);

  if (!configured || key.length !== KEY_BYTES) {
    throw new AppError({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'EMR encryption key is not configured',
    });
  }

  cachedKey = key;
  return key;
}

export function encryptMedicalNote(plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, encryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    FORMAT_VERSION,
    iv.toString('base64url'),
    tag.toString('base64url'),
    ciphertext.toString('base64url'),
  ].join('.');
}

export function decryptMedicalNote(stored: string): string {
  const [version, iv, tag, ciphertext] = stored.split('.');

  if (version !== FORMAT_VERSION || !iv || !tag || ciphertext === undefined) {
    throw new AppError({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Medical record entry cannot be decrypted',
    });
  }

  try {
    const decipher = createDecipheriv(
      ALGORITHM,
      encryptionKey(),
      Buffer.from(iv, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));

    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new AppError({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Medical record entry cannot be decrypted',
    });
  }
}
