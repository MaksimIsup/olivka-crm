const salesGraphMonthLabel=new Intl.DateTimeFormat('ru-RU',{year:'numeric',month:'long',timeZone:'UTC'});
const salesGraphShortNum=new Intl.NumberFormat('ru-RU',{notation:'compact',maximumFractionDigits:1});

function salesGraphRows(orders,products,costs,payroll) {
  return orders.filter(o=>o.stage!=='cancelled'&&o.created_at&&Number.isFinite(Date.parse(o.created_at)))
    .reduce((days,o)=>{
      const day=payrollDate(new Date(o.created_at));
      const slot=days[day]||(days[day]={orders:0,sales:0,profit:0,records:[]});
      const e=orderEconomics(o,products,costs,payroll?.[o.id]);
      slot.orders++;
      slot.records.push({id:o.id,ref:orderNo(o),title:orderTitle(o),amount:e.amount});
      slot.sales+=e.amount;
      slot.profit+=e.profit;
      return days;
    },Object.create(null));
}
function salesGraphSeries(dayMap,month,limit) {
  const fullDate=month+'-01';
  if(!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(fullDate))return [];
  const [year,m]=month.split('-').map(Number);
  const last=new Date(Date.UTC(year,m,0)).getUTCDate();
  const end=limit.startsWith(month+'-')?Math.min(last,Number(limit.slice(-2))):last;
  let sales=0,profit=0;
  return Array.from({length:Math.max(1,end)},(_,i)=>{
    const day=i+1,key=month+'-'+String(day).padStart(2,'0');
    const entry=dayMap[key]||{orders:0,sales:0,profit:0,records:[]};
    sales+=entry.sales;profit+=entry.profit;
    return {day,key,...entry,cumSales:sales,cumProfit:profit};
  });
}
function salesGraphPanel(id) {
  return `<section class="card sales-graphs" id="${id}" aria-label="Динамика заказов"></section>`;
}
function mountSalesGraph(id, rows, mode='trend') {
  const parent=$(id);
  if (!parent || me?.role!=='owner') return;
  const todayKey=payrollDate();
  const months=[...new Set([todayKey.slice(0,7),...Object.keys(rows).map(d=>d.slice(0,7))])].sort().reverse();
  parent.innerHTML=`
    <div class="sales-graphs-head"><div><h3>${mode==='trend'?'Динамика заказов':'Продажи по дням'}</h3>
      <p>${mode==='trend'?'Нарастающим итогом за месяц':'По дате оформления, без отменённых заказов'}</p></div>
      <label>Месяц<select aria-label="Месяц графика">${months.map(m=>`<option value="${m}">${esc(salesGraphMonthLabel.format(new Date(m+'-01T12:00:00Z')))}</option>`).join('')}</select></label>
    </div><div class="sales-graph-output"></div>`;
  const month=parent.querySelector('select');
  const body=parent.querySelector('.sales-graph-output');
  const render=()=>{
    const series=salesGraphSeries(rows,month.value,todayKey);
    const last=series.at(-1);
    if(!last||!series.some(d=>d.orders)){
      body.innerHTML='<p class="muted">За выбранный месяц заказов пока нет.</p>';
      return;
    }
    const plot=mode==='trend'?renderTrendPlot(series):renderDailyPlot(series);
    body.innerHTML=`
      ${mode==='trend'?'<div class="sales-legend"><span>Сумма заказов</span><span>Расчётная прибыль по заказам</span></div>':''}
      ${plot}
      <p class="sales-graph-total">За период: <b>${esc(money(last.cumSales))}</b>${mode==='trend'?' · расчётная прибыль '+esc(money(last.cumProfit)):''}</p>
      ${mode==='trend'?'<p class="muted">Сумма заказов не равна поступившей оплате. Прибыль здесь без общих расходов месяца.</p>':''}
      ${mode==='daily'?'<div class="sales-day-summary"><p class="sales-graph-day" aria-live="polite"></p><button class="ghost" type="button" data-sales-orders>Заказы за день</button></div>':''}`;
    if(mode==='daily'){
      const selection=body.querySelector('.sales-graph-day');
      const detail=body.querySelector('[data-sales-orders]');
      const setDay=(point)=>{
        detail.disabled=!point.orders;
        detail.onclick=()=>openSalesGraphDay(point,detail);
        body.querySelectorAll('[data-sales-day]').forEach(x=>x.setAttribute('aria-pressed',String(Number(x.dataset.salesDay)===point.day)));
        selection.textContent=point.key.split('-').reverse().join('.')+' · Заказов: '+point.orders+' · Сумма: '+money(point.sales);
      };
      body.querySelectorAll('[data-sales-day]').forEach(b=>b.onclick=()=>setDay(series[Number(b.dataset.salesDay)-1]));
      setDay([...series].reverse().find(x=>x.orders)||last);
    }
  };
  month.addEventListener('change',render);
  render();
}
function renderTrendPlot(series) {
  const width=530, height=198, left=53, right=510, top=17, bottom=164;
  const values=series.flatMap(d=>[d.cumSales,d.cumProfit]);
  const low=Math.min(0,...values),high=Math.max(1,...values);
  const y=v=>bottom-(v-low)/(high-low)*(bottom-top);
  const x=i=>left+(right-left)*i/Math.max(1,series.length-1);
  const labels=[...new Set([0,Math.floor((series.length-1)/2),series.length-1])];
  const points=key=>series.map((v,i)=>x(i).toFixed(1)+','+y(v[key]).toFixed(1)).join(' ');
  return `<svg class="sales-trend" role="img" aria-label="Сумма заказов и расчётная прибыль по дням" viewBox="0 0 ${width} ${height}">
    ${[low,0,high].filter((v,i,a)=>a.indexOf(v)===i).map(v=>`<line x1="${left}" y1="${y(v)}" x2="${right}" y2="${y(v)}" stroke="var(--line)"/><text x="${left-7}" y="${y(v)+4}" text-anchor="end">${esc(salesGraphShortNum.format(v))}</text>`).join('')}
    <polyline class="sales-curve" points="${points('cumSales')}"/>
    <polyline class="profit-curve" points="${points('cumProfit')}"/>
    ${['cumSales','cumProfit'].map((key,j)=>series.map((d,i)=>`<circle class="${j?'profit-point':'sales-point'}" cx="${x(i)}" cy="${y(d[key])}" r="${i===series.length-1?4:2}"><title>${d.day}: ${esc(money(d[key]))}</title></circle>`).join('')).join('')}
    ${labels.map(i=>`<text x="${x(i)}" y="188" text-anchor="middle">${series[i].day}</text>`).join('')}
  </svg>`;
}
function renderDailyPlot(series) {
  const max=Math.max(1,...series.map(d=>d.sales));
  return '<div class="sales-days" role="group" aria-label="Выбрать день графика">'+series.map(d=>
    `<button type="button" class="sales-day" data-sales-day="${d.day}" aria-pressed="false" aria-label="${d.day}: ${esc(money(d.sales))}" title="${esc(money(d.sales))}"><i style="--sales-height:${Math.max(2,Math.round(d.sales/max*98))}%"></i><span>${d.day}</span></button>`
  ).join('')+'</div>';
}

function openSalesGraphDay(point,opener) {
  if(me?.role!=='owner'||!point.records.length)return;
  const dialog=openModal(`<div class="ch"><h3>Заказы · ${point.key.split('-').reverse().join('.')}</h3><button class="ghost" type="button" data-sales-close>Закрыть</button></div>
    <div class="sales-day-orders">${point.records.map(item=>`<button class="ghost" type="button" data-sales-order="${esc(item.id)}"><span>${esc(item.ref)} · ${esc(item.title)}</span><b>${esc(money(item.amount))}</b></button>`).join('')}</div>`,{opener});
  if(!dialog)return;
  dialog.querySelector('[data-sales-close]').onclick=()=>closeModal();
  dialog.querySelectorAll('[data-sales-order]').forEach(btn=>btn.onclick=()=>{if(closeModal())openOrder(btn.dataset.salesOrder,opener);});
}
