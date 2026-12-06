import {useState} from 'react'
import {LayoutGroup,motion,useReducedMotion} from 'framer-motion'
import {Check,ChevronDown,ClipboardList,TriangleAlert,UserRound} from 'lucide-react'
import {orderPaidAt,type Bar,type Order,type Stage} from '../lib/domain'
import {barQueueSection,barQueueSections,type BarAssignment,type DeliveredTicket,type OrderEta} from '../lib/bar-queue'
import {OrderProgress} from './order-progress'
import {OrderSignal,revealEase} from './visual-motion'

type Ticket=Pick<Order,'id'|'status'|'code'|'barId'|'vip'|'note'|'items'|'readyAt'|'paidAt'|'created'|'noPayment'|'issue'>&{issueCanResolve?:boolean;estimate?:OrderEta;assignment?:BarAssignment}
export type IssueStep='claim'|'handoff'|'resolve'|'cancel'
const labels:Partial<Record<Stage,string>>={paid:'Přijmout objednávku',accepted:'Začít přípravu',preparing:'Označit jako hotové',ready:'Ověřit a vydat'}
const paidTime=new Intl.DateTimeFormat('cs-CZ',{timeZone:'Europe/Prague',hour:'2-digit',minute:'2-digit'})
const servedTime=new Intl.DateTimeFormat('cs-CZ',{timeZone:'Europe/Prague',dateStyle:'short',timeStyle:'medium'})
const historyPageSize=20
type QueueFilter='all'|'mine'|'next'|'delivered'|(typeof barQueueSections)[number]['id']

