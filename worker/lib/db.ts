import type { Env } from '../types';
import { hashBucketKey, randomId } from './crypto';
import { todayIsoDay } from '../../src/shared/dates';

export function getClientIpHint(request: Request): string {
  return request.headers.get('CF-Connecting-IP') || 'local';
}

export function isLikelyBot(userAgent: string | null): boolean {
  if (!userAgent) return true;
  return /bot|crawler|spider|whatsapp|facebookexternalhit|twitterbot|telegrambot|slackbot|preview|curl|wget|headless/i.test(
    userAgent,
  );
}

/**
 * Lightweight D1 rate limiter storing ONLY HMAC-hashed ephemeral bucket keys (no raw IPs).
 */
export async function checkRateLimit(
  env: Env,
  request: Request,
  action: string,
  limit: number,
  windowSec: number,
): Promise<boolean> {
  const nowSec = Math.floor(Date.now() / 1000);
  const bucketWindow = Math.floor(nowSec / windowSec);
  const ipHint = getClientIpHint(request);
  const secret = env.SESSION_SECRET || 'sj-rate-salt';
  const bucketKey = await hashBucketKey(`${action}:${ipHint}:${bucketWindow}`, secret);

  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (bucket_key, window_start, count)
     VALUES (?, ?, 1)
     ON CONFLICT(bucket_key) DO UPDATE SET count = count + 1
     RETURNING count`,
  )
    .bind(bucketKey, nowSec)
    .first<{ count: number }>();

  // Opportunistically prune old rate-limit buckets (> 24h) without adding write load on every hit
  if (Math.random() < 0.05) {
    env.DB.prepare(`DELETE FROM rate_limits WHERE window_start < ?`)
      .bind(nowSec - 86400)
      .run()
      .catch(() => undefined);
  }

  return (row?.count ?? 1) <= limit;
}

export async function bumpDailyMetric(
  env: Env,
  tenantId: string,
  field: 'visits' | 'dua_taps' | 'submitted_memories',
): Promise<void> {
  const dayIso = todayIsoDay();
  const vInc = field === 'visits' ? 1 : 0;
  const dInc = field === 'dua_taps' ? 1 : 0;
  const mInc = field === 'submitted_memories' ? 1 : 0;
  await env.DB.prepare(
    `INSERT INTO daily_metrics (tenant_id, day_iso, visits, dua_taps, submitted_memories)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(tenant_id, day_iso) DO UPDATE SET
       visits = visits + excluded.visits,
       dua_taps = dua_taps + excluded.dua_taps,
       submitted_memories = submitted_memories + excluded.submitted_memories`,
  )
    .bind(tenantId, dayIso, vInc, dInc, mInc)
    .run();
}

export async function createNotification(
  env: Env,
  params: {
    scope: 'admin' | 'tenant';
    tenantId: string | null;
    type: string;
    title: string;
    body: string;
    linkPath: string;
  },
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO notifications (id, scope, tenant_id, type, title, body, link_path, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
  )
    .bind(
      randomId(10),
      params.scope,
      params.tenantId,
      params.type,
      params.title,
      params.body,
      params.linkPath,
      new Date().toISOString(),
    )
    .run();
}

export async function verifyTurnstile(env: Env, token: string | undefined, request: Request): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  try {
    const form = new FormData();
    form.append('secret', env.TURNSTILE_SECRET_KEY);
    form.append('response', token);
    const ip = request.headers.get('CF-Connecting-IP');
    if (ip) form.append('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

export function getSiteOrigin(env: Env, request: Request): string {
  const configured = (env.PUBLIC_SITE_URL ?? '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  return new URL(request.url).origin;
}

/**
 * Cloudflare D1 returns SQLite BLOB columns as plain JS number[] arrays,
 * while Node SQLite returns Uint8Array / ArrayBuffer. Normalize all forms safely.
 */
export function toUint8Array(raw: unknown): Uint8Array<ArrayBuffer> {
  if (raw instanceof Uint8Array) {
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    return copy;
  }
  if (raw instanceof ArrayBuffer) {
    return new Uint8Array(raw.slice(0));
  }
  if (ArrayBuffer.isView(raw)) {
    const view = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
    const copy = new Uint8Array(view.byteLength);
    copy.set(view);
    return copy;
  }
  if (Array.isArray(raw)) {
    return Uint8Array.from(raw);
  }
  return new Uint8Array(0);
}

export function bytesToDataUrl(mime: string, raw: unknown): string {
  const bytes = toUint8Array(raw);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `data:${mime};base64,${btoa(bin)}`;
}

// Version query string busts stale 1-year immutable caches for /media/:id
export const MEDIA_URL_VERSION = 'v=2';

export function buildMediaUrl(blobId: string): string {
  return `/media/${blobId}?${MEDIA_URL_VERSION}`;
}
