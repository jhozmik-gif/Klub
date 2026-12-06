'use client'
import {useCallback,useEffect,useMemo,useRef,useState,type FormEvent} from 'react'
import Link from 'next/link'
import {motion,useReducedMotion} from 'framer-motion'
import QRCode from 'qrcode'
import {createBrowserClient} from '@supabase/ssr'
import {ArrowDownToLine,ArrowRight,BarChart3,Camera,Check,ChevronDown,Clock3,CreditCard,Ellipsis,GlassWater,MapPin,Monitor,Plus,QrCode,Radio,ReceiptText,Search,ShieldCheck,ShoppingBag,Star,Smartphone,Users,Volume2,Wallet,X,Zap} from 'lucide-react'
import {Brand} from './brand'
import {PickupDialog,type PickupTicket} from './pickup-dialog'
import {Platform} from './platform'
import {PartnerKeys} from './partner-keys'
import {CartLosses} from './cart-losses'
import {Affiliates} from './affiliates'
import {PlatformTransactions} from './platform-transactions'
import {BetaShift} from './beta-shift'
import {PilotShiftPanel,pilotShiftStarted} from './pilot-shift'
import {PilotOrderRow,PilotOrders,type PilotOrderFilter} from './pilot-orders'
import {PilotProducts} from './pilot-products'
import {PilotTeam,VenueAccessOverview} from './pilot-team'
import type {PilotShiftSummary} from '@/lib/pilot-shift'
import {DemoSwitcher} from './marketing'
import {amounts,barCanServe,batching,czk,isActive,isBarOpen,routeBar,orderPaidAt,orderStatusLabel,preparationGuideMaxLength,waitTime,type DemoPaymentMethod,type Order} from '@/lib/domain'
import {dateInPrague,reportPeriod} from '@/lib/report-period'
import {categories,descriptions,venueName,venueSlug} from '@/lib/seed'
import type {DemoState} from '@/lib/beta-types'
import {appPath,betaApi,betaPortals,betaVenuePaths,defaultBetaVenue,findBetaVenue,inMenuPreview,inOpenBeta,inPilot,realVenueIdentity} from '@/lib/venues'
import {VenueMark} from './venue-identity'
import {ReviewStars} from './mobile-orders'
import {BarAvailability,barLoadLabel} from './bar-wait'
import {OrderProgress} from './order-progress'
import {useCheckout} from './use-checkout'
import {compareBarTickets,isPastOrderEstimate,type BarAssignment,type BarLoad,type DeliveredTicket,type OrderEta} from '@/lib/bar-queue'
import {BarBoard,type IssueStep} from './bar-board'
import {OpsDrawer} from './ops-drawer'
import {MaskedTitle,OrderSignal,WaveBackdrop,revealEase} from './visual-motion'

type ReviewSummary={count:number;average:number}
type VisibleOrder=Omit<Order,'session'>&{mine:boolean;preparedBy?:string;pickup?:string;demoSeedCode?:string;estimate?:OrderEta;assignment?:BarAssignment;issueCanResolve?:boolean;issueOpen?:boolean;issueHandler?:string}
type Data=Omit<DemoState,'orders'|'settings'|'pilotShift'|'preparation'>&{pilotShift?:PilotShiftSummary;preparation?:{enabled:boolean;recipes:Record<string,string>};orders:VisibleOrder[];delivered?:DeliveredTicket[];serverTime?:number;checkoutScope?:string;recommendedBar?:{id:string;wait:number};barLoads?:BarLoad[];reviewSummary?:ReviewSummary;venueName?:string;venueSlug?:string;venueId?:string;schedule?:{id:string;name:string;starts_at:string;ends_at:string|null}[];betaRole?:'owner'|'guest'|'staff';branding?:{name?:string;logo:string;accent:string;ico:string;dic:string;vat:boolean};venues?:{id:string;name:string}[];settings:DemoState['settings']&{fixed?:number;trial?:string}}
type ActionFailure={message:string;code?:string}
const full=(data:Data)=>data.orders.map(order=>({...order,session:''}))
const localDate=(n:number)=>new Intl.DateTimeFormat('cs-CZ',{timeZone:'Europe/Prague',dateStyle:'medium',timeStyle:'short'}).format(n)
const amountNumber=(x:FormDataEntryValue|null)=>Math.round(Number(x)*100)
const categoryPhotos:Record<string,number>={'Signature':0,'Klasické koktejly':0,'Destiláty':2,'Pivo a víno':4,'Nealko':3,'VIP Bottle Service':5}
const drinkPhotos:Partial<Record<string,number>>={'2':1,'3':1,'4':2,'5':3,'6':1,'7':1,'8':2,'9':3,'10':3,'11':1,'12':3,'13':1,'14':3,'15':2,'29':1,'35':1}
const paymentMethods={
  card:{cs:'Platební karta',en:'Card',detailCs:'Testovací karta •••• 4242',detailEn:'Test card •••• 4242',Icon:CreditCard},
  apple_pay:{cs:'Apple Pay',en:'Apple Pay',detailCs:'Simulace, neotevře Peněženku',detailEn:'Demo only, does not open Wallet',Icon:Smartphone},
  google_pay:{cs:'Google Pay',en:'Google Pay',detailCs:'Simulace, neotevře Peněženku',detailEn:'Demo only, does not open Wallet',Icon:Wallet}
} satisfies Record<DemoPaymentMethod,{cs:string;en:string;detailCs:string;detailEn:string;Icon:typeof CreditCard}>
const ageRequired=(o:VisibleOrder)=>o.items.some(i=>i.drink.alcohol)
function chime(context:AudioContext){const oscillator=context.createOscillator(),gain=context.createGain();oscillator.type='sine';oscillator.frequency.setValueAtTime(660,context.currentTime);oscillator.frequency.setValueAtTime(880,context.currentTime+.12);gain.gain.setValueAtTime(.12,context.currentTime);gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+.3);oscillator.connect(gain);gain.connect(context.destination);oscillator.start();oscillator.stop(context.currentTime+.3)}
function useDemo(venue:string,view:string,betaVenue:string){
  const [data,setData]=useState<Data>(),[error,setError]=useState(''),[connectionError,setConnectionError]=useState(''),[busy,setBusy]=useState(false)
  const running=useRef(false)
  const refreshSequence=useRef({started:0,applied:0})
  const refresh=useCallback(async()=>{
    const sequence=++refreshSequence.current.started
    try{
      const path=venue?'/api/staff/state?venue='+venue+'&view='+view:betaApi('state',betaVenue,{view})
      const response=await fetch(path,{cache:'no-store'})
      const value=await response.json()
      if(!response.ok)throw new Error(value.error??'Testovací směnu se nepodařilo načíst.')
      if(sequence<refreshSequence.current.applied)return
      refreshSequence.current.applied=sequence
      setData(value)
      setConnectionError('')
    }catch(error){
      if(sequence<refreshSequence.current.applied)return
      refreshSequence.current.applied=sequence
      setConnectionError(!navigator.onLine?'Jste offline. Po připojení se data obnoví.':error instanceof Error?error.message:'Chyba spojení.')
    }
  },[venue,view,betaVenue])
  useEffect(()=>{
    let stopped=false,timer:ReturnType<typeof setInterval>
    const reconnect=()=>void refresh()
    const disconnect=()=>{
      refreshSequence.current.applied=++refreshSequence.current.started
      setConnectionError('Připojení vypadlo. Stav objednávek obnovíme po připojení.')
    }
    const onVisibility=()=>{if(!document.hidden)void refresh()}
    async function boot(){
      if(!venue){
        const url=new URL(location.href),invite=url.searchParams.get('invite'),group=url.searchParams.get('group')
        if(!inMenuPreview()&&(invite||group)){
          try{
            const method=invite?'join':'group-join'
            const response=await fetch(betaApi(method,betaVenue),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:invite??group})})
            if(!response.ok){setError((await response.json()).error);url.searchParams.delete('group')}
            url.searchParams.delete('invite')
            window.history.replaceState(null,'',url)
          }catch{setError('Pozvánku se nepodařilo načíst.')}
        }
      }
      if(stopped)return
      void refresh()
      timer=setInterval(()=>{if(!document.hidden)void refresh()},2200)
      document.addEventListener('visibilitychange',onVisibility)
      window.addEventListener('online',reconnect)
      window.addEventListener('offline',disconnect)
    }
    void boot()
    return()=>{stopped=true;clearInterval(timer);window.removeEventListener('online',reconnect);window.removeEventListener('offline',disconnect);document.removeEventListener('visibilitychange',onVisibility)}
  },[refresh,venue,betaVenue])
  useEffect(()=>{
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if(!venue||!url||!anon)return
    const db=createBrowserClient(url,anon)
    const channel=db.channel('orders-'+venue).on('postgres_changes',{event:'*',schema:'public',table:'pickup_entries',filter:'venue_id=eq.'+venue},()=>void refresh()).subscribe()
    return()=>{void db.removeChannel(channel)}
  },[venue,refresh])
  const action=async(name:string,body:unknown,onFailure?:(failure:ActionFailure)=>void)=>{
    if(running.current||navigator.onLine===false)return null
    running.current=true
    setBusy(true);setError('')
    const report=(message:string,code?:string)=>onFailure?onFailure({message,code}):setError(message)
    try{const record=body as Record<string,unknown>;const refund=venue&&name==='refund';const res=await fetch(refund?'/api/orders/'+record.id:venue?'/api/staff/'+name+'?venue='+venue+'&view='+view:betaApi(name,betaVenue),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(refund?{amount:record.value,key:crypto.randomUUID()}:body)});const result=await res.json()
      if(!res.ok){
        if(view==='bartender'&&res.status===409&&!result.code)await refresh()
        report(result.error??'Akce se nezdařila.',result.code)
        return null
      }
      await refresh()
      return result}
    catch(e){report(e instanceof Error?e.message:'Akce se nezdařila.');return null}
    finally{running.current=false;setBusy(false)}
  }
  return {data,error:connectionError||error,action,refresh,busy:busy||navigator.onLine===false,connected:!connectionError,dismissError:()=>setError('')}
}
type Action=ReturnType<typeof useDemo>['action']
function VenueKicker({data}:{data:Data}){
 const venue=data.venueSlug?findBetaVenue(data.venueSlug):undefined
 return <div className="venue-kicker">{venue&&<VenueMark venue={venue}/>}<p className="kicker">{data.venueName??venueName}</p></div>
}

