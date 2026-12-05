import {z} from 'zod'
import {createBeta,type PilotIdentity} from '../source/lib/beta'
import {randomToken,validBetaToken,type BetaRepository} from '../source/lib/beta-types'
import {address,rateLimit,sameOrigin} from '../source/lib/rate'
import {epicPilotVenue} from '../source/lib/venues'

export type PilotEnv={
 NOQUEUE_PILOT_SUPABASE_URL?:string
 NOQUEUE_PILOT_SUPABASE_KEY?:string
 NOQUEUE_PILOT_OWNER_EMAIL?:string
 NOQUEUE_PILOT_STAFF_EMAILS?:string
 NOQUEUE_PILOT_GOOGLE_ENABLED?:string
}
type Session={id:string;email:string;name:string;issuer:string;expires:number}
type EmailFlow={email:string;verifier:string;expires:number}
const emailInput=z.email().max(254).transform(email=>email.toLowerCase())
const otpInput=z.object({email:emailInput})
const verifyInput=z.object({email:emailInput,code:z.string().regex(/^\d{6}$/)})
const flowInput=z.string().regex(/^[a-f0-9]{64}$/)
const linkInput=z.object({code:z.string().min(1).max(256),flow:flowInput.optional()})
const authResult=z.object({expires_in:z.number().positive(),user:z.object({id:z.uuid(),email:emailInput,email_confirmed_at:z.string(),user_metadata:z.record(z.string(),z.unknown()).optional()})})
const authError=z.object({error_code:z.string().optional(),msg:z.string().optional()})
const staffName=z.string().trim().min(2).max(60)
const teamInput=z.discriminatedUnion('action',[
 z.object({action:z.literal('add'),email:emailInput,name:staffName}),
 z.object({action:z.literal('rename'),email:emailInput,name:staffName}),
 z.object({action:z.literal('remove'),email:emailInput})
])
type StaffMember={email:string;name:string}
type StaffDirectory={members:StaffMember[];revoked:string[]}
const directoryKey='pilot-staff-directory'
const cookieName='nq_epic_pilot',pkceCookie='nq_epic_pkce'
const workspace='epic-prague-test'
const betaOnly=new Set(['profile','profile-signout','lead','invite','join','leave','group','group-create','group-add','group-join','settings','shift-payment-mode'])

const loopback=(url:URL)=>['127.0.0.1','localhost','[::1]'].includes(url.hostname)
function configuration(req:Request,env:PilotEnv){
 const owner=emailInput.safeParse(env.NOQUEUE_PILOT_OWNER_EMAIL)
 if(!owner.success||!env.NOQUEUE_PILOT_SUPABASE_URL||!env.NOQUEUE_PILOT_SUPABASE_KEY)return
 try{
  const project=new URL(env.NOQUEUE_PILOT_SUPABASE_URL),site=new URL(req.url)
  const local=project.protocol==='http:'&&loopback(project)&&loopback(site)
  if((project.protocol!=='https:'&&!local)||project.username||project.password||project.search||project.hash||project.pathname!=='/')return
  return {
   authBase:new URL(local?'/':'/auth/v1/',project),key:env.NOQUEUE_PILOT_SUPABASE_KEY,owner:owner.data,google:env.NOQUEUE_PILOT_GOOGLE_ENABLED==='true',
   staff:new Set((env.NOQUEUE_PILOT_STAFF_EMAILS??'').split(',').map(email=>email.trim().toLowerCase()).filter(email=>email!==owner.data&&emailInput.safeParse(email).success))
  }
 }catch{return undefined}
}
type Config=NonNullable<ReturnType<typeof configuration>>

