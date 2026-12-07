import {Brand} from './brand'

const links=[['/podminky','Podmínky bety'],['/soukromi','Soukromí'],['/cookies','Cookies a úložiště'],['/vraceni-plateb','Vrácení plateb']] as const
const titles={...Object.fromEntries(links),'/zpracovani':'Zpracování údajů'}

export function LegalLinks(){
 return <nav aria-label="Podmínky a soukromí">{links.map(([href,label])=><a href={href} key={href}>{label}</a>)}</nav>
}

export function BetaLegal({path}:{path:string}){
 if(!Object.hasOwn(titles,path))return null
 return <main className="shell legal" id="nq-main"><Brand/><h1>{titles[path]}</h1><article>
  {path==='/podminky'&&<>
   <p>nonqueue.com Beta je ukázka objednávání nápojů, přípravy a výdeje. Používejte fiktivní objednávky, jména a poznámky. Cena v menu i v přehledu představuje ukázkový údaj. Testovací objednávka nezakládá nákup, předplatné ani nárok na vydání nápoje.</p>
   <h2>Provozovny v testu</h2><p>Názvy podniků poskytují kontext ukázky. Testovací menu, ceny, hodnocení a průběh směn nejsou jejich oficiální nabídkou. Alkoholické položky simulují kontrolu věku 18+ při výdeji.</p>
   <h2>Přístup do směny</h2><p>Veřejná beta otevírá samostatnou testovací relaci. Sdílenou směnu otevře účastník s pozvánkou od hostitele. Přihlášený pilot je neveřejný a roli ověřuje podle e-mailu.</p>
   <h2 id="fotografie-provozoven">Fotografie provozoven</h2>
   <p>EPIC Prague sídlí v paláci Batex. Exteriér zachytil JiriMatejicek v roce 2021. <a href="https://commons.wikimedia.org/wiki/File:Praha_Stare_Mesto_Revolucni_3.jpg">Původní fotografie</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></p>
   <p>DupleX na Václavském náměstí vyfotil Jose Mesa v roce 2011. <a href="https://commons.wikimedia.org/wiki/File:Duplex_Restaurant_Caf%C3%A9_Club_Prague.jpg">Původní fotografie</a> · <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a></p>
   <p>Fotografie jsou zmenšené, převedené do WebP a v kartách oříznuté podle rozměrů obrazovky.</p>
   <p>Loga označují jednotlivé podniky v ukázce. Pocházejí z oficiálních webů klubů. <a href="https://www.epicprague.com/">EPIC Prague</a> · <a href="https://www.duplex.cz/">DupleX</a></p>
  </>}
  {path==='/soukromi'&&<>
   <p>Veřejná beta spojuje kroky jedné směny pomocí náhodné relace. Zapisuje stav testovacích objednávek, výdej a zadané ukázkové údaje. Nepoužívejte skutečné kontakty ani citlivé údaje v poznámkách či hodnocení.</p>
   <h2>Neveřejný pilot</h2><p>Pro přihlášení posíláte zadaný e-mail službě Supabase Auth. nonqueue.com používá ověřený identifikátor, e-mail, zobrazované jméno a oprávnění k provozovně. U přípravy a výdeje se ukládá jméno obsluhy a čas pro dohledání práce ve směně.</p>
   <h2>Uložení a příjemci</h2><p>Web běží na ChatGPT Sites a jeho databázi. Přihlášení pilota zajišťuje Supabase. E-mailový odkaz platí v pilotu až 15 minut. Provozní historie zůstává u směny. Doba platnosti souborů v prohlížeči je uvedená v pravidlech úložiště.</p>
   <h2>Dotazy a práva</h2><p>Pokud máte dotaz k pozvánce nebo chcete požádat o přístup, opravu či výmaz údajů k testu, kontaktujte hostitele, který vás pozval. Informace o právech a možnosti podat stížnost zveřejňuje Úřad pro ochranu osobních údajů. <a href="https://uoou.gov.cz/">Úřad pro ochranu osobních údajů</a></p>
  </>}
  {path==='/cookies'&&<>
   <p>Aplikace ukládá technické údaje pro relaci, košík a funkce, které používáte. Vlastní reklamní ani analytické sledování je v betě vypnuté.</p>
   <dl className="legal-storage">
    <div><dt><code>nq_demo</code></dt><dd>Náhodná relace pro ukázkové objednávky a směnu. Platí 30 dní.</dd></div>
    <div><dt><code>nq_epic_pilot</code></dt><dd>Přihlášení do neveřejného pilota. Platí podle ověření, nejvýše osm hodin.</dd></div>
    <div><dt><code>nq_epic_pkce</code></dt><dd>Dočasný ověřovací údaj pro volitelný přihlašovací postup. Při novém přihlášení přes Google platí deset minut.</dd></div>
    <div><dt>Úložiště prohlížeče</dt><dd>Košík, poslední otevřená objednávka a zvolené nastavení rozhraní zůstávají v prohlížeči do vymazání nebo do nahrazení další volbou. Rozpracované odeslání se uloží s obsahem objednávky, aby šlo po výpadku obnovit bez duplikátu. Po potvrzení nebo zamítnutí se tento záznam odstraní. Základní stránka je dostupná i při výpadku připojení.</dd></div>
   </dl>
   <p>ChatGPT Sites může samostatně používat technické prostředky pro přihlášení a zabezpečení. Údaje webu můžete vymazat v nastavení prohlížeče. Tím skončí i přístup k anonymní relaci.</p>
  </>}
  {path==='/vraceni-plateb'&&<>
   <p>Beta přijímá pouze testovací objednávky. Ukázková platba a ukázková refundace mění stav v aplikaci. Není z nich skutečná platba, účetní doklad ani částka k vrácení.</p>
   <p>Objednávku čekající na ukázkovou platbu může host zrušit. Ukázkovou refundaci může z pozice hostitele provést vedoucí směny v přehledu transakcí.</p>
  </>}
  {path==='/zpracovani'&&<p>Informace o zpracování údajů v této ukázce najdete na stránce <a href="/soukromi">Soukromí</a>. Podmínky zpracování pro skutečný provoz závisejí na provozovateli a dodavatelích konkrétního nasazení.</p>}
  <LegalLinks/>
 </article></main>
}
