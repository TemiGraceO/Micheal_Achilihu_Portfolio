// send-message, ALL IN ONE FILE for pasting into the Supabase dashboard editor.
// Made from functions/send-message/handler.ts and index.ts (same code, joined). If you edit the function,
// edit those two files and make this copy again, so they never drift apart.

// send-message: receives the contact form, checks it, saves it and emails Micheal.
// Every reply is JSON: { ok: boolean, saved?: boolean, emailed?: boolean, error?: string, fields?: {...} }

export type Env = {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string; // the server-side database key (sb_secret_ or legacy service_role); never sent to browsers
  TURNSTILE_SECRET_KEY?: string;      // Cloudflare Turnstile secret key
  RESEND_API_KEY?: string;            // optional: sends the notification email from the server
  CONTACT_TO_EMAIL?: string;          // where notifications go (your inbox)
  CONTACT_FROM_EMAIL?: string;        // a sender on a domain verified in Resend
  ALLOWED_ORIGINS?: string;           // comma separated; defaults to the live site addresses
  RATE_LIMIT_SALT?: string;           // any long random text; makes the sender hash unguessable
};

const DEFAULT_ORIGINS = ['https://michealachilihu.com', 'https://www.michealachilihu.com'];
const TOPICS = ['Speaking', 'Mentoring', 'Professional opportunity', 'Something else'];
const MAX_BODY = 20_000;      // bytes
const LIMIT_COUNT = 3;        // messages allowed from one sender ...
const LIMIT_MINUTES = 10;     // ... within this many minutes
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type Fetch = typeof fetch;
type Fields = { name: string; email: string; topic: string; message: string; token: string };

const origins = (env: Env) =>
  (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean).concat(DEFAULT_ORIGINS);

const cors = (origin: string | null, env: Env): Record<string, string> => {
  const allowed = origin && origins(env).includes(origin) ? origin : DEFAULT_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
};

const reply = (status: number, body: Record<string, unknown>, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

const log = (event: string, data: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ fn: 'send-message', event, ...data })); // never logs names, emails or message text

export function validate(input: unknown): { fields?: Fields; errors?: Record<string, string> } {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const fields: Fields = {
    name: str(o.name), email: str(o.email).toLowerCase(), topic: str(o.topic) || 'Something else',
    message: str(o.message), token: typeof o.token === 'string' ? o.token : '',
  };
  const errors: Record<string, string> = {};
  if (!fields.name) errors.name = 'required';
  else if (fields.name.length > 200) errors.name = 'too_long';
  if (!EMAIL_RE.test(fields.email) || fields.email.length > 320) errors.email = 'invalid';
  if (!TOPICS.includes(fields.topic)) errors.topic = 'invalid';
  if (!fields.message) errors.message = 'required';
  else if (fields.message.length > 5000) errors.message = 'too_long';
  if (!fields.token || fields.token.length > 2048) errors.token = 'missing';
  return Object.keys(errors).length ? { errors } : { fields };
}

async function sha256(text: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function verifyHuman(token: string, ip: string, env: Env, f: Fetch) {
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET_KEY || '');
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  const r = await f('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  if (!r.ok) throw new Error('turnstile_unreachable');
  const j = await r.json();
  if (!j.success) return false;
  const hosts = origins(env).map((o) => new URL(o).hostname);
  return !j.hostname || hosts.includes(j.hostname);
}

const rest = (env: Env, path: string) => `${(env.SUPABASE_URL || '').replace(/\/$/, '')}/rest/v1/${path}`;
// New secret keys (sb_secret_...) go only in the apikey header; Supabase rejects them as a Bearer token.
// Legacy service_role keys are JWTs (they start with eyJ) and also go in Authorization, as before.
const dbHeaders = (env: Env): Record<string, string> => {
  const key = env.SUPABASE_SERVICE_ROLE_KEY || '';
  const h: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
  return h;
};

async function recentCount(hash: string, env: Env, f: Fetch) {
  const since = new Date(Date.now() - LIMIT_MINUTES * 60_000).toISOString();
  const r = await f(rest(env, `messages?select=id&sender_hash=eq.${hash}&created_at=gte.${encodeURIComponent(since)}`), {
    headers: { ...dbHeaders(env), Prefer: 'count=exact', Range: '0-0' },
  });
  if (!r.ok) throw new Error('db_count_failed');
  const total = Number((r.headers.get('content-range') || '*/0').split('/')[1]);
  return Number.isFinite(total) ? total : 0;
}

async function save(fields: Fields, hash: string, env: Env, f: Fetch) {
  const r = await f(rest(env, 'messages'), {
    method: 'POST',
    headers: { ...dbHeaders(env), Prefer: 'return=minimal' },
    body: JSON.stringify({ name: fields.name, email: fields.email, topic: fields.topic, message: fields.message, sender_hash: hash }),
  });
  return r.ok;
}

async function notify(fields: Fields, env: Env, f: Fetch) {
  if (!env.RESEND_API_KEY || !env.CONTACT_TO_EMAIL || !env.CONTACT_FROM_EMAIL) return false;
  const r = await f('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.CONTACT_FROM_EMAIL,
      to: [env.CONTACT_TO_EMAIL],
      reply_to: fields.email,
      subject: `New message (${fields.topic}) from ${fields.name.slice(0, 80)}`,
      text: `${fields.message}\n\nFrom: ${fields.name}\nEmail: ${fields.email}\nTopic: ${fields.topic}\n\nReply to this email to answer. All messages: https://michealachilihu.com/inbox/`,
    }),
  });
  return r.ok;
}

