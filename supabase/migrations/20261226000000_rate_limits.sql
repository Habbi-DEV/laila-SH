-- Compteur de tentatives partagé par tous les serveurs (commandes, suivi, codes promo, avis).
-- Les clés sont des empreintes : ni adresse IP ni téléphone en clair. Effacées après 24 h.
create table if not exists public.rate_hits (
  key text not null,
  at timestamptz not null default now()
);
create index if not exists idx_rate_hits_key_at on public.rate_hits (key, at);
create index if not exists idx_rate_hits_at on public.rate_hits (at);
alter table public.rate_hits enable row level security;
revoke all on public.rate_hits from anon, authenticated;
grant select, insert, delete on public.rate_hits to service_role;

-- true : tentative acceptée et comptée. Le verrou empêche deux requêtes simultanées de passer ensemble.
create or replace function public.take_hit(p_key text, p_max integer, p_seconds integer) returns boolean
language plpgsql set search_path to '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_key, 0));
  delete from public.rate_hits where at < now() - interval '1 day';
  if (select count(*) from public.rate_hits where key = p_key and at > now() - make_interval(secs => p_seconds)) >= p_max then
    return false;
  end if;
  insert into public.rate_hits (key) values (p_key);
  return true;
end $$;
revoke all on function public.take_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.take_hit(text, integer, integer) to service_role;

-- Une nouvelle table ou fonction n'est plus ouverte aux navigateurs par défaut.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
