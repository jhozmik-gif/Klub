const windows=new Map<string,{hits:number;until:number}>()
export function rateLimit(key:string,max:number,windowMs=60000){
  const now=Date.now(),entry=windows.get(key)
  if(windows.size>=5000) for(const [k,v] of windows)if(v.until<=now)windows.delete(k)
  if(!entry&&windows.size>=5000)return true
  if(!entry||entry.until<=now){windows.set(key,{hits:1,until:now+windowMs});return false}
  return ++entry.hits>max
}
export function address(request:Request){return request.headers.get('cf-connecting-ip')?.trim()||'unknown'}
export function sameOrigin(request:Request){
  const origin=request.headers.get('origin')
  if(!origin)return true
  try{
    const host=new URL(origin).host
    return origin===process.env.NEXT_PUBLIC_APP_URL||host===new URL(request.url).host||host===request.headers.get('host')||host===request.headers.get('x-forwarded-host')
  }catch{return false}
}
