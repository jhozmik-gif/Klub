import {Eclipse} from 'lucide-react'
import {realVenueIdentity,type BetaVenue} from '../lib/venues'

export function VenueMark({venue}:{venue:BetaVenue}){
 const identity=realVenueIdentity[venue.slug]
 if(identity)return <span className={'venue-mark '+venue.image} aria-hidden="true">
  {venue.image==='epic'?<span className="venue-wordmark">EPIC</span>:<span className="venue-wordmark">Duple<b>X</b></span>}
 </span>
 if(venue.kind==='festival')return <span className="venue-mark festival" aria-hidden="true"><span className="brandIcon"><i/><i/><i/></span><span>NOQUEUE<small>FESTIVAL</small></span></span>
 return <span className="venue-mark eclipse" aria-hidden="true"><Eclipse size={19}/><span>ECLIPSE</span></span>
}
