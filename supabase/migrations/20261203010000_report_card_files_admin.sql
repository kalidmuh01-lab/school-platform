-- Step 6.3: school admins read their own school's report card files (needed to replace a PDF
-- when a card is published again). Parents and teachers still only reach files through a
-- report card they can see.
create policy report_cards_files_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'report-cards' and (select private.has_role(private.path_school(name), array['school_admin'])));
