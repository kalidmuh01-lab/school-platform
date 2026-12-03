# English to Somali glossary

**Check before schools see it.** The Somali text in `src/i18n/so.json` was written by AI (the owner's Gemini draft, then reviewed and extended by Claude). A native Somali speaker must read the whole file before any school uses the Somali interface. Use this glossary so that every screen uses the same word for the same thing.

Rules for `so.json`:

- It has exactly the same keys as `en.json` (the unit test `tests/unit/i18n-parity.test.ts` checks this).
- Placeholders such as `{name}`, `{n}`, `{total}`, `{date}`, `{slug}` stay exactly as in English.
- The CBC codes EE, ME, AE and BE stay in English letters. Only the words after them are translated.
- File values that the import reads (`teacher`, `parent`, `female`, `male`, `YYYY-MM-DD`) stay in English, because the file must contain those words.

## Key terms

| English | Somali | Notes |
|---|---|---|
| Darilmi (app name) | Darilmi | Brand name, not translated |
| platform | madasha | |
| school | dugsi, dugsiga | |
| school year | sannad-dugsiyeed | plural: sannad-dugsiyeedyo |
| term | xilli-dugsiyeed | plural: xilli-dugsiyeedyo |
| class | fasal | plural: fasallo, fasallada |
| grade (level, e.g. Grade 9) | heer | "Heerka 9". Same word as the CBC level, see the review list |
| subject | maaddo | plural: maaddooyin |
| program (School, Madrasa) | barnaamij | |
| student | arday | plural: ardayda |
| teacher | macallin | plural: macallimiinta |
| parent | waalid | plural: waalidiinta |
| guardian | mas'uul | plural: mas'uuliyiinta |
| school admin | maamulaha dugsiga | plural: maamulayaasha dugsiga |
| super admin | maamulaha guud | |
| people / members | xubnaha | |
| staff | shaqaalaha | |
| admission number | lambarka diiwaangelinta | |
| attendance | xaadiris | "take attendance" = qaad xaadiriska; "not marked" = xaadiris lama qaadin |
| present / absent / late / excused | jooga / maqan / soo daahay / cudurdaran | |
| assessment | qiimeyn | |
| results | natiijooyin | |
| grades (marks given) | darajooyin | |
| grading (settings) | darajaynta | |
| grading scale | miisaanka darajooyinka | |
| score | dhibco | |
| report card | warbixinta natiijada | plural: warbixinnada natiijada |
| teacher's comment | faallada macallinka | |
| publish / unpublish | baahi / ka noqo baahinta | |
| draft | qabyo | |
| template | qaab diyaarsan | settings templates and import files |
| settings | dejinta | |
| sign in | soo gal | noun: soo gelid |
| sign out | ka bax | |
| two-step sign-in | soo gelid laba-tallaabo ah | |
| password | erayga sirta ah | |
| invite / invitation | casuun / casuumaad | |
| download | soo dejiso | |
| export (data) | soo dejiso xogta; the file: faylka xogta | |
| import | soo geli | |
| assign (a teacher) | u qoondee | noun: qoondayn |
| can edit / view only | wax ka beddeli kara / arag keliya | |
| close the year | xir sannadka; xiritaanka sannadka | |
| move up a grade | u dallacsii | |
| graduated | qalinjabiyay | |
| suspend / reactivate | haki / dib u hawlgeli | |
| error log | diiwaanka khaladaadka | |
| audit log | diiwaanka baaritaanka | |
| server errors | khaladaadka nidaamka | "server" is not used in Somali text |

### CBC levels

| Code | English | Somali |
|---|---|---|
| EE | Exceeding Expectations | Ka sarreeya heerka la filayo |
| ME | Meeting Expectations | Buuxiya heerka la filayo |
| AE | Approaching Expectations | U dhow heerka la filayo |
| BE | Below Expectations | Ka hooseeya heerka la filayo |

The short legend on the student page uses: "EE Ka sarreeya · ME Buuxiya · AE U dhow · BE Ka hooseeya heerka la filayo". In the database, `grading_levels.label_so` is still filled with the English labels (migration `20261203120000_somali_locale.sql`). Putting the Somali labels there is a separate change.

## Choices made for the open points (HANDOFF 2026-12-03 18:50)

- "Setting" in `nav.settings`, `settings.title`, `getStarted.settings`: **Dejinta** (already in the draft on `feat/somali-locale`, kept).
- "server-ka" in `platform.home.errorsHint` and `platform.errors.intro`: replaced with **nidaamka** ("system errors").
- `platform.create.sw` became `platform.create.so` = **Soomaali**.

## For the native reviewer: please check these

1. `login.title`, `login.submit`: "Soo gal" (the draft had "Gal"). Is "Soo gal" the usual word for signing in?
2. `dashboard.hello`: "Salaan, {name}". Would "Iska warran, {name}" or "Ku soo dhawoow, {name}" sound more natural?
3. Grade level and CBC level both use **heer** (`classes.level`, `settings.levels`, `reportCards.level`, "Heerka 9"). Many Somali schools say "Fasalka 9aad" for a grade, but "fasal" is already used for a class. Is "heer" clear enough?
4. `classes.grades` and the dashboard hints use **darajooyin** for grades, and settings use **darajaynta** for grading. Check that teachers understand this.
5. Spelling "qiimeyn" (draft) or "qiimayn"? Also "samayso" and "samayn" are used. Make the spelling the same everywhere.
6. The CBC level words (EE, ME, AE, BE) in the table above and in `students.view.levelsLegend`.
7. `dataExport.intro`: "hal fayl CSV ah jadwal kasta" uses "jadwal" for a database table. A timetable is also "jadwal". Is there a clearer word?
8. Download and export: "Soo dejiso", "Soo dejiso xogta", "Diyaari faylka xogta" (the draft had "La soo deg", which looked wrong).
9. `login.helpParentText`: "linkiga casuumaadda" for the invitation link.
10. `dashboard.needsYou` "Waxaa laguu baahan yahay" and `dashboard.nothingNeeded` "Wax kugu sugan ma jiraan."
11. `dashboard.activity.*` and `dashboard.tables.*`: shown as "Xaadiris: lagu daray". Does this read well?
12. `getStarted.intro`: "Kaarkani wuu baaba'ayaa ..." (the card disappears).
13. `settings.gradingHelp`: the sentence about the lowest % choosing the level from the score.
14. `members.errors.forbidden` and the other "not allowed" messages: "Laguuma oggola inaad tan samayso." (the draft had "Uma laguu oggola ...").
