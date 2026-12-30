// Pure Web Crypto AWS SigV4 client for Cloudflare R2 (zero Node/AWS SDK dependencies).

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

export interface CompletedPart {
  partNumber: number;
  etag: string;
}

const encoder = new TextEncoder();

export function loadR2Config(getEnv: (k: string) => string): R2Config {
  return {
    accountId: getEnv('R2_ACCOUNT_ID'),
    accessKeyId: getEnv('R2_ACCESS_KEY_ID'),
    secretAccessKey: getEnv('R2_SECRET_ACCESS_KEY'),
    bucket: getEnv('R2_BUCKET_NAME'),
  };
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function encodeKeyPath(key: string): string {
  return key
    .split('/')
    .map((segment) => encodeRfc3986(segment))
    .join('/');
}

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let hex = '';
  for (let i = 0; i < arr.length; i++) {
    hex += arr[i].toString(16).padStart(2, '0');
  }
  return hex;
}

async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const raw = typeof data === 'string' ? encoder.encode(data) : data;
  const copy = new Uint8Array(raw.byteLength);
  copy.set(raw);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return toHex(digest);
}

async function hmacSha256(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const keyBytes = key instanceof Uint8Array ? key : new Uint8Array(key);
  const keyCopy = new Uint8Array(keyBytes.byteLength);
  keyCopy.set(keyBytes);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyCopy.buffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data));
}

async function deriveSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region = 'auto',
  service = 's3',
): Promise<ArrayBuffer> {
  const kDate = await hmacSha256(encoder.encode(`AWS4${secretAccessKey}`), dateStamp);
  const kRegion = await hmacSha256(kDate, region);
  const kService = await hmacSha256(kRegion, service);
  return await hmacSha256(kService, 'aws4_request');
}

export function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso, // YYYYMMDDTHHMMSSZ
    dateStamp: iso.slice(0, 8), // YYYYMMDD
  };
}

function r2Host(cfg: R2Config): string {
  return `${cfg.accountId}.r2.cloudflarestorage.com`;
}

function canonicalQueryString(params: Array<[string, string]>): string {
  return params
    .map(([k, v]) => [encodeRfc3986(k), encodeRfc3986(v)] as const)
    .sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
}

