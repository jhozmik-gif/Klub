import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {createInterface} from 'node:readline'
import {setTimeout as delay} from 'node:timers/promises'
import {parseArgs} from 'node:util'
import worker from '../dist/server/index.js'
import {localD1} from './local-db.mjs'

const {values:options}=parseArgs({options:{seconds:{type:'string',default:'600'},origin:{type:'string'},report:{type:'string'},'sites-token-stdin':{type:'boolean',default:false}}})
const duration=Number(options.seconds)
assert.ok(Number.isInteger(duration)&&duration>=20,'Use --seconds=600 for a full shift or a value of at least 20 for a rehearsal.')
const hosted=Boolean(options.origin)
const origin=hosted?new URL(options.origin).origin:'http://127.0.0.1:4173'
const siteHeaders={}
if(hosted){
 assert.ok(origin.startsWith('https://'),'Use an HTTPS beta URL.')
 assert.equal(duration,600,'Use a rehearsal on the in-memory worker.')
 if(options['sites-token-stdin']){
  const input=createInterface({input:process.stdin,terminal:false})
  for await(const line of input){siteHeaders['OAI-Sites-Authorization']='Bearer '+line.trim();break}
  process.stdin.pause()
 }
}
const db=hosted?undefined:localD1(':memory:')
const venue='epic-club-prague'
const timings=[3,5,7,9,31,42,55,78,79,80,81,109,128,146,162,183,184,185,196,211,231,251,277,278,279,315,344,369,389,402,420,444,480,500,531,553]
const scale=duration/600
let requests=0

function browser(){
 let cookie=''
 async function request(path,body,expected=200){
  const headers={...siteHeaders,origin,...(cookie?{cookie}:{}),...(body?{'Content-Type':'application/json'}:{})}
  const init={headers,redirect:'manual',signal:AbortSignal.timeout(15000),...(body?{method:'POST',body:JSON.stringify(body)}:{})}
  const response=hosted?await fetch(origin+path,init):await worker.fetch(new Request(origin+path,init),{DB:db})
  requests++
  const value=response.headers.getSetCookie().find(entry=>entry.startsWith('nq_demo='))
  if(value)cookie=value.split(';')[0]
  const data=response.headers.get('content-type')?.includes('application/json')?await response.json():await response.text()
  assert.ok([expected].flat().includes(response.status),`${path.split('?')[0]} returned ${response.status}${data?.error?' · '+data.error:''}`)
  return {status:response.status,data}
 }
 const api=(action,body,expected,query)=>request('/api/demo/'+action+'?'+new URLSearchParams({venue,...query}),body,expected)
 return {page:path=>request(path).then(result=>result.data),api,post:(action,body,expected)=>api(action,body,expected).then(result=>result.data),state:(view,expected)=>api('state',null,expected,{view}).then(result=>result.data)}
}

function ownOrder(state,id){
 const order=state.orders.find(order=>order.id===id)
 assert.ok(order,`Order missing in view: ${id}`)
 return order
}

