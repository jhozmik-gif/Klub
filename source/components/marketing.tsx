'use client'
import {useEffect,useRef,useState,type FormEvent,type PointerEvent,type ReactNode} from 'react'
import Link from 'next/link'
import {BarChart3,Check,ChevronDown,Clock3,GlassWater,Layers3,Menu,Monitor,Moon,Plus,Radio,ScanLine,Smartphone,Sun,Tablet,X} from 'lucide-react'
import {AnimatePresence,motion,useMotionValue,useReducedMotion,useScroll,useSpring,useTransform} from 'framer-motion'
import {Brand,roles} from './brand'
import {ScrollIndicator,WaveBackdrop} from './visual-motion'
import {czk,plans as defaults} from '@/lib/domain'

export type WebsitePlan=(typeof defaults)[number]&{commission:number}
type Mode='guest'|'bar'|'pickup'|'dashboard'
const modes:{id:Mode;label:string;icon:typeof Smartphone;path:string;heading:string;description:string}[]=[
 {id:'guest',label:'Zákazník',icon:Smartphone,path:roles[1][1],heading:'Objednávka přímo z telefonu.',description:'Host načte QR kód, vybere pití a sleduje, kdy bude připravené.'},
 {id:'bar',label:'Barman',icon:Tablet,path:roles[2][1],heading:'Objednávky v pořadí přípravy.',description:'Obsluha vidí zaplacené objednávky a stejné nápoje může připravit najednou.'},
 {id:'pickup',label:'Výdej',icon:Monitor,path:'/pickup/eclipse-club-prague',heading:'Host přijde, až když je hotovo.',description:'Na výdejní obrazovce je číslo objednávky. Při převzetí host ukáže soukromý kód.'},
 {id:'dashboard',label:'Dashboard',icon:BarChart3,path:roles[3][1],heading:'Přehled o průběhu směny.',description:'Tržby, vytížení barů, čekací doby a oblíbené nápoje na jednom místě.'},
]
const inputs=[
 {label:'Objednávky navíc za večer',max:100000,step:1},
 {label:'Otevřené večery za měsíc',max:31,step:1},
 {label:'Průměrná útrata za objednávku (Kč)',max:100000,step:.01},
 {label:'Průměrný náklad na nápoje v objednávce (Kč)',max:100000,step:.01},
 {label:'Běžné objednávky přes QR za večer',max:100000,step:1},
]
const faqs=[
 ['Potřebují hosté stáhnout aplikaci?','Stačí fotoaparát v telefonu. QR kód otevře menu v prohlížeči a host může objednat bez registrace.'],
 ['Jak fungují platby v betě?','V betě můžete zkusit schválení, zamítnutí i refundaci. Žádné skutečné peníze se nestrhávají.'],
 ['Kolik stojí beta?','Vyzkoušení bety neúčtuje platbu ani nezakládá předplatné. Údaje v ceníku slouží k porovnání navrhovaných tarifů.'],
 ['Můžu nonqueue.com používat na festivalu?','Tarif Enterprise je určený i pro festivaly a velké akce s více výdejními místy.'],
]
type Drawer='demo'|'kontakt'
const easing=[.22,1,.36,1] as const

export function DemoSwitcher({role}:{role?:'owner'|'guest'|'staff'}={}){
 const allowed=roles.filter(([,href])=>!role||role==='owner'||(!['/firmy','/admin'].includes(href)&&(role==='staff'||href!=='/bar')))
 return <details className="demoSwitcher"><summary><Layers3 size={15}/> Demo režim <ChevronDown size={14}/></summary><div>{allowed.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</div></details>
}

function Magnet({children}:{children:ReactNode}){
 const reduced=useReducedMotion()
 const x=useSpring(0,{stiffness:310,damping:23}),y=useSpring(0,{stiffness:310,damping:23})
 return <motion.span className="nq-magnet" style={reduced?undefined:{x,y}} onPointerMove={event=>{
  if(reduced||event.pointerType!=='mouse')return
  const area=event.currentTarget.getBoundingClientRect()
  x.set((event.clientX-area.left-area.width/2)*.13)
  y.set((event.clientY-area.top-area.height/2)*.21)
 }} onPointerLeave={()=>{x.set(0);y.set(0)}}>{children}</motion.span>
}

function Reveal({children,className}:{children:ReactNode;className?:string}){
 const reduced=useReducedMotion()
 return <motion.div className={className} initial={reduced?false:{opacity:.38,y:24}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.15}} transition={{duration:.72,ease:easing}}>{children}</motion.div>
}

