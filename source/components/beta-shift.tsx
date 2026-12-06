'use client'
import {useState} from 'react'
import QRCode from 'qrcode'
import {Copy,QrCode as QrIcon,Smartphone,Users} from 'lucide-react'
import Link from 'next/link'
import {betaVenuePaths} from '../lib/venues'

export function BetaShift({action,busy,venue,noPayment,staffOnly=false}:{action:(name:string,body:unknown)=>Promise<{id?:string}|null>;busy:boolean;venue:string;noPayment:boolean;staffOnly?:boolean}){
 const [url,setUrl]=useState(''),[image,setImage]=useState(''),[message,setMessage]=useState('')
 const paths=betaVenuePaths(venue)
 async function invite(role:'guest'|'staff'){
  const result=await action('invite',{role})
  if(!result?.id)return
  const path=role==='guest'?paths.customer:paths.bar
  const value=location.origin+path+'?invite='+result.id
  setImage('')
  setUrl(value)
  setImage(await QRCode.toDataURL(value,{width:250,margin:2}))
  setMessage(role==='guest'?'Odkaz pro hosta je připravený.':'Odkaz pro obsluhu je připravený.')
 }
 return <div className={staffOnly?undefined:"dashboardGrid"}>
  <section className="panel formGrid"><h3>{staffOnly?'Pozvánka pro obsluhu':'Společná testovací směna'}</h3>
   {!staffOnly&&<p>Vytvořte pozvánku pro další prohlížeč nebo telefon. Příchozí objednávka se zobrazí na baru a na výdejní obrazovce vaší směny.</p>}
   <div className="row betaActions">
    {!staffOnly&&<button className="button primary compact" onClick={()=>void invite('guest')} disabled={busy}><Smartphone size={16}/> Pozvat hosta</button>}
    <button className={'button compact '+(staffOnly?'primary':'secondary')} onClick={()=>void invite('staff')} disabled={busy}><Users size={16}/> {staffOnly?'Vytvořit pozvánku':'Pozvat obsluhu'}</button>
   </div>
   {url&&<><label>Odkaz pro testování<input value={url} readOnly onFocus={e=>e.target.select()}/></label>
    <div className="row betaActions"><button className="button secondary compact" onClick={async()=>{try{await navigator.clipboard.writeText(url);setMessage('Odkaz zkopírován.')}catch{setMessage('Odkaz můžete zkopírovat z pole.')}}}><Copy size={15}/> Kopírovat odkaz</button><a className="button secondary compact" href={url}>Otevřít odkaz</a></div>
    {image&&<img src={image} alt="QR kód pozvánky" width={160} height={160}/>}
    <small>Platnost odkazu je osm hodin. V soukromé verzi ChatGPT Sites musí mít příjemce přístup k webu.</small>
   </>}
   {message&&<p role="status">{message}</p>}
  </section>
  {!staffOnly&&<section className="panel formGrid"><h3><QrIcon size={18}/> Průchod testovací objednávkou</h3>
   <button className="button secondary compact" type="button" aria-pressed={noPayment} disabled={busy} onClick={()=>void action('shift-payment-mode',{noPayment:!noPayment})}>{noPayment?'Zapnout simulované platby':'Zapnout směnu bez plateb'}</button>
   <ol className="betaSteps"><li>V menu přidejte nápoj.</li><li>{noPayment?'Odešlete objednávku přímo na bar.':'Vyzkoušejte testovací platbu kartou.'}</li><li>Obsluha objednávku přijme, připraví a vydá po zadání soukromého kódu.</li><li>V přehledu objednávek uvidíte její stav.</li></ol>
   <div className="row betaActions"><Link className="button secondary compact" href={paths.customer}>Menu</Link><Link className="button secondary compact" href={paths.bar}>Barmanský panel</Link><Link className="button secondary compact" href={paths.pickup}>Výdejní obrazovka</Link></div>
  </section>}
 </div>
}
