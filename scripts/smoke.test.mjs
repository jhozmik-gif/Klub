import * as assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import worker from '../dist/server/index.js'
import {localD1} from './local-db.mjs'

test('open beta starts a payment-free anonymous shift separate from the pilot',async()=>{
 const DB=localD1(':memory:')
 const origin='https://beta.test',env={DB,NOQUEUE_OPEN_BETA:'true'}
 const request=(path,body,cookie)=>worker.fetch(new Request(origin+path,{
  headers:{origin,...(cookie?{cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},
  ...(body?{method:'POST',body:JSON.stringify(body)}:{})
 }),env)
 try{
  const homepage=await request('/')
  assert.equal(homepage.status,302)
  assert.equal(homepage.headers.get('location'),'/firmy/epic-club-prague')
  const page=await request(homepage.headers.get('location'))
  assert.equal(page.status,200)
  assert.match(await page.text(),/data-open-beta="true"/)
  const cookie=page.headers.get('set-cookie').split(';')[0]
  const statePath='/api/demo/state?venue=epic-club-prague&view=menu'
  const {menu,settings,betaRole}=await (await request(statePath,null,cookie)).json()
  assert.equal(betaRole,'owner')
  assert.equal(settings.noPayment,true)
  const result=await request('/api/demo/checkout?venue=epic-club-prague',{
   key:crypto.randomUUID(),items:[{id:menu[0].id,quantity:1}],tip:0,promo:'',barId:'main',note:'',vip:''
  },cookie)
  assert.equal(result.status,200)
  const {id}=await result.json()
  const state=await (await request(statePath,null,cookie)).json()
  const order=state.orders.find(order=>order.id===id)
  assert.equal(order.noPayment,true)
  assert.equal(order.status,'paid')
  assert.equal((await (await request(statePath)).json()).orders.length,0)
  assert.equal((await request('/api/demo/pilot-shift-start?venue=epic-club-prague',{},cookie)).status,200)
  for(const path of ['/pilot','/pilot/firmy/epic-club-prague','/api/pilot/auth/session','/api/pilot/auth/return','/admin'])assert.equal((await request(path)).status,404,path)
 }finally{DB.close()}
})

test('public demo writes reject invalid origin, oversized JSON and exhausted budgets',async()=>{
 const DB=localD1(':memory:')
 const origin='https://beta.test',env={DB,NOQUEUE_OPEN_BETA:'true'}
 const path=origin+'/api/demo/pilot-shift-start?venue=epic-club-prague'
 const send=(body,requestOrigin=origin)=>worker.fetch(new Request(path,{method:'POST',headers:{origin:requestOrigin,'Content-Type':'application/json'},body}),env)
 try{
  assert.equal((await send('{}','https://outside.example.test')).status,403)
  assert.equal((await send(JSON.stringify({note:'a'.repeat(16*1024)}))).status,413)
  await DB.prepare('INSERT INTO beta_records (key, value) VALUES (?, ?)').bind('quota-public-writes',JSON.stringify({hour:Math.floor(Date.now()/3600000),count:4000})).run()
  assert.equal((await send('{}')).status,429)
  const record=await DB.prepare('SELECT count(*) AS count FROM beta_records').bind().first()
  assert.equal(record.count,1)
  const legal=await worker.fetch(new Request(origin+'/cookies'),env)
  assert.equal(legal.status,200)
  assert.equal(legal.headers.get('set-cookie'),null)
  assert.match(legal.headers.get('content-security-policy'),/script-src 'self'/)
 }finally{DB.close()}
})

test('the pilot serves only EPIC and requires its own Supabase session',async()=>{
 const DB=localD1(':memory:')
 const config={DB,NOQUEUE_PILOT_SUPABASE_URL:'https://pilot.example.test',NOQUEUE_PILOT_SUPABASE_KEY:'publishable-test',NOQUEUE_PILOT_OWNER_EMAIL:'owner@example.test'}
 const request=(path,env=config,headers={})=>worker.fetch(new Request('https://beta.test'+path,{headers}),env)
 try{
  assert.equal((await request('/pilot/firmy/epic-club-prague')).status,200)
  assert.equal((await request('/pilot/firmy/duplex')).status,404)
  assert.deepEqual(await (await request('/api/pilot/auth/session',{DB})).json(),{configured:false})
  assert.equal((await request('/api/pilot/state?view=dashboard',config,{cookie:'nq_demo='+'a'.repeat(48)})).status,401)
  assert.equal((await request('/api/pilot/state?view=dashboard',config,{cookie:'nq_epic_pilot='+'a'.repeat(48)})).status,401)
 }finally{DB.close()}
})

test('the pilot finishes an email link in a new browser after account confirmation',async(t)=>{
 const DB=localD1(':memory:')
 const origin='https://beta.test',email='owner@example.test'
 const config={DB,NOQUEUE_PILOT_SUPABASE_URL:'https://pilot.example.test',NOQUEUE_PILOT_SUPABASE_KEY:'publishable-test',NOQUEUE_PILOT_OWNER_EMAIL:email}
 const call=(action,body,extra={})=>worker.fetch(new Request(origin+'/api/pilot/auth/'+action,body?{
  method:'POST',headers:{origin,'Content-Type':'application/json',...extra},body:JSON.stringify(body)
 }:{headers:extra}),config)
 let redirectTo,challenge,exchanges=0
 const code='test-authorization-code'
 const provider=t.mock.method(globalThis,'fetch',async(address,options)=>{
  const url=new URL(address),body=JSON.parse(options.body)
  if(url.pathname==='/auth/v1/otp'){
   redirectTo=new URL(url.searchParams.get('redirect_to'))
   challenge=body.code_challenge
   assert.equal(body.email,email)
   return Response.json({})
  }
  assert.equal(url.pathname,'/auth/v1/token')
  assert.equal(url.searchParams.get('grant_type'),'pkce')
  assert.equal(body.auth_code,code)
  assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'),challenge)
  exchanges++
  return Response.json({expires_in:3600,user:{id:crypto.randomUUID(),email,email_confirmed_at:new Date().toISOString()}})
 })
 try{
  const requested=await call('otp',{email})
  assert.equal(requested.status,200)
  assert.equal(requested.headers.get('set-cookie'),null)
  assert.equal(redirectTo.origin,origin)
  assert.equal(redirectTo.pathname,'/api/pilot/auth/return')
  const flow=new URLSearchParams(redirectTo.hash.slice(1)).get('flow')
  assert.match(flow,/^[a-f0-9]{64}$/)
  const callback=await call('return?code='+code)
  assert.equal(callback.status,200)
  assert.equal(callback.headers.get('referrer-policy'),'no-referrer')
  assert.equal(callback.headers.get('set-cookie'),null)
  assert.deepEqual(await (await call('link-info',{flow})).json(),{email})
  assert.equal((await call('link',{code,flow},{origin:'https://other.example.test'})).status,403)
  assert.equal(exchanges,0)
  assert.equal((await (await call('session')).json()).user,null)
  const confirmed=await call('link',{code,flow})
  assert.equal(confirmed.status,200)
  const cookie=confirmed.headers.get('set-cookie').split(';')[0]
  assert.equal((await (await call('session',null,{cookie})).json()).user.role,'owner')
  assert.equal((await call('link',{code,flow})).status,401)
  assert.equal(exchanges,1)
 }finally{provider.mock.restore();DB.close()}
})

test('pilot email errors distinguish the project limit from a timed resend cooldown',async(t)=>{
 const DB=localD1(':memory:')
 const config={DB,NOQUEUE_PILOT_SUPABASE_URL:'https://pilot.example.test',NOQUEUE_PILOT_SUPABASE_KEY:'publishable-test',NOQUEUE_PILOT_OWNER_EMAIL:'owner@example.test'}
 const request=()=>worker.fetch(new Request('https://beta.test/api/pilot/auth/otp',{
  method:'POST',headers:{origin:'https://beta.test','Content-Type':'application/json'},body:JSON.stringify({email:'rate-test@example.test'})
 }),config)
 const limits=['email rate limit exceeded','For security purposes, you can only request this after 17 seconds.']
 const provider=t.mock.method(globalThis,'fetch',async()=>Response.json({error_code:'over_email_send_rate_limit',msg:limits.shift()},{status:429}))
 try{
  for(const expected of [/limit odesílání pro celý pilot/,/za 17 s/]){
   const response=await request()
   assert.equal(response.status,429)
   assert.match((await response.json()).error,expected)
  }
 }finally{provider.mock.restore();DB.close()}
})

test('only the beta shift owner can switch checkout to direct ordering without payments',async()=>{
 const DB=localD1(':memory:')
 const origin='https://beta.test',venue='epic-club-prague'
 function browser(){
  let cookie=''
  return async(action,body,expected=200,query={})=>{
   const response=await worker.fetch(new Request(origin+'/api/demo/'+action+'?'+new URLSearchParams({venue,...query}),{
    headers:{origin,cookie,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})
   }),{DB})
   const updated=response.headers.get('set-cookie')
   if(updated)cookie=updated.split(';')[0]
   assert.equal(response.status,expected,action)
   return response.json()
  }
 }
 try{
  const owner=browser(),guest=browser(),otherShift=browser()
  const {id:invite}=await owner('invite',{role:'guest'})
  await guest('join',{id:invite})
  await guest('shift-payment-mode',{noPayment:true},403)
  await owner('shift-payment-mode',{noPayment:true})
  assert.equal((await otherShift('state')).settings.noPayment,undefined)
  const {menu}=await owner('state')
  const items=[{id:menu[0].id,quantity:1}]
  const checkout={key:crypto.randomUUID(),items,tip:0,promo:'',barId:'main',note:'',vip:''}
  const {id}=await guest('checkout',checkout)
  assert.equal((await guest('checkout',checkout)).id,id)
  const state=await owner('state')
  assert.deepEqual(state.events,[])
  const order=state.orders.find(order=>order.id===id)
  assert.equal(order.noPayment,true)
  assert.equal(order.status,'paid')
  assert.equal(order.paidAt,undefined)
  assert.equal(order.total,0)
  assert.equal((await owner('state',null,200,{view:'bartender'})).orders[0].id,id)
  await owner('shift-payment-mode',{noPayment:false})
  const {id:next}=await guest('checkout',{...checkout,key:crypto.randomUUID()})
  assert.equal((await owner('state')).orders.find(order=>order.id===next).status,'pending_payment')
 }finally{DB.close()}
})

test('the pilot owner starts an autonomous ten-minute shift with distinct pickups and no payments',async(t)=>{
 const DB=localD1(':memory:')
 const start=Date.parse('2026-12-05T19:00:00Z'),origin='https://beta.test',project='https://pilot.example.test'
 const ownerEmail='owner@example.test',ownerCookie='a'.repeat(48),guestCookie='b'.repeat(48)
 const config={DB,NOQUEUE_PILOT_SUPABASE_URL:project,NOQUEUE_PILOT_SUPABASE_KEY:'publishable-test',NOQUEUE_PILOT_OWNER_EMAIL:ownerEmail}
 t.mock.timers.enable({apis:['Date'],now:start})
 const record=DB.prepare('INSERT INTO beta_records (key, value) VALUES (?, ?)')
 for(const [cookie,email] of [[ownerCookie,ownerEmail],[guestCookie,'guest@example.test']]){
  await record.bind('pilot-session-'+cookie,JSON.stringify({id:crypto.randomUUID(),email,name:'Test',issuer:project+'/auth/v1/',expires:start+3600000})).run()
 }
 async function request(action,cookie,post,expected=200){
  const response=await worker.fetch(new Request(origin+'/api/pilot/'+action,{
   headers:{origin,cookie:'nq_epic_pilot='+cookie,...(post?{'Content-Type':'application/json'}:{})},
   ...(post?{method:'POST',body:JSON.stringify(post)}:{})
  }),config)
  assert.equal(response.status,expected,action)
  return response.json()
 }
 try{
  await request('pilot-shift-start','',{},401)
  await request('pilot-shift-start',guestCookie,{},403)
  await request('pilot-shift-start',ownerCookie,{})
  await request('pilot-shift-start',ownerCookie,{},409)
  const state=()=>request('state?view=dashboard',ownerCookie)
  const initialized=await state()
  assert.equal(initialized.orders.length,0)
  assert.equal(initialized.pilotShift.endsAt-initialized.pilotShift.startedAt,600000)
  t.mock.timers.setTime(start+11_000)
  await Promise.all([request('pilot-shift-tick',ownerCookie,{}),request('pilot-shift-tick',ownerCookie,{})])
  assert.equal((await state()).orders.length,4)
  for(let second=60;second<=601;second+=60){
   t.mock.timers.setTime(start+second*1000+2000)
   await request('pilot-shift-tick',ownerCookie,{})
  }
  for(let retry=0;retry<7;retry++)await request('pilot-shift-tick',ownerCookie,{})
  const result=await state()
  assert.equal(result.pilotShift.status,'complete')
  assert.equal(result.pilotShift.blocked,0)
  assert.equal(result.orders.length,36)
  assert.equal(new Set(result.orders.map(order=>order.completedAt)).size,36)
  assert.deepEqual(new Set(result.orders.map(order=>order.servedBy)),new Set(['Alex (test)','Nina (test)']))
  assert.ok(result.orders.every(order=>order.testRun===result.pilotShift.id&&order.status==='completed'&&order.total===0&&order.noPayment))
  assert.deepEqual(result.events,[])
 }finally{DB.close();t.mock.timers.reset()}
})

test('pilot team changes apply to verified accounts and their existing sessions',async()=>{
 const DB=localD1(':memory:')
 const origin='https://beta.test',project='https://pilot.example.test',ownerEmail='owner@example.test'
 const ownerCookie='a'.repeat(48),staffCookie='b'.repeat(48),legacyCookie='c'.repeat(48)
 const staffEmail='bartender@example.test',legacyEmail='legacy@example.test'
 const config={DB,NOQUEUE_PILOT_SUPABASE_URL:project,NOQUEUE_PILOT_SUPABASE_KEY:'publishable-test',NOQUEUE_PILOT_OWNER_EMAIL:ownerEmail,NOQUEUE_PILOT_STAFF_EMAILS:legacyEmail}
 const record=DB.prepare('INSERT INTO beta_records (key, value) VALUES (?, ?)')
 for(const [cookie,email] of [[ownerCookie,ownerEmail],[staffCookie,staffEmail],[legacyCookie,legacyEmail]]){
  await record.bind('pilot-session-'+cookie,JSON.stringify({id:crypto.randomUUID(),email,name:'Ověřený účet',issuer:project+'/auth/v1/',expires:Date.now()+3600000})).run()
 }
 async function request(action,cookie,post,expected=200){
  const response=await worker.fetch(new Request(origin+'/api/pilot/'+action,{
   headers:{origin,cookie:'nq_epic_pilot='+cookie,...(post?{'Content-Type':'application/json'}:{})},
   ...(post?{method:'POST',body:JSON.stringify(post)}:{})
  }),config)
  assert.equal(response.status,expected,action)
  return response.json()
 }
 try{
  await request('team',staffCookie,null,403)
  await request('state?view=bartender',staffCookie,null,403)
  await request('team',ownerCookie,{action:'add',email:staffEmail.toUpperCase(),name:'Jana Nová'})
  assert.deepEqual((await request('auth/session',staffCookie)).user,{role:'staff',name:'Jana Nová'})
  await request('state?view=bartender',staffCookie)
  const product={id:crypto.randomUUID(),name:'Domácí limonáda',en:'Homemade lemonade',description:'Citron a máta',category:'Nealko',price:8900,ml:300,seconds:30,vat:21,alcohol:false,allergens:[],preparation:'30 ml citronu, dolít sodou.'}
  await request('menu',staffCookie,product,403)
  await request('preparation-settings',staffCookie,{enabled:true},403)
  await request('menu?venue=duplex',ownerCookie,product)
  await request('menu?venue=duplex',ownerCookie,product)
  const added=(await request('state?view=menu',staffCookie)).menu.filter(drink=>drink.id===product.id)
  assert.equal(added.length,1)
  assert.equal(added[0].description,product.description)
  assert.equal(added[0].price,product.price)
  assert.equal(added[0].preparation,undefined)
  assert.equal((await request('state?view=dashboard',ownerCookie)).preparation.recipes[product.id],product.preparation)
  await request('preparation-settings',ownerCookie,{enabled:true})
  const ordinary=await worker.fetch(new Request(origin+'/api/demo/state?venue=duplex&view=menu'),config).then(response=>response.json())
  assert.ok(!ordinary.menu.some(drink=>drink.id===product.id))
  await request('stock',ownerCookie,{id:product.id,stock:false})
  assert.equal((await request('state?view=menu',staffCookie)).menu.find(drink=>drink.id===product.id).stock,false)
  await request('team',staffCookie,{action:'remove',email:legacyEmail},403)
  await request('team',ownerCookie,{action:'rename',email:staffEmail,name:'Jana Nováková'})
  const {menu}=await request('state?view=menu',ownerCookie)
  const {id}=await request('checkout',ownerCookie,{key:crypto.randomUUID(),items:[{id:menu[0].id,quantity:1}],tip:0,promo:'',barId:'main',note:'',vip:''})
  await request('pay',ownerCookie,{id})
  await request('transition',staffCookie,{id,expected:'paid'})
  const board=await request('state?view=bartender',staffCookie)
  const claimed=board.orders.find(order=>order.id===id)
  assert.match(board.preparation.recipes[menu[0].id],/šejkru/)
  assert.equal(claimed.assignment.name,'Jana Nováková')
  for(const expected of ['accepted','preparing'])await request('transition',staffCookie,{id,expected})
  const ready=(await request('state?view=menu',ownerCookie)).orders.find(order=>order.id===id)
  const lookup=await request('pickup-lookup',staffCookie,{code:ready.pickup})
  assert.equal(lookup.id,id)
  assert.equal(lookup.ageRequired,true)
  await request('transition',staffCookie,{id,expected:'ready',code:ready.pickup,age:true})
  await request('team',ownerCookie,{action:'remove',email:staffEmail})
  await request('team',ownerCookie,{action:'remove',email:legacyEmail})
  assert.equal((await request('auth/session',staffCookie)).user.role,'guest')
  assert.equal((await request('auth/session',legacyCookie)).user.role,'guest')
  await request('transition',staffCookie,{id,expected:'accepted'},403)
  await request('pickup-lookup',staffCookie,{code:ready.pickup},403)
  assert.deepEqual((await request('team',ownerCookie)).members,[])
 }finally{DB.close()}
})

test('a lost checkout response recovers the same order, stock routes new tickets and scanning respects roles',async()=>{
 const DB=localD1(':memory:'),origin='https://beta.test',venue='epic-club-prague'
 const env={DB,NOQUEUE_OPEN_BETA:'true'}
 function browser(previousCookie=''){
  let cookie=previousCookie
  async function send(action,body,expected=200,slug=venue){
   const join=action.includes('?')?'&':'?'
   const response=await worker.fetch(new Request(origin+'/api/demo/'+action+join+'venue='+slug,{
    headers:{origin,cookie,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})
   }),env)
   cookie=response.headers.get('set-cookie')?.split(';')[0]??cookie
   assert.equal(response.status,expected,action)
   return response.json()
  }
  return {send,cookie:()=>cookie}
 }
 try{
  const owner=browser(),firstHost=browser(),guest=browser(),staff=browser(),colleague=browser()
  const guestInvite=(await owner.send('invite',{role:'guest'})).id
  await guest.send('join',{id:guestInvite})
  await staff.send('join',{id:(await owner.send('invite',{role:'staff'})).id})
  await staff.send('profile',{app:'bar',method:'google',persona:'nina'})
  const staffInvite=(await owner.send('invite',{role:'staff'})).id
  const {members}=await owner.send('shift-staff')
  assert.deepEqual(members.map(member=>member.name),['Nina'])
  assert.ok(members[0].expires>Date.now())
  await staff.send('shift-staff',null,403)
  await guest.send('shift-staff',null,403)
  const menu=await guest.send('state?view=menu')
  const drink=menu.menu.find(item=>!item.alcohol)
  const firstBar=menu.recommendedBar.id,alternate=menu.bars.find(bar=>bar.id!==firstBar)
  const payload={key:crypto.randomUUID(),scope:menu.checkoutScope,items:[{id:drink.id,quantity:1}],tip:0,promo:'',barId:firstBar,note:'',vip:''}
  const status='checkout-status?'+new URLSearchParams({key:payload.key,scope:payload.scope})
  assert.deepEqual(await guest.send(status),{order:null})
  // The write arrives at the server, but the client never receives the response.
  await guest.send('checkout',payload)
  const reopened=browser(guest.cookie())
  const {order:receipt}=await reopened.send(status)
  assert.equal(receipt.noPayment,true)
  assert.deepEqual(await reopened.send('checkout',payload),receipt)
  assert.equal((await owner.send('state?view=dashboard')).orders.length,1)
  await firstHost.send(status,null,409)
  await reopened.send('checkout',payload,409,'duplex')
  await reopened.send('bar-stock',{barId:firstBar,id:drink.id,stock:false},403)
  await staff.send('bar-stock',{barId:firstBar,id:drink.id,stock:false})
  const {id:routed}=await reopened.send('checkout',{...payload,key:crypto.randomUUID()})
  const board=await staff.send('state?view=bartender')
  assert.equal(board.orders.find(order=>order.id===receipt.id).barId,firstBar)
  assert.equal(board.orders.find(order=>order.id===routed).barId,alternate.id)
  assert.deepEqual(board.bars.find(bar=>bar.id===firstBar).unavailableDrinkIds,[drink.id])
  assert.deepEqual(board.orders.find(order=>order.id===receipt.id).issue,{status:'open',drinks:[drink.name],acknowledged:false})
  assert.equal(board.orders.find(order=>order.id===routed).issue,undefined)
  const affectedPickup=(await firstHost.send('state?view=pickup')).orders
  assert.ok(!affectedPickup.some(order=>order.id===receipt.id))
  const displayedPickup=(await reopened.send('state?view=pickup')).orders.find(order=>order.id===receipt.id)
  assert.equal(displayedPickup.issueOpen,true)
  assert.equal(displayedPickup.issue,undefined)
  await colleague.send('join',{id:staffInvite})
  await colleague.send('profile',{app:'bar',method:'google',persona:'alex'})
  await reopened.send('order-issue',{id:receipt.id,step:'claim'},403)
  await staff.send('transition',{id:receipt.id,expected:'paid'},409)
  await staff.send('batch',{barId:firstBar,drinkId:drink.id},409)
  await staff.send('order-issue',{id:receipt.id,step:'claim'})
  await colleague.send('order-issue',{id:receipt.id,step:'claim'},409)
  await colleague.send('order-issue',{id:receipt.id,step:'handoff'},403)
  await staff.send('order-issue',{id:receipt.id,step:'handoff'})
  await colleague.send('order-issue',{id:receipt.id,step:'claim'})
  assert.equal((await owner.send('state?view=dashboard')).orders.find(order=>order.id===receipt.id).issueHandler,'Alex')
  await colleague.send('order-issue',{id:receipt.id,step:'resolve'},409)
  await colleague.send('order-issue',{id:receipt.id,step:'cancel'},400)
  const reason='Nápoj na tomto baru došel.'
  await colleague.send('order-issue',{id:receipt.id,step:'cancel',reason})
  const cancelled=(await reopened.send('customer-activity')).orders.find(order=>order.id===receipt.id)
  assert.equal(cancelled.status,'cancelled')
  assert.equal(cancelled.issue.reason,reason)
  assert.equal(cancelled.issueHandler,undefined)
  assert.equal((await reopened.send('state?view=menu')).orders.find(order=>order.id===receipt.id).pickup,undefined)
  await staff.send('bar-stock',{barId:alternate.id,id:drink.id,stock:false})
  await reopened.send('checkout',{...payload,key:crypto.randomUUID()},409)
  assert.equal((await owner.send('state?view=dashboard')).orders.length,2)
  await staff.send('bar-stock',{barId:alternate.id,id:drink.id,stock:true})
  assert.equal((await staff.send('state?view=bartender')).orders.find(order=>order.id===routed).issueCanResolve,true)
  await staff.send('order-issue',{id:routed,step:'resolve'},409)
  await staff.send('order-issue',{id:routed,step:'claim'})
  await staff.send('order-issue',{id:routed,step:'resolve'})
  const resolved=(await reopened.send('customer-activity')).orders.find(order=>order.id===routed)
  assert.equal(resolved.issue.status,'resolved')
  assert.ok(resolved.estimate.estimatedReadyAt>=resolved.issue.resolvedAt)
  const code=(await reopened.send('state?view=menu')).orders.find(order=>order.id===routed).pickup
  await reopened.send('pickup-lookup',{code},403)
  assert.match((await staff.send('pickup-lookup',{code},409)).error,/ještě není připravena/)
  for(const expected of ['paid','accepted','preparing'])await staff.send('transition',{id:routed,expected})
  assert.equal((await staff.send('pickup-lookup',{code:'WRONG'},409)).code,'invalid_pickup_code')
  assert.deepEqual(await staff.send('pickup-lookup',{code}),{
   id:routed,code:board.orders.find(order=>order.id===routed).code,barId:alternate.id,ageRequired:false,items:[{name:drink.name,quantity:1}]
  })
  await staff.send('transition',{id:routed,expected:'ready',code,age:false})
  assert.match((await staff.send('pickup-lookup',{code},409)).error,/už byla vydána/)
  const {id:otherInvite}=await firstHost.send('invite',{role:'guest'})
  await reopened.send('join',{id:otherInvite})
  const rejected=await reopened.send('checkout',payload,409)
  assert.equal(rejected.code,'checkout_scope_changed')
  assert.equal((await firstHost.send('state?view=dashboard')).orders.length,0)
  await staff.send('leave',{})
  await colleague.send('leave',{})
  assert.deepEqual((await owner.send('shift-staff')).members,[])
 }finally{DB.close()}
})

