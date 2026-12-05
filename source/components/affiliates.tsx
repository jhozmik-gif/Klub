'use client'
import {useEffect,useState,type FormEvent} from 'react'
type Affiliate={id:string;code:string;name:string;commission_bps:number;active:boolean;referrals:number;commissions:Record<string,number>}

export function Affiliates(){
 const [partners,setPartners]=useState<Affiliate[]>([]),[message,setMessage]=useState(''),[edit,setEdit]=useState<Affiliate>(),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false)
 useEffect(()=>{
  const controller=new AbortController()
  fetch('/api/affiliates',{signal:controller.signal}).then(async res=>{if(res.ok)setPartners(await res.json());else setMessage('Partnery nelze načíst.')})
   .catch(()=>{if(!controller.signal.aborted)setMessage('Partnery nelze načíst.')})
  return ()=>controller.abort()
 },[revision])
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  const form=new FormData(event.currentTarget)
  setBusy(true)
  try{
   const res=await fetch('/api/affiliates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    code:String(form.get('code')).trim().toUpperCase(),name:form.get('name'),bps:Math.round(Number(form.get('rate'))*100),active:form.has('active')
   })})
   const data=await res.json()
   if(!res.ok){setMessage(data.error);return}
   setEdit(undefined);setRevision(n=>n+1);setMessage('Partner byl uložen.')
  }catch{setMessage('Změnu se nepodařilo uložit.')}
  finally{setBusy(false)}
 }
 return <div className="dashboardGrid"><section className="panel formGrid"><h3>Affiliate program</h3>
  {partners.length===0&&<p>Zatím nejsou přidaní partneři.</p>}
  {partners.map(p=><article className="panel formGrid" key={p.id}><div className="row spread"><strong>{p.name}</strong><button className="button secondary compact" onClick={()=>setEdit(p)}>Upravit</button></div>
  <code>/registrace?ref={p.code}</code>
  <p>{p.active?'Aktivní':'Pozastavený'} · {p.referrals} registrací · {p.commission_bps/100} % z uhrazených předplatných</p>
  <div>Zaúčtované provize {Object.entries(p.commissions).map(([currency,value])=>new Intl.NumberFormat('cs-CZ',{style:'currency',currency}).format(value/100)).join(' · ')||'—'}</div></article>)}
  </section><form className="panel formGrid" key={edit?.id??'new-'+revision} onSubmit={save}><h3>{edit?'Upravit partnera':'Přidat partnera'}</h3>
  <label>Název<input name="name" required maxLength={100} defaultValue={edit?.name}/></label>
  <label>Referral kód<input name="code" required pattern="[A-Za-z0-9\-]{3,30}" readOnly={Boolean(edit)} defaultValue={edit?.code}/></label>
  <label>Provize v %<input name="rate" type="number" step=".01" min={0} max={100} required defaultValue={(edit?.commission_bps??0)/100}/></label>
  <label className="row"><input type="checkbox" name="active" defaultChecked={edit?.active??true}/> Aktivní partner</label>
  <div className="row"><button className="button primary compact" disabled={busy}>Uložit</button>{edit&&<button type="button" className="button secondary compact" onClick={()=>setEdit(undefined)}>Zrušit úpravu</button>}</div>
  {message&&<p role="status">{message}</p>}</form></div>
}
