# Pilot readiness: what is left before the first school uses real data

Written 2026-12-03 for the owner. Checked against branch `feat/pilot-readiness`
(mvp a67fe8b plus the brand UI commits). The step-by-step setup guide is in
[runbooks/pilot-school-setup.md](runbooks/pilot-school-setup.md).

How to read this list:

- **Priority.** *Must* = do it before the first real child's name goes in. *Should* = do it before
  or during the first weeks. *Later* = can wait until after the pilot.
- **Status.** Done, partly or missing, with where to look in the repo.
- **Who.** Owner, builder (a coding agent), lawyer, or security expert.

A pilot with real data is the same risk as a paying school. The children's data is just as real.
So the rules in CLAUDE.md for "before the first paying school" apply to the pilot too.

## The short list (do these first)

| # | Item | Who | Priority |
|---|---|---|---|
| 1 | Security test by a human expert (at least the minimal review in S1) | Owner + security expert | Must |
| 2 | Lawyer: written agreement with the school (data processing), parent information, Kenya ODPC registration, where data may be stored | Owner + lawyer | Must |
| 3 | Production Supabase project on a paid plan with daily backups, region decided with the lawyer | Owner | Must |
| 4 | One restore test, written in the drill log | Owner (builder can help) | Must |
| 5 | Email sending that works for real people (own SMTP sender): owner decision | Owner | Must |
| 6 | Production auth settings: MFA on, sign-ups off, redirect URLs, templates, link lifetime | Owner | Must |
| 7 | Vercel production project, darilmi.com and `*.darilmi.com`, environment variables, cron secret | Owner | Must |
| 8 | "Forgot password" on the sign-in page (today there is no working way to reset a password) | Builder | Must |
| 9 | A full green test run on the exact code that goes to production | Owner (Actions limit) + builder | Must |
| 10 | Somali texts checked by a native reader, and the school's parents can actually receive email | Owner + school | Must |

---

## 1. Security

### S1. A human security expert tests the system
- **Priority:** Must.
- **Why:** CLAUDE.md section 14 says a human security expert must test the system before the first
  paying school. A free pilot holds the same kind of data: names, birth dates, attendance and grades
  of children. A leak would hurt the children, the school and Darilmi's name.
- **Status:** Missing. Two internal reviews were done by the reviewer Claude (REVIEW.md, reviews 1 to 7).
  They found and fixed real problems (R1 to R22). But no human has attacked a running copy yet, and the
  reviewer could not run a hand-made cross-school attack against a live app (REVIEW.md, review 7, "Not done here").
- **Advice:** Do not put real data in before at least a **minimal review**. A minimal review is about
  2 to 3 days of an expert's time, on the production setup with fake schools, and covers:
  1. Cross-school access: with a teacher or parent of school A, try to see school B's students,
     classes, report cards and PDF files (change IDs in addresses, send forms with other IDs, fake the Host header).
  2. Sign-in: invitations, MFA for admins, password reset, sign-out, disabled users.
  3. The production settings: Supabase auth settings, the service role key only on the server,
     every table protected (Supabase "Security Advisor" in the dashboard is a free first check).
  4. A short written report. Fix every High and Medium finding before real data.
  The full test from CLAUDE.md section 14 can follow before the first paying school.
- **Who:** Owner hires the expert. Builder fixes findings.

### S2. Admin two-step sign-in (MFA) is on in production
- **Priority:** Must.
- **Why:** School admins and the super admin can see and change everything in a school. A stolen
  password alone must not be enough.
- **Status:** Done in code, must be checked in production. The database switch
  `private.platform_settings.require_mfa` starts as `'true'` in the migration
  (`supabase/migrations/20261202210000_mfa_switch.sql`). It was turned off by hand on staging only.
  The app follows `REQUIRE_ADMIN_MFA`: empty means on (`src/lib/access.ts`).
- **To do in production:** leave `REQUIRE_ADMIN_MFA` empty in Vercel. After setup, run this in the
  Supabase SQL editor and check that it says `true`:
  `select value from private.platform_settings where key = 'require_mfa';`
- **Who:** Owner.

### S3. Every table is locked per school (RLS)
- **Priority:** Must (already in place, keep it green).
- **Status:** Done. A guard test fails the build if a table has no row security, no `school_id`
  or no index on it (`supabase/tests/database/001_rls_coverage.test.sql`). Access tests per table,
  with cross-school attacks, are in `supabase/tests/database/020` to `210`. These are split per
  feature, not one big table of every role and every action; the reviewer accepted that.
