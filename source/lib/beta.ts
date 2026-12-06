import {z} from 'zod'
import {amounts,barCanServe,nextStage,routeBar,isActive,isPreparingOrder,waitTime,stages,starterBarLimit,demoPaymentMethods,preparationGuideMaxLength,type Order,type OrderIssue} from './domain'
import {address,rateLimit,sameOrigin} from './rate'
import {initialDemoForVenue,randomToken,validBetaToken,betaCategories,type BetaRepository,type BetaRole,type DemoState,type DemoEvent} from './beta-types'
import {betaPortalKeys,betaVenues,defaultBetaVenue,findBetaVenue,type BetaVenue} from './venues'
import {betaLoginMethods,betaVerificationCode,getPersona,type CustomerActivity,type MobileOrder,type MobileProfile} from './mobile-profile'
import {barQueue,compareBarTickets,type BarAssignment,type DeliveredTicket} from './bar-queue'
import {pilotBartenders,planPilotShift,type PilotShift} from './pilot-shift'
import {demoPreparationGuides} from './preparation'

const id=z.string().regex(/^[A-Za-z0-9_-]{1,80}$/)
const link=z.string().regex(/^[a-f0-9]{48}$/)
const time=z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
const lines=z.array(z.object({id,quantity:z.number().int().min(1).max(40)})).min(1).max(40)
const checkoutScopeInput=z.string().regex(/^[a-f0-9]{32}$/)
const orderInput=z.object({key:z.uuid(),scope:checkoutScopeInput.optional(),items:lines,tip:z.number().int().min(0).max(100000),promo:z.string().max(40),barId:z.string().max(80),note:z.string().max(200),vip:z.string().max(24),groupId:link.optional(),groupAll:z.boolean().optional()})
const amountInt=z.number().int().min(0).max(9999999)
const capacity=z.object({staff:z.number().int().min(1).max(200),limit:z.number().int().min(1).max(300)})
const venueSettings=z.object({name:z.string().trim().min(2).max(80).optional(),accent:z.string().regex(/^#[0-9a-f]{6}$/i),ico:z.string().regex(/^(\d{8})?$/),dic:z.string().max(20),vat:z.boolean(),happy:z.number().int().min(0).max(100),start:time,end:time})
const guestActions=new Set(['checkout','pay','cancel','cart','lead','group-create','group-add'])
const preparationActions=new Set(['transition','claim-order','release-order','batch','order-issue'])
const staffActions=new Set([...preparationActions,'bar','stock','bar-stock','pickup-lookup'])
type Membership={workspace:string;role:Exclude<BetaRole,'owner'>;expires:number}
type Invite=Membership&{venue?:string}
type Identity={actor:string;fresh:boolean;workspace:string;role:BetaRole}
export type PilotIdentity=Omit<Identity,'fresh'>&{name:string}
type GroupIndex={workspace:string;expires:number;venue?:string}
type VisitedShifts=Partial<Record<BetaVenue['slug'],string[]>>

class BetaError extends Error {
 constructor(message:string,readonly status=400,readonly code?:'invalid_pickup_code'|'pickup_age_required'|'checkout_scope_changed'){super(message)}
}

function session(req:Request){
 const cookie=req.headers.get('cookie')?.split(';').map(part=>part.trim()).find(part=>part.startsWith('nq_demo='))?.slice(8)
 const fresh=!validBetaToken(cookie)
 return {actor:fresh?randomToken():cookie,fresh}
}

export function attachBetaSession(req:Request,headers:Headers,who=session(req)){
 if(!who.fresh)return
 const secure=new URL(req.url).protocol==='https:'||req.headers.get('x-forwarded-proto')==='https:'
 headers.append('Set-Cookie','nq_demo='+who.actor+'; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax'+(secure?'; Secure':''))
}

function json(req:Request,who:ReturnType<typeof session>,data:unknown,status=200){
 const headers=new Headers({'Cache-Control':'private, no-store','Referrer-Policy':'same-origin'})
 attachBetaSession(req,headers,who)
 return Response.json(data,{status,headers})
}

const scope=(actor:string,venue:string)=>venue===defaultBetaVenue?actor:actor+'-'+venue
const venueStorage=(actor:string,venue:string)=>'demo-'+scope(actor,venue)
const shiftStaffKey=(workspace:string,venue:string)=>'staff-access-'+scope(workspace,venue)
async function shiftStaff(repository:BetaRepository,workspace:string,venue:string){
 const saved=await repository.get<Record<string,number>>(shiftStaffKey(workspace,venue))??{}
 const now=Date.now()
 const members=await Promise.all(Object.entries(saved).filter(([,expires])=>expires>now).map(async([actor])=>{
  const member=await repository.get<Membership>('member-'+scope(actor,venue))
  if(member?.workspace!==workspace||member.role!=='staff'||member.expires<=now)return
  const profile=await repository.get<MobileProfile>('profile-bar-'+actor)
  return {name:profile&&getPersona('bar',profile.persona)?.name||'Obsluha z pozvánky',expires:member.expires}
 }))
 return members.filter(member=>member!==undefined).sort((a,b)=>a.name.localeCompare(b.name,'cs'))
}
async function checkoutScope(who:Identity,venue:string){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['checkout',who.actor,who.workspace,venue])))
 return Array.from(new Uint8Array(digest,0,16),byte=>byte.toString(16).padStart(2,'0')).join('')
}
const checkoutReceipt=(order:Order)=>({id:order.id,noPayment:order.noPayment===true})
const profileSchema=z.object({app:z.enum(betaPortalKeys),method:z.enum(betaLoginMethods),persona:z.string(),code:z.string().optional()})
const reviewSchema=z.object({id,rating:z.number().int().min(1).max(5),note:z.string().trim().max(240)})