test('private beta supports a shared shift, simulated payment and protected pickup',async()=>{
 const DB=localD1(':memory:')
 function browser(){
  let cookie=''
  return async(path,body,expected=200)=>{
   const response=await worker.fetch(new Request('https://beta.test'+path,{
    headers:{origin:'https://beta.test',cookie,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})
   }),{DB})
   const updated=response.headers.get('set-cookie')
   if(updated)cookie=updated.split(';')[0]
   assert.equal(response.status,expected,path)
   return response.json()
  }
 }
 try{
  const owner=browser(),guest=browser(),staff=browser(),unrelated=browser()
  await owner('/api/demo/state?view=dashboard')
  const {id:invite}=await owner('/api/demo/invite',{role:'guest'})
  const {id:staffInvite}=await owner('/api/demo/invite',{role:'staff'})
  await guest('/api/demo/join',{id:invite})
  await staff('/api/demo/join',{id:staffInvite})
  await guest('/api/demo/state?view=dashboard',null,403)
  await guest('/api/demo/stock',{id:'1',stock:false},403)
  const {id}=await guest('/api/demo/checkout',{key:crypto.randomUUID(),items:[{id:'1',quantity:1}],tip:1000,promo:'ECLIPSE10',barId:'',note:'Bez ledu',vip:''})
  await guest('/api/demo/pay',{id,method:'unknown'},400)
  assert.deepEqual(await guest('/api/demo/pay',{id,outcome:'decline',method:'google_pay'}),{ok:false,declined:true})
  const pending=(await guest('/api/demo/state?view=menu')).orders.find(o=>o.id===id)
  assert.equal(pending.status,'pending_payment')
  assert.equal(pending.pickup,undefined)
  assert.equal(pending.demoPaymentMethod,undefined)
  await guest('/api/demo/pay',{id,outcome:'approve',method:'apple_pay'})
  await guest('/api/demo/pay',{id,outcome:'approve',method:'google_pay'})
  const order=(await guest('/api/demo/state?view=menu')).orders.find(o=>o.id===id)
  assert.match(order.pickup,/^[A-F0-9]{10}$/)
  assert.notEqual(order.pickup,order.code)
  assert.equal(order.total,20710)
  assert.equal(order.demoPaymentMethod,'apple_pay')
  const isolated=(await unrelated('/api/demo/state?view=menu')).orders.find(o=>o.id===id)
  assert.equal(isolated,undefined)
  const ticket=(await staff('/api/demo/state?view=bartender')).orders.find(o=>o.id===id)
  assert.equal(ticket.note,'Bez ledu')
  assert.equal(ticket.pickup,undefined)
  for(const expected of ['paid','accepted','preparing'])await staff('/api/demo/transition',{id,expected})
  const publicTicket=(await owner('/api/demo/state?view=pickup')).orders.find(o=>o.id===id)
  assert.deepEqual(Object.keys(publicTicket).sort(),['barId','code','id','status'])
  const wrongCode=await staff('/api/demo/transition',{id,expected:'ready',code:order.code,age:false},409)
  assert.equal(wrongCode.code,'invalid_pickup_code')
  assert.match(wrongCode.error,/kód nefunguje/)
  const missingAge=await staff('/api/demo/transition',{id,expected:'ready',code:order.pickup,age:false},409)
  assert.equal(missingAge.code,'pickup_age_required')
  assert.equal((await guest('/api/demo/state?view=menu')).orders.find(o=>o.id===id).status,'ready')
  await staff('/api/demo/transition',{id,expected:'ready',code:order.pickup,age:true})
  await owner('/api/demo/refund',{id,value:1000})
  await owner('/api/demo/refund',{id,value:19710})
  const result=await owner('/api/demo/state?view=dashboard')
  assert.equal(result.orders.find(o=>o.id===id).status,'refunded')
  assert.equal(result.events.filter(e=>e.kind==='paid').length,1)
  await owner('/api/leads',{name:'Test beta',email:'beta@example.test',venue:'Eclipse',message:'Testovací poptávka',kind:'demo'})
  assert.equal((await owner('/api/demo/state?view=dashboard')).leads[0].message,'Testovací poptávka')
 }finally{DB.close()}
})

