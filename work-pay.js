const workPayCountMax=100000;

function defaultWorkPayRecipient(){
  const managers=teamCache.filter(member=>member.role==='manager');
  return managers.length===1?managers[0].user_id:null;
}
function workPayRecipient(order){
  return order.work_pay_recipient ?? order.manager_id;
}

function orderLayoutDefaults(product) {
  return product?.layout_defaults || {configured:false,rate:null,qty:0,pay:false};
}
function applyNewLayoutDefaults(product) {
  const root=$('cWorkPay'), layout=$('cLayoutQty');
  if(!root || !layout)return;
  const conf=orderLayoutDefaults(product);
  root.dataset.layoutConfigured=String(conf.configured);
  root.dataset.layoutRate=conf.rate??'';
  root.querySelector('.work-pay-row').hidden=!conf.configured;
  root.querySelector('.work-pay-layout-note').hidden=!!conf.configured;
  const check=$('cPayLayout');
  if(check){check.checked=false;check.disabled=!conf.configured;check.closest('label').hidden=!conf.configured;}
  layout.disabled=!conf.configured;layout.required=!!conf.configured;
  layout.value=conf.configured?conf.qty:0;
  const hint=root.querySelector('.work-pay-layout-rate');
  hint.textContent=conf.rate==null?'По тарифу товара.':money(conf.rate)+' за раскладку. На сумму заказа для клиента не влияет.';
}