async function whoAmI(repository:BetaRepository,user:ReturnType<typeof session>,venue:string):Promise<Identity>{
 const member=await repository.get<Membership>('member-'+scope(user.actor,venue))
 if(member&&member.expires>Date.now())return {...user,workspace:member.workspace,role:member.role}
 return {...user,workspace:user.actor,role:'owner'}
}
function activityWorkspaces(actor:string,current:string,visited:VisitedShifts,venue:BetaVenue['slug']){
 return new Set([actor,current,...(visited[venue]??[])])
}
async function customerActivity(repository:BetaRepository,user:ReturnType<typeof session>,pilot?:{identity:PilotIdentity;venue:string}):Promise<CustomerActivity>{
 const visited=await repository.get<VisitedShifts>('visited-'+user.actor)??{}
 const venues=pilot?betaVenues.filter(venue=>venue.slug===pilot.venue):betaVenues
 const result=await Promise.all(venues.map(async venue=>{
  const identity=pilot?.identity??await whoAmI(repository,user,venue.slug)
  const workspaces=activityWorkspaces(user.actor,identity.workspace,visited,venue.slug)
  const orders=await Promise.all([...workspaces].map(async workspace=>{
   const state=await repository.get<DemoState>(venueStorage(workspace,venue.slug))
   if(!state)return []
   const ownOrders=state.orders.filter(order=>order.session===user.actor)
   if(!ownOrders.length)return []
   const {estimates}=barQueue(state.bars,state.orders,state.settings.active)
   return ownOrders.map((order):MobileOrder=>({
    id:order.id,code:order.code,venue:venue.slug,venueName:state.branding?.name??venue.name,
    barName:state.bars.find(bar=>bar.id===order.barId)?.name??'',status:order.status,total:order.total-(order.refund??0),
    created:order.created,noPayment:order.noPayment,items:order.items.map(line=>line.quantity+'× '+line.drink.name),current:workspace===identity.workspace,review:state.reviews?.[order.id],issue:orderIssue(state,order),estimate:estimates.get(order.id)
   }))
  }))
  return orders.flat()
 }))
 const orders=result.flat().sort((a,b)=>b.created-a.created)
 const completed=orders.filter(order=>order.status==='completed').length
 const reviews=orders.filter(order=>order.review).length
 return {orders,completed,reviews,points:completed*100+reviews*25}
}
async function reviewStorage(repository:BetaRepository,who:Identity,venue:BetaVenue['slug'],orderId:string){
 const visited=await repository.get<VisitedShifts>('visited-'+who.actor)??{}
 for(const workspace of activityWorkspaces(who.actor,who.workspace,visited,venue)){
  const key=venueStorage(workspace,venue)
  const state=await repository.get<DemoState>(key)
  if(state?.orders.some(order=>order.id===orderId&&order.session===who.actor))return key
 }
 throw new BetaError('Objednávka nenalezena.',404)
}
async function legacyCode(workspace:string,order:Order){
 if(order.pickupToken)return order.pickupToken
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(workspace+':'+order.id))
 return Array.from(new Uint8Array(hash).slice(0,5),byte=>byte.toString(16).padStart(2,'0')).join('').toUpperCase()
}
function discountFor(state:DemoState,promo:string,now:Date){
 const active=state.promos.find(x=>x.code===promo.trim().toUpperCase())
 if(promo.trim()&&!active)throw new BetaError('Slevový kód nenalezen.')
 const clock=new Intl.DateTimeFormat('cs-CZ',{timeZone:'Europe/Prague',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)
 const {happy,happyStart,happyEnd}=state.settings
 const inHappy=happyStart<=happyEnd?clock>=happyStart&&clock<happyEnd:clock>=happyStart||clock<happyEnd
 return Math.max(active?.percent??0,inHappy?happy:0)
}
function missingDrinks(state:DemoState,order:Order){
 if(!isPreparingOrder(order))return []
 const bar=state.bars.find(bar=>bar.id===order.barId)
 return order.items.filter(line=>!line.done&&(bar?.unavailableDrinkIds?.includes(line.drink.id)||state.menu.some(drink=>drink.id===line.drink.id&&!drink.stock))).map(line=>line.drink.name)
}
function orderIssue(state:DemoState,order:Order):OrderIssue|undefined{
 if(order.issue)return order.issue
 const drinks=missingDrinks(state,order)
 if(drinks.length)return {status:'open',drinks}
}
function recordShortage(state:DemoState,drinkId:string,barId?:string){
 for(const order of state.orders){
  if(!isPreparingOrder(order)||(barId&&order.barId!==barId)||!order.items.some(line=>line.drink.id===drinkId&&!line.done))continue
  const drinks=missingDrinks(state,order)
  if(drinks.length)order.issue={status:'open',drinks:[...new Set([...(order.issue?.status==='open'?order.issue.drinks:[]),...drinks])],acknowledged:order.issue?.status==='open'&&order.issue.acknowledged}
 }
}
const safeOrder=(state:DemoState,order:Order,mine:boolean)=>{
 const {session,groupId,groupKey,pickupToken,prepAssignment,servedBy,...record}=order
 return {...record,mine,issue:orderIssue(state,order),...(order.testRun?{preparedBy:prepAssignment?.name,servedBy}:{})}
}
function preparationFor(state:DemoState,drinkIds:Iterable<string>){
 const enabled=state.preparation?.enabled===true
 const overrides=state.preparation?.overrides??{}
 const recipes=Object.fromEntries(Array.from(new Set(drinkIds)).flatMap(id=>{
  const recipe=Object.hasOwn(overrides,id)?overrides[id]:demoPreparationGuides.get(id)
  return recipe?[[id,recipe] as const]:[]
 }))
 return {enabled,recipes}
}
async function viewState(state:DemoState,who:Identity,view:string){
 const name=state.branding?.name??'ECLIPSE CLUB PRAGUE'
 if(view==='pickup')return {
  venueName:name,betaRole:who.role,
  bars:state.bars.map(({id,name})=>({id,name})),
  orders:state.orders.filter(isActive).map(order=>{
   const {id,code,status,barId}=order
   return {id,code,status,barId,issueOpen:orderIssue(state,order)?.status==='open'||undefined}
  })
 }
 if(view==='bartender'&&who.role==='guest')throw new BetaError('Odkaz hosta umožňuje objednávání a sledování výdeje.',403)
 if(view!=='menu'&&view!=='bartender'&&who.role!=='owner')throw new BetaError('Správa patří hostiteli testovací směny.',403)
 const serverTime=Date.now()
 const {loads:barLoads,estimates}=barQueue(state.bars,state.orders,state.settings.active,serverTime)
 if(view==='menu'){
  const recent=Date.now()-1800000
  const orders=await Promise.all(state.orders.filter(o=>o.session===who.actor||isActive(o)||(o.readyAt??0)>recent).map(async order=>{
   if(order.session===who.actor)return {...safeOrder(state,order,true),estimate:estimates.get(order.id),pickup:isActive(order)?await legacyCode(who.workspace,order):undefined}
   return {
    id:order.id,barId:order.barId,status:order.status,created:order.created,paidAt:order.paidAt,readyAt:order.readyAt,mine:false,
    items:order.items.map(({drink,quantity,done})=>({drink:{seconds:drink.seconds},quantity,done}))
   }
  }))
  const orderableBars=state.bars.filter(bar=>state.menu.some(drink=>barCanServe(bar,drink)))
  const recommendation=state.settings.active?routeBar(orderableBars,state.orders,[]):undefined
  const recommendedBar=recommendation&&{id:recommendation.bar.id,wait:recommendation.wait}
  return {...stateForMenu(state),orders,barLoads,recommendedBar,serverTime,venueName:name,betaRole:who.role}
 }
 if(view==='bartender'){
  const orders=await Promise.all(state.orders.filter(isActive).reverse().map(async order=>{
   const {id,code,barId,status,items,created,paidAt,updated,readyAt,note,vip,wait,noPayment,prepAssignment}=order
   const assignment:BarAssignment|undefined=prepAssignment?{
    name:prepAssignment.name,mine:prepAssignment.actor===who.actor,
    canRelease:isPreparingOrder(order)&&(prepAssignment.actor===who.actor||who.role==='owner')
   }:undefined
   const issue=orderIssue(state,order)
   return {id,code,barId,status,items,created,paidAt,updated,readyAt,note,vip,wait,noPayment,assignment,issue,
    issueCanResolve:issue?.status==='open'&&!missingDrinks(state,order).length,estimate:estimates.get(id),demoSeedCode:order.session==='seed'?await legacyCode(who.workspace,order):undefined}
  }))
  const delivered=state.orders.filter(order=>order.completedAt!==undefined||order.status==='completed').map((order):DeliveredTicket=>({
   id:order.id,code:order.code,barId:order.barId,completedAt:order.completedAt??order.updated,servedBy:order.servedBy,
   items:order.items.map(({drink,quantity})=>({drinkId:drink.id,name:drink.name,quantity}))
  })).sort((a,b)=>b.completedAt-a.completedAt)
  const preparation=state.preparation?.enabled?preparationFor(state,orders.flatMap(order=>order.items.map(line=>line.drink.id))):undefined
  return {venueName:name,menu:state.menu,bars:state.bars,orders:orders.sort(compareBarTickets),delivered,barLoads,serverTime,preparation,betaRole:who.role}
 }
 const {groups,requests,pilotShift,preparation,...publicState}=state
 const shift=pilotShift&&{id:pilotShift.id,startedAt:pilotShift.startedAt,endsAt:pilotShift.endsAt,status:pilotShift.status,blocked:pilotShift.blocked}
 return {...publicState,pilotShift:shift,barLoads,serverTime,venueName:name,betaRole:who.role,preparation:preparationFor(state,state.menu.map(drink=>drink.id)),orders:state.orders.map(order=>({...safeOrder(state,order,order.session===who.actor),issueHandler:order.issue?.status==='open'?order.prepAssignment?.name:undefined,estimate:estimates.get(order.id)}))}
}
function stateForMenu(state:DemoState){
 const {menu,bars,promos,settings,branding}=state
 const reviews=Object.values(state.reviews??{})
 return {menu,bars,promos,settings,branding:branding?{accent:branding.accent}:undefined,reviewSummary:{count:reviews.length,average:reviews.length?reviews.reduce((sum,review)=>sum+review.rating,0)/reviews.length:0}}
}

export function createBeta(repository:BetaRepository,pilot?:{identity:PilotIdentity;venue:string},openBeta=false){
 return async function handle(req:Request,action:string){
  const user=pilot?{actor:pilot.identity.actor,fresh:false}:session(req)
  const answer=(value:unknown,status=200)=>json(req,user,value,status)
  const url=new URL(req.url)
  try{
   const venue=findBetaVenue(pilot?.venue??url.searchParams.get('venue')??defaultBetaVenue)
   if(!venue)throw new BetaError('Podnik nebyl nalezen.',404)
   const who=pilot?{...pilot.identity,fresh:false}:await whoAmI(repository,user,venue.slug)
   const storage=venueStorage(who.workspace,venue.slug)
   const memberKey='member-'+scope(who.actor,venue.slug)
   const initialDemo=()=>{
    const state=initialDemoForVenue(venue)
    if(openBeta)state.settings.noPayment=true
    return state
   }
   const load=async()=>await repository.get<DemoState>(storage)??initialDemo()
   if(req.method==='GET'){
    if(action==='shift-staff'){
     if(pilot||who.role!=='owner')throw new BetaError('Přístup obsluhy vidí jen hostitel směny.',403)
     return answer({members:await shiftStaff(repository,who.workspace,venue.slug)})
    }
    if(action==='pilot-shift-status'){
     if((!pilot&&!openBeta)||who.role!=='owner')throw new BetaError('Test směny je dostupný jen hostiteli směny.',403)
     return answer({running:(await repository.get<DemoState>(storage))?.pilotShift?.status==='running'})
    }
    if(action==='profile'){
     const app=z.enum(betaPortalKeys).parse(url.searchParams.get('app'))
     return answer({profile:await repository.get<MobileProfile>('profile-'+app+'-'+user.actor)})
    }
    if(action==='customer-activity')return answer(await customerActivity(repository,user,pilot))
    if(action==='checkout-status'){
     const key=z.uuid().parse(url.searchParams.get('key'))
     const requestedScope=checkoutScopeInput.parse(url.searchParams.get('scope'))
     if(requestedScope!==await checkoutScope(who,venue.slug))throw new BetaError('Původní směna nebo účet se změnily.',409,'checkout_scope_changed')
     const state=await load()
     const order=state.orders.find(order=>order.id===state.requests[key]&&order.session===who.actor)
     return answer({order:order?checkoutReceipt(order):null})
    }
    if(action==='state'){
     const view=url.searchParams.get('view')??'dashboard'
     return answer({...await viewState(await load(),who,view),venueSlug:venue.slug,checkoutScope:view==='menu'?await checkoutScope(who,venue.slug):undefined})
    }
    if(action==='group'){
     const key=link.parse(url.searchParams.get('id'))
     const group=(await load()).groups?.[key]
     if(!group)throw new BetaError('Skupina nenalezena.',404)
     return answer({shared:Object.values(group.items),mine:group.items[who.actor]??{},host:group.host===who.actor})
    }
    throw new BetaError('Tato stránka neexistuje.',404)
   }
   if(req.method!=='POST')throw new BetaError('Tato akce není dostupná.',405)
   if(!sameOrigin(req))throw new BetaError('Neplatný původ požadavku.',403)
   if(action==='pilot-shift-start'||action==='pilot-shift-tick'){
    if((!pilot&&!openBeta)||who.role!=='owner'||!req.headers.get('origin')||req.headers.get('content-type')?.split(';')[0]!=='application/json')throw new BetaError('Test směny je dostupný jen hostiteli směny.',403)
   }
   if(rateLimit('beta:'+who.actor,90)||rateLimit('beta-ip:'+address(req),300))throw new BetaError('Příliš mnoho požadavků.',429)
   if(action==='cart')return answer({ok:true})
   const body=await req.json().catch(()=>null)
   if(action==='profile'){
    const {app,method,persona,code}=profileSchema.parse(body)
    if(!getPersona(app,persona))throw new BetaError('Vyberte ukázkový profil pro tuto aplikaci.')
    if((method==='email'||method==='phone')&&code!==betaVerificationCode)throw new BetaError('Testovací kód nesouhlasí.')
    const profile={method,persona}
    await repository.put<MobileProfile>('profile-'+app+'-'+user.actor,profile)
    return answer({profile})
   }
   if(action==='profile-signout'){
    const {app}=z.object({app:z.enum(betaPortalKeys)}).parse(body)
    await repository.put('profile-'+app+'-'+user.actor,null)
    return answer({ok:true})
   }
   if(action==='review'){
    const review=reviewSchema.parse(body)
    const key=await reviewStorage(repository,who,venue.slug,review.id)
    return answer(await repository.change<DemoState,{ok:true}>(key,initialDemo,state=>{
     const order=state.orders.find(order=>order.id===review.id&&order.session===user.actor)
     if(!order)throw new BetaError('Objednávka nenalezena.',404)
     if(order.status!=='completed')throw new BetaError('Hodnotit můžete až po výdeji objednávky.',409)
     state.reviews??={}
     if(state.reviews[order.id])throw new BetaError('Tuto objednávku jste už ohodnotili.',409)
     state.reviews[order.id]={orderId:order.id,rating:review.rating,note:review.note,created:Date.now()}
     return {ok:true}
    }))
   }
   if(action==='leave'){
    await repository.put(memberKey,null)
    return answer({ok:true})
   }
   if(action==='invite'){
    if(who.role!=='owner')throw new BetaError('Pozvánky může vytvářet hostitel.',403)
    const role=z.object({role:z.enum(['guest','staff'])}).parse(body).role
    if(rateLimit('beta-invite:'+who.workspace,12,3600000))throw new BetaError('Pro tuto směnu je už vytvořeno příliš mnoho pozvánek.',429)
    const key=randomToken()
    await repository.put<Invite>('invite-'+key,{workspace:who.workspace,role,venue:venue.slug,expires:Date.now()+8*3600000})
    return answer({id:key})
   }
   if(action==='join'||action==='group-join'){
    const key=z.object({id:link}).parse(body).id
    const invite=action==='join'?await repository.get<Invite>('invite-'+key):null
    const index=action==='group-join'?await repository.get<GroupIndex>('group-index-'+key):null
    const membership=invite??(index?{...index,role:'guest' as const}:null)
    if(!membership||membership.expires<=Date.now()||(membership.venue??defaultBetaVenue)!==venue.slug)throw new BetaError('Tento testovací odkaz není platný pro vybraný podnik.',404)
    if(membership.workspace!==who.actor&&(membership.workspace!==who.workspace||who.role==='guest'||membership.role==='staff')){
     await repository.change<VisitedShifts,undefined>('visited-'+user.actor,()=>({}),visited=>{
      const workspaces=visited[venue.slug]??=[]
      if(!workspaces.includes(membership.workspace))workspaces.push(membership.workspace)
      return undefined
     })
     await repository.put(memberKey,membership)
     if(membership.role==='staff'){
      await repository.change<Record<string,number>,undefined>(shiftStaffKey(membership.workspace,venue.slug),()=>({}),staff=>{
       const now=Date.now()
       for(const [actor,expires] of Object.entries(staff))if(expires<=now)delete staff[actor]
       staff[user.actor]=membership.expires
       return undefined
      })
     }
    }
    return answer({ok:true})
   }
   if(who.role!=='owner'&&!guestActions.has(action)&&!(who.role==='staff'&&staffActions.has(action))){
    throw new BetaError('Tato role nemá oprávnění k úpravě.',403)
   }
   if(action==='checkout'&&body?.scope!==undefined&&checkoutScopeInput.parse(body.scope)!==await checkoutScope(who,venue.slug)){
    throw new BetaError('Původní směna nebo účet se změnily.',409,'checkout_scope_changed')
   }
   if(action==='pickup-lookup'){
    const {code}=z.object({code:z.string().trim().toUpperCase().max(20)}).parse(body)
    if(!/^[A-F0-9]{10}$/.test(code))throw new BetaError('Výdejní kód nefunguje. Zkontrolujte kód zákazníka a zkuste to znovu.',409,'invalid_pickup_code')
    const state=await load()
    let order=state.orders.find(order=>order.pickupToken===code)
    if(!order){
     for(const candidate of state.orders.filter(order=>!order.pickupToken&&isActive(order))){
      if(await legacyCode(who.workspace,candidate)===code){order=candidate;break}
     }
    }
    if(!order)throw new BetaError('Výdejní kód nefunguje. Zkontrolujte kód zákazníka a zkuste to znovu.',409,'invalid_pickup_code')
    if(order.completedAt!==undefined||order.status==='completed')throw new BetaError('Objednávka už byla vydána.',409)
    if(order.status!=='ready')throw new BetaError('Objednávka ještě není připravena k výdeji.',409)
    return answer({id:order.id,code:order.code,barId:order.barId,ageRequired:order.items.some(line=>line.drink.alcohol),items:order.items.map(line=>({name:line.drink.name,quantity:line.quantity}))})
   }
   if(action==='group-create'){
    const groupId=randomToken()
    await repository.put<GroupIndex>('group-index-'+groupId,{workspace:who.workspace,venue:venue.slug,expires:Date.now()+8*3600000})
    return answer(await repository.change<DemoState,{id:string}>(storage,initialDemo,state=>{
     state.groups??={}
     state.groups[groupId]={host:who.actor,items:{},claims:{}}
     return {id:groupId}
    }))
   }
   const [context,staffProfile]=await Promise.all([
    action==='transition'?load():null,
    preparationActions.has(action)?repository.get<MobileProfile>('profile-bar-'+who.actor):null
   ])
   const requestOrder=context&&body&&typeof body.id==='string'?context.orders.find(order=>order.id===body.id):undefined
   const legacy=requestOrder?await legacyCode(who.workspace,requestOrder):undefined
   const staffName=pilot?.identity.name||(staffProfile&&getPersona('bar',staffProfile.persona)?.name)||(who.role==='owner'?'Hostitel směny':'Obsluha')
   return answer(await repository.change<DemoState,unknown>(storage,initialDemo,state=>mutate(state,who,action,body,staffName,legacy)))
  }catch(error){
   if(error instanceof BetaError)return answer({error:error.message,code:error.code},error.status)
   if(error instanceof z.ZodError)return answer({error:'Zkontrolujte zadané údaje.'},400)
   console.error('Beta operation failed',action)
   return answer({error:'Testovací úložiště je dočasně nedostupné.'},503)
  }
 }
}

function progressPilotShift(state:DemoState,who:Identity,shift:PilotShift,now:number){
 const end=Math.min(shift.next+30,shift.events.length)
 while(shift.next<end&&shift.events[shift.next].at<=now){
  const {job:index,step,at}=shift.events[shift.next++]
  const job=shift.jobs[index]
  if(job.failed)continue
  try{
   if(step==='checkout'){
    const guest={...who,role:'guest' as const,actor:`test-${shift.id}-guest-${index%12}`}
    const payload={key:job.key,items:job.items,barId:job.barId,tip:0,promo:'',note:`Směna č. ${index+1}`,vip:''}
    const result=mutate(state,guest,'checkout',payload,'Host (test)',undefined,shift.id,at) as {id:string}
    job.orderId=result.id
   }else{
    const order=state.orders.find(order=>order.id===job.orderId&&order.testRun===shift.id)
    if(!order)throw new BetaError('Testovací objednávka nenalezena.',404)
    const staff={...who,role:'staff' as const,actor:`test-${shift.id}-bar-${job.lane}`}
    mutate(state,staff,'transition',{id:order.id,expected:step,age:step==='ready',code:step==='ready'?order.pickupToken:undefined},pilotBartenders[job.lane],undefined,shift.id,at)
   }
  }catch(error){
   if(!(error instanceof BetaError))throw error
   job.failed=true
   shift.blocked++
  }
 }
 if(now<shift.endsAt||shift.next<shift.events.length)return false
 shift.status='complete'
 return true
}

function mutate(state:DemoState,who:Identity,action:string,body:unknown,staffName:string,legacy?:string,loadTest?:string,now=Date.now()){
 const audit=(text:string)=>state.audit.unshift({text,at:now})
 const orderFor=(orderId:string)=>{
  const order=state.orders.find(o=>o.id===orderId)
  if(!order||(loadTest&&order.testRun!==loadTest))throw new BetaError('Objednávka nenalezena.',404)
  return order
 }
 const ownOrder=(orderId:string)=>{
  const order=orderFor(orderId)
  if(order.session!==who.actor)throw new BetaError('Objednávka nenalezena.',404)
  return order
 }
 const claim=(order:Order)=>{
  if(order.prepAssignment?.actor===who.actor)return
  if(order.prepAssignment)throw new BetaError(`Objednávku už převzal/a ${order.prepAssignment.name}.`,409)
  order.prepAssignment={actor:who.actor,name:staffName}
  audit(`Objednávku #${order.code} převzal/a ${staffName}.`)
 }
 const event=(kind:DemoEvent['kind'],order:Order)=>state.events.push({kind,time:now,wait:order.wait,value:order.total,session:order.session})
 const selectedGroup=(key:string)=>{
  const group=state.groups?.[key]
  if(!group)throw new BetaError('Skupinový košík nenalezen.',404)
  return group
 }
 const activeClaim=(members:string[],claim:{members:string[];expires:number})=>claim.expires>now&&claim.members.some(member=>members.includes(member))
 switch(action){
  case 'pilot-shift-start':{
   if(state.pilotShift?.status==='running')throw new BetaError('Test směny už běží.',409)
   const shift=state.settings.active&&planPilotShift(state.bars,state.menu,now)
   if(!shift)throw new BetaError('Pro test musí být v pilotu otevřený bar s dostupným menu.',409)
   state.pilotShift=shift
   audit('Spuštěn desetiminutový test směny.')
   return {ok:true}
  }
  case 'pilot-shift-tick':{
   const shift=state.pilotShift
   if(shift?.status==='running'){
    if(progressPilotShift(state,who,shift,now))audit('Desetiminutový test směny skončil.')
   }
   return {running:shift?.status==='running'}
  }
  case 'checkout':{
   const p=orderInput.parse(body)
   const noPayment=Boolean(loadTest)||state.settings.noPayment===true
   const existing=state.requests[p.key]
   if(existing)return checkoutReceipt(ownOrder(existing))
   if(!state.settings.active)throw new BetaError('Podnik nyní nepřijímá objednávky.',409)
   if(state.orders.length>=500||state.orders.filter(isActive).length>=100)throw new BetaError('Testovací směna dosáhla kapacity objednávek.',409)
   if(new Set(p.items.map(i=>i.id)).size!==p.items.length||p.items.reduce((s,i)=>s+i.quantity,0)>40)throw new BetaError('Povoleno je nejvýše 40 nápojů.')
   const group=p.groupId?selectedGroup(p.groupId):undefined
   let members:string[]=[]
   if(group){
    if(p.groupAll&&group.host!==who.actor)throw new BetaError('Celou skupinu může zaplatit její hostitel.',403)
    members=p.groupAll?Object.keys(group.items).filter(m=>Object.keys(group.items[m]).length):[who.actor]
    if(Object.values(group.claims).some(claim=>activeClaim(members,claim)))throw new BetaError('Část skupiny už čeká na platbu.',409)
    const expected=new Map<string,number>()
    for(const member of members)for(const [drink,quantity] of Object.entries(group.items[member]??{}))expected.set(drink,(expected.get(drink)??0)+quantity)
    if(expected.size!==p.items.length||p.items.some(i=>expected.get(i.id)!==i.quantity))throw new BetaError('Skupinový košík se změnil. Zkontrolujte položky.',409)
   }
   const items=p.items.map(item=>{
    const drink=state.menu.find(d=>d.id===item.id&&d.stock)
    if(!drink)throw new BetaError('Nápoj už není dostupný.',409)
    return {drink:state.branding?.vat===false?{...drink,vat:0}:drink,quantity:item.quantity}
   })
   const bar=routeBar(state.bars,state.orders,items,p.barId||undefined)
   if(!bar)throw new BetaError('Pro tuto objednávku není dostupný žádný bar.',409)
   const a=noPayment?amounts(items,0,100,0,0):amounts(items,p.tip,discountFor(state,p.promo,new Date(now)),state.settings.fee,state.settings.fixed)
   let code:string
   do{code=randomToken(3).toUpperCase()}while(state.orders.some(o=>o.code===code))
   const order:Order={id:crypto.randomUUID(),code,pickupToken:randomToken(5).toUpperCase(),barId:bar.bar.id,status:noPayment?'paid':'pending_payment',noPayment:noPayment||undefined,testRun:loadTest,items:a.lines,tip:noPayment?0:p.tip,total:a.total,fee:a.fee,tax:a.tax,created:now,updated:now,note:loadTest?'TEST · '+p.note:p.note,vip:p.vip,wait:bar.wait,session:who.actor,groupId:p.groupId,groupKey:p.groupId?p.key:undefined}
   state.orders.unshift(order)
   state.requests[p.key]=order.id
   if(noPayment){
    if(group)for(const member of members)delete group.items[member]
   }else{
    if(group)group.claims[p.key]={members,expires:now+5*60000}
    event('checkout',order)
   }
   return checkoutReceipt(order)
  }
  case 'pay':{
   const p=z.object({id,outcome:z.enum(['approve','decline']).default('approve'),method:z.enum(demoPaymentMethods).default('card')}).parse(body)
   const order=ownOrder(p.id)
   if(order.status==='cancelled')throw new BetaError('Tato objednávka byla zrušena.',409)
   if(order.status!=='pending_payment')return {ok:true}
   if(p.outcome==='decline'){event('payment_failed',order);return {ok:false,declined:true}}
   if(order.groupId){
    const group=selectedGroup(order.groupId),key=order.groupKey??'',claim=group.claims[key]
    if(!claim||claim.expires<=now)throw new BetaError('Rezervace skupiny vypršela. Zrušte platbu a vytvořte novou.',409)
    for(const member of claim.members)delete group.items[member]
    delete group.claims[key]
   }
   order.status='paid'
   order.updated=now
   order.paidAt=now
   order.issue=orderIssue(state,order)
   order.demoPaymentMethod=p.method
   order.gatewayCurrency='CZK'
   order.gatewayFee=order.total?Math.round(order.total*.015)+650:0
   event('paid',order)
   return {ok:true}
  }
  case 'cancel':{
   const order=ownOrder(z.object({id}).parse(body).id)
   if(order.status==='cancelled')return {ok:true}
   if(order.status!=='pending_payment')throw new BetaError('Zaplacenou objednávku lze vrátit v přehledu transakcí.',409)
   if(order.groupId&&order.groupKey&&state.groups?.[order.groupId])delete state.groups[order.groupId].claims[order.groupKey]
   order.status='cancelled';order.updated=now;event('cancel',order)
   return {ok:true}
  }
  case 'transition':{
   const p=z.object({id,expected:z.enum(stages).optional(),age:z.boolean().optional(),code:z.string().max(20).optional()}).parse(body)
   const order=orderFor(p.id),next=nextStage[order.status]
   if(order.completedAt!==undefined||order.status==='completed')throw new BetaError('Objednávka už byla vydána.',409)
   if(orderIssue(state,order)?.status==='open')throw new BetaError('Nejdřív dořešte dostupnost objednávky.',409)
   if(isPreparingOrder(order)&&order.prepAssignment&&order.prepAssignment.actor!==who.actor)throw new BetaError(`Objednávku už převzal/a ${order.prepAssignment.name}.`,409)
   if(!next||(p.expected&&p.expected!==order.status))throw new BetaError('Stav objednávky se změnil. Obnovte přehled.',409)
   if(isPreparingOrder(order)){
    if(order.prepAssignment===null&&order.status!=='paid')throw new BetaError('Před pokračováním objednávku převezměte.',409)
    claim(order)
   }
   if(next==='completed'){
    const expectedCode=order.pickupToken??legacy
    if(!expectedCode||p.code?.trim().toUpperCase()!==expectedCode)throw new BetaError('Výdejní kód nefunguje. Zkontrolujte kód zákazníka a zkuste to znovu.',409,'invalid_pickup_code')
    if(order.items.some(item=>item.drink.alcohol)&&p.age!==true)throw new BetaError('Před výdejem potvrďte ověření věku 18+.',409,'pickup_age_required')
    order.completedAt=now;order.servedBy=staffName;audit(`Objednávku #${order.code} vydal/a ${staffName}.`)
   }
   if(next==='ready'){order.items.forEach(i=>i.done=true);order.readyAt=now}
   order.status=next;order.updated=now
   if(next==='preparing')order.prepProgressAt=now
   return {ok:true}
  }
  case 'claim-order':{
   const order=orderFor(z.object({id}).parse(body).id)
   if(order.status!=='accepted'&&order.status!=='preparing')throw new BetaError('Převzít lze pouze rozpracovanou objednávku.',409)
   if(orderIssue(state,order)?.status==='open')throw new BetaError('Objednávku převezměte v části K dořešení.',409)
   claim(order)
   return {ok:true}
  }
  case 'release-order':{
   const order=orderFor(z.object({id}).parse(body).id)
   if(!isPreparingOrder(order)||!order.prepAssignment)throw new BetaError('Objednávka není přidělená k přípravě.',409)
   if(order.prepAssignment.actor!==who.actor&&who.role!=='owner')throw new BetaError('Objednávku může uvolnit její obsluha nebo hostitel směny.',403)
   if(orderIssue(state,order)?.status==='open')throw new BetaError('Objednávku předejte v části K dořešení.',409)
   order.prepAssignment=null
   audit(`Objednávku #${order.code} uvolnil/a ${staffName}.`)
   return {ok:true}
  }
  case 'order-issue':{
   const p=z.object({id,step:z.enum(['claim','handoff','resolve','cancel']),reason:z.string().trim().min(3).max(200).optional()}).parse(body)
   const order=orderFor(p.id),issue=orderIssue(state,order)
   if(!isPreparingOrder(order)||!issue||issue.status!=='open')throw new BetaError('Objednávka už nečeká na dořešení.',409)
   const mine=order.prepAssignment?.actor===who.actor
   if(p.step==='claim'){
    claim(order)
    issue.acknowledged=true
    audit(`Řešení objednávky #${order.code} převzal/a ${staffName}.`)
   }else if(p.step==='handoff'){
    if(!order.prepAssignment||(!mine&&who.role!=='owner'))throw new BetaError('Řešení může předat jeho obsluha nebo hostitel směny.',403)
    order.prepAssignment=null
    issue.acknowledged=false
    audit(`Objednávka #${order.code} byla uvolněna pro kolegu.`)
   }else{
    if(!mine||!issue.acknowledged)throw new BetaError('Nejdřív převezměte řešení objednávky.',409)
    if(p.step==='cancel'){
     if(!order.noPayment)throw new BetaError('Simulovanou platbu vrací majitel v transakcích.',409)
     if(!p.reason)throw new BetaError('Napište důvod zrušení pro hosta.')
     issue.status='cancelled'
     issue.reason=p.reason
     order.status='cancelled'
     event('cancel',order)
    }else{
     if(missingDrinks(state,order).length)throw new BetaError('Nápoj musí být znovu dostupný na tomto baru.',409)
     issue.status='resolved'
     issue.resolvedAt=now
     if(order.status==='preparing')order.prepProgressAt=now
    }
    audit(`Objednávka #${order.code} · ${p.step==='cancel'?'zrušena':'dostupnost vyřešena'} · ${staffName}`)
   }
   order.issue=issue
   order.updated=now
   return {ok:true}
  }
  case 'batch':{
   const p=z.object({drinkId:id,barId:id}).parse(body)
   let prepared=0
   for(const order of state.orders){
    if(order.barId!==p.barId||!isPreparingOrder(order)||orderIssue(state,order)?.status==='open'||(order.prepAssignment&&order.prepAssignment.actor!==who.actor))continue
    const items=order.items.filter(line=>line.drink.id===p.drinkId&&!line.done)
    if(!items.length)continue
    claim(order)
    items.forEach(item=>item.done=true)
    order.updated=now;order.prepProgressAt=now;order.status=order.items.every(line=>line.done)?'ready':'preparing'
    if(order.status==='ready')order.readyAt=now
    prepared++
   }
   if(!prepared)throw new BetaError('Nápoj už připravuje jiná obsluha nebo je hotový.',409)
   return {ok:true}
  }
  case 'bar':{
   const p=z.object({id,open:z.boolean()}).parse(body),bar=state.bars.find(b=>b.id===p.id)
   if(!bar)throw new BetaError('Bar nenalezen.',404)
   bar.open=p.open;audit('Dostupnost baru: '+bar.name);return {ok:true}
  }
  case 'bar-settings':{
   const p=capacity.extend({id,hourly:z.number().int().min(1).max(10000).nullable(),opens:time.nullable(),closes:time.nullable()}).parse(body)
   const bar=state.bars.find(b=>b.id===p.id)
   if(!bar)throw new BetaError('Bar nenalezen.',404)
   if(Boolean(p.opens)!==Boolean(p.closes)||(p.opens&&p.opens===p.closes))throw new BetaError('Vyplňte dvojici různých časů nebo obě pole nechte prázdná.')
   Object.assign(bar,p);audit('Kapacita baru: '+bar.name);return {ok:true}
  }
  case 'create-bar':{
   const p=capacity.extend({name:z.string().trim().min(2).max(80)}).parse(body)
   if(state.settings.plan==='Starter'&&state.bars.length>=starterBarLimit)throw new BetaError(`Tarif Starter umožňuje nejvýše ${starterBarLimit} bary v provozovně.`,409)
   if(state.bars.length>=20)throw new BetaError('Beta umožňuje nejvýše 20 barů.',409)
   state.bars.push({...p,id:crypto.randomUUID(),open:true,categories:[...betaCategories]});audit('Přidán bar: '+p.name);return {ok:true}
  }
  case 'stock':{
   const p=z.object({id,stock:z.boolean()}).parse(body),drink=state.menu.find(d=>d.id===p.id)
   if(!drink)throw new BetaError('Nápoj nenalezen.',404)
   const soldOut=drink.stock&&!p.stock
   drink.stock=p.stock
   if(soldOut)recordShortage(state,drink.id)
   audit('Sklad: '+drink.name)
   return {ok:true}
  }
  case 'bar-stock':{
   const p=z.object({barId:id,id,stock:z.boolean()}).parse(body)
   const bar=state.bars.find(bar=>bar.id===p.barId),drink=state.menu.find(drink=>drink.id===p.id)
   if(!bar||!drink)throw new BetaError('Bar nebo nápoj nenalezen.',404)
   const unavailable=new Set(bar.unavailableDrinkIds)
   const soldOut=!p.stock&&!unavailable.has(drink.id)
   if(p.stock)unavailable.delete(drink.id)
   else unavailable.add(drink.id)
   bar.unavailableDrinkIds=[...unavailable]
   if(soldOut)recordShortage(state,drink.id,bar.id)
   audit(`${bar.name} · ${drink.name} · ${p.stock?'skladem':'vyprodáno'}`)
   return {ok:true}
  }
  case 'menu':{
   const {preparation,...p}=z.object({id:id.optional(),name:z.string().trim().min(2).max(80),en:z.string().max(180),description:z.string().trim().max(180).optional(),price:amountInt.min(100),unitCost:amountInt.nullable().optional(),category:z.string().refine(c=>betaCategories.includes(c)),ml:z.number().int().min(1).max(10000),seconds:z.number().int().min(1).max(1800),alcohol:z.boolean(),vat:z.union([z.literal(12),z.literal(21)]),allergens:z.array(z.number().int().min(1).max(14)).max(14),preparation:z.string().trim().max(preparationGuideMaxLength).optional()}).parse(body)
   const existing=state.menu.find(d=>d.id===p.id)
   const drink={...p,id:p.id??crypto.randomUUID(),description:p.description??existing?.description,unitCost:p.unitCost??undefined,stock:existing?.stock??true}
   if(existing)state.menu[state.menu.indexOf(existing)]=drink
   else state.menu.push(drink)
   if(preparation!==undefined){
    state.preparation??={enabled:false,overrides:{}}
    state.preparation.overrides={...state.preparation.overrides,[drink.id]:preparation}
   }
   audit('Úprava menu: '+drink.name);return {ok:true}
  }
  case 'preparation-settings':{
   const {enabled}=z.object({enabled:z.boolean()}).parse(body)
   state.preparation={enabled,overrides:state.preparation?.overrides??{}}
   audit(enabled?'Obsluze se zobrazují postupy nápojů.':'Postupy nápojů byly pro obsluhu skryty.')
   return {ok:true}
  }
  case 'staff':{
   const p=z.object({name:z.string().trim().min(2).max(80),role:z.enum(['Majitel','Manažer','Hlavní barman','Barman'])}).parse(body)
   state.staff.push(p);audit('Přidán člen týmu: '+p.name);return {ok:true}
  }
  case 'promo':{
   const p=z.object({code:z.string().regex(/^[A-Z0-9_-]{2,40}$/),percent:z.number().int().min(1).max(100)}).parse(body)
   state.promos=state.promos.filter(x=>x.code!==p.code);state.promos.push(p);audit('Upraven slevový kód: '+p.code);return {ok:true}
  }
  case 'settings':{
   const p=z.object({fee:z.number().int().min(0).max(10000),fixed:amountInt.optional(),price:z.number().min(0).max(1000000),plan:z.enum(['Starter','Pro','Enterprise']),active:z.boolean(),happy:z.number().int().min(0).max(100),happyStart:time,happyEnd:time}).parse(body)
   state.settings={...p,noPayment:state.settings.noPayment};audit('Upraven tarif nebo provozní nastavení.');return {ok:true}
  }
  case 'shift-payment-mode':{
   const {noPayment}=z.object({noPayment:z.boolean()}).parse(body)
   state.settings.noPayment=noPayment
   audit(noPayment?'Zapnuta testovací směna bez plateb.':'Obnoveny simulované platby ve směně.')
   return {ok:true}
  }
  case 'venue-settings':{
   const p=venueSettings.parse(body),{happy,start,end,...details}=p
   state.branding={...details,name:p.name??state.branding?.name??'ECLIPSE CLUB PRAGUE',logo:state.branding?.logo??''}
   Object.assign(state.settings,{happy,happyStart:start,happyEnd:end});audit('Upraven profil podniku.');return {ok:true}
  }
  case 'venue-event':{
   const p=z.object({name:z.string().trim().min(2).max(100),from:z.iso.datetime(),until:z.iso.datetime().nullable()}).parse(body)
   if(p.until&&Date.parse(p.until)<=Date.parse(p.from))throw new BetaError('Konec musí následovat po začátku.')
   state.schedule??=[];state.schedule.push({id:crypto.randomUUID(),name:p.name,starts_at:p.from,ends_at:p.until});audit('Přidána akce: '+p.name);return {ok:true}
  }
  case 'refund':{
   const p=z.object({id,value:z.number().int().positive()}).parse(body),order=orderFor(p.id)
   if(!['completed','paid','ready','accepted','preparing'].includes(order.status)||p.value>order.total-(order.refund??0))throw new BetaError('Refundaci nelze provést.',409)
   order.refund=(order.refund??0)+p.value
   if(order.refund===order.total){
    const issue=orderIssue(state,order)
    if(issue?.status==='open')order.issue={...issue,status:'cancelled'}
    order.status='refunded'
   }
   order.updated=now;event('refund',order);audit('Testovací refundace objednávky #'+order.code)
   return {ok:true}
  }
  case 'lead':{
   const p=z.object({name:z.string().trim().min(2).max(100),email:z.email().max(150).refine(email=>email.toLowerCase().endsWith('.test')),venue:z.string().trim().min(2).max(100),message:z.string().max(1000),kind:z.enum(['demo','kontakt','registrace'])}).parse(body)
   state.leads??=[]
   state.leads.unshift({...p,at:now})
   if(state.leads.length>200)state.leads.pop()
   return {ok:true}
  }
  case 'group-add':{
   const p=z.object({id:link,drinkId:id,quantity:z.number().int().min(0).max(25)}).parse(body)
   const group=selectedGroup(p.id)
   if(!state.menu.some(d=>d.id===p.drinkId&&d.stock)&&p.quantity)throw new BetaError('Nápoj není dostupný.',409)
   if(Object.values(group.claims).some(claim=>activeClaim([who.actor],claim)))throw new BetaError('Tato část košíku právě čeká na platbu.',409)
   const basket=group.items[who.actor]??{}
   if(p.quantity)basket[p.drinkId]=p.quantity
   else delete basket[p.drinkId]
   if(Object.keys(basket).length)group.items[who.actor]=basket
   else delete group.items[who.actor]
   return {ok:true}
  }
  default:throw new BetaError('Neznámá akce.',404)
 }
}
