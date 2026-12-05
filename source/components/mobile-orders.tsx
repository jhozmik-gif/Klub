import {useEffect,useRef,useState,type FormEvent} from 'react'
import {Clock3,ReceiptText,Sparkles,Star,X} from 'lucide-react'
import {motion,useReducedMotion} from 'framer-motion'
import {czk} from '../lib/domain'
import {loyaltyLevel,type CustomerActivity,type MobileOrder} from '../lib/mobile-profile'
import {betaApi,betaVenuePaths,defaultBetaVenue,epicPilotVenue,findBetaVenue,inPilot} from '../lib/venues'
import {VenueMark} from './venue-identity'
import {MaskedTitle,revealEase} from './visual-motion'
import {OrderProgress} from './order-progress'

const activeStatuses=new Set(['pending_payment','paid','accepted','preparing','ready'])
const orderDate=new Intl.DateTimeFormat('cs-CZ',{timeZone:'Europe/Prague',dateStyle:'medium',timeStyle:'short'})

function useActivity(poll=false){
 const [activity,setActivity]=useState<CustomerActivity>(),[error,setError]=useState(''),[revision,setRevision]=useState(0)
 useEffect(()=>{
  const controller=new AbortController()
  let running=false
  async function load(){
   if(running||document.hidden)return
   running=true
   try{
    const response=await fetch(betaApi('customer-activity',defaultBetaVenue),{cache:'no-store',signal:controller.signal})
    if(!response.ok)throw new Error()
    const value=await response.json()
    if(!controller.signal.aborted){setActivity(value);setError('')}
   }catch{if(!controller.signal.aborted)setError('Objednávky se nepodařilo načíst.')}
   finally{running=false}
  }
  void load()
  const timer=poll?setInterval(load,5000):undefined
  const offline=()=>setError('Připojení vypadlo. Zobrazen je poslední známý stav.')
  if(poll){
   window.addEventListener('online',load)
   window.addEventListener('offline',offline)
   document.addEventListener('visibilitychange',load)
  }
  return ()=>{
   controller.abort()
   clearInterval(timer)
   window.removeEventListener('online',load)
   window.removeEventListener('offline',offline)
   document.removeEventListener('visibilitychange',load)
  }
 },[poll,revision])
 return {activity,error,refresh:()=>setRevision(value=>value+1)}
}

export function LoyaltyCard(){
 const {activity,error,refresh}=useActivity()
 const reduced=useReducedMotion()
 if(!activity)return error?<div className="panel formGrid"><p role="alert">{error}</p><button className="button secondary" onClick={refresh}>Načíst znovu</button></div>:<p aria-live="polite">Načítám úroveň…</p>
 const level=loyaltyLevel(activity.points)
 return <section className="mobile-loyalty">
  <div className="mobile-level-title"><div className="mobile-app-symbol"><Sparkles size={21}/></div><div><p>Úroveň {level.rank}</p><h2>{level.current.name}</h2></div><strong>{activity.points} bodů</strong></div>
  <div className="motion-loyalty-progress" role="progressbar" aria-label="Postup k další úrovni" aria-valuenow={level.progress}>
   <motion.span aria-hidden="true" initial={reduced?false:{scaleX:0}} animate={{scaleX:level.progress/100}} transition={{duration:reduced?0:.65,ease:revealEase}}/>
  </div>
  <p className="loyalty-next">{level.next?<><span>Další úroveň · <strong>{level.next.name}</strong></span><span>{activity.points} / {level.next.min}</span></>:'Dosáhli jste nejvyšší úrovně.'}</p>
  <div className="mobile-loyalty-stats"><span><ReceiptText size={17} aria-hidden="true"/> <strong>{activity.completed}</strong> Vyzvednuto</span><span><Star size={17} aria-hidden="true"/> <strong>{activity.reviews}</strong> Recenze</span></div>
  <small>100 bodů za výdej · 25 bodů za recenzi</small>
 </section>
}

export function ReviewStars({rating}:{rating:number}){
 return <span className="mobile-review-stars" role="img" aria-label={rating+' z 5 hvězdiček'}>{Array.from({length:5},(_,index)=><Star key={index} size={16} fill={index<rating?'currentColor':'none'}/>)}</span>
}

