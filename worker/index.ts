import {attachBetaSession,createBeta} from '../source/lib/beta'
import {betaPortals,betaRoute,epicPilotVenue} from '../source/lib/venues'
import {d1Repository,pruneExpiredPilotAuth,takeHourlyBudget,type D1} from './repository'
import {pilotRequest,type PilotEnv} from './pilot'
import {address,rateLimit} from '../source/lib/rate'
import {boundedPost} from './request-body'
import {assets,assetVersion} from '../.generated/embedded-assets'
const headers={
 'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Permissions-Policy':'camera=(self), microphone=(), geolocation=()',
 'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'"
}
const pages=new Set(['/','/prihlaseni','/registrace','/podminky','/soukromi','/cookies','/vraceni-plateb','/zpracovani'])
const labels={menu:'Nápojový lístek',bartender:'Objednávky na baru',pickup:'Výdej objednávek',dashboard:'Přehled podniku',admin:'Super Admin'}
const manifests={customer:'/manifest.webmanifest',company:'/firmy.webmanifest',bar:'/bar.webmanifest'}
const touchIcons={customer:'/icon-192.png',company:'/firmy-192.png',bar:'/bar-192.png'}
function shell(path:string,route:ReturnType<typeof betaRoute>,openBeta=false){
 const preload=path==='/'?'<link rel="preload" href="/noqueue-coupe.webp" as="image" fetchpriority="high">':''
 const pilot=path==='/pilot'||path.startsWith('/pilot/')
 const title=pilot?'Pilot EPIC Prague | NOQUEUE':route&&'venue' in route?route.venue.name+' · '+labels[route.view]+' | NOQUEUE':route?betaPortals[route.portal].label+' | NOQUEUE':path==='/'?'NOQUEUE — Objednávky nápojů přes QR':'NOQUEUE Beta'
 const manifest=!pilot&&route?.portal?'<link rel="manifest" href="'+manifests[route.portal]+'?v='+assetVersion+'"><link rel="apple-touch-icon" href="'+touchIcons[route.portal]+'"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">':''
 return '<!doctype html><html lang="cs"'+(openBeta?' data-open-beta="true"':'')+'><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#09090b"><meta name="description" content="NOQUEUE Beta · testovací provoz objednávek a výdeje nápojů."><link rel="icon" href="/icon.svg">'+manifest+preload+'<link rel="stylesheet" href="/beta.css?v='+assetVersion+'"><title>'+title+'</title></head><body><div id="root"></div><script src="/beta.js?v='+assetVersion+'" defer></script></body></html>'
}
export default {
 async fetch(req:Request,env:PilotEnv&{DB?:D1;NOQUEUE_OPEN_BETA?:string}){
  const url=new URL(req.url),path=url.pathname.replace(/\/$/,'')||'/'
  const openBeta=env.NOQUEUE_OPEN_BETA==='true'
  const pilot=path==='/pilot'||path.startsWith('/pilot/')
  if(openBeta&&(pilot||path==='/api/pilot'||path.startsWith('/api/pilot/')||['/api/leads','/api/demo/lead','/admin','/prihlaseni','/registrace'].includes(path)))return new Response('Stránka nebyla nalezena.',{status:404,headers})
  if(openBeta&&path==='/'&&(req.method==='GET'||req.method==='HEAD'))return new Response(null,{status:302,headers:{...headers,Location:'/firmy/'+epicPilotVenue,'Cache-Control':'no-store'}})
  if(req.method==='POST'&&(path==='/api/leads'||path.startsWith('/api/demo/')||path.startsWith('/api/pilot/'))){
   const incoming=await boundedPost(req)
   if(incoming instanceof Response)return incoming
   req=incoming
  }
  if(path==='/api/leads'||path.startsWith('/api/demo/')){
   if(!env.DB)return Response.json({error:'Úložiště testovací směny není připojeno.'},{status:503})
   const action=path==='/api/leads'?'lead':path.slice('/api/demo/'.length)
   if(openBeta&&rateLimit('open-beta:'+address(req),450))return Response.json({error:'Příliš mnoho požadavků.'},{status:429})
   if(openBeta&&req.method==='POST'&&action!=='cart'&&!await takeHourlyBudget(env.DB,'public-writes',4000))return Response.json({error:'Beta dosáhla dočasného limitu zápisů. Zkuste to později.'},{status:429})
   return createBeta(d1Repository(env.DB),undefined,openBeta)(req,action)
  }
  if(path==='/api/pilot/auth/return'&&req.method==='GET'){
   const pageHeaders=new Headers({...headers,'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'})
   return new Response(shell('/pilot',undefined),{headers:pageHeaders})
  }
  if(path.startsWith('/api/pilot/')){
   if(!env.DB)return Response.json({error:'Úložiště pilotu není připojeno.'},{status:503})
   const db=env.DB
   return pilotRequest(req,env,d1Repository(db),path.slice('/api/pilot/'.length),async()=>{
    if(!await takeHourlyBudget(db,'pilot-email',50))return false
    await pruneExpiredPilotAuth(db)
    return true
   })
  }
  if(req.method!=='GET'&&req.method!=='HEAD')return new Response(null,{status:405,headers})
  const asset=assets[path]
  if(asset){
   const content=req.method==='HEAD'?null:Uint8Array.from(atob(asset.base64),c=>c.charCodeAt(0))
   return new Response(content,{headers:{...headers,'Content-Type':asset.type,'Cache-Control':path==='/sw.js'?'no-cache':'public, max-age=300'}})
  }
  const route=betaRoute(pilot?path.slice(6):path)
  const pilotPage=pilot&&(path==='/pilot'||path==='/pilot/zakaznici/objednavky'||route&&'venue' in route&&route.venue.slug===epicPilotVenue&&route.view!=='admin')
  if(pilot?!pilotPage:!route&&!pages.has(path))return new Response('Stránka nebyla nalezena.',{status:404,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}})
  const pageHeaders=new Headers({...headers,'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'})
  if(req.method==='GET'&&!pilot&&route)attachBetaSession(req,pageHeaders)
  return new Response(req.method==='HEAD'?null:shell(path,route,openBeta),{headers:pageHeaders})
 }
}