function cookie(req:Request,name:string){
 return req.headers.get('cookie')?.split(';').map(part=>part.trim()).find(part=>part.startsWith(name+'='))?.slice(name.length+1)
}
function headers(){return new Headers({'Cache-Control':'private, no-store','Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff'})}
function setCookie(req:Request,headers:Headers,name:string,value:string,maxAge:number){
 const url=new URL(req.url)
 const secure=url.protocol==='https:'||!loopback(url)
 headers.append('Set-Cookie',`${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure?'; Secure':''}`)
}
function respond(data:unknown,status=200){return Response.json(data,{status,headers:headers()})}
function redirect(req:Request,path:string,resultHeaders=headers()){
 resultHeaders.set('Location',new URL(path,req.url).toString())
 return new Response(null,{status:303,headers:resultHeaders})
}
function scopedRepository(repository:BetaRepository):BetaRepository{
 return {
  get:key=>repository.get('epic-pilot-'+key),
  put:(key,value)=>repository.put('epic-pilot-'+key,value),
  change:(key,initial,mutate)=>repository.change('epic-pilot-'+key,initial,mutate)
 }
}
async function getSession(req:Request,repository:BetaRepository,config:Config){
 const key=cookie(req,cookieName)
 if(!validBetaToken(key))return
 const session=await repository.get<Session>('pilot-session-'+key)
 if(session&&session.issuer===config.authBase.href&&session.expires>Date.now())return session
}
async function getEmailFlow(repository:BetaRepository,key:string){
 const flow=await repository.get<EmailFlow>('pilot-email-flow-'+key)
 if(flow&&flow.expires>Date.now())return flow
}
function team(directory:StaffDirectory|null,config:Config){
 const members=new Map<string,StaffMember>()
 const revoked=new Set(directory?.revoked??[])
 for(const email of config.staff)if(!revoked.has(email))members.set(email,{email,name:email.split('@')[0]})
 for(const member of directory?.members??[])if(member.email!==config.owner)members.set(member.email,member)
 return members
}
const emptyDirectory=():StaffDirectory=>({members:[],revoked:[]})
async function identity(session:Session,config:Config,repository:BetaRepository):Promise<PilotIdentity>{
 const {id:actor,email,name}=session
 if(email===config.owner)return {actor,workspace,role:'owner',name}
 const directory=await repository.get<StaffDirectory>(directoryKey)
 const member=directory?.members.find(member=>member.email===email)
 const staff=Boolean(member)||config.staff.has(email)&&!directory?.revoked.includes(email)
 return {actor,workspace,role:staff?'staff':'guest',name:member?.name??name}
}
async function manageTeam(req:Request,config:Config,repository:BetaRepository,session:Session){
 if(session.email!==config.owner)return respond({error:'Přístup k týmu má majitel provozovny.'},403)
 if(req.method==='GET')return respond({members:[...team(await repository.get<StaffDirectory>(directoryKey),config).values()]})
 if(req.method!=='POST')return respond({error:'Tato akce není dostupná.'},405)
 if(!req.headers.get('origin')||!sameOrigin(req)||req.headers.get('content-type')?.split(';')[0]!=='application/json')return respond({error:'Neplatný původ požadavku.'},403)
 if(rateLimit('pilot-team:'+session.id,40))return respond({error:'Zkuste to za chvíli.'},429)
 const input=teamInput.parse(await req.json())
 if(input.email===config.owner)return respond({error:'Účet majitele se spravuje odděleně.'},409)
 const result=await repository.change<StaffDirectory,number>(directoryKey,emptyDirectory,directory=>{
  const members=team(directory,config),exists=members.has(input.email)
  if(input.action==='add'&&exists)return 409
  if(input.action==='add'&&members.size>=100)return 409
  if(input.action!=='add'&&!exists)return 404
  directory.members=directory.members.filter(member=>member.email!==input.email)
  if(input.action==='remove'){
   if(config.staff.has(input.email))directory.revoked=[...new Set([...directory.revoked,input.email])]
  }else{
   directory.revoked=directory.revoked.filter(email=>email!==input.email)
   directory.members.push({email:input.email,name:input.name})
  }
  return 200
 })
 if(result===409)return respond({error:'E-mail už v týmu je nebo je tým plný.'},409)
 if(result===404)return respond({error:'Člen týmu už není dostupný.'},404)
 return respond({ok:true})
}
async function authRequest(config:Config,path:string,body:unknown){
 try{
  return await fetch(new URL(path,config.authBase).href,{
   method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'manual'
  })
 }catch(error){
  const reason=error instanceof Error?error.message.replaceAll(config.key,'[redacted]').slice(0,200):'Unknown transport error'
  console.error('Pilot authentication connection failed',path.split('?')[0],reason)
  return undefined
 }
}
async function newChallenge(){
 const verifier=randomToken(32)
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)))
 const challenge=btoa(String.fromCharCode(...hash)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
 return {verifier,challenge}
}
async function startSession(req:Request,repository:BetaRepository,config:Config,response:Response|undefined,resultHeaders:Headers,expectedEmail?:string){
 if(!response?.ok)return undefined
 const result=authResult.safeParse(await response.json())
 if(!result.success)return undefined
 const {user,expires_in:expiresIn}=result.data
 if(expectedEmail&&user.email!==expectedEmail)return undefined
 const maxAge=Math.max(1,Math.floor(Math.min(expiresIn,8*3600)))
 const name=[user.user_metadata?.full_name,user.user_metadata?.name].find(value=>typeof value==='string')
 const key=randomToken()
 const session:Session={id:user.id,email:user.email,name:typeof name==='string'&&name.trim()?name.trim().slice(0,60):user.email.split('@')[0],issuer:config.authBase.href,expires:Date.now()+maxAge*1000}
 await repository.put('pilot-session-'+key,session)
 setCookie(req,resultHeaders,cookieName,key,maxAge)
 return session
}