function Qr({value,download=false}:{value:string;download?:boolean}){
  const [png,setPng]=useState(''),[svg,setSvg]=useState('')
  useEffect(()=>{if(value){void QRCode.toDataURL(value,{width:250,margin:2}).then(setPng);void QRCode.toString(value,{type:'svg',margin:2}).then(v=>setSvg('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(v)))}},[value])
  return png?<div className="qrBox"><img src={png} alt="QR kód pro otevření odkazu" width="190" height="190"/>{download&&<div className="row"><a className="button secondary compact" download="noqueue-qr.png" href={png}>PNG</a><a className="button secondary compact" download="noqueue-qr.svg" href={svg}>SVG</a><button className="button secondary compact" onClick={()=>window.print()}>Tisk / PDF</button></div>}</div>:null
}
export function Operations({view,initialVenue='',betaVenue=defaultBetaVenue,embedded=false,initialOrders=false,onRole}:{view:'menu'|'bartender'|'pickup'|'dashboard'|'admin';initialVenue?:string;betaVenue?:string;embedded?:boolean;initialOrders?:boolean;onRole?:(role:Data['betaRole'])=>void}){
  const [venue,setVenue]=useState(initialVenue)
  const {data,error,action,refresh,busy,connected,dismissError}=useDemo(venue,view,betaVenue)
  useEffect(()=>{if(data?.betaRole)onRole?.(data.betaRole)},[data?.betaRole,onRole])
  const demo=!initialVenue
  const bill=async(name:string)=>{
    const res=await fetch('/api/billing/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({venue})})
    const d=await res.json()
    if(res.ok)location.assign(d.url)
    else alert(d.error)
  }
  const paths=betaVenuePaths(betaVenue)
  const portal=betaPortals[view==='bartender'?'bar':view==='dashboard'?'company':'customer']
  return <div className={'ops '+view}>{!embedded&&<header className="opsNav"><div className="shell">
    <Brand/>{demo&&<span className="demoTag">BETA · TESTOVACÍ DATA</span>}<span className="spacer"/>
    {demo&&data?.betaRole&&data.betaRole!=='owner'&&<button className="button secondary compact" onClick={async()=>{if(await action('leave',{}))location.assign(portal.path)}}>Opustit směnu</button>}
    {data?.venues&&data.venues.length>1&&<select aria-label="Provozovna" value={venue} onChange={e=>setVenue(e.target.value)}>{data.venues.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select>}
    <Link className="button secondary compact" href={demo&&view!=='admin'?portal.path:'/'}>{demo&&view!=='admin'?'Vybrat podnik':'Veřejný web'}</Link>
  </div></header>}
    {demo&&!inPilot()&&!inOpenBeta()&&data?.betaRole==='owner'&&(view==='dashboard'||view==='bartender')&&<nav className="shell opsAppLinks" aria-label="Stejný podnik v aplikacích">
      <Link href={paths.customer}>Zákaznické menu</Link>
      {view==='dashboard'?<Link href={paths.bar}>Objednávky na baru</Link>:<Link href={paths.company}>Přehled podniku</Link>}
      <Link href={paths.pickup}>Výdejní obrazovka</Link>
    </nav>}
    {error&&<div className={'shell notice'+(view==='bartender'&&data&&connected?' bar-action-notice':'')} role="alert">
      <span>{error}</span>{view==='bartender'&&data&&connected&&<button type="button" className="iconButton" aria-label="Zavřít upozornění" onClick={dismissError}><X size={15}/></button>}
    </div>}
    {!data?(!error&&<div className="shell opsMain"><p>Načítám provozovnu…</p></div>):view==='menu'?<Customer data={data} action={action} refresh={refresh} busy={busy} venue={betaVenue} connected={connected}/>:view==='bartender'?<Bartender data={data} action={action} busy={busy} connected={connected}/>:view==='pickup'?<Pickup data={data}/>:<Dashboard key={venue||betaVenue} data={data} action={action} busy={busy} admin={view==='admin'} demo={demo} bill={bill} initialOrders={initialOrders} embedded={embedded}/>}
    {demo&&!embedded&&<DemoSwitcher role={data?.betaRole}/>}
  </div>
}
function Customer({data,action,refresh,busy,venue,connected}:{data:Data;action:Action;refresh:()=>Promise<void>;busy:boolean;venue:string;connected:boolean}){
  const reduced=useReducedMotion()
  const preview=inMenuPreview()
  const [point,setPoint]=useState('')
  const slugPath=betaVenuePaths(venue).customer
  const listing=findBetaVenue(venue)
  const identity=listing?realVenueIdentity[listing.slug]:undefined
  const cartKey=inPilot()?'nq-pilot-cart':venue===defaultBetaVenue?'nq-cart':'nq-cart-'+venue
  const orderKey=inPilot()?'nq-pilot-order':venue===defaultBetaVenue?'nq-order':'nq-order-'+venue
  const [filter,setFilter]=useState(''),[cat,setCat]=useState(''),[cart,setCart]=useState<Record<string,number>>({}),[screen,setScreen]=useState(''),[orderId,setOrderId]=useState(''),[tip,setTip]=useState(0),[customTip,setCustomTip]=useState(0),[barId,setBar]=useState(''),[promo,setPromo]=useState(''),[note,setNote]=useState(''),[vip,setVip]=useState(''),[lang,setLang]=useState<'cs'|'en'>('cs'),[group,setGroup]=useState(''),[groupMine,setGroupMine]=useState<Record<string,number>>({}),[groupShared,setGroupShared]=useState<Record<string,number>[]>([]),[all,setAll]=useState(false),[host,setHost]=useState(false),[paymentMessage,setPaymentMessage]=useState('')
  const [paymentMethod,setPaymentMethod]=useState<DemoPaymentMethod>('card')
  const [receipt,setReceipt]=useState<{id:string;noPayment:boolean}>()
  const legacyKey=useRef(''),ready=useRef(new Set<string>()),audio=useRef<AudioContext|null>(null)
  const t=(cs:string,en:string)=>lang==='en'?en:cs
  function confirmCheckout(receipt:{id:string;noPayment:boolean},payload:{groupId?:string}){
    setReceipt(receipt)
    setOrderId(receipt.id)
    try{
      localStorage.setItem(orderKey,receipt.id)
      if(receipt.noPayment&&!payload.groupId)localStorage.removeItem(cartKey)
    }catch{}
    setScreen('order')
    if(receipt.noPayment){
      if(payload.groupId){if(payload.groupId===group){setGroupMine({});setAll(false)}}
      else setCart({})
    }
    void refresh()
  }
  const submission=useCheckout({storageKey:cartKey+'-pending',scope:preview?undefined:data.checkoutScope,venue,connected,onConfirmed:confirmCheckout})
  useEffect(()=>{
    const query=new URLSearchParams(location.search)
    setPoint((query.get('point')??'').trim().slice(0,70))
    if(preview)return
    try{
      setCart(JSON.parse(localStorage.getItem(cartKey)||'{}'))
      setOrderId(query.get('order')??localStorage.getItem(orderKey)??'')
      if(query.has('order'))setScreen('order')
    }catch{}
    setGroup(query.get('group')||'')
    if('serviceWorker'in navigator)void navigator.serviceWorker.register('/sw.js').catch(()=>{})
  },[cartKey,orderKey,preview])
  useEffect(()=>{if(!group)return;const get=async()=>{if(document.hidden)return;try{const res=await fetch(betaApi('group',venue,{id:group}),{cache:'no-store'});if(res.ok){const g=await res.json();setGroupMine(g.mine);setGroupShared(g.shared);setHost(g.host)}}catch{}};void get();const timer=setInterval(get,1500);return()=>clearInterval(timer)},[group,venue])
  const order=data.orders.find(o=>o.id===orderId&&o.mine)
  const activeOrders=preview?[]:data.orders.filter(order=>order.mine&&(order.status==='pending_payment'||isActive({...order,session:''})))
  const activeOrder=activeOrders.find(active=>active.id===orderId)??activeOrders.reduce<VisibleOrder|undefined>((latest,current)=>!latest||current.created>latest.created?current:latest,undefined)
    ??(order?.issue?.status==='cancelled'?order:undefined)
  useEffect(()=>{if(order?.status!=='ready'||ready.current.has(order.id))return;ready.current.add(order.id);if(audio.current)chime(audio.current);if('Notification'in window&&Notification.permission==='granted')void navigator.serviceWorker.ready.then(worker=>worker.showNotification('NOQUEUE · Objednávka je připravena',{body:'#'+order.code,tag:order.id,data:{path:slugPath+'?order='+order.id}})).catch(()=>{})},[order,slugPath])
  const source=group?(all?groupShared.reduce<Record<string,number>>((acc,row)=>{for(const [id,q] of Object.entries(row))acc[id]=(acc[id]||0)+q;return acc},{}):groupMine):cart
  const lines=Object.entries(source).flatMap(([id,quantity])=>{const drink=data.menu.find(d=>d.id===id);return drink&&quantity>0?[{drink,quantity}]:[]})
  const base=amounts(lines,0).subtotal
  const tipAmount=tip===-1?customTip:Math.round(base*tip/100)
  const time=new Intl.DateTimeFormat('cs-CZ',{timeZone:'Europe/Prague',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(Date.now())
  const {happy,happyStart,happyEnd}=data.settings
  const happyNow=happyStart<=happyEnd?time>=happyStart&&time<happyEnd:time>=happyStart||time<happyEnd
  const selectedPromo=data.promos.find(x=>x.code===promo.trim().toUpperCase())
  const discount=Math.max(selectedPromo?.percent??0,happyNow?happy:0)
  const quote=amounts(lines,tipAmount,discount,data.settings.fee)
  const availableBars=data.bars.filter(bar=>!data.barLoads?.some(load=>load.barId===bar.id&&load.status!=='open'))
  const routingBars=data.bars.map(bar=>availableBars.includes(bar)?bar:{...bar,open:false})
  const cartRoute=routeBar(routingBars,full(data),lines,barId||undefined)
  const wait=cartRoute?.wait
  const waitRange=(minutes:number)=>minutes+'–'+(minutes+2)+' min'
  const recommendation=lines.length?cartRoute:data.recommendedBar?{
    bar:data.bars.find(bar=>bar.id===data.recommendedBar?.id),wait:data.recommendedBar.wait
  }:cartRoute
  const selected=data.menu.filter(d=>d.stock&&(!cat||d.category===cat)&&(!filter||(d.name+' '+d.category+' '+d.en).toLowerCase().includes(filter.toLowerCase())))
  async function add(id:string,delta:number){
    if(submission.pending)return
    legacyKey.current=''
    if(group){const quantity=Math.max(0,Math.min(25,(groupMine[id]||0)+delta));const res=await action('group-add',{id:group,drinkId:id,quantity});if(res)setGroupMine({...groupMine,[id]:quantity});return}
    const next={...cart,[id]:Math.max(0,Math.min(25,(cart[id]||0)+delta))}
    setCart(next);localStorage.setItem(cartKey,JSON.stringify(next))
  }
  async function checkout(){
    setPaymentMessage('');setPaymentMethod('card')
    const payload={items:lines.map(({drink,quantity})=>({id:drink.id,quantity})),tip:tipAmount,promo,barId,note,vip,groupId:group||undefined,groupAll:all}
    if(data.checkoutScope){submission.submit(payload);return}
    legacyKey.current||=crypto.randomUUID()
    const result=await action('checkout',{...payload,key:legacyKey.current})
    if(result?.id){legacyKey.current='';confirmCheckout({id:result.id,noPayment:!!data.settings.noPayment},payload)}
  }
  async function simulate(outcome:'approve'|'decline'){
    if(!order)return
    setPaymentMessage('')
    const result=await action('pay',{id:order.id,outcome,method:paymentMethod})
    if(result?.declined){setPaymentMessage(t('Testovací platba byla zamítnuta. Můžete ji zkusit znovu.','Test payment declined. You can try it again.'));return}
    if(!result?.ok)return
    if(group){setGroupMine({});setAll(false)}
    else{setCart({});localStorage.removeItem(cartKey)}
  }
  const history=preview?[]:data.orders.filter(o=>o.mine&&o.status!=='pending_payment')
  const itemCount=lines.reduce((sum,line)=>sum+line.quantity,0)
  const pendingCheckout=submission.pending&&<section className="checkout-pending" aria-label={t('Odeslání objednávky','Order submission')}>
    <p role="status"><strong>{submission.sending?t('Odesílám objednávku…','Sending order…'):t('Čekám na potvrzení','Waiting for confirmation')}</strong></p>
    <p>{submission.issue?.message??(connected?t('Jakmile bar potvrdí přijetí, zobrazí se detail objednávky.','Order details appear once the bar confirms receipt.'):t('Po připojení ověříme stejnou objednávku.','We will check the same order when you are back online.'))}</p>
    {!submission.stored&&<p>{t('V tomto prohlížeči ponechte stránku otevřenou, dokud bar objednávku nepotvrdí.','Keep this page open until the bar confirms your order.')}</p>}
    {submission.issue?.scopeChanged?<button className="button secondary compact" type="button" onClick={submission.forget}>{t('Ukončit sledování','Stop tracking')}</button>
      :<button className="button secondary compact" type="button" disabled={submission.sending||!connected} onClick={submission.retry}>{t('Ověřit a zkusit znovu','Check and retry')}</button>}
  </section>
  return <main className="shell opsMain menuMain">
    {preview&&<p className="menu-preview-label" role="status">{t('Zákaznický náhled · bez objednávání','Guest preview · ordering disabled')}</p>}
    <header className={'menuBanner venue-cover '+(listing?.image??'')}>
      <WaveBackdrop/>
      <div className="menu-identity">
        {listing&&<VenueMark venue={listing}/>}
        <div><h1><MaskedTitle>{data.venueName??venueName}</MaskedTitle></h1>
          {point&&<small className="menu-venue-point"><MapPin size={14} aria-hidden="true"/>{point}</small>}
        </div>
      </div>
      <details className="menu-more">
        <summary>{t('Další','More')} <ChevronDown size={15} aria-hidden="true"/></summary>
        <div className="menu-more-content">
          {identity&&<a href={identity.website} target="_blank" rel="noopener noreferrer" className="menu-venue-address" aria-label={identity.address+' · '+t('Oficiální web klubu','Official club website')}><MapPin size={14} aria-hidden="true"/>{identity.address}</a>}
          {!!data.reviewSummary?.count&&<small className="menu-review-summary"><Star size={14} aria-hidden="true"/> {t('Testovací hodnocení','Demo ratings')} {data.reviewSummary.average.toLocaleString(lang==='en'?'en':'cs',{maximumFractionDigits:1})} / 5 ({data.reviewSummary.count})</small>}
          <button type="button" className="button secondary compact" onClick={()=>setLang(lang==='cs'?'en':'cs')}>{lang==='cs'?'English':'Čeština'}</button>
          {!preview&&(!inPilot()||history.length>0)&&<button type="button" className="button secondary compact" onClick={()=>setScreen('history')}>{t('Objednávky','Orders')}</button>}
        </div>
      </details>
    </header>
    {!preview&&screen!=='cart'&&pendingCheckout}
    {!preview&&!submission.pending&&submission.issue&&screen!=='cart'&&<p className="notice" role="alert">{submission.issue.message}</p>}
    {activeOrder?<section className="customer-order-strip" aria-label={t('Stav objednávky','Order status')}>
      <OrderProgress order={activeOrder} bar={data.bars.find(bar=>bar.id===activeOrder.barId)?.name} pickupCode={activeOrder.pickup} connected={connected} language={lang}/>
      {!connected&&<small role="status">{t('Zobrazen poslední známý stav.','Showing the last known status.')}</small>}
      <button type="button" className="button secondary compact" onClick={()=>{setOrderId(activeOrder.id);setScreen('order')}}>{t('Detail objednávky','Order details')}<ArrowRight size={15} aria-hidden="true"/></button>
    </section>:data.settings.active&&<div className="menu-recommendation">
      <Clock3 size={17} aria-hidden="true"/>
      <span>{connected&&recommendation?.bar?<strong>{recommendation.bar.name}</strong>:connected?t('Bary teď nemají volnou kapacitu.','No bars have capacity right now.'):t('Čekání se právě neaktualizuje.','Waiting times are temporarily unavailable.')}</span>
      {connected&&recommendation?.bar&&<strong className="menu-recommendation-time">{t('Odhad čekání','Est. wait')} {waitRange(recommendation.wait)}</strong>}
    </div>}
    {!data.settings.active&&<p className="notice">{t('Příjem objednávek je pozastaven.','Ordering is paused.')}</p>}
    <div className="row menuTools"><label className="search"><Search size={17}/><input aria-label={t('Vyhledat nápoj','Search drinks')} placeholder={t('Vyhledat nápoj','Search drinks')} value={filter} onChange={e=>setFilter(e.target.value)}/></label>{!preview&&!inPilot()&&<button className="button secondary compact" onClick={()=>setScreen('group')}><Users size={15}/> {t('Skupina','Group')}</button>}</div>
    <div className="tabs menu-categories" role="group" aria-label={t('Kategorie nápojů','Drink categories')}><button className={!cat?'active':''} aria-pressed={!cat} onClick={()=>setCat('')}>{t('Vše','All')}</button>{categories.map((c,i)=>data.menu.some(drink=>drink.stock&&drink.category===c)||cat===c?<button className={cat===c?'active':''} aria-pressed={cat===c} key={c} onClick={()=>setCat(c)}>{lang==='en'?['Signature','Classic cocktails','Spirits','Beer & wine','Alcohol-free','VIP Bottle Service'][i]:c}</button>:null)}</div>
    <div className="menuGrid">{selected.map((drink,index)=>{
      const photo=drinkPhotos[drink.id]??categoryPhotos[drink.category]??0
      const description=lang==='en'?drink.en||drink.description:drink.description||descriptions[drink.id]||drink.en
      const quantity=source[drink.id]
      const available=availableBars.some(bar=>barCanServe(bar,drink))
      return <motion.article className="menuCard" key={drink.id} initial={reduced?false:{opacity:.64,y:16}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.14}} transition={{duration:.44,delay:index%3*.045,ease:revealEase}}>
        <div className="menuCardMedia" aria-hidden="true"><div className={'teaserPhoto photo'+photo}/></div>
        <div className="menuCardBody">
          <h3>{drink.name}</h3>
          {description&&<p>{description}</p>}
          <small>{drink.ml} ml{drink.alcohol?' · 18+':''}{drink.allergens.length?' · '+t('Alergeny','Allergens')+' '+drink.allergens.join(', '):''}</small>
          <div className="menuCardActions">
            <strong>{czk(drink.price)}</strong>
            {!preview&&available?<button type="button" className="iconButton" disabled={busy||!!submission.pending} aria-label={t('Přidat ','Add ')+drink.name} onClick={()=>void add(drink.id,1)}>
              {quantity?<span className="motion-value" key={quantity}>{quantity}</span>:<Plus size={18}/>}
            </button>:!available&&<small>{t('Teď nedostupné','Currently unavailable')}</small>}
          </div>
        </div>
      </motion.article>
    })}</div>
    {!selected.length&&<div className="ops-list-empty menu-empty"><Search size={17} aria-hidden="true"/><p>{filter||cat?t('Žádný nápoj neodpovídá výběru.','No drinks match your selection.'):t('Teď tu nejsou dostupné nápoje.','There are no drinks available right now.')}</p>{(filter||cat)&&<button type="button" className="ops-text-action" onClick={()=>{setFilter('');setCat('')}}>{t('Zrušit filtry','Clear filters')}</button>}</div>}
    {lines.length>0&&<div className="stickyCart"><button className="button primary" onClick={()=>setScreen('cart')}><ShoppingBag size={17}/> {t('Košík','Cart')} · <span key={itemCount} className="motion-value">{itemCount} · {czk(base)}</span> <ArrowRight size={16}/></button></div>}
    {screen&&<OpsDrawer label="Objednávka" onClose={()=>setScreen('')}><div className="motion-drawer-page" key={screen}>
      {screen==='cart'&&<><h2>{t('Košík','Cart')}</h2>{pendingCheckout??<div className="formGrid">{lines.map(({drink,quantity})=><div className="row spread" key={drink.id}><strong>{drink.name}</strong><div className="row"><button className="iconButton" aria-label="Odebrat" disabled={all} onClick={()=>void add(drink.id,-1)}>−</button>{quantity}<button className="iconButton" aria-label="Přidat" disabled={all} onClick={()=>void add(drink.id,1)}>+</button></div></div>)}<label>{t('Bar','Bar')}<select value={barId} onChange={e=>setBar(e.target.value)}><option value="">{t('Automatický výběr','Auto select')}</option>{data.bars.filter(bar=>isBarOpen(bar)).map(bar=>{
        const load=data.barLoads?.find(item=>item.barId===bar.id)
        return <option key={bar.id} value={bar.id} disabled={load?.status==='full'||lines.some(({drink})=>!barCanServe(bar,drink))}>{bar.name}{load?' · '+barLoadLabel(load,lang):''}</option>
      })}</select></label><label>{t('Poznámka','Order note')}<input maxLength={200} value={note} onChange={e=>setNote(e.target.value)}/></label>{lines.some(l=>l.drink.category===categories[5])&&<label>VIP stůl<input maxLength={24} value={vip} onChange={e=>setVip(e.target.value)}/></label>}{!data.settings.noPayment&&<><label>{t('Slevový kód','Discount code')}<input maxLength={40} value={promo} onChange={e=>setPromo(e.target.value)}/></label><label>{t('Spropitné','Tip')}<select value={tip} onChange={e=>setTip(Number(e.target.value))}>{[0,5,10,15,-1].map(n=><option key={n} value={n}>{n<0?t('Vlastní částka','Custom amount'):n+' %'}</option>)}</select></label>{tip<0&&<input aria-label="Spropitné v Kč" type="number" min={0} max={1000} value={customTip/100} onChange={e=>setCustomTip(Math.round(Math.min(1000,Math.max(0,Number(e.target.value)))*100))}/>}{discount>0&&<small>{t('Započtená sleva','Applied discount')} {discount} %</small>}{promo.trim()&&!selectedPromo&&<small role="status">{t('Tento slevový kód není platný.','This discount code is invalid.')}</small>}</>}<div className="row spread"><strong>{data.settings.noPayment?t('Testovací objednávka bez platby','Test order without payment'):czk(quote.total)}</strong>{connected&&cartRoute&&<small>{cartRoute.bar.name} · {t('Odhad','Est.')} {waitRange(cartRoute.wait)}</small>}</div><small>{t('U alkoholických nápojů ověříme věk 18+ při výdeji.','We verify age 18+ when serving alcoholic drinks.')}</small><button className="button primary" disabled={!lines.length||!wait||busy||!connected||!data.settings.active||order?.status==='pending_payment'||Boolean(!data.settings.noPayment&&promo.trim()&&!selectedPromo)} onClick={()=>void checkout()}>{data.settings.noPayment?t('Odeslat na bar','Send to bar'):t('Pokračovat k platbě','Continue to payment')} <ArrowRight size={16}/></button>{submission.issue&&<p className="notice" role="alert">{submission.issue.message}</p>}</div>}</>}
      {screen==='order'&&order&&<><h2>{t('Detail objednávky','Order details')}</h2><div className="formGrid"><OrderProgress order={order} bar={data.bars.find(bar=>bar.id===order.barId)?.name} connected={connected} pickupCode={order.pickup} language={lang}/>{!order.noPayment&&<strong>{czk(order.total)}</strong>}
        {order.status==='pending_payment'?<><div className="demoPaymentHeader"><span className="demoTag">DEMO</span><h3>{t('Testovací platební brána','Demo checkout')}</h3></div>
        <p className="demoPaymentHint">{t('Jde o simulaci platby.','This is a payment simulation.')} <Link href="/vraceni-plateb">{t('Platby a refundace','Payments and refunds')}</Link></p>
        <fieldset className="demoPaymentMethods" disabled={busy}>
          <legend>{t('Způsob platby','Payment method')}</legend>
          {(Object.entries(paymentMethods) as [DemoPaymentMethod,typeof paymentMethods[DemoPaymentMethod]][]).map(([id,{cs,en,detailCs,detailEn,Icon}])=>
            <label key={id} className={'demoPaymentOption'+(id===paymentMethod?' selected':'')}>
              <Icon size={20} aria-hidden="true"/><span><strong>{t(cs,en)}</strong><small>{t(detailCs,detailEn)}</small></span>
              <input type="radio" name="demoPaymentMethod" value={id} checked={id===paymentMethod} onChange={()=>{setPaymentMethod(id);setPaymentMessage('')}}/>
            </label>)}
        </fieldset>
        <button className="button primary" disabled={busy} onClick={()=>void simulate('approve')}>{t('Simulovat platbu','Simulate payment')} · {czk(order.total)}</button>
        <div className="row betaActions"><button className="button secondary compact" disabled={busy} onClick={()=>void simulate('decline')}>{t('Simulovat zamítnutí','Simulate a decline')}</button><button className="button secondary compact" disabled={busy} onClick={async()=>{if(await action('cancel',{id:order.id})){setPaymentMessage('');setScreen('cart')}}}>{t('Zrušit platbu','Cancel payment')}</button></div>
        {paymentMessage&&<p className="notice" role="alert">{paymentMessage}</p>}</>:order.pickup&&order.issue?.status!=='open'&&<><Qr value={order.pickup}/>{order.status!=='ready'&&<p>{t('Soukromý výdejní kód','Private pickup code')} <strong>{order.pickup}</strong></p>}</>}
        {order.demoPaymentMethod&&<p className="demoPaymentHint">{t('Testovací platba','Demo payment')} · {t(paymentMethods[order.demoPaymentMethod].cs,paymentMethods[order.demoPaymentMethod].en)}</p>}
        {order.refund&&<p>{t('Testovací refundace','Test refund')} {czk(order.refund)}</p>}
        {isActive({...order,session:''})&&<button className="button secondary compact" onClick={async()=>{audio.current??=new AudioContext();await audio.current.resume();chime(audio.current);if('Notification'in window)await Notification.requestPermission()}}><Volume2 size={15}/> {t('Povolit upozornění','Enable notifications')}</button>}
      </div></>}

      {screen==='order'&&order?.status==='completed'&&<Link className="button secondary" href={appPath('/zakaznici/objednavky?hodnotit='+order.id)}><Star size={16}/> {t('Ohodnotit objednávku','Review order')}</Link>}
      {screen==='order'&&!order&&<p role="status">{receipt?.id===orderId
       ?receipt.noPayment?t('Přijato barem. Načítám detail objednávky…','Received by the bar. Loading order details…'):t('Objednávka vytvořena. Načítám detail…','Order created. Loading details…')
       :t('Objednávka v této směně nebyla nalezena.','The order was not found in this shift.')}</p>}
      {screen==='history'&&<><h2>{t('Objednávky','Orders')}</h2><div className="formGrid">{history.map(o=><div className="panel" key={o.id}><div className="row spread"><button onClick={()=>{setOrderId(o.id);setScreen('order')}}>#{o.code} · {orderStatusLabel(o)}</button><strong>{czk(o.total)}</strong></div><button className="button secondary compact" onClick={()=>{const m=Object.fromEntries(o.items.map(i=>[i.drink.id,i.quantity]));setCart(m);localStorage.setItem(cartKey,JSON.stringify(m));setGroup('');setScreen('cart')}}>{t('Zopakovat objednávku','Order again')}</button></div>)}{!history.length&&<p>{t('Zatím nemáte zaplacenou objednávku.','You have no paid orders yet.')}</p>}</div></>}
      {screen==='group'&&<><h2>{t('Skupinový košík','Group cart')}</h2><div className="formGrid">{group?<><input aria-label="Odkaz skupiny" readOnly value={location.origin+slugPath+'?group='+group}/><Qr value={location.origin+slugPath+'?group='+group}/><p>{groupShared.reduce((s,row)=>s+Object.values(row).reduce((a,b)=>a+b,0),0)} {t('nápojů ve skupině','drinks in group')}</p>{host&&<button className="button secondary" onClick={()=>{setAll(!all);setScreen('cart')}}>{all?t('Zobrazit vlastní část','Show my share'):t('Zaplatit za celou skupinu','Pay for the group')}</button>}<button className="button secondary" onClick={()=>{setGroup('');window.history.replaceState(null,'',slugPath);setScreen('')}}>{t('Opustit skupinu','Leave group')}</button></>:<button className="button primary" onClick={async()=>{const res=await action('group-create',{});if(res){setGroup(res.id);window.history.replaceState(null,'',slugPath+'?group='+res.id)}}}>{t('Vytvořit odkaz pro skupinu','Create a group link')}</button>}</div></>}
    </div></OpsDrawer>}
  </main>
}
function Bartender({data,action,busy,connected}:{data:Data;action:Action;busy:boolean;connected:boolean}){
  const [barId,setBar]=useState(''),[stockBarId,setStockBar]=useState('')
  const [verify,setVerify]=useState<PickupTicket|'scan'>()
  const [confirmation,setConfirmation]=useState<{order:string;message:string}>()
  const audio=useRef<AudioContext|null>(null),known=useRef<Set<string>|null>(null)
  useEffect(()=>{
    const ids=new Set(data.orders.filter(order=>order.status==='paid').map(order=>order.id))
    if(audio.current&&known.current&&[...ids].some(id=>!known.current!.has(id)))chime(audio.current)
    known.current=ids
  },[data.orders])
  useEffect(()=>{
    if(!confirmation)return
    const timer=setTimeout(()=>setConfirmation(undefined),4500)
    return ()=>clearTimeout(timer)
  },[confirmation])
  const bar=data.bars.find(bar=>bar.id===barId)
  const stockBar=data.bars.find(bar=>bar.id===stockBarId)??bar??data.bars[0]
  if(!data.bars.length)return <main className="shell opsMain"><p>Provozovna zatím nemá žádný bar.</p></main>
  const queue=data.orders.filter(order=>(!bar||order.barId===bar.id)&&isActive({...order,session:''}))
  if(data.serverTime===undefined)queue.reverse().sort(compareBarTickets)
  const delivered=(data.delivered??[]).filter(order=>!bar||order.barId===bar.id)
  const batches=bar?batching(full(data).filter(order=>order.issue?.status!=='open'&&(!order.assignment||order.assignment.mine)),bar.id):[]

  async function advance(order:VisibleOrder){
    if(order.status==='ready'){
      const {id,code,barId,demoSeedCode}=order
      setVerify({id,code,barId,demoSeedCode,ageRequired:ageRequired(order),items:order.items.map(({drink,quantity})=>({name:drink.name,quantity}))})
    }
    else if(await action('transition',{id:order.id,expected:order.status})){
      const message=order.status==='paid'?'Převzato':order.status==='accepted'?'Příprava zahájena':'Připraveno k výdeji'
      setConfirmation({order:order.code,message})
    }
  }

  async function handleIssue(order:VisibleOrder,step:IssueStep,reason?:string){
    const changed=await action('order-issue',{id:order.id,step,reason})
    if(!changed)return false
    const messages={claim:'Řešení převzato',handoff:'Uvolněno pro kolegu',resolve:'Vyřešeno · vráceno do fronty',cancel:'Objednávka zrušena'}
    setConfirmation({order:order.code,message:messages[step]})
    return true
  }

  const barLoad=bar&&data.barLoads?.find(load=>load.barId===bar.id)
  return <main className="shell opsMain bar-workspace">
   <header className="bar-command">
    <div className="bar-command-heading">
     <div><VenueKicker data={data}/><h1><MaskedTitle>Fronta baru</MaskedTitle></h1></div>
     {barLoad&&<span className="bar-selected-status" data-status={barLoad.status}>{barLoad.status==='open'?'Přijímá objednávky':barLoadLabel(barLoad)}</span>}
    </div>
    <div className="bar-command-controls">
     <select aria-label="Vybrat bar" value={barId} onChange={event=>setBar(event.target.value)}><option value="">Všechny bary</option>{data.bars.map(bar=><option key={bar.id} value={bar.id}>{bar.name}</option>)}</select>
     {data.serverTime!==undefined&&<button type="button" className="button primary compact" disabled={busy||!connected} onClick={()=>setVerify('scan')}><Camera size={17} aria-hidden="true"/> Výdej přes QR</button>}
    </div>
   </header>
   <details className="bar-workspace-detail bar-more">
    <summary><Ellipsis size={18} aria-hidden="true"/> Další <ChevronDown size={16} aria-hidden="true"/></summary>
    <div className="bar-workspace-tools">
     <div className="row bar-more-buttons">
      {bar&&<button type="button" className="button secondary compact" disabled={busy} onClick={()=>void action('bar',{id:bar.id,open:!bar.open})}>{bar.open?'Pozastavit objednávky':'Otevřít bar'}</button>}
      <button type="button" className="button secondary compact" onClick={async()=>{audio.current??=new AudioContext();await audio.current.resume();chime(audio.current)}}><Volume2 size={16}/> Zapnout zvuk</button>
     </div>
     <details className="bar-workspace-detail" onToggle={event=>{if(event.currentTarget.open)setStockBar(bar?.id??'')}}>
      <summary>Dostupnost nápojů <ChevronDown size={16} aria-hidden="true"/></summary>
      <div className="formGrid bar-stock-panel">
      {data.serverTime!==undefined&&<label>Bar pro úpravu dostupnosti<select value={stockBar.id} onChange={event=>setStockBar(event.target.value)}>{data.bars.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}</select></label>}
      <ul className="bar-stock-list">{data.menu.map(drink=>{
       const perBar=data.serverTime!==undefined
       if(perBar&&!stockBar.categories.includes(drink.category))return null
       const locallyOut=perBar&&stockBar.unavailableDrinkIds?.includes(drink.id)
       const available=drink.stock&&!locallyOut
       const label=perBar&&!drink.stock?'Skryto v katalogu':available?'Skladem':'Vyprodáno'
       return <li key={drink.id}><span>{drink.name}</span><button type="button" className="button secondary compact" disabled={busy||!connected||(perBar&&!drink.stock)} data-out={!available} aria-label={drink.name+' · '+label} onClick={()=>void action(perBar?'bar-stock':'stock',{id:drink.id,barId:perBar?stockBar.id:undefined,stock:!available})}>{label}</button></li>
      })}</ul>
      </div>
     </details>

     {!!data.barLoads?.length&&<details className="bar-workspace-detail"><summary>Vytížení barů <ChevronDown size={16} aria-hidden="true"/></summary><BarAvailability bars={bar?[bar]:data.bars} loads={data.barLoads} showHeading={false}/></details>}
     {batches.length>0&&<details className="bar-workspace-detail"><summary><Zap size={16} aria-hidden="true"/> Společná příprava · {batches.length} <ChevronDown size={16} aria-hidden="true"/></summary><div className="batch">{batches.map(group=><div className="row spread" key={group.drink.id}><span>{group.quantity}× {group.drink.name} · {group.codes.map(code=>'#'+code).join(', ')}</span><button type="button" className="button secondary compact" disabled={busy} onClick={()=>void action('batch',{barId,drinkId:group.drink.id})}><Check size={15}/> Hotovo</button></div>)}</div></details>}
     {data.serverTime!==undefined&&<details className="bar-workspace-detail"><summary>Jak pracovat ve dvou <ChevronDown size={16} aria-hidden="true"/></summary>
      <ol className="bar-team-guide">
       <li>{inPilot()?'Každý se na svém zařízení přihlásí svým schváleným e-mailem a otevře stejný bar.':'Každý na svém zařízení otevře pozvánku pro obsluhu do stejné směny a vybere si vlastní profil.'}</li>
       <li>Kdo objednávku přijme, připravuje ji. Rozpracovaný lístek může uvolnit, aby ho převzal kolega.</li>
       <li>Hotovou objednávku může vydat kterýkoliv z vás. Ověří kód zákazníka a výdej se zapíše do záložky Vydané.</li>
      </ol>
     </details>}
    </div>
   </details>
   {confirmation&&<div className="bar-action-confirmation" role="status" key={confirmation.order+confirmation.message}>
    <Check size={17} aria-hidden="true"/><span>#{confirmation.order} · {confirmation.message}</span>
    <button type="button" className="iconButton" aria-label="Zavřít potvrzení" onClick={()=>setConfirmation(undefined)}><X size={15}/></button>
   </div>}
   <BarBoard compact={inPilot()||inOpenBeta()} orders={queue} delivered={delivered} bars={data.bars} recipes={connected&&data.preparation?.enabled?data.preparation.recipes:undefined} serverTime={data.serverTime} busy={busy||!connected} connected={connected} onAdvance={advance} onIssue={data.serverTime===undefined?undefined:handleIssue}
    onClaim={data.serverTime===undefined?undefined:async order=>{if(await action('claim-order',{id:order.id}))setConfirmation({order:order.code,message:'Převzato'})}}
    onRelease={data.serverTime===undefined?undefined:async order=>{if(await action('release-order',{id:order.id}))setConfirmation({order:order.code,message:'Uvolněno pro kolegu'})}}/>
   {verify&&<PickupDialog initial={verify==='scan'?undefined:verify} bars={data.bars} busy={busy||!connected} action={action} onClose={()=>setVerify(undefined)} onIssued={code=>{setVerify(undefined);setConfirmation({order:code,message:'Vydáno'})}}/>}
  </main>
}
function Pickup({data}:{data:Data}){
 const issues=data.orders.filter(order=>order.issueOpen)
 const lanes=[
  {id:'ready',label:'Připraveno k výdeji',orders:data.orders.filter(order=>order.status==='ready')},
  {id:'prep',label:'V přípravě',orders:data.orders.filter(order=>!order.issueOpen&&['paid','accepted','preparing'].includes(order.status))},
  ...(issues.length?[{id:'issue',label:'Bar objednávku řeší',orders:issues}]:[])
 ]
 return <main className="shell opsMain pickup-workspace">
  <div className="pilot-page-heading"><div><p>{data.venueName}</p><h1><MaskedTitle>Výdej objednávek</MaskedTitle></h1></div><span className="pilot-feature-icon"><Monitor size={22}/></span></div>
  {!lanes.some(lane=>lane.orders.length)?<div className="pilot-empty"><Monitor size={24}/><p>Zatím žádné objednávky k výdeji.</p></div>:<div className="pickupGrid">
   {lanes.map(lane=><section className="panel pickup-lane" data-lane={lane.id} key={lane.id}><header><h2>{lane.label}</h2><strong>{lane.orders.length}</strong></header>
    {lane.orders.map(order=><div className="pickupOrder" data-status={order.status} key={order.id}><strong>#{order.code}</strong><span>{data.bars.find(bar=>bar.id===order.barId)?.name}</span></div>)}
    {!lane.orders.length&&<p>Žádné objednávky</p>}
   </section>)}
  </div>}
 </main>
}
function download(filename:string,content:Blob){
  const url=URL.createObjectURL(content)
  const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function downloadCsv(filename:string,rows:(string|number)[][]){
  const cell=(value:string|number)=>{const s=String(value);return '"'+(/^[=+\-@\t\r]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'}
  download(filename,new Blob(['\ufeff'+rows.map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
}
function Dashboard({data,action,busy,admin,demo,bill,initialOrders,embedded}:{data:Data;action:Action;busy:boolean;admin:boolean;demo:boolean;bill:(name:string)=>Promise<void>;initialOrders:boolean;embedded:boolean}){
  const [tab,setTab]=useState(initialOrders?'Objednávky':'Přehled'),[days,setDays]=useState(30),[custom,setCustom]=useState(false),[from,setFrom]=useState(''),[to,setTo]=useState(''),[qr,setQr]=useState(''),[edit,setEdit]=useState<string>(),[refund,setRefund]=useState<VisibleOrder>(),[notice,setNotice]=useState('')
  const pilot=inPilot(),simple=pilot||inOpenBeta()
  const [more,setMore]=useState(false),[orderFilter,setOrderFilter]=useState<PilotOrderFilter>('all')
  const chooseTab=(name:string)=>{setTab(name);setMore(false);setNotice('');setEdit(undefined);setOrderFilter('all')}
  const addProduct=()=>{chooseTab('Nápojový lístek');setEdit(crypto.randomUUID())}
  const activeOrders=data.orders.filter(order=>!order.testRun&&isActive({...order,session:''})).sort((a,b)=>a.created-b.created)
  const now=data.serverTime??Date.now()
  const overdue=activeOrders.filter(order=>isPastOrderEstimate(order,now))
  const issues=activeOrders.filter(order=>order.issue?.status==='open')
  const visibleActiveOrders=[...issues,...overdue,...activeOrders.filter(order=>!issues.includes(order)&&!overdue.includes(order))].slice(0,4)
  const hiddenDrinks=data.menu.filter(drink=>!drink.stock)
  const recentTimes=data.orders.flatMap(order=>{
   const start=orderPaidAt(order)
   return !order.testRun&&order.readyAt!==undefined&&order.readyAt>=Math.max(now-86400000,start)
    ?[Math.round((order.readyAt-start)/1000)]:[]
  }).sort((a,b)=>a-b)
  const median=recentTimes.length?Math.round((recentTimes[Math.floor((recentTimes.length-1)/2)]+recentTimes[Math.floor(recentTimes.length/2)])/2):undefined
  const readiness=median===undefined?'—':`${Math.floor(median/60)} min ${median%60} s`
  const openOrders=(filter:PilotOrderFilter)=>{chooseTab('Objednávky');setOrderFilter(filter)}
  const reports=tab===(simple?'Statistiky':'Přehled')
  const pilotMore=['Bary','Slevy','Akce','Statistiky','Transakce','Recenze','Nastavení',...(!pilot?['Testovací směna']:[])]
  const tabs=admin?['Přehled','Podniky a tarify','Transakce','Audit',...(demo?[]:['Globální ceník','Podpora a nabídky','Affiliate','Všechny transakce'])]:['Přehled','Objednávky','Nápojový lístek','Tým','Slevy','QR kódy','Transakce','Bary','Nastavení','Akce',...(demo?inPilot()?['Recenze']:['Recenze','Testovací směna','Poptávky']:['Fakturace','Integrace'])]
  const barNames=Object.fromEntries(data.bars.map(bar=>[bar.id,bar.name]))
  const currentDate=dateInPrague(new Date())
  const earliest=dateInPrague(new Date(Date.now()-365*86400000))
  const period=useMemo(()=>reportPeriod(days,custom?from:'',custom?to:''),[days,custom,from,to])
  const inPeriod=(value:number)=>value>=period.since&&(!custom||value<period.until)
  const orders=data.orders.filter(o=>o.status!=='pending_payment'&&o.status!=='cancelled'&&inPeriod(o.created))
  const paid=orders.filter(order=>!order.noPayment)
  const gross=paid.reduce((s,o)=>s+o.total-(o.refund??0),0),tips=paid.reduce((s,o)=>s+Math.round(o.tip*(1-(o.refund??0)/Math.max(1,o.total))),0),fees=paid.reduce((s,o)=>s+Math.round(o.fee*(1-(o.refund??0)/Math.max(1,o.total))),0)
  const ready=orders.filter(o=>o.readyAt)
  const avg=ready.length?Math.round(ready.reduce((s,o)=>s+((o.readyAt??o.created)-o.created)/60000,0)/ready.length):0
  const chartEnd=custom?period.until:Date.now()
  const bucket=(chartEnd-period.since)/period.buckets
  const chart=Array.from({length:period.buckets},(_,i)=>{
    const start=period.since+i*bucket,end=start+bucket
    return paid.filter(o=>o.created>=start&&o.created<end).reduce((s,o)=>s+o.total-(o.refund??0),0)
  })
  const drinks=new Map<string,number>();paid.forEach(o=>o.items.forEach(i=>drinks.set(i.drink.name,(drinks.get(i.drink.name)??0)+i.quantity)))
  const margins=new Map<string,number>()
  for(const order of paid){
    const netFactor=1-(order.refund??0)/Math.max(1,order.total)
    for(const line of order.items){
      if(line.unitCost===undefined)continue
      const tax=line.vat??Math.round(line.gross*line.drink.vat/(100+line.drink.vat))
      const margin=Math.round((line.gross-tax)*netFactor)-line.unitCost*line.quantity
      margins.set(line.drink.name,(margins.get(line.drink.name)??0)+margin)
    }
  }
  const peak=Math.max(...data.bars.map(b=>waitTime(b,full(data))),0)
  const slowest=[...paid.flatMap(o=>o.items)].sort((a,b)=>b.drink.seconds-a.drink.seconds)[0]?.drink
  const hourly=Array.from({length:7},()=>Array<number>(24).fill(0))
  const pragueHour=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Prague',weekday:'short',hour:'2-digit',hourCycle:'h23'})
  for(const order of paid){const parts=pragueHour.formatToParts(order.created);const w=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(parts.find(p=>p.type==='weekday')?.value??'');const h=Number(parts.find(p=>p.type==='hour')?.value);if(w>=0)hourly[w][h]++}
  const brightest=Math.max(1,...hourly.flat())
  const draft=data.menu.find(d=>d.id===edit)
  const recentEvents=data.events.filter(e=>inPeriod(e.time))
  const count=(kind:string)=>recentEvents.filter(e=>e.kind===kind).length
  const unpaid=data.orders.filter(o=>o.status==='pending_payment'&&inPeriod(o.created))
  const unpaidWait=unpaid.length?Math.round(unpaid.reduce((s,o)=>s+o.wait,0)/unpaid.length):0
  async function submit(event:FormEvent<HTMLFormElement>,name:string,get:(form:FormData)=>unknown){event.preventDefault();const result=await action(name,get(new FormData(event.currentTarget)));setNotice(result?'Změny byly uloženy.':'');return result}
  const branding=data.branding
  async function upload(file:FormDataEntryValue|null){
    if(!(file instanceof File)||!file.size||!data.venueId)return undefined
    const fd=new FormData();fd.set('venue',data.venueId);fd.set('image',file)
    const r=await fetch('/api/venue-image',{method:'POST',body:fd}),result=await r.json()
    if(!r.ok){setNotice(result.error);throw new Error(result.error)}
    return String(result.url)
  }
  async function saveDrink(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const f=new FormData(event.currentTarget)
    try{
      const photo=await upload(f.get('photo'))
      const result=await action('menu',{id:draft?.id,name:f.get('name'),en:f.get('en'),category:f.get('category'),price:amountNumber(f.get('price')),unitCost:f.get('unitCost')?amountNumber(f.get('unitCost')):null,ml:Number(f.get('ml')),seconds:Number(f.get('seconds')),vat:Number(f.get('vat')),alcohol:f.has('alcohol'),allergens:String(f.get('allergens')||'').split(',').filter(Boolean).map(Number),photo,preparation:f.get('preparation')??undefined})
      if(result){setEdit(undefined);setNotice('Nápoj byl uložen.')}
    }catch{}
  }
  async function saveVenue(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const f=new FormData(event.currentTarget)
    try{
      const logo=await upload(f.get('logo'))??branding?.logo??''
      const result=await action('venue-settings',{name:f.get('name')??undefined,logo,accent:f.get('accent'),ico:f.get('ico'),dic:f.get('dic'),vat:f.has('vat'),happy:Number(f.get('happy')??data.settings.happy),start:f.get('start')??data.settings.happyStart,end:f.get('end')??data.settings.happyEnd})
      if(result)setNotice('Nastavení bylo uloženo.')
    }catch{}
  }
  async function createMenuQr(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const point=String(new FormData(event.currentTarget).get('point')??'').trim()
    const url=new URL(betaVenuePaths(data.venueSlug??venueSlug).customer,location.origin)
    if(point)url.searchParams.set('point',point)
    if(demo&&!inPilot()){
      const invite=await action('invite',{role:'guest'})
      if(!invite?.id)return
      url.searchParams.set('invite',invite.id)
    }
    setQr(url.toString())
  }
  function transactionRows(){
    const headers=['Kód','Datum','Stav','Celkem v Kč','Základ bez DPH a spropitného','DPH v Kč','Spropitné v Kč','Provize v Kč','Poplatek brány','Měna poplatku','Refundace v Kč']
    return [headers,...paid.map(o=>[o.code,localDate(o.created),o.status,o.total/100,(o.total-o.tax-o.tip)/100,o.tax/100,o.tip/100,o.fee/100,o.gatewayFee===undefined?'':o.gatewayFee/100,o.gatewayCurrency??'',(o.refund??0)/100])]
  }
  const menuPath=betaVenuePaths(data.venueSlug??venueSlug).customer
  const previewParams=new URLSearchParams({preview:'1'})
  if(qr){
    const point=new URL(qr).searchParams.get('point')
    if(point)previewParams.set('point',point)
  }
  const qrForm=<form className="formGrid qrPrint" onSubmit={createMenuQr}>
   <label>Označení místa <small>(nepovinné)</small><input name="point" maxLength={70} placeholder="Např. stůl 12"/></label>
   <div className="row shift-qr-actions"><button className="button primary compact" disabled={busy}><QrCode size={16}/> Vygenerovat QR</button>
    <a className="button secondary compact" href={menuPath+'?'+previewParams} target="_blank" rel="noopener noreferrer">Náhled pro hosta <ArrowRight size={15} aria-hidden="true"/></a>
   </div>
   {qr&&<><Qr value={qr} download/>
    {demo&&!pilot&&<small>QR připojí hosty k této směně. Platí osm hodin od vytvoření.</small>}
    {pilot&&<small>Na soukromém pilotu potřebuje host povolený přístup k webu.</small>}
   </>}
  </form>
  const periodSelector=<select aria-label="Období" value={custom?'custom':days} onChange={e=>{const value=e.target.value;if(value==='custom'){setFrom(dateInPrague(new Date(Date.now()-29*86400000)));setTo(currentDate);setCustom(true)}else{setCustom(false);setDays(Number(value))}}}>{[[1,'24 hodin'],[7,'7 dní'],[30,'30 dní'],[365,'Rok']].map(([n,label])=><option key={n} value={n}>{label}</option>)}{!admin&&<option value="custom">Vlastní období</option>}</select>
  const dateRange=custom&&<div className="row"><label>Od<input type="date" value={from} min={earliest} max={to} onChange={e=>setFrom(e.target.value)}/></label><label>Do<input type="date" value={to} min={from} max={currentDate} onChange={e=>setTo(e.target.value)}/></label></div>
  const showPeriod=simple&&['Objednávky','Statistiky','Transakce','Recenze'].includes(tab)
  const shiftPanel=simple&&demo&&data.betaRole==='owner'&&<PilotShiftPanel run={data.pilotShift} orders={data.orders} barNames={barNames} busy={busy} onStart={async()=>{if(await action('pilot-shift-start',{}))window.dispatchEvent(new Event(pilotShiftStarted))}}/>
  return <main className={'shell opsMain'+(simple?' pilot-dashboard':'')}>
  {simple?<>
   <div className="pilot-page-heading"><h1>{tab==='Přehled'?'Přehled podniku':tab==='Nápojový lístek'?'Produkty':tab}</h1>{tab==='Přehled'&&<span className="pilot-live" data-open={data.settings.active}><i/>{data.settings.active?'Příjem otevřen':'Příjem pozastaven'}</span>}</div>
   <div className="pilot-subnav" aria-label="Správa podniku">
    {['Přehled','Objednávky','Nápojový lístek','Tým'].map(name=><button type="button" key={name} aria-pressed={name===tab} onClick={()=>chooseTab(name)}>{name==='Nápojový lístek'?'Produkty':name}</button>)}
    <div className="pilot-subnav-more">
     <button type="button" aria-label="Další možnosti podniku" aria-expanded={more} data-active={pilotMore.includes(tab)} onClick={()=>setMore(!more)}><Ellipsis size={20}/></button>
     {more&&<div className="pilot-more-menu">{pilotMore.map(name=><button type="button" key={name} aria-pressed={name===tab} onClick={()=>chooseTab(name)}>{name}</button>)}</div>}
    </div>
   </div>
   {showPeriod&&<div className="pilot-report-tools"><label>Období {periodSelector}</label>{dateRange}</div>}
  </>:<>
   <div className="opsHead"><div>{admin?<p className="kicker"><span/> SPRÁVA PLATFORMY</p>:<VenueKicker data={data}/>}<h1><MaskedTitle>{admin?'Super Admin':'Přehled podniku'}</MaskedTitle></h1></div><div className="row"><span className="statusPill"><Radio size={13}/> {demo?'Demo úložiště':'Databáze'} připojeno</span>{periodSelector}</div></div>
   {dateRange}
   <div className="tabs">{tabs.map(name=>{
    const active=tab===name?'active':''
    if(embedded&&(name==='Přehled'||name==='Objednávky')&&data.venueSlug)return <Link className={active} key={name} href={betaVenuePaths(data.venueSlug).company+(name==='Objednávky'?'?tab=orders':'')}>{name}</Link>
    return <button className={active} key={name} onClick={()=>chooseTab(name)}>{name}</button>
   })}</div>
  </>}
  {notice&&<p className="notice" role="status">{notice}</p>}
  <div className="motion-tab-page" key={tab}>
  {admin&&!demo&&tab==='Přehled'&&<Platform days={days} tab="metrics" venues={data.venues??[]}/>}
  {tab==='Přehled'&&simple&&<>
   <div className="pilot-overview-layout">
    <section className="pilot-overview-orders" aria-labelledby="pilot-overview-orders-title">
     <header className="ops-section-heading">
      <h2 id="pilot-overview-orders-title">Objednávky ve směně</h2>
      <button className="ops-text-action" type="button" aria-label="Všechny objednávky" onClick={()=>openOrders('all')}>Všechny <ArrowRight size={15} aria-hidden="true"/></button>
     </header>
     <div className="pilot-operational-metrics" aria-label="Stav objednávek">
      <button type="button" onClick={()=>openOrders('active')}><span>Aktivní</span><strong>{activeOrders.length}</strong></button>
      <button type="button" onClick={()=>openOrders('issue')} data-late={issues.length>0}><span>K dořešení</span><strong>{issues.length}</strong></button>
      <button type="button" onClick={()=>openOrders('late')} data-late={overdue.length>0}><span>Po termínu</span><strong>{overdue.length}</strong></button>
      <div title="Medián od přijetí do připravení za posledních 24 hodin"><span>Medián přípravy · 24 h</span><strong>{readiness}</strong></div>
     </div>
     {visibleActiveOrders.length>0?<div className="pilot-order-stack pilot-active-orders">{visibleActiveOrders.map(order=><PilotOrderRow key={order.id} order={order} bar={barNames[order.barId]} compact overdue={overdue.includes(order)}/>)}</div>
      :<p className="ops-list-empty"><ReceiptText size={17} aria-hidden="true"/> Žádné aktivní objednávky</p>}
    </section>
    <div className="pilot-overview-aside">
     <section className="pilot-overview-bars" aria-labelledby="pilot-overview-bars-title">
      <header className="ops-section-heading">
       <h2 id="pilot-overview-bars-title">Bary</h2>
       <button className="ops-text-action" type="button" onClick={()=>chooseTab('Bary')}>Nastavit <ArrowRight size={15} aria-hidden="true"/></button>
      </header>
      <BarAvailability bars={data.bars} loads={data.barLoads} menu={data.menu} compact showHeading={false}/>
      {!data.bars.length&&<p className="ops-list-empty">Zatím žádný bar</p>}
      {hiddenDrinks.length>0&&<p className="bar-stock-summary">Skryto v provozovně · {hiddenDrinks.map(drink=>drink.name).join(', ')}</p>}
     </section>
     <section className="shift-readiness" aria-labelledby="shift-readiness-title">
      <header className="ops-section-heading"><h2 id="shift-readiness-title">Příprava směny</h2></header>
      <div className="pilot-venue-readiness">
       <div className="shift-readiness-row">
        <VenueAccessOverview pilot={pilot} venue={data.venueSlug??defaultBetaVenue}/>
        <button type="button" className="ops-text-action" aria-label={pilot?'Spravovat přístup obsluhy':'Otevřít tým a pozvánky do směny'} onClick={()=>chooseTab('Tým')}>{pilot?'Spravovat':'Tým a pozvánky'} <ArrowRight size={15} aria-hidden="true"/></button>
       </div>
       {data.preparation&&<div className="shift-readiness-row">
        <div><h3>Postupy přípravy</h3><p>{data.preparation.enabled?'Zapnuté pro obsluhu':'Vypnuté pro obsluhu'}</p></div>
        <button type="button" className="ops-text-action" aria-label="Nastavit postupy přípravy" onClick={()=>chooseTab('Nastavení')}>Nastavit <ArrowRight size={15} aria-hidden="true"/></button>
       </div>}
       <details className="bar-workspace-detail shift-guest-qr">
        <summary><QrCode size={17} aria-hidden="true"/> Zákaznický QR kód <ChevronDown size={16} aria-hidden="true"/></summary>
        {qrForm}
       </details>
      </div>
      <button type="button" className="ops-text-action pilot-quick-add" onClick={addProduct}><Plus size={16} aria-hidden="true"/> Přidat produkt</button>
     </section>
    </div>
   </div>
   {shiftPanel}
  </>}
  {tab==='Přehled'&&!admin&&!simple&&<BarAvailability bars={data.bars} loads={data.barLoads}/>}
  {(!admin||demo)&&reports&&<><div className="metrics">{(admin?[['GMV',czk(gross)],['Objednávky',paid.length],['Provize',czk(fees)],['MRR / ARR',czk(data.settings.active?data.settings.price*100:0)+' / '+czk(data.settings.active?data.settings.price*1200:0)]]:[['Tržby',czk(gross)],['Objednávky',orders.length],['Průměrná objednávka',czk(paid.length?Math.round(gross/paid.length):0)],['Doba do připravení',avg+' min']]).map(([label,value])=><article className="panel" key={label}><p>{label}</p><strong><span className="motion-value" key={value}>{value}</span></strong></article>)}</div><div className="dashboardGrid"><section className="panel"><div className="row"><BarChart3 size={19}/><h3>Vývoj tržeb</h3></div><div className="barChart motion-chart" key={[days,custom,from,to].join('/')} aria-label="Graf tržeb">{chart.map((n,i)=><div key={i} style={{height:Math.max(2,n/Math.max(1,...chart)*100)+'%',animationDelay:Math.min(i,14)*22+'ms'}} title={czk(n)}/>)}</div></section><section className="panel formGrid"><h3>Nejprodávanější nápoje</h3>{[...drinks].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,n])=><div key={name} className="row spread"><span>{name}</span><strong>{n}×</strong></div>)}</section><section className="panel formGrid"><h3>Výkonnost barů</h3>{data.bars.map(b=><div className="row spread" key={b.id}><span>{b.name}</span><strong>{czk(paid.filter(o=>o.barId===b.id).reduce((s,o)=>s+o.total-(o.refund??0),0))}</strong></div>)}<p>Spropitné {czk(tips)}</p></section>{!demo&&data.venueId?<CartLosses since={period.since} until={period.until} venue={data.venueId}/>:<section className="panel formGrid"><h3>Ukázkové platby</h3><div className="row spread"><span>Vytvořené pokusy o platbu</span><strong>{count('checkout')}</strong></div><div className="row spread"><span>Úspěšné platby</span><strong>{count('paid')}</strong></div><div className="row spread"><span>Nezaplacené objednávky</span><strong>{unpaid.length}</strong></div>{unpaid.length>0&&<p>Odhad čekání u nezaplacených pokusů byl průměrně {unpaidWait} min.</p>}<p>{data.bars.some(b=>waitTime(b,full(data))>b.limit/2)?'Zkontrolujte kapacitu vytíženého baru.':'Aktuální fronty jsou pod polovinou nastaveného limitu.'}</p></section>}</div></>}
  {tab==='Přehled'&&!admin&&demo&&!simple&&<div className="row betaActions venue-shift"><button type="button" className="button secondary compact" onClick={()=>setTab('Testovací směna')}><Users size={16}/> Pozvat hosta nebo obsluhu</button></div>}
  {reports&&!admin&&<div className="dashboardGrid heatPanel"><section className="panel formGrid"><h3>Marže podle nápoje</h3>{margins.size?[...margins].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([drink,margin])=><div key={drink} className="row spread"><span>{drink}</span><strong>{czk(margin)}</strong></div>):<p>Marže se počítá u objednávek s nákladem na porci vyplněným v nápojovém lístku.</p>}<small>Marže je bez DPH a před poplatky. Částečné refundace se rozpočítávají poměrně.</small></section>
  <section className="panel formGrid"><h3>Provozní doporučení</h3>{peak>=5&&<p>Nejvytíženější bar má odhad čekání {peak} min. Zvažte otevření dalšího výdejního místa.</p>}{slowest&&<p>Nejdelší normovaná příprava v tomto období: {slowest.name} · {slowest.seconds} s. Při špičce pomůže příprava surovin předem.</p>}{peak<5&&!slowest&&<p>Provoz zatím nemá dost údajů pro doporučení.</p>}</section></div>}
  {reports&&!admin&&<section className="panel heatPanel"><h3>Objednávky podle dne a hodiny</h3><div className="heatmap" aria-label="Počet objednávek podle dne a hodiny"><span/>{Array.from({length:24},(_,h)=><small key={h}>{h%3===0?h:''}</small>)}{hourly.map((hours,w)=><div className="heatRow" key={w}><small>{['Po','Út','St','Čt','Pá','So','Ne'][w]}</small>{hours.map((n,h)=><div key={h} title={h+':00 · '+n+' objednávek'} style={{background:n?'color-mix(in srgb,var(--accent) '+Math.round(25+75*n/brightest)+'%,var(--panel-2))':'var(--panel-2)'}}/>)}</div>)}</div></section>}
  {tab==='Objednávky'&&simple&&<PilotOrders key={orderFilter} orders={data.orders.filter(order=>inPeriod(order.created))} barNames={barNames} initialFilter={orderFilter} serverTime={now}/>}
  {tab==='Objednávky'&&!simple&&<section className="panel formGrid"><h3>Objednávky podniku</h3>
    {orders.length>0?<div className="dataTable"><table><thead><tr><th>Objednávka</th><th>Čas</th><th>Bar</th><th>Stav</th><th>Úhrada</th></tr></thead><tbody>
      {orders.map(order=><tr key={order.id}><td>#{order.code}</td><td>{localDate(order.created)}</td><td>{data.bars.find(bar=>bar.id===order.barId)?.name??'—'}</td><td>{orderStatusLabel(order)}</td><td>{order.noPayment?'Bez platby':czk(order.total-(order.refund??0))}</td></tr>)}
    </tbody></table></div>:<p>V tomto období zatím nejsou žádné objednávky.</p>}
  </section>}
  {tab==='Recenze'&&<section className="panel formGrid"><h3>Recenze objednávek</h3>
    {Object.values(data.reviews??{}).filter(review=>inPeriod(review.created)).sort((a,b)=>b.created-a.created).map(review=><article className="mobile-company-review" key={review.orderId}><div className="row spread"><ReviewStars rating={review.rating}/><small>{localDate(review.created)}</small></div><strong>#{data.orders.find(order=>order.id===review.orderId)?.code}</strong>{review.note&&<p>{review.note}</p>}</article>)}
    {!Object.values(data.reviews??{}).some(review=>inPeriod(review.created))&&<p>V tomto období zatím nejsou žádné recenze.</p>}
  </section>}
  {tab==='Nápojový lístek'&&simple&&<PilotProducts products={data.menu} recipes={data.preparation?.recipes} venue={data.venueName??venueName} editing={edit} busy={busy} action={action} onAdd={addProduct} onEdit={setEdit} onClose={()=>setEdit(undefined)}/>}
  {tab==='Nápojový lístek'&&!simple&&<><button className="button primary" onClick={()=>setEdit('new')}><Plus size={16}/> Přidat nápoj</button><div className="dataTable"><table><thead><tr><th>Nápoj</th><th>Kategorie</th><th>Cena</th><th>Dostupnost</th><th/></tr></thead><tbody>{data.menu.map(d=><tr key={d.id}><td>{d.name}</td><td>{d.category}</td><td>{czk(d.price)}</td><td><button className="button secondary compact" onClick={()=>void action('stock',{id:d.id,stock:!d.stock})}>{d.stock?'Skladem':'Vyprodáno'}</button></td><td><button className="button secondary compact" onClick={()=>setEdit(d.id)}>Upravit</button></td></tr>)}</tbody></table></div></>}
  {edit&&!simple&&<OpsDrawer label="Upravit nápoj" onClose={()=>setEdit(undefined)}><h2>{draft?'Upravit nápoj':'Přidat nápoj'}</h2><form key={edit} onSubmit={saveDrink}><label>Název<input name="name" defaultValue={draft?.name} required/></label><label>Anglický popis<input name="en" defaultValue={draft?.en}/></label>{!demo&&<label>Fotografie nápoje<input type="file" name="photo" accept="image/png,image/jpeg,image/webp"/></label>}<label>Kategorie<select name="category" defaultValue={draft?.category}>{categories.map(c=><option key={c}>{c}</option>)}</select></label><label>Cena v Kč<input name="price" type="number" step=".01" min="1" defaultValue={draft?draft.price/100:undefined} required/></label>{<label>Náklad na porci v Kč bez DPH<input name="unitCost" type="number" step=".01" min="0" defaultValue={draft?.unitCost===undefined?undefined:draft.unitCost/100}/></label>}<label>Objem v ml<input name="ml" type="number" min="1" defaultValue={draft?.ml??200} required/></label><label>Doba přípravy v sekundách<input name="seconds" type="number" min="1" defaultValue={draft?.seconds??60} required/></label><label>DPH<select name="vat" defaultValue={draft?.vat??21}><option>21</option><option>12</option></select></label><label>Alergeny 1–14<input name="allergens" defaultValue={draft?.allergens.join(',')}/></label><label className="row"><input type="checkbox" name="alcohol" defaultChecked={draft?.alcohol}/> Alkohol 18+</label>{data.preparation&&<label>Postup pro obsluhu<textarea name="preparation" rows={4} maxLength={preparationGuideMaxLength} defaultValue={draft&&Object.hasOwn(data.preparation.recipes,draft.id)?data.preparation.recipes[draft.id]:undefined}/></label>}<button className="button primary" disabled={busy}>Uložit</button></form></OpsDrawer>}
  {tab==='Tým'&&pilot&&<PilotTeam/>}
  {tab==='Tým'&&!pilot&&simple&&<div className="public-team-access">
   <section className="panel"><VenueAccessOverview pilot={false} venue={data.venueSlug??defaultBetaVenue}/></section>
   <BetaShift action={action} busy={busy} venue={data.venueSlug??defaultBetaVenue} noPayment={data.settings.noPayment===true} staffOnly/>
  </div>}
  {tab==='Tým'&&!pilot&&<details className="bar-workspace-detail team-directory" open={!simple||undefined}>
   <summary>Evidence zaměstnanců <ChevronDown size={16} aria-hidden="true"/></summary>
   {simple&&<small>Evidence slouží k přehledu týmu. Přístup k baru se uděluje pozvánkou.</small>}
   <div className="dashboardGrid"><section className="panel formGrid"><h3>Zaměstnanci</h3>{data.staff.map((s,i)=><div key={i} className="row spread"><span>{s.name}</span><span>{s.role}</span></div>)}</section><form className="panel formGrid" onSubmit={e=>void submit(e,'staff',f=>({name:f.get('name'),role:f.get('role')}))}><h3>Přidat člena týmu</h3><label>{demo?'Jméno':'ID uživatele Supabase'}<input name="name" required/></label><label>Role<select name="role">{['Majitel','Manažer','Hlavní barman','Barman'].map(r=><option key={r}>{r}</option>)}</select></label><button className="button primary" disabled={busy}>Přidat</button></form></div>
  </details>}
  {tab==='Slevy'&&<div className="dashboardGrid"><form className="panel formGrid" onSubmit={e=>void submit(e,'promo',f=>({code:String(f.get('code')).toUpperCase(),percent:Number(f.get('percent'))}))}><h3>Slevové kódy</h3>{data.promos.map(p=><div key={p.code} className="row spread"><span>{p.code}</span><span>{p.percent} %</span></div>)}<label>Kód<input name="code" required/></label><label>Sleva v %<input type="number" min="1" max="100" name="percent" required/></label><button className="button primary" disabled={busy}>Uložit kód</button></form><form className="panel formGrid" onSubmit={e=>demo&&!pilot?void submit(e,'settings',f=>({...data.settings,happy:Number(f.get('happy')),happyStart:f.get('start'),happyEnd:f.get('end')})):void submit(e,'venue-settings',f=>({...branding,happy:Number(f.get('happy')),start:f.get('start'),end:f.get('end')}))}><h3>Happy Hours</h3><label>Sleva v %<input type="number" min="0" max="100" name="happy" defaultValue={data.settings.happy}/></label><label>Začátek<input type="time" name="start" defaultValue={data.settings.happyStart}/></label><label>Konec<input type="time" name="end" defaultValue={data.settings.happyEnd}/></label><button className="button primary" disabled={busy}>Uložit čas</button></form></div>}
  {tab==='QR kódy'&&<section className="panel formGrid"><h3>QR kód pro vstup, stůl nebo bar</h3>{qrForm}</section>}
  {tab==='Podniky a tarify'&&<form className="panel formGrid" onSubmit={e=>void submit(e,'settings',f=>({...data.settings,plan:f.get('plan'),price:Number(f.get('price')),fee:Math.round(Number(f.get('fee'))*100),fixed:amountNumber(f.get('fixed')),trial:f.get('trial')?new Date(String(f.get('trial'))).toISOString():undefined,active:f.has('active')}))}><h3>{data.venueName??venueName}</h3><label>Tarif<select name="plan" defaultValue={data.settings.plan}>{['Starter','Pro','Enterprise'].map(p=><option key={p}>{p}</option>)}</select></label><label>Měsíční paušál v Kč<input type="number" name="price" required min={0} defaultValue={data.settings.price}/></label><label>Provize v %<input type="number" name="fee" required step=".01" min={0} max={100} defaultValue={data.settings.fee/100}/></label>{<><label>Fixní provize v Kč<input type="number" step=".01" min={0} name="fixed" defaultValue={(data.settings.fixed??0)/100}/></label>{!demo&&<label>Konec zkušebního období<input type="datetime-local" name="trial" defaultValue={data.settings.trial?.slice(0,16)}/></label>}</>}<label className="row"><input type="checkbox" name="active" defaultChecked={data.settings.active}/> Aktivní podnik</label><button className="button primary" disabled={busy}>Uložit podmínky</button></form>}
  {tab==='Fakturace'&&<section className="panel formGrid"><h3>Stripe Connect a Billing</h3><button className="button primary" onClick={()=>void bill('connect')}>Nastavit příjem plateb</button><button className="button secondary" onClick={()=>void bill('subscribe')}>Založit předplatné</button><button className="button secondary" onClick={()=>void bill('portal')}>Otevřít portál fakturace</button></section>}
  {tab==='Bary'&&<div className="dashboardGrid">{data.bars.map(b=><form key={b.id} className="panel formGrid" onSubmit={e=>void submit(e,'bar-settings',f=>({id:b.id,staff:Number(f.get('staff')),limit:Number(f.get('limit')),hourly:f.get('hourly')?Number(f.get('hourly')):null,opens:f.get('opens')||null,closes:f.get('closes')||null}))}><h3>{b.name}</h3>
    <label>Barmanů na směně<input type="number" name="staff" min={1} max={200} defaultValue={b.staff} required/></label>
    <label>Limit čekání v minutách<input type="number" name="limit" min={1} max={300} defaultValue={b.limit} required/></label>
    <label>Limit objednávek za hodinu<input type="number" name="hourly" min={1} max={10000} defaultValue={b.hourly??''} placeholder="Bez omezení"/></label>
    <div className="row"><label>Otevírá<input type="time" name="opens" defaultValue={b.opens??''}/></label><label>Zavírá<input type="time" name="closes" defaultValue={b.closes??''}/></label></div>
    <small>Časy jsou v pásmu Europe/Prague. Prázdné časy znamenají příjem objednávek celý den.</small>
    <button className="button primary compact" disabled={busy}>Uložit kapacitu</button></form>)}
    <form className="panel formGrid" onSubmit={e=>void submit(e,'create-bar',f=>({name:f.get('name'),staff:Number(f.get('staff')),limit:Number(f.get('limit'))}))}><h3>Přidat bar</h3><label>Název baru<input name="name" required/></label><label>Barmanů na směně<input type="number" name="staff" min={1} defaultValue={1} required/></label><label>Limit čekání v minutách<input type="number" name="limit" min={1} defaultValue={18} required/></label><button className="button primary" disabled={busy}>Přidat bar</button></form></div>}

  {tab==='Nastavení'&&data.preparation&&<section className="panel formGrid preparation-settings">
    <h3>Postupy přípravy</h3>
    <label className="row"><input type="checkbox" role="switch" checked={data.preparation.enabled} disabled={busy} onChange={async event=>{
     const enabled=event.target.checked
     if(await action('preparation-settings',{enabled}))setNotice(enabled?'Postupy přípravy jsou pro obsluhu zapnuté.':'Postupy přípravy jsou pro obsluhu vypnuté.')
    }}/> Zobrazovat postupy obsluze</label>
    <p>Obsluha otevře postup přímo u objednávky na baru. Upravíte ho v detailu produktu.</p>
    <button className="button secondary compact" type="button" onClick={()=>chooseTab('Nápojový lístek')}>Upravit produkty</button>
  </section>}
  {tab==='Nastavení'&&branding&&<form className="panel formGrid" onSubmit={saveVenue}><h3>Značka a fakturační údaje</h3>{branding.logo&&<img src={branding.logo} alt="Logo podniku" width="70" height="70"/>}{demo?<label>Název podniku<input name="name" required defaultValue={branding.name??data.venueName}/></label>:<label>Logo do 2 MB<input type="file" name="logo" accept="image/png,image/jpeg,image/webp"/></label>}<label>Akcentní barva<input name="accent" type="color" defaultValue={branding.accent}/></label><label>IČO<input name="ico" pattern="[0-9]{8}" defaultValue={branding.ico}/></label><label>DIČ<input name="dic" maxLength={20} defaultValue={branding.dic}/></label><label className="row"><input type="checkbox" name="vat" defaultChecked={branding.vat}/> Plátce DPH</label><button className="button primary" disabled={busy}>Uložit nastavení</button></form>}
  {tab==='Akce'&&<div className="dashboardGrid"><section className="panel formGrid"><h3>Akce podniku</h3>{data.schedule?.map(e=><div className="row spread" key={e.id}><span>{e.name}</span><small>{localDate(Date.parse(e.starts_at))}{e.ends_at?' – '+localDate(Date.parse(e.ends_at)):''}</small></div>)}{!data.schedule?.length&&<p>Zatím bez naplánovaných akcí.</p>}</section><form className="panel formGrid" onSubmit={e=>void submit(e,'venue-event',f=>({name:f.get('name'),from:new Date(String(f.get('from'))).toISOString(),until:f.get('until')?new Date(String(f.get('until'))).toISOString():null}))}><h3>Přidat akci</h3><label>Název<input name="name" required maxLength={100}/></label><label>Začátek<input type="datetime-local" name="from" required/></label><label>Konec<input type="datetime-local" name="until"/></label><button className="button primary" disabled={busy}>Přidat akci</button></form></div>}
  {tab==='Testovací směna'&&<BetaShift action={action} busy={busy} venue={data.venueSlug??defaultBetaVenue} noPayment={data.settings.noPayment===true}/>}
  {tab==='Poptávky'&&<section className="panel formGrid"><h3>Testovací poptávky</h3>{data.leads?.length?data.leads.map((lead,i)=><div className="panel formGrid" key={i}><div className="row spread"><strong>{lead.venue}</strong><small>{localDate(lead.at)}</small></div><p>{lead.name} · {lead.email}</p><p>{lead.message||lead.kind}</p></div>):<p>Zatím nebyl odeslán žádný testovací formulář.</p>}</section>}
  {tab==='Integrace'&&data.venueId&&<PartnerKeys key={data.venueId} venue={data.venueId} enterprise={data.settings.plan==='Enterprise'&&data.settings.active}/>}
  {tab==='Globální ceník'&&<Platform days={days} tab="plans" venues={data.venues??[]}/>}
  {tab==='Podpora a nabídky'&&<Platform days={days} tab="records" venues={data.venues??[]}/>}
  {tab==='Všechny transakce'&&<PlatformTransactions key={days} days={days} venues={data.venues??[]}/>}
  {tab==='Affiliate'&&<Affiliates/>}
  {tab==='Audit'&&<section className="panel formGrid"><h3>Auditní události</h3>{data.audit.length?data.audit.map((a,i)=><div className="row spread" key={i}><span>{a.text}</span><small>{localDate(a.at)}</small></div>):<p>Zatím nebyly zaznamenány žádné změny.</p>}</section>}
  {tab==='Transakce'&&<><button className="button secondary" onClick={()=>downloadCsv('noqueue-transakce.csv',transactionRows())}><ArrowDownToLine size={16}/> Export CSV</button> <button className="button secondary" onClick={async()=>{const {workbook}=await import('@/lib/xlsx');download('noqueue-transakce.xlsx',new Blob([workbook(transactionRows())],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))}}><ArrowDownToLine size={16}/> Export XLSX</button><div className="dataTable"><table><thead><tr><th>Kód</th><th>Datum</th><th>Stav</th><th>Celkem</th><th>Provize</th><th>Poplatek brány</th><th>Vráceno</th><th/></tr></thead><tbody>{paid.map(o=><tr key={o.id}><td>#{o.code}</td><td>{localDate(o.created)}</td><td>{orderStatusLabel(o)}</td><td>{czk(o.total)}</td><td>{czk(o.fee)}</td><td>{o.gatewayFee===undefined?'—':new Intl.NumberFormat('cs-CZ',{style:'currency',currency:o.gatewayCurrency??'CZK'}).format(o.gatewayFee/100)}</td><td>{czk(o.refund??0)}</td><td>{o.status!=='refunded'&&<button className="button secondary compact" onClick={()=>setRefund(o)}>Refundovat</button>}</td></tr>)}</tbody></table></div></>}
  </div>
  {refund&&<OpsDrawer label="Refundace" onClose={()=>setRefund(undefined)}><h2>{demo?'Ukázková refundace':'Refundace'} #{refund.code}</h2>{demo&&<p>Simulace pouze změní stav objednávky. <Link href="/vraceni-plateb">Podmínky refundace</Link></p>}<form onSubmit={async e=>{if(await submit(e,'refund',f=>({id:refund.id,value:amountNumber(f.get('value'))})))setRefund(undefined)}}><label>Vrátit v Kč<input type="number" step=".01" name="value" defaultValue={(refund.total-(refund.refund??0))/100} min=".01" max={(refund.total-(refund.refund??0))/100} required/></label><button className="button primary" disabled={busy}>{demo?'Simulovat refundaci':'Potvrdit refundaci'}</button></form></OpsDrawer>}
  </main>
}
