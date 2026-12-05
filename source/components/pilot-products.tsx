import {useEffect,useRef,useState,type FormEvent} from 'react'
import {ChevronDown,Pencil,Plus,Search,X} from 'lucide-react'
import {czk,preparationGuideMaxLength,type Drink} from '../lib/domain'
import {categories} from '../lib/seed'

type ProductAction=(name:string,body:unknown)=>Promise<unknown>

function ProductEditor({id,product,recipe,venue,busy,onSave,onClose}:{id:string;product?:Drink;recipe?:string;venue:string;busy:boolean;onSave:ProductAction;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [category,setCategory]=useState(product?.category??'')
 const [alcohol,setAlcohol]=useState(product?.alcohol??false)
 const [error,setError]=useState('')
 useEffect(()=>{
  const element=dialog.current
  element?.showModal()
  return ()=>{element?.close()}
 },[])
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  const fields=new FormData(event.currentTarget)
  const amount=(name:string)=>Math.round(Number(fields.get(name))*100)
  const name=String(fields.get('name')??'').trim()
  const allergens=String(fields.get('allergens')??'').split(',').map(value=>value.trim()).filter(Boolean).map(Number)
  if(name.length<2){setError('Zadejte název o délce alespoň dva znaky.');return}
  if(allergens.some(value=>!Number.isInteger(value)||value<1||value>14)){
   setError('Alergeny zadejte jako čísla 1 až 14 oddělená čárkou.');return
  }
  setError('')
  if(!await onSave('menu',{
   id,name,category,alcohol,description:String(fields.get('description')??'').trim(),en:String(fields.get('en')??'').trim(),
   price:amount('price'),unitCost:fields.get('unitCost')?amount('unitCost'):null,ml:Number(fields.get('ml')),seconds:Number(fields.get('seconds')),
   vat:Number(fields.get('vat')),allergens:[...new Set(allergens)],preparation:String(fields.get('preparation')??'').trim()
  }))setError('Produkt se nepodařilo uložit. Zkontrolujte údaje a zkuste to znovu.')
 }
 return <dialog ref={dialog} className="pilot-product-editor" aria-labelledby="pilot-product-title" onCancel={event=>{event.preventDefault();if(!busy)onClose()}}>
  <div className="pilot-product-editor-head"><div><h2 id="pilot-product-title">{product?'Upravit produkt':'Přidat produkt'}</h2><p>{venue}</p></div><button className="iconButton" type="button" aria-label="Zavřít" disabled={busy} onClick={onClose}><X size={20}/></button></div>
  <form className="formGrid" onSubmit={save} onInvalidCapture={event=>{
   const target=event.target as HTMLElement
   const details=target.closest('details')
   if(details)details.open=true
  }}>
   <label>Název<input name="name" autoFocus minLength={2} maxLength={80} required defaultValue={product?.name}/></label>
   <div className="pilot-product-fields">
    <label>Cena v Kč<input name="price" type="number" inputMode="decimal" min={1} max={99999.99} step=".01" required defaultValue={product?product.price/100:undefined}/></label>
    <label>Kategorie<select value={category} required onChange={event=>{const value=event.target.value;setCategory(value);if(!product)setAlcohol(value!==''&&value!=='Nealko')}}><option value="">Vyberte kategorii</option>{categories.map(value=><option key={value}>{value}</option>)}</select></label>
   </div>
   <label>Popis<input name="description" maxLength={180} defaultValue={product?.description}/></label>
   <label className="row"><input type="checkbox" checked={alcohol} onChange={event=>setAlcohol(event.target.checked)}/> Obsahuje alkohol (18+)</label>
   <details className="pilot-product-details"><summary>Postup pro obsluhu <ChevronDown size={16} aria-hidden="true"/></summary><div className="formGrid">
    <label>Postup přípravy<textarea name="preparation" rows={4} maxLength={preparationGuideMaxLength} defaultValue={recipe} placeholder="Např. 45 ml ginu, 120 ml toniku, led a plátek limety."/></label>
    <small>Uveďte množství na jednu porci, postup a způsob podání.</small>
   </div></details>
   <details className="pilot-product-details"><summary>Další údaje <ChevronDown size={16}/></summary><div className="formGrid">
    <label>Anglický popis<input name="en" maxLength={180} defaultValue={product?.en}/></label>
    <div className="pilot-product-fields">
     <label>Objem v ml<input name="ml" type="number" min={1} max={10000} defaultValue={product?.ml??200} required/></label>
     <label>Příprava v sekundách<input name="seconds" type="number" min={1} max={1800} defaultValue={product?.seconds??60} required/></label>
     <label>DPH<select name="vat" defaultValue={product?.vat??21}><option value={21}>21 %</option><option value={12}>12 %</option></select></label>
     <label>Náklad na porci v Kč<input name="unitCost" type="number" min={0} max={99999.99} step=".01" defaultValue={product?.unitCost===undefined?undefined:product.unitCost/100}/></label>
    </div>
    <label>Alergeny<input name="allergens" placeholder="Např. 1, 7" defaultValue={product?.allergens.join(', ')}/></label>
   </div></details>
   {error&&<p className="notice" role="alert">{error}</p>}
   <div className="pilot-product-save"><button className="button primary" disabled={busy}>{busy?'Ukládám…':'Uložit produkt'}</button></div>
  </form>
 </dialog>
}

