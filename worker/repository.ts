import type {BetaRepository} from '../source/lib/beta-types'
type RecordRow={value:string;revision:number}
type Statement={
 bind(...values:(string|number)[]):Statement
 first<T>():Promise<T|null>
 run():Promise<{meta:{changes:number}}>
}
export type D1={prepare(query:string):Statement}

export async function takeHourlyBudget(db:D1,kind:'public-writes'|'pilot-email',limit:number){
 const hour=Math.floor(Date.now()/3600000)
 const key='quota-'+kind
 const result=await db.prepare(`INSERT INTO beta_records (key, value) VALUES (?, json_object('hour', ?, 'count', 1))
  ON CONFLICT(key) DO UPDATE SET
    value=json_object('hour', ?, 'count', CASE WHEN json_extract(beta_records.value, '$.hour')=? THEN json_extract(beta_records.value, '$.count')+1 ELSE 1 END),
    revision=beta_records.revision+1
  WHERE json_extract(beta_records.value, '$.hour') < ? OR
    (json_extract(beta_records.value, '$.hour') = ? AND json_extract(beta_records.value, '$.count') < ?)`)
  .bind(key,hour,hour,hour,hour,hour,limit).run()
 return result.meta.changes===1
}

export async function pruneExpiredPilotAuth(db:D1){
 await db.prepare(`DELETE FROM beta_records WHERE key IN (
  SELECT key FROM beta_records
  WHERE (key GLOB 'pilot-session-*' OR key GLOB 'pilot-email-flow-*')
    AND (value='null' OR json_extract(value,'$.expires') < ?)
  LIMIT 40
 )`).bind(Date.now()).run()
}

export function d1Repository(db:D1):BetaRepository{
 const read=(key:string)=>db.prepare('SELECT value, revision FROM beta_records WHERE key = ?').bind(key).first<RecordRow>()
 return {
  async get<T>(key:string){const row=await read(key);return row?JSON.parse(row.value) as T:null},
  async put<T>(key:string,value:T){
   await db.prepare('INSERT INTO beta_records (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, revision=revision+1').bind(key,JSON.stringify(value)).run()
  },
  async change<T,R>(key:string,initial:()=>T,mutate:(value:T)=>R){
   for(let i=0;i<10;i++){
    const row=await read(key)
    const value=row?JSON.parse(row.value) as T:initial()
    const result=mutate(value)
    const payload=JSON.stringify(value)
    const written=row
      ?row.value===payload?{meta:{changes:1}}:await db.prepare('UPDATE beta_records SET value=?, revision=revision+1 WHERE key=? AND revision=?').bind(payload,key,row.revision).run()
      :await db.prepare('INSERT OR IGNORE INTO beta_records (key, value) VALUES (?, ?)').bind(key,payload).run()
    if(written.meta.changes===1)return result
   }
   throw new Error('Concurrent beta writes could not be reconciled')
  }
 }
}
