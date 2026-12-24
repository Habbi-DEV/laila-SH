-- Réglages de la boutique (livraison offerte, codes promo, pixels) et avis des clientes.
-- Lus et écrits seulement par /api (service_role) : aucun droit pour les navigateurs.
create table if not exists public.shop_settings (
  id smallint primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.shop_settings enable row level security;
revoke all on public.shop_settings from anon, authenticated;
grant select, insert, update on public.shop_settings to service_role;

create table if not exists public.reviews (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  order_id bigint not null references public.orders(id) on delete cascade,
  name text not null default '',
  rating smallint not null check (rating between 1 and 5),
  text text not null default '',
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (order_id, product_id)
);
alter table public.reviews enable row level security;
revoke all on public.reviews from anon, authenticated;
grant select, insert, update, delete on public.reviews to service_role;
create index if not exists idx_reviews_product_id on public.reviews (product_id);
