import * as T from 'three';
import {publication, chapters} from './content.js';
const W=800,H=940,ink='#292d28', muted='#655e50';
const serif='Georgia,"Times New Roman","SimSun",serif', song='"SimSun","Songti SC",serif';
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
function label(c,s,x,y,size=17,col=muted,font='Arial'){c.fillStyle=col;c.font=size+'px '+font;c.fillText(s,x,y)}
function rule(c,x,y,w){c.fillStyle='#988d76';c.fillRect(x,y,w,1.5)}
function branch(c,x,y,len,angle,depth,random){
  if(depth<1)return;
  const bend=(random()-.48)*.32,nx=x+Math.cos(angle+bend)*len,ny=y+Math.sin(angle+bend)*len;
  c.strokeStyle=depth>2?'#353c33':'#606450';c.lineWidth=.55+depth*depth*.20;
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+Math.cos(angle)*len*.63,y+Math.sin(angle)*len*.63,nx,ny);c.stroke();
  branch(c,nx,ny,len*(.65+random()*.13),angle+bend+(random()-.45)*.62,depth-1,random);
  branch(c,nx,ny,len*(.49+random()*.22),angle+bend+(random()>.5?1:-1)*(.39+random()*.56),depth-1,random);
}
function etching(c,kind){
  const r=rng(kind.length*17);
  c.save();c.beginPath();c.rect(68,465,664,254);c.clip();c.fillStyle=kind==='river'?'#a4aca0':'#d3c9b2';c.fillRect(68,465,664,254);
  if(kind==='river'){
    c.fillStyle='#59655f';c.beginPath();c.moveTo(50,596);
    for(let x=50;x<760;x+=14){let y=572-r()*26;c.lineTo(x,y);c.lineTo(x+12,y)}c.lineTo(760,618);c.lineTo(50,618);c.fill();
    for(let i=0;i<1100;i++){let y=616+r()*120,x=60+r()*690;c.fillStyle=r()>.5?'#657168':'#bec2ad';c.fillRect(x,y,3+r()*37,.6+r()*2)}
    branch(c,90,722,83,-1.29,7,r);branch(c,705,718,89,-1.72,6,r);
  }else if(kind==='gallery'||kind==='film'){
    c.fillStyle='#655f50';c.fillRect(68,465,664,254);
    for(let i=0;i<7;i++){const x=80+i*58,y=482+i*12;c.strokeStyle=['#c7bba0','#a9977b','#e3dac0'][i%3];c.lineWidth=14-i;c.beginPath();c.moveTo(x,738);c.lineTo(x,600+i*6);c.bezierCurveTo(x,432+i*15,700-i*46,432+i*15,700-i*46,600+i*6);c.lineTo(700-i*46,738);c.stroke()}
    c.fillStyle='#ece2bb';c.beginPath();c.arc(422,596,25,0,7);c.fill();
  }else{for(let i=0;i<7;i++)branch(c,125+i*91,731,48+r()*50,-1.2-r()*.7,6,r)}
  for(let i=0;i<4600;i++){c.fillStyle=i%2?'rgba(44,43,35,.10)':'rgba(255,246,213,.16)';c.fillRect(65+r()*675,463+r()*260,1+r()*2,1)}
  c.restore();
}
export const rowTop=293,rowHeight=89;
export function makePrint(index,side) {
  const ch=chapters[index], c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),r=rng(351+side);
  g.fillStyle=side?'#e6dfc9':'#efe9da';g.fillRect(0,0,W,H);
  for(let i=0;i<16000;i++){g.fillStyle=i%2?'rgba(102,79,43,.045)':'rgba(255,255,246,.20)';g.fillRect(r()*W,r()*H,r()*2+1,1)}
  const sh=g.createLinearGradient(side?0:800,0,side?80:720,0);sh.addColorStop(0,'rgba(72,53,34,.25)');sh.addColorStop(.35,'rgba(72,53,34,.065)');sh.addColorStop(1,'rgba(72,53,34,0)');g.fillStyle=sh;g.fillRect(0,0,W,H);
  label(g,'BAREBRANCHES',65,81,20,ink);g.textAlign='right';label(g,index===0?'PREFACE':ch.stamp,734,81,16);g.textAlign='left';rule(g,65,103,670);
  if(index===0&&side){
    label(g,'目录',66,202,69,ink,song);label(g,'Contents',68,256,37,muted,serif);
    chapters.slice(1).forEach((entry,i)=>{const y=rowTop+i*rowHeight;rule(g,68,y,663);label(g,String(i+1).padStart(2,'0'),70,y+49,23);label(g,entry.title,131,y+53,38,ink,song);g.textAlign='right';label(g,entry.en,731,y+52,21,muted,serif);g.textAlign='left'});
  }else if(index===0){
    label(g,'序',62,250,126,ink,song);label(g,'About the Artist',67,331,61,ink,serif);
    publication.about.forEach((line,i)=>label(g,line,70,413+i*42,i?23:28,muted,song));
    branch(g,300,787,104,-1.29,8,r);branch(g,302,783,82,-2.0,6,r);
  }else if(!side){
    label(g,String(index).padStart(2,'0'),67,196,63,ch.accent,serif);
    label(g,ch.title,62,310,73,ink,song);label(g,ch.en,66,379,46,ch.accent,serif);
    etching(g,ch.id);label(g,index===5?'ENDPAPER':'FIG. '+String(index).padStart(2,'0')+'   /   '+ch.technique,68,753,16,muted,serif);
    ch.lines.forEach((line,i)=>label(g,line,68,807+i*35,25,ink,song));
  }else{
    label(g,ch.world?'PAPER STUDY':'COLOPHON',69,162,22,ch.accent);
    if(index===5){label(g,'枯枝',65,399,102,ink,song);label(g,publication.contact,68,765,33,muted,song)}
    else{label(g,ch.type==='circle'?'转动纸盘':'展开纸景',65,787,30,ink,song);label(g,'概念样章   /   点击立体机关进入',66,829,23,muted,song)}
  }
  rule(g,65,868,670);label(g,'BareBranches  ·  枯枝',66,905,17,muted,serif);g.textAlign='right';label(g,String(index*2+side+1).padStart(2,'0'),730,905,21,muted,serif);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
export function rowFromUV(v){const i=Math.floor(((1-v)*H-rowTop)/rowHeight);return i>=0&&i<chapters.length-1?i+1:null}
