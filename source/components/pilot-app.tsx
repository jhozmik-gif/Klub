import {useEffect,useState,type FormEvent} from 'react'
import {ChevronDown,ClipboardList,LayoutDashboard,LogOut,Mail,Monitor,ReceiptText,Utensils} from 'lucide-react'
import {Brand} from './brand'
import {VenueMark} from './venue-identity'
import {Operations} from './operations'
import {CustomerOrders} from './mobile-orders'
import {usePilotShiftDriver} from './pilot-shift'
import {appPath,betaApi,betaRoute,betaVenuePaths,epicPilotVenue,findBetaVenue,inMenuPreview,type BetaVenue} from '../lib/venues'
import type {BetaRole} from '../lib/beta-types'

type PilotUser={role:BetaRole;name:string}
type PilotStatus={configured:boolean;google?:boolean;user?:PilotUser|null}

const epic=findBetaVenue(epicPilotVenue)!
const roleNames={owner:'Majitel provozovny',staff:'Obsluha baru',guest:'Zákazník'}

function PilotHeader({user,busy,signout,demoVenue}:{user?:PilotUser|null;busy?:boolean;signout?:()=>void;demoVenue?:BetaVenue}){
 return <header className="pilot-header">
  <div className="pilot-header-inner">
   <Brand href={demoVenue?'/':'/pilot'}/>
   {demoVenue?<a className="pilot-header-venue" href="/zakaznici"><VenueMark venue={demoVenue}/><span>{demoVenue.slug===epicPilotVenue?'EPIC Prague':demoVenue.name}</span></a>:<div className="pilot-header-venue"><VenueMark venue={epic}/><span>EPIC Prague</span></div>}
   {demoVenue&&<span className="demoTag" style={{marginLeft:'auto'}}>Beta</span>}
   {user&&<details className="pilot-account">
    <summary aria-label="Účet"><span className="pilot-avatar" aria-hidden="true">{user.name.trim().slice(0,1).toUpperCase()}</span><ChevronDown size={14} aria-hidden="true"/></summary>
    <div className="pilot-account-menu"><strong>{user.name}</strong><small>{roleNames[user.role]}</small><button type="button" disabled={busy} onClick={signout}><LogOut size={16}/> Odhlásit se</button></div>
   </details>}
  </div>
 </header>
}

function PilotNavigation({role,view,venue=epicPilotVenue,label='Pilotní aplikace'}:{role:BetaRole;view:string;venue?:string;label?:string}){
 const paths=betaVenuePaths(venue)
 const entries=[
  {id:'dashboard',path:paths.company,label:'Přehled',aria:'Přehled podniku',icon:LayoutDashboard,show:role==='owner'},
  {id:'bartender',path:paths.bar,label:'Bar',aria:'Bar – fronta objednávek',icon:ClipboardList,show:role!=='guest'},
  {id:'pickup',path:paths.pickup,label:'Výdej',aria:'Výdej – obrazovka objednávek',icon:Monitor,show:role!=='guest'},
  {id:'menu',path:paths.customer,label:'Menu',aria:'Zákaznické menu',icon:Utensils,show:true},
  {id:'orders',path:appPath('/zakaznici/objednavky'),label:'Moje',aria:'Moje objednávky',icon:ReceiptText,show:true},
 ]
 return <nav className="pilot-navigation" aria-label={label}>{entries.filter(item=>item.show).map(({id,path,label,aria,icon:Icon})=><a key={id} href={path} aria-label={aria} aria-current={id===view?'page':undefined}><Icon size={20} aria-hidden="true"/><span>{label}</span></a>)}</nav>
}

async function pilotApi<T>(action:string,body?:object):Promise<T>{
 const response=await fetch('/api/pilot/auth/'+action,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})
 const value=await response.json()
 if(!response.ok)throw new Error(value.error??'Požadavek se nepodařil.')
 return value
}

