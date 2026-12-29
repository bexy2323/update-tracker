// Print PDF URLs reached when opening a LOM processFile URL
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const c=await b.newContext({acceptDownloads:true});const p=await c.newPage();
const seen=new Set();p.on('request',r=>seen.add(r.url()));p.on('response',r=>seen.add(r.url()));
c.on('page',np=>np.on('request',r=>seen.add(r.url())));
try{await p.goto(process.argv[2],{waitUntil:'networkidle',timeout:90000});}catch(e){}
await p.waitForTimeout(4000);
try{for(const h of await p.$$eval('a,iframe,embed,object',e=>e.map(x=>x.href||x.src||x.data||'')))seen.add(h);}catch(e){}
seen.add(p.url());
for(const u of seen)console.log(decodeURIComponent(u).includes('.pdf')?u:'');await b.close();})();
