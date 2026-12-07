import {useEffect,useState,type FormEvent,type ReactNode} from 'react'
import {Apple,Building2,ChevronDown,ChevronLeft,ClipboardList,CupSoda,LayoutDashboard,Mail,Monitor,Phone,ReceiptText,Search,ShieldCheck,UserRound} from 'lucide-react'
import {Brand} from './brand'
import {betaLoginLabels,betaLoginMethods,betaVerificationCode,getPersona,mobilePersonas,type BetaLoginMethod,type MobileProfile} from '../lib/mobile-profile'
import {betaApi,betaPortals,betaVenuePaths,defaultBetaVenue,findBetaVenue,inOpenBeta,type BetaPortal,type BetaVenue} from '../lib/venues'
import {CustomerOrders,LoyaltyCard} from './mobile-orders'
import {MaskedTitle,ScrollIndicator,WaveBackdrop} from './visual-motion'

const appNames={customer:'Zákazníci',company:'Firmy',bar:'Bar'}
const appIntro={customer:{title:'Večer bez front.',copy:'Vyberte klub nebo festival a objednejte si drink z telefonu.',icon:CupSoda},company:{title:'Váš podnik v kapse.',copy:'Sledujte tržby, objednávky a recenze v průběhu směny.',icon:Building2},bar:{title:'Směna pod kontrolou.',copy:'Přijímejte objednávky a posouvejte je až k výdeji.',icon:ClipboardList}}
const channelIcons={apple:Apple,google:null,email:Mail,phone:Phone}
type Screen='venues'|'profile'|'orders'|'menu'|'overview'|'queue'|'pickup'

async function profileRequest<T>(action:string,app:BetaPortal,body?:object):Promise<T>{
 const response=await fetch(betaApi(action,defaultBetaVenue,{app}),{
  cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({app,...body})}:{})
 })
 const result=await response.json()
 if(!response.ok)throw new Error(result.error??'Požadavek se nepodařil.')
 return result
}

