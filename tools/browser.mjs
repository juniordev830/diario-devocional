import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, extname, sep } from 'node:path';
import { performance } from 'node:perf_hooks';

const root = resolve(process.argv[2] || 'dist');
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff2':'font/woff2'};
const server = createServer(async (req,res) => {
  const path=resolve(root, '.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));
  if (!path.startsWith(root+sep)) { res.writeHead(404).end(); return; }
  try { res.writeHead(200,{'Content-Type':mime[extname(path)] || 'application/octet-stream'}).end(await readFile(path)); }
  catch { res.writeHead(404).end(); }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? {executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']} : {});
  const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
  await ctx.route('**/*',route=>route.request().url().startsWith(url+'/') ? route.continue() : route.abort());
  const p=await ctx.newPage();
  const errors=[];
  p.on('pageerror', e=>errors.push(e.message));
  const stored=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('devocional-v1')||'[]'));
  const save=async(title,body,passage,date)=>{
    await p.getByLabel('Título',{exact:true}).fill(title);
    await p.getByLabel('Anotação',{exact:true}).fill(body);
    await p.getByLabel('Referência bíblica',{exact:true}).fill(passage);
    await p.getByLabel('Data',{exact:true}).fill(date);
    await p.getByRole('button',{name:'Salvar registro'}).click();
    await p.getByRole('status').filter({hasText:'Registro atualizado'}).waitFor();
    await p.waitForFunction(t=>JSON.parse(localStorage.getItem('devocional-v1')||'[]').some(e=>e.title===t),title);
  };
  await p.goto(url);
  await save('Fictício A','Nota fictícia A','João 15:1','2026-12-15');
  await p.getByRole('button',{name:'Novo registro'}).click();
  await save('Fictício B','Nota fictícia B','','2026-12-16');
  await p.getByLabel('Data inicial').fill('2026-12-15');
  await p.getByLabel('Data final').fill('2026-12-15');
  assert.equal(await p.locator('.list li').count(),1);
  await p.getByText('Exportação e backup',{exact:true}).click();
  async function download(name) {
    const [d]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name,exact:true}).click()]);
    return readFile(await d.path(),'utf8');
  }
  const ref=await download('Exportar só referências bíblicas');
  assert.match(ref,/João 15:1/); assert.doesNotMatch(ref,/Fictício|Nota|2026/);
  const backup=await download('Baixar backup');
  assert.equal(JSON.parse(backup).entries.length,2);
  const broken=JSON.parse(backup);broken.entries[0].body='Escapado '+String.fromCharCode(0xd800);
  await p.getByLabel('Restaurar backup JSON').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(broken))});
  await p.getByRole('alert').filter({hasText:'versão 1'}).waitFor();
  assert.equal((await stored()).length,2);
  await p.getByRole('button',{name:'Limpar todos os filtros'}).click();
  await p.reload();
  assert.equal(await p.locator('.list li').count(),2);
  const stale=await ctx.newPage(); await stale.goto(url);
  await p.getByRole('button',{name:'Novo registro'}).count().then(async n=>{if(n)await p.getByRole('button',{name:'Novo registro'}).click()});
  await save('Preservado','Nota fictícia','', '2026-12-17');
  await stale.getByLabel('Título',{exact:true}).fill('Conflito fictício');
  await stale.getByLabel('Anotação',{exact:true}).fill('Nota fictícia');
  await stale.getByRole('button',{name:'Salvar registro'}).click();
  await stale.getByRole('alert').filter({hasText:'outra aba'}).waitFor();
  assert.equal((await stored()).length,3);
  assert.ok(!(await stored()).some(e=>e.title==='Conflito fictício'));
  const other=await browser.newContext({viewport:{width:320,height:844}});
  await other.route('**/*',route=>route.request().url().startsWith(url+'/') ? route.continue() : route.abort());
  const q=await other.newPage();await q.goto(url);await q.getByText('Exportação e backup',{exact:true}).click();
  await q.getByLabel('Restaurar backup JSON').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(backup)});
  await q.getByRole('button',{name:'Confirmar restauração'}).click();
  await q.waitForFunction(()=>JSON.parse(localStorage.getItem('devocional-v1')||'[]').length===2);
  for(const width of [320,390,768,1440]) {
    await q.setViewportSize({width,height:900});
    assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), 'overflow '+width);
  }
  const entries=JSON.parse(backup).entries;
  for(const n of [10,100,500]) {
    await q.evaluate(({entries,n})=>localStorage.setItem('devocional-v1',JSON.stringify(Array.from({length:n},(_,i)=>({...entries[i%2],id:'fixture-'+i,title:'Fictício '+i})))),{entries,n});
    const times=[];
    for(let i=0;i<3;i++){
      const start=performance.now();await q.reload();await q.locator('.list li').nth(n-1).waitFor();times.push(performance.now()-start);
    }
    console.log(n+' entries reload median '+times.sort((a,b)=>a-b)[1].toFixed(2)+' ms');
  }
  assert.deepEqual(errors,[]);
  console.log('Browser: create, filter, private export, malformed import, reload, conflict, restore, responsive 320/390/768/1440 OK');
} finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