test('cross-browser group orders release reservations on cancellation and avoid duplicate payment',async()=>{
 const DB=localD1(':memory:')
 function browser(){
  let cookie=''
  return async(action,body)=>{
   const response=await worker.fetch(new Request('https://beta.test/api/demo/'+action,{
    headers:{origin:'https://beta.test',cookie,'Content-Type':'application/json'},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})
   }),{DB})
   const updated=response.headers.get('set-cookie')
   if(updated)cookie=updated.split(';')[0]
   return {status:response.status,data:await response.json()}
  }
 }
 try{
  const host=browser(),friend=browser()
  const {data:{id}}=await host('group-create',{})
  assert.equal((await friend('group-join',{id})).status,200)
  await host('group-add',{id,drinkId:'1',quantity:1})
  await friend('group-add',{id,drinkId:'1',quantity:2})
  assert.equal((await friend('group?id='+id)).data.shared.length,2)
  const payload={key:crypto.randomUUID(),items:[{id:'1',quantity:3}],tip:0,promo:'',barId:'',note:'',vip:'',groupId:id,groupAll:true}
  assert.equal((await friend('checkout',payload)).status,403)
  const first=(await host('checkout',payload)).data.id
  assert.ok(first)
  assert.equal((await host('checkout',payload)).data.id,first)
  assert.equal((await friend('group-add',{id,drinkId:'1',quantity:3})).status,409)
  assert.equal((await host('cancel',{id:first})).status,200)
  const second=(await host('checkout',{...payload,key:crypto.randomUUID()})).data.id
  assert.notEqual(second,first)
  assert.equal((await host('pay',{id:second})).status,200)
  assert.deepEqual((await friend('group?id='+id)).data.shared,[])
  assert.equal((await host('state?view=menu')).data.orders.find(o=>o.id===second).demoPaymentMethod,'card')
 }finally{DB.close()}
})

