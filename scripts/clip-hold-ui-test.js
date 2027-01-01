'use strict';
// S4.4b — bộ vẽ: lệnh hold dừng đúng video, cut/sync giữ đúng trạng thái (video webm tự tạo).
const {chromium}=require('playwright'),path=require('path'),assert=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage();await p.setContent('<div id=a></div><div id=b></div>');
await p.addScriptTag({path:path.resolve('renderer/mixer.js')});
const r=await p.evaluate(async()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),rec=new MediaRecorder(c.captureStream(30)),d=[];rec.ondataavailable=e=>d.push(e.data);rec.start();for(let i=0;i<30;i++){x.fillRect(i,0,4,4);await new Promise(r=>setTimeout(r,33));}await new Promise(r=>{rec.onstop=r;rec.stop();});
const url=URL.createObjectURL(new Blob(d,{type:'video/webm'}));const mx=createMixer(document.getElementById('a'),{role:'program',muted:true});const clip={id:'a',kind:'video',url,loop:true};const w=()=>new Promise(r=>setTimeout(r,500)),v=()=>document.querySelector('#a video'),out=[];
mx.apply({type:'cut',clip});await w();out.push(v().paused);mx.apply({type:'hold',id:'a',on:true,target:'preview'});out.push(v().paused);mx.apply({type:'hold',id:'a',on:true,target:'program'});await w();out.push(v().paused);mx.apply({type:'hold',id:'a',on:false,target:'program'});await w();out.push(v().paused);
mx.apply({type:'hold',id:'a',on:true,target:'program'});mx.apply({type:'cut',clip});await w();out.push(v().paused);mx.apply({type:'toK',trans:{type:'cut',ms:0}});mx.apply({type:'sync',state:{onAir:'CLIP'},clip:{...clip,held:true}});await w();out.push(v().paused);return out;});
console.log(r);assert.deepStrictEqual(r,[false,false,true,false,false,true]);await b.close();})().catch(e=>{console.error(e);process.exit(1)});
