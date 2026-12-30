import {blossoms} from './blossoms.js';
import {trimRangefinder} from './rangefinder.js';
import * as T from 'three';

// Dark trees and narrow, bright openings reflected by the metal and coated glass.
function reflections(){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
  const g=canvas.getContext('2d'),sky=g.createLinearGradient(0,0,0,256);
  for(const [y,c] of [[0,'#b7cfdf'],[.29,'#fff4de'],[.42,'#665743'],[.53,'#19130d'],[.63,'#a46a47'],[1,'#513c2a']])sky.addColorStop(y,c);
  g.fillStyle=sky;g.fillRect(0,0,512,256);
  for(const x of [8,49,65,98,170,203,256,282,322,371,408,436,475]){
    g.fillStyle='#17150f';g.fillRect(x,40+x%41,11+x%23,94);
    g.fillStyle='#fff5de';g.fillRect(x-7,65+x%33,5,43);
  }
  const env=new T.CanvasTexture(canvas);env.colorSpace=T.SRGBColorSpace;
  env.mapping=T.EquirectangularReflectionMapping;return env;
}

export function finishStudio(studio){
  const env=reflections();
  const body=new T.Group();
  body.position.set(-1.0348,.002,-.83873);body.rotation.y=1.06;studio.add(body);
  const cameraParts=[];
  studio.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material,name=m.name;
    if(name.includes('Quarter cut')){
      m.color.setRGB(1.02,.95,.94);m.roughness=.94;
      m.normalScale.set(.45,.45);m.map.anisotropy=4;
    }
    if(name.startsWith('Laurel')){
      m.color.multiply(new T.Color(1.06,1,.49));m.side=T.DoubleSide;
      m.emissive.copy(m.color);m.emissiveIntensity=.18;
    }
    if(name.startsWith('Ivory silk')){
      m.color.multiplyScalar(1.29);m.emissive.set(0xffdeb0);m.emissiveIntensity=.18;m.side=T.DoubleSide;
    }
    if(o.name.startsWith('white_cosmos')&&!/Orchard|Beyond/.test(name)){
      // Pull only the near spray away from the left page when the book opens.
      o.updateWorldMatrix(true,false);
      const inverse=o.matrixWorld.clone().invert();
      const pos=o.geometry.attributes.position,point=new T.Vector3();
      for(let i=0;i<pos.count;i++){
        point.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
        if(point.z<1.45||point.x>.35)continue;
        point.x-=.16;point.applyMatrix4(inverse);pos.setXYZ(i,point.x,point.y,point.z);
      }
      o.geometry.computeBoundingSphere();
    }
    if(!o.name.startsWith('rangefinder'))return;
    if(!/saddle|bridle/.test(name))cameraParts.push(o);
    m.envMap=env;m.envMapIntensity=1.1;
    if(name.includes('nickel')){
      m.color.set('#cfc4b4');m.roughness=.145;m.metalness=.93;m.envMapIntensity=2.35;
    }else if(name.includes('aluminium')){
      m.color.set('#251e1a');m.metalness=.85;m.roughness=.26;
    }else if(name.includes('cladding')){
      m.bumpMap=m.map;m.bumpScale=.003;m.color.set('#aea398');
    }else if(name.includes('lens glass')||name.includes('optical reflection')){
      m.roughness=.085;m.color.set('#24171a');m.metalness=.68;m.envMapIntensity=1.8;
    }
  });
  for(const o of cameraParts)body.attach(o);
  blossoms(studio);
  trimRangefinder(body,env);
  body.rotation.order='YXZ';body.rotation.y=.89;body.rotation.x=-.18;
  body.position.x+=.023;body.position.z+=.158;
  return foreEdgeFlowers(studio);
}

// Loose flowers ahead of the book travel with the fore-edge as the folio
// slides clear of the camera. The orchard and the rooted sprays stay put.
function foreEdgeFlowers(studio){
  const moving=[],hiddenBud=new T.Vector3(.286,.049,.609);
  studio.traverse(o=>{
    if(!o.isMesh||!/^Ivory silk|^Ochre pollen|^Golden anthers/.test(o.material.name))return;
    o.updateWorldMatrix(true,false);
    const inv=o.matrixWorld.clone().invert(),point=new T.Vector3();
    const offset=new T.Vector3(1,0,0).applyMatrix3(new T.Matrix3().setFromMatrix4(inv));
    const pos=o.geometry.attributes.position,vertices=[];
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
      // One small flower in the source model is under the closed book.
      // Place it beside the other loose blossom, clear of the open title page.
      if(point.distanceToSquared(hiddenBud)<.012){
        point.x-=.71;point.z-=.09;point.applyMatrix4(inv);
        pos.setXYZ(i,point.x,point.y,point.z);
      }else if(point.x>3.2&&point.z>-1.55)vertices.push(i);
    }
    pos.needsUpdate=true;o.geometry.computeBoundingSphere();
    if(vertices.length)moving.push({mesh:o,pos,vertices,offset,base:pos.array.slice()});
  });
  let last=0;
  return slide=>{
    const push=Math.max(0,slide-.13);
    if(last===push)return;
    last=push;
    for(const {mesh,pos,vertices,offset,base} of moving){
      for(const i of vertices)pos.setXYZ(i,base[i*3]+offset.x*push,base[i*3+1]+offset.y*push,base[i*3+2]+offset.z*push);
      pos.needsUpdate=true;mesh.geometry.computeBoundingSphere();
    }
  };
}
