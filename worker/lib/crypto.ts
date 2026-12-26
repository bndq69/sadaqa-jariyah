const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

export function randomId(byteLen = 12): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

/**
 * PBKDF2-SHA256 with random per-user salt (100,000 iterations — Cloudflare Workers compatible).
 */
export async function hashPassword(password: string, existingSaltB64?: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = existingSaltB64
    ? base64UrlToBytes(existingSaltB64)
    : crypto.getRandomValues(new Uint8Array(16));

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );

  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );

  return {
    hash: bytesToBase64Url(new Uint8Array(derived)),
    salt: bytesToBase64Url(saltBytes),
  };
}

export async function verifyPassword(password: string, expectedHash: string, salt: string): Promise<boolean> {
  if (!password || !expectedHash || !salt) return false;
  const computed = await hashPassword(password, salt);
  return constantTimeEqual(computed.hash, expectedHash);
}

export interface SessionPayload {
  scope: 'admin' | 'tenant';
  tenantId?: string;
  slug?: string;
  exp: number;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function signSessionToken(payload: SessionPayload, secret: string): Promise<string> {
  const data = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(data)));
  return `${data}.${bytesToBase64Url(sig)}`;
}

export async function verifySessionToken(token: string | undefined | null, secret: string): Promise<SessionPayload | null> {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;

  try {
    const key = await importHmacKey(secret);
    const expectedSig = bytesToBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(data))));
    if (!constantTimeEqual(sig, expectedSig)) return null;

    const payload = JSON.parse(decoder.decode(base64UrlToBytes(data))) as SessionPayload;
    if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now()) return null;
    if (payload.scope !== 'admin' && payload.scope !== 'tenant') return null;
    if (payload.scope === 'tenant' && (!payload.tenantId || !payload.slug)) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function hashBucketKey(raw: string, secret: string): Promise<string> {
  const key = await importHmacKey(secret || 'sj-ephemeral-bucket');
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(raw)));
  return bytesToBase64Url(digest).slice(0, 24);
}