function Hero({demo,book}:{demo:boolean;book:()=>void}){
 const stage=useRef<HTMLElement>(null)
 const reduced=useReducedMotion()
 const pointerX=useMotionValue(0),pointerY=useMotionValue(0)
 const moveX=useSpring(pointerX,{stiffness:105,damping:21})
 const moveY=useSpring(pointerY,{stiffness:105,damping:21})
 const tilt=useTransform(moveX,[-42,42],[-6,6])
 const {scrollYProgress}=useScroll({target:stage,offset:['start start','end start']})
 const drift=useTransform(scrollYProgress,[0,1],[0,105])
 const artOpacity=useTransform(scrollYProgress,[0,.86,1],[1,.64,.06])
 function point(event:PointerEvent<HTMLElement>){
  if(reduced||event.pointerType!=='mouse')return
  const frame=event.currentTarget.getBoundingClientRect()
  pointerX.set((event.clientX-frame.left-frame.width/2)/frame.width*80)
  pointerY.set((event.clientY-frame.top-frame.height/2)/frame.height*70)
 }
 return <section id="demo" className="nq-hero" ref={stage} onPointerMove={point} onPointerLeave={()=>{pointerX.set(0);pointerY.set(0)}}>
  <WaveBackdrop/>
  <div className="nq-hero-rig" aria-hidden="true">
   <div className="nq-halo"/>
   <motion.div className="nq-hero-drift" style={reduced?undefined:{y:drift,opacity:artOpacity}}>
    <motion.div className="nq-hero-object" style={reduced?undefined:{x:moveX,y:moveY,rotate:tilt}}>
     <motion.img src="/noqueue-coupe.webp" alt="" width="980" height="1225" fetchPriority="high"
      initial={reduced?false:{scale:.91,opacity:0,rotate:-9}}
      animate={{scale:1,opacity:1,rotate:0}} transition={{duration:1.55,ease:easing}}/>
    </motion.div>
   </motion.div>
  </div>
  <div className="nq-wrap nq-hero-inner">
   <div className="nq-hero-copy">
    <motion.p className="nq-eyebrow" initial={reduced?false:{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:.48}}>
     <span/> Objednávky nápojů přes QR
    </motion.p>
    <h1 className="nq-hero-heading">
     <motion.span className="nq-lead-in" initial={reduced?false:{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:.6,delay:.08,ease:easing}}>Pro hosty i obsluhu</motion.span>{' '}
     {['Objednávky','přes QR.'].map((line,i)=><span className="nq-heading-mask" key={line}>
      <motion.span className="nq-heading-line" initial={reduced?false:{y:'108%'}} animate={{y:0}} transition={{duration:1,delay:.13+i*.11,ease:easing}}>{line}</motion.span>{i===0?' ':null}
     </span>)}
    </h1>
    <motion.div className="nq-hero-details" initial={reduced?false:{opacity:0,y:14}} animate={{opacity:1,y:0}} transition={{delay:.37,duration:.72,ease:easing}}>
     <p>Host otevře menu v telefonu. Bar přijme objednávku a host sleduje, kdy bude připravena k výdeji.</p>
     <div className="nq-actions">
      <Magnet>{demo?<Link className="nq-button nq-filled" href={roles[1][1]}>Vyzkoušet demo</Link>:<button className="nq-button nq-filled" onClick={book}>Rezervovat demo</button>}</Magnet>
      <a className="nq-button nq-outline" href="#jak-to-funguje">Jak to funguje</a>
     </div>
    </motion.div>
   </div>
   <div className="nq-hero-footer">
    <a className="nq-scroll" href="#jak-to-funguje"><span aria-hidden="true"/> Jak funguje výdej</a>
    <span>Bary <i/> Kluby <i/> Festivaly</span>
   </div>
  </div>
 </section>
}

