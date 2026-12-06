# NOQUEUE Beta

[Otevřít veřejnou betu EPIC Prague](https://noqueue-beta-bez-prihlaseni.pracovn-pros-5728.chatgpt.site/)

## Ukázka bez přihlášení

Tato samostatná ukázka na ChatGPT Sites otevírá přehled testovacího EPIC Prague bez účtu. Každý prohlížeč dostane vlastní testovací směnu. Menu, přehled firmy, bar a výdej v jedné relaci pracují se stejnými ukázkovými objednávkami. Výchozí režim je bez plateb. Soukromý pilot má vlastní web a databázi.

Lokálně zapnete stejný režim příkazem `NOQUEUE_OPEN_BETA=true npm run dev`. V tomto režimu `/` otevírá přehled EPIC Prague. Při běžném `npm run dev` je na `/` prezentační web.

NOQUEUE propojuje objednávání nápojů přes QR, práci obsluhy a přehled podniku. Tento repozitář obsahuje **web a všechny tři mobilní webové aplikace** ze stejného nasazení. Aplikace se instalují jako PWA s vlastní ikonou a úvodní adresou. Sdílejí jednu databázi, menu, bary, frontu a historii. Beta používá ukázkové platby a má režim směny bez plateb.

## Web a aplikace

| Vstup | Obecná trasa | Přímý vstup pro EPIC Prague | Funkce |
| --- | --- | --- | --- |
| Web NOQUEUE | `/` | — | Prezentace, ukázka aplikací, tarify, kalkulačka přínosu pro podnik a ukázkový kontaktní formulář |
| Zákazník | `/zakaznici` | `/zakaznici/menu/epic-club-prague` | Výběr podniku, menu, košík, dostupnost baru, odpočet, výdejní kód, historie, hodnocení a body |
| Firma | `/firmy` | `/firmy/epic-club-prague` | Objednávky, menu, bary a kapacita, tým, tržby, recenze, QR a správa testovací směny |
| Bar | `/bar` | `/bar/epic-club-prague` | Fronta Nové / V přípravě / K výdeji, přidělení obsluze, předání, dostupnost nápojů a vydané objednávky |
| Výdejní obrazovka | — | `/bar/epic-club-prague/vydej` | Číslo, bar a stav aktivních objednávek. Soukromý výdejní kód vidí pouze objednávající host. |

Tarif **Starter** má až dva bary, QR menu, kartu a základní statistiky. **Pro** přidává více barů, automatické směrování, slevy, vlastní značku a VIP objednávky. **Enterprise** nabízí neomezené bary, pokročilé řízení kapacity a individuální integrace. Ceník webu se bere ze `source/lib/domain.ts`.

### Instalace na telefon

- Na iOS otevřete příslušnou aplikaci v Safari. V nabídce **Sdílet** zvolte **Přidat na plochu**.
- Na Androidu otevřete příslušný vstup v Chrome a použijte **Nainstalovat aplikaci** nebo **Přidat na plochu**.
- Soubor `public/manifest.webmanifest` patří zákaznické aplikaci, `public/firmy.webmanifest` firemní aplikaci a `public/bar.webmanifest` baru. Pro práci s objednávkami je potřeba připojení. Bez připojení zobrazí service worker informační stránku.

## Spuštění z repozitáře

Potřebujete Node.js **22.13+** a npm. Projekt používá vestavěný `node:sqlite` pro lokální simulaci databáze D1 a ověřuje se také na Node.js 24.

```sh
npm ci
npm run dev
```

Otevřete `http://127.0.0.1:4173`. Lokální databáze vznikne v `.beta-local/beta.sqlite`. Každý nový profil prohlížeče dostane vlastní směnu. Lokální beta funguje bez klíčů, Stripe, Supabase, SMTP i VAPID. Chcete-li spustit již sestavenou aplikaci na jiném portu, použijte `node scripts/local.mjs --port 4176`.

```sh
npm run build
npm test
```

Sestavení vytvoří Worker `dist/server/index.js`, který obsluhuje stránky, klientský balík, assety i API. `npm test` ověřuje sdílenou směnu, samostatné role, přihlášení do pilotu, objednávku, skupinové košíky, tarify, čekání, dva barmany, výdej a hodnocení. Testy potřebují předem sestavený Worker. Výstupy sestavení, lokální databáze, relace a soubory s tajnými údaji jsou mimo verzování.

## Společná směna EPIC Prague bez plateb

1. Otevřete `/firmy/epic-club-prague`. V **Bary** nastavte jednoho barmana na **Main Floor Bar** a jednoho na **Lounge Bar**.
2. V záložce **Testovací směna** klikněte na **Zapnout směnu bez plateb**. Přepínač spravuje hostitel a platí pro tuto směnu a podnik.
3. Vygenerujte pozvánku pro obsluhu a pozvánku pro hosty. Otevřete je v samostatných profilech prohlížeče nebo na více telefonech. Pozvánky platí osm hodin a odkazují na stejnou frontu. Na soukromém webu potřebuje každý účastník také přístup k webu v ChatGPT Sites.
4. Zákazník zvolí položky a v košíku klikne na **Odeslat na bar**. Objednávka se zobrazí ve frontě bez platební stránky a s nulovou účtovanou částkou. V běžném režimu bety je místo toho dostupná simulace karty, Apple Pay a Google Pay.
5. Každý barman používá vlastní profil. Při prvním převzetí se objednávka přiřadí jedné osobě. Druhá vidí přiřazení a může objednávku převzít po uvolnění. Obsluha potvrdí připravení a k výdeji zadá soukromý kód zákazníka. U alkoholu potvrdí kontrolu věku 18+. Opakovaný nebo souběžný výdej stejné objednávky API odmítne.
6. Host sleduje stav a odpočet. Firma vidí výsledný stav ve své tabulce. Ve frontě baru se hotová objednávka přesune mezi **Vydané** s časem a jménem obsluhy. Za výdej získá host 100 bodů a dalších 25 za jedno hodnocení.

### Odeslání, výdej a dostupnost po barech

- Před odesláním host uvidí rozmezí čekání. Při výpadku má **Čekám na potvrzení**. Aplikace uloží identifikátor pokusu i položky do prohlížeče, po návratu ve stejné relaci nejdřív ověří přijetí a používá stejný identifikátor při opakování. Přijatou objednávku znovu nevytvoří. Po překročení odhadu zůstane bar v panelu s informací **Bar má zpoždění**.
- Obsluha otevře **Výdej přes QR** rovnou z fronty. Kamera nebo ruční kód najde připravenou objednávku ve stejné provozovně. Zobrazí bar a položky, u alkoholu vyžádá ověření věku. Výdej dokončí samostatné potvrzení.
- Na baru otevřete **Další → Dostupnost nápojů**, vyberte bar a označte nápoj. Nová objednávka hledá bar, který zvládne všechny položky. Stávající lístek zůstane na původním baru a přesune se nahoru do **K dořešení**. Stejné menu **Další** obsahuje zvuk, vytížení, společnou přípravu a pokyny pro práci ve dvou.
- Obsluha převezme řešení nebo ho předá kolegovi. Po doplnění zásoby tlačítko **Vyřešeno** vrátí lístek do předchozí fáze. U objednávky bez platby může obsluha zrušit celý lístek a uvést důvod pro hosta. Případnou simulovanou platbu vrací majitel v transakcích. Host vidí výpadek a výsledek v detailu a historii. Během řešení se jeho odpočet nezobrazuje.
- **Přehled podniku** zobrazuje zvlášť aktivní objednávky, objednávky k dořešení a objednávky po termínu. Stav jednotlivých barů je v části **Bary**. V **Přípravě směny** majitel najde přístup obsluhy a nastavení postupů. Sekce **Zákaznický QR kód** umožňuje označit vstup, stůl nebo bar, otevřít zákaznický náhled bez objednávání a stáhnout QR kód. Ve veřejné betě QR připojí hosty ke sdílené směně na osm hodin. V soukromém pilotu se host řídí přístupem k pilotnímu webu.

### Zkouška na telefonech v EPIC Prague

1. Majitel otevře přehled a přes **Příprava směny → Zákaznický QR kód** připraví vstup do zákaznického menu. Pro sdílenou betu dá obsluze pozvánku do stejné směny. V neveřejném pilotu použije každý člen obsluhy schválený e-mail.
2. Několik hostů poprvé naskenuje QR kód a odešle různé objednávky bez platby. Zaznamenejte čas od skenu do odeslání, bar a počáteční odhad. Host má stav a bar v připnutém panelu. Soukromý kód je v detailu a po připravení přímo v panelu.
3. Dva barmani otevřou **Frontu**, porovnají **Moje** a **Další na řadě** a jednou předají rozpracovanou objednávku přes **Předání kolegovi**. Ověřte, že převzetí, dokončení a výdej jsou vidět u správné objednávky. Při výdeji zadejte kód hosta.
4. Během čekání jeden host vypne Wi‑Fi i mobilní data. Další zamkne telefon. Po návratu připojení nebo do aplikace zkontrolujte aktuální stav a stejný výdejní kód. Při výpadku otevřená aplikace ukazuje poslední známý stav a odpočet se pozastaví.
5. Zapište rozdíl mezi prvním odhadem a časem připravení. V přehledu majitele porovnejte počet otevřených objednávek, objednávky po termínu, medián od přijetí do připravení a vytížení obou barů.

### Testovací profily

Ukázkové přihlášení v betě nabízí Apple/iCloud, Google/Gmail, e-mail a telefon. E-mail a telefon používají kód `246810`. Formuláře neposílají kontaktní údaje ani zprávy. Oprávnění ve sdílené směně určuje pozvánka. Výběr jména v profilu slouží k zobrazení a dohledání práce obsluhy.

### Opakovatelný zátěžový test

```sh
npm run build
npm run test:shift
```

Scénář běží 600 sekund v reálném čase. Vytvoří samostatnou směnu EPIC Prague, jednoho hostitele, 12 zákaznických relací, dva barmanské profily a 36 objednávek v různých časech, včetně nárazových špiček. Obě fronty se zpracovávají souběžně. Test používá skutečné trasy a API bety, v lokálním režimu s prázdnou databází v paměti. Sleduje dostupnost a vytížení baru, shodu odpočtu u zákazníka i barmana, předání práce, ochranu soukromého kódu, kontrolu věku, dvojité převzetí a dvojitý výdej. Na konci kontroluje 36 různých časů připravení i výdeje, nulové platby, prázdnou frontu, historii, součet bodů a záznam hodnocení ve firmě.

Pro krátkou technickou zkoušku použijte `npm run test:shift -- --seconds=25`. Parametr `--report=/absolutni/cesta/vysledek.json` uloží anonymní statistiky a čas každé objednávky. Časy v tabulce reportu jsou sekundy od prvního přijetí objednávky. Pro hostovaný test použijte `--origin=https://<váš-beta-web>`. Na soukromém ChatGPT Sites lze přidat `--sites-token-stdin` a bezpečně předat token určený pro daný web na standardním vstupu. Test vytváří vlastní izolovanou směnu a web se během něj nemá znovu nasazovat.

### Ověření společného stavu objednávky

Desetiminutová lokální simulace 5. 12. 2026 dokončila 36 objednávek z 12 hostovských relací, celkem 51 nápojů bez plateb. Alex vydal 19 objednávek a Nina 17. Obě fronty byly po konci prázdné. Host a bar dostali stejný odhad u všech 36 objednávek. Test ověřil i odhad majitele, obnovení výdejního kódu a souběžnou přípravu obou barmanů.

Medián od přijetí do připravení byl 30,1 s. Simulované připravení nastalo v mediánu o 64,5 s dříve, než uváděl první odhad. Tyto časy měří scénář s naprogramovanou obsluhou. Shoda odhadu a průchod objednávky bez platby byly ověřeny i samostatnou objednávkou na živé betě. Měření na telefonech v klubu je samostatná zkouška podle postupu výše.

### Výsledek desetiminutové směny

Automatizovaná směna na živé betě v ChatGPT Sites začala 05. 12. 2026 v 02:34:48 českého času. Použila fiktivní hosty a dva samostatné barmanské profily.

| Měření | Výsledek |
| --- | --- |
| Doba testu | 600,3 s |
| Objednávky a nápoje | 36 vydaných objednávek · 51 nápojů · 12 hostovských relací |
| Výdej podle obsluhy | Alex 19, Nina 17 |
| Různé časy | 36 připravení · 36 výdejů |
| Souběžně v přípravě a špička fronty | 2 v přípravě souběžně · 7 otevřených příprav ve špičce |
| Nejvyšší pozorovaný odhad čekání na jednom baru | 392 s |
| Čas do připravení | 18,9–106,8 s · medián 67,7 s |
| Čas do výdeje | 21,3–109,2 s · medián 71,2 s |
| Platby a tržby | 0 pokusů o platbu · 0 Kč |

Při předběžném běhu s limitem čekání 12 minut beta odmítla objednávku ve špičce. Celá směna byla následně zopakována s výchozím limitem 18 minut na obou barech. Uvedené časy měří simulovanou práci s aplikací.

Prošly kontroly přiřazení a předání přípravy, shody odpočtu u zákazníka a baru, opakovaného odeslání, soukromého výdejního kódu, kontroly věku a souběžného výdeje. Běžná sada testů i samostatný průchod mobilním rozhraním prošly.

<details>
<summary>Časy všech 36 objednávek</summary>

Čas v sekundách od přijetí první objednávky.

| Objednávka | Bar | Přijata | Připravena | Vydána |
| ---: | --- | ---: | ---: | ---: |
| 1 | Main Floor Bar | 0 | 19,48 | 23,42 |
| 2 | Lounge Bar | 2,37 | 28,26 | 31,49 |
| 3 | Main Floor Bar | 3,99 | 55,74 | 59,97 |
| 4 | Lounge Bar | 5,99 | 54,75 | 60,47 |
| 5 | Main Floor Bar | 27,98 | 90,3 | 92,62 |
| 6 | Lounge Bar | 39 | 81,81 | 85,09 |
| 7 | Main Floor Bar | 52,02 | 121,1 | 125,37 |
| 8 | Lounge Bar | 75,03 | 104,64 | 110,07 |
| 9 | Main Floor Bar | 76,13 | 151,83 | 154,09 |
| 10 | Lounge Bar | 77,19 | 143,54 | 146,8 |
| 11 | Main Floor Bar | 78,28 | 178,73 | 183 |
| 12 | Lounge Bar | 105,99 | 178,26 | 183,57 |
| 13 | Main Floor Bar | 124,99 | 205,55 | 207,89 |
| 14 | Lounge Bar | 143,03 | 213,55 | 217,02 |
| 15 | Main Floor Bar | 158,99 | 228,41 | 232,73 |
| 16 | Lounge Bar | 180,01 | 244,65 | 250 |
| 17 | Main Floor Bar | 181,18 | 251,25 | 253,59 |
| 18 | Lounge Bar | 182,23 | 275,99 | 279,31 |
| 19 | Main Floor Bar | 193,04 | 286,1 | 290,45 |
| 20 | Lounge Bar | 208,48 | 302,87 | 308,24 |
| 21 | Main Floor Bar | 228,02 | 321,09 | 323,45 |
| 22 | Lounge Bar | 248,03 | 330,07 | 333,45 |
| 23 | Main Floor Bar | 274,04 | 352,13 | 356,5 |
| 24 | Lounge Bar | 275,22 | 353,1 | 358,46 |
| 25 | Main Floor Bar | 276,37 | 383,19 | 385,56 |
| 26 | Lounge Bar | 312,02 | 392,16 | 395,52 |
| 27 | Main Floor Bar | 341,03 | 410,27 | 414,68 |
| 28 | Lounge Bar | 366,04 | 427,26 | 432,65 |
| 29 | Main Floor Bar | 386,02 | 437,36 | 439,73 |
| 30 | Lounge Bar | 399,01 | 462,32 | 465,81 |
| 31 | Main Floor Bar | 417,5 | 460,8 | 465,2 |
| 32 | Lounge Bar | 441,03 | 493,66 | 499,04 |
| 33 | Main Floor Bar | 477,04 | 495,97 | 498,34 |
| 34 | Lounge Bar | 497,01 | 524,79 | 528,65 |
| 35 | Main Floor Bar | 528,01 | 560,79 | 565,25 |
| 36 | Lounge Bar | 550,08 | 590,76 | 596,12 |

</details>

## Jak jsou části uspořádané

| Cesta | Obsah |
| --- | --- |
| `client/index.tsx` | Vstup webu, směrování mezi aplikacemi a klientské sestavení |
| `source/components/marketing.tsx` | Web, tarify, kalkulačka a formuláře |
| `source/components/venue-portal.tsx`, `mobile-app.tsx`, `mobile-orders.tsx` | Výběr podniku, navigace, profily a zákaznická historie |
| `source/components/operations.tsx`, `bar-board.tsx`, `beta-shift.tsx` | Košík, obsluha, výdej, dashboard a správa směny |
| `source/lib/beta.ts`, `bar-queue.ts`, `domain.ts` | Oprávnění, životní cyklus objednávky, odhady čekání, kapacita a souběh |
| `worker/index.ts`, `worker/repository.ts`, `drizzle/` | HTTP rozhraní, soubory aplikace, úložiště D1 a migrace |
| `worker/pilot.ts` | Volitelný oddělený pilot se skutečným ověřením účtu |
| `public/` | Ikony, manifesty, fonty a další prostředky |
| `scripts/` | Sestavení, lokální server, balení a ověřovací scénáře |

Backend zapisuje data směny pod klíčem odvozeným z relace hostitele a podniku. Účastníky připojuje expirovatelná pozvánka. Zákazník dostává plná data a výdejní kód pouze ke svým objednávkám. Výdejní obrazovka používá omezenou projekci. Souběžné zápisy chrání kontrola verze záznamu D1. Aplikace průběžně obnovují data z API. Odhad zohledňuje aktivní objednávky, počet barmanů a dobu přípravy položek. Obsluha vždy potvrzuje skutečné připravení a výdej.

### Rozhraní bety

| Trasa | Použití |
| --- | --- |
| `GET /api/demo/state?venue=epic-club-prague&view=menu` | Menu, fronta a vlastní objednávky hosta |
| `GET /api/demo/state?venue=epic-club-prague&view=bartender` | Aktivní lístky, přiřazení a historie výdeje |
| `GET /api/demo/state?venue=epic-club-prague&view=dashboard` | Stav směny dostupný hostiteli |
| `POST /api/demo/invite`, `join`, `shift-payment-mode` | Vytvoření pozvánky, připojení účastníka a změna platebního režimu hostitelem |
| `POST /api/demo/checkout`, `transition`, `claim-order`, `release-order` | Vytvoření objednávky a změny během přípravy a výdeje |
| `POST /api/demo/order-issue` | Převzetí, předání, vyřešení nebo zrušení lístku s nedostupným nápojem |
| `GET /api/demo/customer-activity`, `POST /api/demo/review` | Historie, body a hodnocení hosta |

Zápisy přijímají JSON ze stejného původu a používají relaci prohlížeče v cookie `nq_demo`. Parametr `venue` vybírá provozovnu. Přesná těla požadavků pro objednávku, změnu stavu a výdej ukazuje `scripts/epic-shift.mjs`. Základní dokumenty webu mají vlastní stránky `/podminky`, `/soukromi`, `/cookies` a `/vraceni-plateb`.

## Nasazení na ChatGPT Sites

- `.openai/hosting.json` obsahuje zástupný identifikátor projektu a vazbu databáze `DB`. Před nasazením nastavte identifikátor vlastního projektu. Proměnná `NOQUEUE_OPEN_BETA=true` zapíná veřejnou ukázku bez účtu.
- Spusťte `npm ci`, `npm run build` a `node scripts/package.mjs /absolutni/cesta/noqueue-beta.tar.gz`. Archiv obsahuje Worker a migraci `drizzle/0000_beta_records.sql`.
- Aplikujte migraci D1 a připojte binding `DB`. Ověřte `/`, `/zakaznici`, `/firmy` a `/bar`. Při nasazení z jiného účtu nebo na jinou doménu upravte návratovou adresu Supabase pilotu.
- GitHub uchovává zdrojový kód. Web a aplikace se spouštějí přes Worker s databází D1.

## Volitelný pilot se skutečným přihlášením

`/pilot` je oddělený od bety. Má vlastní objednávky, provoz a historii. Supabase ověřuje přístup e-mailem a aplikace po ověření určuje roli. Pilot nepoužívá pozvánky běžné bety a má simulované platby. Desetiminutový test se spouští na betě a pilotní data nevyužívá.

### Produkty provozovny

Majitel pilota otevře **Přehled → Produkty → Přidat produkt**. Vyplní název, cenu a kategorii. V dalších údajích může doplnit objem, přípravu, DPH, náklady a alergeny. Nový produkt se po uložení objeví v zákaznickém menu přihlášené provozovny. V katalogu lze změnit údaje i dostupnost.

### Postupy přípravy pro obsluhu

U produktu otevřete **Postup pro obsluhu** a zapište množství na jednu porci, postup a podání. Ukázkové produkty mají předvyplněné recepty bety. Postup můžete upravit nebo vymazat. V **Přehledu podniku → Další → Nastavení** přepínačem **Zobrazovat postupy obsluze** zpřístupníte postupy u aktivních objednávek na baru. Přepínač se ukládá pro danou provozovnu a ve výchozím stavu je vypnutý. Zákaznické menu a výdejní obrazovka postupy nedostávají.

Při výdeji aplikace označí chybný kód červeně přímo u pole. U alkoholu formulář zvlášť zobrazí chybějící potvrzení věku. Po opravě lze dokončit stejnou objednávku.

### Tým obsluhy

V **Přehledu podniku → Tým** majitel přidá jméno a ověřovanou e-mailovou adresu barmana. Tlačítko **Pozvat** připraví zprávu v e-mailové aplikaci. Barman otevře pilot a přihlásí se stejnou adresou. Jméno z týmu se zobrazuje v přiřazení a záznamech výdeje. Majitel může jméno upravit nebo přístup k baru odebrat. Změny oprávnění se promítnou i do existujících relací. U soukromého ChatGPT Sites musí mít barman současně povolený přístup k webu.

### Živý test v přehledu majitele

Vedle zátěžového testu bety má pilot vlastní desetiminutový scénář. V přehledu majitele na `/pilot/firmy/epic-club-prague` otevřete **Test směny** a zvolte **Spustit 10minutový test**. Hotový test se v přehledu sbalí do jednoho řádku. Aplikace sama vytvoří až 36 označených testovacích objednávek bez plateb, rozdělí přípravu mezi Alexe a Ninu a zaznamená výdeje. Přehled ukazuje odpočet směny, počty podle stavu, obsluhu a časy jednotlivých objednávek.

Test spouští pouze majitel pilota. Nechte některou stránku pilota v majitelském prohlížeči otevřenou. Server ukládá plán a průběh. Pokud se prohlížeč uspí nebo pilot zavřete, další aktualizace po návratu zpracuje zbývající plánované kroky. Testovací záznamy mají nulovou úhradu a zůstávají v historii směny.

| Nastavení Workeru | Účel |
| --- | --- |
| `NOQUEUE_PILOT_SUPABASE_URL` | Adresa vlastního Supabase projektu |
| `NOQUEUE_PILOT_SUPABASE_KEY` | Publishable key projektu |
| `NOQUEUE_PILOT_OWNER_EMAIL` | Ověřená e-mailová adresa majitele |
| `NOQUEUE_PILOT_STAFF_EMAILS` | Ověřené adresy obsluhy, oddělené čárkami |
| `NOQUEUE_PILOT_GOOGLE_ENABLED` | Hodnota `true` nabídne Google, pokud je poskytovatel potvrzený také v Supabase |

V Supabase Auth přidejte do povolených návratových adres `https://<vaše-doména>/api/pilot/auth/return`. Výchozí šablona posílá přihlašovací odkaz. Volitelná šablona se šestimístným kódem funguje také. Odkaz lze otevřít v jiném prohlížeči s přístupem k webu a platí v pilotu nejvýše 15 minut. Pro doručování běžným zákazníkům nastavte vlastní SMTP. Výchozí odesílač Supabase je omezený a slouží pro testy. Skutečné přihlášení je dostupné e-mailem a volitelně přes Google. Apple a telefon zůstávají součástí ukázkového přihlášení v betě.

## Podklady provozoven a kontrola bety

Loga EPIC Prague a DupleX slouží k označení provozoven v betě. Pocházejí z webů klubů a patří příslušným držitelům práv. Písma jsou lokální s licencí OFL. [Logo EPIC Prague](https://www.epicprague.com/dist/front/images/logo_square.svg) · [Logo DupleX](https://www.duplex.cz/wp-content/uploads/2025/03/DUPLEX-rooftop-club-logo-web.png)

- `public/venues/epic-revolucni.webp` zobrazuje palác Batex v Revoluční 3, kde sídlí EPIC Prague. Autor JiriMatejicek, 2021. [Zdroj](https://commons.wikimedia.org/wiki/File:Praha_Stare_Mesto_Revolucni_3.jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- `public/venues/duplex-vaclavske.webp` zobrazuje DupleX na Václavském náměstí. Autor Jose Mesa, 2011. [Zdroj](https://commons.wikimedia.org/wiki/File:Duplex_Restaurant_Caf%C3%A9_Club_Prague.jpg) · [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)

Obě fotografie byly zmenšeny, převedeny do WebP a v kartách dostávají responzivní ořez. Upravené soubory podléhají stejným licencím uvedeným u zdrojů.

Výsledky kontroly práva, použitelnosti a nákladových limitů jsou v [auditním přehledu](AUDIT.md).
