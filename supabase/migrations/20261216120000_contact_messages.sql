-- Contact form messages for michealachilihu.com
-- Run once in Supabase: SQL Editor, New query, paste this whole file, Run.
-- Safe to run again: every statement checks before it creates or changes anything,
-- and nothing here deletes or overwrites existing messages.

-- 1. Who may read the inbox. Add your sign-in email afterwards (see step 6),
--    so no email address is written in this public file.
create table if not exists public.inbox_owners (
  email text primary key check (email = lower(email))
);
alter table public.inbox_owners enable row level security;
-- No policies on purpose: nobody can read or change this table through the website.
revoke all on public.inbox_owners from anon, authenticated;

-- 2. The messages
create table if not exists public.messages (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  name        text not null check (char_length(name) between 1 and 200),
  email       text not null check (char_length(email) between 3 and 320 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  topic       text not null default 'Something else'
              check (topic in ('Speaking', 'Mentoring', 'Professional opportunity', 'Something else')),
  message     text not null check (char_length(message) between 1 and 5000),
  is_read     boolean not null default false,
  sender_hash text check (sender_hash is null or char_length(sender_hash) = 64)
);
comment on column public.messages.sender_hash is
  'One-way hash of the sender''s network address, used only to limit repeated sending. Not reversible.';

create index if not exists messages_created_at_idx on public.messages (created_at desc);
create index if not exists messages_sender_recent_idx on public.messages (sender_hash, created_at desc);

-- 3. True only for a signed-in inbox owner
create or replace function public.is_inbox_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.inbox_owners o
    where o.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_inbox_owner() from public;
grant execute on function public.is_inbox_owner() to authenticated;

-- 4. Row level security: the public can never read or write messages directly.
--    New messages arrive only through the send-message Edge Function, which uses
--    the server-side key after checking the human check and the input.
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant select, delete on public.messages to authenticated;
grant update (is_read) on public.messages to authenticated;   -- the owner can only mark read or unread

drop policy if exists "owner reads messages" on public.messages;
create policy "owner reads messages" on public.messages
  for select to authenticated using (public.is_inbox_owner());

drop policy if exists "owner marks messages read" on public.messages;
create policy "owner marks messages read" on public.messages
  for update to authenticated using (public.is_inbox_owner()) with check (public.is_inbox_owner());

drop policy if exists "owner deletes messages" on public.messages;
create policy "owner deletes messages" on public.messages
  for delete to authenticated using (public.is_inbox_owner());

-- 5. Retention: removes messages older than 24 months, and the spam-limit hash
--    after 30 days. Nothing runs automatically until you schedule it (see the
--    deployment guide); you can also run  select public.tidy_old_messages();  by hand.
create or replace function public.tidy_old_messages()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.messages set sender_hash = null
   where sender_hash is not null and created_at < now() - interval '30 days';
  delete from public.messages where created_at < now() - interval '24 months';
$$;
revoke all on function public.tidy_old_messages() from public, anon, authenticated;

-- 6. After running this file, add your own sign-in email (lower case) once:
--    insert into public.inbox_owners (email) values ('you@example.com') on conflict do nothing;
