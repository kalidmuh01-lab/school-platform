-- School templates (owner decision 2026-12-02): Kenya CBC is one choice, not the default.
-- apply_school_template creates one program with its grade levels, subjects and grading scale
-- in one transaction. SECURITY INVOKER: every insert goes through RLS (school admin + MFA switch),
-- so it cannot write to another school.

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

  insert into public.grading_levels (school_id, scale_id, code, label_en, label_sw, sort_order, min_score)
  select p_school, v_scale, l.code, l.en, l.sw, l.ord, l.min
  from (select * from (values
      ('kenya_cbc', 'EE', 'Exceeding expectations', 'Kuzidi matarajio', 0, 80),
      ('kenya_cbc', 'ME', 'Meeting expectations', 'Kufikia matarajio', 1, 60),
      ('kenya_cbc', 'AE', 'Approaching expectations', 'Kukaribia matarajio', 2, 40),
      ('kenya_cbc', 'BE', 'Below expectations', 'Chini ya matarajio', 3, 0),
      ('madrasa', 'A', 'Mumtaz (excellent)', 'Mumtaz (bora sana)', 0, 85),
      ('madrasa', 'B', 'Jayyid jiddan (very good)', 'Jayyid jiddan (vizuri sana)', 1, 70),
      ('madrasa', 'C', 'Jayyid (good)', 'Jayyid (vizuri)', 2, 55),
      ('madrasa', 'D', 'Maqbul (pass)', 'Maqbul (inatosha)', 3, 40),
      ('madrasa', 'E', 'Rasib (not yet)', 'Rasib (bado)', 4, 0)
    ) v(tpl, code, en, sw, ord, min) where v.tpl = p_template) l;

  return v_program;
end;
$$;

revoke all on function public.apply_school_template(uuid, text, text) from public, anon;
grant execute on function public.apply_school_template(uuid, text, text) to authenticated, service_role;