export async function handle(req: Request, env: Env, f: Fetch = fetch): Promise<Response> {
  const origin = req.headers.get('origin');
  const h = cors(origin, env);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return reply(405, { ok: false, error: 'method_not_allowed' }, h);
  if (origin && !origins(env).includes(origin)) return reply(403, { ok: false, error: 'origin_not_allowed' }, h);
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.TURNSTILE_SECRET_KEY) {
    log('misconfigured');
    return reply(503, { ok: false, error: 'not_configured' }, h);
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY) return reply(413, { ok: false, error: 'too_large' }, h);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return reply(400, { ok: false, error: 'invalid_json' }, h); }

  const { fields, errors } = validate(body);
  if (!fields) return reply(400, { ok: false, error: errors!.token ? 'human' : 'invalid', fields: errors }, h);

  const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  try {
    if (!(await verifyHuman(fields.token, ip, env, f))) { log('human_failed'); return reply(403, { ok: false, error: 'human' }, h); }
  } catch {
    log('human_check_unavailable');
    return reply(502, { ok: false, error: 'human_check_unavailable' }, h);
  }

  const hash = await sha256(`${env.RATE_LIMIT_SALT || env.SUPABASE_URL}:${ip || 'unknown'}`);
  try {
    if ((await recentCount(hash, env, f)) >= LIMIT_COUNT) { log('rate_limited'); return reply(429, { ok: false, error: 'rate_limited' }, h); }
  } catch { log('rate_check_failed'); /* never block a genuine person because the counter failed */ }

  const saved = await save(fields, hash, env, f).catch(() => false);
  const emailed = await notify(fields, env, f).catch(() => false);
  log('received', { saved, emailed, topic: fields.topic });
  if (!saved && !emailed) return reply(500, { ok: false, error: 'save_failed', saved, emailed }, h);
  return reply(200, { ok: true, saved, emailed }, h);
}

// ---- entry point ----
// The server-side database key. Supabase provides it automatically: newer projects as the
// SUPABASE_SECRET_KEYS list (keys starting sb_secret_), older ones as the legacy SUPABASE_SERVICE_ROLE_KEY.
// The new kind is used when present, because Supabase is retiring the legacy keys.
const serverKey = (): string | undefined => {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}') as Record<string, string>;
    const key = keys.default || Object.values(keys)[0];
    if (key) return key;
  } catch (_) { /* fall back to the legacy key below */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
};

const env = (): Env => ({
  SUPABASE_URL: Deno.env.get('SUPABASE_URL'),
  SUPABASE_SERVICE_ROLE_KEY: serverKey(),
  TURNSTILE_SECRET_KEY: Deno.env.get('TURNSTILE_SECRET_KEY'),
  RESEND_API_KEY: Deno.env.get('RESEND_API_KEY'),
  CONTACT_TO_EMAIL: Deno.env.get('CONTACT_TO_EMAIL'),
  CONTACT_FROM_EMAIL: Deno.env.get('CONTACT_FROM_EMAIL'),
  ALLOWED_ORIGINS: Deno.env.get('ALLOWED_ORIGINS'),
  RATE_LIMIT_SALT: Deno.env.get('RATE_LIMIT_SALT'),
});

Deno.serve((req) => handle(req, env()));
