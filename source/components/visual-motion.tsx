import {useEffect,useRef,type ReactNode} from 'react'
import {motion,useReducedMotion,useScroll} from 'framer-motion'

export const revealEase=[.22,1,.36,1] as const

export function ScrollIndicator(){
 const reduced=useReducedMotion()
 const {scrollYProgress}=useScroll()
 return reduced?null:<motion.span className="nq-scroll-indicator" style={{scaleX:scrollYProgress}} aria-hidden="true"/>
}

export function MaskedTitle({children}:{children:ReactNode}){
 return <span className="motion-title"><span>{children}</span></span>
}

export function OrderSignal({status,children}:{status:string;children:ReactNode}){
 return <span className="statusPill order-signal" role="status" data-status={status}><span key={status} className="order-signal-mark" aria-hidden="true"/>{children}</span>
}

export function WaveBackdrop(){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  const canvas=ref.current,frame=canvas?.parentElement,ctx=canvas?.getContext('2d')
  if(!canvas||!frame||!ctx)return

  const preference=window.matchMedia('(prefers-reduced-motion: reduce)')
  let width=0,height=0,pixelRatio=1,request=0,previous=0,visible=false
  let pointerX=0,pointerY=0,targetX=0,targetY=0
  const origin=performance.now()
  const colors=['#b895ff','#d9c2ff','#f4acdf']
  const maxColumns=31,pointsX=new Float32Array(maxColumns),pointsY=new Float32Array(maxColumns)

  function draw(time:number){
   if(!ctx||!width||!height)return
   const columns=width<480?19:maxColumns,rows=width<480?7:10
   const spread=Math.min(height*.52,210),phase=(preference.matches?0:(time-origin)/2400)
   ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0)
   ctx.clearRect(0,0,width,height)
   pointerX+=(targetX-pointerX)*.12
   pointerY+=(targetY-pointerY)*.12

   for(let row=0;row<rows;row++){
    ctx.beginPath()
    const depth=row/(rows-1)
    for(let column=0;column<columns;column++){
     const ratio=column/(columns-1)
     pointsX[column]=width*(.015+.97*ratio)+pointerX*18
     pointsY[column]=height*.55+spread*(depth-.5)*.8+Math.sin(ratio*7.6+phase+depth*2.35)*spread*.29+Math.sin(ratio*3.1-phase*.56)*spread*.18+pointerY*15
    }
    ctx.moveTo(pointsX[0],pointsY[0])
    for(let column=1;column<columns;column++)ctx.lineTo(pointsX[column],pointsY[column])
    ctx.globalAlpha=.12+depth*.085
    ctx.strokeStyle=colors[row%colors.length]
    ctx.lineWidth=.6
    ctx.stroke()
    for(let column=0;column<columns;column++){
     const ratio=column/(columns-1)
     const shine=.55+.45*Math.sin(column*.83-row*.65+phase*1.7)
     ctx.globalAlpha=(.28+.58*shine)*(.45+.55*Math.sin(ratio*Math.PI))
     ctx.fillStyle=colors[(row+column)%colors.length]
     ctx.beginPath()
     ctx.arc(pointsX[column],pointsY[column],.65+shine*(.4+depth*1.2),0,Math.PI*2)
     ctx.fill()
    }
   }
   ctx.globalAlpha=1
  }

  function tick(time:number){
   if(time-previous>=32){draw(time);previous=time}
   request=requestAnimationFrame(tick)
  }
  function updatePlayback(){
   cancelAnimationFrame(request)
   if(visible&&!preference.matches&&!document.hidden)request=requestAnimationFrame(tick)
   if(preference.matches){targetX=0;targetY=0;pointerX=0;pointerY=0;draw(performance.now())}
  }
  function size(){
   if(!canvas)return
   width=canvas.clientWidth;height=canvas.clientHeight
   pixelRatio=Math.min(window.devicePixelRatio||1,1.5)
   canvas.width=Math.round(width*pixelRatio);canvas.height=Math.round(height*pixelRatio)
   draw(performance.now())
  }
  function move(event:PointerEvent){
   if(!frame||preference.matches||event.pointerType!=='mouse')return
   const bounds=frame.getBoundingClientRect()
   if(!bounds.width||!bounds.height)return
   targetX=(event.clientX-bounds.left)/bounds.width-.5
   targetY=(event.clientY-bounds.top)/bounds.height-.5
  }
  function reset(){targetX=0;targetY=0}

  const resize=new ResizeObserver(size)
  const intersection=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;updatePlayback()})
  size()
  resize.observe(canvas)
  intersection.observe(canvas)
  document.addEventListener('visibilitychange',updatePlayback)
  preference.addEventListener('change',updatePlayback)
  frame.addEventListener('pointermove',move,{passive:true});frame.addEventListener('pointerleave',reset)
  return ()=>{
   cancelAnimationFrame(request);resize.disconnect();intersection.disconnect()
   document.removeEventListener('visibilitychange',updatePlayback)
   preference.removeEventListener('change',updatePlayback)
   frame.removeEventListener('pointermove',move);frame.removeEventListener('pointerleave',reset)
  }
 },[])
 return <canvas className="nq-wave-backdrop" ref={ref} aria-hidden="true"/>
}
