-- =====================================================================
-- Gestión Docente CERTUS · Esquema para Supabase (PostgreSQL)
-- Ejecutar completo en: Supabase > SQL Editor > New query > Run
-- =====================================================================

-- 1) TABLAS ------------------------------------------------------------
create table if not exists public.perfiles (
  id      uuid primary key default gen_random_uuid(),
  correo  text not null unique,
  nombre  text not null,
  rol     text not null check (rol in ('administrador','supervisor','docente')),
  activo  boolean not null default true,
  constraint correo_institucional check (correo ~* '^[^@\s]+@certus\.edu\.pe$')
);

create table if not exists public.docentes (
  id               uuid primary key default gen_random_uuid(),
  dni              text not null unique check (dni ~ '^\d{8}$'),
  nombres          text not null,
  apellidos        text not null,
  correo           text not null unique check (correo ~* '^[^@\s]+@certus\.edu\.pe$'),
  telefono         text check (telefono is null or telefono ~ '^9\d{8}$'),
  direccion        text,
  fecha_nacimiento date,
  especialidad     text not null,
  condicion        text not null default 'Tiempo completo' check (condicion in ('Tiempo completo','Tiempo parcial')),
  fecha_ingreso    date,
  estado           text not null default 'Activo' check (estado in ('Activo','Inactivo'))
);

create table if not exists public.periodos (
  id           uuid primary key default gen_random_uuid(),
  codigo       text not null unique check (codigo ~ '^\d{4}-(I|II)$'),
  nombre       text not null,
  fecha_inicio date not null,
  fecha_fin    date not null,
  estado       text not null default 'Abierto' check (estado in ('Abierto','Cerrado')),
  check (fecha_fin > fecha_inicio)
);

create table if not exists public.evaluaciones (
  id            uuid primary key default gen_random_uuid(),
  docente_id    uuid not null references public.docentes(id) on delete cascade,
  periodo_id    uuid not null references public.periodos(id) on delete restrict,
  calificacion  numeric(4,1) not null check (calificacion between 0 and 20),  -- CU-28
  observaciones text,
  registrado_por text,
  fecha         date not null default current_date,
  unique (docente_id, periodo_id)
);

create table if not exists public.encuestas (
  id              uuid primary key default gen_random_uuid(),
  docente_id      uuid not null references public.docentes(id) on delete cascade,
  periodo_id      uuid not null references public.periodos(id) on delete restrict,
  curso           text not null,
  nro_estudiantes int  not null check (nro_estudiantes > 0),
  puntaje         numeric(3,1) not null check (puntaje between 1 and 5),
  comentarios     text
);

create table if not exists public.supervisiones (
  id              uuid primary key default gen_random_uuid(),
  docente_id      uuid not null references public.docentes(id) on delete cascade,
  periodo_id      uuid not null references public.periodos(id) on delete restrict,
  fecha_visita    date not null,
  curso           text not null,
  fortalezas      text not null,
  mejoras         text not null,
  recomendaciones text,
  supervisor      text
);

create table if not exists public.documentos (
  id         uuid primary key default gen_random_uuid(),
  docente_id uuid not null references public.docentes(id) on delete cascade,
  tipo       text not null check (tipo in ('CV','Certificación','Expediente')),
  nombre     text not null,
  ruta       text not null,          -- ruta del archivo en Storage
  fecha      date not null default current_date
);

-- 2) FUNCIONES DE APOYO PARA RLS (RBAC) -----------------------------------
create or replace function public.mi_rol() returns text
language sql stable security definer set search_path = public as $$
  select rol from public.perfiles
  where lower(correo) = lower(auth.jwt() ->> 'email') and activo
$$;

create or replace function public.mi_docente_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.docentes where lower(correo) = lower(auth.jwt() ->> 'email') and public.mi_rol() = 'docente'
$$;

alter table public.evaluaciones add column if not exists autor text default lower(auth.jwt() ->> 'email');
alter table public.evaluaciones add column if not exists modificado timestamptz;
alter table public.supervisiones add column if not exists autor text default lower(auth.jwt() ->> 'email');
alter table public.supervisiones add column if not exists modificado timestamptz;
alter table public.supervisiones add column if not exists grupo text;
alter table public.supervisiones add column if not exists aspectos text;
alter table public.supervisiones add constraint visita_no_futura check (fecha_visita <= current_date);
alter table public.encuestas add constraint encuesta_unica unique (docente_id, periodo_id, curso);