export function BarBoard<T extends Ticket>({orders,delivered,bars,recipes,busy,serverTime,onAdvance,onClaim,onRelease,onIssue,connected=true,compact=false}:{orders:T[];delivered:DeliveredTicket[];bars:Bar[];recipes?:Record<string,string>;busy:boolean;serverTime?:number;onAdvance:(order:T)=>void;onClaim?:(order:T)=>void;onRelease?:(order:T)=>void;onIssue?:(order:T,step:IssueStep,reason?:string)=>Promise<boolean>;connected?:boolean;compact?:boolean}){
 const reduced=useReducedMotion()
 const [filter,setFilter]=useState<QueueFilter>('all')
 const [historyLimit,setHistoryLimit]=useState(historyPageSize)
 const issues=orders.filter(order=>order.issue?.status==='open').sort((a,b)=>a.created-b.created)
 const sections=barQueueSections.map(section=>{
  const tickets=orders.filter(order=>order.issue?.status!=='open'&&barQueueSection(order.status)===section.id)
  if(section.id==='prep')tickets.sort((a,b)=>Number(!!b.assignment?.mine)-Number(!!a.assignment?.mine))
  return {...section,orders:tickets}
 })
 const [prep,newOrders,pickup]=sections
 const laneOrder=[pickup,prep,newOrders]
 const mine=orders.filter(order=>order.assignment?.mine&&order.status!=='ready')
 const next=prep.orders.find(order=>!order.assignment)??newOrders.orders.find(order=>!order.assignment)
 const filters=[{id:'all',label:'Vše',count:orders.length},...laneOrder.map(section=>({id:section.id,label:section.label,count:section.orders.length})),{id:'delivered',label:'Vydané',count:delivered.length}] as const
 const visibleIssues=filter==='all'?issues:filter==='mine'?issues.filter(order=>order.assignment?.mine):[]
 const shown=filter==='mine'?laneOrder.map(section=>({...section,orders:section.orders.filter(order=>mine.includes(order))})).filter(section=>section.orders.length)
  :filter==='next'?laneOrder.filter(section=>next&&section.id===barQueueSection(next.status)).map(section=>({...section,orders:next?[next]:[]}))
  :filter==='all'?laneOrder.filter(section=>!compact||section.orders.length):laneOrder.filter(section=>section.id===filter)
 return <section className="bar-board" aria-label="Fronta objednávek">
  <div className="bar-board-filters" role="group" aria-label="Stav objednávek">{filters.map(({id,label,count})=><button type="button" aria-pressed={filter===id} key={id} onClick={()=>setFilter(id)}>
   <span>{label}</span><strong className="motion-value" key={count}>{count}</strong>
  </button>)}</div>
  {onClaim&&filter!=='delivered'&&<div className="bar-priorities" aria-label="Rychlý výběr objednávek" role="group">
   <button type="button" aria-pressed={filter==='mine'} aria-label="Moje rozpracované objednávky" onClick={()=>setFilter(filter==='mine'?'all':'mine')}><UserRound size={15} aria-hidden="true"/><span>Moje</span><strong>{mine.length}</strong></button>
   <button type="button" aria-pressed={filter==='next'} onClick={()=>setFilter(filter==='next'?'all':'next')}><span>Další na řadě</span>{next&&<strong>#{next.code}</strong>}</button>
  </div>}
  {visibleIssues.length>0&&<section className="bar-board-stage bar-issue-lane" aria-labelledby="bar-issue-title">
   <header className="bar-board-stage-heading"><h2 id="bar-issue-title"><TriangleAlert size={18} aria-hidden="true"/> K dořešení</h2><strong>{visibleIssues.length}</strong></header>
   <div className="bar-board-list">{visibleIssues.map(order=><IssueTicket key={order.id} order={order} bar={bars.find(bar=>bar.id===order.barId)?.name}
    busy={busy} connected={connected} onIssue={onIssue}/>)}</div>
  </section>}
  {filter==='delivered'&&<section className="bar-board-stage" data-stage="delivered" aria-labelledby="bar-delivered-title">
   <header className="bar-board-stage-heading"><div><h2 id="bar-delivered-title">Vydané objednávky</h2></div><strong>{delivered.length}</strong></header>
   {!delivered.length&&<p className="bar-board-empty"><ClipboardList size={17} aria-hidden="true"/> Zatím žádné vydané objednávky</p>}
   <div className="bar-delivered-list">{delivered.slice(0,historyLimit).map(order=><article className="panel bar-ticket" key={order.id}>
    <header className="bar-ticket-heading"><div><h3>#{order.code}</h3><p>{bars.find(bar=>bar.id===order.barId)?.name}</p></div><OrderSignal status="completed">Vydáno</OrderSignal></header>
    <ul className="bar-ticket-items">{order.items.map(line=><li key={line.drinkId}><strong>{line.quantity}×</strong><span>{line.name}</span></li>)}</ul>
    <div className="bar-ticket-meta"><span>{servedTime.format(order.completedAt)}</span>{order.servedBy&&<span>Vydal/a {order.servedBy}</span>}</div>
   </article>)}</div>
   {historyLimit<delivered.length&&<button type="button" className="button secondary compact" onClick={()=>setHistoryLimit(limit=>limit+historyPageSize)}>Načíst další</button>}
  </section>}
  {filter!=='delivered'&&
  <LayoutGroup id="bar-queue">
   {!shown.length&&!visibleIssues.length&&<p className="ops-list-empty"><ClipboardList size={18} aria-hidden="true"/>{filter==='next'?'Žádná objednávka k převzetí':filter==='mine'?'Nemáte přiřazené objednávky':'Fronta je prázdná'}</p>}
   {shown.length>0&&<div className="bar-board-grid" data-filter={filter}>{shown.map(section=><section className="bar-board-stage" key={section.id} data-stage={section.id} aria-labelledby={'bar-stage-'+section.id}>
    <header className="bar-board-stage-heading"><h2 id={'bar-stage-'+section.id}>{section.label}</h2><strong>{section.orders.length}</strong></header>
    <div className="bar-board-list">
     {!section.orders.length&&<p className="bar-board-empty"><ClipboardList size={17} aria-hidden="true"/> Žádné objednávky</p>}
     {section.orders.map(order=>{
      const needsClaim=section.id==='prep'&&onClaim&&!order.assignment
      const assignedElsewhere=section.id!=='pickup'&&order.assignment&&!order.assignment.mine
      const bar=bars.find(bar=>bar.id===order.barId)
      const guides=section.id==='pickup'||!recipes?[]:order.items.flatMap(({drink})=>Object.hasOwn(recipes,drink.id)?[{id:drink.id,name:drink.name,text:recipes[drink.id]}]:[])
      return <motion.article className="panel bar-ticket" key={order.id}
      layout={reduced?false:'position'} layoutId={reduced?undefined:'bar-ticket-'+order.id}
      initial={reduced?false:{opacity:.4,y:12}} animate={{opacity:1,y:0}} transition={{duration:.26,ease:revealEase}}>
      <OrderProgress order={order} bar={bar?.name} staff showStatus={section.id==='prep'} connected={connected} serverTime={serverTime}/>
      {order.assignment&&<p className="bar-ticket-assignment" data-mine={order.assignment.mine}><UserRound size={15} aria-hidden="true"/>{section.id==='pickup'?`Připravil/a ${order.assignment.name}`:order.assignment.mine?'Připravujete vy':`Připravuje ${order.assignment.name}`}</p>}
      <ul className="bar-ticket-items">{order.items.map(line=><li key={line.drink.id} className={line.done&&section.id!=='pickup'?'done':''}>
       <strong>{line.quantity}×</strong><span>{line.drink.name}</span>{line.done&&section.id!=='pickup'&&<Check size={16} aria-label="Hotovo"/>}
      </li>)}</ul>
      {guides.length>0&&<details className="bar-ticket-recipes">
       <summary>Postup přípravy <ChevronDown size={15} aria-hidden="true"/></summary>
       <dl>{guides.map(guide=><div key={guide.id}><dt>{guide.name}</dt><dd>{guide.text}</dd></div>)}</dl>
      </details>}
      {order.note&&<p className="bar-ticket-note">{order.note}</p>}
      <div className="bar-ticket-meta"><span>{order.noPayment?'Přijato do fronty':'Zaplaceno'} {paidTime.format(orderPaidAt(order))}</span>{order.vip&&<span className="bar-ticket-vip">VIP stůl {order.vip}</span>}{order.items.some(item=>item.drink.alcohol)&&<span>Ověřit věk 18+</span>}</div>
      <div className="bar-ticket-actions">
       {!assignedElsewhere&&<button className="button primary" type="button" disabled={busy} onClick={()=>needsClaim?onClaim(order):onAdvance(order)}>{needsClaim?'Převzít přípravu':labels[order.status]}</button>}
       {order.assignment?.canRelease&&onRelease&&<details className="bar-ticket-handoff">
        <summary>Předání kolegovi <ChevronDown size={14} aria-hidden="true"/></summary>
        <button type="button" className="button secondary compact" disabled={busy} onClick={()=>onRelease(order)}>Uvolnit pro kolegu</button>
       </details>}
      </div>
     </motion.article>})}
    </div>
   </section>)}</div>}
  </LayoutGroup>}
 </section>
}

function IssueTicket<T extends Ticket>({order,bar,busy,connected,onIssue}:{order:T;bar?:string;busy:boolean;connected:boolean;onIssue?:(order:T,step:IssueStep,reason?:string)=>Promise<boolean>}){
 const reduced=useReducedMotion()
 const [cancelling,setCancelling]=useState(false)
 const mine=order.assignment?.mine===true
 const acknowledged=order.issue?.acknowledged===true
 const mayClaim=!order.assignment||(mine&&!acknowledged)
 return <motion.article className="panel bar-ticket bar-issue-ticket" initial={reduced?false:{opacity:.4,y:8}} animate={{opacity:1,y:0}} transition={{duration:.24,ease:revealEase}}>
  <OrderProgress order={order} bar={bar} staff connected={connected}/>
  <ul className="bar-ticket-items">{order.items.map(({drink,quantity,done})=><li key={drink.id} className={done?'done':''}>
   <strong>{quantity}×</strong><span>{drink.name}</span>{done&&<Check size={16} aria-label="Hotovo"/>}
  </li>)}</ul>
  {order.note&&<p className="bar-ticket-note">{order.note}</p>}
  {order.assignment&&<p className="bar-ticket-assignment" data-mine={mine}><UserRound size={15} aria-hidden="true"/>{mine?'Máte přiděleno vy':'Přiděleno · '+order.assignment.name}</p>}
  {onIssue&&<div className="bar-ticket-actions">
   {mayClaim&&<button type="button" className="button primary compact" disabled={busy} onClick={()=>void onIssue(order,'claim')}>Převzít řešení</button>}
   {mine&&acknowledged&&<button type="button" className="button primary compact" disabled={busy||!order.issueCanResolve} onClick={()=>void onIssue(order,'resolve')}>Vyřešeno</button>}
   {order.assignment?.canRelease&&<button type="button" className="button secondary compact" disabled={busy} onClick={()=>void onIssue(order,'handoff')}>Předat kolegovi</button>}
   {mine&&acknowledged&&order.noPayment&&<button type="button" className="button secondary compact pilot-danger" disabled={busy} aria-expanded={cancelling} onClick={()=>setCancelling(!cancelling)}>Zrušit objednávku</button>}
  </div>}
  {mine&&acknowledged&&!order.issueCanResolve&&<small>Objednávka se vrátí do fronty, až obnovíte dostupnost a potvrdíte vyřešení.</small>}
  {mine&&acknowledged&&!order.noPayment&&<small>Simulovanou platbu může vrátit majitel v transakcích.</small>}
  {mine&&acknowledged&&cancelling&&onIssue&&<form className="formGrid" onSubmit={async event=>{
   event.preventDefault()
   const reason=String(new FormData(event.currentTarget).get('reason')??'').trim()
   if(await onIssue(order,'cancel',reason))setCancelling(false)
  }}>
   <label>Důvod zrušení pro hosta<textarea name="reason" required minLength={3} maxLength={200} rows={2}/></label>
   <button className="button secondary compact pilot-danger" disabled={busy}>Potvrdit zrušení</button>
  </form>}
 </motion.article>
}
