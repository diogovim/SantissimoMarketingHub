-- Santíssimo Marketing Hub — schema
create extension if not exists pg_trgm;

create type public.request_status as enum (
  'recebida','em_triagem','aguardando_informacoes','aguardando_atendimento',
  'em_producao','aguardando_aprovacao','pronta_retirada','finalizada','cancelada');
-- enum order defines priority rank (urgente > alta > normal > baixa)
create type public.request_priority as enum ('baixa','normal','alta','urgente');
create type public.staff_role as enum ('admin','membro');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  full_name text not null check (char_length(full_name) between 2 and 120),
  role public.staff_role not null default 'membro',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 80),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.request_categories (
  id smallint primary key,
  slug text not null unique,
  name text not null unique,
  active boolean not null default true,
  sort smallint not null
);

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  protocol text not null unique,
  token_hash bytea not null,
  requester_name text not null check (char_length(requester_name) between 3 and 120),
  requester_contact text not null check (char_length(requester_contact) between 3 and 160),
  department_id uuid not null references public.departments(id),
  category_id smallint not null references public.request_categories(id),
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 10 and 4000),
  deadline_reason text not null check (char_length(deadline_reason) between 3 and 500),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 8000),
  desired_date date not null,
  suggested_priority public.request_priority not null,
  validated_priority public.request_priority,
  status public.request_status not null default 'recebida',
  confirmed_date date,
  needs_pickup boolean not null default false,
  assignee_id uuid references public.profiles(id),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint queue_requires_priority check (status <> 'aguardando_atendimento' or validated_priority is not null)
);
create index requests_queue_idx on public.requests (validated_priority desc, created_at, protocol)
  where status = 'aguardando_atendimento';
create index requests_status_idx on public.requests (status);
create index requests_assignee_idx on public.requests (assignee_id);
create index requests_department_idx on public.requests (department_id);
create index requests_desired_idx on public.requests (desired_date);
create index requests_created_idx on public.requests (created_at desc);
create index requests_name_trgm_idx on public.requests using gin (requester_name gin_trgm_ops);

create table public.request_attachments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 180),
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  origin text not null check (origin in ('solicitante','equipe')),
  uploaded_by uuid references public.profiles(id),
  ready boolean not null default false,
  created_at timestamptz not null default now()
);
create index attachments_request_idx on public.request_attachments (request_id);

-- Public-safe timeline. Never stores internal notes.
create table public.request_history (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.requests(id) on delete cascade,
  event text not null check (event in ('criada','status','prioridade','responsavel','previsao','retirada',
    'observacao','mensagem','anexo','aprovacao','ajuste','novo_link')),
  from_value text,
  to_value text,
  actor_id uuid references public.profiles(id),
  actor_kind text not null check (actor_kind in ('equipe','solicitante','sistema')),
  public_message text,
  justification text,          -- internal: staff only
  visible_to_requester boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index history_request_idx on public.request_history (request_id, created_at);

create table public.request_internal_notes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default clock_timestamp()
);
create index notes_request_idx on public.request_internal_notes (request_id, created_at);

create table public.public_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  author_kind text not null check (author_kind in ('equipe','solicitante')),
  author_id uuid references public.profiles(id),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp()
);
create index messages_request_idx on public.public_messages (request_id, created_at);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 120),
  body text not null check (char_length(body) between 2 and 1000),
  active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.system_settings (
  id boolean primary key default true check (id),
  contact_label text,
  contact_url text check (contact_url is null or contact_url ~* '^(https://|mailto:|tel:)'),
  high_demand_active boolean not null default false,
  high_demand_message text not null default 'Estamos com alto volume de solicitações. Os atendimentos podem levar mais tempo que o habitual.',
  service_guidelines text,
  retention_months integer check (retention_months between 1 and 120),
  updated_at timestamptz not null default now()
);

create table public.protocol_counters (year integer primary key, last_number integer not null);
create table public.rate_limits (
  key text not null, window_start timestamptz not null, hits integer not null,
  primary key (key, window_start)
);

insert into public.system_settings (id) values (true);
insert into public.request_categories (id, slug, name, sort) values
  (1,'artes','Artes digitais e impressas',1),
  (2,'graficos','Materiais gráficos',2),
  (3,'comunicacao','Divulgação e comunicação interna',3),
  (4,'foto-video','Fotografia e vídeos',4),
  (5,'eventos','Cobertura de eventos',5),
  (6,'redes','Publicações em redes sociais',6),
  (7,'outros','Outros',7);
