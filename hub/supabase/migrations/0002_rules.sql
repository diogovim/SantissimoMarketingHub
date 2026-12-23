-- Business rules: status machine, history, queue, public (token) operations.

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.active)
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.active and p.role = 'admin')
$$;

create or replace function public.can_transition(a public.request_status, b public.request_status)
returns boolean language sql immutable as $$
  select case a
    when 'recebida' then b in ('em_triagem','cancelada')
    when 'em_triagem' then b in ('aguardando_informacoes','aguardando_atendimento','cancelada')
    when 'aguardando_informacoes' then b in ('em_triagem','cancelada')
    when 'aguardando_atendimento' then b in ('em_producao','aguardando_informacoes','em_triagem','cancelada')
    when 'em_producao' then b in ('aguardando_aprovacao','pronta_retirada','finalizada','aguardando_atendimento','aguardando_informacoes','cancelada')
    when 'aguardando_aprovacao' then b in ('em_producao','pronta_retirada','finalizada','cancelada')
    when 'pronta_retirada' then b in ('finalizada','em_producao','cancelada')
    else false end
$$;

-- Per-transaction context used by the history trigger.
create or replace function public.ctx(name text) returns text language sql stable as $$
  select nullif(current_setting('app.' || name, true), '')
$$;

create or replace function public.requests_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if not public.can_transition(old.status, new.status) then
      raise exception 'Mudança de status não permitida: % -> %', old.status, new.status using errcode = 'P0001';
    end if;
    if new.status = 'cancelada' and public.ctx('justification') is null then
      raise exception 'Informe a justificativa do cancelamento' using errcode = 'P0001';
    end if;
    if new.status in ('aguardando_informacoes','aguardando_aprovacao') and public.ctx('public_message') is null then
      raise exception 'Escreva a mensagem ao solicitante' using errcode = 'P0001';
    end if;
    if new.status = 'pronta_retirada' and not new.needs_pickup then
      raise exception 'Demanda sem retirada física' using errcode = 'P0001';
    end if;
    new.closed_at := case when new.status in ('finalizada','cancelada') then now() else null end;
  end if;
  if old.status in ('finalizada','cancelada') and
     (new.validated_priority, new.assignee_id, new.confirmed_date, new.needs_pickup)
     is distinct from (old.validated_priority, old.assignee_id, old.confirmed_date, old.needs_pickup) then
    raise exception 'Solicitação encerrada não pode ser alterada' using errcode = 'P0001';
  end if;
  if new.assignee_id is distinct from old.assignee_id and new.assignee_id is not null
     and not exists (select 1 from public.profiles p where p.id = new.assignee_id and p.active) then
    raise exception 'Responsável inativo' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger requests_guard before update on public.requests
  for each row execute function public.requests_guard();

