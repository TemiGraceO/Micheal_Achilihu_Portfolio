import { handle, validate } from '../supabase/functions/send-message/handler.ts';
const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'srv', TURNSTILE_SECRET_KEY: 'ts' };
const ORIGIN = 'https://michealachilihu.com';
type Opt = { human?: boolean; host?: string; tsDown?: boolean; count?: number; countFail?: boolean; dbOk?: boolean; mailOk?: boolean };
const mock = (o: Opt = {}) => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.includes('turnstile')) { if (o.tsDown) return new Response('', { status: 500 }); return Response.json({ success: o.human ?? true, hostname: o.host ?? 'michealachilihu.com' }); }
    if (url.includes('/rest/v1/messages?select')) { if (o.countFail) return new Response('', { status: 500 }); return new Response('[]', { headers: { 'content-range': `0-0/${o.count ?? 0}` } }); }
    if (url.endsWith('/rest/v1/messages')) return new Response('', { status: o.dbOk === false ? 500 : 201 });
    if (url.includes('resend')) return new Response('{}', { status: o.mailOk === false ? 500 : 200 });
    throw new Error('unexpected ' + url);
  }) as typeof fetch;
  return { f, calls };
};
const good = { name: '  Ada Obi ', email: 'Ada@Example.com ', topic: 'Speaking', message: ' Hello there ', token: 'tok' };
const post = (body: unknown, origin: string | null = ORIGIN, raw?: string) => new Request('https://proj.supabase.co/functions/v1/send-message', { method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}), 'cf-connecting-ip': '1.2.3.4' }, body: raw ?? JSON.stringify(body) });
const eq = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };

