export const stages = ['pending_payment','paid','accepted','preparing','ready','completed','cancelled','refunded'] as const
export type Stage = typeof stages[number]
export const statusLabel: Record<Stage,string> = {pending_payment:'Čeká na zaplacení',paid:'Zaplaceno',accepted:'Přijato',preparing:'Připravuje se',ready:'Připraveno',completed:'Vydáno',cancelled:'Zrušeno',refunded:'Refundováno'}
export const nextStage: Partial<Record<Stage,Stage>> = {paid:'accepted',accepted:'preparing',preparing:'ready',ready:'completed'}
export const starterBarLimit = 2
export const preparationGuideMaxLength = 500
export const plans = [{name:'Starter',price:499,desc:'Pro samostatné bary a menší kluby.',features:[`Až ${starterBarLimit} bary v provozovně`,'QR menu a online platba kartou','Barmanský panel','Základní statistiky']},{name:'Pro',price:1490,desc:'Pro kluby s více bary a plným parketem.',features:['Více barů v provozovně','Smart Bar Routing','Happy Hours a slevové kódy','Vlastní značka a VIP objednávky']},{name:'Enterprise',price:3990,desc:'Pro festivaly a velké provozy.',features:['Neomezený počet barů','API a pokladní integrace','Pokročilé řízení kapacity','Prioritní podpora']}]
export const czk = (halere:number) => new Intl.NumberFormat('cs-CZ',{style:'currency',currency:'CZK',maximumFractionDigits:halere%100===0?0:2}).format(halere/100)
export type Drink = {id:string;name:string;en:string;description?:string;category:string;price:number;unitCost?:number;ml:number;seconds:number;alcohol:boolean;vat:number;allergens:number[];stock:boolean}
export type Bar = {id:string;name:string;staff:number;open:boolean;categories:string[];limit:number;hourly?:number|null;opens?:string|null;closes?:string|null;unavailableDrinkIds?:string[]}
export type Line = {drink:Drink;quantity:number;done:boolean;gross:number;vat?:number;unitCost?:number}
export const demoPaymentMethods = ['card','apple_pay','google_pay'] as const
export type DemoPaymentMethod = typeof demoPaymentMethods[number]
export type OrderIssue = {status:'open'|'resolved'|'cancelled';drinks:string[];acknowledged?:boolean;reason?:string;resolvedAt?:number}
export type Order = {issue?:OrderIssue;id:string;code:string;barId:string;status:Stage;items:Line[];tip:number;total:number;fee:number;tax:number;created:number;updated:number;paidAt?:number;prepProgressAt?:number;readyAt?:number;completedAt?:number;servedBy?:string;prepAssignment?:{actor:string;name:string}|null;note:string;vip:string;wait:number;session:string;refund?:number;gatewayFee?:number;gatewayCurrency?:string;demoPaymentMethod?:DemoPaymentMethod;noPayment?:true;testRun?:string;pickupToken?:string;groupId?:string;groupKey?:string}
export const orderStatusLabel=(order:Pick<Order,'status'|'noPayment'|'issue'>)=>order.issue?.status==='open'?'K dořešení':order.noPayment&&order.status==='paid'?'Ve frontě':statusLabel[order.status]
export function amounts(items:{drink:Drink;quantity:number}[], tip:number, discount=0, bps=200, fixed=0) {
  const lines=items.map(({drink,quantity})=>({drink,quantity,done:false,unitCost:drink.unitCost,gross:Math.round(drink.price*quantity*(100-discount)/100)}))
  const subtotal=lines.reduce((sum,line)=>sum+line.gross,0)
  const tax=lines.reduce((sum,{drink,gross})=>sum+Math.round(gross*drink.vat/(100+drink.vat)),0)
  return {lines,subtotal,total:subtotal+tip,fee:Math.max(0,Math.min(subtotal,Math.round(subtotal*bps/10000)+fixed)),tax}
}
export const isActive=(o:Order)=>['paid','accepted','preparing','ready'].includes(o.status)
export const isPreparingOrder=(o:Pick<Order,'status'>)=>o.status==='paid'||o.status==='accepted'||o.status==='preparing'
export const orderPaidAt=(order:Pick<Order,'paidAt'|'created'>)=>order.paidAt??order.created
export function compareBarQueue(a:Pick<Order,'status'|'vip'|'paidAt'|'created'>,b:Pick<Order,'status'|'vip'|'paidAt'|'created'>){
  return Number(b.status==='preparing')-Number(a.status==='preparing')||Number(Boolean(b.vip))-Number(Boolean(a.vip))||orderPaidAt(a)-orderPaidAt(b)||a.created-b.created
}
export function ordersInLastHour(orders:Order[],barId:string,now:number){
  return orders.filter(order=>order.barId===barId&&orderPaidAt(order)>now-3600000&&!['pending_payment','cancelled','refunded'].includes(order.status)).length
}
export function waitTime(bar:Bar, orders:Order[], newItems:{drink:Drink;quantity:number}[]=[], now=Date.now()){
  const inQueue=orders.filter(o=>o.barId===bar.id&&isPreparingOrder(o))
  const work=[...inQueue.flatMap(o=>o.items.filter(i=>!i.done)),...newItems].reduce((s,i)=>s+i.quantity*i.drink.seconds,0)
  const recent=orders.filter(o=>o.barId===bar.id&&o.readyAt&&o.readyAt>now-1800000)
  const ratios=recent.map(o=>(o.readyAt!-orderPaidAt(o))/1000/Math.max(1,o.items.reduce((s,i)=>s+i.quantity*i.drink.seconds,0)))
  const factor=ratios.length?Math.max(.7,Math.min(2,ratios.reduce((s,r)=>s+r,0)/ratios.length)):1
  return Math.max(1,Math.ceil(work*factor/(60*Math.max(1,bar.staff))))
}
export function isBarOpen(bar:Bar,now=Date.now()){
 if(!bar.open)return false
 if(!bar.opens||!bar.closes)return true
 const local=new Intl.DateTimeFormat('cs-CZ',{timeZone:'Europe/Prague',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)
 return bar.opens<bar.closes?(local>=bar.opens&&local<bar.closes):(local>=bar.opens||local<bar.closes)
}
export const barCanServe=(bar:Bar,drink:Pick<Drink,'id'|'stock'|'category'>)=>drink.stock&&bar.categories.includes(drink.category)&&!bar.unavailableDrinkIds?.includes(drink.id)
export function routeBar(bars:Bar[],orders:Order[],items:{drink:Drink;quantity:number}[],preferred?:string){
  const count=items.reduce((s,i)=>s+i.quantity,0)
  const now=Date.now()
  const requested=bars.find(bar=>bar.id===preferred)
  const requiredBar=requested&&items.some(({drink})=>requested.unavailableDrinkIds?.includes(drink.id))?undefined:preferred
  return bars.filter(b=>isBarOpen(b,now)&&(!b.hourly||ordersInLastHour(orders,b.id,now)<b.hourly)&&(!requiredBar||b.id===requiredBar)&&items.every(i=>barCanServe(b,i.drink)))
    .map(bar=>({bar,wait:waitTime(bar,orders,items)}))
    .filter(({bar,wait})=>wait<bar.limit&&(wait<bar.limit*.7||count<=4))
    .sort((a,b)=>a.wait-b.wait)[0]
}
export function batching(orders:Order[],barId:string){
  const groups=new Map<string,{drink:Drink;quantity:number;codes:string[]}>()
  const queue=orders.filter(o=>o.barId===barId&&isPreparingOrder(o)).reverse().sort(compareBarQueue)
  for(const order of queue) for(const line of order.items.filter(i=>!i.done)){
    const group=groups.get(line.drink.id)??{drink:line.drink,quantity:0,codes:[]}
    group.quantity+=line.quantity
    group.codes.push(order.code)
    groups.set(line.drink.id,group)
  }
  return [...groups.values()].filter(g=>g.codes.length>1)
}
