import {useEffect,useState,type FormEvent} from 'react'
import {Check,Mail,Pencil,Trash2,UserPlus,Users} from 'lucide-react'
import {betaApi} from '../lib/venues'

type Member={email:string;name:string}
type TeamAction={action:'add'|'rename';name:string;email:string}|{action:'remove';email:string}
const teamPath='/api/pilot/team'

async function teamRequest(action?:TeamAction){
 const response=await fetch(teamPath,action?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action)}:{cache:'no-store'})
 const data=await response.json()
 if(!response.ok)throw new Error(data.error??'Tým se nepodařilo načíst.')
 return data as {members?:Member[]}
}
function inviteLink(member:Member){
 const url=new URL('/pilot',location.origin).href
 const message=`Ahoj ${member.name}, máš přístup pro obsluhu EPIC Prague v nonqueue.com. Otevři ${url} a vyžádej si přihlašovací odkaz na ${member.email}. V pilotu najdeš frontu baru i výdej.`
 return `mailto:${encodeURIComponent(member.email)}?${new URLSearchParams({subject:'Pozvánka pro obsluhu EPIC Prague',body:message}).toString().replace(/\+/g,'%20')}`
}

export function VenueAccessOverview({pilot,venue}:{pilot:boolean;venue:string}){
 const [members,setMembers]=useState<{name:string}[]>(),[failed,setFailed]=useState(false)
 useEffect(()=>{
  const controller=new AbortController()
  async function load(){
   if(document.hidden)return
   try{
    const response=await fetch(pilot?teamPath:betaApi('shift-staff',venue),{cache:'no-store',signal:controller.signal})
    if(!response.ok)throw new Error()
    const {members}=await response.json()
    if(!controller.signal.aborted){setMembers(members);setFailed(false)}
   }catch{if(!controller.signal.aborted)setFailed(true)}
  }
  void load()
  const timer=setInterval(load,20000)
  document.addEventListener('visibilitychange',load)
  return ()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',load)}
 },[pilot,venue])
 return <div><h3>{pilot?'Přístup k baru':'Připojená obsluha'}</h3><p>{failed?'Tým se nepodařilo načíst.':members?members.length?members.map(member=>member.name).join(', '):'Zatím jen majitel.':'Načítám přístupy…'}</p></div>
}

export function PilotTeam(){
 const [members,setMembers]=useState<Member[]>(),[name,setName]=useState(''),[email,setEmail]=useState('')
 const [editing,setEditing]=useState<Member>(),[removing,setRemoving]=useState<Member>(),[latest,setLatest]=useState<Member>(),[showForm,setShowForm]=useState(false)
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 async function refresh(){setMembers((await teamRequest()).members??[])}
 useEffect(()=>{void refresh().catch((reason:Error)=>setError(reason.message))},[])
 async function save(action:TeamAction){
  setBusy(true);setError('');setMessage('')
  try{
   await teamRequest(action)
   await refresh()
   if(action.action==='add'){
    setShowForm(false)
    setLatest({name:action.name.trim(),email:action.email.trim().toLowerCase()});setName('');setEmail('')
   }else if(action.action==='rename'){
    setEditing(undefined);setLatest(undefined);setMessage('Jméno bylo upraveno.')
   }else{
    setRemoving(undefined);setLatest(undefined);setMessage('Přístup k baru byl odebrán.')
   }
  }catch(reason){setError(reason instanceof Error?reason.message:'Změnu se nepodařilo uložit.')}
  finally{setBusy(false)}
 }
 function add(event:FormEvent<HTMLFormElement>){event.preventDefault();void save({action:'add',name,email})}
 const adding=showForm||members?.length===0
 return <div className="pilot-team-grid" data-adding={adding}>
  <section className="panel pilot-team-list" aria-label="Barmani">
   <div className="pilot-team-heading"><div className="pilot-section-heading"><span className="pilot-feature-icon"><Users size={20}/></span><div><h2>Tým obsluhy</h2>{members&&<p>Počet členů {members.length}</p>}</div></div>{Boolean(members?.length)&&<button type="button" className="button secondary compact" aria-expanded={adding} onClick={()=>setShowForm(!showForm)}>{adding?'Zavřít formulář':'Přidat barmana'}</button>}</div>
   {message&&<p className="notice" role="status">{message}</p>}
   {error&&(!adding||editing||removing)&&<p className="notice" role="alert">{error}</p>}
   {latest&&<div className="pilot-team-success" role="status"><Check size={18}/><div><strong>{latest.name} má povolený přístup k baru.</strong><a href={inviteLink(latest)}>Otevřít e-mailovou pozvánku</a></div></div>}
   {!members&&!error&&<p role="status">Načítám tým…</p>}
   {members&&!members.length&&<p className="pilot-empty">Zatím tu nejsou žádní barmani.</p>}
   {members?.map(member=><article className="pilot-team-member" key={member.email}>
    <div className="pilot-team-person"><span className="pilot-avatar" aria-hidden="true">{member.name.slice(0,1).toUpperCase()}</span><div><h3>{member.name}</h3><p>{member.email}</p></div></div>
    {editing?.email===member.email?<form className="formGrid" onSubmit={event=>{event.preventDefault();void save({action:'rename',...editing})}}>
      <label>Jméno barmana<input required minLength={2} maxLength={60} value={editing.name} onChange={event=>setEditing({...editing,name:event.target.value})}/></label>
      <div className="row"><button className="button primary compact" disabled={busy}>Uložit</button><button type="button" className="button secondary compact" onClick={()=>setEditing(undefined)}>Zrušit</button></div>
     </form>:removing?.email===member.email?<div className="formGrid"><p>Odebrat {member.name} přístup k baru?</p><div className="row"><button type="button" className="button secondary compact pilot-danger" disabled={busy} onClick={()=>void save({action:'remove',email:member.email})}>Odebrat přístup</button><button type="button" className="button secondary compact" onClick={()=>setRemoving(undefined)}>Zrušit</button></div></div>:<div className="pilot-team-actions">
      <a className="button secondary compact" href={inviteLink(member)} aria-label={'Pozvat '+member.name}><Mail size={15}/> Pozvat</a>
      <button type="button" className="iconButton" aria-label={'Upravit '+member.name} onClick={()=>{setRemoving(undefined);setEditing(member)}}><Pencil size={16}/></button>
      <button type="button" className="iconButton pilot-danger" aria-label={'Odebrat '+member.name} onClick={()=>{setEditing(undefined);setRemoving(member)}}><Trash2 size={16}/></button>
     </div>}
   </article>)}
  </section>
  {adding&&<section className="panel formGrid pilot-team-add">
   <div className="pilot-section-heading"><span className="pilot-feature-icon"><UserPlus size={20}/></span><h2>Přidat barmana</h2></div>
   {error&&!editing&&!removing&&<p className="notice" role="alert">{error}</p>}
   <form className="formGrid" onSubmit={add}>
    <label>Jméno<input required minLength={2} maxLength={60} placeholder="Jméno a příjmení" value={name} onChange={event=>setName(event.target.value)}/></label>
    <label>Přihlašovací e-mail<input required type="email" autoComplete="off" placeholder="barman@example.cz" value={email} onChange={event=>setEmail(event.target.value)}/></label>
    <button className="button primary" disabled={busy}><UserPlus size={17}/> Přidat do týmu</button>
   </form>
   <p className="pilot-team-help">Přístup se ověřuje podle e-mailu. U soukromého webu povolte stejnému e-mailu i přístup v nastavení sdílení ChatGPT Sites.</p>
  </section>}
 </div>
}
