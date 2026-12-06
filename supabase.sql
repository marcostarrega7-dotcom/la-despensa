-- Base de datos de La Despensa (recetas y lista de la compra compartidas).
-- Se pega una sola vez en Supabase → SQL Editor → Run.
--
-- Seguridad: cada fila lleva un «código de familia» largo y secreto. La app lo envía en
-- cada petición y la base de datos solo deja ver o tocar las filas con ese mismo código.
-- Sin el código, aunque alguien encuentre la app, no ve nada.

create table if not exists recetas (
  id bigint generated always as identity primary key,
  familia text not null,
  titulo text not null,
  autor text,
  raciones int,
  ingredientes jsonb not null default '[]',
  pasos jsonb not null default '[]',
  creada timestamptz not null default now()
);

create table if not exists lista (
  id bigint generated always as identity primary key,
  familia text not null,
  texto text not null,
  pid text,
  de text,
  hecho boolean not null default false,
  creada timestamptz not null default now()
);

create index if not exists recetas_familia on recetas (familia);
create index if not exists lista_familia on lista (familia);

create or replace function familia_actual() returns text
language sql stable as $$
  select coalesce(current_setting('request.headers', true)::json ->> 'x-familia', '')
$$;

alter table recetas enable row level security;
alter table lista enable row level security;

drop policy if exists "solo mi familia" on recetas;
create policy "solo mi familia" on recetas for all to anon
  using (length(familia) >= 20 and familia = familia_actual())
  with check (length(familia) >= 20 and familia = familia_actual());

drop policy if exists "solo mi familia" on lista;
create policy "solo mi familia" on lista for all to anon
  using (length(familia) >= 20 and familia = familia_actual())
  with check (length(familia) >= 20 and familia = familia_actual());

grant select, insert, update, delete on recetas, lista to anon;

-- Ampliación (diciembre 2026): cantidades en la lista de la compra
alter table lista add column if not exists cantidad int not null default 1;

-- Ampliación (diciembre 2026): foto del plato en las recetas
alter table recetas add column if not exists foto text;   -- foto grande (se descarga al abrir la receta)
alter table recetas add column if not exists mini text;   -- miniatura para la lista de recetas