create or replace function public.log_history(
  p_request uuid, p_event text, p_from text, p_to text, p_visible boolean,
  p_message text default null, p_justification text default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.request_history
    (request_id, event, from_value, to_value, actor_id, actor_kind, public_message, justification, visible_to_requester)
  values (p_request, p_event, p_from, p_to,
    (select id from public.profiles where id = auth.uid()),
    coalesce(public.ctx('actor_kind'), case when auth.uid() is null then 'sistema' else 'equipe' end),
    p_message, p_justification, p_visible)
$$;

create or replace function public.requests_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform set_config('app.actor_kind', 'solicitante', true);
    perform public.log_history(new.id, 'criada', null, new.status::text, true);
    return new;
  end if;
  if new.status is distinct from old.status then
    perform public.log_history(new.id, 'status', old.status::text, new.status::text, true,
      public.ctx('public_message'), public.ctx('justification'));
  end if;
  if new.validated_priority is distinct from old.validated_priority then
    perform public.log_history(new.id, 'prioridade', old.validated_priority::text, new.validated_priority::text, true,
      null, public.ctx('justification'));
  end if;
  if new.assignee_id is distinct from old.assignee_id then
    perform public.log_history(new.id, 'responsavel',
      (select full_name from public.profiles where id = old.assignee_id),
      (select full_name from public.profiles where id = new.assignee_id), false);
  end if;
  if new.confirmed_date is distinct from old.confirmed_date then
    perform public.log_history(new.id, 'previsao', old.confirmed_date::text, new.confirmed_date::text, true);
  end if;
  if new.needs_pickup is distinct from old.needs_pickup then
    perform public.log_history(new.id, 'retirada', old.needs_pickup::text, new.needs_pickup::text, false);
  end if;
  return new;
end $$;
create trigger requests_audit after insert or update on public.requests
  for each row execute function public.requests_audit();

create or replace function public.notes_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_history(new.request_id, 'observacao', null, null, false);
  return new;
end $$;
create trigger notes_audit after insert on public.request_internal_notes
  for each row execute function public.notes_audit();

create or replace function public.messages_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_history(new.request_id, 'mensagem', null, new.author_kind, true);
  return new;
end $$;
create trigger messages_audit after insert on public.public_messages
  for each row execute function public.messages_audit();

create or replace function public.attachments_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.ready and not old.ready then
    perform set_config('app.actor_kind', case when new.origin = 'solicitante' then 'solicitante' else 'equipe' end, true);
    perform public.log_history(new.request_id, 'anexo', null, new.file_name, true);
  end if;
  return new;
end $$;
create trigger attachments_audit after update on public.request_attachments
  for each row execute function public.attachments_audit();

create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.active and (new.role <> 'admin' or not new.active)
     and not exists (select 1 from public.profiles where role = 'admin' and active and id <> old.id) then
    raise exception 'É necessário manter ao menos um administrador ativo' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- Single queue: only 'aguardando_atendimento'; priority, then original arrival.
create or replace view public.queue_positions with (security_invoker = true) as
  select id as request_id,
         row_number() over (order by validated_priority desc, created_at, protocol)::int as position
  from public.requests where status = 'aguardando_atendimento';

create or replace function public.queue_position(p_request uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select q.position from (
    select id, row_number() over (order by validated_priority desc, created_at, protocol)::int as position
    from public.requests where status = 'aguardando_atendimento') q
  where q.id = p_request
$$;

create or replace function public.hit_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds); n int;
begin
  delete from public.rate_limits where window_start < now() - interval '2 days';
  insert into public.rate_limits values (p_key, w, 1)
    on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1
    returning hits into n;
  return n <= p_limit;
end $$;

-- ---------- Public operations (service_role only, token checked here) ----------
create or replace function public.create_request(p_token_hash bytea, p jsonb)
returns table (id uuid, protocol text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_year int := extract(year from now() at time zone 'America/Sao_Paulo'); v_n int; v_protocol text;
begin
  if octet_length(p_token_hash) <> 32 then raise exception 'token inválido'; end if;
  if not exists (select 1 from public.departments d where d.id = (p->>'department_id')::uuid and d.active) then
    raise exception 'Setor indisponível' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.request_categories c where c.id = (p->>'category_id')::smallint and c.active) then
    raise exception 'Categoria indisponível' using errcode = 'P0001'; end if;
  insert into public.protocol_counters as pc (year, last_number) values (v_year, 1)
    on conflict (year) do update set last_number = pc.last_number + 1 returning pc.last_number into v_n;
  v_protocol := 'MKT-' || v_year || '-' || case when v_n < 10000 then lpad(v_n::text, 4, '0') else v_n::text end;
  return query insert into public.requests as r
    (protocol, token_hash, requester_name, requester_contact, department_id, category_id, title, description,
     deadline_reason, details, desired_date, suggested_priority)
  values (v_protocol, p_token_hash, p->>'requester_name', p->>'requester_contact', (p->>'department_id')::uuid,
     (p->>'category_id')::smallint, p->>'title', p->>'description', p->>'deadline_reason',
     coalesce(p->'details','{}'::jsonb), (p->>'desired_date')::date, (p->>'suggested_priority')::public.request_priority)
  returning r.id, r.protocol, r.created_at;
end $$;

create or replace function public.request_by_token(p_protocol text, p_token_hash bytea) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.requests where protocol = p_protocol and token_hash = p_token_hash
$$;

-- Returns ONLY public fields. Internal notes, assignee, justifications never leave the database here.
create or replace function public.get_tracking(p_protocol text, p_token_hash bytea) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := public.request_by_token(p_protocol, p_token_hash); v jsonb; v_pos int;
begin
  if v_id is null then return null; end if;
  v_pos := public.queue_position(v_id);
  select jsonb_build_object(
    'protocol', r.protocol, 'requester_name', r.requester_name, 'department', d.name, 'category', c.name,
    'title', r.title, 'description', r.description, 'created_at', r.created_at, 'desired_date', r.desired_date,
    'confirmed_date', r.confirmed_date, 'validated_priority', r.validated_priority, 'status', r.status,
    'needs_pickup', r.needs_pickup, 'position', v_pos, 'ahead', v_pos - 1,
    'history', coalesce((select jsonb_agg(jsonb_build_object('event', h.event, 'from', h.from_value,
        'to', h.to_value, 'actor', h.actor_kind, 'at', h.created_at) order by h.created_at, h.id)
      from public.request_history h where h.request_id = r.id and h.visible_to_requester), '[]'),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('author', m.author_kind, 'body', m.body,
        'at', m.created_at) order by m.created_at) from public.public_messages m where m.request_id = r.id), '[]'),
    'attachments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.file_name,
        'size', a.size_bytes, 'origin', a.origin, 'at', a.created_at) order by a.created_at)
      from public.request_attachments a where a.request_id = r.id and a.ready), '[]'))
  into v
  from public.requests r join public.departments d on d.id = r.department_id
  join public.request_categories c on c.id = r.category_id where r.id = v_id;
  return v;
