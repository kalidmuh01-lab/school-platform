-- Owner decision 2026-12-03: languages are English (main) and Somali. Swahili is removed.
-- 1) grading_levels.label_sw -> label_so. Swahili text is useless to Somali schools, so the
--    Somali label starts as the English label until a native reader supplies Somali wording.
alter table public.grading_levels rename column label_sw to label_so;
update public.grading_levels set label_so = label_en;

-- 2) schools.default_locale: 'sw' -> 'so'.
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.schools'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%default_locale%'
  loop
    execute format('alter table public.schools drop constraint %I', c);
  end loop;
end;
$$;
update public.schools set default_locale = 'so' where default_locale = 'sw';
alter table public.schools add constraint schools_default_locale_check check (default_locale in ('en', 'so'));

-- 3) Functions that wrote label_sw or accepted 'sw'.
create or replace function private.create_default_scale()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scale uuid;
begin
  insert into public.grading_scales (school_id, name, is_default) values (new.id, 'CBC', true) returning id into v_scale;
  insert into public.grading_levels (school_id, scale_id, code, label_en, label_so, sort_order) values
    (new.id, v_scale, 'EE', 'Exceeding Expectations', 'Exceeding Expectations', 1),
    (new.id, v_scale, 'ME', 'Meeting Expectations', 'Meeting Expectations', 2),
    (new.id, v_scale, 'AE', 'Approaching Expectations', 'Approaching Expectations', 3),
    (new.id, v_scale, 'BE', 'Below Expectations', 'Below Expectations', 4);
  return new;
end;
$$;

create or replace function public.apply_school_template(p_school uuid, p_template text, p_program_name text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_program uuid;
  v_scale uuid;
  v_name text := trim(coalesce(p_program_name, ''));
  v_prefix text;
begin
  if p_template not in ('kenya_cbc', 'madrasa') then
    raise exception 'unknown template' using errcode = '22023';
  end if;
  if length(v_name) not between 1 and 50 then
    raise exception 'program name must be 1-50 characters' using errcode = '22023';
  end if;
  v_prefix := case p_template when 'kenya_cbc' then 'CBC-' else 'MAD-' end;

  insert into public.programs (school_id, name, sort_order)
  values (p_school, v_name, case p_template when 'kenya_cbc' then 0 else 10 end)
  returning id into v_program;

  insert into public.grade_levels (school_id, program_id, name, sort_order)
  select p_school, v_program, g.name, g.ord
  from (select * from (values
      ('kenya_cbc', 'PP1', 0), ('kenya_cbc', 'PP2', 1), ('kenya_cbc', 'Grade 1', 2), ('kenya_cbc', 'Grade 2', 3),
      ('kenya_cbc', 'Grade 3', 4), ('kenya_cbc', 'Grade 4', 5), ('kenya_cbc', 'Grade 5', 6), ('kenya_cbc', 'Grade 6', 7),
      ('kenya_cbc', 'Grade 7', 8), ('kenya_cbc', 'Grade 8', 9), ('kenya_cbc', 'Grade 9', 10),
      ('madrasa', 'Level 1', 0), ('madrasa', 'Level 2', 1), ('madrasa', 'Level 3', 2),
      ('madrasa', 'Level 4', 3), ('madrasa', 'Level 5', 4), ('madrasa', 'Level 6', 5)
    ) v(tpl, name, ord) where v.tpl = p_template) g;

  -- Subject codes are unique per school; the prefix keeps template subjects apart from existing ones.
  insert into public.subjects (school_id, program_id, name, code)
  select p_school, v_program, s.name, v_prefix || s.code
  from (select * from (values
      ('kenya_cbc', 'Mathematics', 'MATH'), ('kenya_cbc', 'English', 'ENG'), ('kenya_cbc', 'Kiswahili', 'KIS'),
      ('kenya_cbc', 'Science and Technology', 'SCI'), ('kenya_cbc', 'Social Studies', 'SST'),
      ('kenya_cbc', 'Religious Education', 'RE'), ('kenya_cbc', 'Creative Arts', 'ART'), ('kenya_cbc', 'Agriculture', 'AGR'),
      ('madrasa', 'Quran', 'QURAN'), ('madrasa', 'Tajweed', 'TAJ'), ('madrasa', 'Arabic', 'ARB'),
      ('madrasa', 'Fiqh', 'FIQH'), ('madrasa', 'Aqeedah', 'AQD'), ('madrasa', 'Seerah', 'SEERAH')
    ) v(tpl, name, code) where v.tpl = p_template) s
  on conflict (school_id, code) do nothing;

  insert into public.grading_scales (school_id, program_id, name, is_default)
  values (p_school, v_program, left(v_name || ' grading', 100), false)
  returning id into v_scale;

  insert into public.grading_levels (school_id, scale_id, code, label_en, label_so, sort_order, min_score)
  select p_school, v_scale, l.code, l.en, l.so, l.ord, l.min
  from (select * from (values
      ('kenya_cbc', 'EE', 'Exceeding expectations', 'Exceeding expectations', 0, 80),
      ('kenya_cbc', 'ME', 'Meeting expectations', 'Meeting expectations', 1, 60),
      ('kenya_cbc', 'AE', 'Approaching expectations', 'Approaching expectations', 2, 40),
      ('kenya_cbc', 'BE', 'Below expectations', 'Below expectations', 3, 0),
      ('madrasa', 'A', 'Mumtaz (excellent)', 'Mumtaz (excellent)', 0, 85),
      ('madrasa', 'B', 'Jayyid jiddan (very good)', 'Jayyid jiddan (very good)', 1, 70),
      ('madrasa', 'C', 'Jayyid (good)', 'Jayyid (good)', 2, 55),
      ('madrasa', 'D', 'Maqbul (pass)', 'Maqbul (pass)', 3, 40),
      ('madrasa', 'E', 'Rasib (not yet)', 'Rasib (not yet)', 4, 0)
    ) v(tpl, code, en, so, ord, min) where v.tpl = p_template) l;

  return v_program;
end;
$$;

revoke all on function public.apply_school_template(uuid, text, text) from public, anon;
grant execute on function public.apply_school_template(uuid, text, text) to authenticated, service_role;

create or replace function private.create_school(
  p_name text, p_slug text, p_hostname text, p_template text, p_locale text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_host text := lower(trim(coalesce(p_hostname, '')));
begin
  perform private.require_super_admin_mfa();
  if p_template not in ('kenya_cbc', 'madrasa', 'blank') then
    raise exception 'unknown template' using errcode = '22023';
  end if;
  if coalesce(p_locale, '') not in ('en', 'so') then
    raise exception 'unknown language' using errcode = '22023';
  end if;
  -- The app builds the hostname as {slug}.{PLATFORM_ROOT_DOMAIN}; the database only checks the slug part.
  if left(v_host, length(v_slug) + 1) <> v_slug || '.' then
    raise exception 'hostname must be the slug followed by the platform domain' using errcode = '22023';
  end if;

  insert into public.schools (name, slug, default_locale)
  values (trim(p_name), v_slug, p_locale)
  returning id into v_school;

  insert into public.school_domains (school_id, hostname, kind)
  values (v_school, v_host, 'subdomain');

  if p_template <> 'blank' then
    perform public.apply_school_template(
      v_school, p_template, case p_template when 'kenya_cbc' then 'Kenya CBC' else 'Madrasa' end);
  end if;
  return v_school;
end;
$$;