- **Gap:** the last full green CI run was on mvp a67fe8b. The brand UI commits after it have not
  been run in CI, because the GitHub Actions minutes are used up. See O9.
- **Who:** Builder keeps it green.

### S4. The service role key (the "master key") stays in one place
- **Priority:** Must (already in place).
- **Status:** Done. Only `src/server/privileged/invite.ts` and `src/server/privileged/school-deletion.ts`
  use it. `scripts/guard-service-role.mjs` fails the build if any other file does.
- **To do in production:** the key goes only into Vercel's environment settings, never into a file
  or chat. Use new keys for production; never reuse staging keys (staging ran behind a public tunnel).
- **Who:** Owner.

### S5. Sign-in attempt limits at the host
- **Priority:** Should.
- **Why:** The app limits wrong passwords and codes, but only per server copy (R19). Vercel may run several copies.
- **Status:** Partly. App limit done (`src/lib/attempt-limit.ts`). Host rule missing.
- **To do:** add a Vercel Firewall rate-limit rule for `/login/submit` and `/mfa` (check if your Vercel plan has it).
- **Who:** Owner.

---

## 2. Data protection and the law

Darilmi is not a lawyer. The points below are what we know and what must be checked. Nothing here
is legal advice. A lawyer must confirm every point before the pilot.

### L1. Who is responsible for what
- **Priority:** Must.
- **What we know:** The **school** decides why and how student data is used. It is the *data controller*.
  **Darilmi** stores and processes the data for the school. It is the *data processor*. Supabase
  (database), Vercel (hosting) and an email sender are Darilmi's *sub-processors*.
- **Status:** Missing. There is no written agreement yet.
- **To do:** a written **data processing agreement** with the pilot school. It should say at least:
  what data, why, how long it is kept, where it is stored, who the sub-processors are, how security
  works, how a data breach is reported, and what happens when the pilot ends (export and deletion, see O14).
  The new `/privacy` and `/terms` pages (being written by another agent) must match it.
- **Who:** Lawyer writes it. Owner and the school sign.

### L2. Parents are told, and agree where the law asks for it
- **Priority:** Must.
- **Why:** The data is about children. Kenya's Data Protection Act 2019 has a special section on
  children's data (as far as we know, section 33: a parent's or guardian's consent, and the child's
  best interests). The lawyer confirms what exactly is needed.
- **Status:** Missing.
- **To do:** a short letter or notice from the school to parents, in English and Somali: what
  Darilmi is, what data is stored, who can see it, how to ask for a copy or a correction, and who
  to contact. Consent forms if the lawyer says so.
- **Who:** Lawyer writes it. School sends it. Owner helps with the wording.

### L3. Registration with Kenya's data protection office (ODPC)
- **Priority:** Must for a school in Kenya.
- **What we know:** The Data Protection Act 2019 set up the Office of the Data Protection
  Commissioner (ODPC). Data controllers and data processors must register with it. As far as we
  know, education is one of the sectors that must register whatever its size. The lawyer confirms
  whether Darilmi, the school, or both must register, and when.
- **Status:** Missing.
- **Who:** Lawyer advises. Owner registers Darilmi. The school registers itself if needed.

### L4. Risk assessment for children's data (DPIA)
- **Priority:** Should (Must if the lawyer says so).
- **What we know:** The Act asks for a data protection impact assessment when processing is likely to be
  high risk. Data about many children may count.
- **Status:** Missing. Much of the content already exists: CLAUDE.md section 2, REVIEW.md, `docs/backup-restore.md`.
- **Who:** Lawyer decides if needed. Owner writes it with help.

### L5. Where the data is stored (country)
- **Priority:** Must, before the production project is created (the region cannot be changed later).
- **What we know:** Supabase lets you pick the region when you create a project. As far as we know
  there is no Supabase region in Africa today; check the list when you create it. Common choices
  for East Africa are Europe (for example Frankfurt) or Mumbai. Kenya's law has rules for sending
  personal data abroad, and the Data Protection (General) Regulations 2021 list some kinds of
  processing that must stay on servers in Kenya. We are **not sure** whether school data is on that
  list. The lawyer must answer this before you choose.