export function PilotReturn({code,flow}:{code:string|null;flow:string|null}){
 const [email,setEmail]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{
  if(!code)return
  let live=true
  const report=(reason:Error)=>{if(live)setError(reason.message)}
  if(flow)pilotApi<{email:string}>('link-info',{flow}).then(result=>{if(live)setEmail(result.email)}).catch(report)
  else pilotApi('link',{code}).then(()=>{if(live)location.replace('/pilot')}).catch(report)
  return ()=>{live=false}
 },[code,flow])
 async function confirm(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('')
  try{
   await pilotApi('link',{code,flow})
   location.replace('/pilot')
  }catch(reason){setError(reason instanceof Error?reason.message:'Přihlášení se nepodařilo.');setBusy(false)}
 }
 return <div className="mobile-app pilot-app">
  <PilotHeader/>
  <main className="mobile-content pilot-welcome"><div className="pilot-auth-intro"><span className="pilot-feature-icon"><Mail size={24}/></span><h1>Dokončit přihlášení</h1></div>
   <section className="panel formGrid">
    {!code?<p className="notice" role="alert">Odkaz už není platný. Požádejte o nový e-mail.</p>:error&&<p className="notice" role="alert">{error}</p>}
    {email&&!error?<form className="formGrid" onSubmit={confirm}>
     <p>Přihlásit se jako <strong>{email}</strong>?</p>
     <button className="button primary" disabled={busy}>{busy?'Přihlašuji…':'Přihlásit se'}</button>
    </form>:code&&!error&&<p role="status">Ověřuji odkaz…</p>}
    <a className="button secondary" href="/pilot">{error||!code?'Vyžádat nový odkaz':'Zpět do pilotu'}</a>
   </section>
  </main>
 </div>
}