async function run(){
 const owner=browser(),alex=browser(),nina=browser(),observer=browser()
 const bartenders=[{name:'Alex',persona:'alex',client:alex},{name:'Nina',persona:'nina',client:nina}]
 const guests=Array.from({length:12},browser)
 const routes=['/','/zakaznici/menu/'+venue,'/firmy/'+venue,'/bar/'+venue,'/bar/'+venue+'/vydej']
 for(const path of routes)assert.match(await observer.page(path),/\/beta\.js\?v=/)
 const startState=await owner.state('dashboard')
 assert.equal(startState.orders.length,0)
 assert.equal(startState.bars.length,2)
 assert.equal(startState.venueSlug,venue)
 assert.equal(startState.venueName,'EPIC Club Prague')
 await owner.post('shift-payment-mode',{noPayment:true})
 for(const bar of startState.bars)await owner.post('bar-settings',{id:bar.id,staff:1,limit:bar.limit,hourly:null,opens:null,closes:null})
 const staffInvite=(await owner.post('invite',{role:'staff'})).id
 const guestInvite=(await owner.post('invite',{role:'guest'})).id
 await Promise.all(bartenders.map(async({client,persona})=>{
  await client.post('join',{id:staffInvite})
  await client.post('profile',{app:'bar',method:'google',persona})
  assert.equal((await client.state('bartender')).betaRole,'staff')
 }))
 await Promise.all(guests.map(client=>client.post('join',{id:guestInvite})))
 await guests[0].state('bartender',403)
 await guests[0].state('dashboard',403)
 await guests[0].post('shift-payment-mode',{noPayment:false},403)
 const {menu,bars,settings}=await guests[0].state('menu')
 assert.equal(settings.noPayment,true)
 assert.deepEqual(bars.map(bar=>bar.staff),[1,1])
 const alcohol=menu.filter(drink=>drink.alcohol&&drink.stock),soft=menu.filter(drink=>!drink.alcohol&&drink.stock)
 assert.ok(alcohol.length&&soft.length)

 const startedAt=new Date(),start=performance.now()
 const elapsed=()=>Math.round((performance.now()-start)/100)/10
 const at=seconds=>delay(Math.max(0,seconds*scale*1000-(performance.now()-start)))
 let lastUpdate=0,active=0,peakActive=0,peakQueue=0,peakWaitSeconds=0,peakLoad=0,firstError
 const checks={etaMatches:0,ownerEtaMatches:0,resumeChecks:0,wrongCodeRejected:0,missingAgeRejected:0,parallelPickupRejected:0,handoffs:0,claimConflictRejected:0,idempotentCheckout:0}
 const queueTails=[Promise.resolve(),Promise.resolve()],tickets=[]
 const issuedBy=new Map(bartenders.map(({name})=>[name,0]))
 console.log(JSON.stringify({event:'start',target:hosted?'ChatGPT Sites Beta':'local beta',durationSeconds:duration,startedAt:startedAt.toISOString(),bars:bars.map(bar=>bar.name),bartenders:bartenders.map(actor=>actor.name),orders:timings.length}))

 async function finish(ticket,staff,other){
  const {id,guest,index,ageRequired}=ticket
  const transition=(client,expected,extra={})=>client.post('transition',{id,expected,...extra})
  await transition(staff.client,'paid')
  await transition(staff.client,'accepted')
  active++;peakActive=Math.max(peakActive,active)
  try{
   if(index===0){
    await other.client.post('transition',{id,expected:'preparing'},409)
    checks.claimConflictRejected++
   }
   if(index===timings.length-1){
    await staff.client.post('release-order',{id})
    await other.client.post('claim-order',{id})
    checks.handoffs++
    staff=other
   }
   const [barView,guestView]=await Promise.all([staff.client.state('bartender'),guest.state('menu')])
   const inPrep=ownOrder(barView,id),forGuest=ownOrder(guestView,id)
   assert.equal(inPrep.assignment.name,staff.name)
   assert.equal(inPrep.assignment.mine,true)
   assert.equal(inPrep.status,'preparing')
   assert.equal(forGuest.status,'preparing')
   assert.equal(typeof inPrep.estimate?.estimatedReadyAt,'number')
   assert.equal(forGuest.estimate?.estimatedReadyAt,inPrep.estimate.estimatedReadyAt)
   checks.etaMatches++
   if(index===0){
    const forOwner=ownOrder(await owner.state('dashboard'),id)
    assert.equal(forOwner.estimate?.estimatedReadyAt,inPrep.estimate.estimatedReadyAt)
    assert.equal(forOwner.pickup,undefined)
    checks.ownerEtaMatches++
   }
   await delay((15+index*7%16)*1000*scale)
   await transition(staff.client,'preparing')
  }finally{active--}
  const ready=ownOrder(await guest.state('menu'),id)
  assert.equal(ready.status,'ready')
  assert.match(ready.pickup,/^[0-9A-F]{10}$/)
  if(index===0){
   assert.match(await guest.page('/zakaznici/menu/'+venue+'?order='+encodeURIComponent(id)),/\/beta\.js\?v=/)
   const resumed=ownOrder(await guest.state('menu'),id)
   assert.equal(resumed.status,'ready')
   assert.equal(resumed.pickup,ready.pickup)
   checks.resumeChecks++
   await staff.client.post('transition',{id,expected:'ready',code:'WRONG',age:true},409)
   checks.wrongCodeRejected++
   const publicTicket=ownOrder(await observer.state('pickup'),id)
   assert.deepEqual(Object.keys(publicTicket).sort(),['barId','code','id','status'])
  }
  if(ageRequired&&checks.missingAgeRejected===0){
   await staff.client.post('transition',{id,expected:'ready',code:ready.pickup,age:false},409)
   checks.missingAgeRejected++
  }
  await delay((1+index%4)*1000*scale)
  const payload={id,expected:'ready',code:ready.pickup,age:ageRequired}
  if(index===8){
   const results=await Promise.all([staff.client.api('transition',payload,[200,409]),other.client.api('transition',payload,[200,409])])
   assert.deepEqual(results.map(result=>result.status).sort(),[200,409])
   checks.parallelPickupRejected++
  }else await staff.client.post('transition',payload)
  const completed=ownOrder(await guest.state('menu'),id)
  assert.equal(completed.status,'completed')
  assert.equal(completed.pickup,undefined)
  assert.ok(completed.completedAt>=completed.readyAt)
 }

 await observer.post('join',{id:guestInvite})
 for(const [index,second] of timings.entries()){
  await at(second)
  if(firstError)throw firstError
  const lane=index%2,bar=bars[lane],guest=guests[index%guests.length]
  const primary=(index%3===0?alcohol:soft)[index%(index%3===0?alcohol.length:soft.length)]
  const items=[{id:primary.id,quantity:1+Number(index%4===0)}]
  if(primary.alcohol&&index%2===0)items.push({id:soft[index%soft.length].id,quantity:1})
  const payload={key:crypto.randomUUID(),items,tip:0,promo:'',barId:bar.id,note:'Zátěžový test č. '+(index+1),vip:''}
  const {id}=await guest.post('checkout',payload)
  if(index<3){assert.equal((await guest.post('checkout',payload)).id,id);checks.idempotentCheckout++}
  const menuState=await guest.state('menu'),placed=ownOrder(menuState,id)
  assert.equal(placed.status,'paid','The operational queue must accept the order directly.')
  assert.equal(placed.total,0)
  assert.equal(placed.demoPaymentMethod,undefined)
  assert.equal(placed.barId,bar.id)
  assert.equal(placed.estimate?.estimatedReadyAt>0,true)
  peakQueue=Math.max(peakQueue,menuState.barLoads.reduce((count,row)=>count+row.queued,0))
  peakWaitSeconds=Math.max(peakWaitSeconds,...menuState.barLoads.map(row=>row.waitSeconds))
  peakLoad=Math.max(peakLoad,...menuState.barLoads.map(row=>row.load))
  const ticket={id,guest,index,firstEstimate:placed.estimate.estimatedReadyAt,ageRequired:primary.alcohol,count:items.reduce((sum,item)=>sum+item.quantity,0)}
  tickets.push(ticket)
  const otherLane=index===timings.length-1?queueTails[1-lane]:Promise.resolve()
  queueTails[lane]=Promise.all([queueTails[lane],otherLane]).then(()=>finish(ticket,bartenders[lane],bartenders[1-lane])).catch(error=>{firstError??=error})
  if(second-lastUpdate>=55){
   lastUpdate=second
   console.log(JSON.stringify({event:'progress',seconds:elapsed(),ordered:tickets.length,peakQueue,peakWaitSeconds}))
  }
 }
 await Promise.all(queueTails)
 if(firstError)throw firstError
 await at(600)
 const measuredSeconds=elapsed()
 const [dashboard,barView,pickup,activity]=await Promise.all([owner.state('dashboard'),alex.state('bartender'),observer.state('pickup'),guests[0].api('customer-activity').then(result=>result.data)])
 assert.ok(measuredSeconds>=duration)
 assert.equal(new Set(tickets.map(ticket=>ticket.id)).size,timings.length)
 assert.equal(dashboard.orders.length,timings.length)
 assert.equal(pickup.orders.length,0)
 assert.equal(barView.orders.length,0)
 assert.equal(barView.delivered.length,timings.length)
 assert.equal(dashboard.events.filter(event=>['checkout','paid','payment_failed','refund'].includes(event.kind)).length,0)
 assert.ok(dashboard.orders.every(order=>order.status==='completed'&&order.paidAt===undefined&&order.total===0&&order.fee===0))
 assert.equal(new Set(dashboard.orders.map(order=>order.readyAt)).size,timings.length)
 assert.equal(new Set(barView.delivered.map(ticket=>ticket.completedAt)).size,timings.length)
 assert.ok(barView.delivered.every((ticket,index,all)=>index===0||all[index-1].completedAt>ticket.completedAt))
 assert.equal(activity.completed,3)
 assert.equal(activity.points,300)
 await guests[0].post('review',{id:tickets[0].id,rating:5,note:''})
 await guests[0].post('review',{id:tickets[0].id,rating:5,note:''},409)
 const reviewed=(await guests[0].api('customer-activity')).data
 assert.equal(reviewed.reviews,1)
 assert.equal(reviewed.points,325)
 assert.ok((await owner.state('dashboard')).reviews[tickets[0].id])
 for(const ticket of barView.delivered){assert.ok(issuedBy.has(ticket.servedBy));issuedBy.set(ticket.servedBy,issuedBy.get(ticket.servedBy)+1)}
 assert.ok([...issuedBy.values()].every(count=>count>0))
 assert.equal(peakActive,2)
 const secondsToReady=dashboard.orders.map(order=>(order.readyAt-order.created)/1000).sort((a,b)=>a-b)
 const secondsToPickup=dashboard.orders.map(order=>(order.completedAt-order.created)/1000).sort((a,b)=>a-b)
 const readyTimes=new Map(dashboard.orders.map(order=>[order.id,order.readyAt]))
 const etaErrorSeconds=tickets.map(ticket=>(readyTimes.get(ticket.id)-ticket.firstEstimate)/1000).sort((a,b)=>a-b)
 const stats=values=>{
  const left=Math.floor((values.length-1)/2),right=Math.floor(values.length/2)
  return {min:+values[0].toFixed(1),median:+((values[left]+values[right])/2).toFixed(1),max:+values.at(-1).toFixed(1)}
 }
 const chronological=dashboard.orders.toReversed()
 const firstOrder=chronological[0].created
 const relative=value=>+((value-firstOrder)/1000).toFixed(2)
 const result={event:'passed',target:hosted?'ChatGPT Sites Beta':'local beta',venue:dashboard.venueName,startedAt:startedAt.toISOString(),durationSeconds:measuredSeconds,orders:dashboard.orders.length,drinks:tickets.reduce((sum,ticket)=>sum+ticket.count,0),guests:guests.length,issuedBy:Object.fromEntries(issuedBy),distinctReadyTimes:timings.length,distinctPickupTimes:timings.length,peakActive,peakQueue,peakWaitSeconds,peakLoad,secondsToReady:stats(secondsToReady),secondsToPickup:stats(secondsToPickup),etaErrorSeconds:stats(etaErrorSeconds),paymentAttempts:0,betaRevenueCzk:0,requests,checks,readyAndPickupSeconds:chronological.map((order,index)=>({number:index+1,bar:bars.find(bar=>bar.id===order.barId).name,received:relative(order.created),ready:relative(order.readyAt),issued:relative(order.completedAt)}))}
 if(options.report)await writeFile(options.report,JSON.stringify(result,null,2)+'\n')
 console.log(JSON.stringify({...result,readyAndPickupSeconds:undefined}))
}

try{await run()}finally{db?.close()}
