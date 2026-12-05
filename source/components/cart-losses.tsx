'use client'
import {useEffect,useState} from 'react'
import {czk} from '@/lib/domain'
type Reconcile={abandoned:number;value:number;cartWait:number;attempts:number;successful:number;failed:number;unpaid:number;cancelled:number;wait:number}
export function CartLosses({venue,since,until}:{venue:string;since:number;until:number}){
 const [data,setData]=useState<Reconcile>(),[error,setError]=useState(false)
 useEffect(()=>{
  const controller=new AbortController()
  const query=new URLSearchParams({venue,since:new Date(since).toISOString(),until:new Date(until).toISOString()})
  fetch('/api/venue-analytics?'+query,{cache:'no-store',signal:controller.signal}).then(async res=>{
   if(!res.ok)throw new Error()
   setData(await res.json());setError(false)
  }).catch(()=>{if(!controller.signal.aborted)setError(true)})
  return ()=>controller.abort()
 },[since,until,venue])
 return <section className="panel formGrid"><h3>Ztracené tržby</h3>{error?<p role="status">Analytika není dostupná.</p>:data?<><div className="row spread"><span>Zahájené / úspěšné platby</span><strong>{data.attempts} / {data.successful}</strong></div><div className="row spread"><span>Selhané pokusy</span><strong>{data.failed}</strong></div><div className="row spread"><span>Nezaplacené / zrušené objednávky</span><strong>{data.unpaid} / {data.cancelled}</strong></div><div className="row spread"><span>Opuštěné košíky po 15 min</span><strong>{data.abandoned} · {czk(data.value)}</strong></div>{data.abandoned>0&&<p>Odhad čekání u opuštěných košíků: {data.cartWait?data.cartWait+' min':'bez dostupného odhadu'}.</p>}{data.unpaid+data.cancelled>0&&<p>Průměrný odhad u nezaplacených nebo zrušených objednávek: {data.wait} min.</p>}</>:<p>Načítám přehled…</p>}</section>
}