function DemoLogin({portal,onReady,onSkip}:{portal:BetaPortal;onReady:(profile:MobileProfile)=>void;onSkip:()=>void}){
 const [method,setMethod]=useState<BetaLoginMethod>()
 const [step,setStep]=useState<'methods'|'contact'|'verify'|'persona'>('methods')
 const [code,setCode]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const intro=appIntro[portal]
 const AppIcon=intro.icon
 function pickMethod(value:BetaLoginMethod){
  setMethod(value);setCode('');setError('')
  setStep(value==='email'||value==='phone'?'contact':'verify')
 }
 function back(){
  setError('')
  setStep(step==='persona'?'verify':step==='verify'&&(method==='email'||method==='phone')?'contact':'methods')
 }
 function verify(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if((method==='email'||method==='phone')&&code!==betaVerificationCode){setError('Zadejte testovací kód '+betaVerificationCode+'.');return}
  setError('');setStep('persona')
 }
 async function choose(persona:string){
  if(!method||busy)return
  setError('');setBusy(true)
  try{
   const {profile}=await profileRequest<{profile:MobileProfile}>('profile',portal,{method,persona,code})
   onReady(profile)
  }catch(error){setError(error instanceof Error?error.message:'Profil se nepodařilo uložit.')}
  finally{setBusy(false)}
 }
 return <main className="mobile-login">
  <div className="mobile-login-hero"><WaveBackdrop/><div className="mobile-app-symbol"><AppIcon size={28}/></div><h1><MaskedTitle>{intro.title}</MaskedTitle></h1><p>{intro.copy}</p></div>
  <section className="mobile-login-sheet">
   <div className="mobile-login-step" key={step}>
   {step!=='methods'&&<button type="button" className="mobile-back" onClick={back} disabled={busy}><ChevronLeft size={17}/> Zpět</button>}
   {step==='methods'&&<><h2>Přihlášení do bety</h2><p>Vyberte způsob přihlášení.</p><div className="mobile-methods">{betaLoginMethods.map(value=>{
    const Icon=channelIcons[value]
    return <button type="button" key={value} onClick={()=>pickMethod(value)}>{Icon?<Icon size={19}/>:<span className="mobile-google" aria-hidden="true">G</span>}{betaLoginLabels[value]}</button>
   })}</div><button type="button" className="mobile-text-button" onClick={onSkip}>Pokračovat bez přihlášení</button></>}
   {step==='contact'&&<form className="formGrid" onSubmit={event=>{event.preventDefault();setStep('verify')}}>
    <h2>{method==='email'?'Přihlášení e-mailem':'Přihlášení telefonem'}</h2>
    <label>{method==='email'?'Testovací e-mail':'Testovací telefonní číslo'}{method==='email'?<input type="email" defaultValue="host@example.test" required/>:<input type="tel" defaultValue="+420 000 000 000" pattern="[+0-9 ]{9,20}" required/>}</label>
    <button className="button primary">Zobrazit testovací kód</button>
   </form>}
   {step==='verify'&&<form className="formGrid" onSubmit={verify}>
    <h2>{method==='email'||method==='phone'?'Ověřovací kód':'Potvrdit testovací účet'}</h2>
    {method==='email'||method==='phone'?<><p>Testovací kód je <strong>{betaVerificationCode}</strong>.</p><label>Šestimístný kód<input inputMode="numeric" pattern="[0-9]{6}" autoComplete="off" required maxLength={6} value={code} onChange={event=>setCode(event.target.value)}/></label></>:<p>{method==='apple'?'Apple / iCloud':'Google / Gmail'} · host@example.test</p>}
    <button className="button primary">{method==='email'||method==='phone'?'Ověřit kód':'Pokračovat s testovacím účtem'}</button>
   </form>}
   {step==='persona'&&<><h2>Vyberte profil</h2><p>Zvolte si, za koho chcete betu vyzkoušet.</p><div className="mobile-personas">{mobilePersonas[portal].map(persona=><button type="button" key={persona.id} disabled={busy} onClick={()=>void choose(persona.id)}><span className={'mobile-avatar '+persona.tone}>{persona.initials}</span><span><strong>{persona.name}</strong><small>{persona.role}</small></span></button>)}</div></>}
   </div>
   {error&&<p className="notice" role="alert">{error}</p>}
   <p className="mobile-login-note"><ShieldCheck size={15}/> Simulace přihlášení. Použijte ukázkové údaje.</p>
  </section>
 </main>
}

function remember(key:string,value?:string){
 try{if(value!==undefined)localStorage.setItem(key,value);return localStorage.getItem(key)??''}catch{return ''}
}

