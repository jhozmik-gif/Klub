import {useEffect,useRef,type ReactNode} from 'react'
import {X} from 'lucide-react'

export function OpsDrawer({label,onClose,children}:{label:string;onClose:()=>void;children:ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  const element=dialog.current
  element?.showModal()
  return ()=>{if(element?.open)element.close()}
 },[])
 return <dialog className="drawer ops-drawer" ref={dialog} aria-label={label} onCancel={event=>{event.preventDefault();onClose()}}>
  <button type="button" className="iconButton closeDrawer" aria-label="Zavřít" onClick={onClose}><X/></button>
  {children}
 </dialog>
}
