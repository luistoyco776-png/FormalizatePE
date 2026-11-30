-- Ejecutar si la base Supabase ya estaba configurada antes de esta integración.
-- Añade el espacio JSONB para los datos contextuales editables del emprendimiento.
alter table public.profiles
  add column if not exists business_profile jsonb not null default '{}'::jsonb;

-- El nombre visible es un identificador interno de FormalízatePE,
-- no una denominación reservada o inscrita en SUNARP.
alter table public.profiles
  alter column nombre_mype set default 'Mi emprendimiento';
