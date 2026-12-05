import {useEffect,useState} from 'react'
import {ChevronDown,Clock3,Play} from 'lucide-react'
import type {Order} from '../lib/domain'
import {pilotBartenders,pilotShiftTotal,type PilotShiftSummary} from '../lib/pilot-shift'
import {betaApi} from '../lib/venues'
import {PilotOrderRow} from './pilot-orders'

type TestOrder=Omit<Order,'session'>&{preparedBy?:string}
const countdown=(ms:number)=>{
 const seconds=Math.max(0,Math.ceil(ms/1000))
 return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`
}

export const pilotShiftStarted='noqueue-pilot-shift-started'

export function usePilotShiftDriver(owner:boolean,venue:string){
 const [connectionError,setConnectionError]=useState(false)
 useEffect(()=>{
  if(!owner)return
  let live=true,timer:ReturnType<typeof setTimeout>|undefined
  const queue=(wait:number,task:()=>void)=>{if(live){clearTimeout(timer);timer=setTimeout(task,wait)}}
  async function tick(){
   if(document.hidden)return
   try{
    const response=await fetch(betaApi('pilot-shift-tick',venue),{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    if(!response.ok)throw new Error('Pilot tick failed')
    const {running}=await response.json()
    if(live)setConnectionError(false)
    if(running)queue(1600,()=>void tick())
    else queue(4000,()=>void check())
   }catch{
    if(live)setConnectionError(true)
    queue(4000,()=>void check())
   }
  }
  async function check(){
   if(document.hidden)return
   try{
    const response=await fetch(betaApi('pilot-shift-status',venue),{cache:'no-store'})
    if(response.ok&&(await response.json()).running){queue(0,()=>void tick());return}
    if(response.ok&&live)setConnectionError(false)
   }catch{}
   queue(4000,()=>void check())
  }
  const start=()=>queue(0,()=>void tick())
  const visibility=()=>{if(!document.hidden)queue(0,()=>void check())}
  window.addEventListener(pilotShiftStarted,start)
  document.addEventListener('visibilitychange',visibility)
  void check()
  return ()=>{live=false;clearTimeout(timer);window.removeEventListener(pilotShiftStarted,start);document.removeEventListener('visibilitychange',visibility)}
 },[owner,venue])
 return connectionError
}

export function PilotShiftPanel({run,orders,barNames,busy,onStart}:{run?:PilotShiftSummary;orders:TestOrder[];barNames:Record<string,string>;busy:boolean;onStart:()=>void}){
 const [now,setNow]=useState(Date.now),[showAll,setShowAll]=useState(false)
 const active=run?.status==='running'
 useEffect(()=>setShowAll(false),[run?.id])
 useEffect(()=>{
  if(!active)return
  const interval=setInterval(()=>setNow(Date.now()),1000)
  return ()=>clearInterval(interval)
 },[active])
 const current=run?orders.filter(order=>order.testRun===run.id).sort((a,b)=>b.updated-a.updated):[]
 const prepared=current.filter(order=>order.status==='accepted'||order.status==='preparing')
 const counts=[['Nové',current.filter(order=>order.status==='paid').length,'new'],['V přípravě',prepared.length,'prep'],['K výdeji',current.filter(order=>order.status==='ready').length,'ready'],['Vydané',current.filter(order=>order.status==='completed').length,'done']] as const
 const issued=counts[3][1]
 const people=pilotBartenders.map(name=>({
  name:name.replace(' (test)',''),
  active:prepared.filter(order=>order.preparedBy===name).length,
  issued:current.filter(order=>order.servedBy===name).length
 }))
 const activity=current.length>0&&<div className="pilot-shift-feed">
  <div className="pilot-shift-feed-head"><h3>Objednávky testu</h3>{current.length>4&&<button type="button" onClick={()=>setShowAll(!showAll)}>{showAll?'Méně':'Zobrazit vše'}</button>}</div>
  <div className="pilot-order-stack">{current.slice(0,showAll?current.length:4).map(order=><PilotOrderRow key={order.id} order={order} bar={barNames[order.barId]} compact/>)}</div>
 </div>
 const restart=<button className="button secondary compact" disabled={busy} onClick={onStart}><Play size={15}/> Spustit 10minutový test</button>
 if(!active)return <section className="pilot-shift pilot-shift-idle" aria-label="Živý test směny">
  {run?<details className="pilot-shift-result">
   <summary><strong>Test směny</strong><span>Výsledky</span><ChevronDown size={16}/></summary>
   <div className="pilot-shift-result-body">
    <p>{issued} z {pilotShiftTotal} objednávek vydáno</p>
    <p>{people.map(person=>`${person.name} ${person.issued}`).join(' · ')}</p>
    {run.blocked>0&&<p role="status">Nedokončené objednávky {run.blocked}.</p>}
    {restart}
    {activity}
   </div>
  </details>:<div className="pilot-shift-start"><strong>Test směny</strong>{restart}</div>}
 </section>
 return <section className="pilot-shift" aria-label="Živý test směny">
  <div className="pilot-shift-console">
   <div className="pilot-shift-heading"><h2>Živý test směny</h2><div className="pilot-shift-clock"><Clock3 size={15}/><strong role="timer">{countdown(run.endsAt-Math.max(now,run.startedAt))}</strong></div></div>
   <div className="pilot-shift-counts">{counts.map(([label,count,state])=><div key={label} data-state={state}><span>{label}</span><strong className="motion-value" key={count}>{count}</strong></div>)}</div>
   <div className="pilot-shift-progress"><div role="progressbar" aria-label="Vydané objednávky" aria-valuenow={issued} aria-valuemax={pilotShiftTotal}><span style={{width:100*issued/pilotShiftTotal+'%'}}/></div><span>{issued} / {pilotShiftTotal}</span></div>
   <div className="pilot-shift-staff">{people.map(person=><div key={person.name}><strong>{person.name}</strong><small>{person.active?`${person.active} v přípravě · `:''}{person.issued} vydáno</small></div>)}</div>
   <p className="pilot-shift-hint" role="status">Nechte stránku otevřenou, dokud test nedoběhne.</p>
   {run.blocked>0&&<p className="notice">Nedokončené objednávky {run.blocked}.</p>}
  </div>
  {activity}
 </section>
}
