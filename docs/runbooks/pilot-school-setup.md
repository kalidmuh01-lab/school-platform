# Runbook: set up a pilot school from zero

For the owner, acting as super admin. Written 2026-12-04 from what the app does today (code on
branch `feat/pilot-readiness`, e2e tests `e2e/platform.spec.ts`, `e2e/invite.spec.ts`,
`e2e/import.spec.ts`, `e2e/get-started.spec.ts`). Read [../pilot-readiness.md](../pilot-readiness.md) first.

In the examples the school is "Hodan Primary" with the address `hodan.darilmi.com`. Use your own.
Never write passwords, keys or codes into this file, a ticket or a chat.

## 0. Before you start

All "Must" items in sections 1 to 3 of the pilot readiness list are done. In short:

- The production Supabase project exists, migrations are applied, **the seed is not**.
- Auth settings are set: sign-ups off, MFA on, redirect URLs `https://*.darilmi.com/**`, both email
  templates pasted, your own email sender (SMTP) works.
- Vercel runs the app on `darilmi.com` and `*.darilmi.com`, with all environment variables set.
- You have an authenticator app on your phone (for example Google Authenticator or Microsoft Authenticator).

## 1. Make your super admin account (one time only)

The super admin flag can only be set with SQL. That is on purpose: nobody can make themselves super admin from the app.

1. Supabase dashboard > Authentication > Users > **Add user**. Use your own email and a strong
   password (at least 10 characters, with lower case, upper case and a digit). Tick "Auto confirm".
2. Supabase dashboard > SQL editor. Run (with your email):

   ```sql
   update public.profiles
      set is_super_admin = true
    where user_id = (select id from auth.users where email = 'you@example.com');
   ```

   It must say "1 row". Then check that MFA is required:

   ```sql
   select value from private.platform_settings where key = 'require_mfa';  -- must be: true
   ```

3. Open `https://admin.darilmi.com/login` and sign in.
4. The app asks you to set up two-step sign-in. Scan the QR code with your authenticator app and
   type the 6-digit code. From now on you need the phone at every sign-in.
5. You see the platform home with "Schools" and "Error log" in the menu.

## 2. Create the school

1. `admin.darilmi.com` > **Schools** > **New school**.
2. Fill in:
   - **Name**: the school's full name, as parents know it.
   - **Address**: lower case letters, digits and dashes, for example `hodan`. Leave it empty to make
     it from the name. It becomes `hodan.darilmi.com`. Choose carefully: there is no button to change
     it later. `admin`, `www`, `api`, `app`, `mail` and `static` are not allowed.
   - **Template**: *Kenya CBC* (PP1 to Grade 9, grading EE/ME/AE/BE), *Madrasa* (Level 1 to 6, Quran,
     Arabic, Fiqh, grading A to E) or *Blank*. The template creates grades, subjects and a grading
     scale. The school can change all of it later in Settings.
   - **Language**: the language the school's pages use.
3. Press create. You land on the school's page in the console.
4. Open `https://hodan.darilmi.com` in a private window. It must show the school's name.

## 3. Invite the school admins (1 or 2)

1. On the school's page in the console, type the admin's email and press **Invite admin**.
   A school can have at most 2 admins.
2. The admin gets the email "You are invited to Darilmi". The link opens a page with a
   **Continue** button (this stops email scanners from using up the link).
3. The admin presses Continue, chooses a password, then sets up the authenticator app.
4. The admin lands on the school's home page, with a **Get started** card.

If the email does not arrive: check spam, then check the email sender's log. If the link has expired,
invite the same email again. The page may say "already invited"; we think a new email is still sent
to someone who never accepted, but check this with the first school (pilot readiness, P5).

## 4. What the school admin does next (do it together the first time)

The "Get started" card on the home page shows four steps and ticks each one when done.

### 4.1 Settings: year, terms, grades and grading
**Settings** in the menu:

1. **School years and terms**: add the school year (name, start, end), then its terms (usually 3,
   with start and end dates).
