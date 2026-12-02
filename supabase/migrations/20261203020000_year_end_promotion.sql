-- Step 7.1: year-end promotion (CLAUDE.md 8). One call: archive the old year, open the new one
-- (same term pattern), move every enrolled active student up one grade level into a class with
-- the same stream name, and mark final-grade students graduated. Preview first (p_apply = false).
-- Programs (20261202230000): a student moves up within each program separately (School CBC and
-- Madrasa have their own levels). The student is marked graduated only when every enrollment of the
-- year is in a final level; finishing one program while staying in another is not graduation.
-- Only a school admin with MFA. Every row change is audited by the row triggers, plus a summary.

drop function if exists private.promotion_plan(uuid);
create or replace function private.promotion_plan(p_from_year uuid)
returns table (student_id uuid, from_class_id uuid, from_grade text, to_grade_level_id uuid, to_grade text, class_name text, action text, graduates boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select e.student_id, c.id, g.name, nxt.id, nxt.name, c.name,
         case when nxt.id is null then 'graduate' else 'promote' end,
         nxt.id is null and not exists (
           select 1 from public.enrollments e2
           join public.classes c2 on c2.id = e2.class_id
           join public.grade_levels g3 on g3.id = c2.grade_level_id
           where e2.student_id = e.student_id and e2.academic_year_id = e.academic_year_id
             and exists (select 1 from public.grade_levels g4 where g4.school_id = g3.school_id
                         and g4.program_id is not distinct from g3.program_id and g4.sort_order > g3.sort_order))
  from public.enrollments e
  join public.students s on s.id = e.student_id and s.status = 'active'
  join public.classes c on c.id = e.class_id
  join public.grade_levels g on g.id = c.grade_level_id
  left join lateral (
    select g2.id, g2.name from public.grade_levels g2
    where g2.school_id = g.school_id and g2.program_id is not distinct from g.program_id
      and g2.sort_order > g.sort_order
    order by g2.sort_order limit 1) nxt on true
  where e.academic_year_id = p_from_year;
$$;

create or replace function private.promote_year(p_from_year uuid, p_new_name text, p_starts_on date, p_ends_on date, p_apply boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  y public.academic_years;
  v_new uuid;
  v_shift int;
  v_promoted int := 0;
  v_graduated int := 0;
  v_classes int := 0;
begin
  select * into y from public.academic_years where id = p_from_year;
  if y.id is null or not private.is_school_admin_mfa(y.school_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if y.status <> 'active' then
    raise exception 'only the active school year can be closed' using errcode = '23514';
  end if;
  if p_new_name is null or length(trim(p_new_name)) not between 1 and 50 or p_starts_on is null or p_ends_on is null
     or p_ends_on <= p_starts_on or p_starts_on <= y.starts_on then
    raise exception 'the new school year is not valid' using errcode = '22023';
  end if;

  select count(*) filter (where action = 'promote'), count(distinct student_id) filter (where graduates),
         count(distinct (to_grade_level_id, class_name)) filter (where action = 'promote')
    into v_promoted, v_graduated, v_classes
  from private.promotion_plan(p_from_year);
  if not p_apply then
    return jsonb_build_object('promote', v_promoted, 'graduate', v_graduated, 'classes', v_classes, 'applied', false);
  end if;

  update public.academic_years set status = 'archived' where id = y.id;
  insert into public.academic_years (school_id, name, starts_on, ends_on, status)
  values (y.school_id, trim(p_new_name), p_starts_on, p_ends_on, 'active') returning id into v_new;
  v_shift := p_starts_on - y.starts_on;
  insert into public.terms (school_id, academic_year_id, number, starts_on, ends_on)
  select school_id, v_new, number, least(starts_on + v_shift, p_ends_on - 1), least(ends_on + v_shift, p_ends_on)
  from public.terms where academic_year_id = y.id;

  insert into public.classes (school_id, academic_year_id, grade_level_id, name)
  select distinct y.school_id, v_new, p.to_grade_level_id, p.class_name
  from private.promotion_plan(p_from_year) p where p.action = 'promote';
  insert into public.enrollments (school_id, student_id, class_id, academic_year_id)
  select y.school_id, p.student_id, c.id, v_new
  from private.promotion_plan(p_from_year) p
  join public.classes c on c.academic_year_id = v_new and c.grade_level_id = p.to_grade_level_id and c.name = p.class_name
  where p.action = 'promote';
  update public.students s set status = 'graduated'
  from private.promotion_plan(p_from_year) p where p.graduates and s.id = p.student_id;

  insert into public.audit_log (school_id, actor_user_id, action, table_name, record_id, details)
  values (y.school_id, (select auth.uid()), 'promote_year', 'academic_years', y.id,
          jsonb_build_object('new_year', v_new, 'promote', v_promoted, 'graduate', v_graduated, 'classes', v_classes));
  return jsonb_build_object('promote', v_promoted, 'graduate', v_graduated, 'classes', v_classes, 'applied', true, 'new_year', v_new);
end;
$$;

create or replace function public.promote_year(p_from_year uuid, p_new_name text, p_starts_on date, p_ends_on date, p_apply boolean default false)
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.promote_year(p_from_year, p_new_name, p_starts_on, p_ends_on, p_apply);
$$;

revoke all on function public.promote_year(uuid, text, date, date, boolean) from public, anon;
grant execute on function public.promote_year(uuid, text, date, date, boolean) to authenticated;
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;
-- Internal: only called by private.promote_year (definer); not for API roles.
revoke execute on function private.promotion_plan(uuid) from anon, authenticated, service_role;
