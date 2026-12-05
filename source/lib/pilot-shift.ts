import {isBarOpen,type Bar,type Drink} from './domain'

const arrivals=[3,5,7,9,31,42,55,78,79,80,81,109,128,146,162,183,184,185,196,211,231,251,277,278,279,315,344,369,389,402,420,444,480,500,531,553]
export const pilotShiftDuration=600_000
export const pilotShiftTotal=arrivals.length
export const pilotBartenders=['Alex (test)','Nina (test)'] as const

type Step='checkout'|'paid'|'accepted'|'preparing'|'ready'
export type PilotShiftJob={key:string;barId:string;lane:number;items:{id:string;quantity:number}[];orderId?:string;failed?:boolean}
export type PilotShiftEvent={at:number;job:number;step:Step}
export type PilotShift={id:string;startedAt:number;endsAt:number;status:'running'|'complete';jobs:PilotShiftJob[];events:PilotShiftEvent[];next:number;blocked:number}
export type PilotShiftSummary=Pick<PilotShift,'id'|'startedAt'|'endsAt'|'status'|'blocked'>

export function planPilotShift(bars:Bar[],menu:Drink[],now=Date.now()):PilotShift|undefined{
 const lanes=bars.filter(bar=>isBarOpen(bar,now)&&menu.some(drink=>drink.stock&&bar.categories.includes(drink.category))).slice(0,2)
 if(!lanes.length)return
 const startedAt=now+2000
 const available=[0,0],issued=new Set<number>(),events:PilotShiftEvent[]=[]
 const jobs=arrivals.map((arrival,index):PilotShiftJob=>{
  const lane=index%2,bar=lanes[lane%lanes.length]
  const choices=menu.filter(drink=>drink.stock&&bar.categories.includes(drink.category))
  const drink=choices[index%choices.length]
  const quick=choices.filter(drink=>!drink.alcohol&&drink.seconds<=35)
  const selected=index%6===0&&quick.length?[drink,quick[index%quick.length]].filter((item,i,all)=>all.findIndex(d=>d.id===item.id)===i):[drink]
  const accepted=Math.max(arrival+2,available[lane])
  const ready=accepted+15+index*7%16
  let pickup=ready+2+index%4
  while(issued.has(pickup))pickup++
  issued.add(pickup)
  available[lane]=pickup+1
  const stages:[number,Step][]=[[arrival,'checkout'],[accepted,'paid'],[accepted+2,'accepted'],[ready,'preparing'],[pickup,'ready']]
  for(const [second,step] of stages)events.push({at:startedAt+second*1000,job:index,step})
  return {key:crypto.randomUUID(),barId:bar.id,lane,items:selected.map((item,itemIndex)=>({id:item.id,quantity:itemIndex===0&&index%7===0?2:1}))}
 })
 return {id:crypto.randomUUID(),startedAt,endsAt:startedAt+pilotShiftDuration,status:'running',jobs,events:events.sort((a,b)=>a.at-b.at),next:0,blocked:0}
}
