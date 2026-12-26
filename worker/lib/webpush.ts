import type { Env } from '../types';

function b64UrlEncode(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Dependency-free VAPID JWT signer (ES256 / P-256) using Web Crypto API.
 * Sends a privacy-safe empty tickle push (zero PII sent through FCM/APNs, minimal Worker CPU).
 */
async function buildVapidAuthHeader(
  endpoint: string,
  subject: string,
  publicKeyB64: string,
  privateKeyB64: string,
): Promise<string> {
  const url = new URL(endpoint);
  const aud = `${url.protocol}//${url.host}`;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;

  const headerB64 = b64UrlEncode(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payloadB64 = b64UrlEncode(new TextEncoder().encode(JSON.stringify({ aud, exp, sub: subject })));
  const unsigned = `${headerB64}.${payloadB64}`;

  const pubRaw = b64UrlDecode(publicKeyB64);
  if (pubRaw.length !== 65 || pubRaw[0] !== 4) {
    throw new Error('Invalid VAPID public key format');
  }
  const x = b64UrlEncode(pubRaw.slice(1, 33));
  const y = b64UrlEncode(pubRaw.slice(33, 65));

  const jwk: JsonWebKey = {
    kty: 'EC',
    crv: 'P-256',
    x,
    y,
    d: privateKeyB64,
    ext: true,
    key_ops: ['sign'],
  };

  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );

  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned)),
  );

  const jwt = `${unsigned}.${b64UrlEncode(sig)}`;
  return `vapid t=${jwt}, k=${publicKeyB64}`;
}

export async function dispatchPushTickle(
  env: Env,
  scope: 'admin' | 'tenant',
  tenantId: string | null,
): Promise<void> {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return;

  const query =
    scope === 'admin'
      ? env.DB.prepare(`SELECT id, endpoint FROM push_subscriptions WHERE scope = 'admin'`).all<{
          id: string;
          endpoint: string;
        }>()
      : env.DB.prepare(
          `SELECT id, endpoint FROM push_subscriptions WHERE scope = 'tenant' AND tenant_id = ?`,
        )
          .bind(tenantId)
          .all<{ id: string; endpoint: string }>();

  const { results } = await query;
  if (!results || results.length === 0) return;

  for (const sub of results) {
    try {
      const authHeader = await buildVapidAuthHeader(
        sub.endpoint,
        VAPID_SUBJECT,
        VAPID_PUBLIC_KEY,
        VAPID_PRIVATE_KEY,
      );
      const res = await fetch(sub.endpoint, {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          TTL: '86400',
          'Content-Length': '0',
        },
      });
      if (res.status === 404 || res.status === 410) {
        await env.DB.prepare(`DELETE FROM push_subscriptions WHERE id = ?`).bind(sub.id).run();
      }
    } catch {
      // Best-effort push; in-dashboard notification feed remains guaranteed.
    }
  }
}
