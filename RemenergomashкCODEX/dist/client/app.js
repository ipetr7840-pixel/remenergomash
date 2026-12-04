const modal=document.querySelector('dialog')
const photos=new Map()
document.querySelectorAll('[data-photo]').forEach(img=>{
 const url=img.dataset.photo
 if(!photos.has(url)){
  const photo=new Image()
  photo.src=url
  photos.set(url,photo.decode().then(()=>true,()=>false))
 }
 photos.get(url).then(loaded=>{
  if(!loaded)return
  const fallback=img.src,alt=img.alt
  img.onerror=()=>{img.onerror=null;img.src=fallback;img.alt=alt}
  img.src=url;img.alt=img.dataset.alt
 })
})
document.querySelectorAll('[data-map]').forEach(widget=>{
 widget.parentElement.ontoggle=()=>{
  if(widget.parentElement.open&&!widget.hasAttribute('src'))widget.src=widget.dataset.map
 }
})
const menu=document.querySelector('#menu')
const mobile=document.querySelector('#mobile')
menu.onclick=()=>{
 mobile.hidden=!mobile.hidden
 menu.setAttribute('aria-expanded',!mobile.hidden)
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!mobile.hidden)menu.click()})
document.querySelectorAll('[data-topic]').forEach(btn=>btn.onclick=()=>{
 if(!mobile.hidden)menu.click()
 const form=modal.querySelector('form')
 if(!form.querySelector('[type=submit]').disabled){
  if(form.elements.topic.value!==btn.dataset.topic)delete form.dataset.id
  form.elements.topic.value=btn.dataset.topic
  form.querySelector('.topic').textContent=btn.dataset.topic
  form.querySelector('output').textContent=''
 }
 modal.showModal()
})
modal.querySelector('.close').onclick=()=>modal.close()
document.querySelectorAll('[data-filter]').forEach(btn=>btn.onclick=()=>{
 document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',b===btn))
 document.querySelectorAll('article').forEach(card=>card.hidden=btn.dataset.filter!=='-1'&&card.dataset.kind!==btn.dataset.filter)
})
document.querySelectorAll('form').forEach(form=>{
 const picker=form.elements.files
 const clear=form.querySelector('.clear')
 const out=form.querySelector('output')
 form.oninput=()=>{delete form.dataset.id;out.textContent=''}
 picker.onchange=()=>clear.hidden=!picker.files.length
 clear.onclick=()=>{picker.value='';picker.onchange();form.oninput()}
 form.onsubmit=async e=>{
  e.preventDefault()
  const files=[...picker.files]
  if(files.length>5||files.reduce((s,f)=>s+f.size,0)>20*1024*1024||files.some(f=>!f.size||!/\.(pdf|dwg|dxf|jpe?g)$/i.test(f.name))){
   out.textContent='Проверьте формат и размер файлов. Допустимо до 5 непустых файлов, всего до 20 МБ.'
   return
  }
  if(location.protocol==='file:'){
   out.textContent='В режиме просмотра отправка недоступна. Для заказа позвоните +7 (3852) 52-90-20.'
   return
  }
  const body=new FormData(form)
  body.set('id',form.dataset.id??=crypto.randomUUID())
  const controls=[...form.querySelectorAll('button,input,textarea')]
  controls.forEach(c=>c.disabled=true)
  out.textContent='Отправляем заявку…'
  try{
   const response=await fetch('/api/order',{method:'POST',body,signal:AbortSignal.timeout(120000)})
   const data=await response.json()
   if(!response.ok||!data.number){out.textContent=data.error||'Ошибка сохранения. Повторите отправку.';return}
   form.reset()
   clear.hidden=true
   delete form.dataset.id
   out.textContent=(data.local?'Тестовая заявка сохранена на этом компьютере. ':'Заявка принята. ')+'Номер '+data.number
  }catch{out.textContent='Нет подтверждения отправки. Повторите попытку или позвоните +7 (3852) 52-90-20.'}
  finally{controls.forEach(c=>c.disabled=false)}
 }
})
