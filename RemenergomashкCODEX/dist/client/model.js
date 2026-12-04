const canvas=document.querySelector('canvas')
const ctx=canvas.getContext('2d')
let roll=.15, yaw=.43, tilt=.43, drawing=false, drag
// Axial position and radius in millimetres.
const profile=[[-160,19],[-158,21],[-89,21],[-89,20],[-85,20],[-85,31],[-83,33],[-46,33],[-46,31],[-42,31],[-42,44],[-40,46],[-27,46],[-25,44],[-25,37],[47,37],[49,35],[49,26],[53,26],[53,28],[94,28],[96,26],[96,19],[101,19],[101,21],[150,21],[150,19],[154,19],[154,21],[158,21],[160,19]]
function drawPlan(){
 const scale=Math.min(devicePixelRatio,drag?1:2)
 canvas.width=canvas.clientWidth*scale
 canvas.height=canvas.clientHeight*scale
 const W=canvas.width,H=canvas.height,k=Math.min(W/350,H/205)
 ctx.translate(W/2,H/2)
 ctx.scale(k,k)
 if(drawing){
  ctx.strokeStyle='#1746b8';ctx.fillStyle='#1746b8';ctx.lineWidth=.85
  const line=(x,y,X,Y)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke()}
  profile.forEach(([x,r],i)=>{
   line(x,-r,x,r)
   if(i)for(const sign of [-1,1])line(x,r*sign,profile[i-1][0],profile[i-1][1]*sign)
  })
  ctx.beginPath();ctx.roundRect(-151,-6,54,12,6);ctx.stroke()
  ctx.setLineDash([10,3,2,3]);line(-170,0,170,0);ctx.setLineDash([])
  ctx.font='10px monospace';ctx.textAlign='center'
  function dimension(a,b,y,value){
   for(const x of [a,b]){line(x,0,x,y+Math.sign(y)*4);line(x-2,y+3,x+2,y-3)}
   line(a,y,b,y);ctx.fillText(value,(a+b)/2,y-4)
  }
  dimension(-160,160,74,'320');dimension(-151,-97,-52,'54');dimension(-25,49,-62,'74')
  ctx.fillText('⌀74',10,-10);ctx.fillText('⌀42',123,-6)
  return
 }
}
const names=['Вал','Шестерня','Шпонка','Левый подшипник','Правый подшипник']
const mesh=[]
const tau=Math.PI*2
function revolve(id,shape,tone=0,teeth=false){
 const n=teeth?216:128
 function vertex(i,j){
  const [x,r]=shape[i],a=j*tau/n
  const radius=r+(teeth&&r>=60?[0,0,2,11,11,11,2,0,0][j%9]:0)
  return [x,radius*Math.sin(a),radius*Math.cos(a)]
 }
 for(let i=1;i<shape.length;i++)for(let j=0;j<n;j++)
  mesh.push({id,tone,p:[vertex(i-1,j),vertex(i,j),vertex(i,j+1),vertex(i-1,j+1)]})
}
revolve(0,[[-157,0],[-157,4],[-160,5],...profile,[160,5],[157,4],[157,0]])
function ring(id,x,h,r,R,tone,teeth=false){
 const a=x-h,b=x+h,c=Math.min(1.4,(R-r)/3)
 revolve(id,[[a,r+c],[a,R-c],[a+c,R],[b-c,R],[b,R-c],[b,r+c],[b-c,r],[a+c,r],[a,r+c]],tone,teeth)
}
ring(1,-124,18,21,63,0,true)
ring(1,-124,24,21,31,0)
for(const [id,x,r] of [[3,-65,33],[4,74,28]]){
 ring(id,x,14,r,r+7,0)
 ring(id,x,12,r+7,r+17,-92)
 ring(id,x,13,r+10,r+11,-30)
 ring(id,x,14,r+17,r+24,0)
}
const keyPoints=[]
for(let i=0;i<32;i++){
 const a=(i+.5)*tau/32
 keyPoints.push([-124+Math.sign(Math.cos(a))*19+5.8*Math.cos(a),5.8*Math.sin(a)])
}
keyPoints.forEach((p,i)=>{
 const q=keyPoints[(i+1)%32]
 for(const z of [17,26])mesh.push({id:2,tone:10,p:[[-124,0,z],[...p,z],[...q,z]]})
 mesh.push({id:2,tone:-15,p:[[...p,17],[...p,26],[...q,26],[...q,17]]})
})
const silhouettes=names.map((_,id)=>mesh.filter(f=>f.id===id).filter((_,i)=>i%7===0).map(f=>f.p[0]))
let progress=0,apart=false,selected=-1,frame=0,picks
const explode=document.querySelector('.explode')
const labels=document.querySelector('.labels')
const statusEl=document.querySelector('.caption b')
const parts=names.map((name,id)=>{
 const b=document.createElement('button')
 b.textContent=name
 b.onclick=()=>choose(id)
 labels.append(b)
 return b
})
// Unit quaternion for rotations around screen axes.
let orbit=[0,0,0,1]
function spin(x,y){
 const length=Math.hypot(x,y)
 if(!length)return
 const factor=Math.sin(length/2)/length
 const a=-y*factor,b=x*factor,c=Math.cos(length/2)
 const [i,j,k,w]=orbit
 const next=[c*i+a*w+b*k,c*j+b*w-a*k,c*k+a*j-b*i,c*w-a*i-b*j]
 const norm=Math.hypot(...next)
 orbit=next.map(v=>v/norm)
}
function transform(x,y,z){
 const [a,b,c,w]=orbit
 const u=2*(b*z-c*y),v=2*(c*x-a*z),r=2*(a*y-b*x)
 return [x+w*u+b*r-c*v,y+w*v+c*u-a*r,z+w*r+a*v-b*u]
}
function setupGPU(){
 const surface=document.createElement('canvas')
 const gl=surface.getContext?.('webgl2',{antialias:true,alpha:true})
 if(!gl)return
 const program=gl.createProgram()
 function compile(type,src){
  const shader=gl.createShader(type)
  gl.shaderSource(shader,'#version 300 es\nprecision highp float;\n'+src)
  gl.compileShader(shader)
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
  gl.attachShader(program,shader)
 }
 compile(gl.VERTEX_SHADER,`
 layout(location=0) in vec3 pos;
 layout(location=1) in float tone;
 uniform mat4 view;
 uniform vec2 size;
 out vec3 localPos;
 out vec3 screenPos;
 out float tint;
 void main(){
  localPos=pos;tint=tone;
  screenPos=(view*vec4(pos,1.)).xyz;
  gl_Position=vec4(screenPos.x*2./size.x-1.,1.-screenPos.y*2./size.y,-screenPos.z/size.x,1.);
 }`)
 compile(gl.FRAGMENT_SHADER,`
 in vec3 localPos;
 in vec3 screenPos;
 in float tint;
 uniform int part;
 uniform int activePart;
 out vec4 color;
 float band(float x,float width){return exp(-x*x/(width*width));}
 void main(){
  vec3 n=normalize(cross(dFdx(screenPos),dFdy(screenPos)));
  vec3 m=normalize(cross(dFdx(localPos),dFdy(localPos)));
  float y=n.y;
  float s=135.+45.*y+95.*band(y-.48,.19)-96.*band(y+.20,.19)+97.*band(y+.65,.14);
  float radius=length(localPos.yz);
  float grain=localPos.x;
  if(abs(m.x)>.999){
   s=141.+48.*sin(2.*atan(localPos.y,localPos.z+.0001)+.9);
   grain=radius;
  }
  s+=tint+3.*sin(grain*8.)/(1.+fwidth(grain)*4.);
  if(part==0 && localPos.z>18. && length(vec2(max(0.,abs(localPos.x+124.)-21.),localPos.y))<6.)s=localPos.y>2.?32.:69.;
  if(part==0 && abs(localPos.x)>=156.99 && radius<4.7)s=35.;
  s=max(23.,s);
  vec3 rgb=part==activePart?vec3(.25,.52,.73)*s+vec3(0.,20.,86.):vec3(.92,.99,1.07)*s;
  color=vec4(rgb/255.,1.);
 }`)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program)
 const loc=key=>gl.getUniformLocation(program,key)
 const view=loc('view'),size=loc('size'),part=loc('part'),active=loc('activePart')
 const vertices=[],ranges=names.map((_,id)=>{
  const start=vertices.length/4
  for(const f of mesh)if(f.id===id)
   for(const i of f.p.length===4?[0,1,2,0,2,3]:[0,1,2])vertices.push(...f.p[i],f.tone)
  return [start,vertices.length/4-start]
 })
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,16,0)
 gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.FLOAT,false,16,12)
 gl.enable(gl.DEPTH_TEST)
 surface.addEventListener('webglcontextlost',()=>{gpu=null;refresh()})
 return (W,H,point)=>{
  if(surface.width!==W||surface.height!==H){surface.width=W;surface.height=H}
  gl.viewport(0,0,W,H)
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  gl.uniform2f(size,W,H);gl.uniform1i(active,selected)
  ranges.forEach(([start,count],id)=>{
   const origin=point([0,0,0],id)
   const matrix=[]
   for(const basis of [[1,0,0],[0,1,0],[0,0,1]]){
    const p=point(basis,id)
    matrix.push(p[0]-origin[0],p[1]-origin[1],p[2]-origin[2],0)
   }
   matrix.push(...origin.slice(0,3),1)
   gl.uniformMatrix4fv(view,false,matrix)
   gl.uniform1i(part,id)
   gl.drawArrays(gl.TRIANGLES,start,count)
  })
  ctx.drawImage(surface,0,0)
 }
}
let gpu
try{gpu=setupGPU()}catch(e){console.warn(e)}

