import {useEffect,useState} from 'react'
import {CircleCheck,Clock3} from 'lucide-react'
import {isPreparingOrder,type Bar,type Drink,type Stage} from '../lib/domain'
import type {BarLoad,OrderEta} from '../lib/bar-queue'

type Language='cs'|'en'
const copy={
 cs:{title:'Vytížení barů',free:'Volno',steady:'Střední vytížení',busy:'Vytížený',full:'Plná kapacita',closed:'Nepřijímá objednávky',queued:'Ve frontě',noWait:'Bez čekání ve frontě',wait:'Čekání ve frontě',eta:'Odhad do připravení',ready:'Připraveno k vyzvednutí',late:'Bar má zpoždění',confirmation:'Objednávka je stále ve frontě nebo v přípravě.'},
 en:{title:'How busy are the bars?',free:'Quiet',steady:'Moderate',busy:'Busy',full:'At capacity',closed:'Not taking orders',queued:'In queue',noWait:'No queue',wait:'Estimated queue time',eta:'Estimated time until ready',ready:'Ready for pickup',late:'The bar is running late',confirmation:'Your order is still queued or being prepared.'}
}

function loadLevel(load:BarLoad){
 if(load.status!=='open')return load.status
 return load.load>=70?'busy':load.load>=35?'steady':'free'
}
export const barLoadLabel=(load:BarLoad,language:Language='cs')=>copy[language][loadLevel(load)]

export function BarAvailability({bars,loads,menu,language='cs',showHeading=true,compact=false}:{bars:Bar[];loads?:BarLoad[];menu?:Drink[];language?:Language;showHeading?:boolean;compact?:boolean}){
 if(!loads?.length)return null
 const t=copy[language]
 return <section className="bar-availability" aria-label={t.title}>
  {showHeading&&<h2>{t.title}</h2>}
  <div className="bar-availability-grid">{bars.flatMap(bar=>{
   const load=loads.find(item=>item.barId===bar.id)
   if(!load)return []
   const soldOut=menu?.filter(drink=>drink.stock&&bar.unavailableDrinkIds?.includes(drink.id))
   return [<article className="bar-availability-card" key={bar.id} data-load={loadLevel(load)}>
    <div className="bar-availability-heading"><h3>{bar.name}</h3><span>{barLoadLabel(load,language)}</span></div>
    <div className="bar-load-meter" aria-hidden="true"><span style={{width:load.load+'%'}}/></div>
    <div className="bar-availability-details"><span>{t.queued}: <strong>{load.queued}</strong></span>{load.status==='open'&&(!compact||load.waitSeconds>0)&&<span>{load.waitSeconds?`${t.wait} ~${Math.ceil(load.waitSeconds/60)} min`:t.noWait}</span>}</div>
    {soldOut&&<p className="bar-stock-summary">{soldOut.length?`Vyprodáno · ${soldOut.map(drink=>drink.name).join(', ')}`:'Bez výpadků zásob'}</p>}
   </article>]
  })}</div>
 </section>
}

function useTimeRemaining(deadline:number|undefined,snapshot:number|undefined,keepCounting:boolean){
 const [reading,setReading]=useState<{deadline:number;snapshot:number;remaining:number}>()
 useEffect(()=>{
  if(deadline===undefined||snapshot===undefined||(!keepCounting&&deadline<=snapshot))return
  const start=performance.now()
  const timer=setInterval(()=>{
   const remaining=deadline-snapshot-(performance.now()-start)
   setReading({deadline,snapshot,remaining})
   if(!keepCounting&&remaining<=0)clearInterval(timer)
  },1000)
  return ()=>clearInterval(timer)
 },[deadline,snapshot,keepCounting])
 if(deadline===undefined||snapshot===undefined)return undefined
 return reading&&reading.deadline===deadline&&reading.snapshot===snapshot?reading.remaining:deadline-snapshot
}

const clockTime=(seconds:number)=>[Math.floor(seconds/60),seconds%60].map(value=>String(value).padStart(2,'0')).join(':')

export function OrderCountdown({status,estimate,language='cs',compact=false,staff=false,readyAt,serverTime}:{status:Stage;estimate?:OrderEta;language?:Language;compact?:boolean;staff?:boolean;readyAt?:number;serverTime?:number}){
 const preparing=isPreparingOrder({status})
 const timingPickup=staff&&status==='ready'
 const deadline=preparing?estimate?.estimatedReadyAt:timingPickup?readyAt:undefined
 const snapshot=preparing?estimate?.calculatedAt:timingPickup?serverTime:undefined
 const remaining=useTimeRemaining(deadline,snapshot,staff)
 const t=copy[language]
 const className='order-countdown'+(compact?' compact':'')+(staff?' staff-countdown':'')
 if(status==='ready'){
  if(timingPickup&&remaining!==undefined){
   const elapsed=clockTime(Math.max(0,Math.floor(-remaining/1000)))
   return <div className={className} data-state="ready"><CircleCheck size={19} aria-hidden="true"/><span>Čeká na výdej</span><strong role="timer" aria-label={'Čeká na výdej '+elapsed}>{elapsed}</strong></div>
  }
  return <div className={className} data-state="ready" role="status"><CircleCheck size={19} aria-hidden="true"/><strong>{t.ready}</strong></div>
 }
 if(!preparing)return null
 if(remaining===undefined)return staff?<div className={className} data-state="unknown"><Clock3 size={19} aria-hidden="true"/><span>Odhad času není k dispozici</span></div>:null

 if(remaining<=0){
  if(staff){
   const delay=clockTime(Math.floor(-remaining/1000))
   return <div className={className} data-state="late"><Clock3 size={19} aria-hidden="true"/><span role="status">Po odhadu</span><strong role="timer" aria-label={'Po odhadu o '+delay}>+{delay}</strong></div>
  }
  return <div className={className} data-state="late" role="status"><Clock3 size={19} aria-hidden="true"/><div><strong>{t.late}</strong><p>{t.confirmation}</p></div></div>
 }
 const time=clockTime(Math.ceil(remaining/1000))
 const label=staff?'Do připravení':t.eta
 return <div className={className} data-state={staff&&remaining<=60000?'near':'running'}><Clock3 size={19} aria-hidden="true"/><span>{label}</span><strong role="timer" aria-label={label+' '+time}>{time}</strong></div>
}
