// Supabase Edge Function entry point. The logic lives in handler.ts so it can be tested offline.
import { handle, type Env } from './handler.ts';

const env = (): Env => ({
  SUPABASE_URL: Deno.env.get('SUPABASE_URL'),
  SUPABASE_SERVICE_ROLE_KEY: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  TURNSTILE_SECRET_KEY: Deno.env.get('TURNSTILE_SECRET_KEY'),
  RESEND_API_KEY: Deno.env.get('RESEND_API_KEY'),
  CONTACT_TO_EMAIL: Deno.env.get('CONTACT_TO_EMAIL'),
  CONTACT_FROM_EMAIL: Deno.env.get('CONTACT_FROM_EMAIL'),
  ALLOWED_ORIGINS: Deno.env.get('ALLOWED_ORIGINS'),
  RATE_LIMIT_SALT: Deno.env.get('RATE_LIMIT_SALT'),
});

Deno.serve((req) => handle(req, env()));