export async function buildPresignedR2Url(options: {
  config: R2Config;
  method: 'GET' | 'PUT' | 'HEAD' | 'DELETE';
  key: string;
  expiresSec?: number;
  queryParams?: Record<string, string>;
  now?: Date;
}): Promise<string> {
  const { config, method, key, expiresSec = 3600, queryParams = {}, now = new Date() } = options;
  const { amzDate, dateStamp } = formatAmzDate(now);
  const host = r2Host(config);
  const canonicalUri = `/${encodeRfc3986(config.bucket)}/${encodeKeyPath(key)}`;
  const region = 'auto';
  const service = 's3';
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;

  const allParams: Array<[string, string]> = [
    ...Object.entries(queryParams),
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${config.accessKeyId}/${scope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(Math.min(Math.max(expiresSec, 1), 604800))],
    ['X-Amz-SignedHeaders', 'host'],
  ];

  const cqs = canonicalQueryString(allParams);
  const canonicalHeaders = `host:${host}\n`;
  const canonicalRequest = [
    method,
    canonicalUri,
    cqs,
    canonicalHeaders,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = await deriveSigningKey(config.secretAccessKey, dateStamp, region, service);
  const signature = toHex(await hmacSha256(signingKey, stringToSign));

  return `https://${host}${canonicalUri}?${cqs}&X-Amz-Signature=${signature}`;
}

export async function signedR2Fetch(options: {
  config: R2Config;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  key: string;
  queryParams?: Record<string, string>;
  headers?: Record<string, string>;
  body?: string | Uint8Array;
  now?: Date;
}): Promise<Response> {
  const {
    config,
    method,
    key,
    queryParams = {},
    headers = {},
    body,
    now = new Date(),
  } = options;

  const { amzDate, dateStamp } = formatAmzDate(now);
  const host = r2Host(config);
  const canonicalUri = `/${encodeRfc3986(config.bucket)}/${encodeKeyPath(key)}`;
  const region = 'auto';
  const service = 's3';
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const payloadHash = await sha256Hex(body ?? '');

  const normalizedHeaders: Record<string, string> = {
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v.trim();
  }

  const sortedHeaderKeys = Object.keys(normalizedHeaders).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((k) => `${k}:${normalizedHeaders[k]}\n`)
    .join('');
  const signedHeaders = sortedHeaderKeys.join(';');
  const cqs = canonicalQueryString(Object.entries(queryParams));

  const canonicalRequest = [
    method,
    canonicalUri,
    cqs,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = await deriveSigningKey(config.secretAccessKey, dateStamp, region, service);
  const signature = toHex(await hmacSha256(signingKey, stringToSign));

  const authHeader =
    `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const fetchHeaders: Record<string, string> = {
    ...normalizedHeaders,
    Authorization: authHeader,
  };
  delete fetchHeaders['host'];

  const url = `https://${host}${canonicalUri}${cqs ? `?${cqs}` : ''}`;
  const requestBody = body === undefined
    ? undefined
    : typeof body === 'string'
      ? body
      : body.slice();
  return await fetch(url, {
    method,
    headers: fetchHeaders,
    body: requestBody,
  });
}

export async function createMultipartUpload(
  config: R2Config,
  key: string,
  contentType: string,
): Promise<string> {
  const res = await signedR2Fetch({
    config,
    method: 'POST',
    key,
    queryParams: { uploads: '' },
    headers: { 'content-type': contentType },
  });
  const xml = await res.text();
  if (!res.ok) {
    throw new Error(`R2 CreateMultipartUpload failed (${res.status}): ${xml}`);
  }
  const match = xml.match(/<UploadId>([^<]+)<\/UploadId>/);
  if (!match?.[1]) {
    throw new Error('R2 CreateMultipartUpload response missing UploadId');
  }
  return match[1];
}

export async function presignUploadPart(
  config: R2Config,
  key: string,
  uploadId: string,
  partNumber: number,
  expiresSec = 3600,
): Promise<string> {
  return await buildPresignedR2Url({
    config,
    method: 'PUT',
    key,
    expiresSec,
    queryParams: {
      partNumber: String(partNumber),
      uploadId,
    },
  });
}

export async function presignPutObject(
  config: R2Config,
  key: string,
  expiresSec = 3600,
): Promise<string> {
  return await buildPresignedR2Url({
    config,
    method: 'PUT',
    key,
    expiresSec,
  });
}

export async function completeMultipartUpload(
  config: R2Config,
  key: string,
  uploadId: string,
  parts: CompletedPart[],
): Promise<void> {
  const sorted = [...parts].sort((a, b) => a.partNumber - b.partNumber);
  const body =
    '<CompleteMultipartUpload>' +
    sorted
      .map((p) => {
        const cleanEtag = p.etag.replace(/^"|"$/g, '');
        return `<Part><PartNumber>${p.partNumber}</PartNumber><ETag>"${cleanEtag}"</ETag></Part>`;
      })
      .join('') +
    '</CompleteMultipartUpload>';

  const res = await signedR2Fetch({
    config,
    method: 'POST',
    key,
    queryParams: { uploadId },
    headers: { 'content-type': 'application/xml' },
    body,
  });
  if (!res.ok) {
    throw new Error(`R2 CompleteMultipartUpload failed (${res.status}): ${await res.text()}`);
  }
}

export async function abortMultipartUpload(
  config: R2Config,
  key: string,
  uploadId: string,
): Promise<void> {
  const res = await signedR2Fetch({
    config,
    method: 'DELETE',
    key,
    queryParams: { uploadId },
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`R2 AbortMultipartUpload failed (${res.status}): ${await res.text()}`);
  }
}

export async function presignGetObject(
  config: R2Config,
  key: string,
  expiresSec = 3600,
): Promise<string> {
  return await buildPresignedR2Url({
    config,
    method: 'GET',
    key,
    expiresSec,
  });
}

export async function copyObject(
  config: R2Config,
  srcKey: string,
  destKey: string,
): Promise<void> {
  const res = await signedR2Fetch({
    config,
    method: 'PUT',
    key: destKey,
    headers: {
      'x-amz-copy-source': `/${encodeRfc3986(config.bucket)}/${encodeKeyPath(srcKey)}`,
    },
  });
  if (!res.ok) {
    throw new Error(`R2 CopyObject failed (${res.status}): ${await res.text()}`);
  }
}

export async function deleteObject(config: R2Config, key: string): Promise<void> {
  const res = await signedR2Fetch({
    config,
    method: 'DELETE',
    key,
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`R2 DeleteObject failed (${res.status}): ${await res.text()}`);
  }
}
