# Kontrola NOQUEUE Beta

Rozsah zahrnuje veřejnou ukázku, soukromý pilot EPIC Prague a jejich zdrojový kód pro ChatGPT Sites. Ukázkové objednávky, úhrady a refundace v těchto nasazeních nemění skutečné peníze ani předplatné.

## Právní a provozní body

| Bod | Výsledek |
| --- | --- |
| 1. Soukromí | Stránka `/soukromi` popisuje relaci bety, ověření soukromého pilota, účely a použité služby. K úplnosti identifikace a kontaktního kanálu chybí potvrzené údaje správce a ověření jeho role. |
| 2. Podmínky | `/podminky` popisuje testovací režim, pravidla pozvánek a podnikovou izolaci. Obchodní podmínky skutečné placené služby závisejí na provozovateli a způsobu prodeje. |
| 3. Cookies | `/cookies` uvádí použití a životnost aplikačních cookies, účel místního úložiště a způsob jeho vymazání. |
| 4. Souhlas s cookies | Aplikace nepoužívá volitelné reklamní ani analytické cookies. Údaje zůstávají omezené na relaci, zvolená nastavení a vyžádané funkce. Před nasazením volitelného sledování by jeho spuštění muselo čekat na volbu uživatele. |
| 5. Refundace a potvrzení | `/vraceni-plateb` popisuje zrušení a refundaci ukázkové objednávky. Ovládací prvky označují platbu a refundaci jako simulaci. Podmínky skutečné platby a příslušné informace pro spotřebitele jsou otevřené před ostrým prodejem. |
| 6. Nezbytné údaje | Vyřazen sběr opuštěných košíků. Veřejná beta nemá kontaktní sběr. Soukromý testovací formulář přijímá adresy v doméně `.test`. Soukromý pilot používá ověřený e-mail a jméno pro role a evidenci obsluhy. Expirované relace a přihlašovací údaje průběžně uklízí server při zpracování požadavků na přihlášení. |
| 7. Analytika | Bez marketingových a analytických skriptů. Provozní přehled vychází z vlastních testovacích objednávek a změn jejich stavů. |
| 8. Vložené služby | Žádná vložená vzdálená videa, iframe či měřicí skripty v ověřovaných vstupních stránkách. QR kamera se otevírá na vyžádání. Skripty a připojení klienta omezuje CSP na původ webu. |
| 9. Přístupnost | Dvanáct kontrol hlavních obrazovek v mobilním Chromium prošlo bez automatického nálezu axe. Klávesnicí byl ověřen přeskok na hlavní obsah a otevřený košík. Doplněn odkaz pro přeskočení na hlavní obsah. Výsledky nejsou úplný audit podle všech režimů a asistivních technologií. |
| 10. Alternativní texty | Obsahové obrázky a QR kódy mají popis účelu. Dekorativní obrázky používají prázdný alternativní text a znaky provozoven mají vedle sebe textový název. |
| 11. Kontrast | Na mobilním webu bylo zesíleno stínování za titulkem a úvodním textem. Při doplňkovém měření světlého a tmavého motivu měly dva řádky titulku kontrast nejméně 6,3 : 1 a úvodní text 12,1 : 1. Vzorky dalších prvků ověřené na barevných pozadích prošly. Měření nepokrývá všechny kombinace obsahu a rozlišení. |
| 12. Klávesnice a formuláře | Formuláře mají štítky a viditelné zaměření. Modální panely používají nativní dialog s klávesou Escape a izolací zaměření. |
| 13. Popisky tlačítek | Navigační tlačítka mají dostupné názvy odpovídající textu. Tlačítka testovací úhrady a refundace pojmenovávají prováděný úkon. |
| 14. Falešné recenze | Web neuvádí fiktivní veřejné reference. Hodnocení v aplikaci vyžaduje vydanou vlastní testovací objednávku. Souhrn v nabídce je označený jako testovací. |
| 15. Nedoložená tvrzení | Odstraněny sliby o ztrátách, vyšších tržbách a 30 dnech bez paušálu. Kalkulačka uvádí modelový výpočet a tarify jsou ukázkové. |
| 16. Identifikace podniku | Čeká na potvrzený název, IČO, sídlo a kontaktní e-mail provozovatele. Beta nabízí testovací provoz a nemá nákup placených služeb. |
| 17. Práva k obrázkům | Karty EPIC Prague a DupleX zobrazují skutečné exteriéry s doloženou licencí Creative Commons. Zdroj, autor, úpravy a licence jsou uvedeny v betě i v [README](README.md#podklady-provozoven-a-kontrola-bety). Loga z webů klubů slouží k identifikaci provozoven a mají vlastní držitele práv. Písma mají soubory licence OFL. |
| 18. Místní právo | Prověřeny české požadavky na cookies, ochranu údajů, spotřebitelský prodej, informace o alergenech, prodej alkoholu a použitelnost pravidel přístupnosti. Reálný prodej vyžaduje posoudit konkrétní provozovnu, identifikaci prodejce a jeho postup ověřování věku. |
| 19. Další rizika | Omezena velikost požadavku, zápisy a přihlášení. Soukromý pilot používá samostatné úložiště a přístup podle role. QR nebo kód pro výdej patří objednávajícímu hostu. Žádné skutečné platby v tomto nasazení. |

## Rizika nákladů

| Bod | Výsledek |
| --- | --- |
| 1. AI běžící ve smyčce | Nasazený Worker nespouští AI ani vzdálenou generaci. Plán testovací směny má pevný počet kroků a končí. Ve skryté kartě se pozastaví průběžná obnova fronty a běh simulace z prohlížeče. |
| 2. Dlouhé vstupy do chatu | Beta nemá AI chat. Zápisy přes podporované JSON API mají strop 16 KiB a jednotlivá pole mají validační limity. |
| 3. Opakovaná zkušební doba | Nasazená beta nezakládá předplatné ani placenou zkušební dobu. Odebrán slib prvních 30 dní bez paušálu. |
| 4. Falešné účty | Veřejná beta nemá registraci skutečných účtů a při prvním načtení nevytváří prázdný stav v databázi. Zápisy mají společný hodinový strop. Skutečné ověřování je v neveřejném pilotu. |
| 5. Velká profilová fotografie | Nasazený Worker nemá endpoint pro upload obrázků uživatele. JSON požadavky se odmítají už při překročení limitu. |
| 6. Hromadné generování | Aplikace nemá účtovanou generaci médií ani dávkové AI volání. Změny stavu mají omezení požadavků a každá testovací směna má určený strop objednávek. |
| 7. Pozvánkový spam | Pozvánky bety jsou omezené časem a množstvím. Pozvánka obsluze soukromého pilota připraví zprávu v e-mailové aplikaci majitele. Aplikace sama neodesílá hromadné pozvánky. |
| 8. Velké množství přehrání videa | Stránky nemají streamované demo video ani video embed. Skenování QR používá místní náhled kamery se souhlasem uživatele. |
| 9. Cizí AI na účet aplikace | Zdroj nasazení nemá veřejné AI API ani klíč k poskytovateli AI. Role majitele v pilotu se určuje serverem. |
| 10. Hromadné přihlašovací kódy | Veřejná beta e-maily nevydává. Pilot omezuje odeslání podle klienta a adresy a má společný strop 50 požadavků na e-mail v hodině před voláním Supabase. Omezení Supabase nebo SMTP platí souběžně. |

Patnáct automatických testů prošlo. Zkrácený test směny se dvěma barmany dokončil 36 objednávek s různými časy připravení a výdeje a bez plateb. Kontrola produkčních závislostí npm v době auditu nenašla známé problémy.

Aplikační rozpočty chrání zápisy a odchozí e-maily. Ceny, monitorování fakturace a limity na straně externích poskytovatelů spravuje jejich účet.

## Zdroje

- Technické a netechnické cookies. [ÚOOÚ](https://uoou.gov.cz/verejnost/qa-otazky-a-odpovedi/cookies)
- Identifikace správce, informace o zpracování a práva subjektu údajů. [GDPR, zejména článek 13](https://eur-lex.europa.eu/legal-content/CS/TXT/?uri=CELEX%3A32016R0679)
- Informace pro zákazníky a odstoupení od smlouvy. [ČOI](https://coi.gov.cz/faq/a-kdy-mohu-od-smlouvy-odstoupit-13/)
- Přístupnost některých výrobků a služeb včetně elektronického obchodování. [ČOI](https://coi.gov.cz/pro-podnikatele/pristupnost-vyrobku-a-sluzeb-pro-podnikatele/)
- Alkohol, věkové ověření a údaje prodejce při prodeji na dálku. [SZPI](https://www.szpi.gov.cz/soubor/prilohy-internetovy-prodej-lihovin.aspx#page=5)
