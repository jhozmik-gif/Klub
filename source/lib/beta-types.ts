import {plans,type Bar,type Drink,type Order} from './domain'
import type {PilotShift} from './pilot-shift'
import {bars,categories,menu,seedOrders,venueName} from './seed'
import type {BetaVenue} from './venues'
import type {BetaReview} from './mobile-profile'

export type BetaRole='owner'|'guest'|'staff'
export type DemoEvent={kind:'cart'|'cart_empty'|'checkout'|'cancel'|'paid'|'payment_failed'|'refund';time:number;wait:number;value:number;session:string}
export type BetaGroup={host:string;items:Record<string,Record<string,number>>;claims:Record<string,{members:string[];expires:number}>}
export type DemoState={
 pilotShift?:PilotShift;
 preparation?:{enabled:boolean;overrides:Record<string,string>};
 bars:Bar[];menu:Drink[];orders:Order[];events:DemoEvent[];
 staff:{name:string;role:string}[];promos:{code:string;percent:number}[];
 settings:{fee:number;price:number;plan:string;active:boolean;happy:number;happyStart:string;happyEnd:string;fixed?:number;noPayment?:boolean};
 audit:{text:string;at:number}[];requests:Record<string,string>;
 leads?:{name:string;email:string;venue:string;message:string;kind:string;at:number}[];groups?:Record<string,BetaGroup>;branding?:{name:string;accent:string;ico:string;dic:string;vat:boolean;logo:string};
 schedule?:{id:string;name:string;starts_at:string;ends_at:string|null}[];reviews?:Record<string,BetaReview>
}
export function initialDemo():DemoState{
 const catalog=menu.map(drink=>({...drink,unitCost:Math.round(drink.price*.29)}))
 const orders=seedOrders().map(order=>({...order,items:order.items.map(line=>({...line,unitCost:catalog.find(drink=>drink.id===line.drink.id)?.unitCost})),gatewayFee:Math.round(order.total*.015)+650,gatewayCurrency:'CZK'}))
 return {
  bars:structuredClone(bars),menu:catalog,orders,events:[],groups:{},schedule:[],
  branding:{name:venueName,accent:'#854bee',ico:'',dic:'',vat:true,logo:''},
  staff:[{name:'Tereza Nováková',role:'Majitel'},{name:'David Černý',role:'Manažer'},{name:'Alex Dvořák',role:'Barman'}],
  promos:[{code:'ECLIPSE10',percent:10}],
  settings:{fee:200,price:plans[1].price,plan:'Pro',active:true,happy:0,happyStart:'18:00',happyEnd:'20:00',fixed:0},
  audit:[],requests:{}
 }
}
export function initialDemoForVenue(venue:BetaVenue):DemoState{
 if(!('barNames' in venue))return initialDemo()
 const catalog=venue.menuIds.map(id=>{
  const drink=menu.find(drink=>drink.id===id)!
  const price=drink.price+venue.priceOffset
  return {...drink,price,unitCost:Math.round(price*.29)}
 })
 return {
  bars:venue.barNames.map((name,index)=>({id:index===0?'main':'second',name,staff:index===0?3:2,open:true,categories:[...categories],limit:18})),
  menu:catalog,orders:[],events:[],groups:{},schedule:[],
  branding:{name:venue.name,accent:'#854bee',ico:'',dic:'',vat:true,logo:''},
  staff:[],promos:[],settings:{fee:200,price:plans[0].price,plan:'Starter',active:true,happy:0,happyStart:'18:00',happyEnd:'20:00',fixed:0},
  audit:[],requests:{}
 }
}
export const betaCategories=categories
export function randomToken(length=24){
 return Array.from(crypto.getRandomValues(new Uint8Array(length)),byte=>byte.toString(16).padStart(2,'0')).join('')
}
export const validBetaToken=(value:string|undefined|null):value is string=>Boolean(value&&/^[a-f0-9]{48}$/.test(value))
export interface BetaRepository{
 get<T>(key:string):Promise<T|null>
 put<T>(key:string,value:T):Promise<void>
 change<T,R>(key:string,initial:()=>T,mutate:(value:T)=>R):Promise<R>
}