test('Starter allows a second bar and a card payment',async()=>{
 const DB=localD1(':memory:')
 let cookie=''
 async function request(action,body){
  const response=await worker.fetch(new Request('https://beta.test/api/demo/'+action,{
   headers:{origin:'https://beta.test',cookie,'Content-Type':'application/json'},
   ...(body?{method:'POST',body:JSON.stringify(body)}:{})
  }),{DB})
  cookie=response.headers.get('set-cookie')?.split(';')[0]??cookie
  return {status:response.status,data:await response.json()}
 }
 try{
  const {data:initial}=await request('state?view=dashboard')
  await request('settings',initial.settings)
  const key='demo-'+cookie.slice('nq_demo='.length)
  const {value}=await DB.prepare('SELECT value FROM beta_records WHERE key = ?').bind(key).first()
  const state=JSON.parse(value)
  state.bars=state.bars.slice(0,1)
  await DB.prepare('UPDATE beta_records SET value = ? WHERE key = ?').bind(JSON.stringify(state),key).run()
  assert.equal((await request('settings',{...state.settings,plan:'Starter',price:499})).status,200)
  assert.equal((await request('create-bar',{name:'Druhý bar',staff:1,limit:10})).status,200)
  assert.equal((await request('create-bar',{name:'Třetí bar',staff:1,limit:10})).status,409)
  const {data:dashboard}=await request('state?view=dashboard')
  assert.equal(dashboard.bars.length,2)
  const {id:barId}=dashboard.bars.find(bar=>bar.name==='Druhý bar')
  const {data:{id}}=await request('checkout',{key:crypto.randomUUID(),items:[{id:'1',quantity:1}],tip:0,promo:'',barId,note:'',vip:''})
  assert.equal((await request('pay',{id,method:'card'})).status,200)
  const {data:menu}=await request('state?view=menu')
  const order=menu.orders.find(order=>order.id===id)
  assert.equal(order.barId,barId)
  assert.equal(order.demoPaymentMethod,'card')
  assert.equal(order.status,'paid')
 }finally{DB.close()}
})

