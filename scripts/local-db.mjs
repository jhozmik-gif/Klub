import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'

export function localD1(path){
 const sqlite=new DatabaseSync(path)
 if(!sqlite.prepare("select name from sqlite_master where name='beta_records'").get()){
  sqlite.exec(readFileSync(new URL('../drizzle/0000_beta_records.sql',import.meta.url),'utf8'))
 }
 return {
  close:()=>sqlite.close(),
  prepare(query){
   const statement=sqlite.prepare(query)
   return {bind(...values){return {
    async first(){return statement.get(...values)??null},
    async run(){return {meta:{changes:Number(statement.run(...values).changes)}}}
   }}}
  }
 }
}