export async function pilotRequest(req:Request,env:PilotEnv,repository:BetaRepository,path:string,allowEmail:()=>Promise<boolean>){
 const config=configuration(req,env)
 if(!config)return path==='auth/session'?respond({configured:false}):respond({error:'Pilot čeká na připojení ověřování.'},503)
 try{
  if(path==='auth/session'&&req.method==='GET'){
   const session=await getSession(req,repository,config)
   const who=session?await identity(session,config,repository):null
   return respond({configured:true,google:config.google,user:who?{role:who.role,name:who.name}:null})
  }
  if(path==='auth/google'&&req.method==='GET'&&config.google){
   const {verifier,challenge}=await newChallenge()
   const auth=new URL('authorize',config.authBase)
   auth.search=new URLSearchParams({provider:'google',redirect_to:new URL('/api/pilot/auth/return',req.url).href,code_challenge:challenge,code_challenge_method:'s256'}).toString()
   const responseHeaders=headers()
   setCookie(req,responseHeaders,pkceCookie,verifier,600)
   return redirect(req,auth.href,responseHeaders)
  }
  if((path==='auth/link-info'||path==='auth/link')&&req.method==='POST'){
   if(!req.headers.get('origin')||!sameOrigin(req)||req.headers.get('content-type')?.split(';')[0]!=='application/json')return respond({error:'Neplatný původ požadavku.'},403)
   if(rateLimit('pilot-link-ip:'+address(req),40,900000))return respond({error:'Zkuste to za chvíli.'},429)
   const input=await req.json()
   if(path==='auth/link-info'){
    const {flow}=z.object({flow:flowInput}).parse(input)
    const pending=await getEmailFlow(repository,flow)
    return pending?respond({email:pending.email}):respond({error:'Odkaz už není platný. Požádejte o nový e-mail.'},401)
   }
   const {code,flow}=linkInput.parse(input)
   const pending=flow?await getEmailFlow(repository,flow):undefined
   const verifier=flow?pending?.verifier:cookie(req,pkceCookie)
   if(!verifier||!flowInput.safeParse(verifier).success)return respond({error:'Odkaz už není platný. Požádejte o nový e-mail.'},401)
   const responseHeaders=headers()
   const response=await authRequest(config,'token?grant_type=pkce',{auth_code:code,code_verifier:verifier})
   if(!response||response.status>=500)return respond({error:'Ověření je dočasně nedostupné.'},503)
   if(response.status===429)return respond({error:'Příliš mnoho pokusů. Zkuste to za chvíli.'},429)
   const session=await startSession(req,repository,config,response,responseHeaders,pending?.email)
   if(!session)return respond({error:'Odkaz už není platný. Požádejte o nový e-mail.'},401)
   if(flow)await repository.put('pilot-email-flow-'+flow,null)
   else setCookie(req,responseHeaders,pkceCookie,'',0)
   return Response.json({ok:true},{headers:responseHeaders})
  }
  if(req.method==='POST'&&!sameOrigin(req))return respond({error:'Neplatný původ požadavku.'},403)
  if(path==='auth/otp'&&req.method==='POST'){
   const {email}=otpInput.parse(await req.json())
   if(rateLimit('pilot-otp-ip:'+address(req),12,900000)||rateLimit('pilot-otp-email:'+email,4,900000))return respond({error:'Zkuste to za chvíli.'},429)
   if(!await allowEmail())return respond({error:'Pilot dosáhl dočasného limitu přihlašovacích e-mailů.'},429)
   const {verifier,challenge}=await newChallenge()
   const flow=randomToken(32)
   const redirectTo=new URL('/api/pilot/auth/return',req.url)
   redirectTo.hash=new URLSearchParams({flow}).toString()
   await repository.put<EmailFlow>('pilot-email-flow-'+flow,{email,verifier,expires:Date.now()+900000})
   const response=await authRequest(config,'otp?'+new URLSearchParams({redirect_to:redirectTo.href}),{email,create_user:true,code_challenge:challenge,code_challenge_method:'s256'})
   if(!response?.ok){
    await repository.put('pilot-email-flow-'+flow,null)
    const result=authError.safeParse(await response?.json().catch(()=>null))
    const code=result.success?result.data.error_code:undefined
    if(response?.status===429){
     const message=result.success?result.data.msg:undefined
     if(code==='over_email_send_rate_limit'){
      const wait=message?.match(/after (\d{1,5}) seconds?\b/i)?.[1]
      if(wait)return respond({error:`Další přihlašovací e-mail můžete vyžádat za ${wait} s. Pokud už máte platný odkaz, můžete ho použít.`},429)
      if(message?.trim().toLowerCase()==='email rate limit exceeded')return respond({error:'E-mailová služba vyčerpala limit odesílání pro celý pilot. Pokud už máte platný odkaz, můžete ho použít. Jinak zkuste později.'},429)
     }
     return respond({error:'E-mailová služba dočasně omezuje nové přihlašovací e-maily. Pokud už máte platný odkaz, můžete ho použít.'},429)
    }
    if(code==='email_address_not_authorized')return respond({error:'E-mailová služba zatím nemá povolené doručování na tuto adresu.'},503)
    return respond({error:'Přihlašovací e-mail se nepodařilo odeslat. Zkuste to znovu za chvíli.'},503)
   }
   return respond({ok:true})
  }
  if(path==='auth/verify'&&req.method==='POST'){
   const {email,code}=verifyInput.parse(await req.json())
   if(rateLimit('pilot-verify-ip:'+address(req),30,900000)||rateLimit('pilot-verify-email:'+email,12,900000))return respond({error:'Zkuste to za chvíli.'},429)
   const response=await authRequest(config,'verify',{email,token:code,type:'email'})
   if(!response||response.status>=500||response.status<400&&!response.ok)return respond({error:'Ověření je dočasně nedostupné.'},503)
   if(response.status===429)return respond({error:'Příliš mnoho pokusů. Zkuste to za chvíli.'},429)
   const responseHeaders=headers()
   const session=await startSession(req,repository,config,response,responseHeaders)
   if(!session)return respond({error:'Kód je neplatný nebo vypršel.'},401)
   const who=await identity(session,config,repository)
   return Response.json({role:who.role,name:who.name},{headers:responseHeaders})
  }
  if(path==='auth/signout'&&req.method==='POST'){
   const key=cookie(req,cookieName),responseHeaders=headers()
   if(validBetaToken(key))await repository.put('pilot-session-'+key,null)
   setCookie(req,responseHeaders,cookieName,'',0)
   return Response.json({ok:true},{headers:responseHeaders})
  }
  if(path.startsWith('auth/')||betaOnly.has(path))return respond({error:'Tato akce není v pilotu dostupná.'},404)
  const session=await getSession(req,repository,config)
  if(!session)return respond({error:'Přihlaste se do pilotu.'},401)
  if(path==='team')return await manageTeam(req,config,repository,session)
  return createBeta(scopedRepository(repository),{identity:await identity(session,config,repository),venue:epicPilotVenue})(req,path)
 }catch(error){
  if(error instanceof SyntaxError||error instanceof z.ZodError)return respond({error:'Zkontrolujte zadané údaje.'},400)
  return respond({error:'Služba pilotu je dočasně nedostupná.'},503)
 }
}
