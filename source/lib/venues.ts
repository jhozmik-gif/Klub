export const betaVenues=[
 {slug:'epic-club-prague',name:'EPIC Club Prague',city:'Praha',kind:'club',image:'epic',barNames:['Main Floor Bar','Lounge Bar'],menuIds:['8','9','11','12','22','24','28','30','31'],priceOffset:1000},
 {slug:'duplex',name:'DupleX',city:'Praha',kind:'club',image:'duplex',barNames:['Rooftop Bar','Club Bar'],menuIds:['8','9','10','13','23','24','28','33','37'],priceOffset:2000},
 {slug:'eclipse-club-prague',name:'ECLIPSE Club Prague',city:'Praha',kind:'club',image:'eclipse'},
 {slug:'noqueue-festival',name:'NOQUEUE Festival',city:'Praha',kind:'festival',image:'festival',barNames:['Main Stage Bar','Garden Bar'],menuIds:['9','10','22','23','28','29','30','31','32'],priceOffset:0}
] as const

export type BetaVenue=(typeof betaVenues)[number]
type RealVenueIdentity={address:string;website:string;logo:{src:string;width:number;height:number}}
export const realVenueIdentity:Partial<Record<BetaVenue['slug'],RealVenueIdentity>>={
 'epic-club-prague':{address:'Revoluční 3, Praha 1',website:'https://www.epicprague.com/',logo:{src:'/venues/epic-logo.png',width:180,height:180}},
 duplex:{address:'Václavské náměstí 21, Praha 1',website:'https://www.duplex.cz/',logo:{src:'/venues/duplex-logo.png',width:200,height:68}}
}
export const defaultBetaVenue='eclipse-club-prague'
export const epicPilotVenue='epic-club-prague'
export const findBetaVenue=(slug:string)=>betaVenues.find(venue=>venue.slug===slug)

export const inMenuPreview=()=>typeof location!=='undefined'&&new URLSearchParams(location.search).get('preview')==='1'
export const inPilot=()=>typeof location!=='undefined'&&(location.pathname==='/pilot'||location.pathname.startsWith('/pilot/'))
export const inOpenBeta=()=>typeof document!=='undefined'&&document.documentElement.dataset.openBeta==='true'
export const appPath=(path:string)=>(inPilot()?'/pilot':'')+path

export const betaPortals={
 customer:{path:'/zakaznici',label:'Zákazníci',view:'menu',title:'Vyberte si podnik.',description:'Najděte svůj klub nebo festival a otevřete si nápojový lístek.',open:'Otevřít menu'},
 company:{path:'/firmy',label:'Pro firmy',view:'dashboard',title:'Přehled podniku.',description:'Vyberte provozovnu pro správu menu, objednávek a tržeb.',open:'Otevřít přehled'},
 bar:{path:'/bar',label:'Pro bar',view:'bartender',title:'Objednávky na baru.',description:'Vyberte provozovnu a otevřete frontu objednávek pro obsluhu.',open:'Otevřít frontu'}
} as const
export type BetaPortal=keyof typeof betaPortals
export const betaPortalKeys=['customer','company','bar'] as const
type BetaRoute={portal:BetaPortal;screen:'venues'|'profile'|'orders'}|{view:'menu'|'dashboard'|'bartender'|'pickup'|'admin';venue:BetaVenue;portal?:BetaPortal}

export const betaVenuePaths=(slug:string)=>({
 customer:appPath('/zakaznici/menu/'+slug),company:appPath('/firmy/'+slug),bar:appPath('/bar/'+slug),pickup:appPath('/bar/'+slug+'/vydej')
})

export function betaRoute(path:string):BetaRoute|undefined{
 for(const portal of betaPortalKeys){
  const base=betaPortals[portal].path
  if(path===base)return {portal,screen:'venues'}
  if(path===base+'/profil')return {portal,screen:'profile'}
 }
 if(path==='/zakaznici/objednavky')return {portal:'customer',screen:'orders'}
 const legacy={ '/dashboard':{view:'dashboard',portal:'company'},'/bartender':{view:'bartender',portal:'bar'},'/admin':{view:'admin'} } as const
 const mode=legacy[path as keyof typeof legacy]
 if(mode)return {...mode,venue:findBetaVenue(defaultBetaVenue)!}
 const [,section,slug,subpage,...rest]=path.split('/')
 if(rest.length)return
 if(section==='zakaznici'&&slug==='menu'&&subpage){
  const venue=findBetaVenue(subpage)
  if(venue)return {view:'menu',portal:'customer',venue}
 }
 const venue=slug?findBetaVenue(slug):undefined
 if(!venue)return
 if(section==='bar'&&subpage==='vydej')return {view:'pickup',portal:'bar',venue}
 if(subpage)return
 switch(section){
  case 'menu':return {view:'menu',portal:'customer',venue} as const
  case 'firmy':return {view:'dashboard',portal:'company',venue} as const
  case 'bar':return {view:'bartender',portal:'bar',venue} as const
  case 'pickup':return {view:'pickup',venue} as const
 }
}

export function betaApi(action:string,venue:string,query?:Record<string,string>){
 const pilot=inPilot()
 return (pilot?'/api/pilot/':'/api/demo/')+action+'?'+new URLSearchParams({...query,venue:pilot?epicPilotVenue:venue})
}
