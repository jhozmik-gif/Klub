'use client'
import {useState} from 'react'
import {Bell} from 'lucide-react'

const key=process.env.NEXT_PUBLIC_VAPID_KEY
function decode(value:string){
 const pad='='.repeat((4-value.length%4)%4)
 return Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')+pad),c=>c.charCodeAt(0))
}
export function PushOptIn({order,english}:{order:string;english:boolean}){
 const [status,setStatus]=useState(''),[enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false)
 if(!key)return null
 async function subscribe(){
  if(!key||busy)return
  if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)){
   setStatus(english?'This browser does not support push notifications.':'Tento prohlížeč push upozornění nepodporuje.')
   return
  }
  setBusy(true)
  try{
   if(await Notification.requestPermission()!=='granted'){
    setStatus(english?'You can allow notifications in your browser settings.':'Upozornění můžete povolit v nastavení prohlížeče.')
    return
   }
   await navigator.serviceWorker.register('/sw.js')
   const worker=await navigator.serviceWorker.ready
   const subscription=await worker.pushManager.getSubscription()??await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(key)})
   const response=await fetch('/api/push',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({order,...subscription.toJSON()})})
   if(!response.ok){setStatus((await response.json()).error);return}
   setStatus(english?'We will notify you when your order is ready.':'Až bude objednávka připravena, pošleme upozornění.')
   setEnabled(true)
  }catch{setStatus(english?'Notifications could not be turned on. Follow your order here.':'Upozornění se nepodařilo zapnout. Stav objednávky sledujte zde.')}
  finally{setBusy(false)}
 }
 return <div className="formGrid"><button className="button secondary compact" onClick={()=>void subscribe()} disabled={enabled||busy}><Bell size={15}/> {english?(enabled?'Notifications enabled':'Notify me when ready'):(enabled?'Upozornění zapnuta':'Upozornit na výdej')}</button>{status&&<small role="status">{status}</small>}</div>
}
