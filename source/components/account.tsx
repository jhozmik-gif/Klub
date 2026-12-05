'use client'
import {useState,type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import Link from 'next/link'
import {ArrowUpRight} from 'lucide-react'
import {Brand} from './brand'
export function Account({register,demo,plan,referral}:{register:boolean;demo:boolean;plan:string;referral?:string}){
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const router=useRouter()
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setMessage('');const data=Object.fromEntries(new FormData(event.currentTarget));try{const result=await fetch(demo&&register?'/api/leads':'/api/auth/'+(register?'signup':'signin'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(demo&&register?{...data,kind:'registrace',message:'Zvolený tarif: '+plan+(referral?' · Referral '+referral:'')}:{...data,plan,referral})});const body=await result.json();if(!result.ok){setMessage(body.error);return}if(register)setMessage(demo?'Žádost o registraci jsme uložili.':'Zkontrolujte e-mail a potvrďte registraci.');else router.push('/dashboard')}catch{setMessage('Spojení se serverem se nezdařilo.')}finally{setBusy(false)}}
 return <main className="shell legal"><Brand/><h1>{register?(demo?'Ukázková registrace':'Registrace podniku'):'Přihlášení'}</h1>{register&&<p>Tarif {plan}{demo?' · Použijte fiktivní údaje a e-mail s koncovkou .test.':''}</p>}<form onSubmit={submit}>{register&&<><label>Jméno<input name="name" required maxLength={100}/></label><label>Název podniku<input name="venue" required maxLength={100}/></label></>}<label>E-mail<input type="email" name="email" required autoComplete={demo?'off':'email'} placeholder={demo?'host@example.test':undefined}/></label>{(!register||!demo)&&<label>Heslo<input name="password" type="password" minLength={8} required autoComplete={register?'new-password':'current-password'}/></label>}<button className="button primary" disabled={busy}>{register?(demo?'Uložit ukázkovou poptávku':'Registrovat podnik'):'Přihlásit se'} <ArrowUpRight size={16}/></button><p role="status">{message}</p></form>{demo&&!register&&<Link className="button secondary" href="/dashboard">Pokračovat do dema</Link>}<p><Link href={register?'/prihlaseni':'/registrace'}>{register?'Už máte účet? Přihlaste se.':'Registrovat podnik'}</Link></p></main>
}
