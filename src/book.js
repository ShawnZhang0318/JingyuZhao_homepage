import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {calibration as c} from './calibration.js';
import {chapters,publication} from './content.js';
import {makePrint} from './print.js';
import {createPaper} from './paper.js';

const W=c.bookWidth,D=c.bookDepth,PW=W-.035,PD=D-.06;
const smooth=t=>t*t*(3-2*t);
function jacketMaterial(texture,projector){
  const m=new T.MeshStandardMaterial({map:texture,roughness:.82,metalness:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const match={value:0};m.userData.match=match;
  m.onBeforeCompile=shader=>{
    shader.uniforms.jacketProjector={value:projector};shader.uniforms.jacketLight=match;
    shader.vertexShader='uniform mat4 jacketProjector; varying vec4 sourcePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsourcePoint=jacketProjector*vec4(position.x,.1705,position.z,1.0);');
    shader.fragmentShader='varying vec4 sourcePoint; uniform float jacketLight;\n'+shader.fragmentShader.replace('#include <map_fragment>','diffuseColor*=texture2D(map,sourcePoint.xy/sourcePoint.w*.5+.5);').replace('#include <opaque_fragment>','outgoingLight=mix(diffuseColor.rgb,outgoingLight,jacketLight*.78);\n#include <opaque_fragment>');
  };
  return m;
}
function pageGrid(){
  const geo=new T.PlaneGeometry(PW,PD,44,8);geo.rotateX(-Math.PI/2);return geo;
}
function stackTexture(){
  const can=document.createElement('canvas');can.width=256;can.height=256;const g=can.getContext('2d');
  g.fillStyle='#cfbea2';g.fillRect(0,0,256,256);
  for(let i=0;i<256;i+=3){g.fillStyle=i%4?'#ded1b9':'#b6a386';g.fillRect(0,i,256,1)}
  const tex=new T.CanvasTexture(can);tex.colorSpace=T.SRGBColorSpace;return tex;
}
export async function createBook(scene,tex,projector){
  const root=new T.Group();scene.add(root);
  const binding=await new GLTFLoader().loadAsync(publication.binding);
  root.add(binding.scene);
  const hinge=new T.Group();hinge.position.y=.158;root.add(hinge);
  const front=binding.scene.getObjectByName('BoardFront');
  if(!front)throw new Error('精装书缺少 BoardFront 节点');
  root.updateMatrixWorld(true);hinge.attach(front);
  binding.scene.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true}});
  front.castShadow=front.receiveShadow=true;
  const coverGeo=new T.PlaneGeometry(W,D);coverGeo.rotateX(-Math.PI/2);coverGeo.translate(W/2,0,0);
  const cover=new T.Mesh(coverGeo,jacketMaterial(tex,projector));cover.receiveShadow=true;hinge.add(cover);cover.position.y=.0125;
  const sheetMat=map=>new T.MeshStandardMaterial({map,roughness:.94,metalness:0});
  const cache=new Map();
  function printed(i,side){const key=i*2+side;if(!cache.has(key))cache.set(key,makePrint(i,side));return cache.get(key)}
  const paste=new T.Mesh(new T.PlaneGeometry(PW,PD),sheetMat(printed(0,0)));paste.geometry.rotateX(Math.PI/2);paste.geometry.rotateY(Math.PI);paste.position.set(W/2,-.0124,0);paste.receiveShadow=true;hinge.add(paste);
  const left=new T.Mesh(pageGrid(),sheetMat(printed(0,0))),right=new T.Mesh(pageGrid(),sheetMat(printed(0,1)));
  const turning=new T.Mesh(pageGrid(),sheetMat(printed(0,1))),backMat=sheetMat(printed(1,0));backMat.side=T.BackSide;
  const backGeom=pageGrid(),uv=backGeom.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i));
  const back=new T.Mesh(backGeom,backMat);
  for(const m of [left,right,turning,back]){m.receiveShadow=true;m.castShadow=true;root.add(m)}
  const edgeTex=stackTexture(),edgeMat=sheetMat(edgeTex);
  function stack(sign){let m=new T.Mesh(new T.BoxGeometry(PW,.1,PD),edgeMat);m.position.x=sign*(PW/2+.008);m.castShadow=m.receiveShadow=true;root.add(m);return m}
  const piles=[stack(-1),stack(1)];
  let index=0,opened=0,paper=null,fold=0,dial=0;
  function height(i,side){return .034+.105*(side?1-i/(chapters.length-1):i/(chapters.length-1))}
  function shape(mesh,side,h,angle=0,toH=h,moving=false){
    const geo=mesh.geometry,uv=geo.attributes.uv,pos=geo.attributes.position;
    const progress=angle/Math.PI,amp=Math.sin(angle);
    for(let j=0;j<pos.count;j++){
      const u=uv.getX(j),v=uv.getY(j),s=moving?mesh===back?1-u:u:side?u:1-u;
      const sign=side?1:-1;
      const phi=angle+amp*(.65*(1-s)-.08+.075*(v-.5));
      const curve=.014*Math.sin(Math.PI*s)+.020*Math.exp(-12*s);
      const x=sign*(.009+PW*s)*Math.cos(phi), y=T.MathUtils.lerp(h,toH,smooth(progress))+curve+PW*s*Math.sin(phi);
      pos.setXYZ(j,x,y+(mesh===back?-.001*Math.cos(angle):0),(.5-v)*PD+amp*.04*s*s*(v-.5));
    }
    pos.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere();
  }
  const maps=(mesh,i,side)=>{const tex=printed(i,side);if(mesh.material.map!==tex){mesh.material.map=tex;mesh.material.needsUpdate=true}};
  function pilesAt(i){piles.forEach((p,s)=>{const h=height(i,s)-.023;p.scale.y=h/.1;p.position.y=.022+h/2})}
  function stopTurn(){turning.visible=back.visible=false;shape(left,0,height(index,0));shape(right,1,height(index,1));maps(left,index,0);maps(right,index,1);pilesAt(index)}
  function change(i){
    index=i;if(paper){root.remove(paper.root);paper.dispose()}paper=createPaper(chapters[i]);root.add(paper.root);paper.root.position.y=height(i,1)+.027;fold=0;paper.setFold(0);paper.setDial(dial);stopTurn();
  }
  function open(t){
    opened=t;hinge.rotation.z=Math.PI*t;hinge.position.y=T.MathUtils.lerp(.158,.013,smooth(t));
    left.visible=piles[0].visible=t>.965;
  }
  function turn(a,b,t){
    const forward=b>a,low=forward?a:b,high=forward?b:a,f=forward?t:1-t;
    maps(left,low,0);maps(right,high,1);maps(turning,low,1);maps(back,high,0);
    shape(left,0,height(low,0));shape(right,1,height(high,1));pilesAt(T.MathUtils.lerp(low,high,f));
    turning.visible=back.visible=true;
    shape(turning,1,height(low,1)+.003,Math.PI*f,height(high,0)+.003,true);
    shape(back,1,height(low,1)+.003,Math.PI*f,height(high,0)+.003,true);
  }
  change(0);open(0);
  return {root,cover,right,left,hinge,open,turn,change,get index(){return index},get paper(){return paper},
    fold(t){fold=t;paper.root.visible=t>.001&&opened>.96;paper.setFold(t)},get folded(){return fold},dial(t){dial=t;paper.setDial(t)},get angle(){return dial},
    portal(){return paper.root.localToWorld(paper.portal.clone())},width:W,depth:D};
}
