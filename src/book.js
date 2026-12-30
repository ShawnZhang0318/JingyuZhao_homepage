import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {calibration as c} from './calibration.js';
import {chapters,publication} from './content.js';
import {makePrint,flyleafPrint} from './print.js';
import {paperStock} from './paper-stock.js';
import {assemblePaper,flatPrint} from './paper.js';

const W=c.bookWidth,D=c.bookDepth,PW=W-.035,PD=D-.06;
const smooth=t=>t*t*(3-2*t);
const phase=(t,a,b)=>smooth(T.MathUtils.clamp((t-a)/(b-a),0,1));
const columns=48,rows=14;
function jacketMaterial(texture,projector){
  const m=new T.MeshStandardMaterial({map:texture,roughness:.82,metalness:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  m.onBeforeCompile=shader=>{
    shader.uniforms.jacketProjector={value:projector};
    shader.vertexShader='uniform mat4 jacketProjector; varying vec4 sourcePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsourcePoint=jacketProjector*vec4(position.x,.1705,position.z,1.0);');
    shader.fragmentShader='varying vec4 sourcePoint;\n'+shader.fragmentShader.replace('#include <map_fragment>','diffuseColor*=texture2D(map,sourcePoint.xy/sourcePoint.w*.5+.5);').replace('#include <opaque_fragment>','outgoingLight=diffuseColor.rgb*vec3(1.02,1.,.99)+reflectedLight.indirectSpecular;\n#include <opaque_fragment>');
  };
  return m;
}
function pageGrid(){
  const geo=new T.PlaneGeometry(PW,PD,columns,rows);geo.rotateX(-Math.PI/2);return geo;
}
function stackTexture(){
  // Uneven gatherings and fine cut lines stay readable on a very narrow edge.
  const can=document.createElement('canvas');can.width=512;can.height=128;const g=can.getContext('2d');
  const base=g.createLinearGradient(0,0,0,128);
  for(const [y,c] of [[0,'#ad8462'],[.1,'#eed8b1'],[.44,'#ffedca'],[.85,'#f8e7c4'],[1,'#bb9771']])base.addColorStop(y,c);
  g.fillStyle=base;g.fillRect(0,0,512,128);
  for(let i=1;i<128;i+=2){
    g.fillStyle=i%18===1?'#693e2460':'#73472220';
    g.fillRect(0,i,512,i%18===1?2:1);
    g.fillStyle='#fff5cd77';g.fillRect((i*139)%320,i+1,182,1);
  }
  const tex=new T.CanvasTexture(can);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;return tex;
}
export async function createBook(scene,tex,projector,daylight){
  const root=new T.Group();scene.add(root);
  const binding=await new GLTFLoader().loadAsync(publication.binding);
  root.add(binding.scene);
  const hinge=new T.Group();hinge.position.y=.158;root.add(hinge);
  const spine=binding.scene.getObjectByName('Spine');
  const front=binding.scene.getObjectByName('BoardFront');
  if(!front)throw new Error('精装书缺少 BoardFront 节点');
  root.updateMatrixWorld(true);hinge.attach(front);
  binding.scene.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true}});
  front.castShadow=front.receiveShadow=true;
  const coverGeo=new T.PlaneGeometry(W,D);coverGeo.rotateX(-Math.PI/2);coverGeo.translate(W/2,0,0);
  const cover=new T.Mesh(coverGeo,jacketMaterial(tex,projector));cover.receiveShadow=true;hinge.add(cover);cover.position.y=.0125;
  // Matte uncoated stock retains detail in sunlight as the sheet faces the sun.
  const exposure={value:1};
  const lift={value:1};
  function sheetMat(map,shadow){
    const sheet=paperStock(new T.MeshStandardMaterial({map,roughness:.96}),{exposure,lift:shadow});
    daylight.lightSheet(sheet);
    return sheet;
  }
  const cache=new Map();
  function printed(i,side){const key=i*2+side;if(!cache.has(key))cache.set(key,makePrint(i,side));return cache.get(key)}
  const lining=flyleafPrint(),blank=sheetMat(lining);
  const paste=new T.Mesh(new T.PlaneGeometry(PW,PD),blank);paste.geometry.rotateX(Math.PI/2);paste.geometry.rotateY(Math.PI);paste.position.set(W/2,-.0124,0);paste.receiveShadow=true;hinge.add(paste);
  const left=new T.Mesh(pageGrid(),sheetMat(printed(0,0))),right=new T.Mesh(pageGrid(),sheetMat(printed(0,1),lift));
  const turning=new T.Mesh(pageGrid(),sheetMat(printed(0,1))),backMat=sheetMat(printed(1,0));backMat.side=T.BackSide;
  const backGeom=pageGrid(),uv=backGeom.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i));
  const back=new T.Mesh(backGeom,backMat);
  for(const m of [left,right,turning,back]){m.receiveShadow=true;m.castShadow=true;root.add(m)}
  // Three separately bound endpapers follow the heavier board. Only the
  // last verso carries the title, so it can settle into the first spread.
  const fly=Array.from({length:3},(_,i)=>{
    const front=new T.Mesh(pageGrid(),blank);
    const back=new T.Mesh(backGeom.clone(),sheetMat(i===2?printed(0,0):lining));
    back.material.side=T.BackSide;
    for(const face of [front,back]){face.castShadow=face.receiveShadow=true;root.add(face)}
    return {front,back};
  });
  const edgeTex=stackTexture(),edgeMat=new T.MeshStandardMaterial({map:edgeTex,roughness:.94});
  edgeMat.emissiveMap=edgeTex;edgeMat.emissive.set(0xffedcf);edgeMat.emissiveIntensity=.32;
  function stack(sign){let m=new T.Mesh(new T.BoxGeometry(PW,.1,PD,columns,1,1),edgeMat);m.position.x=sign*(PW/2+.008);m.castShadow=m.receiveShadow=true;root.add(m);return m}
  const piles=[stack(-1),stack(1)];
  let index=0,opened=0,paper=null,fold=0,dial=0;
  function height(i,side){return .034+.105*(side?1-i/(chapters.length-1):i/(chapters.length-1))}
  // Integrate the tangent along each strip instead of rotating all vertices
  // about the spine. This keeps the arc length of the paper constant. The
  // wind reaches the loose bottom corner first, with a curl trailing the fold.
  function shape(mesh,side,h,angle=0,toH=h,verso=false,wind=0){
    const geo=mesh.geometry,pos=geo.attributes.position;
    const f=angle/Math.PI,amp=Math.sin(angle),level=T.MathUtils.lerp(h,toH,smooth(f));
    const sign=side?1:-1,ds=PW/columns;
    for(let row=0;row<=rows;row++){
      const v=row/rows,corner=v*v;
      const ordinary=mesh===turning||mesh===back;
      const twist=ordinary?(.5-v)*.73-.51*Math.sin(Math.PI*v)*amp:(corner-.35)*(.31+wind*.08);
      // Keep an arch at the apex. The bound edge leads the free corner as
      // the outer half rolls over, then relaxes onto the receiving stack.
      const bend=1.18*Math.cos(angle)+2.12*amp*amp;
      let x=0,y=0;
      for(let col=0;col<=columns;col++){
        const u=col/columns;
        if(col){
          const s=(col-.5)/columns;
          // A page being turned is picked up at its edge. The inner part
          // trails it on the way up and settles first on the other side.
          const lag=ordinary?bend*(s-.5)+twist*s:
            1.4*(.49-s)+twist*s+.23*Math.sin(s*4.3-f*5.1+wind);
          const tangent=angle+amp*lag;
          x+=ds*Math.cos(tangent);y+=ds*Math.sin(tangent);
        }
        const profile=rest(u,level,opened);
        const j=row*(columns+1)+(side?col:columns-col);
        const tail=phase(f,.68,.86)*(1-phase(f,.86,1));
        const flutter=ordinary?0:amp*u*u*(.075*Math.sin(7*v+9*f+wind)+.12*corner)
          +tail*u*u*u*(.10+.09*Math.sin(v*5-f*24+wind));
        pos.setXYZ(j,sign*(.005*Math.cos(angle)+x),profile+y+flutter-(verso?.0006*Math.cos(angle):0),
          (v-.5)*PD+amp*.044*u*u*(v-.35));
      }
    }
    pos.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere();
  }
  function rest(s,h,t){
    // Flat stock under the moving hinges, with a short rounded shoulder at
    // the spine. Both the printed surface and the paper block use this profile.
    const arch=.01+.057*Math.sin(Math.PI*Math.min(1,s/.155))*(1-s/.19)
      +.015*phase(s,.919,1);
    return h+phase(t,0,.65)*((.082-h)*Math.exp(-s*25)+arch);
  }
  const maps=(mesh,i,side)=>{const tex=printed(i,side);if(mesh.material.map!==tex){mesh.material.map=tex;mesh.material.needsUpdate=true}};
  function pilesAt(i,rightIndex=i){
    piles.forEach((p,side)=>{
      const pos=p.geometry.attributes.position;
      for(let j=0;j<pos.count;j++){
        const u=.5+(side?1:-1)*pos.getX(j)/PW;
        const top=rest(Math.max(0,u),height(side?rightIndex:i,side),opened)-.002;
        pos.setY(j,pos.getY(j)>.022?top:.022);
      }
      pos.needsUpdate=true;p.geometry.computeVertexNormals();p.geometry.computeBoundingSphere();
    });
  }
  function stopTurn(){turning.visible=back.visible=false;shape(left,0,height(index,0));shape(right,1,height(index,1));maps(left,index,0);maps(right,index,1);pilesAt(index)}
  const slides=new Map(),ready=new Map(),pending=new Map(),flat=new Map();
  // Construct one layer per idle callback. If the reader jumps straight to
  // an unprepared chapter, resume the same iterator without duplicating work.
  function theatre(i,immediate){
    if(ready.has(i))return ready.get(i);
    if(!pending.has(i))pending.set(i,assemblePaper(chapters[i]));
    const task=pending.get(i);
    let result=task.next();
    while(immediate&&!result.done)result=task.next();
    if(!result.done)return null;
    pending.delete(i);ready.set(i,result.value);
    return result.value;
  }
  function foldedMap(i){
    const base=printed(i,1);
    if(!chapters[i].world)return base;
    const slide=i===index?paper.slide:slides.get(i)??.12;
    const value=chapters[i].type==='circle'?dial:slide;
    const entry=flat.get(i);
    if(entry?.value===value)return entry.texture;
    entry?.texture.dispose();
    const texture=flatPrint(chapters[i].type,base,PW,PD,dial,slide);
    flat.set(i,{value,texture});return texture;
  }
  function* prepareAdjacent(renderer,camera,compile){
    for(const i of [index+1,index-1]){
      if(i<=0||!chapters[i]||ready.has(i))continue;
      let item;
      while(!(item=theatre(i,false)))yield;
      compile(item.root,camera);yield;
      const maps=new Set();
      item.root.traverse(o=>{
        for(const m of [].concat(o.material||[])){
          if(m.map)maps.add(m.map);
          if(m.aoMap)maps.add(m.aoMap);
        }
      });
      for(const map of maps){renderer.initTexture(map);yield}
      renderer.initTexture(printed(i,0));yield;
      renderer.initTexture(printed(i,1));yield;
      renderer.initTexture(foldedMap(i));yield;
    }
  }
  function change(i){
    if(paper?.slider)slides.set(index,paper.slide);
    paper?.root.removeFromParent();
    index=i;paper=theatre(i,true);root.add(paper.root);
    paper.root.position.y=height(i,1)+.0105;
    fold=0;lift.value=i?0:1;paper.setFold(0);paper.setDial(dial);
    if(slides.has(i))paper.setSlide(slides.get(i));
    stopTurn();turning.material.map=printed(0,1);
    // Keep only this spread and immediate neighbours resident.
    for(const [key,item] of ready){
      if(Math.abs(key-i)<=1)continue;
      item.dispose();ready.delete(key);
      flat.get(key)?.texture.dispose();flat.delete(key);
    }
    for(const key of pending.keys())if(Math.abs(key-i)>1)pending.delete(key);
  }
  function open(t){
    opened=t;
    exposure.value=2.85/(2.85+6.08*(1-phase(t,0,.83)));
    const board=phase(t,0,.69);
    hinge.rotation.z=Math.PI*board;
    hinge.position.y=T.MathUtils.lerp(.158,.013,phase(t,.28,.68));
    spine.scale.y=1-.57*phase(t,.15,.66);
    piles[0].visible=board>.999;
    left.visible=t===1;
    pilesAt(index);
    shape(right,1,height(index,1));
    shape(left,0,height(index,0));
    for(let i=0;i<fly.length;i++){
      const leaf=fly[i],f=phase(t,.09+.067*i,.78+.11*i);
      // At zero the thin leaves lie under the opaque cover. Drawing them once
      // here also primes the reverse-side shader before the first click.
      leaf.front.visible=leaf.back.visible=t<1;
      if(!leaf.front.visible)continue;
      const from=height(0,1)+.002*(3-i),to=height(0,0)-.002*(2-i);
      shape(leaf.front,1,from,Math.PI*f,to,false,i*.55);
      shape(leaf.back,1,from,Math.PI*f,to,true,i*.55);
    }
  }
  function turn(a,b,t){
    const forward=b>a,low=forward?a:b,high=forward?b:a,f=forward?t:1-t;
    paper.root.visible=false;lift.value=1;
    maps(left,low,0);right.material.map=foldedMap(high);turning.material.map=foldedMap(low);maps(back,high,0);
    shape(left,0,height(low,0));shape(right,1,height(high,1));pilesAt(low,high);
    turning.visible=back.visible=true;
    shape(turning,1,height(low,1)+.003,Math.PI*f,height(high,0)+.003);
    shape(back,1,height(low,1)+.003,Math.PI*f,height(high,0)+.003,true);
  }
  change(0);open(0);
  return {root,cover,right,left,hinge,open,turn,change,prepareAdjacent,get index(){return index},get paper(){return paper},
    fold(t){fold=t;paper.setFold(t);lift.value=phase(t,.15,.57)},get folded(){return fold},dial(t){dial=t;paper.setDial(t)},get angle(){return dial},
    portal(){return paper.root.localToWorld(paper.portal.clone())},width:W,depth:D};
}
