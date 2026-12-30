import * as T from 'three';
import {publication,chapters} from './content.js';

const W=800,H=940,ink='#273638',muted='#665e50',ochre='#925836';
const serif='Georgia,"Times New Roman",serif',song='"Songti SC","SimSun",serif';
const num=n=>String(n).padStart(2,'0');
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
function type(c,text,x,y,size,color=ink,font=song,italic=false){
  c.fillStyle=color;c.font=(italic?'italic ':'')+size+'px '+font;c.fillText(text,x,y);
}
function line(c,x,y,w,color='#9a8c71'){
  c.fillStyle=color;c.fillRect(x,y,w,1.1);
}
function circle(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
}
function branch(c,x,y,len,a,depth,r){
  if(!depth)return;
  const b=a+(r()-.5)*.48,nx=x+Math.cos(b)*len,ny=y+Math.sin(b)*len;
  c.lineWidth=.52+.21*depth*depth;c.beginPath();c.moveTo(x,y);
  c.quadraticCurveTo(x+Math.cos(a)*len*.51,y+Math.sin(a)*len*.51,nx,ny);c.stroke();
  branch(c,nx,ny,len*(.62+r()*.17),b+(r()-.47)*.65,depth-1,r);
  branch(c,nx,ny,len*(.47+r()*.31),b+(r()>.5?1:-1)*(.3+r()*.63),depth-1,r);
}
function mountains(c,r){
  const wash=c.createLinearGradient(0,500,0,H);
  wash.addColorStop(0,'#778f9900');wash.addColorStop(1,'#879ca9b0');
  c.fillStyle=wash;c.fillRect(0,500,W,440);
  for(let i=0;i<6;i++){
    c.fillStyle=['#afbbbf51','#899eab5d','#758e9b64','#58758864','#415e6c8c','#2b4657bd'][i];
    c.beginPath();c.moveTo(0,H);let drift=0;
    for(let x=0;x<=W;x+=2){
      drift=drift*.95+(r()-.5)*6;
      c.lineTo(x,647+47*i+drift+Math.sin(x*.017+i*3)*16+54*Math.sin(x*.007+i)+x*.044);
    }
    c.lineTo(W,H);c.closePath();c.fill();
  }
  c.strokeStyle='#20353ce0';branch(c,51,1000,161,-1.37,9,r);
}
function paper(seed){
  const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=1410;
  const g=canvas.getContext('2d');g.scale(1.5,1.5);
  g.fillStyle='#f5f1e6';g.fillRect(0,0,W,H);
  return {g,r:rng(seed)};
}
function finish(g,r,side){
  for(let i=0;i<23000;i++){
    g.fillStyle=i%2?'#6e543a0d':'#ffffff42';
    g.fillRect(r()*W,r()*H,r()*3+.5,.55+r()*.76);
  }
  const fold=g.createLinearGradient(side?0:W,0,side?124:W-124,0);
  for(const [stop,color] of [[0,'#36241288'],[.095,'#59412e63'],[.27,'#86624227'],[.62,'#fffffa32'],[1,'#fffefa00']])fold.addColorStop(stop,color);
  g.fillStyle=fold;g.fillRect(0,0,W,H);
  const tex=new T.CanvasTexture(g.canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=6;return tex;
}
export function flyleafPrint(){
  const {g,r}=paper(42);
  g.globalAlpha=.18;mountains(g,r);g.globalAlpha=1;
  return finish(g,r,true);
}

function landscape(g,kind,r){
  g.save();g.translate(77,281);g.beginPath();g.rect(0,0,635,365);g.clip();
  const tint=g.createLinearGradient(0,0,0,365);
  tint.addColorStop(0,kind==='photo'?'#1e4857':'#243f55');tint.addColorStop(1,'#91a5aa');
  g.fillStyle=tint;g.fillRect(0,0,635,365);
  if(kind==='river'){
    circle(g,445,87,32,'#f7ebc7');
    for(let x=0;x<635;){
      const w=13+28*r(),h=17+r()*62;g.fillStyle='#304855';g.fillRect(x,211-h,w,h);
      for(let j=0;j<12;j++){g.fillStyle=r()>.27?'#f4cf89':'#82999b';g.fillRect(x+r()*w,212-h+r()*h,2,3)}
      x+=w;
    }
    for(let i=0;i<1400;i++){
      const x=r()*635;g.fillStyle=Math.abs(x-435)<r()*60?'#ebcc93':r()>.4?'#506879':'#a8bbc3';
      g.fillRect(x,212+155*r(),r()*30,1+r()*2);
    }
    g.strokeStyle='#1e333b';branch(g,33,378,102,-1.47,8,r);
    for(let j=0;j<500;j++)circle(g,r()*635,r()*365,r()*1.8,'#f5f1dbb0');
  }else if(kind==='gallery'){
    g.fillStyle='#233341';g.fillRect(0,0,635,365);
    g.strokeStyle='#d6bb8299';g.lineWidth=1.3;
    for(let i=0;i<9;i++){
      g.beginPath();g.ellipse(334,195,125+i*30,70+i*17,-.52,0,Math.PI*2);g.stroke();
    }
    circle(g,310,170,94,'#eac583');circle(g,347,151,92,'#233341');
    for(let i=0;i<65;i++)circle(g,r()*635,r()*365,r()*1.5,'#efdfc6');
  }else if(kind==='film'){
    g.fillStyle='#332c29';g.fillRect(0,0,635,365);
    for(let x=6;x<635;x+=25)for(const y of [11,342]){g.fillStyle='#eadbc4';g.fillRect(x,y,14,10)}
    for(let j=0;j<2;j++){
      g.save();g.translate(12+312*j,37);g.beginPath();g.rect(0,0,299,290);g.clip();
      g.fillStyle=j?'#a95b3f':'#dd9a6e';g.fillRect(0,0,300,290);
      circle(g,j?116:175,j?164:119,41,'#ffe3ad');
      g.translate(0,-455);g.scale(.8,.82);mountains(g,r);g.restore();
    }
  }else{
    g.strokeStyle='#d1dec8';g.fillStyle='#d1dec8';g.lineWidth=3;
    for(let j=0;j<4;j++){
      g.save();g.translate(92+j*138,415);g.rotate(j*.21-.38);
      for(let y=0;y<358;y+=9){
        g.fillRect(0,-y,2,10);
        const len=62*Math.sin(Math.PI*y/373)**.55;
        for(const d of [-1,1]){
          g.beginPath();g.ellipse(d*len*.43,-y-11,len*.54,3.6,d*-.47,0,Math.PI*2);g.fill();
        }
      }
      g.restore();
    }
  }
  g.restore();
}

// Nine printed samples line up with the ends, quarters and centre of
// the actual pull-tab travel. The bright limb switches sides at full moon.
function moonScale(g){
  g.save();
  g.translate(408,674);g.scale(1,1.43);
  for(let i=0;i<=8;i++){
    const x=(i-4)*55.6,y=0,r=i%2?10:13;
    const a=i*Math.PI/4;
    circle(g,x,y,r,'#485057');
    g.beginPath();
    const d=i<=4?1:-1;
    for(let j=0;j<=40;j++){
      const u=Math.PI*j/40;
      g.lineTo(x+d*r*Math.sin(u),y-r*Math.cos(u));
    }
    for(let j=40;j>=0;j--){
      const u=Math.PI*j/40;
      g.lineTo(x+d*r*Math.cos(a)*Math.sin(u),y-r*Math.cos(u));
    }
    g.closePath();g.fillStyle='#edc786';g.fill();
    g.strokeStyle='#7a674c';g.lineWidth=1.6;
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke();
    g.beginPath();g.moveTo(x,y+18);g.lineTo(x,y+25);g.stroke();
  }
  g.restore();
}

export const rowTop=275,rowHeight=104;
export function makePrint(index,side){
  const ch=chapters[index],{g,r}=paper(348+index*13+side);
  if(!index&&!side){
    mountains(g,r);
    g.textAlign='center';
    type(g,'枯　枝',396,238,47);
    type(g,'BareBranches',389,344,84,ink,serif,true);
    line(g,367,404,59,ochre);
    type(g,'摄 影 与 纸 艺 习 作',395,473,25,muted);
    type(g,'An Artist’s Book',395,520,24,muted,serif,true);
    circle(g,627,657,35,'#be7249');
  }else if(!index){
    type(g,'目 录',100,159,58);type(g,'Contents',273,157,38,ochre,serif,true);
    line(g,100,215,620);
    chapters.slice(1).forEach((entry,i)=>{
      const y=rowTop+rowHeight*i;
      type(g,num(i+1),103,y+53,25,ochre,serif,true);
      type(g,entry.title,175,y+54,36);
      type(g,entry.en,176,y+84,21,muted,serif,true);
      g.textAlign='right';type(g,num(i*2+3),714,y+59,25,muted,serif);g.textAlign='left';
      if(i<4)line(g,102,y+102,615,'#8d826142');
    });
    type(g,'概 念 样 章',101,865,18,muted);
  }else if(!side){
    type(g,num(index),78,101,34,ochre,serif,true);line(g,143,91,49);
    if(ch.technique)type(g,ch.technique,211,99,21,muted);
    type(g,ch.title,75,194,59);type(g,ch.en,77,244,32,ch.accent,serif,true);
    landscape(g,ch.id,r);
    ch.lines.forEach((txt,i)=>type(g,txt,80,732+i*45,30));
  }else if(ch.world){
    g.textAlign='center';
    if(ch.type==='circle'){
      type(g,'转动纸盘',160,757,24,muted);
      type(g,'轻触纸景',654,757,24,muted);
    }else if(ch.type==='gallery'){
      moonScale(g);
      type(g,'滑动看月相　·　轻触纸景进入',406,841,24,muted);
    }else if(ch.world==='photo'){
      type(g,'拖动纸签　·　轻触纸景进入雨幕',406,841,24,muted);
    }else type(g,'拖动纸签　·　轻触纸景进入',406,841,24,muted);
  }else{
    g.textAlign='center';type(g,'枯　枝',404,639,47);
    type(g,publication.contact,405,766,26,muted);
  }
  if(index){
    g.textAlign=side?'right':'left';
    type(g,num(2*index+side+1),side?721:76,874,23,muted,serif);
  }
  return finish(g,r,side);
}
export function rowFromUV(v){
  const i=Math.floor(((1-v)*H-rowTop)/rowHeight);
  return i>=0&&i<chapters.length-1?i+1:null;
}
