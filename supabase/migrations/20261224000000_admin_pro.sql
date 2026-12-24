-- Journal de l'administration : appels, notes, changements. Lu et écrit seulement par /api
-- (service_role) : aucun droit pour les navigateurs.
create table if not exists public.admin_events (
  id bigint generated always as identity primary key,
  actor text not null default '',
  action text not null,
  order_id bigint references public.orders(id) on delete cascade,
  target text not null default '',
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.admin_events enable row level security;
revoke all on public.admin_events from anon, authenticated;
grant select, insert on public.admin_events to service_role;
create index if not exists idx_admin_events_order_id on public.admin_events (order_id);
create index if not exists idx_admin_events_created_at on public.admin_events (created_at desc);

-- Empêche deux modifications simultanées d'une commande.
alter table public.orders add column if not exists rev integer not null default 0;

-- Temps réel : si la validation en deux étapes est activée, le mot de passe seul ne suffit pas.
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from private.admins where user_id = (select auth.uid()))
    and (
      coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors where user_id = (select auth.uid()) and status = 'verified')
    )
$$;