2. **Grades and levels**, **Subjects**: check what the template made. Add or remove what the school needs.
3. **Grading**: check the scale and the lowest % for each level. The level is picked from the score
   automatically when the teacher does not choose one.
4. A school with both school and madrasa can add a second **program** with its own grades, subjects and grading.

### 4.2 Students
**Import** > tab **Students**:

1. **Download the template**. Fill in one row per student: admission number, first name, last name,
   and if the school agrees, date of birth (YYYY-MM-DD) and gender (female or male).
   Only what is needed (pilot readiness, L8).
2. Upload the file (.xlsx or .csv, at most 5 MB and 5,000 rows).
3. Match the columns, check the preview (rows with errors are shown with the reason), then import.
4. Importing the same file again updates students with the same admission number. Nobody is deleted.

One student at a time: **Students** > **Add a student**.

### 4.3 Classes
**Classes**:

1. Create each class: school year, grade and name or stream (for example "Grade 4 East").
2. Open a class. Search for students and press **Add to class**. A student can be in one class per program per year.
3. Under **Teachers**, pick a teacher and the access: **Can edit** (takes attendance, enters grades)
   or **View only** (for example a head of department). Teachers must be invited first (4.4).

### 4.4 Teachers and parents
Two ways:

- One at a time: **People** > type the email, choose Teacher or Parent > invite.
- Many at once: **Import** > tab **Teachers and parents**. Download the template. Columns: email,
  role (teacher or parent), full name, and for parents the children's admission numbers separated
  by `;`. At most 200 people per file. For the first school, use files of about 20 to 30 people,
  so the email sender's hourly limit is not hit.

Each person gets an invitation email and chooses a password. Teachers and parents do not need the
authenticator app. A parent sees only their own children.

### 4.5 Link parents to children
If the import did not link them: open the student (**Students** > the name) and link the parent.

## 5. Check it works, before the school tells everyone

Use two of your own email addresses, invited as a teacher and as a parent.

- [ ] As the teacher: open your class, take attendance for today, enter a result.
- [ ] As the parent: you see only your linked child, with today's attendance.
- [ ] Open another child's address (change the id in the browser bar). You must get "not found".
- [ ] Sign in to `hodan.darilmi.com` with an account from another school (if you have one): you are signed out.
- [ ] The super admin error log (`admin.darilmi.com/platform/errors`) has no new errors.

Then disable your two test accounts (**People** > disable).

## 6. During the pilot

- **Every day:** open the error log. Anything new: note the time and what the person was doing.
- **Every week:** check that the clean-up job ran (Vercel > Cron Jobs, status 200) and that backups are there.
- **End of term:** report cards: the teacher writes a comment, the admin publishes, and parents can download the PDF.
- **End of year:** **Close year** moves students up one grade into the new year (it shows a preview
  first). The old year becomes read only. Do it together with the admin the first time.

## 7. Help desk recipes

**A teacher or parent forgot the password.** There is no "Forgot password" page yet (pilot readiness,
P1). Until it exists, ask the builder. Do not send a reset from the Supabase dashboard: that link goes to
`darilmi.com`, which is not a school, and does not work.

**An admin lost the phone with the authenticator app.** First call the admin on a number you
already know and make sure it is really them. Then in the SQL editor:

```sql
delete from auth.mfa_factors
 where user_id = (select id from auth.users where email = 'admin@example.com');
```

At the next sign-in the admin sets up the authenticator app again. Write down in your own log who
asked, when, and how you checked.

**Someone should no longer have access** (a teacher left, a wrong parent): **People** > disable.
There is no button to enable them again yet; invite them again if needed.

**Something is badly wrong** (a leak is suspected, or the school asks you to stop): console > the
school > **Suspend**. Nobody at the school can sign in, and no data is removed. **Reactivate** undoes it.
Then follow the breach plan (pilot readiness, L6).

**The school leaves.**
1. The school admin downloads everything: **Export data** (zip with CSV files and report card PDFs; the file is deleted after 7 days).
2. Console > the school > **Request deletion**, type the school's address to confirm.
3. Everything is deleted 30 days later. Until then **Reactivate** undoes it. Data stays in backups until they expire.
