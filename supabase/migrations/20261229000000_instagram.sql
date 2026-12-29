-- Clé Instagram renouvelée par le serveur (elle expire au bout de 60 jours). Chiffrée, jamais lisible depuis un navigateur.
create table if not exists public.channel_tokens (
  channel text primary key,
  source text not null,              -- empreinte de la clé mise dans Vercel : si elle change, la nouvelle gagne
  token text not null,
  refreshed_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.channel_tokens enable row level security;
revoke all on public.channel_tokens from anon, authenticated;
grant select, insert, update, delete on public.channel_tokens to service_role;
