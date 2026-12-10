import * as T from 'three';

const TAU=Math.PI*2,R=1.33,SLOTS=14,track=1.075,windowW=.36,windowH=.292;

function rounded(x,y,w,h,r){
  const p=new T.Shape();p.moveTo(x+r,y);p.lineTo(x+w-r,y);p.quadraticCurveTo(x+w,y,x+w,y+r);
  p.lineTo(x+w,y+h-r);p.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  p.lineTo(x+r,y+h);p.quadraticCurveTo(x,y+h,x,y+h-r);p.lineTo(x,y+r);p.quadraticCurveTo(x,y,x+r,y);
  return p;
}
function circHole(shape,x,y,r){const p=new T.Path();p.absarc(x,y,r,0,TAU,true);shape.holes.push(p)}
function rotatedHole(shape,outline,a,x,y){
  const p=new T.Path(),points=outline.getPoints(4);
  for(const [i,point] of points.entries()){
    const px=x+point.x*Math.cos(a)-point.y*Math.sin(a),py=y+point.x*Math.sin(a)+point.y*Math.cos(a);
    if(i)p.lineTo(px,py);else p.moveTo(px,py);
  }
  p.closePath();shape.holes.push(p);
}
function cardStock(){
  const c=document.createElement('canvas');c.width=c.height=768;
  const g=c.getContext('2d'),img=g.createImageData(768,768);
  let seed=114;const rnd=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  for(let y=0;y<768;y++)for(let x=0;x<768;x++){
    const i=(x+y*768)*4,age=Math.pow(Math.min(1,Math.hypot(x-384,y-384)/382),7);
    const n=8*(rnd()-.5)+2*Math.sin(x*.039+y*.017);
    img.data[i]=241+n-age*19;img.data[i+1]=222+n-age*26;img.data[i+2]=162+n-age*24;img.data[i+3]=255;
  }
  g.putImageData(img,0,0);g.translate(384,384);
  for(let i=0;i<7;i++){g.save();g.rotate(i*TAU/7);g.fillStyle='#3a3027';g.font='bold 18px Georgia';g.textAlign='center';g.fillText(String(i+1),0,-208);g.restore()}
  g.fillStyle='#544832';g.textAlign='center';g.font='italic 37px Georgia';g.fillText('BareBranches',0,-67);
  g.font='14px Georgia';g.fillText('COLOR  TRANSPARENCIES',0,94);
  g.font='21px Georgia';g.fillText('↻',112,12);
  for(let i=0;i<55;i++){let x=rnd()*510-255,y=rnd()*510-255;g.strokeStyle='rgba(86,65,35,.17)';g.lineWidth=.7;g.beginPath();g.moveTo(x,y);g.lineTo(x+2+rnd()*8,y-rnd()*5);g.stroke()}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
export function buildDisc(pairs,clip){
  const root=new T.Group(),shape=new T.Shape();shape.absarc(0,0,R,0,TAU,false);circHole(shape,0,0,.070);
  const slot=rounded(-windowW/2,-windowH/2,windowW,windowH,.040);
  const notch=rounded(-.022,-.055,.044,.11,.006);
  const windows=[];
  for(let i=0;i<SLOTS;i++){
    const a=Math.PI-i*TAU/SLOTS,x=track*Math.cos(a),y=track*Math.sin(a),roll=a-Math.PI;
    rotatedHole(shape,slot,roll,x,y);
    if(i%2===0){const q=a+Math.PI/SLOTS;rotatedHole(shape,notch,q-Math.PI/2,1.244*Math.cos(q),1.244*Math.sin(q))}
    const geo=new T.PlaneGeometry(windowW+.008,windowH+.008),m=new T.MeshBasicMaterial({clippingPlanes:[clip]});
    const pane=new T.Mesh(geo,m);pane.rotation.z=roll;pane.position.set(x,y,-.019);root.add(pane);windows.push(pane);
  }
  const geo=new T.ExtrudeGeometry(shape,{depth:.034,bevelEnabled:false,curveSegments:64}),pos=geo.attributes.position,uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,pos.getX(i)/(R*2)+.5,pos.getY(i)/(R*2)+.5);
  const stock=new T.MeshStandardMaterial({map:cardStock(),roughness:.87,clippingPlanes:[clip]});
  const edge=new T.MeshStandardMaterial({color:0xb59a60,roughness:.93,clippingPlanes:[clip]});root.add(new T.Mesh(geo,[stock,edge]));
  function setPairs(items){items.forEach((pair,i)=>{for(const [side,t] of pair.entries()){
    const pane=windows[(2*i+side*7)%14];pane.material.map=t;pane.material.needsUpdate=true;
  }})}setPairs(pairs);return {root,setPairs};
}