end $$;

create or replace function public.requester_action(p_protocol text, p_token_hash bytea, p_action text, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.request_by_token(p_protocol, p_token_hash); r public.requests;
begin
  if v_id is null then raise exception 'Solicitação não encontrada' using errcode = 'P0002'; end if;
  select * into r from public.requests where id = v_id for update;
  if r.status in ('finalizada','cancelada') then
    raise exception 'Solicitação encerrada' using errcode = 'P0001'; end if;
  perform set_config('app.actor_kind', 'solicitante', true);
  if p_action = 'reply' then
    insert into public.public_messages (request_id, author_kind, body) values (v_id, 'solicitante', p_body);
    if r.status = 'aguardando_informacoes' then
      update public.requests set status = 'em_triagem' where id = v_id; end if;
  elsif p_action in ('approve','adjust') then
    if r.status <> 'aguardando_aprovacao' then
      raise exception 'Não há material aguardando aprovação' using errcode = 'P0001'; end if;
    if p_action = 'approve' then
      perform public.log_history(v_id, 'aprovacao', null, null, true);
      update public.requests set status = case when r.needs_pickup then 'pronta_retirada'::public.request_status
        else 'finalizada'::public.request_status end where id = v_id;
    else
      if coalesce(char_length(trim(p_body)), 0) < 3 then
        raise exception 'Descreva o ajuste desejado' using errcode = 'P0001'; end if;
      insert into public.public_messages (request_id, author_kind, body) values (v_id, 'solicitante', p_body);
      perform public.log_history(v_id, 'ajuste', null, null, true);
      update public.requests set status = 'em_producao' where id = v_id;
    end if;
  else raise exception 'Ação inválida'; end if;
end $$;

-- Staff: replace the tracking link (old one stops working immediately).
create or replace function public.rotate_token(p_request uuid, p_token_hash bytea) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'Acesso negado' using errcode = '42501'; end if;
  if octet_length(p_token_hash) <> 32 then raise exception 'token inválido'; end if;
  update public.requests set token_hash = p_token_hash where id = p_request;
  if not found then raise exception 'Solicitação não encontrada' using errcode = 'P0002'; end if;
  perform public.log_history(p_request, 'novo_link', null, null, false);
end $$;
