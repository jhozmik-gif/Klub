import {sameOrigin} from '../source/lib/rate'

const limit=16*1024
const error=(message:string,status:number)=>Response.json({error:message},{status,headers:{'Cache-Control':'private, no-store'}})

export async function boundedPost(request:Request):Promise<Request|Response>{
 if(!request.headers.get('origin')||!sameOrigin(request))return error('Neplatný původ požadavku.',403)
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return error('Požadavek musí být ve formátu JSON.',415)
 if(Number(request.headers.get('content-length'))>limit)return error('Požadavek je příliš velký.',413)
 const reader=request.body?.getReader()
 if(!reader)return error('Chybí obsah požadavku.',400)
 const bytes=new Uint8Array(limit)
 let size=0
 try{
  for(;;){
   const chunk=await reader.read()
   if(chunk.done)break
   if(size+chunk.value.byteLength>limit){void reader.cancel().catch(()=>{});return error('Požadavek je příliš velký.',413)}
   bytes.set(chunk.value,size)
   size+=chunk.value.byteLength
  }
 }catch{return error('Obsah požadavku se nepodařilo načíst.',400)}
 return new Request(request.url,{method:'POST',headers:request.headers,body:bytes.subarray(0,size)})
}
