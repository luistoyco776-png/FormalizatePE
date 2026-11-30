-- FormalizatePE v3.4: clasificación documental del expediente.
-- Ejecutar una sola vez en Supabase > SQL Editor.

alter table public.documentos_usuario
  add column if not exists document_type text not null default 'preparacion';

-- Los archivos existentes quedan clasificados como material de preparación.
update public.documentos_usuario
set document_type = 'preparacion'
where document_type is null or document_type = '';

alter table public.documentos_usuario
  drop constraint if exists documentos_usuario_document_type_check;

alter table public.documentos_usuario
  add constraint documentos_usuario_document_type_check
  check (document_type in ('preparacion', 'presentacion', 'resultado'));
