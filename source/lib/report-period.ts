const dayMs=86400000
const pragueDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Prague',year:'numeric',month:'2-digit',day:'2-digit'})
const pragueOffset=new Intl.DateTimeFormat('en',{timeZone:'Europe/Prague',timeZoneName:'shortOffset'})
export const dateInPrague=(date:Date)=>pragueDate.format(date)
function boundary(day:string,next=false){
 const midnight=Date.parse(day+'T00:00:00Z')+(next?dayMs:0)
 const offset=pragueOffset.formatToParts(midnight).find(p=>p.type==='timeZoneName')?.value
 const parts=offset?.match(/^GMT([+-])(\d{1,2})(?::(\d{2}))?$/)
 if(!parts)return midnight
 const minutes=Number(parts[2])*60+Number(parts[3]??0)
 return midnight-(parts[1]==='-'?-1:1)*minutes*60000
}
export function reportPeriod(days:number,from:string,to:string,now=Date.now()){
 const start=from&&to?Date.parse(from+'T00:00:00Z'):NaN,end=from&&to?Date.parse(to+'T00:00:00Z'):NaN
 const range=(end-start)/dayMs+1
 return Number.isFinite(range)&&range>=1&&range<=366
  ?{since:boundary(from),until:boundary(to,true),buckets:Math.min(30,range)}
  :{since:now-days*dayMs,until:now,buckets:Math.min(30,days)}
}
