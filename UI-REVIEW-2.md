# UI review 2 (2026-12-09)

Read-only code review of the working tree on `ui/date-picker` (it already contains PRs #13–#24, #28, #31, #32). The open branches that are not in it (#25 admin-home-polish, #26 report-card-page, #27 parent-and-student-page, #29 layout-polish, #30 attendance-table-phone) were read too, so nothing they fix is repeated. This review skips items 1–34 in UI-REVIEW.md (handoff branch), the DateField work, and the restyle of the login, forgot password, MFA, set password and auth/continue pages.

"Builder request" means the fix needs data, a server action, auth or DB work, so the UI dev cannot do it alone.

## High

1. **Members, class page (assign teacher), student page (link parent)**: `src/app/members/page.tsx:81-88`, `src/app/classes/[id]/page.tsx:324`, `src/app/students/[id]/page.tsx:173`.
   Problem: people invited through /members, or through the staff import, never get a name. `inviteMember` (`src/server/privileged/invite.ts:59`) passes no `full_name`, `saveStaff` (`src/lib/import/staff-save.ts:35`) drops the name column it requires, and /set-password does not ask for one. So every row shows "-", and the "Teacher" and "Parent" dropdowns are lists of identical "-" options.
   Fix: show the invitee's email under or instead of the missing name, in the list and in both dropdowns.
   **Builder request**: store the name from the invite form and the staff import, and return email with memberships.

2. **Attendance**: `src/app/classes/[id]/attendance/page.tsx:221`.
   Problem: when nothing is saved for the day, every student is pre-checked "Present". The page looks the same before and after saving, so a teacher can leave believing attendance was taken.
   Fix: when `records.length === 0`, show a sand notice ("Not saved yet for this day") above the list. After saving, show a green "Saved" state at the top.
   UI only.

3. **Attendance**: `src/app/classes/[id]/attendance/page.tsx:159-234`.
   Problem: the page never checks edit access or an archived year. A view-only teacher, or anyone opening an archived class's attendance URL, gets the full form and Save button, and then a generic error.
   Fix: work out `edit` the same way grades does (`myAssignments`, `canEdit`, year status). Without edit access, show a read-only list with status chips and the "View only" or "Archived" pill.
   UI only (the helpers exist).

4. **Report card "Download PDF", export "Download"**: `src/app/report-cards/[id]/page.tsx:238`, `src/app/export/page.tsx:310`, `src/components/NavProgress.tsx:42`.
   Problem: both links go to a route that 303-redirects to a file sent as an attachment. The browser stays on the page, `pageshow` never fires, and the top loading bar plus "Loading…" status stay on forever. Parents on slow phones then tap again.
   Fix: add the `download` attribute to these anchors (NavProgress already skips `[download]` links).
   UI only.

5. **Platform console forms, including money**: `src/app/platform/affiliates/SchoolAffiliateSection.tsx:89,102,110,143,181`, `src/app/platform/affiliates/[id]/page.tsx:162,195`, `src/app/platform/affiliates/applications/page.tsx:62,66`, `src/app/platform/schools/new/page.tsx:164`, `src/app/platform/schools/[id]/page.tsx:245,259,267,279`.
   Problem: plain `<button type="submit">` with no pending state, so a double tap can record a payment, approve an application or invite an admin twice.
   Fix: use the shared `SubmitButton` everywhere in the console.
   UI only.

## Medium

6. **Student page**: `src/app/students/[id]/page.tsx:76-79`.
   Problem: no back link. It is the only detail page without one, and parents, teachers and admins all arrive from different lists.
   Fix: add `BackLink` above the name: to /students, or "My children" for parents.

7. **Student page, latest results**: `src/app/students/[id]/page.tsx:123`.
   Problem: only EE gets a colour; ME, AE and BE are all plain white. This differs from the grades and report card pages, and hides weak results from parents.
   Fix: use `LevelPill` (`levelStyle`) as the report card does.

8. **One-tap destructive actions with no confirmation**:
   - Disable member: `src/app/members/page.tsx:95-98`
   - Remove guardian link: `src/app/students/[id]/page.tsx:161-165`
   - Remove teacher: `src/app/classes/[id]/page.tsx:307-311`
   - Settings "Remove": `src/app/settings/page.tsx:16-24`
   - Suspend school: `src/app/platform/schools/[id]/page.tsx:255-260`
   - Reverse payment: `SchoolAffiliateSection.tsx:181`

   Problem: none of these asks first, and there is no undo. There is no re-enable for members, and suspending locks a whole school out.
   Fix: a two-step confirm with no JavaScript: a `<details>` whose summary is the action and whose body is "Are you sure? [Yes, remove]".
   A "re-enable member" option would need a builder request.

9. **Student page, link parent**: `src/app/students/[id]/page.tsx:169-180` and `:62`.
   Problem: with no parents invited, the required "Parent" select has no options, so the form cannot be sent and nothing explains why. The query also stops at 200 parents with no search.
   Fix: with no parents, replace the form with "Invite the parent first" and a link to /members.
   Builder request (optional): a parent search for large schools.

10. **Grades for an admin in a school with no subjects; new class form with no year or grade levels**: `src/app/classes/[id]/grades/page.tsx:47,64`, `src/app/classes/page.tsx:141-151`.
    Problem: `edit` is false when the subject list is empty, so the admin sees a "View only" pill and no form. The new-class form shows empty required selects. Both are dead ends.
    Fix: show a notice with a link ("Add subjects first": /settings#subjects; "Add a school year / grade levels first": /settings#terms or #levels), and never show "View only" to an admin.

11. **404 page**: `src/app/not-found.tsx:4-10`.
    Problem: always English, even on a Somali school, and it has no link anywhere. This is exactly what a parent sees after the cross-school URL checks.
    Fix: use `tenantLocale(await getTenant())`, and add a pill link to /dashboard (signed in) or / (signed out).

12. **School start page and login while signed in**: `src/app/page.tsx:8-13`, `src/app/login/page.tsx:151`.
    Problem: a signed-in parent who opens the saved school address gets the role cards, then a login form, again.
    Fix: if a session exists, show one "Go to my page" pill to /dashboard (or redirect).
    Small session read; the builder may want to own it.

13. **School start page**: `src/components/SchoolWelcome.tsx:92-123`.
    Problem: no EN/SO switch on the first page a parent sees. The login page has one.
    Fix: put `LangSwitch` top right, as on login.

14. **Report cards list on phones**: `src/app/report-cards/page.tsx:82-95`.
    Problem: three term pills share about 80 px each at 360 px. "Term 1 · Published" wraps, and the Somali "Xilli-dugsiyeed 1 · La baahiyay" takes 3–4 lines per pill.
    Fix: on phones, one row per term (`grid-cols-1`): term on the left, status chip on the right.

15. **Times and dates shown raw in UTC or ISO**:
    - Recent activity: `src/app/dashboard/page.tsx:227`
    - Export list: `src/app/export/page.tsx:309`
    - Year and term dates: `src/app/settings/page.tsx:125,127`
    - Member portal: `src/app/member/page.tsx:157,182`
    - Deletion date: `src/app/platform/schools/[id]/page.tsx:202`

    Problem: Kenyan users see times 3 hours off, in "2026-12-09 06:12" form. The DateField work covers inputs only.
    Fix: format with `Intl.DateTimeFormat` and `timeZone: "Africa/Nairobi"`, and use `formatIsoDate` for dates.

16. **Every app page**: `src/app/layout.tsx:20-23`.
    Problem: no "Skip to content" link. On desktop the sidebar puts 8+ links before the page in tab order (WCAG 2.4.1).
    Fix: add a visually hidden, on-focus skip link before `AppNav`, give `main` an id, and add the i18n key in EN and SO.

17. **Import templates**: `src/app/import/page.tsx:25`, `public/templates/*-en.xlsx`.
    Problem: only English template files exist, so Somali admins get English column headers.
    Fix: add `students-so.xlsx` and `staff-so.xlsx`, and link them by locale. The staff parser already accepts Somali headers (`src/lib/import/staff.ts:51`); check the student parser does too.

18. **Import result step**: `src/app/import/import-form.tsx:118-119`, `src/app/import/staff-form.tsx:211-212`.
    Problem: "To students" / "To people" and "Import again" are bare underlined text links about 20 px tall, at the end of the flow.
    Fix: `PILL_PRIMARY` for the next step and `PILL_OUTLINE` for "again".

19. **Member portal and become-member forms**: `src/app/member/page.tsx:64,221`, `src/app/become-member/page.tsx:83`.
    Problem: plain submit buttons with no pending state, so applications and leads get sent twice on slow 4G.
    Fix: `SubmitButton`.

20. **Grades, "Publish report cards for this term"**: `src/app/classes/[id]/grades/page.tsx:129-137`.
    Problem: one tap publishes the whole class to parents, with no count and no preview of students with missing levels.
    Fix: a confirm step showing "N cards will be published; M students have no results yet".
    Needs a count read on the page (no DB change).

21. **Timetable**: no route under `src/app` (the table exists in `supabase/migrations/20261202170000_timetable.sql`).
    Problem: the landing page (en.json "The class timetable", "Timetable") and the privacy text promise parents a timetable, but no page shows one.
    Fix: a timetable view per class and per child.
    **Builder request** (feature not built).

22. **Platform console, phone menu**: `src/components/AppNav.tsx:355-362`.
    Problem: the super admin rail gets no `more` label, so 6 links plus Sign out (7 × 64 px or more) scroll sideways at 360 px, and Sign out is off screen.
    Fix: pass `more={t.nav.more}` so it collapses like the school admin menu.

## Low

23. **Platform console styles**: `src/app/platform/ui.tsx:25-29`, `src/app/platform/affiliates/shared.tsx:31-43`, `src/app/platform/schools/page.tsx:66-74,99-104`, `src/app/platform/schools/new/page.tsx:118,123,164-165`.
    Problem: the old square style (`rounded border-slate-400 p-2`, buttons about 40 px), 20 px underlined back and pager links, and a separate Notice.
    Fix: use `FIELD`, `PILL_*_SM`, `BackLink`, the `ListBits` `Pager` and the `Teaching` `Notice`.

24. **Shared components**: `src/components/Teaching.tsx:29,75` and `src/components/ListBits.tsx:21,26`.
    Problem: two `Pill` and two `Pager` components with different APIs and tones (`warn`/`todo`, `plain`/`muted`). Only the ListBits Pill has `whitespace-nowrap`, and the Teaching Pager stacks `min-h-12` with `min-h-11`.
    Fix: keep one of each and re-export it.

25. **Students and members counts**: `src/app/students/page.tsx:63`, `src/app/members/page.tsx:57`.
    Problem: "1 students" (a parent with one child sees this) and "1 people".
    Fix: singular keys, as `classes.studentCountOne` already does.

26. **Settings intro copy**: en.json `settings.intro`.
    Problem: "Set up the school once together with the school." is unclear to the school admin reading it.
    Fix: "Set up your school once. You can change everything later." Update the Somali too.

27. **Class page, assign teacher, phone**: `src/app/classes/[id]/page.tsx:327`.
    Problem: Subject and Access sit in 2 columns of about 138 px at 360 px, which cuts the Somali "Dhammaan maaddooyinka".
    Fix: `grid-cols-1 sm:grid-cols-2`.

28. **Year end**: `src/app/year-end/page.tsx:241-273`.
    Problem: there is no explanation before the preview. The preview is an old-style box (`rounded border-slate-300`, `font-semibold`) with a plain text list. On phones, Year end is in neither the tab bar nor More.
    Fix: one intro line, the preview as `Stat` tiles in a rounded-3xl card, and Year end added to the More sheet.

29. **Teacher dashboard, view-only chip**: `src/app/dashboard/page.tsx:278`.
    Problem: `bg-sky-50 text-sky-900` is outside the "Hav & sand" palette (sky is not re-toned in globals.css).
    Fix: use `Pill tone="info"`, as the classes page does.

30. **Student page, last 10 days**: `src/app/students/[id]/page.tsx:96-107`.
    Problem: the coloured squares have no colour key (the counts line has no swatches), and the screen-reader text reads the ISO date.
    Fix: a small coloured dot before each count, and a formatted date in the `sr-only` text.

31. **Error notices on classes, grades and assessment**: `src/app/classes/page.tsx:120`, `src/app/classes/[id]/grades/page.tsx:71`, `src/app/assessments/[id]/page.tsx:222`.
    Problem: every error code, including `list_cut` and `invalid_input`, shows the same "That did not work. Check the input or your access."
    Fix: map `list_cut` to `classes.listCut` and `invalid_input` to a "check the form" text.

32. **Hints that name a place without linking to it**: `src/app/report-cards/page.tsx:69` ("Add them under Settings"), `src/app/classes/[id]/page.tsx:343` ("Invite a teacher under People first").
    Fix: make "Settings" and "People" links (/settings#terms, /members#invite-form).

33. **Export list**: `src/app/export/page.tsx:307-313`.
    Problem: a "Working" export never updates; the admin has to guess when to reload.
    Fix: a hint plus a "Check again" pill that reloads /export while any row is pending.

34. **Report card back link**: `src/app/report-cards/[id]/page.tsx:175`.
    Problem: it always goes to the student. An admin working through a class list (`/report-cards?class=`) loses their place.
    Fix: pass `?from=class` from the list, and link back to the class's report cards when it is set.

35. **Error screen**: `src/components/AppErrorScreen.tsx:86-93`.
    Problem: square `rounded` buttons, and the second link is under 44 px. "Home" goes to / (the role cards), not the dashboard.
    Fix: `PILL_PRIMARY` and `PILL_OUTLINE`, linking to /dashboard.

36. **Member pages, language link**: `src/components/member/shared.tsx:103-109`.
    Problem: a small underlined "Soomaali" text link, unlike the app's 44 px EN | SO switch.
    Fix: the same pill switch, built with links.

37. **Assessment score field**: `src/app/assessments/[id]/page.tsx:278-280`.
    Problem: the visible cue is only a "%" placeholder (the label is sr-only), so teachers do not know the number is optional.
    Fix: a small visible label "Score (optional)" on phones, or one header line above the list.

## Pages and components reviewed

- **Pages:** / (school welcome), /login (copy only), /dashboard (admin, teacher, parent, platform), /students, /students/new, /students/[id], /classes, /classes/[id], /classes/[id]/attendance, /classes/[id]/grades, /assessments/[id], /report-cards, /report-cards/[id], /members, /settings, /import (students and staff), /export, /year-end, /member, /become-member, /privacy (/terms and /affiliate-terms share LegalDocument), /platform/schools, /platform/schools/new, /platform/schools/[id], /platform/affiliates/* (pattern scan), /platform/errors (pattern scan), not-found, error, global-error.
- **Routes checked for UI effects:** report-cards/[id]/pdf, export/[id].
- **Components:** AppNav, NavLinks, MoreMenu, NavProgress, FocusAware, Teaching, ListBits, Panel, BackLink, SubmitButton, FormMessages, FilePicker, LangSwitch, SchoolWelcome, AppErrorScreen, legal/*, member/shared, globals.css, layout.tsx.
- **i18n:** en.json and so.json each have 1,031 keys with full parity (including the in-progress `dates` keys).