function orderWorkFields(prefix,isOwner,order={},snapshot=null,product=null) {
  const count=Number(order.layout_qty ?? 0),conf=orderLayoutDefaults(product);
  const oldRate=order.layout_rate_snapshot ?? (count>0?40:null);
  const effectiveRate=oldRate??conf.rate;
  const configured=oldRate!=null || conf.configured;
  const hasRecipient=!!order.work_pay_recipient || orderAssigneeRole(workPayRecipient(order))==='manager';
  const toggle=(label,key,enabled,visible=true)=>`<label class="work-pay-check" ${visible?'':'hidden'}><input id="${prefix}${key}" data-initial="${enabled}" type="checkbox" ${enabled?'checked':''} ${visible?'':'disabled'}>${label}</label>`;
  return `<fieldset class="work-pay-fields" id="${prefix}WorkPay" data-layout-configured="${configured}" data-layout-rate="${esc(effectiveRate??'')}" data-needs-recipient="${!hasRecipient}">
    <legend>Работы и начисления менеджеру</legend>
    <div class="work-pay-row" ${configured?'':'hidden'}>
      <label>Количество раскладок<input id="${prefix}LayoutQty" data-initial="${esc(order.layout_qty ?? '')}" type="number" step="1" min="0" max="${workPayCountMax}" inputmode="numeric" value="${esc(count)}" ${configured?'required':'disabled'}></label>
      <p class="muted work-pay-layout-rate">${effectiveRate==null?'По тарифу товара.':money(effectiveRate)+' за раскладку. На сумму заказа для клиента не влияет.'}</p>
    </div>
    <p class="muted work-pay-layout-note" ${configured?'hidden':''}>Раскладка не настроена в карточке товара.</p>
    ${isOwner?`<div class="work-pay-flags">
      ${toggle('Начислить за работу менеджера','PayFee',hasRecipient&&order.pay_fee!==false)}
      ${toggle('Начислить за дизайн','PayDesign',hasRecipient&&order.pay_design!==false)}
      ${toggle('Начислить за раскладку','PayLayout',hasRecipient&&(order.pay_layout ?? (oldRate!=null ? true : !!conf.pay)),configured)}
    </div><p class="muted">Ставка дизайна берётся из товара. В заказе её не нужно вводить повторно.</p>`:'<p class="muted">При создании заказа работа, дизайн и раскладка начисляются автоматически по тарифам товара.</p>'}
    <p class="work-pay-breakdown" id="${prefix}WorkPaySummary" aria-live="polite"></p>
  </fieldset>`;
}
function getWorkPayFields(prefix,isOwner) {
  const root=$(prefix+'WorkPay');
  if(!root) return {valid:true,payload:{}};
  const layout=$(prefix+'LayoutQty'),configured=root.dataset.layoutConfigured==='true';
  const count=configured?layout.valueAsNumber:0;
  const payload=configured&&(prefix==='c'||count!==Number(layout.dataset.initial||0))?{layout_qty:count}:{};
  if(isOwner){
    for(const [suffix,key] of [['PayFee','pay_fee'],['PayDesign','pay_design'],['PayLayout','pay_layout']]){
      const field=$(prefix+suffix);
      if(!field.disabled&&(prefix==='c' || field.checked!== (field.dataset.initial==='true')))payload[key]=field.checked;
      if(suffix==='PayLayout' && !field.disabled && prefix==='m' && count>0 && Number(layout.dataset.initial||0)===0)payload[key]=field.checked;
    }
  }
  if(isOwner && root.dataset.needsRecipient==='true'){
    const fee=$(prefix+'PayFee'),design=$(prefix+'PayDesign'), manualLayout=$(prefix+'PayLayout');
    const activate=(prefix==='c'||Object.hasOwn(payload,'pay_fee')||Object.hasOwn(payload,'pay_design')||Object.hasOwn(payload,'pay_layout'))&&
      (fee.checked||design.checked||(!manualLayout.disabled&&manualLayout.checked));
    if(activate){
      const recipient=defaultWorkPayRecipient();
      if(!recipient)return {valid:false,error:'Не удалось определить менеджера для начисления: в CRM должен быть один менеджер.',payload};
      Object.assign(payload,{work_pay_recipient:recipient,pay_fee:fee.checked,pay_design:design.checked,pay_layout:!manualLayout.disabled&&manualLayout.checked});
    }else if(prefix==='c') Object.assign(payload,{pay_fee:false,pay_design:false,pay_layout:false});
  }
  return {valid:!configured||(layout.validity.valid&&Number.isInteger(count)),payload,
    previewRate:root.dataset.layoutRate===''?0:Number(root.dataset.layoutRate)};
}
function productLayoutFields(id,p) {
  return `<section class="product-group"><h4>Раскладка</h4><div class="form product-grid">
    <label>Ставка за одну раскладку, ₽<input id="layoutRate_${id}" type="number" min="0" max="1000000" step="0.01" value="${esc(p.layout_pay_rate??'')}" placeholder="Пусто, если раскладки нет"></label>
    <label>Раскладок по умолчанию<input id="layoutQty_${id}" type="number" min="0" max="100000" step="1" value="${esc(p.layout_pay_qty??0)}"></label>
    <small class="muted">Пустая ставка отключает раскладку и сбрасывает количество. 0 ₽ — бесплатно. Сохранённые начисления не меняются.</small>
  </div></section>`;
}
function readProductLayoutFields(id) {
  const rate=$('layoutRate_'+id), qty=$('layoutQty_'+id);
  if(!rate||!qty)return {};
  if(!rate.reportValidity()||!qty.reportValidity())return null;
  const count=qty.value===''?0:qty.valueAsNumber;
  if(rate.value==='')return {layout_pay_rate:null,layout_pay_qty:0,layout_pay_default:false};
  return {layout_pay_rate:rate.valueAsNumber,layout_pay_qty:count};
}
function workPayPreview(order,base){
  const assignee=orderAssigneeRole(workPayRecipient(order));
  if(assignee!=='manager'||order.stage==='cancelled')return {fee:0,design:0,layout:0,total:0};
  const usualDesign=Number(base.designPay)||0;
  const fee=order.pay_fee===false?0:(Number(base.fee)||0)-usualDesign;
  const firstDesign=base.primaryDesign ?? usualDesign;
  const rate=order.manager_design_rate_input??base.defaultDesignRate;
  const design=order.pay_design===false?0:rate==null?usualDesign:
    usualDesign-firstDesign+Number(order.design_qty||0)*Number(rate);
  const layout=order.pay_layout===false?0:Number(order.layout_qty||0)*Number(order.layout_preview_rate ?? order.layout_rate_snapshot ?? 0);
  return {fee,design,layout,total:fee+design+layout};
}
function showWorkPaySummary(prefix,order,base) {
  const target=$(prefix+'WorkPaySummary');
  if(!target) return;
  if(me?.role!=='owner'){target.textContent=''; return;}
  if(!order||!base){target.textContent='Проверьте количество и цены.';return;}
  if(orderAssigneeRole(workPayRecipient(order))!=='manager'){target.textContent='Менеджеру пока ничего не начисляется.';return;}
  const p=workPayPreview(order,base);
  target.textContent='Предварительно: работа '+money(p.fee)+' · дизайн '+money(p.design)+' · раскладка '+money(p.layout)+' · всего '+money(p.total);
}
