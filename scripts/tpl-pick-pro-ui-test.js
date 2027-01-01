'use strict';
// U21.3 — hộp chọn mẫu: bản Free thấy nhãn PRO trên mẫu ngoài danh sách dùng được.
const path=require('path'),assert=require('assert'),{chromium}=require('playwright');
(async()=>{const b=await chromium.launch(),p=await b.newPage();
for(const locked of [true,false]){await p.setContent('<div id="modal"><div class="dlist tplpick"><button>A</button><button>B</button></div></div>');
await p.evaluate(l=>{window.createTpl=()=>({apply(){},destroy(){}});window.bridge={call:async m=>m==='licenseBadge'?{locked:l,freeTemplates:['a']}:null}},locked);
await p.addScriptTag({path:path.join(__dirname,'..','renderer','tpl-pickthumbs.js')});
await p.evaluate(()=>window.ytpTplPickThumbs(document.querySelector('.dlist'),[{id:'a'},{id:'b'}]));await p.waitForTimeout(100);
assert.deepStrictEqual(await p.evaluate(()=>[...document.querySelectorAll('button')].map(x=>x.hasAttribute('data-pro'))),[false,locked]);}
console.log('pro label OK');await b.close();})().catch(e=>{console.error(e.message);process.exit(1)});
