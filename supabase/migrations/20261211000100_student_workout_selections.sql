-- Salva a ficha de treino escolhida por cada aluno.
-- Execute este arquivo no SQL Editor do projeto Supabase antes de usar a nova versão.
create table if not exists public.student_workout_selections (
  student_id uuid primary key references auth.users(id) on delete cascade,
  workout_id text not null,
  updated_at timestamptz not null default now()
);

alter table public.student_workout_selections enable row level security;

drop policy if exists "Students can read own workout selection" on public.student_workout_selections;
create policy "Students can read own workout selection"
on public.student_workout_selections
for select
to authenticated
using (student_id = auth.uid());

drop policy if exists "Students can insert own assigned workout selection" on public.student_workout_selections;
create policy "Students can insert own assigned workout selection"
on public.student_workout_selections
for insert
to authenticated
with check (
  student_id = auth.uid()
  and exists (
    select 1 from public.workouts w
    where w.id::text = workout_id
      and w.student_id = auth.uid()
  )
);

drop policy if exists "Students can update own assigned workout selection" on public.student_workout_selections;
create policy "Students can update own assigned workout selection"
on public.student_workout_selections
for update
to authenticated
using (student_id = auth.uid())
with check (
  student_id = auth.uid()
  and exists (
    select 1 from public.workouts w
    where w.id::text = workout_id
      and w.student_id = auth.uid()
  )
);

drop policy if exists "Students can delete own workout selection" on public.student_workout_selections;
create policy "Students can delete own workout selection"
on public.student_workout_selections
for delete
to authenticated
using (student_id = auth.uid());
