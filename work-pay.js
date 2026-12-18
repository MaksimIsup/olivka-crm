const workPayLayoutRate=40;
const workPayCountMax=100000;
const workPayRateMax=1000000;

function orderWorkFields(prefix,isOwner,order={},snapshot=null) {
  const count=Number(order.layout_qty ?? 0);
  const designRate=snapshot?.manager_design_override;
  const toggle=(label,key,enabled)=>`<label class="work-pay-check"><input id="${prefix}${key}" data-initial="${enabled}" type="checkbox" ${enabled?'checked':''}>${label}</label>`;
  return `<fieldset class="work-pay-fields" id="${prefix}WorkPay">
    <legend>Работы и начисления менеджеру</legend>
    <div class="work-pay-row">
      <label>Количество раскладок<input id="${prefix}LayoutQty" data-initial="${esc(order.layout_qty ?? '')}" type="number" step="1" min="0" max="${workPayCountMax}" inputmode="numeric" value="${esc(count)}" required></label>
      <p class="muted">40 ₽ за раскладку. На сумму заказа для клиента не влияет.</p>
    </div>
    ${isOwner?`<div class="work-pay-flags">
      ${toggle('Начислить за работу менеджера','PayFee',order.pay_fee!==false)}
      ${toggle('Начислить за дизайн','PayDesign',order.pay_design!==false)}
      ${toggle('Начислить за раскладку','PayLayout',order.pay_layout!==false)}
    </div>
    <label>Менеджеру за один дизайн основной позиции, ₽
      <input id="${prefix}ManagerDesignRate" data-initial="${esc(designRate ?? '')}" type="number" min="0" max="${workPayRateMax}" step="0.01" inputmode="decimal" value="${esc(designRate ?? '')}" placeholder="Тариф по умолчанию">
      <small>Это ставка менеджера, а не цена клиента. Пустое поле оставляет тариф по умолчанию.</small>
    </label>`:'<p class="muted">За выполненные работы начисления рассчитываются автоматически по установленным ставкам.</p>'}
    <p class="work-pay-breakdown" id="${prefix}WorkPaySummary" aria-live="polite"></p>
  </fieldset>`;
}
function getWorkPayFields(prefix,isOwner) {
  const root=$(prefix+'WorkPay');
  if(!root) return {valid:true,payload:{}};
  const layout=$(prefix+'LayoutQty');
  const rate=isOwner?$(prefix+'ManagerDesignRate'):null;
  const count=layout.valueAsNumber;
  const payload=prefix==='c'||count!==Number(layout.dataset.initial||0)?{layout_qty:count}:{};
  if(isOwner){
    for(const [suffix,key] of [['PayFee','pay_fee'],['PayDesign','pay_design'],['PayLayout','pay_layout']]){
      const field=$(prefix+suffix);
      if(prefix==='c' || field.checked!== (field.dataset.initial==='true'))payload[key]=field.checked;
    }
    // Never store this rate in the published orders row.
    if(rate.value!==rate.dataset.initial){
      payload.manager_design_rate_apply=true;
      payload.manager_design_rate_input=rate.value===''?null:rate.valueAsNumber;
    }
  }
  return {valid:layout.validity.valid&&Number.isInteger(count)&&(!rate||rate.validity.valid),payload};
}
function workPayPreview(order,base){
  const assignee=orderAssigneeRole(order.manager_id);
  if(assignee!=='manager'||order.stage==='cancelled')return {fee:0,design:0,layout:0,total:0};
  const usualDesign=Number(base.designPay)||0;
  const fee=order.pay_fee===false?0:(Number(base.fee)||0)-usualDesign;
  const firstDesign=base.primaryDesign ?? usualDesign;
  const rate=order.manager_design_rate_input??base.defaultDesignRate;
  const design=order.pay_design===false?0:rate==null?usualDesign:
    usualDesign-firstDesign+Number(order.design_qty||0)*Number(rate);
  const layout=order.pay_layout===false?0:Number(order.layout_qty||0)*workPayLayoutRate;
  return {fee,design,layout,total:fee+design+layout};
}
function showWorkPaySummary(prefix,order,base) {
  const target=$(prefix+'WorkPaySummary');
  if(!target) return;
  if(me?.role!=='owner'){target.textContent=''; return;}
  if(!order||!base){target.textContent='Проверьте количество и цены.';return;}
  const p=workPayPreview(order,base);
  target.textContent='Предварительно: работа '+money(p.fee)+' · дизайн '+money(p.design)+' · раскладка '+money(p.layout)+' · всего '+money(p.total);
}
