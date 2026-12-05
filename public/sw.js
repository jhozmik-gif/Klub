const CACHE='noqueue-offline-v1';
self.addEventListener('install', event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.add('/offline.html'))));
self.addEventListener('activate', event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('noqueue-offline-')&&key!==CACHE).map(key=>caches.delete(key))))));
self.addEventListener('fetch', event=>{
  if(event.request.mode==='navigate')event.respondWith(fetch(event.request).catch(()=>caches.match('/offline.html')));
});

self.addEventListener('push', event=>{
  let data;
  try{data=event.data?.json()}catch{return;}
  if(!data||typeof data.venue!=='string'||typeof data.order!=='string'||typeof data.code!=='string')return;
  if(!/^[a-z0-9-]{1,100}$/.test(data.venue)||!/^[a-f0-9-]{36}$/.test(data.order)||!/^[a-z0-9]{2,20}$/i.test(data.code))return;
  const path='/zakaznici/menu/'+data.venue+'?order='+data.order;
  event.waitUntil(self.registration.showNotification('Objednávka je připravena',{
    body:'#'+data.code+' · Přijďte k výdeji na určený bar.',
    icon:'/icon-192.png',
    tag:data.order,
    data:{path}
  }));
});
self.addEventListener('notificationclick', event=>{
  event.notification.close();
  const path=event.notification.data?.path;
  if(typeof path!=='string'||!(path.startsWith('/zakaznici/menu/')||path.startsWith('/menu/')))return;
  event.waitUntil((async()=>{
    const url=new URL(path,self.location.origin).href;
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const match=windows.find(client=>client.url===url);
    if(match)await match.focus();
    else await self.clients.openWindow(url);
  })());
});
