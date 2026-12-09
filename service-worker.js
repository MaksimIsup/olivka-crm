// No cache or fetch handler: installing push does not change CRM page loading.
self.addEventListener('push',event=>{
  let p={};try{p=event.data?.json()||{}}catch{}
  const test=p.kind==='test';
  event.waitUntil(self.registration.showNotification(test?'Пуши Оливка CRM работают':'Новая заявка с сайта',{
    body:test?'Это тестовое уведомление.':'Откройте раздел «Заявки» в Оливка CRM.',
    tag:typeof p.tag==='string'&&/^[a-f\d-]{36}$/i.test(p.tag)?p.tag:'olivka-crm',
    icon:new URL('icon-192.png',self.registration.scope).href,
    data:{route:'#inquiries'}
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const url=new URL('#inquiries',self.registration.scope).href;
  event.waitUntil((async()=>{
    for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
      if(client.url===url&&'focus'in client)return client.focus();
    }
    if(self.clients.openWindow)return self.clients.openWindow(url);
  })());
});