test('venue apps share one order between customer, staff and company and isolate other venues',async()=>{
 const DB=localD1(':memory:')
 const origin='https://beta.test'
 function browser(){
  let cookie=''
  return async(path,body,expected=200)=>{
   const response=await worker.fetch(new Request(origin+path,{
    headers:{origin,cookie,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})
   }),{DB})
   cookie=response.headers.get('set-cookie')?.split(';')[0]??cookie
   assert.equal(response.status,expected,path)
   return response.headers.get('Content-Type')?.includes('json')?response.json():response.text()
  }
 }
 const demo=(venue,action,query={})=>'/api/demo/'+action+'?'+new URLSearchParams({venue,...query})
 const epic=(action,query)=>demo('epic-club-prague',action,query)
 const duplex=(action,query)=>demo('duplex',action,query)
 const state=(view)=>epic('state',{view})
 try{
  const company=browser(),customer=browser(),bar=browser(),uninvited=browser()
  for(const [path,title] of [['/zakaznici','Zákazníci'],['/firmy','Pro firmy'],['/bar','Pro bar'],['/menu/epic-club-prague','EPIC Club Prague'],['/firmy/duplex','DupleX'],['/bar/noqueue-festival','NOQUEUE Festival']]){
   assert.ok((await company(path)).includes(`<title>${title}`),path)
  }
  await company('/bar/neexistuje',null,404)
  await company(demo('neexistuje','state'),null,404)
  const {id:customerInvite}=await company(epic('invite'),{role:'guest'})
  const {id:barInvite}=await company(epic('invite'),{role:'staff'})
  await customer(duplex('join'),{id:customerInvite},404)
  await customer(epic('join'),{id:customerInvite})
  await bar(epic('join'),{id:barInvite})
  await customer(state('dashboard'),null,403)
  await bar(state('dashboard'),null,403)
  const catalog=await customer(state('menu'))
  const otherCatalog=await customer(duplex('state',{view:'menu'}))
  assert.equal(catalog.venueName,'EPIC Club Prague')
  assert.equal(otherCatalog.venueName,'DupleX')
  assert.notDeepEqual(catalog.bars,otherCatalog.bars)
  assert.notDeepEqual(catalog.menu,otherCatalog.menu)
  const item=catalog.menu.find(drink=>!drink.alcohol)
  const barId=catalog.bars.at(-1).id
  const initialGuides=(await company(state('dashboard'))).preparation
  assert.equal(initialGuides.enabled,false)
  assert.ok(initialGuides.recipes[item.id])
  const guide='20 ml zázvorového sirupu. Limeta, led a soda.'
  await bar(epic('preparation-settings'),{enabled:true},403)
  await company(epic('menu'),{...item,preparation:'x'.repeat(501)},400)
  await company(epic('menu'),{...item,preparation:guide})
  await company(epic('preparation-settings'),{enabled:true})
  const {id}=await customer(epic('checkout'),{key:crypto.randomUUID(),items:[{id:item.id,quantity:1}],tip:0,promo:'',barId,note:'',vip:''})
  assert.deepEqual((await bar(state('bartender'))).orders,[])
  await customer(epic('pay'),{id,method:'card'})
  const queue=await bar(state('bartender'))
  assert.deepEqual(queue.orders.map(order=>[order.id,order.status,order.barId]),[[id,'paid',barId]])
  assert.deepEqual(queue.preparation,{enabled:true,recipes:{[item.id]:guide}})
  assert.equal((await company(duplex('state',{view:'dashboard'}))).preparation.enabled,false)
  const customerView=await customer(state('menu'))
  assert.equal(customerView.preparation,undefined)
  assert.ok(!JSON.stringify(customerView).includes(guide))
  const order=customerView.orders.find(order=>order.id===id)
  assert.equal(order.demoPaymentMethod,'card')
  assert.equal(order.total,item.price)
  await company(epic('preparation-settings'),{enabled:false})
  assert.equal((await bar(state('bartender'))).preparation,undefined)
  assert.equal((await company(state('dashboard'))).preparation.recipes[item.id],guide)
  await company(epic('preparation-settings'),{enabled:true})
  assert.equal((await bar(state('bartender'))).preparation.recipes[item.id],guide)
  await company(epic('menu'),{...item,preparation:''})
  assert.deepEqual((await bar(state('bartender'))).preparation.recipes,{})
  for(const expected of ['paid','accepted','preparing'])await bar(epic('transition'),{id,expected})
  assert.equal((await customer(state('menu'))).orders.find(order=>order.id===id).status,'ready')
  assert.equal((await company(state('pickup'))).orders.find(order=>order.id===id).status,'ready')
  await bar(epic('transition'),{id,expected:'ready',code:order.pickup,age:false})
  const orders=(await company(state('dashboard'))).orders
  assert.deepEqual(orders.map(order=>[order.id,order.status,order.total]),[[id,'completed',item.price]])
  assert.deepEqual((await company(duplex('state',{view:'dashboard'}))).orders,[])
  assert.deepEqual((await uninvited(state('dashboard'))).orders,[])
  await customer(duplex('pay'),{id},404)
 }finally{DB.close()}
})

