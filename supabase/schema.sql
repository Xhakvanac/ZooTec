-- ============================================================================
-- ZooTec — Esquema de Base de Datos Compartida en Supabase (PostgreSQL)
-- Ejecuta este script en Supabase -> SQL Editor -> New query -> Run
-- ============================================================================

create table if not exists public.ontologies (
  id text primary key,
  file_name text not null,
  animal_name text not null,
  author text not null default 'Integrante del Grupo',
  accent_color text not null default '#16a34a',
  image_url text,
  individual_images jsonb not null default '{}'::jsonb,
  emoji text not null default '🐾',
  raw_text text not null,
  created_at timestamptz not null default now()
);

-- Habilita Row Level Security (RLS) con acceso público para la demo colaborativa
alter table public.ontologies enable row level security;

drop policy if exists "Lectura publica de ontologias" on public.ontologies;
create policy "Lectura publica de ontologias"
  on public.ontologies
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Insercion publica de ontologias" on public.ontologies;
create policy "Insercion publica de ontologias"
  on public.ontologies
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Actualizacion publica de ontologias" on public.ontologies;
create policy "Actualizacion publica de ontologias"
  on public.ontologies
  for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Eliminacion publica de ontologias" on public.ontologies;
create policy "Eliminacion publica de ontologias"
  on public.ontologies
  for delete
  to anon, authenticated
  using (true);
