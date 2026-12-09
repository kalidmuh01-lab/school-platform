# UI review: day-one flows

Reviewed 2026-12-09 at 360 px (phone) and 1280 px (desktop). The review ran against a local Supabase stack with the fake seed data. I have no staging login, so the next pass should repeat it on the Vercel preview.

Roles covered:
- New school admin (Foxtrot, empty school)
- School admin (Alpha)
- Teacher with classes (Alpha)
- Teacher with no classes (Alpha)
- Teacher in Somali (Bravo)
- Parent (Alpha)

Pages covered: login, forgot password, MFA setup, dashboard, students, add student, student, classes, class, attendance, grades, report card, members, settings, import, export and year end.

Automated checks on all 40 pages:
- axe found 0 violations.
- No page scrolls sideways.
- Translation parity holds: `en.json` and `so.json` have the same 1,025 keys, and no Somali value is a copy of the English one apart from brand names. The whole Somali file still needs a native check, because it started as a draft.

Priority 1 blocks a teacher or admin on a cheap phone. Fix these first, in this order.

| # | Page | What is wrong | Fix |
|---|---|---|---|
| 1 | Every page, admin, phone | The bottom menu has 8 items and scrolls sideways. Import is cut off. Export, Settings and Sign out are off screen with no sign they exist. | Show 4 items plus "More". "More" opens a sheet with the rest and Sign out. |
| 2 | Dashboard and Classes, teacher | "My classes" lists every class in the school. A teacher with no classes sees 4 classes, each with a "Take attendance" button, and then a page that says "No students in this class yet". | Filter to the teacher's own `teacher_assignments`; RLS already lets a teacher read their own rows. Teachers with no classes get an empty state ("Your admin has not given you a class yet"). |
| 3 | Login, MFA, grades, invites, settings, add student | Submit buttons give no feedback while they wait. On a slow connection people tap again and send twice. Attendance and import already handle this. | Add a shared `SubmitButton` using `useFormStatus`: disabled while pending, with "Saving…" text from i18n. |
| 4 | Every page | There is no `loading.tsx`. On 3G, tapping a menu link changes nothing for seconds. | Add one app-level `loading.tsx` with a light skeleton. |
| 5 | Every page with a back link | The tap areas are too small: "‹ Back", "‹ Classes", "See all", "Home" (settings) and "Forgot password?" are 20 to 23 px tall. Privacy and Terms on login are 18 px. | Add a shared `BackLink` with a minimum height of 44 px and padding. Apply the same to small text links. |
| 6 | MFA setup (admin, before verification) | The full admin menu shows before two-step sign-in is done, and its links lead to pages that refuse. | Hide the menu on `/mfa` and `/set-password`. Show only the brand and Sign out. |

Priority 2 is confusing, but people can still get through.

| # | Page | What is wrong | Fix |
|---|---|---|---|
| 7 | Attendance and teacher dashboard | The title is only the stream ("East"). A teacher with three "East" classes sees the same title three times. | Use one class-name helper ("Grade 4 East") everywhere. |
| 8 | Dashboard, admin | "Present today" shows a green "0%" before any class is marked, while an empty school shows "–". | Show "–" in a neutral colour until at least one class is marked. |
| 9 | Dashboard, Needs you | The plural is wrong: "1 invitations not accepted yet". | Add singular and plural keys in English and Somali. The Somali ones need a native check. |
| 10 | Dashboard, Recent activity | A new school sees "Record: added" five times. Settings tables (years, terms, grade levels, subjects, grading) have no label. | Add labels for those tables. |
| 11 | Settings | The placeholders "School", "Madrasa", "Quran", "Excellent" and "Madrasa scale" are hard-coded English, not i18n, and specific to one kind of school. | Move them to i18n as generic examples, or remove them. |
| 12 | Settings, phone | One very long page (about 2,800 px) with five sections. The top link says "Home" instead of going back. | Make each section collapsible with a done mark; the template stays first. Add a normal back link. |
| 13 | Report cards (`/report-cards`) | (False alarm: `/report-cards` without a class is not linked anywhere and redirects to Classes.) The page title says "Classes". | Change the title to "Report cards", with one line explaining that you pick a class. |
| 14 | Report card, admin | Publishing always creates the PDF (builder confirmed), but a grade changed after publishing does not update it. | Add a short hint: "Changed a grade? Unpublish and publish again to update the PDF." |
| 15 | Report card, phone | The assessment title wraps one word per line ("End- / term / Maths") beside the level chip. | On phones, put the title above the chip. |
| 16 | Grades, new assessment, phone | The date field is cut off ("12/09/202") in a half-width column. | Stack Term and Date on phones. |
| 17 | Import | The native file input shows browser English ("Choose File No file chosen"), even on a Somali page. | Use a styled label button with i18n text, and show the chosen file name. |

