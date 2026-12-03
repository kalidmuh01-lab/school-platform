-- Load test checks (CI only, after supabase/load/seed.sql). Owner step 6, 2026-12-03.
-- Runs the hot queries of the student list, class page and attendance page with EXPLAIN ANALYZE
-- under RLS, as the load admin and the load teacher of load-01. Fails (non-zero exit) when:
--   - a plan has a Seq Scan on students, enrollments or attendance_records, or
--   - a query takes longer than :max_ms milliseconds (default 300), or
--   - RLS shows the wrong number of rows (another school's data, or missing rows).
-- The queries mirror what the app sends through PostgREST (src/app/students/page.tsx,
-- src/app/classes/[id]/page.tsx, src/app/classes/[id]/attendance/page.tsx).

\set ON_ERROR_STOP on
\if :{?max_ms}
\else
  \set max_ms 300
\endif

\set admin '1d000000-0000-0000-0000-0000000000a1'
\set teacher '1d000000-0000-0000-0000-0000000000a2'
select set_config('load.max_ms', :'max_ms', false);
select set_config('load.school', '1d000000-0000-0000-0000-000000000001', false);
select set_config('load.class', (
  select c.id::text from public.classes c
  join public.grade_levels g on g.id = c.grade_level_id and g.sort_order = 1
  where c.school_id = '1d000000-0000-0000-0000-000000000001' and c.name = 'East'), false);

-- Runs one query as p_user (role authenticated, RLS on) inside the caller's transaction.
create or replace function pg_temp.check_plan(p_user text, p_aal text, p_name text, p_sql text, p_expect bigint,
                                         p_max_buffers int default null)
returns void language plpgsql as $$
declare
  v_line text;
  v_try int;
  v_plan text := '';
  v_ms numeric;
  v_rows bigint;
  v_buf int;
  v_max numeric := current_setting('load.max_ms')::numeric;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('request.jwt.claim.sub', p_user, true);
  perform set_config('role', 'authenticated', true);
  -- R17: shared CI machines vary by tens of ms. Run 3 times and judge the fastest run; plan and
  -- buffers are taken from the last (warm) run. A real slow query is slow on every run.
  for v_try in 1..3 loop
    v_plan := '';
    for v_line in execute 'explain (analyze, buffers) ' || p_sql loop
      v_plan := v_plan || v_line || E'\n';
    end loop;
    v_ms := least(coalesce(v_ms, 1e9), substring(v_plan from 'Execution Time: ([0-9.]+) ms')::numeric);
  end loop;
  -- First Buffers line = total for the whole query (shared hit + read).
  v_buf := coalesce(substring(v_plan from 'Buffers: shared hit=([0-9]+)')::int, 0)
         + coalesce(substring(v_plan from 'Buffers: shared (?:hit=[0-9]+ )?read=([0-9]+)')::int, 0);
  execute 'select count(*) from (' || p_sql || ') q' into v_rows;
  perform set_config('role', 'none', true);
  raise notice E'--- %: % ms, % rows, % buffers\n%', p_name, v_ms, v_rows, v_buf, v_plan;
  if v_plan ~ 'Seq Scan on (students|enrollments|attendance_records)' then
    raise exception 'LOAD FAIL %: sequential scan on a large table', p_name;
  end if;
  if v_ms > v_max then
    raise exception 'LOAD FAIL %: % ms is over the limit of % ms', p_name, v_ms, v_max;
  end if;
  if p_max_buffers is not null and v_buf > p_max_buffers then
    raise exception 'LOAD FAIL %: read % buffers, limit % (index not used well)', p_name, v_buf, p_max_buffers;
  end if;
  if p_expect is not null and v_rows <> p_expect then
    raise exception 'LOAD FAIL %: expected % rows, got % (RLS or seed problem)', p_name, p_expect, v_rows;
  end if;
end $$;

-- As the load admin (aal2) -------------------------------------------------

-- Student list, first and last page (50 per page) + exact count.
select pg_temp.check_plan(:'admin', 'aal2', 'admin: student list page 1', format($q$
  select id, admission_number, first_name, last_name, status from public.students
  where school_id = %L order by last_name, first_name, id limit 50 offset 0 $q$, current_setting('load.school')), 50);
select pg_temp.check_plan(:'admin', 'aal2', 'admin: student list last page', format($q$
  select id, admission_number, first_name, last_name, status from public.students
  where school_id = %L order by last_name, first_name, id limit 50 offset 950 $q$, current_setting('load.school')), 50);
select pg_temp.check_plan(:'admin', 'aal2', 'admin: student count', format($q$
  select id from public.students where school_id = %L $q$, current_setting('load.school')), 1000);
-- Student search (?q=).
select pg_temp.check_plan(:'admin', 'aal2', 'admin: student search', format($q$
  select id, admission_number, first_name, last_name, status from public.students
  where school_id = %L and (first_name ilike '%%Chebet 99%%' or last_name ilike '%%Chebet 99%%' or admission_number ilike '%%Chebet 99%%')
  order by last_name, first_name, id limit 50 $q$, current_setting('load.school')), null);

-- Class page: students of one class (students!inner(enrollments)), paged.
select pg_temp.check_plan(:'admin', 'aal2', 'admin: class page', format($q$
  select s.id, s.first_name, s.last_name, s.admission_number from public.students s
  where s.school_id = %L and exists (select 1 from public.enrollments e where e.student_id = s.id and e.class_id = %L)
  order by s.last_name, s.first_name, s.id limit 50 $q$, current_setting('load.school'), current_setting('load.class')), 50);

-- Attendance page: enrollments of the class + records of one day.
select pg_temp.check_plan(:'admin', 'aal2', 'admin: attendance enrollments', format($q$
  select e.student_id, s.first_name, s.last_name from public.enrollments e
  left join public.students s on s.id = e.student_id
  where e.school_id = %L and e.class_id = %L order by e.student_id limit 1001 $q$,
  current_setting('load.school'), current_setting('load.class')), 50, 1000);
select pg_temp.check_plan(:'admin', 'aal2', 'admin: attendance one day', format($q$
  select student_id, status from public.attendance_records
  where school_id = %L and class_id = %L and date = date '2026-03-02' order by student_id limit 1001 $q$,
  current_setting('load.school'), current_setting('load.class')), 50, 500);

-- RLS at scale: the admin of load-01 sees no other school.
select pg_temp.check_plan(:'admin', 'aal2', 'admin: other school invisible', $q$
  select id from public.students where school_id = '1d000000-0000-0000-0000-000000000002' $q$, 0);

-- As the load teacher (class 1 only) ---------------------------------------

select pg_temp.check_plan(:'teacher', 'aal1', 'teacher: class page', format($q$
  select s.id, s.first_name, s.last_name, s.admission_number from public.students s
  where s.school_id = %L and exists (select 1 from public.enrollments e where e.student_id = s.id and e.class_id = %L)
  order by s.last_name, s.first_name, s.id limit 50 $q$, current_setting('load.school'), current_setting('load.class')), 50);
select pg_temp.check_plan(:'teacher', 'aal1', 'teacher: attendance one day', format($q$
  select student_id, status from public.attendance_records
  where school_id = %L and class_id = %L and date = date '2026-03-02' order by student_id limit 1001 $q$,
  current_setting('load.school'), current_setting('load.class')), 50, 500);
select pg_temp.check_plan(:'teacher', 'aal1', 'teacher: sees only own class', format($q$
  select id from public.students where school_id = %L $q$, current_setting('load.school')), 50);

\echo 'LOAD OK: all checks passed'