Deno.test('preflight from the site is allowed', async () => { const r = await handle(new Request('https://x', { method: 'OPTIONS', headers: { origin: ORIGIN } }), ENV, mock().f); eq(r.status, 204, 'status'); eq(r.headers.get('access-control-allow-origin'), ORIGIN, 'acao'); });
Deno.test('GET is refused', async () => { const r = await handle(new Request('https://x'), ENV, mock().f); eq(r.status, 405, 'status'); eq((await r.json()).error, 'method_not_allowed', 'err'); });
Deno.test('other websites are refused', async () => { const r = await handle(post(good, 'https://evil.example'), ENV, mock().f); eq(r.status, 403, 'status'); eq((await r.json()).error, 'origin_not_allowed', 'err'); });
Deno.test('missing secrets give a clear 503', async () => { const r = await handle(post(good), {}, mock().f); eq(r.status, 503, 'status'); eq((await r.json()).error, 'not_configured', 'err'); });
Deno.test('oversized body is refused', async () => { const r = await handle(post(null, ORIGIN, 'x'.repeat(20001)), ENV, mock().f); eq(r.status, 413, 'status'); });
Deno.test('broken JSON is refused', async () => { const r = await handle(post(null, ORIGIN, '{oops'), ENV, mock().f); eq(r.status, 400, 'status'); eq((await r.json()).error, 'invalid_json', 'err'); });
Deno.test('invalid fields are named', async () => { const r = await handle(post({ ...good, email: 'nope', message: '', topic: 'Spam' }), ENV, mock().f); const j = await r.json(); eq(r.status, 400, 'status'); eq(j.error, 'invalid', 'err'); eq(Object.keys(j.fields).sort(), ['email', 'message', 'topic'], 'fields'); });
Deno.test('missing human token is a human error', async () => { const r = await handle(post({ ...good, token: '' }), ENV, mock().f); eq(r.status, 400, 'status'); eq((await r.json()).error, 'human', 'err'); });
Deno.test('failed human check: 403 and nothing saved', async () => { const m = mock({ human: false }); const r = await handle(post(good), ENV, m.f); eq(r.status, 403, 'status'); eq(m.calls.some((c) => c.url.endsWith('/messages')), false, 'no insert'); });
Deno.test('token issued for another website is refused', async () => { const r = await handle(post(good), ENV, mock({ host: 'evil.example' }).f); eq(r.status, 403, 'status'); });
Deno.test('Cloudflare unreachable gives 502, nothing saved', async () => { const m = mock({ tsDown: true }); const r = await handle(post(good), ENV, m.f); eq(r.status, 502, 'status'); eq(m.calls.length, 1, 'only turnstile called'); });
Deno.test('fourth message in 10 minutes is limited', async () => { const m = mock({ count: 3 }); const r = await handle(post(good), ENV, m.f); eq(r.status, 429, 'status'); eq(m.calls.some((c) => c.url.endsWith('/messages')), false, 'no insert'); });
Deno.test('saved, cleaned and hashed; no email service configured', async () => {
  const m = mock(); const logs: string[] = []; const orig = console.log; console.log = (s: string) => logs.push(s);
  const r = await handle(post(good), ENV, m.f); console.log = orig;
  const j = await r.json(); eq([r.status, j], [200, { ok: true, saved: true, emailed: false }], 'reply');
  const ins = JSON.parse(m.calls.find((c) => c.url.endsWith('/messages'))!.init!.body as string);
  eq([ins.name, ins.email, ins.message, ins.topic], ['Ada Obi', 'ada@example.com', 'Hello there', 'Speaking'], 'cleaned');
  eq(/^[0-9a-f]{64}$/.test(ins.sender_hash), true, 'hash'); eq(JSON.stringify(ins).includes('1.2.3.4'), false, 'no raw ip stored');
  eq(logs.join(' ').match(/ada|hello/i), null, 'logs hold no personal data');
});
Deno.test('with Resend: email sent with reply-to', async () => { const m = mock(); const r = await handle(post(good), { ...ENV, RESEND_API_KEY: 'rk', CONTACT_TO_EMAIL: 'me@x.com', CONTACT_FROM_EMAIL: 'site@x.com' }, m.f); eq((await r.json()).emailed, true, 'emailed'); const mail = JSON.parse(m.calls.find((c) => c.url.includes('resend'))!.init!.body as string); eq(mail.reply_to, 'ada@example.com', 'reply_to'); });
Deno.test('database down but email sent: still accepted', async () => { const r = await handle(post(good), { ...ENV, RESEND_API_KEY: 'rk', CONTACT_TO_EMAIL: 'me@x.com', CONTACT_FROM_EMAIL: 'site@x.com' }, mock({ dbOk: false }).f); eq([r.status, await r.json()], [200, { ok: true, saved: false, emailed: true }], 'reply'); });
Deno.test('database down and no email: 500 so the site falls back', async () => { const r = await handle(post(good), ENV, mock({ dbOk: false }).f); eq(r.status, 500, 'status'); eq((await r.json()).error, 'save_failed', 'err'); });
Deno.test('limit counter failure never blocks a person', async () => { const r = await handle(post(good), ENV, mock({ countFail: true }).f); eq(r.status, 200, 'status'); });
Deno.test('validate keeps limits', () => { eq(validate({ ...good, name: 'x'.repeat(201) }).errors, { name: 'too_long' }, 'name'); eq(validate({ ...good, message: 'x'.repeat(5001) }).errors, { message: 'too_long' }, 'msg'); eq(validate('nonsense').errors?.email, 'invalid', 'garbage'); });
const dbCallHeaders = (m: ReturnType<typeof mock>) => new Headers(m.calls.find((c) => c.url.endsWith('/rest/v1/messages'))!.init!.headers as HeadersInit);
Deno.test('new secret key goes in apikey only, never as a Bearer token', async () => {
  const m = mock(); const r = await handle(post(good), { ...ENV, SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_abc' }, m.f); eq(r.status, 200, 'status');
  const h = dbCallHeaders(m); eq(h.get('apikey'), 'sb_secret_abc', 'apikey'); eq(h.get('authorization'), null, 'no bearer');
});
Deno.test('legacy service_role key still sent as apikey and Bearer', async () => {
  const m = mock(); const r = await handle(post(good), { ...ENV, SUPABASE_SERVICE_ROLE_KEY: 'eyJlegacy' }, m.f); eq(r.status, 200, 'status');
  const h = dbCallHeaders(m); eq(h.get('apikey'), 'eyJlegacy', 'apikey'); eq(h.get('authorization'), 'Bearer eyJlegacy', 'bearer');
});
Deno.test('database refusal is logged with its reason but no personal data, and the visitor still gets an answer', async () => {
  const f = (async (url: string) => {
    if (url.includes('turnstile')) return Response.json({ success: true, hostname: 'michealachilihu.com' });
    if (url.includes('/rest/v1/')) return Response.json({ code: '42501', message: 'permission denied for table messages', details: 'Failing row contains (Ada Obi, ada@example.com, Hello there)' }, { status: 403 });
    throw new Error('unexpected ' + url);
  }) as typeof fetch;
  const logs: string[] = []; const orig = console.log; console.log = (s: string) => logs.push(s);
  const r = await handle(post(good), { ...ENV, SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_abc' }, f); console.log = orig;
  eq(r.status, 500, 'status'); const all = logs.join('\n');
  eq(all.includes('"step":"count"') && all.includes('"step":"save"'), true, 'both steps logged');
  eq(all.includes('42501') && all.includes('permission denied for table messages'), true, 'reason logged');
  eq(all.includes('"keyKind":"secret"'), true, 'key kind logged');
  eq(/ada|hello|sb_secret_abc/i.test(all), false, 'no personal data or key in logs');
});