function StageScreen({mode}:{mode:Mode}){
 if(mode==='guest')return <div className="nq-device nq-phone"><div className="nq-phone-camera" aria-hidden="true"/><div className="nq-device-brand">
  <div><strong>ECLIPSE</strong><small>Club Prague</small></div><span className="nq-live"><Clock3 size={13}/> 4–6 min</span>
 </div><div className="nq-device-menu"><span>Signature</span><span>Koktejly</span><span>Nealko</span></div>
 <div className="nq-mini-catalog">{[['Purple Eclipse','219 Kč','0'],['Midnight Paloma','209 Kč','1']].map(([name,price,index])=><div key={name}>
  <div className={'teaserPhoto photo'+index}/><strong>{name}</strong><small>{price}</small>
 </div>)}</div><div className="nq-phone-total"><span>Košík · 1 nápoj</span><strong>219 Kč</strong></div></div>
 if(mode==='bar')return <div className="nq-device nq-tablet"><div className="nq-device-brand"><strong>Main Stage Bar</strong><span className="nq-live"><Radio size={13}/> Otevřeno</span></div>
 <div className="nq-device-orders">{[['A41','1× Gin & Tonic','Připravuje se'],['A42','2× Purple Eclipse','Zaplaceno'],['A43','1× Mojito','Připraveno']].map(([code,order,state])=><div key={code}><div><strong>#{code}</strong><small>{order}</small></div><span>{state}</span></div>)}</div></div>
 if(mode==='pickup')return <div className="nq-device nq-tablet"><div className="nq-device-brand"><strong>ECLIPSE · Výdej</strong><span className="nq-live"><Radio size={13}/> Připojeno</span></div>
 <div className="nq-device-pickup"><div><small>Připravuje se</small><strong>A41</strong><span>Main Stage Bar</span></div><div><small>Připraveno</small><strong>A43</strong><span>Main Stage Bar</span></div></div></div>
 return <div className="nq-device nq-tablet"><div className="nq-device-brand"><strong>Přehled směny</strong><small>Testovací data</small></div>
 <div className="nq-device-stats"><div><small>Tržby</small><strong>24 890 Kč</strong></div><div><small>Objednávky</small><strong>128</strong></div></div>
 <div className="nq-device-chart" aria-hidden="true">{[23,47,38,53,71,48,93,76,88,68,99,81].map((n,i)=><i key={i} style={{height:n+'%'}}/>)}</div></div>
}

function Workflow({demo}:{demo:boolean}){
 const [active,setActive]=useState(0)
 const reduced=useReducedMotion()
 const mode=modes[active]
 return <section id="jak-to-funguje" className="nq-section nq-workflow"><div className="nq-wrap">
  <Reveal className="nq-section-head"><p className="nq-eyebrow"><span/> Jak to funguje</p><h2>Od QR kódu<br/>až k výdeji.</h2><p>Host zůstává u přátel. Obsluha má všechny objednávky pod kontrolou.</p></Reveal>
  <div className="nq-workflow-grid">
   <div className="nq-workflow-copy"><div className="nq-mode-list" aria-label="Pohled do dema">{modes.map(({label,icon:Icon},i)=><button key={label} type="button" className={i===active?'active':''} aria-pressed={i===active} onClick={()=>setActive(i)}><Icon size={20}/><span>{label}</span>{i===active?<span className="nq-active-mark" aria-hidden="true"/>:<Plus size={16}/>}</button>)}</div>
    <AnimatePresence mode="wait" initial={false}><motion.div key={mode.id} className="nq-mode-description" initial={reduced?false:{opacity:0,y:9}} animate={{opacity:1,y:0}} exit={reduced?undefined:{opacity:0,y:-7}} transition={{duration:.23}}>
     <h3>{mode.heading}</h3><p>{mode.description}</p>{demo&&<Link className="nq-button nq-outline" href={mode.path}>Otevřít pohled v betě</Link>}
    </motion.div></AnimatePresence>
   </div>
   <div className="nq-workflow-stage"><span className="nq-stage-tag"><i/> Ukázka rozhraní</span><AnimatePresence mode="wait" initial={false}>
    <motion.div className="nq-workflow-screen" key={mode.id} initial={reduced?false:{opacity:0,y:22,scale:.96,rotateX:-8}} animate={{opacity:1,y:0,scale:1,rotateX:0}} exit={reduced?undefined:{opacity:0,y:-12,scale:.98}} transition={{duration:.42,ease:easing}}><StageScreen mode={mode.id}/></motion.div>
   </AnimatePresence></div>
  </div>
 </div></section>
}

function Steps(){
 return <section className="nq-section nq-process"><div className="nq-wrap nq-process-grid">
  <Reveal><div className="nq-section-head"><p className="nq-eyebrow"><span/> Pro hosty i obsluhu</p><h2>Méně čekání.<br/>Víc času na noc.</h2></div>
   <ol className="nq-steps">{[
    [ScanLine,'Naskenuj QR','Nápojový lístek se otevře v prohlížeči.'],
    [Smartphone,'Vyber a zaplať','Host vybere nápoje a odešle objednávku z telefonu.'],
    [GlassWater,'Vyzvedni drink','Jakmile je hotovo, host ukáže výdejní kód u baru.'],
   ].map(([Icon,label,description],i)=>{const StepIcon=Icon as typeof ScanLine;return <li key={String(label)}><span>{String(i+1).padStart(2,'0')}</span><StepIcon size={22}/><div><h3>{String(label)}</h3><p>{String(description)}</p></div></li>})}</ol>
  </Reveal>
  <Reveal className="nq-process-photo"><img src="/noqueue-bar.webp" alt="Barman podává hotový drink v nočním klubu" width="1024" height="720" loading="lazy"/><div><p><strong>Klasicky</strong> Host čeká na objednání i placení.</p><p><strong>S nonqueue.com</strong> K baru přijde pro hotovou objednávku.</p></div></Reveal>
 </div></section>
}

function Calculator({plans}:{plans:WebsitePlan[]}){
 const [values,setValues]=useState([30,8,350,110,100]),[tier,setTier]=useState(1)
 const [extra,nights,spend,cost,regular]=values
 const additionalOrders=extra*nights,qrOrders=(regular+extra)*nights
 const spendInHalere=Math.round(spend*100),costInHalere=Math.round(cost*100)
 const revenue=additionalOrders*spendInHalere,ingredients=additionalOrders*costInHalere
 const volume=qrOrders*spendInHalere,plan=plans[tier]
 const processing=Math.round(volume*.015)+qrOrders*650
 const platform=Math.round(plan.price*100)+Math.round(volume*plan.commission/10000)
 const overhead=processing+platform
 const profit=revenue-ingredients-overhead
 return <section className="nq-section nq-calculator" id="kalkulacka"><div className="nq-wrap">
  <Reveal className="nq-section-head"><p className="nq-eyebrow"><span/> Modelový výpočet</p><h2>Kolik můžete vydělat navíc?</h2><p>Zadejte, kolik objednávek navíc zvládnete za večer. Uvidíte měsíční odhad po odečtení nákladů na nápoje, paušálu a poplatků.</p></Reveal>
  <div className="nq-roi"><div className="nq-roi-inputs">{inputs.map(({label,max,step},i)=><label key={label}>{label}<input type="number" min={0} max={max} step={step} value={values[i]} onChange={event=>{
   const bounded=Math.max(0,Math.min(max,Number(event.target.value)||0))
   setValues(prev=>prev.map((value,j)=>j===i?(step===1?Math.floor(bounded):bounded):value))
  }}/></label>)}
   <label>Tarif<select value={tier} onChange={event=>setTier(Number(event.target.value))}>{plans.map((item,i)=><option key={item.name} value={i}>{item.name}</option>)}</select></label>
  </div><div className="nq-roi-result">
   <span>{profit<0?'Odhad měsíční ztráty':'Odhad výdělku navíc za měsíc'}</span><output aria-live="polite"><span className="motion-value" key={profit}>{czk(profit)}</span></output>
   <dl>{([['Tržby z objednávek navíc',revenue],['Náklady na nápoje',ingredients],['Paušál a poplatky za objednávky přes QR',overhead]] as const).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{czk(value)}</dd></div>)}</dl>
   <small>Modelový odhad před zdaněním. Poplatky se počítají z běžných i dodatečných objednávek přes QR.</small>
  </div></div>
 </div></section>
}

function Pricing({plans}:{plans:WebsitePlan[]}){
 const reduced=useReducedMotion()
 return <section className="nq-section nq-pricing" id="cenik"><div className="nq-wrap">
  <Reveal className="nq-section-head"><h2>Ukázkové tarify</h2><p>Ceny slouží k porovnání funkcí v betě.</p></Reveal>
  <div className="nq-plan-grid">{plans.map((plan,i)=><motion.article key={plan.name} className={i===1?'nq-recommended':''} initial={reduced?false:{opacity:.4,y:26}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.15}} transition={{duration:.62,delay:i*.08,ease:easing}}><h3>{plan.name}</h3><p>{plan.desc}</p><div className="nq-price"><strong>{czk(plan.price*100)}</strong><small> / měsíc</small></div><p>+ {new Intl.NumberFormat('cs-CZ',{maximumFractionDigits:2}).format(plan.commission/100)} % z objednávky</p><ul>{plan.features.map(feature=><li key={feature}><Check size={16}/>{feature}</li>)}</ul><Link className={'nq-button '+(i===1?'nq-filled':'nq-outline')} href={'/registrace?tarif='+plan.name}>Vyzkoušet tarif</Link></motion.article>)}</div>
 </div></section>
}

