// List anchors (text | href) on a page
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({userAgent:'Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0'});
try{await p.goto(process.argv[2],{waitUntil:'networkidle',timeout:90000});}catch(e){}
const r=await p.$$eval('a',e=>e.map(a=>(a.innerText||'').replace(/\s+/g,' ').trim()+' | '+a.href));console.log(r.join('\n'));await b.close();})();
