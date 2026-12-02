-- Programs inside one school (owner decision 2026-12-02), e.g. "School" (Kenya CBC) and "Madrasa".
-- Each program can have its own grade levels, subjects and grading scale. program_id null = whole school.
-- Settings are made by school admins in the app; nothing here is Kenya-only.

create table public.programs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 50),
  sort_order smallint not null default 0 check (sort_order between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name),
  unique (school_id, id)
);

create trigger set_updated_at before update on public.programs
  for each row execute function private.set_updated_at();
create trigger forbid_owner_change before update on public.programs
  for each row execute function private.forbid_owner_change();
create trigger audit after insert or update or delete on public.programs
  for each row execute function private.audit_row();

alter table public.programs enable row level security;
alter table public.programs force row level security;
revoke all on public.programs from anon, authenticated, service_role;
grant select, insert, update, delete on public.programs to authenticated, service_role;
create policy programs_select on public.programs for select to authenticated
  using ((select private.is_member(school_id)));
create policy programs_insert on public.programs for insert to authenticated
  with check ((select private.is_school_admin_mfa(school_id)));
create policy programs_update on public.programs for update to authenticated
  using ((select private.is_school_admin_mfa(school_id))) with check ((select private.is_school_admin_mfa(school_id)));
create policy programs_delete on public.programs for delete to authenticated
  using ((select private.is_school_admin_mfa(school_id)));

-- Same-school foreign keys: a row can only point at a program of its own school.
alter table public.grade_levels add column program_id uuid;
alter table public.grade_levels add foreign key (school_id, program_id) references public.programs (school_id, id);
alter table public.subjects add column program_id uuid;
alter table public.subjects add foreign key (school_id, program_id) references public.programs (school_id, id);
alter table public.grading_scales add column program_id uuid;
alter table public.grading_scales add foreign key (school_id, program_id) references public.programs (school_id, id);

-- Names and order are unique per program now (a madrasa can also have "Level 1").
alter table public.grade_levels drop constraint grade_levels_school_id_name_key;
alter table public.grade_levels drop constraint grade_levels_school_id_sort_order_key;
alter table public.grade_levels add constraint grade_levels_program_name_key unique nulls not distinct (school_id, program_id, name);
alter table public.grade_levels add constraint grade_levels_program_order_key unique nulls not distinct (school_id, program_id, sort_order);
-- One scale per program (null = school default scale).
create unique index grading_scales_one_per_program on public.grading_scales (school_id, program_id) where program_id is not null;

-- Optional lowest score for a level, so the level can be picked from the score.
alter table public.grading_levels add column min_score numeric(5, 2) check (min_score is null or min_score between 0 and 100);
update public.grading_levels set min_score = case code when 'EE' then 80 when 'ME' then 60 when 'AE' then 40 when 'BE' then 0 end
where min_score is null and code in ('EE', 'ME', 'AE', 'BE');

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