test('mobile profiles, completed orders, reviews and points persist without changing shift permissions',async()=>{
 const DB=localD1(':memory:')
 const origin='https://beta.test'
 function browser(){
  let cookie=''
  return async(path,body,expected=200)=>{
   const response=await worker.fetch(new Request(origin+path,{
    headers:{origin,cookie,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})
   }),{DB})
   cookie=response.headers.get('set-cookie')?.split(';')[0]??cookie
   assert.equal(response.status,expected,path)
   return response.headers.get('content-type')?.includes('json')?response.json():response.text()
  }
 }
 const api=(action,query={})=>'/api/demo/'+action+'?'+new URLSearchParams({venue:'epic-club-prague',...query})
 try{
  const company=browser(),customer=browser(),staff=browser()
  for(const [route,manifest] of [['/zakaznici','/manifest.webmanifest'],['/firmy','/firmy.webmanifest'],['/bar','/bar.webmanifest']]){
   assert.ok((await customer(route)).includes('rel="manifest" href="'+manifest+'?v='))
   const config=await customer(manifest)
   assert.equal(config.start_url,route)
   assert.equal(config.display,'standalone')
  }
  for(const page of ['/zakaznici/profil','/zakaznici/objednavky','/zakaznici/menu/epic-club-prague','/firmy/profil','/bar/profil','/bar/epic-club-prague/vydej'])await customer(page)
  await customer(api('profile'),{app:'customer',method:'email',persona:'alex',code:'000000'},400)
  await customer(api('profile'),{app:'customer',method:'email',persona:'alex',code:'246810'})
  assert.deepEqual(await customer(api('profile',{app:'customer'})),{profile:{method:'email',persona:'alex'}})
  await customer(api('profile'),{app:'customer',method:'phone',persona:'sam',code:'246810'})
  assert.deepEqual(await customer(api('profile',{app:'customer'})),{profile:{method:'phone',persona:'sam'}})
  assert.deepEqual(await customer(api('profile',{app:'company'})),{profile:null})
  await company(api('profile'),{app:'company',method:'apple',persona:'alex'},400)
  await company(api('profile'),{app:'company',method:'apple',persona:'tereza'})
  await staff(api('profile'),{app:'bar',method:'google',persona:'nina'})
  const {id:guestInvite}=await company(api('invite'),{role:'guest'})
  const {id:staffInvite}=await company(api('invite'),{role:'staff'})
  await customer(api('join'),{id:guestInvite})
  await staff(api('join'),{id:staffInvite})
  await customer(api('state',{view:'dashboard'}),null,403)
  await staff(api('state',{view:'dashboard'}),null,403)
  const menu=await customer(api('state',{view:'menu'}))
  const item=menu.menu.find(item=>!item.alcohol)
  const {id}=await customer(api('checkout'),{key:crypto.randomUUID(),items:[{id:item.id,quantity:1}],tip:0,promo:'',barId:'',note:'',vip:''})
  await customer(api('pay'),{id,method:'card'})
  await customer(api('review'),{id,rating:5,note:''},409)
  await company(api('review'),{id,rating:1,note:''},404)
  for(const expected of ['paid','accepted','preparing'])await staff(api('transition'),{id,expected})
  const ready=(await customer(api('state',{view:'menu'}))).orders.find(order=>order.id===id)
  await staff(api('transition'),{id,expected:'ready',code:ready.pickup,age:false})
  const completed=await customer(api('customer-activity'))
  assert.equal(completed.completed,1)
  assert.equal(completed.points,100)
  assert.equal(completed.orders[0].status,'completed')
  await customer(api('leave'),{})
  const rating={id,rating:5,note:'Rychlý výdej'}
  await customer(api('review'),rating)
  await customer(api('review'),rating,409)
  const activeProfile=await customer(api('customer-activity'))
  assert.equal(activeProfile.points,125)
  assert.equal(activeProfile.reviews,1)
  assert.equal(activeProfile.orders[0].review.note,rating.note)
  assert.equal((await company(api('state',{view:'dashboard'}))).reviews[id].rating,5)
  assert.deepEqual((await company(api('state',{view:'menu'}))).reviewSummary,{count:1,average:5})
  assert.deepEqual((await company(api('customer-activity'))).orders,[])
  await customer(api('profile-signout'),{app:'customer'})
  assert.deepEqual(await customer(api('profile',{app:'customer'})),{profile:null})
  assert.equal((await customer(api('customer-activity'))).points,125)
 }finally{DB.close()}
})