- **Status:** Missing (owner decision after the lawyer's answer).
- **Who:** Lawyer, then owner. Put the Vercel function region next to the Supabase region (O4).

### L6. Data breach plan
- **Priority:** Should.
- **What we know:** In Kenya a breach must be reported to the ODPC quickly (as far as we know, within
  72 hours), and the processor must tell the school without delay. The lawyer confirms the exact rules.
- **Status:** Missing. Tools exist: suspend a school in one click, audit log, error log.
- **To do:** one page: who decides, who calls the school, who reports to the ODPC, what to write down.
- **Who:** Owner, with the lawyer.

### L7. Somalia and Somaliland
- **Priority:** Must before a school there joins.
- **What we know:** Very little. Somalia passed a national data protection law recently (we believe
  in 2023). We do not know the rules in Somaliland. A local lawyer must check both.
- **Status:** Missing. If the first pilot school is in Kenya, this can wait until the first school there.
- **Who:** Lawyer.

### L8. Keep only what is needed
- **Priority:** Should.
- **Why:** Less data means less harm if something goes wrong.
- **Status:** Partly. Students need only admission number, first and last name. Birth date and gender
  are optional in the import (`src/lib/import/columns.ts`). Export files are deleted after 7 days.
  The error log is cleaned after 30 days and strips emails and keys from messages.
- **To do:** agree with the school which optional fields to fill in.
- **Who:** Owner and school.

---

## 3. Production setup and operations

### O1. Production Supabase project
- **Priority:** Must.
- **Status:** Missing. Only local and staging (fake data) exist.
- **To do:**
  1. A new Supabase project, only for production, with real data only. Region: see L5.
  2. A paid plan. The free plan has no daily backups and pauses a project after a week without use
     (check Supabase's current plan terms). Costs money: owner decision.
  3. Apply the migrations from Git (`supabase db push` against the production project). **Never
     run the seed file there** and never run `supabase db reset` against it: the seed has fake test users.
  4. Sign Supabase's own data processing agreement (in the dashboard), for L1.
- **Who:** Owner (the builder never touches production, HANDOFF.md 2026-12-03).

### O2. Production auth settings in Supabase
- **Priority:** Must.
- **Why:** `supabase/config.jsonc` is only used locally. A hosted project has its own settings in the dashboard.
- **Status:** Missing.
- **To do** (Dashboard > Authentication):
  - Turn **off** new sign-ups (local `enable_signup: false`). Accounts come by invitation only.
  - Turn off anonymous sign-ins.
  - Password: at least 10 characters, lower case, upper case and digits (same as the app).
  - MFA with an authenticator app (TOTP): on.
  - Site URL: `https://darilmi.com`. Redirect URLs: `https://*.darilmi.com/**`.
  - Email templates: paste `supabase/templates/invite.html` and `supabase/templates/recovery.html`
    with the subjects from `supabase/config.jsonc`.
  - Email link lifetime ("Email OTP expiration"): longer than the 1 hour default, for example 24 hours,
    so a parent who reads email the next morning can still accept.
  - Secure password change and leaked password protection on, if your plan has them (REVIEW.md, review 7).
  - Rate limit for emails per hour: raise it after setting up your own sender (O6), so a staff import can be sent.
- **Who:** Owner.

### O3. Daily backups and one restore test
- **Priority:** Must.
- **Why:** CLAUDE.md section 8: "test a restore once before launch". A backup nobody has restored may not work.
- **Status:** Partly. The steps are written (`docs/backup-restore.md`). The drill log is empty. Files
  (report card PDFs, exports) are not in the database backup; report cards can be made again.
- **To do:** turn on daily backups, do the restore drill once, write the result in the drill log. Also
  keep the free weekly dump described there, encrypted, outside Supabase. Write down how long backups
  are kept: deleted schools stay in backups until then (R11), and the agreement in L1 should say so.
- **Who:** Owner. The builder can guide.

### O4. Vercel production project
- **Priority:** Must.
- **Status:** Missing. The demo ran on a build server behind a Cloudflare tunnel.
- **To do:**
  1. A Vercel project linked to the GitHub repo. Decide which branch is production: CLAUDE.md says
     `main`, but today the app code is on `mvp` and `main` holds only the docs. Merge `mvp` into `main`
     through a reviewed pull request first.
  2. Plan: Vercel's free Hobby plan is for non-commercial use only. A school pilot, even free, is
     likely business use, so plan for Pro. Owner decision (costs money).
  3. Function region close to the Supabase region (Project Settings > Functions).
  4. Environment variables (Production only, never in a file):
     `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
     `PLATFORM_ROOT_DOMAIN` = `darilmi.com`, `REQUIRE_ADMIN_MFA` = empty, `CRON_SECRET` = a random
     value of at least 32 characters. Do not set `STANDALONE` (only for the self-hosted demo).
  5. Preview deployments must never point at the production database.
- **Who:** Owner.

### O5. The domain: darilmi.com and one subdomain per school
- **Priority:** Must.
- **Why:** Every school lives on its own address, for example `alpha.darilmi.com`. The super admin
  works on `admin.darilmi.com`. The app reads the address to know which school to show.
- **Status:** Missing. The domain is bought; DNS is not set.
- **To do:**
  1. In Vercel, add `darilmi.com`, `www.darilmi.com` and the wildcard `*.darilmi.com`.
  2. Vercel needs its own name servers for a wildcard domain (so it can make certificates for every
     school). So move the domain's name servers to Vercel at the registrar.
  3. Any email records (MX, SPF, DKIM) for darilmi.com are then added in Vercel's DNS (see O6).
  4. Check: `https://admin.darilmi.com/login` shows the platform sign-in; a school address shows that school.
- **Status in code:** done. `PLATFORM_ROOT_DOMAIN` drives everything (`src/lib/env.ts`, `src/lib/host.ts`).
  On Vercel a visitor cannot fake the host header (R9 is not an issue there).
- **Who:** Owner.

### O6. Sending invitation and password emails
- **Priority:** Must. **Owner decision needed.**
- **Why:** Every teacher, parent and admin gets in through an email link. Without working email nobody can join.
- **Status:** Missing for production. How it works today: the app calls Supabase's invite function
  (`src/server/privileged/invite.ts`) and Supabase sends the email. Supabase's built-in sender is for
  testing only: it allows very few emails per hour and, as far as we know, only sends to addresses of
  your own Supabase team. It will not reach parents.
- **The conflict:** a real email sender (SMTP) is an outside service. CLAUDE.md section 3 says "no other
  outside services" beyond Supabase and Vercel. Options:
  1. Use the email service that comes with your darilmi.com mailbox (if you have one) as SMTP. Smallest step.
  2. A transactional email service. More reliable, one more company.
  3. No email: an admin copies the invite link and sends it by WhatsApp. Not built, and it means
     handling sign-in links by hand.
  Whatever you choose: it becomes a sub-processor (L1), and darilmi.com needs SPF and DKIM records so
  the emails do not land in spam.
- **Who:** Owner decides. Owner sets the SMTP details in Supabase (Authentication > SMTP).

### O7. The daily clean-up job
- **Priority:** Must.
- **Why:** Schools that leave are deleted after 30 days, export files after 7 days and error log rows
  after 30 days. That only happens if something calls the job every day.
- **Status:** Done in code (`src/app/api/cron/school-deletion/route.ts`). Scheduling added on this
  branch: `vercel.json` runs it every day at 01:00 UTC. It only works when `CRON_SECRET` is set in Vercel.
- **To do:** set `CRON_SECRET`; after the first night, check Vercel's cron log shows status 200.
- **Who:** Owner.

### O8. Watching for errors
- **Priority:** Should.
- **Status:** Partly. Unexpected server errors are written to an internal error log (no outside
  service). The super admin reads it at `admin.darilmi.com/platform/errors`. There are no alerts:
  nobody is told when an error happens. New on this branch: a friendly error page (`src/app/error.tsx`)
  that shows an error code instead of a blank page.
- **To do:** during the pilot, open the error log every day. Also look at Vercel's logs (they are kept
  only a short time, depending on the plan).
- **Who:** Owner.

### O9. A full test run before the code goes live
- **Priority:** Must.
- **Why:** The GitHub Actions minutes are used up, so recent commits (the brand UI) were never run
  through the full test suite. CLAUDE.md: CI must be green before anything goes to production.
- **Status:** Missing for the newest code.
- **To do:** set a spending limit on GitHub Actions (or wait for the monthly reset), then get one full
  green run on the exact commit you deploy. Or run all suites locally on a clean database and write the result down.
- **Who:** Owner (spending), builder (fix anything red).

### O10. Support contact
- **Priority:** Must.
- **Status:** Missing. The sign-in page tells people to ask their school. There is no Darilmi support
  address or phone number in the app.
- **To do:** decide one support channel for the pilot school's admins (for example a phone number and
  email), and the hours you answer. Parents and teachers go to the school admin first.
