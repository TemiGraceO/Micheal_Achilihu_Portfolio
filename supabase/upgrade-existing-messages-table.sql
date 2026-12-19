-- UPGRADE for a Supabase project that ALREADY has a public.messages table from the earlier site
-- (id uuid, name, email, topic, message, is_read, created_at, and a public "Visitors can send a message" rule).
-- Run this INSTEAD of migrations/20261216120000_contact_messages.sql in that project (kept outside the
-- migrations folder on purpose, because a brand-new project needs the original file, not this one):
-- SQL Editor, New query, paste this whole file, Run.
--
-- What it does:
--   * keeps the existing table and every message in it (nothing is deleted)
--   * adds the missing sender_hash column (used only for the 3-messages-in-10-minutes limit)
--   * creates the inbox_owners list and the owner check
--   * replaces the four old access rules, so the public can no longer write straight into the
--     database (new messages arrive only through the send-message function, after the human check)
-- Safe to run again.

-- 1. Who may read the inbox (add your email afterwards, see the last line)
create table if not exists public.inbox_owners (
  email text primary key check (email = lower(email))
);
alter table public.inbox_owners enable row level security;
revoke all on public.inbox_owners from anon, authenticated;

-- 2. Bring the existing messages table up to date (no data is changed)
alter table public.messages alter column id set default gen_random_uuid();
alter table public.messages alter column created_at set default now();
alter table public.messages alter column is_read set default false;
alter table public.messages alter column topic set default 'Something else';
alter table public.messages add column if not exists sender_hash text
  check (sender_hash is null or char_length(sender_hash) = 64);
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

-- 4. Access rules. First remove the four old rules from the earlier setup ...
drop policy if exists "Visitors can send a message" on public.messages;
drop policy if exists "Owner can read messages" on public.messages;
drop policy if exists "Owner can update messages" on public.messages;
drop policy if exists "Owner can delete messages" on public.messages;

-- ... then set the new ones: the public can never read or write messages directly,
-- and only an inbox owner can read, mark read or unread, and delete.
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant select, delete on public.messages to authenticated;
grant update (is_read) on public.messages to authenticated;

drop policy if exists "owner reads messages" on public.messages;
create policy "owner reads messages" on public.messages
  for select to authenticated using (public.is_inbox_owner());

drop policy if exists "owner marks messages read" on public.messages;
create policy "owner marks messages read" on public.messages
  for update to authenticated using (public.is_inbox_owner()) with check (public.is_inbox_owner());

drop policy if exists "owner deletes messages" on public.messages;
create policy "owner deletes messages" on public.messages
  for delete to authenticated using (public.is_inbox_owner());

-- 5. Retention helper: clears the spam-limit hash after 30 days and removes messages older
--    than 24 months. It runs only when you call it:  select public.tidy_old_messages();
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
