import {MapPin} from 'lucide-react'
import {orderStatusLabel,type Order} from '../lib/domain'
import type {OrderEta} from '../lib/bar-queue'
import {OrderCountdown} from './bar-wait'
import {OrderSignal} from './visual-motion'

type ProgressOrder=Pick<Order,'code'|'status'|'noPayment'|'readyAt'>&{estimate?:OrderEta}
const english={
 pending_payment:'Awaiting payment',paid:'Paid',accepted:'Accepted',preparing:'Preparing',
 ready:'Ready for pickup',completed:'Collected',cancelled:'Cancelled',refunded:'Refunded'
}

export function OrderProgress({order,bar,language='cs',staff=false,serverTime,pickupCode,connected=true}:{order:ProgressOrder;bar?:string;language?:'cs'|'en';staff?:boolean;serverTime?:number;pickupCode?:string;connected?:boolean}){
 const readyForGuest=!staff&&order.status==='ready'
 const label=!staff&&order.status==='paid'&&order.noPayment?(language==='cs'?'Přijato barem':'Received by bar')
  :readyForGuest&&language==='cs'?'Připraveno k vyzvednutí'
  :language==='cs'?orderStatusLabel(order):order.status==='paid'&&order.noPayment?'In queue':english[order.status]
 return <div className="order-progress" data-stage={order.status}>
  <div className="order-progress-heading">
   <div><strong>#{order.code}</strong>{bar&&<span><MapPin size={14} aria-hidden="true"/>{bar}</span>}</div>
   <OrderSignal status={order.status}>{label}</OrderSignal>
  </div>
  {connected&&!readyForGuest&&<OrderCountdown compact staff={staff} status={order.status} estimate={order.estimate} readyAt={order.readyAt} serverTime={serverTime} language={language}/>}
  {readyForGuest&&pickupCode&&<div className="order-progress-code"><span>{language==='cs'?'Výdejní kód':'Pickup code'}</span><strong>{pickupCode}</strong></div>}
 </div>
}
