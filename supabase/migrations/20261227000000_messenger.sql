-- Conversations Messenger lues par l'assistant. Effacées après 30 jours, jamais lisibles depuis un navigateur.
create table if not exists public.chats (
  id text primary key,               -- « messenger:<identifiant donné par Meta> »
  needs_human boolean not null default false,
  paused_until timestamptz,          -- l'assistant se tait jusque-là
  updated_at timestamptz not null default now()
);
create index if not exists idx_chats_updated on public.chats (updated_at);

create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  mid text not null unique,          -- Meta peut envoyer deux fois le même message
  chat_id text not null references public.chats (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'human')),
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_chat_messages_chat on public.chat_messages (chat_id, id desc);
create index if not exists idx_chat_messages_created on public.chat_messages (created_at);

alter table public.chats enable row level security;
alter table public.chat_messages enable row level security;
revoke all on public.chats, public.chat_messages from anon, authenticated;
grant select, insert, update, delete on public.chats, public.chat_messages to service_role;
