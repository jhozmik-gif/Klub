import {compareBarQueue,isBarOpen,isPreparingOrder,orderPaidAt,ordersInLastHour,waitTime,type Bar,type Order} from './domain'

export type OrderEta={estimatedReadyAt:number;calculatedAt:number}
export const isPastOrderEstimate=(order:{status:Order['status'];issue?:Order['issue'];estimate?:OrderEta},now:number)=>order.issue?.status!=='open'&&isPreparingOrder(order)&&!!order.estimate&&order.estimate.estimatedReadyAt<=now
export type BarLoad={barId:string;queued:number;waitSeconds:number;load:number;status:'open'|'full'|'closed'}
export type BarAssignment={name:string;mine:boolean;canRelease:boolean}
export type DeliveredTicket={id:string;code:string;barId:string;completedAt:number;servedBy?:string;items:{drinkId:string;name:string;quantity:number}[]}

export const barQueueSections=[
 {id:'prep',label:'V přípravě'},
 {id:'new',label:'Nové'},
 {id:'pickup',label:'K výdeji'}
] as const
type QueueSection=(typeof barQueueSections)[number]['id']

export function barQueueSection(status:Order['status']):QueueSection|undefined{
 if(status==='accepted'||status==='preparing')return 'prep'
 if(status==='paid')return 'new'
 if(status==='ready')return 'pickup'
}

type QueueTicket=Pick<Order,'status'|'vip'|'paidAt'|'created'|'readyAt'|'updated'>&{estimate?:OrderEta}
const queueSectionRank={prep:0,new:1,pickup:2}

export function compareBarTickets(a:QueueTicket,b:QueueTicket){
 const sectionA=barQueueSection(a.status),sectionB=barQueueSection(b.status)
 if(sectionA!==sectionB)return (sectionA?queueSectionRank[sectionA]:3)-(sectionB?queueSectionRank[sectionB]:3)
 if(sectionA==='prep'){
  const deadlineA=a.estimate?.estimatedReadyAt??Number.MAX_SAFE_INTEGER
  const deadlineB=b.estimate?.estimatedReadyAt??Number.MAX_SAFE_INTEGER
  if(deadlineA!==deadlineB)return deadlineA-deadlineB
 }
 if(sectionA==='pickup')return (a.readyAt??a.updated)-(b.readyAt??b.updated)||orderPaidAt(a)-orderPaidAt(b)
 return compareBarQueue(a,b)
}

function firstFreeSlot(slots:number[]){
 let first=0
 for(let index=1;index<slots.length;index++)if(slots[index]<slots[first])first=index
 return first
}

function estimateBar(bar:Bar,orders:Order[],active:boolean,now:number,estimates:Map<string,OrderEta>):BarLoad{
 const queue=orders.filter(isPreparingOrder).reverse().sort(compareBarQueue)
 const anchor=queue.reduce((start,order)=>Math.min(start,orderPaidAt(order)),now)
 const staff=Math.max(1,bar.staff)
 const newOrderSlots=Array<number>(staff).fill(0)
 const scheduledSlots=Array<number>(staff).fill(anchor)
 // Recorded completions advance the schedule for any earlier orders still waiting.
 const latestCompletions=orders.flatMap(order=>order.readyAt&&order.readyAt>anchor&&order.readyAt<=now?[order.readyAt]:[])
 latestCompletions.sort((a,b)=>b-a).slice(0,staff).forEach((readyAt,index)=>{scheduledSlots[index]=readyAt})

 for(const order of queue){
  const work=Math.max(1,order.items.reduce((seconds,line)=>seconds+(line.done?0:line.quantity*line.drink.seconds),0))
  const underway=order.status==='preparing'
  const progressAt=Math.max(orderPaidAt(order),order.prepProgressAt??order.updated)
  const slot=firstFreeSlot(scheduledSlots)
  // Keep the ETA anchored to payment or actual prep, even while the screen polls.
  const estimatedReadyAt=underway?progressAt+work*1000:Math.max(orderPaidAt(order),order.issue?.resolvedAt??0,scheduledSlots[slot])+work*1000
  scheduledSlots[slot]=Math.max(scheduledSlots[slot],estimatedReadyAt)
  estimates.set(order.id,{estimatedReadyAt,calculatedAt:now})

  // An overdue drink still occupies capacity. Only a stage update clears it.
  const remaining=underway?Math.max(Math.min(work,30),work-(now-progressAt)/1000):work
  newOrderSlots[firstFreeSlot(newOrderSlots)]+=remaining
 }

 const loadSeconds=newOrderSlots.reduce((sum,seconds)=>sum+seconds,0)/staff
 const hourlyLoad=bar.hourly?ordersInLastHour(orders,bar.id,now)/bar.hourly:0
 const load=Math.min(100,Math.round(100*Math.max(loadSeconds/(bar.limit*60),hourlyLoad)))
 const status=!active||!isBarOpen(bar,now)?'closed':hourlyLoad>=1||waitTime(bar,orders,[],now)>=bar.limit?'full':'open'
 return {barId:bar.id,queued:queue.length,waitSeconds:Math.ceil(Math.min(...newOrderSlots)),load,status}
}

export function barQueue(bars:Bar[],orders:Order[],active:boolean,now=Date.now()){
 const estimates=new Map<string,OrderEta>()
 const loads=bars.map(bar=>estimateBar(bar,orders.filter(order=>order.barId===bar.id),active,now,estimates))
 return {loads,estimates}
}
