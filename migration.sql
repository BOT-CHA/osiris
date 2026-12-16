begin;

alter table public.reservations
  add column if not exists clients jsonb not null default '[]'::jsonb;

-- Supprime les anciennes limites (noms des RP, numéros de table, nombre de clients)
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.reservations'::regclass and contype = 'c'
  loop
    execute format('alter table public.reservations drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.reservations
  add constraint reservations_guests_check check (guests between 1 and 60),
  add constraint reservations_budget_check check (budget >= 0),
  add constraint reservations_clients_check check (jsonb_typeof(clients) = 'array');

grant select (clients), update (clients) on public.reservations to authenticated;

commit;
notify pgrst, 'reload schema';
