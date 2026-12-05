'use client'
import {useEffect,useState} from 'react'
import {History,RotateCcw} from 'lucide-react'
type PastOrder={id:string;code:string;status:string;created_at:string;order_items:{drink_id:string;quantity:number}[]}
export function CustomerHistory({slug,current,english,onRepeat,onOpen}:{slug:string;current:string;english:boolean;onRepeat:(items:Record<string,number>)=>void;onOpen:(id:string)=>void}){
 const [show,setShow]=useState(false),[orders,setOrders]=useState<PastOrder[]>([]),[error,setError]=useState('')
 useEffect(()=>{
  if(!show)return
  const controller=new AbortController()
  fetch('/api/orders?slug='+encodeURIComponent(slug),{signal:controller.signal,cache:'no-store'}).then(async response=>{
   if(!response.ok)throw new Error()
   const data=await response.json()
   setOrders(data.orders)
   setError('')
  }).catch(()=>{if(!controller.signal.aborted)setError(english?'Order history could not be loaded.':'Historii se nepodařilo načíst.')})
  return ()=>controller.abort()
 },[show,slug,current,english])
 return <div className="formGrid"><button className="button secondary compact" aria-expanded={show} onClick={()=>setShow(!show)}><History size={15}/> {english?'Order history':'Historie objednávek'}</button>
 {show&&<div className="panel formGrid">{error&&<p role="status">{error}</p>}{!orders.length&&!error&&<p>{english?'No paid orders yet.':'Zatím zde nemáte zaplacenou objednávku.'}</p>}{orders.map(order=><div key={order.id} className="row spread">
  <button className="button secondary compact" onClick={()=>onOpen(order.id)}>#{order.code} · {new Intl.DateTimeFormat(english?'en-GB':'cs-CZ',{timeZone:'Europe/Prague',dateStyle:'short'}).format(Date.parse(order.created_at))}</button>
  <button className="button secondary compact" onClick={()=>onRepeat(Object.fromEntries(order.order_items.map(i=>[i.drink_id,i.quantity])))}><RotateCcw size={14}/> {english?'Order again':'Objednat znovu'}</button>
 </div>)}</div>}</div>
}
