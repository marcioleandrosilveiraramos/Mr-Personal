-- Catálogo permanente de exercícios e imagens do Mr-personal.
-- As imagens ficam independentes das fichas: excluir uma ficha não remove este cadastro.
create table if not exists public.exercise_assets (
  exercise_name text primary key,
  muscle_group text not null default 'Outros',
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.exercise_assets enable row level security;

grant select on public.exercise_assets to authenticated;
grant insert, update, delete on public.exercise_assets to authenticated;

drop policy if exists exercise_assets_read_authenticated on public.exercise_assets;
create policy exercise_assets_read_authenticated
  on public.exercise_assets
  for select
  to authenticated
  using (true);

drop policy if exists exercise_assets_admin_insert on public.exercise_assets;
create policy exercise_assets_admin_insert
  on public.exercise_assets
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists exercise_assets_admin_update on public.exercise_assets;
create policy exercise_assets_admin_update
  on public.exercise_assets
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists exercise_assets_admin_delete on public.exercise_assets;
create policy exercise_assets_admin_delete
  on public.exercise_assets
  for delete
  to authenticated
  using (public.is_admin());

create index if not exists exercise_assets_muscle_group_idx
  on public.exercise_assets (muscle_group);

create or replace function public.set_exercise_assets_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists exercise_assets_updated_at on public.exercise_assets;
create trigger exercise_assets_updated_at
  before update on public.exercise_assets
  for each row execute function public.set_exercise_assets_updated_at();
