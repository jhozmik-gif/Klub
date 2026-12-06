import {useState} from 'react'
import {ChevronDown,ReceiptText,Search} from 'lucide-react'
import {czk,isActive,orderStatusLabel,type Order} from '../lib/domain'
import {isPastOrderEstimate,type OrderEta} from '../lib/bar-queue'
import {OrderSignal} from './visual-motion'

type PilotOrder=Omit<Order,'session'>&{preparedBy?:string;issueHandler?:string;estimate?:OrderEta}
export type PilotOrderFilter='all'|'active'|'late'|'issue'
const date=new Intl.DateTimeFormat('cs-CZ',{timeZone:'Europe/Prague',dateStyle:'short',timeStyle:'short'})
const time=new Intl.DateTimeFormat('cs-CZ',{timeZone:'Europe/Prague',timeStyle:'medium'})

export function PilotOrderRow({order,bar,compact=false,overdue=false}:{order:PilotOrder;bar?:string;compact?:boolean;overdue?:boolean}){
 const times=[['Přijata',order.created],['Zahájena',order.prepProgressAt],['Hotová',order.readyAt],['Vydána',order.completedAt]] as const
 return <details className="pilot-order-row">
  <summary>
   <span className="pilot-order-title"><strong>#{order.code}</strong><small>{[bar,compact?undefined:date.format(order.created),order.testRun?'Test':undefined].filter(Boolean).join(' · ')}</small></span>
   <span className="pilot-order-content"><strong>{order.items.map(({drink,quantity})=>`${quantity}× ${drink.name}`).join(', ')}</strong></span>
   <OrderSignal status={order.issue?.status==='open'?'issue':overdue?'late':order.status}>{overdue?'Po termínu':orderStatusLabel(order)}</OrderSignal>
   <ChevronDown className="pilot-order-chevron" size={16} aria-hidden="true"/>
  </summary>
  <div className="pilot-order-detail">
   <ul className="pilot-order-items">{order.items.map(({drink,quantity})=><li key={drink.id}><strong>{quantity}×</strong> {drink.name}</li>)}</ul>
   <dl>{times.flatMap(([label,value])=>value===undefined?[]:[<div key={label}><dt>{label}</dt><dd>{time.format(value)}</dd></div>])}</dl>
   <div className="pilot-order-extra">
    {order.preparedBy&&<p>Příprava <strong>{order.preparedBy.replace(' (test)','')}</strong></p>}
    {order.servedBy&&<p>Výdej <strong>{order.servedBy.replace(' (test)','')}</strong></p>}
    {!compact&&<p>Úhrada <strong>{order.noPayment?'Bez platby':czk(order.total-(order.refund??0))}</strong></p>}
    {order.issue?.status==='open'&&order.issueHandler&&<p>Řeší <strong>{order.issueHandler}</strong></p>}
    {order.issue&&<p>{order.issue.reason??order.issue.drinks.join(', ')}</p>}
    {order.note&&!order.testRun&&<p>{order.note}</p>}
   </div>
  </div>
 </details>
}

export function PilotOrders({orders,barNames,initialFilter='all',serverTime=Date.now()}:{orders:PilotOrder[];barNames:Record<string,string>;initialFilter?:PilotOrderFilter;serverTime?:number}){
 const [filter,setFilter]=useState<PilotOrderFilter|'completed'>(initialFilter),[search,setSearch]=useState(''),[limit,setLimit]=useState(25),[withTests,setWithTests]=useState(false)
 const query=search.trim().replace(/^#/,'').toLowerCase()
 const visible=orders.filter(order=>{
  const matches=filter==='all'||(filter==='completed'&&order.status==='completed')
   ||(filter==='issue'&&order.issue?.status==='open')||(filter==='late'&&isPastOrderEstimate(order,serverTime))||(filter==='active'&&isActive({...order,session:''}))
  return matches&&(withTests||!order.testRun)&&(!query||[order.code,barNames[order.barId],...order.items.map(item=>item.drink.name)].some(value=>value?.toLowerCase().includes(query)))
 }).sort((a,b)=>b.created-a.created)
 return <section className="pilot-order-section" aria-label="Objednávky podniku">
  <div className="pilot-order-tools"><label className="search"><Search size={17}/><input aria-label="Vyhledat objednávku" placeholder="Kód, nápoj nebo bar" value={search} onChange={event=>{setSearch(event.target.value);setLimit(25)}}/></label>
   <div className="pilot-segment" aria-label="Stav objednávky">{([['all','Vše'],['active','Aktivní'],['issue','K dořešení'],['late','Po termínu'],['completed','Vydané']] as const).map(([id,label])=><button type="button" aria-pressed={filter===id} key={id} onClick={()=>{setFilter(id);setLimit(25)}}>{label}</button>)}</div>
  </div>
  {orders.some(order=>order.testRun)&&<label className="row pilot-order-test-filter"><input type="checkbox" checked={withTests} onChange={event=>{setWithTests(event.target.checked);setLimit(25)}}/> Zobrazit i testovací objednávky</label>}
  {visible.length?<div className="pilot-order-stack">{visible.slice(0,limit).map(order=><PilotOrderRow key={order.id} order={order} bar={barNames[order.barId]} overdue={isPastOrderEstimate(order,serverTime)}/>)}</div>:<div className="pilot-empty"><ReceiptText size={23}/><p>{query?'Žádná odpovídající objednávka.':'Zatím žádné objednávky.'}</p></div>}
  {visible.length>limit&&<button className="button secondary compact" onClick={()=>setLimit(limit+25)}>Zobrazit další</button>}
 </section>
}
