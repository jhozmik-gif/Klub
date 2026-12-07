import Link from 'next/link'
export function Brand({href='/'}:{href?:string}={}){return <Link className="brand" href={href} aria-label="nonqueue.com – úvod"><span className="brandIcon"><i/><i/><i/></span><span>nonqueue<span className="brandDot">.</span>com</span></Link>}
export const roles=[['Veřejný web','/'],['Zákazníci','/zakaznici'],['Pro bar','/bar'],['Pro firmy','/firmy'],['Super Admin','/admin']]