export function MobileApp({portal,screen,venue,children}:{portal:BetaPortal;screen:Screen;venue?:BetaVenue;children?:ReactNode}){
 const skipKey='nq-skip-login-'+portal
 const [profile,setProfile]=useState<MobileProfile|null|undefined>()
 const [skipped,setSkipped]=useState(()=>remember(skipKey)==='1'),[error,setError]=useState(''),[busy,setBusy]=useState(false),[reload,setReload]=useState(0)
 useEffect(()=>{
  let live=true
  profileRequest<{profile:MobileProfile|null}>('profile',portal).then(result=>{if(live)setProfile(result.profile)}).catch(()=>{if(live)setError('Testovací profil se nepodařilo načíst.')})
  return ()=>{live=false}
 },[portal,reload])
 useEffect(()=>{
  if(venue)remember('nq-mobile-venue',venue.slug)
  if('serviceWorker' in navigator)void navigator.serviceWorker.register('/sw.js').catch(()=>{})
 },[venue])
 const paths=betaVenuePaths(venue?.slug??findBetaVenue(remember('nq-mobile-venue'))?.slug??defaultBetaVenue)
 const persona=profile&&getPersona(portal,profile.persona)
 const base=betaPortals[portal].path
 const externalTabs={
  customer:[{label:'Podniky',page:'venues',href:base,icon:Search},{label:'Objednávky',page:'orders',href:base+'/objednavky',icon:ReceiptText}],
  company:[{label:'Provozovny',page:'venues',href:base,icon:Building2},{label:'Přehled',page:'overview',href:paths.company,icon:LayoutDashboard},{label:'Objednávky',page:'orders',href:paths.company+'?tab=orders',icon:ReceiptText}],
  bar:[{label:'Provozovny',page:'venues',href:base,icon:Building2},{label:'Fronta',page:'queue',href:paths.bar,icon:ClipboardList},{label:'Výdej',page:'pickup',href:paths.pickup,icon:Monitor}]
 }
 const tabs=[...externalTabs[portal],{label:'Profil',page:'profile',href:base+'/profil',icon:UserRound}]
 const showLogin=profile===null&&(screen==='profile'||screen==='venues'&&!skipped&&!inOpenBeta())
 const loadingLogin=profile===undefined&&!error&&screen==='venues'&&!skipped&&!inOpenBeta()
 function skip(){remember(skipKey,'1');setSkipped(true);if(screen==='profile')location.assign(base)}
 async function signout(){
  setError('');setBusy(true)
  try{await profileRequest('profile-signout',portal,{});remember(skipKey,'0');setSkipped(false);setProfile(null)}
  catch(error){setError(error instanceof Error?error.message:'Odhlášení se nepodařilo.')}
  finally{setBusy(false)}
 }
 return <div className={'mobile-app mobile-'+portal}>
  <header className="mobile-top"><div className="mobile-top-inner">
   {venue&&portal==='customer'&&<a href={base} className="mobile-icon" aria-label="Zpět na výběr podniku"><ChevronLeft size={22}/></a>}
   <Brand href={base}/><span className="mobile-app-name">{appNames[portal]}</span>
   <a className="mobile-icon mobile-account" href={base+'/profil'} aria-label="Profil">{persona?<span className={'mobile-avatar '+persona.tone}>{persona.initials}</span>:<UserRound size={20}/>}</a>
  </div><ScrollIndicator/></header>
  {error&&<div className="mobile-content"><p className="notice" role="alert">{error}</p>{profile===undefined&&<button className="button secondary" onClick={()=>{setError('');setReload(value=>value+1)}}>Zkusit znovu</button>}</div>}
  {loadingLogin?<main className="mobile-content"><p aria-live="polite">Načítám přihlášení…</p></main>:showLogin?<DemoLogin portal={portal} onReady={setProfile} onSkip={skip}/>:screen==='profile'?
   <main className="mobile-content mobile-profile">{persona&&profile?<>
    <div className="mobile-section-head"><h1><MaskedTitle>Profil</MaskedTitle></h1></div>
    <section className="mobile-persona-card"><span className={'mobile-avatar '+persona.tone}>{persona.initials}</span><div><h2>{persona.name}</h2><p>{persona.role} · {betaLoginLabels[profile.method]}</p></div></section>
    {portal==='customer'&&<><LoyaltyCard/><a className="button primary profile-orders" href={base+'/objednavky'}><ReceiptText size={17}/> Moje objednávky</a></>}
    <details className="profile-apps"><summary>Další aplikace <ChevronDown size={17} aria-hidden="true"/></summary>
     <nav className="mobile-profile-links" aria-label="Další aplikace nonqueue.com">{Object.entries(betaPortals).filter(([key])=>key!==portal).map(([key,app])=><a key={key} href={app.path}>{app.label}</a>)}<a href="/">Web nonqueue.com</a></nav>
    </details>
    <button className="button secondary profile-signout" onClick={()=>void signout()} disabled={busy}>Odhlásit testovací profil</button>
   </>:!error&&<p aria-live="polite">Načítám profil…</p>}</main>
   :screen==='orders'&&portal==='customer'?<CustomerOrders/>:children}
  {!showLogin&&!loadingLogin&&<nav className="mobile-tab-bar" aria-label={'Navigace aplikace '+appNames[portal]}><div>{tabs.map(({label,page,href,icon:Icon})=>{
   const active=page===screen||page==='venues'&&screen==='menu'
   return <a key={page} href={href} aria-current={active?'page':undefined}><Icon size={21} aria-hidden="true"/><span>{label}</span></a>
  })}</div></nav>}
 </div>
}