- **Who:** Owner.

### O11. Creating the pilot school
- **Priority:** Must.
- **Status:** Done in the app: super admin console (create school with template, invite up to 2 admins,
  suspend, reactivate, request deletion), import of students and of teachers and parents from a
  spreadsheet, and a "Get started" card for the school admin. Steps: [runbooks/pilot-school-setup.md](runbooks/pilot-school-setup.md).
- **Gap:** the first super admin account must be made by hand with SQL (on purpose). The runbook shows how.
- **Who:** Owner.

### O12. Training
- **Priority:** Should.
- **Status:** Missing.
- **To do:** one session with the school admins (sign in, authenticator app, settings, import, classes,
  invitations); a one-page guide for teachers (attendance, grades); a short note for parents (how to
  accept the invitation, what they will see). In English and Somali.
- **Who:** Owner.

### O13. If an update breaks something
- **Priority:** Should.
- **Status:** Partly. Vercel can roll back to the previous version in one click. Database changes
  (migrations) only go forward.
- **To do:** during the school term, deploy small changes only; take a manual database dump before
  every migration; test each migration on staging first.
- **Who:** Owner, builder.

### O14. When the pilot ends (exit plan)
- **Priority:** Should (write it into the agreement, L1).
- **Status:** Done in the app. The school admin can download all data (`/export`: CSV files and report
  card PDFs in a zip). The super admin can request deletion; everything is deleted 30 days later. The
  data stays in backups until they expire.
