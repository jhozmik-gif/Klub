import type {OrderIssue,Stage} from './domain'
import type {BetaPortal,BetaVenue} from './venues'
import type {OrderEta} from './bar-queue'

export const betaLoginMethods=['apple','google','email','phone'] as const
export type BetaLoginMethod=(typeof betaLoginMethods)[number]
export const betaLoginLabels:Record<BetaLoginMethod,string>={apple:'Apple / iCloud',google:'Google / Gmail',email:'E-mail',phone:'Telefonní číslo'}
export const betaVerificationCode='246810'

type Persona={id:string;name:string;initials:string;role:string;tone:string}
export const mobilePersonas:Record<BetaPortal,readonly Persona[]>={
 customer:[{id:'tereza',name:'Tereza',initials:'T',role:'Host',tone:'violet'},{id:'alex',name:'Alex',initials:'A',role:'Host',tone:'rose'},{id:'sam',name:'Sam',initials:'S',role:'Host',tone:'blue'}],
 company:[{id:'tereza',name:'Tereza',initials:'T',role:'Majitelka',tone:'violet'},{id:'david',name:'David',initials:'D',role:'Manažer',tone:'blue'}],
 bar:[{id:'alex',name:'Alex',initials:'A',role:'Barman',tone:'rose'},{id:'nina',name:'Nina',initials:'N',role:'Vedoucí směny',tone:'violet'}]
}
export const getPersona=(portal:BetaPortal,id:string)=>mobilePersonas[portal].find(persona=>persona.id===id)
export type MobileProfile={method:BetaLoginMethod;persona:string}
export type BetaReview={orderId:string;rating:number;note:string;created:number}
export type MobileOrder={id:string;code:string;venue:BetaVenue['slug'];venueName:string;barName:string;status:Stage;total:number;created:number;items:string[];current:boolean;noPayment?:true;review?:BetaReview;issue?:OrderIssue;estimate?:OrderEta}
export type CustomerActivity={orders:MobileOrder[];completed:number;reviews:number;points:number}

const levels=[{name:'Nováček',min:0},{name:'Štamgast',min:200},{name:'VIP host',min:500},{name:'Legenda',min:1000}]
export function loyaltyLevel(points:number){
 const index=levels.findLastIndex(level=>points>=level.min)
 const current=levels[Math.max(0,index)],next=levels[index+1]
 return {rank:index+1,current,next,progress:next?Math.round((points-current.min)/(next.min-current.min)*100):100}
}