-- 3) ROW LEVEL SECURITY ---------------------------------------------------
alter table public.perfiles      enable row level security;
alter table public.docentes      enable row level security;
alter table public.periodos      enable row level security;
alter table public.evaluaciones  enable row level security;
alter table public.encuestas     enable row level security;
alter table public.supervisiones enable row level security;
alter table public.documentos    enable row level security;

-- perfiles: cada usuario lee el suyo; el administrador gestiona todos
create policy perfiles_leer_propio on public.perfiles for select using (lower(correo) = lower(auth.jwt() ->> 'email'));
create policy perfiles_admin       on public.perfiles for all    using (public.mi_rol() = 'administrador') with check (public.mi_rol() = 'administrador');

-- docentes: admin todo; supervisor lee; docente lee y actualiza su propio registro
create policy docentes_admin  on public.docentes for all    using (public.mi_rol() = 'administrador') with check (public.mi_rol() = 'administrador');
create policy docentes_sup    on public.docentes for select using (public.mi_rol() = 'supervisor');
create policy docentes_propio_leer on public.docentes for select using (id = public.mi_docente_id());
create policy docentes_propio_upd  on public.docentes for update using (id = public.mi_docente_id()) with check (id = public.mi_docente_id());

-- El docente solo puede cambiar teléfono, dirección y fecha de nacimiento
create or replace function public.docente_campos_propios() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.mi_rol() = 'docente' then
    new.dni := old.dni; new.nombres := old.nombres; new.apellidos := old.apellidos; new.correo := old.correo;
    new.especialidad := old.especialidad; new.condicion := old.condicion;
    new.fecha_ingreso := old.fecha_ingreso; new.estado := old.estado;
  end if;
  return new;
end $$;
drop trigger if exists trg_docente_campos on public.docentes;
create trigger trg_docente_campos before update on public.docentes for each row execute function public.docente_campos_propios();

-- periodos: todos los usuarios con rol leen; admin gestiona
create policy periodos_leer  on public.periodos for select using (public.mi_rol() is not null);
create policy periodos_admin on public.periodos for all    using (public.mi_rol() = 'administrador') with check (public.mi_rol() = 'administrador');

-- evaluaciones: supervisor registra/modifica/consulta; docente consulta las suyas
create policy eval_sup_leer on public.evaluaciones for select using (public.mi_rol() = 'supervisor');
create policy eval_sup_crear on public.evaluaciones for insert with check (public.mi_rol() = 'supervisor' and autor = lower(auth.jwt() ->> 'email'));
create policy eval_sup_editar on public.evaluaciones for update using (public.mi_rol() = 'supervisor' and autor = lower(auth.jwt() ->> 'email')) with check (public.mi_rol() = 'supervisor' and autor = lower(auth.jwt() ->> 'email'));
create policy eval_propia on public.evaluaciones for select using (docente_id = public.mi_docente_id());
create policy eval_admin_leer on public.evaluaciones for select using (public.mi_rol() = 'administrador');  -- dashboard y ficha PDF

-- encuestas: admin registra y consulta; supervisor consulta
create policy enc_admin on public.encuestas for all    using (public.mi_rol() = 'administrador') with check (public.mi_rol() = 'administrador');
create policy enc_sup   on public.encuestas for select using (public.mi_rol() = 'supervisor');

-- supervisiones: supervisor registra/modifica/consulta; docente consulta las suyas; admin lee (ficha PDF)
create policy sup_sup_leer on public.supervisiones for select using (public.mi_rol() = 'supervisor');
create policy sup_sup_crear on public.supervisiones for insert with check (public.mi_rol() = 'supervisor' and autor = lower(auth.jwt() ->> 'email'));
create policy sup_sup_editar on public.supervisiones for update using (public.mi_rol() = 'supervisor' and autor = lower(auth.jwt() ->> 'email')) with check (public.mi_rol() = 'supervisor' and autor = lower(auth.jwt() ->> 'email'));
create policy sup_propia on public.supervisiones for select using (docente_id = public.mi_docente_id());
create policy sup_admin_leer on public.supervisiones for select using (public.mi_rol() = 'administrador');

-- documentos: admin gestiona; supervisor lee; docente lee los suyos
create policy doc_admin  on public.documentos for all    using (public.mi_rol() = 'administrador') with check (public.mi_rol() = 'administrador');
create policy doc_sup    on public.documentos for select using (public.mi_rol() = 'supervisor');
create policy doc_propio on public.documentos for select using (docente_id = public.mi_docente_id());

