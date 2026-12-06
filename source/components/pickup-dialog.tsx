import {useRef,useState,type FormEvent} from 'react'
import {OpsDrawer} from './ops-drawer'
import {QrScanner} from './qr-scanner'

export type PickupTicket={id:string;code:string;barId:string;ageRequired:boolean;items:{name:string;quantity:number}[];demoSeedCode?:string}
type Failure={message:string;code?:string}
type PickupAction=(name:string,body:unknown,onFailure?:(failure:Failure)=>void)=>Promise<unknown>
const clean=(value:string)=>value.trim().replace(/^#/,'').toUpperCase()

export function PickupDialog({initial,bars,busy,action,onClose,onIssued}:{initial?:PickupTicket;bars:{id:string;name:string}[];busy:boolean;action:PickupAction;onClose:()=>void;onIssued:(code:string)=>void}){
 const [ticket,setTicket]=useState(initial),[code,setCode]=useState(''),[age,setAge]=useState(false),[failure,setFailure]=useState<Failure>()
 const codeInput=useRef<HTMLInputElement>(null),ageInput=useRef<HTMLInputElement>(null)
 const wrongCode=failure?.code==='invalid_pickup_code',unverifiedAge=failure?.code==='pickup_age_required'
 const bar=ticket&&bars.find(bar=>bar.id===ticket.barId)?.name
 const changeCode=(value:string)=>{setCode(clean(value));setFailure(undefined)}
 function showFailure(result:Failure){
  setFailure(result)
  if(result.code==='invalid_pickup_code')codeInput.current?.focus()
  if(result.code==='pickup_age_required')ageInput.current?.focus()
 }
 async function lookup(value:string){
  const result=await action('pickup-lookup',{code:clean(value)},showFailure) as PickupTicket|null
  if(result?.id){setTicket(result);setAge(false)}
 }
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  setFailure(undefined)
  if(!ticket){await lookup(code);return}
  const result=await action('transition',{id:ticket.id,expected:'ready',code,age},showFailure)
  if(result)onIssued(ticket.code)
 }
 return <OpsDrawer label="Ověření výdeje" onClose={onClose}>
  <h2>{ticket?'Výdej objednávky #'+ticket.code:'Najít objednávku k výdeji'}</h2>
  {ticket&&<div className="pickup-preview">
   {bar&&<strong>{bar}</strong>}
   <ul>{ticket.items.map((item,index)=><li key={index}>{item.quantity}× {item.name}</li>)}</ul>
  </div>}
  <form className="formGrid pickup-verification" onSubmit={submit}>
   <label>Výdejní kód<input ref={codeInput} autoFocus={!!initial} required readOnly={busy} maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={wrongCode||undefined} aria-describedby={wrongCode?'pickup-code-error':undefined} value={code} onChange={event=>changeCode(event.target.value)}/></label>
   {wrongCode&&<p id="pickup-code-error" className="pickup-error" role="alert">{failure.message}</p>}
   {(!ticket||initial)&&<QrScanner key={ticket?.id??'lookup'} initiallyOpen={!ticket} onCode={value=>{if(!busy){changeCode(value);if(!ticket)void lookup(value)}}}/>}
   {ticket?.demoSeedCode&&<button className="button secondary compact" type="button" disabled={busy} onClick={()=>changeCode(ticket.demoSeedCode!)}>Použít ukázkový kód</button>}
   {ticket?.ageRequired&&<label className="row"><input ref={ageInput} type="checkbox" disabled={busy} aria-invalid={unverifiedAge||undefined} aria-describedby={unverifiedAge?'pickup-age-error':undefined} checked={age} onChange={event=>{setAge(event.target.checked);if(unverifiedAge)setFailure(undefined)}}/> Ověřil(a) jsem věk 18+</label>}
   {unverifiedAge&&<p id="pickup-age-error" className="pickup-error" role="alert">{failure.message}</p>}
   {failure&&!wrongCode&&!unverifiedAge&&<p className="pickup-error" role="alert">{failure.message}</p>}
   <button className="button primary" disabled={busy}>{ticket?'Potvrdit výdej':'Najít podle kódu'}</button>
  </form>
 </OpsDrawer>
}
