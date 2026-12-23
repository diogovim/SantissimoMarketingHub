-- Deny by default, then grant the minimum. RLS on every table.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

grant usage on schema public to authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

grant execute on function public.is_staff(), public.is_admin(), public.rotate_token(uuid, bytea),
  public.queue_position(uuid), public.can_transition(public.request_status, public.request_status),
  public.ctx(text) to authenticated;

-- profiles
grant select, insert on public.profiles to authenticated;
grant update (full_name, role, active) on public.profiles to authenticated;
create policy profiles_read on public.profiles for select to authenticated
  using (public.is_staff() or id = auth.uid());
create policy profiles_insert on public.profiles for insert to authenticated with check (public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- reference data: staff read, admin write
grant select, insert on public.departments to authenticated;
grant update (name, active) on public.departments to authenticated;
create policy departments_read on public.departments for select to authenticated using (public.is_staff());
create policy departments_insert on public.departments for insert to authenticated with check (public.is_admin());
create policy departments_update on public.departments for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on public.request_categories to authenticated;
grant update (active) on public.request_categories to authenticated;
create policy categories_read on public.request_categories for select to authenticated using (public.is_staff());
create policy categories_update on public.request_categories for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- requests: token_hash is never readable; requester data is never editable; no insert/delete
grant select (id, protocol, requester_name, requester_contact, department_id, category_id, title, description,
  deadline_reason, details, desired_date, suggested_priority, validated_priority, status, confirmed_date,
  needs_pickup, assignee_id, created_at, updated_at, closed_at) on public.requests to authenticated;
grant update (status, validated_priority, assignee_id, confirmed_date, needs_pickup)
  on public.requests to authenticated;
create policy requests_read on public.requests for select to authenticated using (public.is_staff());
create policy requests_update on public.requests for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

grant select on public.queue_positions to authenticated;

grant select, insert on public.request_attachments to authenticated;
grant update (ready, size_bytes, mime_type) on public.request_attachments to authenticated;
create policy attachments_read on public.request_attachments for select to authenticated using (public.is_staff());
create policy attachments_insert on public.request_attachments for insert to authenticated
  with check (public.is_staff() and origin = 'equipe' and uploaded_by = auth.uid());
create policy attachments_update on public.request_attachments for update to authenticated
  using (public.is_staff() and origin = 'equipe') with check (public.is_staff());

grant select on public.request_history to authenticated;  -- append-only via triggers
create policy history_read on public.request_history for select to authenticated using (public.is_staff());

grant select, insert on public.request_internal_notes to authenticated;
create policy notes_read on public.request_internal_notes for select to authenticated using (public.is_staff());
create policy notes_insert on public.request_internal_notes for insert to authenticated
  with check (public.is_staff() and author_id = auth.uid());

grant select, insert on public.public_messages to authenticated;
create policy messages_read on public.public_messages for select to authenticated using (public.is_staff());
create policy messages_insert on public.public_messages for insert to authenticated
  with check (public.is_staff() and author_kind = 'equipe' and author_id = auth.uid());

grant select, insert on public.announcements to authenticated;
grant update (title, body, active) on public.announcements to authenticated;
create policy announcements_read on public.announcements for select to authenticated using (public.is_staff());
create policy announcements_insert on public.announcements for insert to authenticated with check (public.is_staff());
create policy announcements_update on public.announcements for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

grant select on public.system_settings to authenticated;
grant update (contact_label, contact_url, high_demand_active, high_demand_message, service_guidelines,
  retention_months, updated_at) on public.system_settings to authenticated;
create policy settings_read on public.system_settings for select to authenticated using (public.is_staff());
-- Staff may toggle the high-demand notice; institutional settings are admin-only (trigger below).
create policy settings_update on public.system_settings for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

create or replace function public.settings_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.contact_label, new.contact_url, new.service_guidelines, new.retention_months)
     is distinct from (old.contact_label, old.contact_url, old.service_guidelines, old.retention_months)
     and not public.is_admin() then
    raise exception 'Apenas administradores alteram as configurações' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger settings_guard before update on public.system_settings
  for each row execute function public.settings_guard();
