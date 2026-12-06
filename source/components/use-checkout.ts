import {useEffect,useRef,useState} from 'react'
import {betaApi} from '../lib/venues'

type CheckoutPayload={items:{id:string;quantity:number}[];tip:number;promo:string;barId:string;note:string;vip:string;groupId?:string;groupAll:boolean}
type Draft={scope:string;key:string;createdAt:number;payload:CheckoutPayload}
type Receipt={id:string;noPayment:boolean}
type CheckoutIssue={message:string;scopeChanged?:boolean}
const automaticRetryWindow=15*60_000

function readDraft(storageKey:string):Draft|undefined{
 try{
  const raw=localStorage.getItem(storageKey)
  if(!raw)return
  const draft=JSON.parse(raw) as Draft
  if(typeof draft.scope==='string'&&typeof draft.key==='string'&&Number.isFinite(draft.createdAt)&&Array.isArray(draft.payload?.items))return draft
 }catch{}
}

async function checkoutRequest(url:string,timeout:number,init:RequestInit={}){
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),timeout)
 try{
  const response=await fetch(url,{...init,signal:controller.signal})
  return {response,result:await response.json()}
 }finally{clearTimeout(timer)}
}

export function useCheckout({storageKey,scope,venue,connected,onConfirmed}:{storageKey:string;scope?:string;venue:string;connected:boolean;onConfirmed:(receipt:Receipt,payload:CheckoutPayload)=>void}){
 const [pending,setPending]=useState(()=>readDraft(storageKey))
 const [sending,setSending]=useState(false),[issue,setIssue]=useState<CheckoutIssue>(),[stored,setStored]=useState(true)
 const active=useRef(pending),running=useRef(false),confirmed=useRef(onConfirmed)
 confirmed.current=onConfirmed

 function forget(){
  const draft=active.current
  try{if(readDraft(storageKey)?.key===draft?.key)localStorage.removeItem(storageKey)}catch{}
  active.current=undefined
  setPending(undefined)
 }
 function finish(draft:Draft,receipt:Receipt){
  confirmed.current(receipt,draft.payload)
  forget()
  setIssue(undefined)
 }
 function showScopeChange(){
  setIssue({message:'Účet nebo směna se změnily. Stav původní objednávky najdete po návratu do stejné směny.',scopeChanged:true})
 }
 async function check(draft:Draft){
  const {response,result}=await checkoutRequest(betaApi('checkout-status',venue,{key:draft.key,scope:draft.scope}),8000,{cache:'no-store'})
  if(result.code==='checkout_scope_changed'){showScopeChange();return false}
  if(!response.ok)return false
  if(result.order?.id){finish(draft,result.order);return false}
  return true
 }
 async function resolve(draft:Draft,mode:'send'|'resume'|'check'){
  if(running.current||navigator.onLine===false)return
  if(draft.scope!==scope){if(scope)showScopeChange();return}
  running.current=true
  if(mode!=='check')setSending(true)
  try{
   if(mode!=='send'&&(!await check(draft)||mode==='check'))return
   const {response,result}=await checkoutRequest(betaApi('checkout',venue),10000,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...draft.payload,key:draft.key,scope:draft.scope})
   })
   if(response.ok&&result.id){finish(draft,result);return}
   if(result.code==='checkout_scope_changed'){showScopeChange();return}
   if(![401,408,425,429].includes(response.status)&&response.status>=400&&response.status<500){
    forget()
    setIssue({message:result.error??'Objednávku se nepodařilo odeslat.'})
   }
  }catch{
   // A lost response can follow a successful write. Keep the same request key.
  }finally{running.current=false;setSending(false)}
 }

 function submit(payload:CheckoutPayload){
  if(running.current||active.current||!scope)return
  const saved=readDraft(storageKey)
  const draft=saved??{scope,key:crypto.randomUUID(),createdAt:Date.now(),payload}
  active.current=draft
  setPending(draft)
  setIssue(undefined)
  try{localStorage.setItem(storageKey,JSON.stringify(draft));setStored(true)}catch{setStored(false)}
  void resolve(draft,saved?'resume':'send')
 }

 useEffect(()=>{
  const recover=()=>{
   const draft=active.current
   if(!draft||!scope||!connected||document.hidden)return
   void resolve(draft,Date.now()-draft.createdAt<automaticRetryWindow?'resume':'check')
  }
  recover()
  window.addEventListener('online',recover)
  document.addEventListener('visibilitychange',recover)
  return ()=>{window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover)}
 },[scope,connected,storageKey])

 useEffect(()=>{
  if(!pending||pending.scope!==scope||!connected)return
  const timer=setInterval(()=>{
   if(!document.hidden&&Date.now()-pending.createdAt<120000)void resolve(pending,'check')
  },4000)
  return ()=>clearInterval(timer)
 },[pending,scope,connected])

 return {pending,sending,issue,stored,submit,retry:()=>{if(active.current)void resolve(active.current,'resume')},forget:()=>{if(!running.current){forget();setIssue(undefined)}}}
}
