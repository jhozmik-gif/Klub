import React from 'react'
import {flushSync} from 'react-dom'
import {createRoot} from 'react-dom/client'
import {MotionConfig} from 'framer-motion'
import {Marketing} from '../source/components/marketing'
import {Operations} from '../source/components/operations'
import {Account} from '../source/components/account'
import {PortalEntry,VenuePortal} from '../source/components/venue-portal'
import {MobileApp} from '../source/components/mobile-app'
import {OpenBetaApp,PilotApp,PilotReturn} from '../source/components/pilot-app'
import {plans} from '../source/lib/domain'
import {betaRoute,epicPilotVenue,findBetaVenue,inOpenBeta,inPilot} from '../source/lib/venues'
import {BetaLegal,LegalLinks} from '../source/components/beta-legal'
const documents=new Set(['/podminky','/soukromi','/cookies','/vraceni-plateb','/zpracovani'])
const callbackPath='/api/pilot/auth/return'
const pilotCallback=location.pathname===callbackPath?{
 code:new URLSearchParams(location.search).get('code'),
 flow:new URLSearchParams(location.hash.slice(1)).get('flow')
}:undefined
if(pilotCallback)history.replaceState(null,'',callbackPath)

function Site(){
 const path=location.pathname.replace(/\/$/,'')||'/'
 if(pilotCallback)return <PilotReturn {...pilotCallback}/>
 if(inPilot())return <PilotApp path={path}/>
 const route=betaRoute(path)
 if(inOpenBeta()){
  if(route&&'venue' in route&&route.view!=='admin')return <OpenBetaApp venue={route.venue} view={route.view} ordersTab={new URLSearchParams(location.search).get('tab')==='orders'}/>
  if(path==='/zakaznici/objednavky'){
   let last:string|null=null
   try{last=localStorage.getItem('nq-mobile-venue')}catch{}
   const venue=findBetaVenue(last??'')??findBetaVenue(epicPilotVenue)!
   return <OpenBetaApp venue={venue} view="orders"/>
  }
 }
 if(route&&'venue' in route){
  if(!route.portal)return <Operations view={route.view} betaVenue={route.venue.slug}/>
  const orders=route.view==='dashboard'&&new URLSearchParams(location.search).get('tab')==='orders'
  const screen=route.view==='dashboard'?orders?'orders':'overview':route.view==='bartender'?'queue':route.view==='pickup'?'pickup':'menu'
  return <MobileApp portal={route.portal} screen={screen} venue={route.venue}><Operations embedded view={route.view} betaVenue={route.venue.slug} initialOrders={orders}/></MobileApp>
 }
 if(route)return <MobileApp portal={route.portal} screen={route.screen}>{route.screen==='venues'&&<VenuePortal portal={route.portal}/>}</MobileApp>
 if(path==='/registrace'){
  const name=new URLSearchParams(location.search).get('tarif')??'Starter'
  return <Account register demo plan={plans.some(p=>p.name===name)?name:'Starter'}/>
 }
 if(path==='/prihlaseni')return <PortalEntry/>
 if(documents.has(path))return <BetaLegal path={path}/>
 return <Marketing demo plans={plans.map(p=>({...p,commission:200}))}/>
}
try{if(localStorage.getItem('nq-theme')==='light')document.documentElement.dataset.theme='light'}catch{}
const root=createRoot(document.getElementById('root')!)
function App(){
 const path=location.pathname.replace(/\/$/,'')||'/'
 return <><a className="nq-skip-link" href="#nq-main" onClick={event=>{
  const main=document.querySelector('main')
  if(!main)return
  event.preventDefault();main.id='nq-main';main.tabIndex=-1;main.focus();main.scrollIntoView()
 }}>Přeskočit na hlavní obsah</a><Site/>{path!=='/'&&!documents.has(path)&&<footer className="nq-legal-links shell"><LegalLinks/></footer>}</>
}
flushSync(()=>root.render(<MotionConfig reducedMotion="user"><App/></MotionConfig>))