export function PilotApp({path}:{path:string}){
 const [status,setStatus]=useState<PilotStatus>(),[email,setEmail]=useState(''),[code,setCode]=useState('')
 const [sent,setSent]=useState(false),[enterCode,setEnterCode]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 useEffect(()=>{
  let live=true
  let loaded=false
  const refresh=()=>pilotApi<PilotStatus>('session').then(value=>{if(live){loaded=true;setStatus(value)}}).catch((error:Error)=>{if(live&&!loaded)setMessage(error.message)})
  void refresh()
  const interval=setInterval(refresh,15000)
  window.addEventListener('focus',refresh)
  return ()=>{live=false;clearInterval(interval);window.removeEventListener('focus',refresh)}
 },[])
 async function login(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setMessage('')
  try{
   if(sent&&enterCode){await pilotApi('verify',{email,code});location.replace('/pilot')}
   else{await pilotApi('otp',{email});setSent(true)}
  }catch(error){setMessage(error instanceof Error?error.message:'Přihlášení se nepodařilo.')}
  finally{setBusy(false)}
 }
 async function signout(){
  setBusy(true)
  try{await pilotApi('signout',{});location.assign('/pilot')}
  catch(error){setMessage(error instanceof Error?error.message:'Odhlášení se nepodařilo.')}
  finally{setBusy(false)}
 }
 const preview=inMenuPreview()
 const testOffline=usePilotShiftDriver(!preview&&status?.user?.role==='owner',epicPilotVenue)
 const user=status?.user,route=betaRoute(path.slice('/pilot'.length))
 const home=user?.role==='owner'?'dashboard':user?.role==='staff'?'bartender':'menu'
 const selected=route&&'venue' in route?route.view:undefined
 const permitted=selected==='menu'||selected==='pickup'||selected==='bartender'&&user?.role!=='guest'||selected==='dashboard'&&user?.role==='owner'
 const view=path.endsWith('/zakaznici/objednavky')?'orders':selected&&permitted?selected:home
 return <div className={"mobile-app pilot-app"+(user?" pilot-signed-in":"")}>
  <PilotHeader user={preview?null:user} busy={busy} signout={()=>void signout()}/>
  {!user?<main className="mobile-content pilot-welcome"><div className="pilot-auth-intro"><span className="pilot-feature-icon"><Mail size={24}/></span><h1>Pilot EPIC Prague</h1><p>Přihlaste se e-mailem.</p></div>
   {status?.configured===false?<p className="notice" role="status">Pilot čeká na připojení ověřování.</p>:status?.configured?<section className="panel formGrid">
    <form className="formGrid" onSubmit={login}>
     <label>E-mail<input type="email" required autoComplete="email" readOnly={sent} value={email} onChange={event=>setEmail(event.target.value)}/></label>
     {sent&&<p role="status">Otevřete přihlašovací odkaz z e-mailu a potvrďte přihlášení.</p>}
     {sent&&enterCode&&<label>Šestimístný kód<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={event=>setCode(event.target.value)}/></label>}
     {(!sent||enterCode)&&<button className="button primary" disabled={busy}>{sent?'Ověřit kód':'Poslat přihlašovací e-mail'}</button>}
    </form>
    {sent&&!enterCode&&<button type="button" className="button secondary" onClick={()=>setEnterCode(true)}>Mám kód z e-mailu</button>}
    {sent&&<button type="button" className="button secondary" onClick={()=>{setSent(false);setEnterCode(false);setCode('');setMessage('')}}>Změnit e-mail nebo poslat nový odkaz</button>}
    {!sent&&status.google&&<a className="button secondary" href="/api/pilot/auth/google">Přihlásit se přes Google</a>}
   </section>:!message&&<p role="status">Načítám přihlášení…</p>}
   {message&&<p className="notice" role="alert">{message}</p>}
  </main>:<>
   <div className={preview?"pilot-frame pilot-preview-frame":"pilot-frame"}>
    {!preview&&<PilotNavigation role={user.role} view={view}/>}
    <div className="pilot-body">
     {message&&<p className="shell notice" role="alert">{message}</p>}
     {testOffline&&<p className="shell notice" role="status">Spojení se obnovuje. Test naváže podle naplánovaných časů.</p>}
     {view==='orders'?<CustomerOrders/>:<Operations embedded view={view} betaVenue={epicPilotVenue} initialOrders={new URLSearchParams(location.search).get('tab')==='orders'}/>}
    </div>
   </div>
  </>}
 </div>
}

export function OpenBetaApp({venue,view,ordersTab=false}:{venue:BetaVenue;view:'dashboard'|'bartender'|'pickup'|'menu'|'orders';ordersTab?:boolean}){
 const [role,setRole]=useState<BetaRole>()
 const preview=view==='menu'&&inMenuPreview()
 const offline=usePilotShiftDriver(!preview&&role==='owner',venue.slug)
 useEffect(()=>{
  if(!preview)try{localStorage.setItem('nq-mobile-venue',venue.slug)}catch{}
  if(view!=='orders')return
  let live=true
  fetch(betaApi('state',venue.slug,{view:'menu'}),{cache:'no-store'}).then(response=>response.ok?response.json():null).then(data=>{if(live&&data)setRole(data.betaRole)}).catch(()=>{})
  return ()=>{live=false}
 },[preview,venue.slug,view])
 return <div className="mobile-app pilot-app pilot-signed-in">
  <PilotHeader demoVenue={venue}/>
  <div className={preview?"pilot-frame pilot-preview-frame":"pilot-frame"}>
   {!preview&&<PilotNavigation role={role??'guest'} view={view} venue={venue.slug} label="Aplikace bety"/>}
   <div className="pilot-body">
    {offline&&<p className="shell notice" role="status">Spojení se obnovuje.</p>}
    {view==='orders'?<CustomerOrders/>:<Operations embedded view={view} betaVenue={venue.slug} initialOrders={ordersTab} onRole={setRole}/>}
   </div>
  </div>
 </div>
}
