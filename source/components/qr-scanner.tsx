'use client'
import {useEffect,useRef,useState} from 'react'
import {Camera,X} from 'lucide-react'
import jsQR from 'jsqr'
export function QrScanner({onCode,initiallyOpen=false}:{onCode:(code:string)=>void;initiallyOpen?:boolean}){
 const video=useRef<HTMLVideoElement>(null)
 const [open,setOpen]=useState(initiallyOpen),[error,setError]=useState('')
 const callback=useRef(onCode)
 callback.current=onCode
 useEffect(()=>{
  if(!open)return
  let stopped=false,stream:MediaStream|undefined,frame=0,last=0
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true})
  const scan=(now:number)=>{
   const image=video.current
   if(!stopped&&image&&context&&image.readyState>=2&&now-last>120){
    last=now
    const ratio=Math.min(1,640/image.videoWidth)
    canvas.width=Math.round(image.videoWidth*ratio)
    canvas.height=Math.round(image.videoHeight*ratio)
    context.drawImage(image,0,0,canvas.width,canvas.height)
    const {data}=context.getImageData(0,0,canvas.width,canvas.height)
    const code=jsQR(data,canvas.width,canvas.height)?.data
    if(code&&/^#?[A-Z0-9]{2,20}$/i.test(code)){callback.current(code.replace('#','').toUpperCase());setOpen(false);return}
   }
   if(!stopped)frame=requestAnimationFrame(scan)
  }
  async function start(){
   try{
    if(!navigator.mediaDevices||!context)throw new Error()
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
    if(stopped){stream.getTracks().forEach(track=>track.stop());return}
    if(video.current){video.current.srcObject=stream;await video.current.play();frame=requestAnimationFrame(scan)}
   }catch{if(!stopped){setOpen(false);setError('Kamera není dostupná. Výdejní kód můžete zadat ručně.')}}
  }
  void start()
  return()=>{stopped=true;cancelAnimationFrame(frame);stream?.getTracks().forEach(track=>track.stop())}
 },[open])
 return <div className="formGrid"><button className="button secondary compact" type="button" onClick={()=>{setOpen(!open);setError('')}}>{open?<X size={15}/>:<Camera size={15}/>} {open?'Zavřít kameru':'Naskenovat QR'}</button>{open&&<video ref={video} muted playsInline aria-label="Náhled kamery pro skenování QR" style={{width:'100%',borderRadius:8}}/>}{error&&<p role="status">{error}</p>}</div>
}
