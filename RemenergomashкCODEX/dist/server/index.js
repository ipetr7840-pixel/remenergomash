export async function order(request,save,local=false){
 const bad=error=>Response.json({error},{status:400})
 const max=20*1024*1024
 const length=Number(request.headers.get('content-length'))
 if(!length||length>max+65536)return bad('Слишком большой запрос или неизвестный размер.')
 const form=await request.formData()
 const field=k=>String(form.get(k)||'').trim()
 const id=field('id'),name=field('name'),phone=field('phone'),topic=field('topic'),message=field('message')
 if(!/^[a-f0-9-]{36}$/.test(id)||!name||name.length>90||topic.length>200||message.length>3000||field('consent')!=='on')return bad('Проверьте имя, описание и согласие на обработку данных.')
 if(!/^[+\d ()-]{10,32}$/.test(phone)||!/^\d{10,15}$/.test(phone.replace(/\D/g,'')))return bad('Укажите телефон с кодом города или оператора.')
 const files=form.getAll('files').filter(f=>f.name)
 if(!files.length&&!message)return bad('Опишите задачу или приложите файл.')
 if(files.length>5||files.reduce((sum,f)=>sum+f.size,0)>max||files.some(f=>!f.size||!/\.(pdf|dwg|dxf|jpe?g)$/i.test(f.name)))return bad('Проверьте формат, количество и размер файлов.')
 const record={id,name,phone,topic,message,consent:true,date:new Date().toISOString(),files:files.map(f=>f.name)}
 await save(record,files)
 return Response.json({number:id.slice(0,8).toUpperCase(),local})
}

export default {
 async fetch(req,env){
  const path=new URL(req.url).pathname
  if(path==='/api/order'&&req.method==='POST'){
   return order(req,async(record,files)=>{
    const data=new FormData()
    data.set('record',JSON.stringify(record))
    files.forEach(f=>data.append('files',f))
    const response=new Response(data)
    await env.BUCKET.put(record.id,await response.arrayBuffer(),{
     onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:response.headers.get('content-type')}
    })
   })
  }
  if(path.startsWith('/orders')){
   if(!env.ADMIN_EMAIL||env.ADMIN_EMAIL!==req.headers.get('oai-authenticated-user-email'))return new Response(null,{status:403})
   const url=new URL(req.url)
   const id=url.searchParams.get('id')
   const headers={'cache-control':'private, no-store'}
   if(!id){
    const list=await env.BUCKET.list({cursor:url.searchParams.get('cursor')||undefined})
    return Response.json({orders:list.objects.map(o=>({date:o.uploaded,url:'/orders?id='+o.key})),cursor:list.cursor},{headers})
   }
   const item=await env.BUCKET.get(id)
   if(!item)return new Response(null,{status:404})
   const data=await new Response(item.body,{headers:{'content-type':item.httpMetadata.contentType}}).formData()
   const files=data.getAll('files')
   if(!url.searchParams.has('file'))return Response.json({...JSON.parse(data.get('record')),downloads:files.map((f,i)=>'/orders?id='+id+'&file='+i)},{headers})
   const file=files[Number(url.searchParams.get('file'))]
   if(!file)return new Response(null,{status:404})
   return new Response(file,{headers:{...headers,'content-type':'application/octet-stream','content-disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name)}})
  }
  return env.ASSETS.fetch(req)
 }
}
