'use client'
import {useEffect,useState} from 'react'
import {stages,statusLabel,type Stage} from '@/lib/domain'
type Order={id:string;code:string;status:Stage;venue_id:string;currency:string;total:number;fee:number;gateway_fee:number|null;gateway_currency:string|null;refunded:number;created_at:string}
const amount=(value:number,currency:string)=>new Intl.NumberFormat('cs-CZ',{style:'currency',currency}).format(value/100)
const date=new Intl.DateTimeFormat('cs-CZ',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Prague'})
export function PlatformTransactions({days,venues}:{days:number;venues:{id:string;name:string}[]}){
 const [state,setState]=useState<{data:Order[];more:boolean}>(),[page,setPage]=useState(1),[venue,setVenue]=useState(''),[status,setStatus]=useState(''),[error,setError]=useState(false)
 useEffect(()=>{
  const controller=new AbortController()
  const query=new URLSearchParams({days:String(days),page:String(page)})
  if(venue)query.set('venue',venue)
  if(status)query.set('status',status)
  fetch('/api/platform/transactions?'+query,{signal:controller.signal}).then(async res=>{
   if(!res.ok)throw new Error()
   setState(await res.json());setError(false)
  }).catch(()=>{if(!controller.signal.aborted)setError(true)})
  return ()=>controller.abort()
 },[days,page,venue,status])
 return <section className="panel formGrid"><h3>Transakce platformy</h3>
  <div className="row"><label>Podnik<select value={venue} onChange={e=>{setVenue(e.target.value);setPage(1)}}><option value="">Všechny</option>{venues.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
  <label>Stav<select value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">Všechny</option>{stages.map(s=><option key={s} value={s}>{statusLabel[s]}</option>)}</select></label></div>
  {error?<p role="status">Transakce se nepodařilo načíst.</p>:state?<>{state.data.length===0?<p>Žádné transakce v tomto výběru.</p>:<div className="dataTable"><table>
   <thead><tr><th>Objednávka</th><th>Podnik</th><th>Datum</th><th>Stav</th><th>Celkem</th><th>Provize</th><th>Poplatek brány</th><th>Vráceno</th></tr></thead>
   <tbody>{state.data.map(o=><tr key={o.id}><td>#{o.code}</td><td>{venues.find(v=>v.id===o.venue_id)?.name}</td><td>{date.format(Date.parse(o.created_at))}</td><td>{statusLabel[o.status]}</td><td>{amount(o.total,o.currency)}</td><td>{amount(o.fee,o.currency)}</td><td>{o.gateway_fee===null?'—':amount(o.gateway_fee,o.gateway_currency??o.currency)}</td><td>{amount(o.refunded,o.currency)}</td></tr>)}</tbody>
  </table></div>}
  <div className="row spread"><button className="button secondary compact" disabled={page<=1} onClick={()=>setPage(n=>n-1)}>Předchozí</button><small>Strana {page}</small><button className="button secondary compact" disabled={!state.more} onClick={()=>setPage(n=>n+1)}>Další</button></div></>:<p>Načítám transakce…</p>}
 </section>
}
