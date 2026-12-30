import {chromium} from 'playwright';
import {mkdir,writeFile,readdir,stat} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const out=path.resolve(process.env.REVIEW_DIR||'review');await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:!process.env.SHOW_QA,args:['--enable-webgl','--disable-background-timer-throttling','--disable-renderer-backgrounding','--autoplay-policy=no-user-gesture-required']});
const page=await browser.newPage({viewport:{width:1120,height:660},deviceScaleFactor:1});
page.setDefaultTimeout(25000);const errors=[],logs=[],requests=[],checks=[],samples={};
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());else if(m.type()==='warning')logs.push(m.text().slice(0,240))});
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());requests.push(r.url())});
const mode=(m,i)=>page.waitForFunction(([m,i])=>window.bareBranches?.mode===m&&!window.bareBranches.busy&&(i==null||window.bareBranches.chapter===i),[m,i],{timeout:60000});
const click=async name=>{
  const button=page.getByRole('button',{name,exact:true});
  if(name==='返回书页'){
    const box=await button.boundingBox();
    assert(box && box.x>=0 && box.x<48 && box.y>=0 && box.y<48 && box.height>=44,
      'The return button must stay in the top left, clear of browser input overlays');
  }
  await button.click();
};
const snap=async name=>{await page.waitForTimeout(260);return page.screenshot({path:path.join(out,name+'.jpg'),type:'jpeg',quality:90})};
const read=()=>page.evaluate(()=>{const d=window.bareBranches;return {mode:d.mode,chapter:d.chapter,fold:d.fold,dial:d.dial}});
async function sample(name){samples[name]=await page.evaluate(async()=>{
  const a=[];let start=performance.now(),prev=start;while(performance.now()-start<1700){await new Promise(requestAnimationFrame);let now=performance.now();a.push(now-prev);prev=now}
  const gl=document.querySelector('canvas').getContext('webgl2');const ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {fps:+(a.length*1000/(prev-start)).toFixed(2),frames:a.length,elapsedMs:Math.round(prev-start),pixelRatio:window.bareBranches.dpr,gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)};
})}
const capture=process.env.CAPTURE_DIR||path.join('.runtime','capture');
let client=null,recording=[];
async function recordStart(){
  client=await page.context().newCDPSession(page);
  await mkdir(capture,{recursive:true});
  client.on('Page.screencastFrame',event=>{
    const i=recording.length;recording.push({file:String(i).padStart(5,'0')+'.jpg',time:event.metadata.timestamp});
    writeFile(path.join(capture,recording[i].file),Buffer.from(event.data,'base64')).catch(console.error);
    client.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
  });
  await client.send('Page.startScreencast',{format:'jpeg',quality:70,maxWidth:800,maxHeight:480,everyNthFrame:2});
}
async function recordEnd(){if(client){await client.send('Page.stopScreencast');await client.detach();client=null;await writeFile(path.join(capture,'timing.json'),JSON.stringify(recording));}}
const report={viewport:'1120 × 660',checks,errors,logs,samples};
try{
  await page.goto(process.env.REVIEW_URL||'http://127.0.0.1:4317/',{waitUntil:'domcontentloaded'});await mode('intro');await snap('01-cover');
  report.load=await page.evaluate(()=>({webglReadyMs:Math.round(window.bareBranches.readyMs),domMs:Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd),firstPaint:performance.getEntriesByName('first-contentful-paint')[0]?.startTime}));
  assert(!requests.some(s=>s.includes('worlds.js')||s.includes('projector.glb')||s.includes('/media/')));checks.push('First load defers all four work scenes and media');
  if(!process.env.QUICK)await recordStart();await page.mouse.move(450,300);await page.mouse.wheel(0,720);await mode('desk');await snap('02-studio');
  assert(await page.locator('#loading').isHidden());assert.equal(await page.locator('#loading img').count(),0);assert(!requests.some(s=>s.includes('surround-mask')||s.includes('rangefinder-mask')));
  await page.mouse.move(530,330);await page.mouse.down();await page.mouse.move(720,330,{steps:18});await page.mouse.up();await page.waitForTimeout(550);await snap('02b-studio-side');
  await page.mouse.move(720,330);await page.mouse.down();await page.mouse.move(530,330,{steps:18});await page.mouse.up();
  checks.push('Closed desk uses 3D props with horizontal drag parallax and no photographic overlay');
  await page.mouse.wheel(0,-720);await page.waitForFunction(()=>window.bareBranches.intro===0);checks.push('Bidirectional scroll');await page.mouse.wheel(0,720);await mode('desk');
  await page.mouse.click(560,337);await mode('book',0);await snap('03-index');checks.push('Cover raycast opens first spread');
  await page.mouse.click(762,298);await mode('book',1);await snap('04-iris');await click('转动纸盘');
  const dialStart=await read();assert(dialStart.dial>0);
  await page.mouse.move(795,500);await page.mouse.down();await page.mouse.move(858,454,{steps:9});await page.mouse.up();
  const dragged=await read();assert(dragged.chapter===1 && Math.abs(dragged.dial-dialStart.dial)>.3);
  checks.push('Raycast dial follows a drag on the tilted page');
  if(process.env.QUICK){await recordEnd();console.log('QUICK OK');}
  else{
    await sample('openBook');const original=await read();await click('进入作品');await page.waitForFunction(()=>window.bareBranches.mode==='travel');await page.waitForTimeout(805);await snap('04b-portal');await mode('world');await click('沿岸漫步');await snap('05-river');await sample('river');await click('返回书页');await mode('book',1);assert.deepEqual(await read(),original);checks.push('River visit restores page, fold and dial');
    await click('下一页');await page.waitForTimeout(930);await snap('05b-turn');await mode('book',2);await snap('06-model');
    for(const [x,phase] of [[665,0],[727,.25],[790,.5],[857,.75],[918,1]]){
      await page.mouse.click(x,437);
      assert.equal(await page.evaluate(()=>window.bareBranches.slide),phase);
    }
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(()=>window.bareBranches.slide),.875);
    checks.push('Moon scale selects both quarters, full and new moon. Keyboard moves one eighth');
    await page.mouse.click(665,437);
    await page.mouse.move(668,462);await page.mouse.down();await page.mouse.move(885,462,{steps:12});await page.mouse.up();
    const slide=await page.evaluate(()=>window.bareBranches.slide);
    assert(slide>.68 && (await read()).chapter===2);
    await click('上一页');await mode('book',1);assert.equal((await read()).dial,original.dial);
    await click('下一页');await mode('book',2);assert.equal(await page.evaluate(()=>window.bareBranches.slide),slide);
    checks.push('Dragging the tab does not turn the page. Dial and tab positions survive both directions');
    await click('进入作品');await mode('world');await click('下一件');await snap('07-gallery');await click('返回书页');await mode('book',2);
    await click('下一页');await mode('book',3);await snap('08-theatre');await click('进入作品');await mode('world');await click('装入圆片');await click('拨至下一格');await click('启动放映');await page.waitForFunction(()=>document.querySelector('video')?.currentTime>.10);await click('暂停放映');
    const savedTime=await page.locator('video').evaluate(v=>v.currentTime);await snap('09-film');await click('返回书页');await mode('book',3);await click('进入作品');await mode('world');
    await page.waitForFunction(t=>Math.abs(document.querySelector('video').currentTime-t)<.16,savedTime);await click('退出圆片');await click('换圆片');await click('装入圆片');await click('启动放映');await page.waitForFunction(()=>document.querySelector('video').currentTime>.1);await click('返回书页');await mode('book',3);checks.push('Two playable test reels, pause and restored playhead');
    await click('下一页');await mode('book',4);await snap('10-photo-page');
    assert(!requests.some(s=>s.includes('/undertow/')));
    await page.mouse.click(764,254);await mode('world',4);
    const rain=page.frameLocator('.rain-surface');
    await rain.locator('#stream').waitFor();await sample('rain');await snap('10-photo');
    await page.mouse.move(560,330);await page.mouse.wheel(0,-1450);
    await page.waitForFunction(()=>Number(document.querySelector('.rain-surface').contentDocument.querySelector('#meter').style.getPropertyValue('--z'))>.45);
    await snap('10-photo-zoom');await page.mouse.click(560,330);
    await rain.locator('#story.unfolded').waitFor();await page.waitForTimeout(1250);await snap('10-photo-strip');
    await page.mouse.click(560,330);await rain.locator('.lightbox.on').waitFor();await snap('10-photo-large');
    await page.keyboard.press('Escape');await rain.locator('.lightbox').waitFor({state:'hidden'});
    await rain.getByRole('button',{name:'返回雨幕'}).click();await rain.locator('#story').waitFor({state:'hidden'});
    await page.keyboard.press('Escape');await mode('book',4);
    assert.equal(await page.locator('.rain-surface').count(),0);
    checks.push('Photo paper opens Undertow, zoom, stream, lightbox and nested return to original spread');
    await click('下一页');await mode('book',5);await snap('11-contact');await page.keyboard.press('ArrowLeft');await mode('book',4);await click('返回目录');await mode('book',0);await click('合上书');await mode('desk');checks.push('All 6 spreads, 4 worlds, backwards, contents and close');
    await recordEnd();await sample('desk');await page.setViewportSize({width:390,height:844});await page.mouse.move(185,415);await page.mouse.wheel(0,-720);await page.waitForFunction(()=>window.bareBranches.intro===0);await snap('12-mobile-cover');
    await page.mouse.click(196,420);await mode('book',0);checks.push('Portrait cover opens directly with one tap');await snap('13-mobile-index');await click('查看左页');await click('查看右页');await click('下一页');await mode('book',1);await click('进入作品');await mode('world');await click('返回书页');await mode('book',1);checks.push('390px portrait navigation and world return');
  }
}catch(e){errors.push(String(e));await snap('failure').catch(()=>{});console.error(e);process.exitCode=1}
finally{
  await recordEnd().catch(()=>{});report.assets={};
  for(const f of await readdir('public/models'))report.assets[f]=(await stat('public/models/'+f)).size;
  await writeFile(path.join(out,process.env.QUICK?'quick.json':'test-results.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({checks,errors,samples}));await browser.close();
  if(errors.length)process.exitCode=1;
}