test('bar load and countdown track paid work, parallel capacity and confirmed pickup',async()=>{
 const DB=localD1(':memory:')
 const origin='https://beta.test'
 let hostCookie=''
 function browser(host=false){
  let cookie=''
  return async(action,body,expected=200)=>{
   const join=action.includes('?')?'&':'?'
   const response=await worker.fetch(new Request(origin+'/api/demo/'+action+join+'venue=epic-club-prague',{
    headers:{origin,cookie,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})
   }),{DB})
   cookie=response.headers.get('set-cookie')?.split(';')[0]??cookie
   if(host)hostCookie=cookie
   assert.equal(response.status,expected,action)
   return response.json()
  }
 }
 const settings=(staff,limit=15)=>({id:'main',staff,limit,hourly:null,opens:null,closes:null})
 try{
  const host=browser(true),guest=browser(),staff=browser()
  await host('bar-settings',settings(1))
  const {id:invite}=await host('invite',{role:'guest'})
  await guest('join',{id:invite})
  const {id:staffInvite}=await host('invite',{role:'staff'})
  await staff('join',{id:staffInvite})
  const menu=await guest('state?view=menu')
  const load=(state,bar='main')=>state.barLoads.find(item=>item.barId===bar)
  assert.deepEqual(load(menu),{barId:'main',queued:0,waitSeconds:0,load:0,status:'open'})
  assert.deepEqual(menu.recommendedBar,{id:'main',wait:1})
  const [drink,other]=menu.menu.filter(drink=>!drink.alcohol)
  const checkout=(request,items,vip='')=>request('checkout',{key:crypto.randomUUID(),items,tip:0,promo:'',barId:'main',note:'',vip})
  const {id:first}=await checkout(host,[{id:drink.id,quantity:1}])
  const {id:second}=await checkout(guest,[{id:drink.id,quantity:1},{id:other.id,quantity:1}])
  assert.equal(load(await guest('state?view=menu')).queued,0)
  assert.equal((await guest('state?view=menu')).orders.find(order=>order.id===second).estimate,undefined)
  await host('pay',{id:first,method:'card'})
  await guest('pay',{id:second,method:'card'})
  const during=await guest('state?view=menu')
  assert.equal(load(during).queued,2)
  assert.equal(load(during,'second').queued,0)
  assert.equal(load(during).waitSeconds,drink.seconds*2+other.seconds)
  assert.equal(during.orders.find(order=>order.id===first).estimate,undefined)
  const secondOrder=state=>state.orders.find(order=>order.id===second)
  const estimate=secondOrder(during).estimate
  assert.ok(estimate.estimatedReadyAt>=estimate.calculatedAt+(drink.seconds+other.seconds)*1000-1000)
  const staffQueue=await staff('state?view=bartender')
  assert.deepEqual(staffQueue.orders.map(order=>order.id),[first,second])
  assert.equal(secondOrder(staffQueue).estimate.estimatedReadyAt,estimate.estimatedReadyAt)
  assert.equal(secondOrder(staffQueue).estimate.calculatedAt,staffQueue.serverTime)
  assert.equal(secondOrder(staffQueue).pickup,undefined)
  const hostQueue=await host('state?view=dashboard')
  assert.equal(secondOrder(hostQueue).estimate.estimatedReadyAt,estimate.estimatedReadyAt)
  assert.equal(secondOrder(hostQueue).estimate.calculatedAt,hostQueue.serverTime)
  assert.equal(secondOrder(hostQueue).pickup,undefined)
  assert.equal(secondOrder(await guest('state?view=menu')).estimate.estimatedReadyAt,estimate.estimatedReadyAt)
  assert.equal(secondOrder(await guest('customer-activity')).estimate.estimatedReadyAt,estimate.estimatedReadyAt)
  await host('bar-settings',settings(2))
  assert.ok(secondOrder(await guest('state?view=menu')).estimate.estimatedReadyAt<estimate.estimatedReadyAt)
  await host('bar',{id:'main',open:false})
  const closed=await guest('state?view=menu')
  assert.equal(load(closed).status,'closed')
  assert.equal(closed.recommendedBar.id,'second')
  assert.equal(load(await host('state?view=bartender')).queued,2)
  await host('bar',{id:'main',open:true})
  await host('batch',{drinkId:drink.id,barId:'main'})
  const progressed=await guest('state?view=menu')
  assert.equal(load(progressed).queued,1)
  assert.equal(load(progressed).waitSeconds,0)
  assert.equal(secondOrder(progressed).status,'preparing')
  assert.equal(secondOrder(progressed).estimate.estimatedReadyAt-secondOrder(progressed).prepProgressAt,other.seconds*1000)

  const key='demo-'+hostCookie.slice('nq_demo='.length)+'-epic-club-prague'
  const {value}=await DB.prepare('SELECT value FROM beta_records WHERE key = ?').bind(key).first()
  const state=JSON.parse(value),elapsed=Date.now()-600000
  Object.assign(state.orders.find(order=>order.id===second),{created:elapsed,paidAt:elapsed,prepProgressAt:elapsed})
  await DB.prepare('UPDATE beta_records SET value = ? WHERE key = ?').bind(JSON.stringify(state),key).run()
  const late=secondOrder(await guest('state?view=menu'))
  assert.ok(late.estimate.estimatedReadyAt<late.estimate.calculatedAt)
  assert.equal(late.status,'preparing')
  const lateQueue=await staff('state?view=bartender')
  assert.deepEqual(lateQueue.orders.map(order=>order.id),[second,first])
  assert.ok(secondOrder(lateQueue).estimate.estimatedReadyAt<lateQueue.serverTime)
  await host('transition',{id:second,expected:'preparing'})
  const ready=secondOrder(await guest('state?view=menu'))
  assert.equal(ready.status,'ready')
  assert.equal(ready.estimate,undefined)
  assert.ok(ready.pickup)
  assert.equal(load(await host('state?view=dashboard')).queued,0)
  const pickupQueue=await staff('state?view=bartender')
  assert.deepEqual(pickupQueue.orders.map(order=>order.id),[first,second])
  assert.equal(secondOrder(pickupQueue).estimate,undefined)
  assert.ok(secondOrder(pickupQueue).readyAt<=pickupQueue.serverTime)

  const {id:long}=await checkout(host,[{id:drink.id,quantity:3}])
  const {id:short}=await checkout(host,[{id:drink.id,quantity:1}])
  for(const id of [long,short]){
   await host('pay',{id,method:'card'})
   for(const expected of ['paid','accepted'])await staff('transition',{id,expected})
  }
  const {id:normal}=await checkout(host,[{id:drink.id,quantity:1}])
  await host('pay',{id:normal,method:'card'})
  const {id:vip}=await checkout(host,[{id:drink.id,quantity:1}],'7')
  await host('pay',{id:vip,method:'card'})
  const sorted=await staff('state?view=bartender')
  assert.deepEqual(sorted.orders.map(order=>order.id),[short,long,vip,normal,first,second])
 }finally{DB.close()}
})