function choose(id){
 selected=id
 statusEl.textContent=drawing?'Ступенчатый вал':id<0?'Приводной узел':(['Ступенчатый вал','Шестерня','Шпонка','Левый подшипник','Правый подшипник'][id])
 refresh()
}
function render(hitTest=false){
 if(!canvas.clientWidth)return
 if(drawing){drawPlan();return}
 const ratio=Math.max(1.5,Math.min(devicePixelRatio,2.5))
 const W=Math.round(canvas.clientWidth*ratio),H=Math.round(canvas.clientHeight*ratio)
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
 ctx.setTransform(1,0,0,1,0,0)
 if(!hitTest)ctx.clearRect(0,0,W,H)
 const t=progress
 const angle=tilt*(1-t)+.04*t
 const cs=Math.cos(angle),sn=Math.sin(angle),sy=Math.sin(yaw),cy=Math.cos(yaw)
 const cr=Math.cos(roll),sr=Math.sin(roll)
 const axis=transform(cy*cs,cy*sn,-sy)
 const vertical=Math.abs(axis[1])
 const extent=Math.max(270,2*(148*vertical+76*Math.sqrt(Math.max(0,1-vertical*vertical)))+26,340*vertical)
 const k=Math.min(W/(378+462*t),(H-92*ratio*t)/extent)
 const pivot=[0,-124,-124,-65,74]
 const spread=[118,-326,-80,-178,344]
 function point([x,y,z],id){
  const axial=x-pivot[id]*t, radial=z-(id===2?21.5*t:0)
  const Y=y*cr+radial*sr,Z=radial*cr-y*sr
  const X=axial*cy+Z*sy
  const [a,b,c]=transform(X*cs-Y*sn,X*sn+Y*cs,Z*cy-axial*sy)
  const lift=id===2?85*Math.sin(Math.PI*t)+38*t:0
  return [W*.5+k*(a+spread[id]*t),H*.5+46*ratio*t-k*(b+lift),k*c,x,y,z]
 }
 if(gpu&&!hitTest){
  gpu(W,H,point)
  picks=null
 }else{
 const data=ctx.createImageData(W,H),pixels=data.data
 const depth=new Float32Array(W*H).fill(-Infinity)
 picks=new Int8Array(W*H).fill(-1)
 function triangle(a,b,c,id,tone){
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2]
  const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2]
  const det=ux*vy-uy*vx
  if(Math.abs(det)<.00001)return
  const dx=(uz*vy-uy*vz)/det,dy=(ux*vz-uz*vx)/det
  const norm=Math.hypot(dx,dy,1),ny=(dy*cs+dx*sn)/norm
  const band=(center,width)=>Math.exp(-(((ny-center)/width)**2))
  const base=135+45*ny+95*band(.50,.17)-96*band(-.22,.19)+97*band(-.68,.12)+tone
  const flat=a[3]===b[3]&&b[3]===c[3]
  const bottom=Math.min(hitTest?hitTest.y:H-1,Math.ceil(Math.max(a[1],b[1],c[1])))
  // Scan only the horizontal span of each triangle.
  for(let y=Math.max(hitTest?hitTest.y:0,Math.ceil(Math.min(a[1],b[1],c[1])));y<=bottom;y++){
   let lo=Infinity,hi=-Infinity
   function edge(p,q){
    if(p[1]===q[1]||y<Math.min(p[1],q[1])||y>Math.max(p[1],q[1]))return
    const x=p[0]+(q[0]-p[0])*(y-p[1])/(q[1]-p[1])
    lo=Math.min(lo,x);hi=Math.max(hi,x)
   }
   edge(a,b);edge(b,c);edge(c,a)
   for(let x=Math.max(hitTest?hitTest.x:0,Math.ceil(lo-.0001));x<=Math.min(hitTest?hitTest.x:W-1,hi+.0001);x++){
    const i=y*W+x,z=a[2]+dx*(x-a[0])+dy*(y-a[1])
    if(z<depth[i])continue
    depth[i]=z;picks[i]=id
    const u=((x-a[0])*vy-(y-a[1])*vx)/det,v=((y-a[1])*ux-(x-a[0])*uy)/det
    const X=a[3]+u*(b[3]-a[3])+v*(c[3]-a[3])
    const Y=a[4]+u*(b[4]-a[4])+v*(c[4]-a[4])
    const Z=a[5]+u*(b[5]-a[5])+v*(c[5]-a[5])
    let s=flat?135+47*Math.sin(2*Math.atan2(Y,Z)+2*roll+.6)+tone:base
    if(id===0&&X<-89&&Z>18&&Math.hypot(Math.max(0,Math.abs(X+124)-21),Y)<6)s=Y>2?32:69
    if(id===0&&Math.abs(X)>=157&&Y*Y+Z*Z<22)s=35
    s=Math.max(23,s+5*Math.sin((flat?Math.sqrt(Y*Y+Z*Z):X)*9)+((i*37)%9)-4)
    pixels[i*4]=selected===id?s*.25:s*.92
    pixels[i*4+1]=selected===id?s*.52+20:s*.99
    pixels[i*4+2]=selected===id?s*.73+86:s*1.07
    pixels[i*4+3]=255
   }
  }
 }
 for(const face of mesh){
  const p=face.p.map(v=>point(v,face.id))
  triangle(p[0],p[1],p[2],face.id,face.tone)
  if(p[3])triangle(p[0],p[2],p[3],face.id,face.tone)
 }
 if(hitTest)return
 ctx.putImageData(data,0,0)
 }
 if(t===1){
  ctx.strokeStyle='#3662a6';ctx.lineWidth=ratio
  const anchors=[[14,0,0],[-124,0,0],[-124,0,22],[-65,0,0],[74,0,0]]
  parts.forEach((b,id)=>{
   const p=point(anchors[id],id)
   const pos=[.64,.10,.40,.28,.90][id]*canvas.clientWidth
   const left=Math.max(0,Math.min(canvas.clientWidth-b.offsetWidth,pos-b.offsetWidth/2))
   const top=[37,0,0,37,0][id]
   b.style.left=left+'px';b.style.top=top+'px'
   b.setAttribute('aria-pressed',selected===id)
   let tip=p
   for(const vertex of silhouettes[id]){
    const candidate=point(vertex,id)
    if(candidate[1]<tip[1])tip=candidate
   }
   const [x,y]=tip
   ctx.beginPath();ctx.moveTo((left+b.offsetWidth/2)*ratio,(top+b.offsetHeight)*ratio)
   ctx.lineTo(x,y+4*ratio);ctx.stroke()
   ctx.fillStyle='#1746b8';ctx.beginPath();ctx.arc(x,y+4*ratio,3*ratio,0,tau);ctx.fill()
  })
 }
}
let pending=false
function refresh(){if(!pending)requestAnimationFrame(()=>{pending=false;render()});pending=true}
function mode(plan){
 cancelAnimationFrame(frame);frame=0
 drawing=plan
 progress=apart?1:0
 labels.hidden=plan||!apart
 explode.hidden=plan
 canvas.classList.toggle('plan',plan)
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.mode==='plan')===plan))
 document.querySelector('.hint').textContent=plan?'Эскиз · пример размеров, мм':'Нажмите на деталь · потяните для вращения'
 choose(-1)
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>mode(b.dataset.mode==='plan'))
function toggle(){
 const initial=orbit.map(v=>orbit[3]<0?-v:v)
 cancelAnimationFrame(frame)
 apart=!apart
 explode.textContent=apart?'Собрать':'Разобрать'
 explode.setAttribute('aria-pressed',apart)
 labels.hidden=true
 const start=performance.now(),from=progress,oldYaw=Math.atan2(Math.sin(yaw),Math.cos(yaw)),oldRoll=Math.atan2(Math.sin(roll),Math.cos(roll))
 function step(now){
  const u=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,Math.max(0,(now-start)/850))
  const f=u*u*(3-2*u)
  const blend=initial.map((v,i)=>v*(1-f)+(i===3?f:0))
  orbit=blend.map(v=>v/Math.hypot(...blend))
  progress=from+(Number(apart)-from)*f
  yaw=oldYaw+((apart?.23:.43)-oldYaw)*f
  roll=oldRoll+(.15-oldRoll)*f
  frame=u===1?0:requestAnimationFrame(step)
  if(!frame){progress=Number(apart);labels.hidden=!apart}
  refresh()
 }
 frame=requestAnimationFrame(step)
}
explode.onclick=toggle
document.querySelector('.reset').onclick=()=>{
 orbit=[0,0,0,1]
 apart=false;yaw=.43;roll=.15
 explode.textContent='Разобрать';explode.setAttribute('aria-pressed','false')
 mode(false)
}
function rotate(x,y){
 spin(x,y)
 refresh()
}
canvas.onpointerdown=e=>{
 if(drawing||frame||drag)return
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false}
 canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return
 const x=e.clientX-drag.x,y=e.clientY-drag.y
 if(!drag.moved&&Math.hypot(x,y)<4)return
 drag.moved=true;drag.x=e.clientX;drag.y=e.clientY
 rotate(x*.009,-y*.009)
}
canvas.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId||drag.moved||drawing)return
 const box=canvas.getBoundingClientRect()
 const x=Math.floor((e.clientX-box.left)*canvas.width/box.width)
 const y=Math.floor((e.clientY-box.top)*canvas.height/box.height)
 if(!picks)render({x,y})
 choose(picks[x+y*canvas.width]??-1)
 if(gpu)picks=null
}
canvas.onlostpointercapture=()=>{drag=null;refresh()}
canvas.onkeydown=e=>{
 if(drawing||frame||!e.key.startsWith('Arrow'))return
 e.preventDefault()
 rotate(({ArrowRight:.12,ArrowLeft:-.12}[e.key]||0),({ArrowUp:.2,ArrowDown:-.2}[e.key]||0))
}
mode(false)
new ResizeObserver(refresh).observe(canvas)
