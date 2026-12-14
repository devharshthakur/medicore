import * as Minio from 'minio';

import { AppError } from '#errors/app.ts';

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export const ALLOWED_UPLOAD_TYPES: Record<string, readonly string[]> = {
  'application/pdf': ['pdf'],
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/webp': ['webp'],
};

export function validateUploadFile(file: {
  name: string;
  type: string;
  size: number;
}): { extension: string } {
  if (file.size <= 0) {
    throw new AppError({
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Uploaded file is empty',
    });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new AppError({
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Uploaded file exceeds the 20 MB limit',
    });
  }
  const extensions = ALLOWED_UPLOAD_TYPES[file.type];
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!extensions || !extensions.includes(extension)) {
    throw new AppError({
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Only PDF, PNG, JPEG, or WebP files are accepted',
    });
  }
  return { extension };
}

let cachedClient: Minio.Client | undefined;
let bucketReady: Promise<void> | undefined;

function storageConfig() {
  const endpoint = process.env.OBJECT_STORAGE_ENDPOINT;
  const accessKey = process.env.OBJECT_STORAGE_ACCESS_KEY;
  const secretKey = process.env.OBJECT_STORAGE_SECRET_KEY;
  if (!endpoint || !accessKey || !secretKey) {
    throw new AppError({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Object storage is not configured',
    });
  }
  return {
    endpoint,
    accessKey,
    secretKey,
    bucket: process.env.OBJECT_STORAGE_BUCKET ?? 'medcore-files',
  };
}

function client(): Minio.Client {
  if (cachedClient) {
    return cachedClient;
  }
  const config = storageConfig();
  const url = new URL(config.endpoint);
  cachedClient = new Minio.Client({
    endPoint: url.hostname,
    port: url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80,
    useSSL: url.protocol === 'https:',
    accessKey: config.accessKey,
    secretKey: config.secretKey,
  });
  return cachedClient;
}

async function ensureBucket(): Promise<string> {
  const { bucket } = storageConfig();
  bucketReady ??= (async () => {
    const store = client();
    if (!(await store.bucketExists(bucket))) {
      await store.makeBucket(bucket);
    }
  })();
  try {
    await bucketReady;
  } catch {
    bucketReady = undefined;
    throw new AppError({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Object storage is unavailable',
    });
  }
  return bucket;
}

export async function putObject(
  key: string,
  data: Buffer,
  contentType: string,
): Promise<void> {
  const bucket = await ensureBucket();
  try {
    await client().putObject(bucket, key, data, data.length, {
      'Content-Type': contentType,
    });
  } catch {
    throw new AppError({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Object storage is unavailable',
    });
  }
}

export async function getObject(key: string): Promise<Buffer> {
  const bucket = await ensureBucket();
  try {
    const stream = await client().getObject(bucket, key);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk as Uint8Array));
    }
    return Buffer.concat(chunks);
  } catch {
    throw new AppError({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Stored file could not be read',
    });
  }
}