Priority 3 is polish.

| # | Page | What is wrong | Fix |
|---|---|---|---|
| 18 | Dashboard, Get started, phone | The "To do" chip breaks onto two lines next to long step names. | Keep the chip on one line (`whitespace-nowrap`, `shrink-0`). |
| 19 | Dashboard, Shortcuts, phone | Descriptions are cut off with "…". | Allow two lines (`line-clamp-2`). |
| 20 | Bottom menu | Labels are 12 px. | Use 13 px once item 1 has reduced the number of items. |

## Round 2 (2026-12-09, all six PRs combined, phone 360 px and desktop)
axe: no violations on any page. No horizontal scroll. 404 still returns 404.

| # | Page | What is wrong | Fix | Priority |
|---|---|---|---|---|
| 21 | Parent home, no children linked | The card says only "Nothing here yet." and still shows "See all". A parent does not know what to do. | Say "No children are linked to your account yet. Ask your school to link them." Hide "See all" when the list is empty. | P1 |
| 22 | Parent menu | The tab is called "Students", which is the admin word. | Call it "My children" for parents. | P2 |
| 23 | Parent home, child card | The card shows no class. | Show the class name ("Grade 4 East") under the child's name. | P2 |
| 24 | Buttons on settings, import "Next", year-end preview, export, "Link parent" | Still 40 px high (`btn` class). | Raise `btn` to 44 px (`min-h-11`), so it applies everywhere at once. | P2 |
| 25 | Report cards list (`/report-cards`), dashboard class table | Class links are text only and 22-27 px high. | Make each class a full-width row link, at least 44 px. Together with item 13. | P2 |
| 26 | Student page | The report card buttons look different: the first is filled, the rest outlined, though both mean the same thing. | Use one style for all, newest first. | P3 |
| 27 | Student page, attendance | A green 60% next to 3 absent and 3 late days reads as good. | Use a neutral colour for the number; keep colour only in the day squares. | P3 |
| 28 | Grades, desktop | "New assessment" appears twice: the header button and the open form below it. | Keep one: the header button scrolls to or opens the form. | P3 |
| 29 | Grades and report cards, term select | Options show only "3", not "Term 3". Term 3 is preselected though all data is in Term 1. | Show "Term 3", and preselect the current term by date. | P2 |
| 30 | Dashboard, admin | "Classes not marked" appears twice: as a stat card and under "Needs you". | Keep it under "Needs you" and use the stat card for something else, or drop it. | P3 |
| 31 | Desktop side menu | (False alarm: the rail is fixed and full height; the gap came from a full-page screenshot.) The menu background stops at the screen height on long pages. | Make the rail sticky at full height (`sticky top-0 h-dvh`). | P3 |
| 34 | Admin home, phone | The "Attendance today" table is wider than the phone and scrolls sideways; the Status column is cut off ("Xaaladd…" in Somali). | On phones, show each class as a row: name on the left, count and status chip under it. | P2 |
| 33 | Settings, year end, export, import, MFA, set password | Text fields and selects still use the old square grey style, unlike the rounded fields on students and grades. | Use the shared `FIELD` style everywhere. MFA and set password are the builder's pages: only the class names change, not the logic. | P3 |
| 32 | Assessment, phone | (False alarm: same full-page screenshot effect; in use the bar floats as intended.) The sticky "Save results" bar covers part of the first card while scrolling. | Add bottom padding to the list equal to the bar height. | P3 |

Suggested order: 21, 7+23, 13+25, 24, 29, then 8-12 and 14-17, then P3.

