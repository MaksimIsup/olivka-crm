const assert = require('node:assert/strict')
const fs = require('node:fs')
const {Script} = require('node:vm')
const page = fs.readFileSync('index.html','utf8')
for (const name of ['app-payroll-1.js','work-pay.js','sales-graphs.js','work-pay.css','olive-lab.css']) {
  assert(page.includes('="'+name+'?v='),name+' missing in index')
  const src=fs.readFileSync(name,'utf8')
  if(name.endsWith('.js')) new Script(src,{filename:name})
  else {
    assert(!/^\s*(?:const |let |function |\/\/|<html)/m.test(src),name+' contains non-CSS source')
    assert.equal(src.split('{').length,src.split('}').length)
    assert(src.includes('.work-pay-fields'),name+' missing pay styles')
  }
}
const app=fs.readFileSync('app-payroll-1.js','utf8')
const parts=app.match(/const STAGES = \[([\s\S]*?)\n\];/)
const labels=app.match(/const boardStageShort = (.*);/)[1]
for (const [,key] of parts[1].matchAll(/\['(\w+)'/g)) assert(labels.includes(key+':'),key+' missing in compact board')
console.log('OK: styles, scripts, entry points and stage names')