-- 4) STORAGE (bucket privado "legajos") ----------------------------------
insert into storage.buckets (id, name, public) values ('legajos', 'legajos', false) on conflict (id) do nothing;

create policy legajos_admin on storage.objects for all
  using (bucket_id = 'legajos' and public.mi_rol() = 'administrador')
  with check (bucket_id = 'legajos' and public.mi_rol() = 'administrador');
create policy legajos_sup_leer on storage.objects for select
  using (bucket_id = 'legajos' and public.mi_rol() = 'supervisor');
create policy legajos_docente_leer on storage.objects for select
  using (bucket_id = 'legajos' and (storage.foldername(name))[1] = public.mi_docente_id()::text);

-- 5) PRIMER ADMINISTRADOR -------------------------------------------------
-- Cambia el correo por el tuyo (debe ser @certus.edu.pe) y ejecuta esta línea:
-- insert into public.perfiles (correo, nombre, rol) values ('tu.correo@certus.edu.pe', 'Tu Nombre', 'administrador');

-- 6) ENDURECIMIENTO ADICIONAL ---------------------------------------------
-- Bloquea a nivel de base de datos el registro de cuentas que no sean @certus.edu.pe,
-- aunque alguien intente saltarse la validación del navegador.
create or replace function public.bloquear_correos_externos() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is null or new.email !~* '^[^@\s]+@certus\.edu\.pe$' then
    raise exception 'Solo se permiten cuentas institucionales @certus.edu.pe';
  end if;
  return new;
end $$;
drop trigger if exists trg_bloquear_externos on auth.users;
create trigger trg_bloquear_externos before insert on auth.users
  for each row execute function public.bloquear_correos_externos();

-- 7) AUDITORÍA (CU-07, CU-10), AUTORÍA Y PROTECCIONES
create table if not exists public.auditoria (
  id bigint generated always as identity primary key,
  usuario text default lower(auth.jwt() ->> 'email'),
  accion text not null, detalle text, fecha timestamptz not null default now()
);
alter table public.auditoria enable row level security;
create policy aud_crear on public.auditoria for insert with check (usuario = lower(auth.jwt() ->> 'email') and accion = 'ACCESO_DENEGADO');
create policy aud_leer on public.auditoria for select using (public.mi_rol() = 'administrador');

create or replace function public.marcar_modificado() returns trigger language plpgsql as $$
begin new.autor := old.autor; new.modificado := now(); return new; end $$;
create trigger trg_mod_eval before update on public.evaluaciones for each row execute function public.marcar_modificado();
create trigger trg_mod_sup before update on public.supervisiones for each row execute function public.marcar_modificado();

create or replace function public.cuidar_perfiles() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.rol = 'administrador' and old.activo and (tg_op = 'DELETE' or new.rol <> 'administrador' or not new.activo)
     and not exists (select 1 from perfiles where rol = 'administrador' and activo and id <> old.id) then
    raise exception 'Debe quedar al menos un administrador activo';
  end if;
  if tg_op = 'DELETE' then
    insert into auditoria (accion, detalle) values ('USUARIO_ELIMINADO', old.correo); return old;
  end if;
  if new.rol <> old.rol or new.activo <> old.activo then
    insert into auditoria (accion, detalle) values ('CAMBIO_ROL', old.correo || ': ' || old.rol || ' -> ' || new.rol || ', activo=' || new.activo);
  end if;
  return new;
end $$;
create trigger trg_perfiles before update or delete on public.perfiles for each row execute function public.cuidar_perfiles();

create or replace function public.sincronizar_correo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.correo <> old.correo then update perfiles set correo = new.correo where lower(correo) = lower(old.correo); end if;
  return new;
end $$;
create trigger trg_correo after update on public.docentes for each row execute function public.sincronizar_correo();

-- 8) PERMISOS PARA LA API (obligatorio en proyectos nuevos; RLS sigue filtrando las filas)
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on public.perfiles, public.docentes, public.periodos,
  public.evaluaciones, public.encuestas, public.supervisiones, public.documentos to authenticated, service_role;
grant select, insert on public.auditoria to authenticated, service_role;
grant execute on function public.mi_rol(), public.mi_docente_id() to authenticated, service_role;