function Inquiry({type,close,demo}:{type:Drawer;close:()=>void;demo:boolean}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[sent,setSent]=useState(false)
 const reduced=useReducedMotion()
 useEffect(()=>{
  const element=dialog.current
  element?.showModal()
  return ()=>{if(element?.open)element.close()}
 },[])
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  setBusy(true)
  try{
   const data=Object.fromEntries(new FormData(event.currentTarget))
   const response=await fetch('/api/leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,kind:type})})
   const result=await response.json()
   setSent(response.ok)
   setMessage(response.ok?(demo?'Testovací poptávka byla uložena do dashboardu.':'Děkujeme. Vaši zprávu jsme přijali.'):result.error)
  }catch{setMessage('Zprávu se nepodařilo odeslat. Zkuste to znovu.')}
  finally{setBusy(false)}
 }
 return <dialog className="nq-drawer" ref={dialog} onCancel={()=>close()} onClick={event=>{if(event.target===event.currentTarget)close()}} aria-labelledby="nq-inquiry-title">
  <motion.section initial={reduced?false:{x:70,opacity:.2}} animate={{x:0,opacity:1}} transition={{duration:.36,ease:easing}} className="nq-drawer-content">
   <button className="nq-icon-button nq-close" aria-label="Zavřít" onClick={close}><X size={21}/></button>
   <p className="nq-eyebrow"><span/> {demo?'Testovací formulář':'nonqueue.com'}</p>
   <h2 id="nq-inquiry-title">{type==='demo'?'Rezervovat demo':'Napište nám'}</h2>
   {demo&&<p>Použijte fiktivní jméno a e-mail s koncovkou .test, například host@example.test.</p>}
   <form onSubmit={submit}><label>Jméno<input name="name" required maxLength={100}/></label><label>Pracovní e-mail<input name="email" type="email" required maxLength={150}/></label><label>Podnik<input name="venue" required maxLength={100}/></label><label>Zpráva<textarea name="message" rows={4} maxLength={1000}/></label><button className="nq-button nq-filled" disabled={busy||sent}>{busy?'Ukládám…':'Odeslat'}</button><p role="status">{message}</p></form>
  </motion.section>
 </dialog>
}

