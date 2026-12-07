# Säkerhetsluckor att åtgärda innan lanseringen

Granskning gjord 2026-12-07 av koden, databasreglerna (RLS) och konfigurationen i repot.
Produktionsinställningarna i Supabase och Vercel kunde inte ses från repot. De står under
"Ägaren kontrollerar". Ingen attack mot den publicerade sidan har gjorts.

Vi tar punkterna en och en i den här ordningen. Varje kodpunkt blir en egen pull request med
tester skrivna först. Kryssa i rutan när punkten är sammanslagen eller kontrollerad.

**Vem:** Byggare = kodagenten. Ägare = du.

## Hög risk

### 1. MFA krävs bara när admin ändrar data, inte när admin läser den
- [x] **Vem:** Byggare. Körd i produktion 2026-12-07 (SQL Editor), PR #8.
- **Problem:** Databasen kräver tvåstegsinloggning (`aal2`) för admins skrivningar, men inte för
  läsningar. Supabase-adressen och den publika nyckeln finns i webbläsaren, så den som har en
  skoladmins lösenord kan logga in direkt mot Supabase och läsa hela skolan: elever, närvaro,
  betyg och föräldrar. Appens egen MFA-kontroll hoppas då över.
- **Samma för superadmin:** med bara lösenordet går det att läsa alla skolor, alla användares
  namn och telefonnummer, alla medlemskap och hela granskningsloggen.
- **Var:** `private.has_role` och `private.is_super_admin` (migrationerna `20261202100000`
  och `20261202110000`).
- **Åtgärd:** en `school_admin`-roll räknas bara med `aal2`, och superadmin räknas bara med
  `aal2`. Inloggningen loggas efter MFA-steget i stället för före. pgTAP-tester för läsning
  med `aal1` och `aal2`.

### 2. Inloggningsgränsen går att kringgå
- [ ] **Vem:** Ägare (Supabase och Vercel)
- **Problem:** Appen räknar misslyckade inloggningar bara i minnet hos varje serverinstans
  (`src/lib/attempt-limit.ts`). Den som anropar Supabase Auth direkt hoppar över gränsen, och
  då gäller bara Supabases egen gräns per IP-adress.
- **Åtgärd:** punkt 1 tar bort det mesta av risken. Slå också på "Leaked password protection"
  i Supabase och en gräns för antal förfrågningar mot `/login/submit` och `/mfa` i Vercel
  Firewall.

## Medel risk

### 3. Lösenordet kan bytas utan att man anger det gamla
- [ ] **Vem:** Ägare (inställning), byggare (kontrollerar att flödet fungerar)
- **Problem:** `src/app/set-password/actions.ts` byter lösenord för vem som helst som är
  inloggad. Den som kommer åt en inloggad session kan ta över kontot för gott.
- **Åtgärd:** slå på "Secure password change" i Supabase. Byggaren kontrollerar att
  inbjudan och "Glömt lösenord" fortfarande fungerar.

### 4. Svagt skydd i andra hand mot XSS
- [ ] **Vem:** Byggare
- **Problem:** Säkerhetsreglerna för sidan (CSP) tillåter inline-skript (`'unsafe-inline'`), och
  Supabase-cookies går att läsa med JavaScript. Inget XSS-hål har hittats, men om ett dyker upp
  kan inloggningen stjälas.
- **Var:** `src/lib/security-headers.ts`.
- **Åtgärd:** CSP med nonce i stället för `'unsafe-inline'` för skript.

## Låg risk

### 5. Inbjudningslänken byggs från Host-headern
- [ ] **Vem:** Byggare
- **Problem:** `src/app/members/actions.ts` och `src/app/import/staff-actions.ts` bygger länken i
  inbjudningsmejlet från Host-headern. Lösenordsåterställningen bygger den från skolans egen
  adress, vilket är säkrare. Det går inte att utnyttja på Vercel, men bör göras likadant.
- **Åtgärd:** bygg länken från skolans slug och `PLATFORM_ROOT_DOMAIN`.

### 6. Befintliga konton blir medlemmar utan att tacka ja
- [ ] **Vem:** Byggare
- **Problem:** En skoladmin kan bjuda in vem som helst som redan har ett konto. Personen godkänns
  automatiskt som medlem vid nästa inloggning. Svaret visar också om en e-postadress redan har
  ett konto.
- **Åtgärd:** visa samma svar oavsett om kontot finns, och låt personen tacka ja eller nej
  efter inloggningen.

### 7. Ansökningsformuläret för partner kan blockeras
- [ ] **Vem:** Byggare
- **Problem:** `submit_affiliate_application` har ett totaltak på 200 ansökningar per timme.
  Vem som helst kan fylla taket och blockera formuläret för riktiga sökande.
- **Åtgärd:** gräns per IP-adress i appen och i Vercel Firewall, och lägre vikt åt totaltaket.

### 8. Host-headern betros om den säger `localhost`
- [ ] **Vem:** Byggare
- **Problem:** `pinForwardedHost` i `src/lib/host.ts` behåller klientens `x-forwarded-host` när
  Host är `localhost`. Det gäller bara egen drift och Cloudflare-tunneln, inte Vercel.
- **Åtgärd:** godta bara den interna vägen när servern själv körs lokalt.

### 9. Sårbarheter av medelgrad i beroenden
- [ ] **Vem:** Byggare
- **Problem:** `npm audit` visar 7 sårbarheter av medelgrad (`glob`, `uuid`). Ingen är hög
  eller kritisk.
- **Åtgärd:** uppdatera eller ersätt paketen och kör alla tester.

## Ägaren kontrollerar i produktion

- [x] MFA är på (kontrollerat 2026-12-07). Kör i Supabase SQL editor; svaret ska vara `true`:
  `select value from private.platform_settings where key = 'require_mfa';`
- [ ] `REQUIRE_ADMIN_MFA` är tom i Vercel.
- [ ] Schemat `private` finns inte under "Exposed schemas" (Supabase, API settings).
- [ ] Nya registreringar och anonym inloggning är avstängda.
- [ ] Produktion har egna, nya nycklar. Inga nycklar från staging, som har körts bakom en
  publik tunnel.
- [ ] Supabase "Security Advisor" har körts utan varningar.
- [ ] Redirect URLs i Supabase är bara `https://*.<domän>/**` och `https://<domän>/**`.
- [ ] En mänsklig säkerhetsexpert har testat systemet innan riktig elevdata läggs in
  (CLAUDE.md avsnitt 14).

## Det som redan håller

- Alla tabeller har RLS påslaget och tvingat, och `school_id` kan inte flyttas mellan skolor.
- Servicenyckeln används bara i `src/server/privileged/`.
- Alla privilegierade funktioner har `search_path = ''`.
- Lagringsbuckets är privata och sökvägarna är låsta till skolan.
- Granskningsloggen går bara att lägga till i.
- Arkiverade år är låsta mot ändringar.
- Inloggning och e-postlänkar är skyddade mot CSRF.
- CI var grönt på `main` vid granskningen.
