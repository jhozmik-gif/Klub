import http from 'node:http'
import {mkdir} from 'node:fs/promises'
import {localD1} from './local-db.mjs'
import worker from '../dist/server/index.js'
const args=new Map()
for(let index=2;index<process.argv.length;index++){
 const flag=process.argv[index]
 if(flag.startsWith('--')&&process.argv[index+1]&&!process.argv[index+1].startsWith('--'))args.set(flag,process.argv[++index])
}
await mkdir('.beta-local',{recursive:true})
const env={...process.env,DB:localD1('.beta-local/beta.sqlite')}
http.createServer(async(req,res)=>{
 try{
  const args={method:req.method,headers:req.headers}
  if(!['GET','HEAD'].includes(req.method)){args.body=req;args.duplex='half'}
  const result=await worker.fetch(new Request('http://'+req.headers.host+req.url,args),env)
  const responseHeaders=Object.fromEntries(result.headers)
  const cookies=result.headers.getSetCookie()
  if(cookies.length)responseHeaders['set-cookie']=cookies
  res.writeHead(result.status,responseHeaders)
  res.end(Buffer.from(await result.arrayBuffer()))
 }catch{res.writeHead(500).end('Testovací služba se nepodařila načíst.')}
}).listen(Number(args.get('--port')??4173),args.get('--host')??'127.0.0.1')
