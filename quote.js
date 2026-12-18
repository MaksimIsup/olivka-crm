'use strict'
function buildOlivkaQuotePdf(data){
 const pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',compress:true,putOnlyUsedFonts:true})
 quoteFonts.forEach((v,i)=>{const file='Olive'+i+'.ttf';pdf.addFileToVFS(file,v);pdf.addFont(file,'Olive',i?'bold':'normal')})
 const dark='#243b2b',muted='#566656'
 function font(size,bold,color){pdf.setFont('Olive',bold?'bold':'normal');pdf.setFontSize(size);pdf.setTextColor(color||dark)}
 const clean=s=>String(s).replace(/[\u00a0\u202f]/g,' ').replace(/[\r\n\t]/g,' ')
 function text(x,y,s,size=10,bold=false,align='left',color=dark){font(size,bold,color);pdf.text(clean(s),x,y,{align})}
 function fit(x,y,s,width,bold=false,size=10){font(size,bold);const w=pdf.getTextWidth(clean(s));text(x,y,s,Math.min(size,size*width/(w||1)),bold,'right')}
 function line(y){pdf.setDrawColor('#dce2d7');pdf.line(17,y,193,y)}
 let y=0
 function head(){
  pdf.setFillColor('#eef3e5');pdf.rect(0,0,210,30,'F')
  pdf.addImage('data:image/png;base64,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','PNG',17,10,12,10)
  text(31,17,'Оливка',16,true);text(193,17,data.date,10,false,'right')
  text(17,45,'Коммерческое предложение',20,true);y=54
 }
 function columns(){
  pdf.setFillColor(dark);pdf.rect(17,y,176,11,'F')
  for(const [x,s] of [[20,'Позиция'],[120,'Кол-во'],[152,'Цена'],[190,'Сумма']])text(x,y+7,s,9,true,x===20?'left':'right','#ffffff')
  y+=11
 }
 function more(){pdf.addPage();head();columns()}
 head()
 if(data.buyer){
  font(11,false)
  for(const s of pdf.splitTextToSize(clean('Клиент · '+data.buyer),170)){
   if(y>245){pdf.addPage();head()}
   text(17,y,s,11);y+=6
  }
  y+=4
 }
 columns()
 for(const item of data.items){
  font(10,false)
  const parts=pdf.splitTextToSize(clean(item.name),77)
  for(let i=0;i<parts.length;i++){
   if(y>254)more()
   text(20,y+8,parts[i])
   if(!i){fit(120,y+8,item.n,21);fit(152,y+8,money(item.price),30);fit(190,y+8,money(item.amount),36,true)}
   y+=6
  }
  y+=7;line(y)
 }
 if(y>235){pdf.addPage();head()}
 y+=5;pdf.setFillColor('#eef3e5');pdf.rect(17,y,176,17,'F')
 text(20,y+11,'Итого',13,true);fit(190,y+11,money(data.total),125,true,15)
 if(data.due)text(17,y+29,'Срок сдачи · '+data.due,11)
 const pages=pdf.getNumberOfPages()
 for(let n=1;n<=pages;n++){pdf.setPage(n);line(276);text(17,284,'Оливка   /   Коммерческое предложение',9,false,'left',muted);text(193,284,n+' / '+pages,9,false,'right',muted)}
 pdf.setProperties({title:'Коммерческое предложение · Оливка'})
 return new File([pdf.output('blob')],data.filename,{type:'application/pdf'})
}

