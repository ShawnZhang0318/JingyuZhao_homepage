import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-webgl','--autoplay-policy=no-user-gesture-required']});
const page=await browser.newPage({viewport:{width:1120,height:720},deviceScaleFactor:1});const errors=[],checks=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
const click=n=>page.getByRole('button',{name:n,exact:true}).click();
const wait=async(name,frame,disc)=>page.waitForFunction(([name,frame,disc])=>{
 const m=document.querySelector('.film-panel')?.dataset;return window.bareBranches?.mode==='world'&&m?.viewer===name&&(frame===null||m.frame===String(frame))&&(disc===null||m.disc===String(disc));
},[name,frame??null,disc??null],{timeout:24000});
const snap=async n=>page.screenshot({path:'review/'+n+'.jpg',type:'jpeg',quality:92});
try{
 await page.goto('http://127.0.0.1:4317/#film');await wait('unloaded',0,0);
 await page.evaluate(()=>{
   const stream=document.querySelector('#stage').captureStream(24);
   const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:2500000}),chunks=[];
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   window.stopFilmClip=()=>new Promise(resolve=>{rec.onstop=async()=>{
     stream.getTracks().forEach(t=>t.stop());const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}));
   };rec.stop()});rec.start(250);
 });await snap('film-01-disc');await page.waitForTimeout(600);
 await page.mouse.click(525,270);await page.waitForTimeout(540);await snap('film-02-insertion');await wait('viewing',0,0);await snap('film-03-eyepieces');
 await page.waitForTimeout(750);await page.mouse.click(811,574);await wait('viewing',1,0);await page.waitForTimeout(550);await page.keyboard.press('ArrowRight');await wait('viewing',2,0);await snap('film-04-advance');await page.waitForTimeout(700);const clip=await page.evaluate(()=>window.stopFilmClip());await writeFile('review/film-viewer.webm',Buffer.from(clip,'base64'));checks.push('Clicked the physical disc and blue lever; keyboard also indexes both windows');
 for(let i=3;i<=7;i++){await click('拨至下一格');await wait('viewing',i%7,0)}checks.push('Seven pairs wrap to the first');
 await click('启动放映');await page.waitForFunction(()=>document.querySelector('video').currentTime>.2);await click('暂停放映');const t=await page.locator('video').evaluate(v=>v.currentTime);
 await click('返回书页');await page.waitForFunction(()=>window.bareBranches.mode==='book'&&window.bareBranches.chapter===3&&!window.bareBranches.busy);await click('进入作品');await wait('viewing',0,0);
 await page.waitForFunction(t=>Math.abs(document.querySelector('video').currentTime-t)<.18,t);checks.push('Return to chapter and resume playhead');
 await click('退出圆片');await wait('unloaded',0,0);await click('换圆片');await wait('unloaded',0,1);await click('装入圆片');await wait('viewing',0,1);await click('启动放映');await page.waitForFunction(()=>document.querySelector('video').currentTime>.2);
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300);await snap('film-05-mobile');await click('拨至下一格');await wait('viewing',1,1);checks.push('Second disc, video and portrait controls');
 assert.deepEqual(errors,[]);console.log(checks);
}finally{await writeFile('review/film-test.json',JSON.stringify({checks,errors},null,2));await browser.close()}