test('two bartenders can claim, hand off and issue tickets without double work',async()=>{
 const DB=localD1(':memory:')
 const origin='https://beta.test'
 function browser(){
  let cookie=''
  return async(action,body)=>{
   const join=action.includes('?')?'&':'?'
   const response=await worker.fetch(new Request(origin+'/api/demo/'+action+join+'venue=epic-club-prague',{
    headers:{origin,cookie,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})
   }),{DB})
   cookie=response.headers.get('set-cookie')?.split(';')[0]??cookie
   return {status:response.status,data:await response.json()}
  }
 }
 async function ok(request,action,body){
  const {status,data}=await request(action,body)
  assert.equal(status,200,action)
  return data
 }
 try{
  const host=browser(),guest=browser(),alex=browser(),nina=browser()
  const {id:invite}=await ok(host,'invite',{role:'staff'})
  const {id:guestInvite}=await ok(host,'invite',{role:'guest'})
  await ok(guest,'join',{id:guestInvite})
  const staff=[{request:alex,name:'Alex'},{request:nina,name:'Nina'}]
  for(const person of staff){
   await ok(person.request,'join',{id:invite})
   await ok(person.request,'profile',{app:'bar',method:'google',persona:person.name.toLowerCase()})
  }
  const {menu}=await ok(guest,'state?view=menu')
  const drink=menu.find(item=>!item.alcohol)
  const purchase=async()=>{
   const {id}=await ok(guest,'checkout',{key:crypto.randomUUID(),items:[{id:drink.id,quantity:1}],tip:0,promo:'',barId:'main',note:'',vip:''})
   await ok(guest,'pay',{id,method:'card'})
   return id
  }
  const id=await purchase()
  assert.equal((await guest('claim-order',{id})).status,403)
  const accept=await Promise.all(staff.map(({request})=>request('transition',{id,expected:'paid'})))
  assert.deepEqual(accept.map(result=>result.status).sort(),[200,409])
  const winner=staff[accept.findIndex(result=>result.status===200)]
  const colleague=staff.find(person=>person!==winner)
  const ticket=async request=>(await ok(request,'state?view=bartender')).orders.find(order=>order.id===id)
  assert.deepEqual((await ticket(winner.request)).assignment,{name:winner.name,mine:true,canRelease:true})
  assert.deepEqual((await ticket(colleague.request)).assignment,{name:winner.name,mine:false,canRelease:false})
  assert.equal((await colleague.request('transition',{id,expected:'accepted'})).status,409)
  assert.equal((await colleague.request('release-order',{id})).status,403)
  const other=await purchase()
  await ok(colleague.request,'batch',{barId:'main',drinkId:drink.id})
  assert.equal((await ticket(winner.request)).status,'accepted')
  assert.equal((await ok(colleague.request,'state?view=bartender')).orders.find(order=>order.id===other).status,'ready')
  await ok(winner.request,'release-order',{id})
  assert.equal((await ticket(colleague.request)).assignment,undefined)
  assert.equal((await winner.request('transition',{id,expected:'accepted'})).status,409)
  await ok(colleague.request,'claim-order',{id})
  assert.equal((await ticket(winner.request)).assignment.name,colleague.name)
  for(const expected of ['accepted','preparing'])await ok(colleague.request,'transition',{id,expected})
  const order=(await ok(guest,'state?view=menu')).orders.find(order=>order.id===id)
  assert.equal(order.prepAssignment,undefined)
  assert.equal(order.status,'ready')
  const issue=await Promise.all(staff.map(({request})=>request('transition',{id,expected:'ready',code:order.pickup,age:false})))
  assert.deepEqual(issue.map(result=>result.status).sort(),[200,409])
  const issuer=staff[issue.findIndex(result=>result.status===200)]
  const history=await ok(colleague.request,'state?view=bartender')
  assert.equal(history.orders.some(order=>order.id===id),false)
  assert.deepEqual(history.delivered.map(order=>[order.id,order.servedBy]),[[id,issuer.name]])
  assert.ok(history.delivered[0].completedAt<=history.serverTime)
  assert.deepEqual(history.delivered[0].items,[{drinkId:drink.id,name:drink.name,quantity:1}])
  await ok(host,'refund',{id,value:order.total})
  assert.equal((await ok(winner.request,'state?view=bartender')).delivered[0].id,id)
 }finally{DB.close()}
})