## Progress
| # | Branch | PR |
|---|---|---|
| 1 | `ui/phone-menu-more` | https://github.com/kalidmuh01-lab/school-platform/pull/13 |
| 2 | `ui/teacher-own-classes` | https://github.com/kalidmuh01-lab/school-platform/pull/14 |
| 3 | `ui/submit-pending` | https://github.com/kalidmuh01-lab/school-platform/pull/15 |
| 4 | `ui/loading-state` (a top bar; `loading.tsx` broke 404 status codes) | https://github.com/kalidmuh01-lab/school-platform/pull/16 |
| 5 | `ui/tap-targets` | https://github.com/kalidmuh01-lab/school-platform/pull/17 |
| 6 | `ui/mfa-no-menu` | https://github.com/kalidmuh01-lab/school-platform/pull/18 |
| WhatsApp note | `ui/whatsapp-note-brand` | https://github.com/kalidmuh01-lab/school-platform/pull/19 |
| 21 | `ui/parent-no-children` | https://github.com/kalidmuh01-lab/school-platform/pull/20 |
| 7 + 23 + 25 | `ui/class-full-names` | https://github.com/kalidmuh01-lab/school-platform/pull/21 |
| Landing motion | `ui/landing-motion` | https://github.com/kalidmuh01-lab/school-platform/pull/22 |
| 24 | `ui/button-height` | https://github.com/kalidmuh01-lab/school-platform/pull/23 |
| 29 + 16 | `ui/term-select` | https://github.com/kalidmuh01-lab/school-platform/pull/24 |
| 8, 9, 10, 18, 19, 30 | `ui/admin-home-polish` | https://github.com/kalidmuh01-lab/school-platform/pull/25 |
| 14 + 15 | `ui/report-card-page` | https://github.com/kalidmuh01-lab/school-platform/pull/26 |
| 22, 26, 27 | `ui/parent-and-student-page` | https://github.com/kalidmuh01-lab/school-platform/pull/27 |
| 17 | `ui/file-input` | https://github.com/kalidmuh01-lab/school-platform/pull/28 |
| 20 | `ui/layout-polish` | https://github.com/kalidmuh01-lab/school-platform/pull/29 |
| 34 | `ui/attendance-table-phone` | https://github.com/kalidmuh01-lab/school-platform/pull/30 |
| 11, 12, 33 | `ui/settings-forms` | https://github.com/kalidmuh01-lab/school-platform/pull/31 |
| 28 | `ui/grades-new-assessment` | https://github.com/kalidmuh01-lab/school-platform/pull/32 |

## Somali strings that need a native check
| Key | Somali | English |
|---|---|---|
| `nav.more` | Wax kale | More |
| `classes.noOwnClasses` | Weli fasal laguuma qoondeyn. Maamulaha dugsiga ayaa ku siinaya fasalladaada. | You have no classes yet. Your school admin gives you your classes. |
| `dashboard.noChildrenLinked` | Weli carruur laguma xirin akoonkaaga. Ka codso dugsiga inay ilmahaaga kugu xiraan. | No children are linked to your account yet. Ask your school to link your child. |
| `dashboard.tables.grade_levels` | Heer | Grade level |
| `dashboard.tables.subjects` | Maaddo | Subject |
| `dashboard.tables.grading_levels` | Darajo | Grading level |
| `dashboard.tables.grading_scales` | Miisaanka darajooyinka | Grading scale |
| `dashboard.invitesPendingOne` | 1 casuumaad weli lama aqbalin | 1 invitation not accepted yet |
| `dashboard.classesNotMarkedOne` | 1 fasal maanta xaadiris lagama qaadin | 1 class has no attendance today |
| `reportCards.republishHint` | Ma beddeshay darajo kadib baahinta? Ka noqo baahinta, kadibna mar kale baahi si PDF-ku u cusboonaado. | Changed a grade after publishing? Unpublish, then publish again to update the PDF. |
| `import.chooseFile` | Dooro fayl | Choose file |
| `import.noFile` | Fayl lama dooran | No file chosen |
| `settings.itemsCount` | {n} lagu daray | {n} added |
| `app.loading` | Waa la soo rarayaa… | Loading… |
| `dates.m01`–`dates.m12` | Jan, Feb, Mar, Abr, May, Jun, Lul, Ogs, Seb, Okt, Nof, Dis | Jan … Dec (short month names, from CLDR) |
| `dates.choose` | Dooro taariikh | Choose a date |
| `dates.clear` | Tirtir taariikhda | Clear date |

## Requests to builder
None open. The builder's answers (2026-12-09):
- Item 14: publishing builds and uploads the PDF first, then sets the card to published. A grade changed after publishing needs unpublish and publish again. New UI task: a short hint about this on the report card (P2).
- Class names are readable by every member of the school (`classes_select` = `is_member`), as intended. Item 2 narrows the teacher's view to their own classes.
