const stockUnits = ['г','кг','мл','л','шт.','м','м²'];
const stockNumber = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:3});

async function stockPage() {
  if(me?.role!=='owner')return;
  const [materials,moves]=await Promise.all([
    q('stock_materials','select=id,name,unit,balance&order=name'),
    q('stock_movements','select=material_id,delta,balance_after,reason,recorded_at&order=recorded_at.desc,id.desc&limit=50')
  ]);
  if (route!=='stock') return;
  const byId=new Map(materials.map(m=>[m.id,m]));
  const unitText=m=>stockNumber.format(Number(m.balance))+' '+m.unit;
  $('main').innerHTML=`
    <div class="ph"><div><h2>Склад</h2><p>Ручной учёт материалов. Заказы ничего не списывают.</p></div></div>
    <section class="card stock-card" aria-labelledby="stockAddTitle">
      <h3 id="stockAddTitle">Добавить материал</h3>
      <form class="stock-add" id="stockAdd">
        <label>Название<input name="name" placeholder="Например, смола" required maxlength="100"></label>
        <label>Единица<select name="unit" aria-label="Единица измерения" required>${stockUnits.map(u=>'<option>'+esc(u)+'</option>').join('')}</select></label>
        <button type="submit">Добавить</button>
      </form>
      <p class="err" role="alert" id="stockAddError" hidden></p>
    </section>
    <section class="card stock-card" aria-labelledby="stockBalancesTitle">
      <h3 id="stockBalancesTitle">Остатки</h3>
      ${materials.length?materials.map(m=>`<article class="stock-line">
        <div><strong>${esc(m.name)}</strong><small>Остаток <b>${esc(unitText(m))}</b></small></div>
        <div class="stock-controls"><button type="button" class="ghost" data-stock-id="${esc(m.id)}" data-stock-sign="1" aria-label="Приход: ${esc(m.name)}">Приход</button>
        <button type="button" class="ghost" data-stock-id="${esc(m.id)}" data-stock-sign="-1" aria-label="Расход: ${esc(m.name)}">Расход</button></div>
      </article>`).join(''):'<p class="muted">Материалов пока нет. Добавьте материал, затем внесите фактический остаток через «Приход».</p>'}
    </section>
    <section class="card stock-card" aria-labelledby="stockHistoryTitle">
      <h3 id="stockHistoryTitle">Последние движения</h3>
      ${moves.length?moves.map(row=>{
        const material=byId.get(row.material_id),delta=Number(row.delta);
        return `<article class="stock-line stock-ledger"><div><strong>${esc(material?.name||'Материал')}</strong>
          <small>${esc((delta>0?'Приход':'Расход')+' · '+fmtDT(row.recorded_at))}</small>
          ${row.reason?'<p>'+esc(row.reason)+'</p>':''}</div>
          <div class="stock-change"><b class="${delta>0?'good':'bad'}">${delta>0?'+':'−'}${esc(stockNumber.format(Math.abs(delta))+' '+(material?.unit||''))}</b><small>Остаток ${esc(stockNumber.format(Number(row.balance_after))+' '+(material?.unit||''))}</small></div>
        </article>`;
      }).join(''):'<p class="muted">Движений пока нет.</p>'}
    </section>`;
  const form=$('stockAdd'), error=$('stockAddError');
  const submit=form.querySelector('button');
  let request=null,busy=false;
  form.addEventListener('input',()=>{error.hidden=true;});
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(busy)return;
    const name=form.elements.name.value.trim(),unit=form.elements.unit.value;
    if(!name){error.textContent='Укажите название материала.';error.hidden=false;return;}
    if(!request || request.name!==name || request.unit!==unit)request={id:crypto.randomUUID(),name,unit};
    busy=true;submit.disabled=true;
    try {
      const confirmed=await api('/rest/v1/rpc/olivka_stock_material_add',{method:'POST',
        body:JSON.stringify({p_id:request.id,p_name:name,p_unit:unit})});
      if(confirmed!==request.id)throw Error('Сохранение не подтверждено.');
      if(form.isConnected){toast('Материал добавлен');rerender();}
    } catch(err){error.textContent=err.message;error.hidden=false;}
    finally{busy=false;submit.disabled=false;}
  });
  $('main').querySelectorAll('[data-stock-id]').forEach(button=>button.onclick=()=>{
    const material=byId.get(button.dataset.stockId);
    if(material)openStockMovement(material,Number(button.dataset.stockSign),button);
  });
}

function openStockMovement(material,sign,opener) {
  if(me?.role!=='owner')return;
  const incoming=sign>0, noun=incoming?'Приход':'Расход';
  const modal=openModal(`<form id="stockMoveForm">
    <h3 id="stockMoveTitle">${noun} · ${esc(material.name)}</h3>
    <p>Текущий остаток: ${esc(stockNumber.format(Number(material.balance))+' '+material.unit)}.</p>
    <label>Количество (${esc(material.unit)})<input name="qty" type="text" inputmode="decimal" autocomplete="off" maxlength="20" required></label>
    <label>Комментарий (необязательно)<textarea name="reason" rows="2" maxlength="240" placeholder="${incoming?'Например, закупка':'Например, производство'}"></textarea></label>
    <p id="stockMoveError" class="err" role="alert" hidden></p>
    <div class="mf"><button type="button" class="ghost" id="stockMoveCancel">Отмена</button><button type="submit">Сохранить</button></div>
  </form>`,{opener});
  if(!modal)return;
  modal.firstElementChild.setAttribute('aria-labelledby','stockMoveTitle');
  modal.firstElementChild.setAttribute('aria-modal','true');
  $('app').inert=true;
  const form=$('stockMoveForm'),error=$('stockMoveError'),submit=form.querySelector('button[type=submit]');
  let busy=false,request=null;
  modal.beforeClose=()=>!busy;
  modal.afterClose=()=>{$('app').inert=false;if(opener.isConnected)opener.focus({preventScroll:true});};
  form.elements.qty.focus();
  $('stockMoveCancel').onclick=()=>closeModal();
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(busy)return;
    const raw=form.elements.qty.value.trim(),reason=form.elements.reason.value.trim();
    const qty=Number(raw.replace(',','.'));
    if(!/^\d+(?:[.,]\d{1,3})?$/.test(raw)||!Number.isFinite(qty)||qty<=0||qty>1000000000||material.unit==='шт.'&&!Number.isInteger(qty)){
      error.textContent=material.unit==='шт.'?'Введите целое число больше нуля.':'Введите количество больше нуля, до трёх знаков после запятой.';
      error.hidden=false;return;
    }
    const delta=sign*qty;
    if(!request||request.delta!==delta||request.reason!==reason)request={id:crypto.randomUUID(),delta,reason};
    busy=true;submit.disabled=true;error.hidden=true;
    try {
      const balance=await api('/rest/v1/rpc/olivka_stock_movement_record',{method:'POST',
        body:JSON.stringify({p_id:request.id,p_material:material.id,p_delta:delta,p_reason:reason})});
      if(balance==null || !Number.isFinite(Number(balance)))throw Error('Сохранение не подтверждено.');
      if($('modalBg')===modal){closeModal({force:true});toast(noun+' записан');rerender();}
    } catch(err){if($('modalBg')===modal){error.textContent=err.message;error.hidden=false;}}
    finally{busy=false;submit.disabled=false;}
  });
}
