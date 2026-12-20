const assert=require('node:assert/strict'),src=require('node:fs').readFileSync('app-payroll-1.js','utf8')
const rows=[{stage:'approval',delivery_city:'Йошкар-Ола'},{stage:'approval'}]
const city=Function(src.slice(src.indexOf('const deliveryCity ='),src.indexOf('const orderNo ='))+';return deliveryCity')()
assert.equal(city('  Нижний   Новгород '),'Нижний Новгород')
assert.equal(city('  '),null)
for(const name of ['filteredOrders','visibleOrders']){
 const start=src.indexOf('function '+name+'()')
 const query=Function('orderCache','funnelQ','orderQ',`const boardStageOrder=new Map([['approval',1]]),funnelMine=false,orderTitle=()=>'',orderNo=()=>'',orderDateKey=()=>'',matchesOrderScope=()=>true,orderStage='',orderScope='',num=Number;
 ${src.slice(start,src.indexOf('\n}',start)+2)}
 return ${name}()`)
 assert.deepEqual(query(rows,'ЙОШКАР','ЙОШКАР'),[rows[0]])
 assert.equal(query(rows,'','').length,2)
}
console.log('city search OK')