export function Marketing({demo,plans}:{demo:boolean;plans:WebsitePlan[]}){
 const [light,setLight]=useState(false),[nav,setNav]=useState(false),[drawer,setDrawer]=useState<Drawer>()
 useEffect(()=>{const enabled=localStorage.getItem('nq-theme')==='light';setLight(enabled);document.documentElement.dataset.theme=enabled?'light':'dark'},[])
 useEffect(()=>{
  if(!nav)return
  const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setNav(false)}
  window.addEventListener('keydown',close)
  return ()=>window.removeEventListener('keydown',close)
 },[nav])
 function theme(){
  const enabled=!light
  localStorage.setItem('nq-theme',enabled?'light':'dark')
  document.documentElement.dataset.theme=enabled?'light':'dark'
  setLight(enabled)
 }
 return <div className="nq-marketing">
  <header className="nq-nav"><div className="nq-wrap nq-nav-inner"><Brand/>
   <nav id="nq-navigation" className={nav?'expanded':''} aria-label="Hlavní navigace">
    <a href="#jak-to-funguje" onClick={()=>setNav(false)}>Jak to funguje</a><a href="#kalkulacka" onClick={()=>setNav(false)}>Výpočet</a><a href="#cenik" onClick={()=>setNav(false)}>Ceník</a>
    <Link className="nq-mobile-login" href="/prihlaseni">Přihlášení</Link><Link className="nq-mobile-login" href="/registrace">Registrace podniku</Link>
   </nav>
   <div className="nq-nav-actions">
    <button className="nq-icon-button" aria-label={light?'Zapnout tmavé téma':'Zapnout světlé téma'} title={light?'Tmavé téma':'Světlé téma'} onClick={theme}>{light?<Moon size={18}/>:<Sun size={18}/>}</button>
    <Link className="nq-login" href="/prihlaseni">Přihlášení</Link>
    {demo?<Link className="nq-button nq-nav-cta" href={roles[1][1]}>Vyzkoušet demo</Link>:<button className="nq-button nq-nav-cta" onClick={()=>setDrawer('demo')}>Rezervovat demo</button>}
    <button className="nq-icon-button nq-nav-toggle" aria-label={nav?'Zavřít navigaci':'Otevřít navigaci'} aria-expanded={nav} aria-controls="nq-navigation" onClick={()=>setNav(!nav)}>{nav?<X size={22}/>:<Menu size={22}/>}</button>
   </div>
  </div><ScrollIndicator/></header>
  <main>
   <Hero demo={demo} book={()=>setDrawer('demo')}/><Workflow demo={demo}/><Steps/><Calculator plans={plans}/><Pricing plans={plans}/>
   <section className="nq-section nq-faq"><div className="nq-wrap nq-faq-grid"><Reveal className="nq-section-head"><p className="nq-eyebrow"><span/> FAQ</p><h2>Časté dotazy.</h2></Reveal><div>{faqs.map(([question,answer])=><details key={question}><summary>{question}<Plus size={20}/></summary><p>{answer}</p></details>)}</div></div></section>
   <section className="nq-final"><div className="nq-wrap"><div><p className="nq-eyebrow"><span/> Demo nonqueue.com</p><h2>Vyzkoušejte<br/>celou směnu.</h2></div><div className="nq-actions">
    {demo&&<Link className="nq-button nq-filled" href={roles[1][1]}>Otevřít demo</Link>}<button className="nq-button nq-outline" onClick={()=>setDrawer('demo')}>Domluvit ukázku</button>
   </div></div></section>
  </main>
  <footer className="nq-footer"><div className="nq-wrap"><Brand/><nav aria-label="Patička">{demo&&<><Link href="/zakaznici">Zákazníci</Link><Link href="/firmy">Pro firmy</Link><Link href="/bar">Pro bar</Link></>}<Link href="/podminky">Podmínky bety</Link><Link href="/soukromi">Soukromí</Link><Link href="/cookies">Cookies</Link><Link href="/vraceni-plateb">Vrácení plateb</Link><Link href="/registrace">Registrace podniku</Link><button onClick={()=>setDrawer('kontakt')}>Kontakt</button></nav></div></footer>
  {drawer&&<Inquiry type={drawer} demo={demo} close={()=>setDrawer(undefined)}/>}
 </div>
}
