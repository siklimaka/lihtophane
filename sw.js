const prefix='lithophane-'+self.registration.scope+'-'
const cache=prefix+'v2'
const files=['./','index.html','manifest.webmanifest','apple.png','icon.svg','icon-192.png','icon-512.png',
  'app.js','style.css','worker.js','model.js','viewer.js','software.js','lake.jpg',
  'manrope-latin-wght-normal.woff2','manrope-cyrillic-wght-normal.woff2']
const urls=files.map(f=>new URL(f,self.registration.scope).href)
self.addEventListener('install',event=>event.waitUntil(
  caches.open(cache).then(c=>c.addAll(urls.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())
))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cache)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url)
  url.search=''
  if(event.request.method==='GET'&&urls.includes(url.href)){
    event.respondWith(caches.open(cache).then(async c=>await c.match(url.href)||fetch(event.request)))
  }
})
