import {chromium} from 'playwright';
import {mkdir,writeFile,readdir,stat} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const out=path.resolve('review');await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:!process.env.SHOW_QA,args:['--enable-webgl','--disable-background-timer-throttling','--disable-renderer-backgrounding','--autoplay-policy=no-user-gesture-required']});
const page=await browser.newPage({viewport:{width:1120,height:660},deviceScaleFactor:1});
page.setDefaultTimeout(25000);const errors=[],logs=[],requests=[],checks=[],samples={};
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());else if(m.type()==='warning')logs.push(m.text().slice(0,240))});
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());requests.push(r.url())});
const mode=(m,i)=>page.waitForFunction(([m,i])=>window.bareBranches?.mode===m&&!window.bareBranches.busy&&(i==null||window.bareBranches.chapter===i),[m,i],{timeout:60000});
const click=name=>page.getByRole('button',{name,exact:true}).click();
const snap=name=>page.screenshot({path:path.join(out,name+'.jpg'),type:'jpeg',quality:90});
const read=()=>page.evaluate(()=>{const d=window.bareBranches;return {mode:d.mode,chapter:d.chapter,fold:d.fold,dial:d.dial}});
async function sample(name){samples[name]=await page.evaluate(async()=>{
  const a=[];let start=performance.now(),prev=start;while(performance.now()-start<1700){await new Promise(requestAnimationFrame);let now=performance.now();a.push(now-prev);prev=now}
  const gl=document.querySelector('canvas').getContext('webgl2');const ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {fps:+(a.length*1000/(prev-start)).toFixed(2),frames:a.length,elapsedMs:Math.round(prev-start),pixelRatio:window.bareBranches.dpr,gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)};
})}
let client=null,recording=[];
async function recordStart(){
  client=await page.context().newCDPSession(page);
  await mkdir(path.join('.runtime','capture'),{recursive:true});
  client.on('Page.screencastFrame',event=>{
    const i=recording.length;recording.push({file:String(i).padStart(5,'0')+'.jpg',time:event.metadata.timestamp});
    writeFile(path.join('.runtime','capture',recording[i].file),Buffer.from(event.data,'base64')).catch(console.error);
    client.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
  });
  await client.send('Page.startScreencast',{format:'jpeg',quality:70,maxWidth:800,maxHeight:480,everyNthFrame:2});
}
async function recordEnd(){if(client){await client.send('Page.stopScreencast');await client.detach();client=null;await writeFile(path.join('.runtime','capture','timing.json'),JSON.stringify(recording));}}
const report={viewport:'1120 × 660',checks,errors,logs,samples};
try{
  await page.goto('http://127.0.0.1:4317/',{waitUntil:'domcontentloaded'});await mode('intro');await snap('01-cover');
  report.load=await page.evaluate(()=>({webglReadyMs:Math.round(window.bareBranches.readyMs),domMs:Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd),firstPaint:performance.getEntriesByName('first-contentful-paint')[0]?.startTime}));
  assert(!requests.some(s=>s.includes('worlds.js')||s.includes('projector.glb')||s.includes('/media/')));checks.push('First load defers all four work scenes and media');
  if(!process.env.QUICK)await recordStart();await page.mouse.move(450,300);await page.mouse.wheel(0,720);await mode('desk');await snap('02-studio');
  assert(await page.locator('#loading').isHidden());assert(!requests.some(s=>s.includes('surround-mask')||s.includes('rangefinder-mask')));
  await page.mouse.move(530,330);await page.mouse.down();await page.mouse.move(720,330,{steps:18});await page.mouse.up();await page.waitForTimeout(550);await snap('02b-studio-side');
  await page.mouse.move(720,330);await page.mouse.down();await page.mouse.move(530,330,{steps:18});await page.mouse.up();
  checks.push('Closed desk uses 3D props with horizontal drag parallax and hidden photographic intro');
  await page.mouse.wheel(0,-720);await page.waitForFunction(()=>window.bareBranches.intro===0);checks.push('Bidirectional scroll');await page.mouse.wheel(0,720);await mode('desk');
  await page.mouse.click(560,337);await mode('book',0);await snap('03-index');checks.push('Cover raycast opens first spread');
  await page.mouse.click(795,250);await mode('book',1);await snap('04-iris');await click('转动纸盘');
  assert((await read()).dial>0);if(process.env.QUICK){await recordEnd();console.log('QUICK OK');}
  else{
    await sample('openBook');const original=await read();await click('进入作品');await page.waitForFunction(()=>window.bareBranches.mode==='travel');await page.waitForTimeout(805);await snap('04b-portal');await mode('world');await click('沿岸漫步');await snap('05-river');await sample('river');await click('返回书页');await mode('book',1);assert.deepEqual(await read(),original);checks.push('River visit restores page, fold and dial');
    await click('下一页');await page.waitForTimeout(930);await snap('05b-turn');await mode('book',2);await snap('06-model');await click('进入作品');await mode('world');await click('下一件');await snap('07-gallery');await click('返回书页');await mode('book',2);
    await click('下一页');await mode('book',3);await snap('08-theatre');await click('进入作品');await mode('world');await click('装入圆片');await click('拨至下一格');await click('启动放映');await page.waitForFunction(()=>document.querySelector('video')?.currentTime>.10);await click('暂停放映');
    const savedTime=await page.locator('video').evaluate(v=>v.currentTime);await snap('09-film');await click('返回书页');await mode('book',3);await click('进入作品');await mode('world');
    await page.waitForFunction(t=>Math.abs(document.querySelector('video').currentTime-t)<.16,savedTime);await click('退出圆片');await click('换圆片');await click('装入圆片');await click('启动放映');await page.waitForFunction(()=>document.querySelector('video').currentTime>.1);await click('返回书页');await mode('book',3);checks.push('Two playable test reels, pause and restored playhead');
    await click('下一页');await mode('book',4);await click('进入作品');await mode('world');await click('下一张');await snap('10-photo');await page.keyboard.press('Escape');await mode('book',4);
    await click('下一页');await mode('book',5);await snap('11-contact');await page.keyboard.press('ArrowLeft');await mode('book',4);await click('返回目录');await mode('book',0);await click('合上书');await mode('desk');checks.push('All 6 spreads, 4 worlds, backwards, contents and close');
    await recordEnd();await sample('desk');await page.setViewportSize({width:390,height:844});await click('返回封面');await page.waitForFunction(()=>window.bareBranches.intro===0);await snap('12-mobile-cover');
    await page.getByRole('button',{name:/向下滚动/}).click();await mode('desk');await click('打开作品集');await mode('book',0);await snap('13-mobile-index');await click('查看左页');await click('查看右页');await click('下一页');await mode('book',1);await click('进入作品');await mode('world');await click('返回书页');await mode('book',1);checks.push('390px portrait navigation and world return');
  }
}catch(e){errors.push(String(e));await snap('failure').catch(()=>{});console.error(e);process.exitCode=1}
finally{
  await recordEnd().catch(()=>{});report.assets={};
  for(const f of await readdir('public/models'))report.assets[f]=(await stat('public/models/'+f)).size;
  await writeFile(path.join(out,process.env.QUICK?'quick.json':'test-results.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({checks,errors,samples}));await browser.close();
  if(errors.length)process.exitCode=1;
}
