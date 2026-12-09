const crmPush={
  registration:null, enabled:false, busy:false, hint:'', endpoint:null, checked:false
};
const pushRpc=(name,body={})=>api('/rest/v1/rpc/olivka_push_'+name,{method:'POST',body:JSON.stringify(body)});
const pushStandalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const pushIOS=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const pushAvailable=()=>window.isSecureContext&&'serviceWorker'in navigator&&'Notification'in window&&'PushManager'in window&&(!pushIOS()||pushStandalone());
function pushRenderInfo(){
  const panel=$('notesPanel'),status=panel?.querySelector('[data-push-status]'),actions=panel?.querySelector('[data-push-actions]');
  if(!status||!actions)return;
  const available=pushAvailable();
  const blocked=available&&Notification.permission==='denied';
  const defaultHint=!available?(pushIOS()&&!pushStandalone()?'На iPhone добавьте CRM на экран «Домой» через Safari и откройте с иконки.':'Этот браузер не поддерживает пуши.'):
    blocked?'Разрешите уведомления «Оливки» в настройках телефона или браузера.':
    crmPush.enabled?'Уведомления о заявках включены на этом устройстве.':'Пуши о новых заявках пока выключены на этом устройстве.';
  status.textContent=crmPush.hint||defaultHint;
  actions.replaceChildren();
  if(!available)return;
  const add=(text,handler,disabled=false)=>{
    const b=document.createElement('button');b.type='button';b.className='ghost sm';b.textContent=text;b.disabled=crmPush.busy||disabled;b.addEventListener('click',handler);actions.append(b);
  };
  if(crmPush.enabled){add('Отправить тест',pushSendTest);add('Выключить',pushDisable)}
  else if(!blocked){add('Включить уведомления',pushEnable)}
}
function pushRegistration(){
  if(!crmPush.registration){
    crmPush.registration=navigator.serviceWorker.register(new URL('service-worker.js?v=1',document.baseURI),{scope:'./'}).then(()=>navigator.serviceWorker.ready);
    crmPush.registration.catch(()=>{crmPush.registration=null});
  }
  return crmPush.registration;
}
async function pushRefresh(){
  if(!pushAvailable()||crmPush.busy||crmPush.checked)return;
  crmPush.checked=true;
  try{
    const reg=await pushRegistration();
    const sub=await reg.pushManager.getSubscription();
    if(sub){
      const state=await pushRpc('state',{p_endpoint:sub.endpoint});
      crmPush.endpoint=sub.endpoint;crmPush.enabled=state?.enabled===true;
    }
  }catch{crmPush.checked=false}
  pushRenderInfo();
}
function pushPublicBytes(key){
  if(typeof key!=='string'||!/^B[\w-]{86}$/.test(key))throw Error('Пуши ещё не готовы');
  return Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
}
async function pushEnable(){
  if(crmPush.busy||!pushAvailable())return;
  crmPush.busy=true;crmPush.hint='';pushRenderInfo();
  try{
    // The permission request must be the first asynchronous step of the button click.
    const permission=await Notification.requestPermission();
    if(permission!=='granted'){
      crmPush.hint=permission==='denied'?'Разрешите уведомления «Оливки» в настройках телефона или браузера.':'Разрешение не выдано.';return;
    }
    const reg=await pushRegistration();
    let sub=await reg.pushManager.getSubscription();
    const state=await pushRpc('state',{p_endpoint:sub?.endpoint||null});
    const appKey=pushPublicBytes(state?.public_key);
    if(sub?.options?.applicationServerKey&&
       new Uint8Array(sub.options.applicationServerKey).some((b,i)=>b!==appKey[i])){
      await sub.unsubscribe();sub=null;
    }
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:appKey});
    const data=sub.toJSON();
    const enabled=await pushRpc('subscribe',{p_endpoint:sub.endpoint,p_p256dh:data.keys?.p256dh,p_auth:data.keys?.auth});
    if(enabled!==true)throw Error('Подписка не сохранена');
    crmPush.endpoint=sub.endpoint;crmPush.enabled=true;crmPush.checked=true;
  }catch{crmPush.hint='Не удалось включить пуши. Попробуйте ещё раз из CRM на экране «Домой».'}
  finally{crmPush.busy=false;pushRenderInfo()}
}
async function pushDisable(){
  if(crmPush.busy||!crmPush.enabled)return;
  crmPush.busy=true;crmPush.hint='';pushRenderInfo();
  try{
    await pushRpc('unsubscribe',{p_endpoint:crmPush.endpoint});
    crmPush.enabled=false;
    const reg=await pushRegistration();
    const sub=await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe().catch(()=>{});
    crmPush.endpoint=null;
  }catch{crmPush.hint='Не удалось выключить уведомления. Попробуйте ещё раз.'}
  finally{crmPush.busy=false;pushRenderInfo()}
}
async function pushSendTest(){
  if(crmPush.busy||!crmPush.enabled)return;
  crmPush.busy=true;crmPush.hint='';pushRenderInfo();
  try{
    await pushRpc('test',{p_endpoint:crmPush.endpoint});
    crmPush.hint='Тест отправлен. Сверните CRM, чтобы проверить уведомление на экране телефона.';
  }catch(e){crmPush.hint=e.message.includes('45 секунд')?'Подождите 45 секунд перед повторной проверкой.':'Не удалось отправить тест. Попробуйте позже.'}
  finally{crmPush.busy=false;pushRenderInfo()}
}
async function pushBeforeSignOut(){
  try{
    if(!('serviceWorker'in navigator))return;
    const reg=await navigator.serviceWorker.getRegistration();
    const sub=await reg?.pushManager?.getSubscription();
    if(!sub)return;
    await Promise.allSettled([pushRpc('unsubscribe',{p_endpoint:sub.endpoint}),sub.unsubscribe()]);
  }catch{}
}
