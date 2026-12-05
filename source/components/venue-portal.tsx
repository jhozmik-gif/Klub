import {useState,type PointerEvent} from 'react'
import {motion,useReducedMotion} from 'framer-motion'
import {Building2,CupSoda,MapPin,Music2,Search,ShoppingBag,Tickets} from 'lucide-react'
import {Brand} from './brand'
import {betaPortalKeys,betaPortals,betaVenuePaths,betaVenues,realVenueIdentity,type BetaPortal,type BetaVenue} from '../lib/venues'
import {VenueMark} from './venue-identity'
import {MaskedTitle,WaveBackdrop,revealEase} from './visual-motion'

const icons={customer:ShoppingBag,company:Building2,bar:CupSoda}
const venueTypes={club:'Klub',festival:'Festival'}
const filters=[['all','Vše'],['club','Kluby'],['festival','Festivaly']] as const

function PortalHeader({portal}:{portal?:BetaPortal}){
 return <header className="nq-nav venue-nav"><div className="nq-wrap venue-nav-inner"><Brand/>
  <nav aria-label="Aplikace NOQUEUE">{betaPortalKeys.map(key=>{
   const Icon=icons[key]
   return <a key={key} href={betaPortals[key].path} aria-current={portal===key?'page':undefined}><Icon size={16} aria-hidden="true"/>{betaPortals[key].label}</a>
  })}</nav>
 </div></header>
}

function VenueCard({venue,portal,index}:{venue:BetaVenue;portal:BetaPortal;index:number}){
 const VenueIcon=venue.kind==='festival'?Tickets:Music2
 const identity=realVenueIdentity[venue.slug]
 const reduced=useReducedMotion()
 function point(event:PointerEvent<HTMLDivElement>){
  if(reduced||event.pointerType!=='mouse')return
  const image=event.currentTarget,bounds=image.getBoundingClientRect()
  image.style.setProperty('--photo-x',((event.clientX-bounds.left)/bounds.width-.5)*12+'px')
  image.style.setProperty('--photo-y',((event.clientY-bounds.top)/bounds.height-.5)*10+'px')
 }
 function reset(event:PointerEvent<HTMLDivElement>){
  event.currentTarget.style.removeProperty('--photo-x');event.currentTarget.style.removeProperty('--photo-y')
 }
 return <motion.article className="venue-card" layout={reduced?false:'position'} initial={reduced?false:{opacity:.12,y:22}} animate={{opacity:1,y:0}} transition={{duration:.44,delay:index*.055,ease:revealEase,layout:{duration:.23}}}>
  <a href={betaVenuePaths(venue.slug)[portal]} aria-label={`${betaPortals[portal].open} – ${venue.name}`}>
   <div className={'venue-card-image venue-cover '+venue.image} onPointerMove={point} onPointerLeave={reset}><span className="venue-category"><VenueIcon size={15} aria-hidden="true"/>{venueTypes[venue.kind]}</span><VenueMark venue={venue}/></div>
   <div className="venue-card-body">
    <h2>{venue.name}</h2><span className="venue-location"><MapPin size={14} aria-hidden="true"/>{identity?.address??'Ukázkový provoz · '+venue.city}</span>
    <span className="venue-card-action">{betaPortals[portal].open}</span>
   </div>
  </a>
 </motion.article>
}

export function VenuePortal({portal}:{portal:BetaPortal}){
 const [filter,setFilter]=useState<(typeof filters)[number][0]>('all')
 const [query,setQuery]=useState('')
 const {title,description}=betaPortals[portal]
 const needle=query.trim().toLocaleLowerCase('cs')
 const venues=betaVenues.filter(venue=>(filter==='all'||venue.kind===filter)&&`${venue.name} ${venue.city} ${venueTypes[venue.kind]} ${realVenueIdentity[venue.slug]?.address??''}`.toLocaleLowerCase('cs').includes(needle))
 return <main className="nq-wrap venue-main">
  <div className="venue-heading motion-portal-hero"><WaveBackdrop/><h1><MaskedTitle>{title}</MaskedTitle></h1><p>{description}</p></div>
  <div className="venue-tools">
   <div className="venue-filters" aria-label="Typ podniku">{filters.map(([id,label])=><button key={id} type="button" className="button secondary compact" aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}</div>
   <label className="venue-search"><Search size={18} aria-hidden="true"/><input type="search" aria-label="Vyhledat podnik" placeholder="Vyhledat podnik" value={query} onChange={event=>setQuery(event.target.value)}/></label>
  </div>
  <div className="venue-grid motion-venue-grid">{venues.map((venue,index)=><VenueCard key={venue.slug} venue={venue} portal={portal} index={index}/>)}</div>
  {!venues.length&&<p className="venue-empty" role="status">Žádný podnik neodpovídá vyhledávání.</p>}
  <p className="venue-note">Menu, ceny a platby v NOQUEUE Beta jsou testovací. <a className="venue-photo-credit" href="/podminky#fotografie-provozoven">Zdroje fotografií</a></p>
 </main>
}

export function PortalEntry(){
 const summaries={customer:'Výběr klubu nebo festivalu, menu a objednávky.',company:'Přehled tržeb, objednávek a správa provozu.',bar:'Příjem objednávek, příprava a výdej.'}
 return <div className="venue-portal"><PortalHeader/><main className="nq-wrap venue-main">
  <div className="venue-heading motion-portal-hero"><WaveBackdrop/><p className="nq-eyebrow"><span/>NOQUEUE Beta</p><h1><MaskedTitle>Vstup do bety.</MaskedTitle></h1></div>
  <div className="venue-grid venue-entry-grid">{betaPortalKeys.map(key=>{
   const Icon=icons[key]
   return <article className="venue-card" key={key}><a className="venue-card-body" href={betaPortals[key].path}><Icon size={28} aria-hidden="true"/><h2>{betaPortals[key].label}</h2><p>{summaries[key]}</p></a></article>
  })}</div>
 </main></div>
}
