export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SESSION_SECRET?: string;
  ADMIN_PASSWORD?: string;
  TURNSTILE_SECRET_KEY?: string;
  VAPID_SUBJECT?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  PUBLIC_SITE_URL?: string;
  PUBLIC_SUPPORT_WHATSAPP?: string;
  AUDIO_ENABLED?: string;
}

export interface TenantRow {
  id: string;
  slug: string;
  name: string;
  title: string;
  gender: 'male' | 'female';
  birth_date: string | null;
  death_date: string;
  hijri_offset: number;
  photo_blob_id: string | null;
  photo_tone: 'natural' | 'mono';
  password_hash: string;
  password_salt: string;
  status: 'pending' | 'active' | 'expired' | 'suspended' | 'deleted';
  plan_type: 'launch-free' | 'pay-once' | 'annual';
  expires_at: string | null;
  paid_at: string | null;
  dua_total: number;
  last_dua_milestone: number;
  created_at: string;
  updated_at: string;
  activated_at: string | null;
}

export interface MemoryRow {
  id: string;
  tenant_id: string;
  author_name: string;
  relation_tag: string;
  body: string;
  status: 'pending' | 'approved' | 'hidden';
  created_at: string;
}
