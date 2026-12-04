import {createServer} from 'node:http'
import {mkdir,mkdtemp,rename,rm,readFile,writeFile,access} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {order} from './dist/server/index.js'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const origin='http://127.0.0.1:8787'
async function save(record,files){
 await mkdir('orders',{recursive:true})
 const tmp=await mkdtemp('orders/.tmp-')
 const target='orders/'+record.id
 try{
  await writeFile(tmp+'/order.json',JSON.stringify(record,null,2))
  for(const [i,f] of files.entries())await writeFile(tmp+'/'+(i+1)+'.'+f.name.split('.').pop(),Buffer.from(await f.arrayBuffer()))
  try{await rename(tmp,target)}catch{await access(target+'/order.json')}
 }finally{await rm(tmp,{force:true,recursive:true})}
}
createServer(async(req,res)=>{
 try{
  if(req.headers.host!=='127.0.0.1:8787'||(req.headers.origin&&req.headers.origin!==origin))return res.writeHead(403).end()
  if(req.url==='/api/order'&&req.method==='POST'){
   const r=await order(new Request(origin+req.url,{method:'POST',body:req,headers:req.headers,duplex:'half'}),save,true)
   return res.writeHead(r.status,{'Content-Type':'application/json'}).end(await r.text())
  }
  const path=new URL(req.url,origin).pathname
  const file=path==='/'?'index.html':path.slice(1)
  if(!/^[a-z]+\.(html|css|js)$/.test(file))return res.writeHead(404).end()
  const data=await readFile('dist/client/'+file)
  const type={js:'text/javascript',html:'text/html',css:'text/css'}[file.split('.').pop()]
  res.writeHead(200,{'Content-Type':type+'; charset=utf-8'}).end(data)
 }catch{res.writeHead(500).end()}
}).listen(8787,'127.0.0.1',()=>console.log(origin))
