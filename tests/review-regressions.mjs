import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-webgl']});
try{
  const page=await browser.newPage({viewport:{width:601,height:900},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
  page.on('response',res=>{if(res.status()>=400)errors.push(res.status()+' '+res.url())});
  await page.addInitScript(()=>{
    const original=CanvasRenderingContext2D.prototype.fillText;
    window.printedText=[];
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){
      window.printedText.push(String(text));
      return original.call(this,text,...args);
    };
  });
  const mode=(mode,chapter)=>page.waitForFunction(([mode,chapter])=>{
    const book=window.bareBranches;
    return book?.mode===mode&&!book.busy&&book.chapter===chapter;
  },[mode,chapter],{timeout:60000});
  await page.goto(process.env.REVIEW_URL||'http://127.0.0.1:4317/');
  assert.deepEqual(errors,[]);
  await mode('intro',0);
  await page.keyboard.press('Enter');
  await mode('book',0);
  await page.keyboard.press('ArrowRight');
  await mode('book',1);

  // The widest set of controls includes the portrait toggle and river dial.
  const buttons=await page.locator('#actions button').evaluateAll(nodes=>nodes.map(node=>{
    const {left,right}=node.getBoundingClientRect();
    return {label:node.textContent,left,right};
  }));
  assert(buttons.some(b=>b.label==='进入作品'));
  for(const {label,left,right} of buttons){
    assert(left>=0&&right<=601&&right>left,`${label} clipped at ${left}–${right}`);
  }

  // Release during the closing animation. A stale pointer blocks Enter.
  await page.mouse.move(300,400);
  await page.mouse.down();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await mode('desk',0);
  await page.keyboard.press('Enter');
  await mode('book',0);

  await page.getByRole('button',{name:'选择章节'}).click();
  await page.locator('#toc button').filter({hasText:'联系'}).click();
  await mode('book',5);
  const text=await page.evaluate(()=>window.printedText);
  assert(text.includes('联系')&&text.includes('夜景空间习作'));
  assert(!text.includes('undefined'),'Missing technique printed as undefined');
  assert.deepEqual(errors,[]);
  console.log('Passed toolbar bounds, interrupted drag, and contact page printing.');
}finally{
  await browser.close();
}
