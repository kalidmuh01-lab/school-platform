-- Step 6.1: report cards (one per student per term) and the private PDF bucket.
-- Teachers write drafts for students in their classes; only a school admin with MFA publishes.
-- Parents see a card (and its PDF) only after it is published, and only for their own children.

create table public.report_cards (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  term_id uuid not null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  teacher_comment text check (teacher_comment is null or length(teacher_comment) <= 1000),
  published_at timestamptz,
  pdf_path text check (pdf_path is null or pdf_path ~ ('^' || school_id::text || '/[0-9a-f-]{36}\.pdf$')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, term_id),
  unique (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, term_id) references public.terms (school_id, id) on delete cascade
);
create index report_cards_school_id_idx on public.report_cards (school_id, term_id);
create index report_cards_student_idx on public.report_cards (student_id);
create index report_cards_pdf_path_idx on public.report_cards (pdf_path) where pdf_path is not null;

-- Teacher with this access on a class the student is enrolled in during the term's year.
create or replace function private.teacher_can_report(p_student uuid, p_term uuid, p_access text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.classes c on c.id = e.class_id
    join public.terms t on t.academic_year_id = c.academic_year_id
    where e.student_id = p_student and t.id = p_term
      and private.teacher_can(e.class_id, p_access));
$$;

create or replace function private.check_report_card()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.enrollments e
                 join public.classes c on c.id = e.class_id
                 join public.terms t on t.academic_year_id = c.academic_year_id
                 where e.student_id = new.student_id and t.id = new.term_id) then
    raise exception 'the student is not enrolled in this term''s school year' using errcode = '23514';
  end if;
  if new.status = 'published' then
    new.published_at := case when tg_op = 'UPDATE' and old.status = 'published' then old.published_at else now() end;
  else
    new.published_at := null;
  end if;
  return new;
end;
$$;

create trigger set_updated_at before update on public.report_cards
  for each row execute function private.set_updated_at();
create trigger forbid_owner_change before update on public.report_cards
  for each row execute function private.forbid_owner_change();
create trigger forbid_archived_year before insert or update or delete on public.report_cards
  for each row execute function private.forbid_archived_year();
create trigger check_report_card before insert or update on public.report_cards
  for each row execute function private.check_report_card();
create trigger audit after insert or update or delete on public.report_cards
  for each row execute function private.audit_row();

alter table public.report_cards enable row level security;
alter table public.report_cards force row level security;
revoke all on public.report_cards from anon, authenticated, service_role;
grant select, insert, update, delete on public.report_cards to authenticated, service_role;

create policy report_cards_select on public.report_cards for select to authenticated
  using ((select private.has_role(school_id, array['school_admin']))
         or (select private.teacher_can_report(student_id, term_id, 'view'))
         or (status = 'published' and (select private.is_guardian_of(student_id))));
-- Teachers: drafts only, no PDF path (the PDF is made when the admin publishes).
create policy report_cards_insert on public.report_cards for insert to authenticated
  with check ((select private.is_school_admin_mfa(school_id))
              or (status = 'draft' and pdf_path is null and (select private.teacher_can_report(student_id, term_id, 'edit'))));
create policy report_cards_update on public.report_cards for update to authenticated
  using ((select private.is_school_admin_mfa(school_id))
         or (status = 'draft' and (select private.teacher_can_report(student_id, term_id, 'edit'))))
  with check ((select private.is_school_admin_mfa(school_id))
              or (status = 'draft' and pdf_path is null and (select private.teacher_can_report(student_id, term_id, 'edit'))));
create policy report_cards_delete on public.report_cards for delete to authenticated
  using ((select private.is_school_admin_mfa(school_id)));

-- ---------------------------------------------------------------------------
-- Storage: private bucket, object path {school_id}/{uuid}.pdf.
-- Read: only if the caller can see a report card that points at this file (report_cards RLS).
-- Write: school admins with MFA, inside their own school's folder.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-cards', 'report-cards', false, 5242880, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function private.path_school(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(p_name, '/', 1)::uuid end;
$$;

create policy report_cards_files_select on storage.objects for select to authenticated
  using (bucket_id = 'report-cards'
         and exists (select 1 from public.report_cards r where r.pdf_path = name));
create policy report_cards_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'report-cards' and (select private.is_school_admin_mfa(private.path_school(name))));
create policy report_cards_files_update on storage.objects for update to authenticated
  using (bucket_id = 'report-cards' and (select private.is_school_admin_mfa(private.path_school(name))))
  with check (bucket_id = 'report-cards' and (select private.is_school_admin_mfa(private.path_school(name))));
create policy report_cards_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'report-cards' and (select private.is_school_admin_mfa(private.path_school(name))));

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
