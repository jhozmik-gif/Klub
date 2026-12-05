'use client'
import {useEffect,useState,type FormEvent} from 'react'
import {Copy,KeyRound,Plus,Trash2} from 'lucide-react'
type Key={id:string;label:string;code_prefix:string;created_at:string;revoked_at:string|null}

export function PartnerKeys({venue,enterprise}:{venue:string;enterprise:boolean}){
 const url='/api/partner-keys?venue='+encodeURIComponent(venue)
 const [keys,setKeys]=useState<Key[]>([]),[label,setLabel]=useState(''),[token,setToken]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0)
 useEffect(()=>{
  const request=new AbortController()
  fetch(url,{signal:request.signal}).then(async res=>{
   const body=await res.json()
   if(res.ok)setKeys(body.keys)
   else setMessage(body.error)
  }).catch(()=>{if(!request.signal.aborted)setMessage('Klíče se nepodařilo načíst.')})
  return()=>request.abort()
 },[url,revision])
 async function send(body:unknown){
  if(busy)return
  setBusy(true)
  setMessage('')
  try{
   const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
   const answer=await res.json()
   if(!res.ok){setMessage(answer.error);return}
   if(answer.token){setToken(answer.token);setLabel('')}
   else setMessage('Klíč byl zneplatněn.')
   setRevision(n=>n+1)
  }catch{setMessage('Změnu se nepodařilo uložit.')}
  finally{setBusy(false)}
 }
 async function create(event:FormEvent<HTMLFormElement>){event.preventDefault();await send({action:'create',label})}
 return <div className="dashboardGrid">
  <section className="panel formGrid"><h3><KeyRound size={20}/> Přístupové klíče</h3>
   {keys.length===0&&<p>Podnik zatím nemá partnerský klíč.</p>}
   {keys.map(key=><div className="row spread" key={key.id}>
    <div><strong>{key.label}</strong><p><code>{key.code_prefix}…</code>{key.revoked_at?' · Zneplatněn':''}</p></div>
    {!key.revoked_at&&<button className="button secondary compact" disabled={busy} onClick={()=>void send({action:'revoke',id:key.id})}><Trash2 size={14}/> Zneplatnit</button>}
   </div>)}
  </section>
  <section className="panel formGrid"><h3>Připojení partnera</h3><p>Partnerský klíč poskytuje přístup k nápojovému lístku a objednávkám tohoto podniku.</p>
   <div><code>GET /api/v1/menu</code><br/><code>GET /api/v1/orders</code></div>
   {enterprise?<form className="formGrid" onSubmit={create}><label>Název integrace<input value={label} onChange={e=>setLabel(e.target.value)} required minLength={2} maxLength={80}/></label>
    <button className="button primary" disabled={busy}><Plus size={16}/> Vytvořit klíč</button></form>:<p>Vytváření klíčů je součástí aktivního tarifu Enterprise.</p>}
   {token&&<div className="formGrid"><label>Nový klíč se zobrazí jen zde<input readOnly value={token} autoComplete="off" onFocus={e=>e.currentTarget.select()}/></label>
    <div className="row"><button className="button secondary compact" onClick={async()=>{try{await navigator.clipboard.writeText(token);setMessage('Klíč je ve schránce.')}catch{setMessage('Klíč zkopírujte přímo z pole.')}}}><Copy size={14}/> Kopírovat</button><button className="button secondary compact" onClick={()=>setToken('')}>Skrýt</button></div></div>}
   {message&&<p role="status">{message}</p>}
  </section></div>
}
