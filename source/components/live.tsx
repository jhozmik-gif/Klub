'use client'
import {useEffect,useRef,useState,type CSSProperties,type FormEvent} from 'react'
import {Elements,PaymentElement,useElements,useStripe} from '@stripe/react-stripe-js'
import {loadStripe} from '@stripe/stripe-js'
import {createBrowserClient} from '@supabase/ssr'
import Link from 'next/link'
import {Brand} from './brand'
import {PushOptIn} from './push-opt-in'
import {CustomerHistory} from './customer-history'
import {watchGuestChanges} from '@/lib/browser-realtime'
import {czk,statusLabel,type Stage} from '@/lib/domain'
import QRCode from 'qrcode'
const publicKey=process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
const stripeClients=new Map<string,ReturnType<typeof loadStripe>>()
function stripeFor(account:string){
 if(!publicKey)return null
 const cached=stripeClients.get(account)
 if(cached)return cached
 const stripe=loadStripe(publicKey,account?{stripeAccount:account}:undefined)
 stripeClients.set(account,stripe)
 return stripe
}
type LiveVenue={venue:{id:string;name:string;currency:string;charges_enabled:boolean;accent:string|null;logo_url:string|null};drinks:{id:string;name:string;category:string;price:number;ml:number;prep_seconds:number;alcoholic:boolean;allergens:number[];photo_url:string|null;descriptions:Record<string,string>}[];bars:{id:string;name:string;wait:number|null}[]}
type LiveOrder={code:string;pickup:string|null;status:Stage;total:number;currency:string;bars:{name:string}}
function money(n:number,currency:string){return currency==='CZK'?czk(n):new Intl.NumberFormat('cs-CZ',{style:'currency',currency}).format(n/100)}
export function LiveMenu({slug}:{slug:string}){
 const [menu,setMenu]=useState<LiveVenue>(),[err,setErr]=useState(''),[items,setItems]=useState<Record<string,number>>({}),[q,setQ]=useState(''),[bar,setBar]=useState(''),[promo,setPromo]=useState(''),[note,setNote]=useState(''),[tip,setTip]=useState(0),[vip,setVip]=useState(''),[id,setId]=useState(''),[secret,setSecret]=useState(''),[order,setOrder]=useState<LiveOrder>(),[qr,setQr]=useState(''),[busy,setBusy]=useState(false)
 const [group,setGroup]=useState(''),[shared,setShared]=useState<Record<string,number>>({}),[mine,setMine]=useState<Record<string,number>>({}),[host,setHost]=useState(false),[groupBusy,setGroupBusy]=useState(false),[all,setAll]=useState(false),[share,setShare]=useState(false)
 const [stripeAccount,setStripeAccount]=useState('')
 const stripe=secret?stripeFor(stripeAccount):null
 const [english,setEnglish]=useState(false)
 const t=(cs:string,en:string)=>english?en:cs
 const key=useRef('')
 const audio=useRef<AudioContext|null>(null)
 const sounded=useRef('')
 const newPayment=useRef('')
 function chime(){
  if(!audio.current)return
  const tone=audio.current.createOscillator(),gain=audio.current.createGain(),now=audio.current.currentTime
  tone.connect(gain);gain.connect(audio.current.destination)
  tone.frequency.setValueAtTime(660,now);tone.frequency.setValueAtTime(880,now+.12)
  gain.gain.setValueAtTime(.12,now);gain.gain.exponentialRampToValueAtTime(.001,now+.35)
  tone.start(now);tone.stop(now+.36)
 }
 useEffect(()=>{setEnglish(localStorage.getItem('nq-language')==='en')},[])
 useEffect(()=>{
  if(order?.status!=='ready'||sounded.current===id||!audio.current)return
  sounded.current=id;chime()
 },[order?.status,id])
 useEffect(()=>{
  try{setItems(JSON.parse(localStorage.getItem('nq-live-cart-'+slug)??'{}'))}catch{}
  newPayment.current=localStorage.getItem('nq-live-payment-'+slug)??''
 },[slug])
 const rememberItems=(next:Record<string,number>)=>{setItems(next);localStorage.setItem('nq-live-cart-'+slug,JSON.stringify(next))}
 async function resumePayment(){
  try{
   const res=await fetch('/api/orders/'+id,{method:'PATCH'})
   const result=await res.json()
   if(!res.ok){setErr(result.error);return}
   setStripeAccount(result.stripeAccount??'')
   setSecret(result.secret??'')
  }catch{setErr(t('Nepodařilo se obnovit platbu.','Payment could not be resumed.'))}
 }
 useEffect(()=>{setGroup(new URL(location.href).searchParams.get('group')??'')},[])
 useEffect(()=>{
  if(!group)return
  const get=async()=>{try{const r=await fetch('/api/groups/'+group,{cache:'no-store'}),d=await r.json();if(!r.ok||d.slug!==slug){setErr(d.error??'Odkaz patří jiné provozovně.');setGroup('');return}setShared(d.shared);setMine(d.mine);setHost(d.host);setGroupBusy(d.busy)}catch{}}
  void get()
  const timer=setInterval(get,4500)
  const close=watchGuestChanges('nq-group:'+group,get)
  return()=>{clearInterval(timer);close()}
 },[group,slug])
 async function edit(id:string,n:number){
  key.current=''
  if(!group){rememberItems({...items,[id]:n});return}
  const r=await fetch('/api/groups/'+group,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({drinkId:id,quantity:n})})
  if(r.ok)setMine(previous=>({...previous,[id]:n}))
  else setErr((await r.json()).error)
 }
 async function createGroup(){
  try{const r=await fetch('/api/groups',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug})}),d=await r.json();if(!r.ok){setErr(d.error);return}setGroup(d.id);setShare(true);window.history.replaceState(null,'','?group='+d.id)}catch{setErr('Skupinu se nepodařilo založit.')}
 }
 const activeItems=group?(all?shared:mine):items
 const cartKey=JSON.stringify(Object.entries(items).filter(([,n])=>n>0).map(([id,quantity])=>({id,quantity})))
 const sentCart=useRef(false)
 useEffect(()=>{
  if(!menu||group||secret||(!sentCart.current&&cartKey==='[]'))return
  const timer=setTimeout(()=>{
   sentCart.current=true
   void fetch('/api/cart-events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,bar:bar||null,items:JSON.parse(cartKey)})}).catch(()=>{})
  },1600)
  return()=>clearTimeout(timer)
 },[cartKey,bar,group,secret,slug,Boolean(menu)])
 useEffect(()=>{const refresh=()=>fetch('/api/venue/'+encodeURIComponent(slug),{cache:'no-store'}).then(async r=>{const data=await r.json();if(r.ok)setMenu(data);else setErr(data.error)}).catch(()=>setErr('Menu není dostupné.'));void refresh();const timer=setInterval(refresh,8000);setId(new URL(location.href).searchParams.get('order')??localStorage.getItem('nq-live-'+slug)??'');if('serviceWorker'in navigator)void navigator.serviceWorker.register('/sw.js');return()=>clearInterval(timer)},[slug])
 useEffect(()=>{if(!id)return;const check=async()=>{try{const r=await fetch('/api/orders/'+id,{cache:'no-store'});if(r.ok){const data:LiveOrder=await r.json();setOrder(data);if(data.status!=='pending_payment'&&data.status!=='cancelled'&&newPayment.current===id){newPayment.current='';localStorage.removeItem('nq-live-payment-'+slug);rememberItems({})};if(data.status!=='pending_payment')setSecret('');if(data.pickup)void QRCode.toDataURL(data.pickup).then(setQr);else setQr('')}}catch{}};void check();const timer=setInterval(check,4500);const close=watchGuestChanges('nq-order:'+id,check);return()=>{clearInterval(timer);close()}},[id,slug])
 async function checkout(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setErr('');key.current||=crypto.randomUUID();try{const res=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,key:key.current,items:Object.entries(activeItems).filter(([,n])=>n>0).map(([id,quantity])=>({id,quantity})),tip,bar:bar||null,promo,note,vip,groupId:group||undefined,groupAll:all})});const data=await res.json();if(!res.ok){setErr(data.error);return}setId(data.id);localStorage.setItem('nq-live-'+slug,data.id);newPayment.current=data.id;localStorage.setItem('nq-live-payment-'+slug,data.id);setStripeAccount(data.stripeAccount??'');setSecret(data.secret??'');setQr('');setOrder(undefined);key.current=''}catch{setErr('Připojení se nezdařilo.')}finally{setBusy(false)}}
 function repeat(previous:Record<string,number>){
  const valid=Object.entries(previous).filter(([id])=>menu?.drinks.some(drink=>drink.id===id))
  if(!valid.length){setErr(t('Nápoje už nejsou v nabídce.','These drinks are no longer available.'));return}
  setGroup('');setAll(false);setShare(false);rememberItems(Object.fromEntries(valid));key.current=''
  window.history.replaceState(null,'','/menu/'+slug)
  setTimeout(()=>document.getElementById('live-cart')?.scrollIntoView({behavior:'smooth'}),30)
 }
 const cart=menu?.drinks.filter(d=>activeItems[d.id])??[]
 const estimates=menu?.bars.filter(b=>b.wait!==null&&(!bar||b.id===bar)).map(b=>b.wait!)??[]
 const eta=estimates.length?Math.min(...estimates):0
 return <main className="shell opsMain ops" style={menu?.venue.accent?{'--accent':menu.venue.accent} as CSSProperties:undefined}><Brand/>{err&&<p className="notice" role="alert">{err}</p>}{menu&&<><div className="opsHead"><div><p className="kicker"><span/> {t('NÁPOJOVÝ LÍSTEK','DRINKS MENU')}</p><div className="row">{menu.venue.logo_url&&<img src={menu.venue.logo_url} alt="" width="50" height="50"/>}<h1>{menu.venue.name}</h1></div></div><button className="button secondary compact" onClick={()=>{setEnglish(!english);localStorage.setItem('nq-language',english?'cs':'en')}}>{english?'Čeština':'English'}</button></div><CustomerHistory slug={slug} current={id} english={english} onRepeat={repeat} onOpen={orderId=>{setOrder(undefined);setQr('');setSecret('');setId(orderId)}}/>{order&&<section className="panel formGrid"><h3>{t('Objednávka','Order')} #{order.code}</h3><span role="status">{english?({pending_payment:'Awaiting payment',paid:'Paid',accepted:'Accepted',preparing:'Preparing',ready:'Ready for pickup',completed:'Collected',cancelled:'Cancelled',refunded:'Refunded'})[order.status]:statusLabel[order.status]} · {order.bars?.name} · {money(order.total,order.currency)}</span>{qr&&order.pickup&&<><img src={qr} alt={t('Výdejní QR kód','Pickup QR code')} width="160" height="160"/><p>{t('Kód pro obsluhu','Verification code')} <strong>{order.pickup}</strong></p></>}{order.status==='pending_payment'&&!secret&&<button className="button primary compact" onClick={()=>void resumePayment()}>{t('Pokračovat v platbě','Resume payment')}</button>}{['pending_payment','paid','accepted','preparing'].includes(order.status)&&<PushOptIn key={id} order={id} english={english}/>}<button className="button secondary compact" onClick={async()=>{try{audio.current??=new AudioContext();await audio.current.resume();chime()}catch{}}}>{t('Vyzkoušet zvuk upozornění','Test notification sound')}</button></section>}{secret&&stripe&&<div className="panel"><Elements key={secret} stripe={stripe} options={{clientSecret:secret,appearance:{theme:'night'}}}><Pay id={id} slug={slug} english={english}/></Elements><button className="button secondary compact" onClick={async()=>{const r=await fetch('/api/orders/'+id,{method:'DELETE'});if(r.ok)setSecret('');else setErr((await r.json()).error)}}>{t('Zrušit platbu','Cancel payment')}</button></div>}
 <div className="row menuTools">{eta>0&&<span className="statusPill">Odhad čekání {eta}–{eta+2} min</span>}<button className="button secondary compact" onClick={()=>group?setShare(!share):void createGroup()}>{group?'Sdílený košík':'Vytvořit skupinový košík'}</button>{host&&group&&<button className="button secondary compact" onClick={()=>{setAll(!all);key.current=''}}>{all?'Platím svoji část':'Platím za skupinu'}</button>}</div>
 {group&&share&&<section className="panel formGrid"><h3>Sdílený odkaz</h3><input readOnly aria-label="Odkaz skupiny" value={location.origin+'/menu/'+slug+'?group='+group}/><button className="button secondary compact" onClick={()=>{setGroup('');setAll(false);setShare(false);window.history.replaceState(null,'','/menu/'+slug)}}>Opustit skupinu</button></section>}
 <label className="search menuTools"><input aria-label={t('Vyhledat nápoj','Find a drink')} placeholder={t('Vyhledat nápoj','Find a drink')} value={q} onChange={e=>setQ(e.target.value)}/></label>
 <div className="menuGrid">{menu.drinks.filter(d=>(d.name+' '+d.category).toLowerCase().includes(q.toLowerCase())).map(d=><article className="panel formGrid" key={d.id}>{d.photo_url&&<img src={d.photo_url} alt="" width="216" height="140"/>}<h3>{d.name}</h3><p>{english?d.descriptions?.en||d.descriptions?.cs:d.descriptions?.cs||d.descriptions?.en}</p><small>{d.ml} ml {d.alcoholic?'· 18+':''} {d.allergens.length?'· Alergeny '+d.allergens.join(', '):''}</small><strong>{money(d.price,menu.venue.currency)}</strong><label>{t('Množství','Quantity')}<input type="number" min={0} max={40} value={activeItems[d.id]||0} disabled={groupBusy||all} onChange={e=>void edit(d.id,Math.max(0,Math.min(40,Number(e.target.value))))}/></label></article>)}</div>
 {cart.length>0&&<form className="panel formGrid" id="live-cart" onSubmit={checkout} onChange={()=>{key.current=''}}><h3>{t('Košík','Cart')} · {money(cart.reduce((s,d)=>s+d.price*activeItems[d.id],0),menu.venue.currency)}</h3><label>Bar<select value={bar} onChange={e=>setBar(e.target.value)}><option value="">{t('Automatický výběr','Automatic selection')}</option>{menu.bars.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><label>{t('Slevový kód','Discount code')}<input value={promo} maxLength={40} onChange={e=>setPromo(e.target.value)}/></label><label>{t('Poznámka','Order note')}<input value={note} maxLength={200} onChange={e=>setNote(e.target.value)}/></label><label>{t('VIP stůl','VIP table')}<input value={vip} maxLength={24} onChange={e=>setVip(e.target.value)}/></label><label>{t('Spropitné','Tip')}<input type="number" min={0} max={1000} step=".01" value={tip/100} onChange={e=>setTip(Math.round(Number(e.target.value)*100))}/></label><small>{t('U alkoholických nápojů ověříme věk 18+ při výdeji.','We verify age 18+ when you collect alcoholic drinks.')}</small><button className="button primary" disabled={busy||groupBusy||Boolean(secret)||order?.status==='pending_payment'||!menu.venue.charges_enabled||!publicKey}>{t('Pokračovat k platbě','Continue to payment')}</button>{(!publicKey||!menu.venue.charges_enabled)&&<p>Online platba nyní není dostupná.</p>}</form>}
 </>}{!menu&&!err&&<p>Načítám nápojový lístek…</p>}</main>
}
function Pay({id,slug,english}:{id:string;slug:string;english:boolean}){
 const stripe=useStripe(),elements=useElements(),[err,setErr]=useState(''),[busy,setBusy]=useState(false)
 async function pay(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!stripe||!elements||busy)return;setBusy(true);try{const result=await stripe.confirmPayment({elements,confirmParams:{return_url:location.origin+'/menu/'+slug+'?order='+id}});if(result.error)setErr(result.error.message||'Platba se nezdařila.')}finally{setBusy(false)}}
 return <form className="formGrid" onSubmit={pay}><PaymentElement/><button className="button primary" disabled={!stripe||busy}>{english?'Pay':'Zaplatit'}</button>{err&&<p role="alert">{err}</p>}</form>
}
export function LivePickup({slug}:{slug:string}){
 const [data,setData]=useState<{id:string;name:string;orders:{code:string;bar:string;status:Stage}[]}>(),[error,setError]=useState('')
 useEffect(()=>{const refresh=async()=>{try{const r=await fetch('/api/venue/'+encodeURIComponent(slug)+'?pickup',{cache:'no-store'}),d=await r.json();if(r.ok){setData(d);setError('')}else setError(d.error)}catch{setError('Spojení vypadlo.')}};void refresh();const t=setInterval(refresh,2000);return()=>clearInterval(t)},[slug])
 const id=data?.id
 useEffect(()=>{
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if(!id||!url||!anon)return
  const db=createBrowserClient(url,anon)
  const channel=db.channel('pickup-'+id).on('postgres_changes',{event:'*',schema:'public',table:'pickup_entries',filter:'venue_id=eq.'+id},async()=>{try{const r=await fetch('/api/venue/'+encodeURIComponent(slug)+'?pickup',{cache:'no-store'});if(r.ok)setData(await r.json())}catch{}}).subscribe()
  return()=>{void db.removeChannel(channel)}
 },[id,slug])
 return <main className="shell ops opsMain"><Brand/><div className="opsHead"><div><p>{data?.name}</p><h1>Výdej objednávek</h1></div><Link className="button secondary compact" href={'/menu/'+slug}>Menu</Link></div>{error&&<p role="alert">{error}</p>}{data&&<div className="pickupGrid">{[false,true].map(ready=><section className="panel" key={String(ready)}><h2>{ready?'Připraveno k výdeji':'Připravuje se'}</h2>{data.orders.filter(o=>(o.status==='ready')===ready).map(o=><div className="pickupOrder" key={o.code}><strong>#{o.code}</strong><span>{o.bar}</span></div>)}</section>)}</div>}</main>
}