let quoteAssetsPromise;
function loadQuoteAssets() {
  const script = path => new Promise((resolve,reject) => {
    const tag = document.createElement('script');
    tag.src=path;
    tag.onload=resolve;
    tag.onerror=()=>{tag.remove();reject(new Error('Не удалось загрузить PDF-модуль'));};
    document.head.append(tag);
  });
  if (!quoteAssetsPromise) {
    quoteAssetsPromise=(async()=>{
      if (!window.jspdf?.jsPDF) await script('quote-vendor/pdf.js?v=4.2.1');
      if (typeof quoteFonts === 'undefined') await script('quote-vendor/fonts.js?v=1');
    })().catch(error=>{quoteAssetsPromise=null;throw error;});
  }
  return quoteAssetsPromise;
}
function quoteDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date.split('-').reverse().join('.') : '';
}
function makeQuoteSnapshot(order) {
  const items=[];
  const qtyOK = n=>Number.isSafeInteger(n) && n > 0;
  const priceOK = raw=>raw !== '' && raw != null && Number.isFinite(Number(raw)) && Number(raw)>=0;
  for (const line of orderLines(order)) {
    const n=Number(line.qty), price=Number(line.price_per_unit);
    const designs=Number(line.design_qty || 0);
    if (!qtyOK(n) || !priceOK(line.price_per_unit) || (designs && !qtyOK(designs))) return null;
    const name=String(line.product_name || 'Товар').trim();
    const add=(name,n,price)=>items.push({name,n,price,amount:Math.round((n*price+Number.EPSILON)*100)/100});
    add(name+(designs && line.design_included?' (дизайн включён)':''),n,price);
    if (designs && !line.design_included) {
      if (!priceOK(line.design_price_per_unit)) return null;
      if (Number(line.design_price_per_unit)>0) add('Дизайн · '+name,designs,Number(line.design_price_per_unit));
    }
  }
  const total=Math.round((orderSum(order)+Number.EPSILON)*100)/100;
  const itemTotal=Math.round(items.reduce((sum,item)=>sum+item.amount,0)*100)/100;
  if (!Number.isFinite(total) || total !== itemTotal) return null;
  const ref = String(order.order_no ?? new Date().toISOString().slice(0,10)).replace(/[^0-9-]/g,'');
  return {buyer:String(order.buyer_name||'').trim(),date:orderCreatedFormatter.format(new Date()),due:quoteDate(order.due_date),items,total,filename:'OLIVKA-КП-'+ref+'.pdf'};
}
async function showOlivkaQuote(order) {
  if (me?.role !== 'owner' || document.querySelector('#olivkaQuoteDialog')) return;
  const quote=makeQuoteSnapshot(order);
  if (!quote) {toast('Проверьте количество и цены всех позиций перед созданием КП.',true);return;}
  const dialog=document.createElement('dialog');
  dialog.id='olivkaQuoteDialog';
  dialog.className='olivka-quote';
  dialog.setAttribute('aria-labelledby','olivkaQuoteTitle');
  dialog.innerHTML='<header><h2 id="olivkaQuoteTitle">Коммерческое предложение</h2><button class="ghost" type="button" aria-label="Закрыть КП">Закрыть</button></header><pre></pre><div class="quote-actions"></div><p role="status">Готовим PDF…</p>';
  const plain=['Оливка · Коммерческое предложение',quote.buyer,
    ...quote.items.map(item=>item.name+' · '+item.n+' × '+money(item.price)+' = '+money(item.amount)),
    'Итого: '+money(quote.total),quote.due?'Срок сдачи: '+quote.due:''].filter(Boolean).join('\n');
  dialog.querySelector('pre').textContent=plain;
  dialog.querySelector('header button').onclick=()=>dialog.close();
  let url;
  dialog.onclose=()=>{dialog.remove();if(url)setTimeout(()=>URL.revokeObjectURL(url),120000);};
  document.body.append(dialog);
  dialog.showModal();
  const status=dialog.querySelector('[role=status]');
  try {
    await loadQuoteAssets();
    if (!dialog.open) return;
    const file=buildOlivkaQuotePdf(quote);
    url=URL.createObjectURL(file);
    const actions=dialog.querySelector('.quote-actions');
    const download=document.createElement('a'),open=document.createElement('a');
    download.href=open.href=url;
    download.download=file.name;
    download.className='quote-download';
    download.textContent='Скачать PDF';
    open.target='_blank';open.rel='noopener noreferrer';open.textContent='Открыть PDF';
    actions.append(download,open);
    if (navigator.share && navigator.canShare?.({files:[file]})) {
      const share=document.createElement('button');
      share.className='ghost';share.type='button';share.textContent='Поделиться';
      share.addEventListener('click',async()=>{
        try{await navigator.share({files:[file],title:'Оливка · КП'});}
        catch(error){if(error.name!=='AbortError')status.textContent='Не удалось поделиться. Скачайте или откройте PDF.';}
      });
      actions.append(share);
    }
    status.textContent='';
  } catch {
    status.textContent='Не удалось подготовить PDF. Закройте окно и попробуйте ещё раз.';
  }
}
