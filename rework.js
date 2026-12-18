// Disabled unless the owner's authenticated session can reach the rework journal.
async function bindReworkPanel() {
  const toolbar=$('boardBatch');
  if (me?.role!=='owner' || !toolbar) return;
  try {await q('production_rework_events','select=order_id&limit=0');}
  catch {return;}
  if ($('boardBatch')!==toolbar) return;
  toolbar.insertAdjacentHTML('beforeend','<button type="button" class="ghost" id="reworkHistory">Журнал брака</button>');
  $('boardBatchControls').insertAdjacentHTML('beforeend','<button type="button" class="ghost" id="reworkAction" disabled>Брак и переделка</button>');
  $('reworkAction').addEventListener('click',showReworkConfirmation);
  $('reworkHistory').addEventListener('click',showReworkHistory);
  syncReworkPanel();
}
function syncReworkPanel() {
  const button=$('reworkAction');
  if (button) button.disabled=boardBatchBusy || !pickedBoardOrders.size;
}
function showReworkConfirmation() {
  if(me?.role!=='owner' || boardBatchBusy || !pickedBoardOrders.size) return;
  const ids=[...pickedBoardOrders];
  const orders=ids.map(id=>orderCache.find(o=>o.id===id));
  if(orders.some(o=>!o || !['printing','fill'].includes(o.stage))) {
    toast('Для переделки выберите только заказы в «Печати» или «Заливке».',true);
    return;
  }
  const requestId=crypto.randomUUID();
  const opener=$('reworkAction');
  const dialog=openModal(`<form id="reworkConfirmForm">
    <h3 id="reworkConfirmTitle">Брак и переделка · ${ids.length} зак.</h3>
    <p>Все выбранные заказы вернутся в «Разложен». Макеты останутся в заказах. Материалы не списываются.</p>
    <div class="rework-picked">${orders.map(o=>'<p>'+esc(orderNo(o))+' · '+esc(stageName(o.stage))+'</p>').join('')}</div>
    <label>Причина (необязательно)<textarea id="reworkReason" maxlength="500" rows="3" placeholder="Например, пузырьки в смоле"></textarea></label>
    <p id="reworkError" class="err" role="alert" hidden></p>
    <div class="mf"><button type="button" class="ghost" id="reworkClose">Отмена</button>
    <button type="submit" class="danger" id="reworkSend">Вернуть в «Разложен»</button></div>
  </form>`,{opener});
  if (!dialog) return;
  dialog.firstElementChild.setAttribute('aria-labelledby','reworkConfirmTitle');
  dialog.firstElementChild.setAttribute('aria-modal','true');
  $('app').inert=true;
  dialog.afterClose=()=>{$('app').inert=false;if(opener.isConnected)opener.focus({preventScroll:true});};
  let saving=false;
  dialog.beforeClose=()=>!saving;
  const reason=$('reworkReason'),send=$('reworkSend'),close=$('reworkClose'),error=$('reworkError');
  close.onclick=()=>closeModal();
  $('reworkConfirmForm').addEventListener('submit',async e=>{
    e.preventDefault();
    if(saving||boardBatchBusy)return;
    saving=true;
    reason.readOnly=true;
    send.disabled=true;
    close.disabled=true;
    error.hidden=true;
    try {
      const confirmed=await api('/rest/v1/rpc/olivka_record_production_rework',{
        method:'POST',body:JSON.stringify({p_request:requestId,p_orders:ids,p_reason:reason.value.trim()})
      });
      if(confirmed!==ids.length) throw Error('Сервер не подтвердил операцию.');
      for(const row of orders){row.stage='print';pickedBoardOrders.delete(row.id);}
      if(route==='production' && workshopStage){workshopStage='print';$('workshopStage').value='print';}
      if(route==='funnel' && matchMedia(BOARD_COMPACT).matches)boardStage='print';
      boardBatchMessage='Возвращено в «Разложен»: '+confirmed+'.';
      closeModal({force:true});
      paintBoard();
    } catch(err) {
      if($('modalBg')===dialog) {
        error.textContent=(err?.message || 'Нет подтверждения.')+' При повторе журнал не продублируется.';
        error.hidden=false;
        send.textContent='Повторить';
      }
    } finally {saving=false;send.disabled=false;close.disabled=false;}
  });
}
async function showReworkHistory() {
  if (me?.role!=='owner') return;
  const opener=$('reworkHistory');
  const dialog=openModal('<div><div class="ch"><h3 id="reworkHistoryTitle">Журнал брака</h3><button type="button" class="ghost" id="reworkHistoryClose">Закрыть</button></div><div id="reworkHistoryList" role="status">Загрузка…</div></div>',{opener});
  if(!dialog)return;
  dialog.firstElementChild.setAttribute('aria-labelledby','reworkHistoryTitle');
  dialog.firstElementChild.setAttribute('aria-modal','true');
  $('app').inert=true;
  dialog.afterClose=()=>{$('app').inert=false;if(opener.isConnected)opener.focus({preventScroll:true});};
  $('reworkHistoryClose').onclick=()=>closeModal();
  try{
    const rows=await q('production_rework_events','select=order_ref,from_stage,reason,recorded_at,recorded_by&order=recorded_at.desc,order_ref.desc&limit=20');
    if($('modalBg')!==dialog)return;
    $('reworkHistoryList').innerHTML=rows.length?rows.map(row=>
      `<article class="rework-log-entry"><strong>№ ${esc(row.order_ref||'—')} · ${esc(stageName(row.from_stage))} → Разложен</strong><small>${esc(fmtDT(row.recorded_at))} · ${esc(teamName(row.recorded_by))}</small><p>${esc(row.reason||'Причина не указана')}</p></article>`
    ).join(''):'<p>Записей пока нет.</p>';
  }catch{if($('modalBg')===dialog)$('reworkHistoryList').textContent='Не удалось загрузить журнал.';}
}