function ReviewSheet({order,onClose,onSaved}:{order:MobileOrder;onClose:()=>void;onSaved:()=>void}){
 const [rating,setRating]=useState(0),[note,setNote]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  const element=dialog.current
  element?.showModal()
  return ()=>element?.close()
 },[])
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(!rating||busy)return
  setBusy(true);setError('')
  try{
   const response=await fetch(betaApi('review',order.venue),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:order.id,rating,note})})
   const result=await response.json()
   if(!response.ok)throw new Error(result.error??'Recenzi se nepodařilo uložit.')
   onSaved()
  }catch(error){setError(error instanceof Error?error.message:'Recenzi se nepodařilo uložit.')}
  finally{setBusy(false)}
 }
 return <dialog className="drawer mobile-review-dialog" ref={dialog} aria-labelledby="review-title" onCancel={event=>{event.preventDefault();if(!busy)onClose()}}>
  <button className="iconButton closeDrawer" type="button" aria-label="Zavřít recenzi" onClick={onClose} disabled={busy}><X size={20}/></button>
  <h2 id="review-title">Jaká byla objednávka?</h2><p>{order.venueName} · #{order.code}</p>
  <form className="formGrid" onSubmit={save}>
   <fieldset className="mobile-rate"><legend>Hodnocení</legend><div>{[1,2,3,4,5].map(value=><label key={value}>
    <input className="sr-only" name="rating" type="radio" value={value} checked={value===rating} onChange={()=>setRating(value)}/><span className="sr-only">{value} z 5 hvězdiček</span><Star aria-hidden="true" size={27} fill={value<=rating?'currentColor':'none'}/>
   </label>)}</div></fieldset>
   <label>Komentář (volitelný)<textarea maxLength={240} rows={3} value={note} onChange={event=>setNote(event.target.value)} placeholder="Jak proběhla příprava a výdej?"/></label>
   {error&&<p className="notice" role="alert">{error}</p>}
   <button className="button primary" disabled={!rating||busy}>Uložit recenzi</button>
  </form>
 </dialog>
}

export function CustomerOrders(){
 const {activity,error,refresh}=useActivity(true)
 const [filter,setFilter]=useState<'all'|'active'|'completed'>('all'),[review,setReview]=useState<MobileOrder>(),[notice,setNotice]=useState('')
 useEffect(()=>{
  if(!activity)return
  const url=new URL(location.href),id=url.searchParams.get('hodnotit')
  if(!id)return
  const order=activity.orders.find(order=>order.id===id&&order.status==='completed'&&!order.review)
  url.searchParams.delete('hodnotit');window.history.replaceState(null,'',url)
  if(order)setReview(order)
 },[activity])
 const orders=activity?.orders.filter(order=>filter==='all'||(filter==='completed'?order.status==='completed':activeStatuses.has(order.status)))??[]
 if(inPilot()&&filter==='all')orders.sort((a,b)=>Number(activeStatuses.has(b.status))-Number(activeStatuses.has(a.status)))
 return <main className="mobile-content mobile-order-list">
  <div className="mobile-section-head"><h1><MaskedTitle>Objednávky</MaskedTitle></h1></div>
  <div className="venue-filters" aria-label="Zobrazit objednávky"><button className="button secondary compact" aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>Všechny</button><button className="button secondary compact" aria-pressed={filter==='active'} onClick={()=>setFilter('active')}>Aktivní</button>{inPilot()&&<button className="button secondary compact" aria-pressed={filter==='completed'} onClick={()=>setFilter('completed')}>Vydané</button>}</div>
  {notice&&<p className="notice" role="status">{notice}</p>}
  {error&&<p className="notice" role="alert">{error}</p>}
  {!activity&&!error&&<p aria-live="polite">Načítám objednávky…</p>}
  {activity&&!orders.length&&<div className="mobile-empty"><ReceiptText size={28}/><h2>{filter==='active'?'Žádná aktivní objednávka':filter==='completed'?'Zatím žádná vydaná objednávka':'Zatím žádná objednávka'}</h2><a className="button secondary" href={inPilot()?betaVenuePaths(epicPilotVenue).customer:'/zakaznici'}>{inPilot()?'Otevřít menu':'Vybrat podnik'}</a></div>}
  {orders.map(order=>{
   const venue=findBetaVenue(order.venue),active=activeStatuses.has(order.status)
   return <article className="mobile-order-card" key={order.id}><div className="mobile-order-heading">{venue&&<VenueMark venue={venue}/>}<div><h2>{order.venueName}</h2></div><strong>{order.noPayment?'Bez platby':czk(order.total)}</strong></div>
    <OrderProgress order={order} bar={order.barName} connected={!error}/>
    <div className="mobile-order-meta"><span><Clock3 size={14} aria-hidden="true"/> {orderDate.format(order.created)}</span></div>
    <ul>{order.items.map((item,index)=><li key={index}>{item}</li>)}</ul>
    {active&&order.current&&<a className="button primary compact" href={betaVenuePaths(order.venue).customer+'?order='+encodeURIComponent(order.id)}>Sledovat objednávku</a>}
    {order.status==='completed'&&!order.review&&<button className="button secondary compact" onClick={()=>{setNotice('');setReview(order)}}><Star size={16}/> Ohodnotit</button>}
    {order.review&&<div className="mobile-saved-review"><ReviewStars rating={order.review.rating}/>{order.review.note&&<p>{order.review.note}</p>}</div>}
   </article>
  })}
  {review&&<ReviewSheet order={review} onClose={()=>setReview(undefined)} onSaved={()=>{setReview(undefined);setNotice('Recenze uložena · +25 bodů');refresh()}}/>}
 </main>
}
