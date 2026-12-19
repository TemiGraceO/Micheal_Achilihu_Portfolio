// Supabase Edge Function entry point. The logic lives in handler.ts so it can be tested offline.
import { handle, type Env } from './handler.ts';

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