- **To do:** agree with the school: export, then deletion, and say how long backups keep the data.
- **Who:** Owner and school.

---

## 4. What the school will miss in the first weeks (product gaps)

Checked in `src/app/` on this branch. Other agents are working on the website, sign-in page, school
pages, teaching pages, Somali texts and legal pages right now, so some of these may already be in progress.

| # | Gap | Why it matters | Priority | Who |
|---|---|---|---|---|
| P1 | **No "Forgot password"** on the sign-in page. A teacher who forgets a password cannot get back in. Sending a reset from the Supabase dashboard does not work either: the link goes to darilmi.com, which is not a school. | People forget passwords in the first week. | Must | Builder (sign-in area). The email template is ready (`supabase/templates/recovery.html`); the page must send `redirectTo = https://<school address>/auth/confirm`. `/auth/confirm` already handles it. |
| P2 | **Admin lost the phone with the authenticator app.** No way in the app to reset MFA. | Admins will change phones. | Should | Owner can do it with SQL after checking the person by phone (see runbook). Builder: a super admin button later. |
| P3 | **Somali texts.** The app is in English and Swahili today; Somali is being added by another agent. | Parents and teachers need Somali. | Must | Builder (in progress), then a native Somali reader checks. |
| P4 | **Parents need an email address.** Invitations only go by email. SMS is out of scope. | Many parents may use only a phone. | Must (decide) | Owner asks the school how many parents have email. If few: start the pilot with staff only, add parents later. |
| P5 | **No clear "Send invitation again".** Inviting the same person again says "already invited". We think Supabase sends a new email anyway for someone who never accepted, but this is not tested. | Links expire. | Should | Builder: test it, then add a resend button. |
| P6 | **Students cannot be edited in the app.** No page to fix a name, move a student to another class, take a student out of a class, or mark a student as left. A new import with the same admission number updates names, birth date and gender. | Mistakes happen during setup. | Should | Builder. |
| P7 | **A disabled person cannot be enabled again** (only disable exists on People). | Mistakes. | Later | Builder. |
| P8 | **No timetable pages.** The tables exist, nothing in the app uses them. It is in the version 1 scope. | Parents and teachers expect it, but the school can live without it in a pilot. | Later | Builder. |
| P9 | **No school logo.** Logos cannot be uploaded, and the report card PDF has no logo (CLAUDE.md section 8 asks for it). | Report cards look less official. | Later | Builder. |
| P10 | **One language per school.** A parent cannot pick English or Somali for themselves. | Mixed-language schools. | Later | Builder. |
| P11 | **Madrasa template not checked with a real madrasa.** HANDOFF.md: the owner checks the madrasa structure with schools first. | Wrong levels or grading. | Should, if the pilot is a madrasa | Owner and school. |
| P12 | **Own school domain** (for example `portal.school.ac.ke`) with DNS check is not built. | Not needed: the darilmi.com subdomain works. | Later | Builder. |
| P13 | **Bulk invitations and email limits.** A staff import can send up to 200 invitations at once. The email sender's hourly limit (O2, O6) may stop some. | Some people get no email. | Should | Owner: raise the limit; import in smaller files for the first school. |

## Done on this branch (feat/pilot-readiness)

- Branded invitation and password emails, English with a Somali line (`supabase/templates/`).
- Friendly error page for unexpected errors (`src/app/error.tsx`, `src/app/global-error.tsx`).
- The daily clean-up job is scheduled on Vercel (`vercel.json`).
- This list and the setup runbook.