export function PilotProducts({products,recipes,venue,editing,busy,action,onAdd,onEdit,onClose}:{products:Drink[];recipes?:Record<string,string>;venue:string;editing?:string;busy:boolean;action:ProductAction;onAdd:()=>void;onEdit:(id:string)=>void;onClose:()=>void}){
 const [search,setSearch]=useState(''),[notice,setNotice]=useState('')
 const query=search.trim().toLocaleLowerCase('cs')
 const visible=products.filter(product=>!query||`${product.name} ${product.category}`.toLocaleLowerCase('cs').includes(query))
 const product=products.find(item=>item.id===editing)
 async function save(name:string,body:unknown){
  const result=await action(name,body)
  if(result){onClose();setSearch('');setNotice('Produkt uložen.')}
  return result
 }
 return <section className="pilot-products" aria-label="Produkty provozovny">
  <div className="pilot-products-tools"><label className="search"><Search size={16}/><input aria-label="Vyhledat produkt" placeholder="Vyhledat produkt" value={search} onChange={event=>setSearch(event.target.value)}/></label><button className="button primary compact" onClick={()=>{setNotice('');onAdd()}}><Plus size={16}/> <span>Přidat produkt</span></button></div>
  {notice&&<p className="pilot-product-notice" role="status">{notice}</p>}
  {visible.length?<ul className="pilot-product-list">{visible.map(item=><li key={item.id}>
   <div className="pilot-product-name"><strong>{item.name}</strong><small>{item.category}</small></div><strong className="pilot-product-price">{czk(item.price)}</strong>
   <button type="button" className="pilot-product-stock" data-stock={item.stock} disabled={busy} aria-label={`${item.name}: ${item.stock?'skrýt z nabídky':'zobrazit v nabídce'}`} onClick={()=>void action('stock',{id:item.id,stock:!item.stock})}><i/>{item.stock?'V nabídce':'Skryto'}</button>
   <button type="button" className="iconButton" aria-label={'Upravit '+item.name} onClick={()=>{setNotice('');onEdit(item.id)}}><Pencil size={16}/></button>
  </li>)}</ul>:<p className="pilot-product-notice">{query?'Žádný produkt neodpovídá hledání.':'V nabídce zatím nejsou žádné produkty.'}</p>}
  {editing&&<ProductEditor key={editing} id={editing} product={product} recipe={recipes&&Object.hasOwn(recipes,editing)?recipes[editing]:undefined} venue={venue} busy={busy} onSave={save} onClose={onClose}/>}
 </section>
}
