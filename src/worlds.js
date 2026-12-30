import * as THREE from 'three';
import {film} from './film-viewer.js';
import { worldContent } from './world-content.js';
import './worlds.css';

const saved = {};
const V = (x,y,z) => new THREE.Vector3(x,y,z);
const standard = (color, metalness=0, roughness=.68) => new THREE.MeshStandardMaterial({color, metalness, roughness});
const flat = color => new THREE.MeshBasicMaterial({color});
const clamp = THREE.MathUtils.clamp;
const TAU = 2 * Math.PI;

function mesh(parent,geometry,material,x=0,y=0,z=0) {
  const object=new THREE.Mesh(geometry,material);
  object.position.set(x,y,z);
  parent.add(object);
  return object;
}
function block(parent,x,y,z,w,h,d,material) {
  return mesh(parent,new THREE.BoxGeometry(w,h,d),material,x,y,z);
}
function sphere(parent,x,y,z,r,material) {
  return mesh(parent,new THREE.SphereGeometry(r,32,20),material,x,y,z);
}
function rod(parent,a,b,r,mat,segments=10) {
  const delta=b.clone().sub(a);
  const o=mesh(parent,new THREE.CylinderGeometry(r,r,delta.length(),segments),mat);
  o.position.copy(a).lerp(b,.5);
  o.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());
  return o;
}
function ring(parent,x,y,z,r,tube,mat) {
  return mesh(parent,new THREE.TorusGeometry(r,tube,10,96),mat,x,y,z);
}
function randomSequence(seed) {
  return () => {
    seed=(1664525*seed+1013904223)>>>0;
    return seed/4294967296;
  };
}
function textureFromCanvas(width,height,draw) {
  const c = document.createElement('canvas');
  c.width=width; c.height=height;
  draw(c.getContext('2d'),width,height);
  const tex=new THREE.CanvasTexture(c);
  tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}
function light(scene,color,intensity,position,target) {
  const l=new THREE.DirectionalLight(color,intensity);
  l.position.copy(position);
  l.target.position.copy(target);
  scene.add(l,l.target);
}
function interiorLights(scene) {
  scene.add(new THREE.HemisphereLight(0xfaf3df,0x9d9987,1.5));
  light(scene,0xffe8c8,2.0,V(-4,7,4),V(0,1,0));
  light(scene,0xb7ccce,.7,V(5,3,-2),V(0,0,0));
  const env=textureFromCanvas(128,64,(ctx,w,h)=>{
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#c7c5b8');g.addColorStop(.44,'#898477');g.addColorStop(.52,'#4c4c44');g.addColorStop(1,'#736753');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#faf4db';ctx.fillRect(7,10,28,20);ctx.fillRect(84,16,12,13);
  });
  env.mapping=THREE.EquirectangularReflectionMapping;
  scene.environment=env;
  scene.environmentIntensity=.65;
}
function lightPool(parent,x,z,w,d,opacity=.32) {
  const tex=textureFromCanvas(96,96,(ctx)=>{
    const grad=ctx.createRadialGradient(48,48,0,48,48,48);
    grad.addColorStop(0,'#ffffff');grad.addColorStop(.46,'rgba(255,255,255,.6)');grad.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=grad;ctx.fillRect(0,0,96,96);
  });
  const p=mesh(parent,new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({map:tex,color:0xffdd98,transparent:true,opacity,depthWrite:false}),x,.004,z);
  p.rotation.x=-Math.PI/2;
}
function contactShadow(parent,x,z,w,d) {
  const tex=textureFromCanvas(64,64,(ctx)=>{
    const g=ctx.createRadialGradient(32,32,1,32,32,32);
    g.addColorStop(0,'rgba(0,0,0,.48)');g.addColorStop(.5,'rgba(0,0,0,.27)');g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  });
  const p=mesh(parent,new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}),x,.008,z);
  p.rotation.x=-Math.PI/2;
}
function inscription(parent,text,x,y,z,width,color='#514c40') {
  const tex=textureFromCanvas(1024,128,(ctx,w,h)=>{
    ctx.fillStyle=color; ctx.font='44px Georgia, serif';ctx.textBaseline='middle';
    ctx.fillText(text,4,h*.52);
  });
  return mesh(parent,new THREE.PlaneGeometry(width,width/8),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}),x,y,z);
}
function pickAt(ctx,targets,onPick) {
  const ray=new THREE.Raycaster();
  let start;
  const el=ctx.renderer.domElement;
  ctx.on(el,'pointerdown',e=>{ start=[e.clientX,e.clientY]; });
  ctx.on(el,'pointerup',e=>{
    if(!start || Math.hypot(e.clientX-start[0],e.clientY-start[1])>7) return;
    const rect=el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2),ctx.camera);
    const hit=ray.intersectObjects(targets,true)[0];
    if(!hit) return;
    let obj=hit.object;
    while(obj && !targets.includes(obj)) obj=obj.parent;
    if(obj) onPick(targets.indexOf(obj));
  });
}
function panel(ctx) {
  const root=document.createElement('section');root.className='world-panel';
  const description=document.createElement('div');description.className='world-caption';
  description.setAttribute('aria-live','polite');
  const title=document.createElement('strong'), medium=document.createElement('span');
  description.append(title,medium);
  const controls=document.createElement('div');controls.className='world-controls';
  root.append(description,controls);ctx.ui.append(root);
  return {
    describe(name,note='') {title.textContent=name;medium.textContent=note;},
    button(name,click) {
      const b=document.createElement('button');b.type='button';b.textContent=name;
      ctx.on(b,'click',click);controls.append(b);return b;
    },
    remove(){root.remove();},
  };
}
// Keeping independent eye and target makes a change of viewpoint feel like walking.
function viewpoints(ctx,first) {
  const eye=first[0].clone(), target=first[1].clone();
  let goal=first;
  const fit=(v,t) => {
    if(ctx.camera.aspect>=.86) return v;
    return t.clone().lerp(v,Math.min(1.62,.88/ctx.camera.aspect));
  };
  const apply=()=>{ctx.camera.position.copy(fit(eye,target));ctx.camera.lookAt(target);};
  apply();
  return {
    go(v){goal=v;},
    frame(dt){const t=1-Math.exp(-dt*3.2);eye.lerp(goal[0],t);target.lerp(goal[1],t);apply();},
  };
}
function tintedTexture(tex) {
  tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
}
function removeResources(scene) {
  const geos=new Set(),mats=new Set(),textures=new Set();
  scene.traverse(o=>{
    if(o.geometry) geos.add(o.geometry);
    if(o.material) for(const m of Array.isArray(o.material)?o.material:[o.material]){
      mats.add(m);
      for(const value of Object.values(m)) if(value?.isTexture)textures.add(value);
    }
  });
  if(scene.environment) textures.add(scene.environment);
  textures.forEach(t=>t.dispose());mats.forEach(m=>m.dispose());geos.forEach(g=>g.dispose());
  scene.environment=null;scene.clear();
}

function branchSilhouette(parent,trees,mat,rnd) {
  const verts=[];
  function branch(x,y,z,dx,dy,dz,level) {
    const ex=x+dx,ey=y+dy,ez=z+dz;
    verts.push(x,y,z,ex,ey,ez);
    if(level<=0)return;
    for(let side=-1;side<2;side+=2){
      branch(ex,ey,ez,dx*.53+side*(.2+rnd()*.6)*dy,dy*(.42+rnd()*.35),dz*.5+(rnd()-.5)*.3*dy,level-1);
    }
  }
  for(const [x,y,z,height] of trees) branch(x,y,z,.1,height*.32,.05,6);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  parent.add(new THREE.LineSegments(g,mat));
}
function instances(parent,geometry,mat,placements) {
  const batch=new THREE.InstancedMesh(geometry,mat,placements.length);
  const temp=new THREE.Object3D();
  placements.forEach(([x,y,z,w,h,d],i)=>{
    temp.position.set(x,y,z);temp.scale.set(w,h,d);temp.updateMatrix();batch.setMatrixAt(i,temp.matrix);
  });
  parent.add(batch);
  return batch;
}
function river(ctx,config,state) {
  const {scene,camera,controls}=ctx;
  const rnd=randomSequence(444), skyColor=0x283b50;
  scene.background=new THREE.Color(skyColor);scene.fog=new THREE.FogExp2(skyColor,.017);
  scene.add(new THREE.HemisphereLight(0xb4d1ef,0x4c5364,1.25));
  light(scene,0xc8d8e7,1.75,V(-16,16,-9),V(0,0,0));
  const sky=mesh(scene,new THREE.SphereGeometry(85,40,24),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    vertexShader:'varying float elevation; void main(){elevation=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying float elevation;void main(){vec3 horizon=vec3(.136,.199,.265);vec3 zenith=vec3(.014,.034,.075);
      gl_FragColor=vec4(mix(horizon,zenith,smoothstep(-.01,.50,elevation)),1.);
      #include <colorspace_fragment>
    }`,
  }));sky.renderOrder=-2;
  const city=[[],[],[]],windows=[[],[]],roofs=[];
  for(let row=0;row<2;row++){
    for(let x=-44;x<45;){
      const w=.9+rnd()*2.7, h=1.6+rnd()*(row?8:4.3), z=-13-row*5-rnd()*2;
      city[Math.floor(rnd()*3)].push([x,h*.5,z,w,h,1.8]);
      roofs.push([x,h+.035,z,w+.09,.075,1.94]);
      const pitch=.39;
      for(let xx=-w/2+.23;xx<w/2-.12;xx+=pitch)for(let yy=.48;yy<h-.22;yy+=.57) {
        if(rnd()>.58)windows[rnd()>.33?0:1].push([x+xx,yy,z+.91,.12+rnd()*.08,.19,.015]);
      }
      x+=w+.11+rnd()*.52;
    }
  }
  const cube=new THREE.BoxGeometry(1,1,1);
  city.forEach((p,i)=>instances(scene,cube,standard([0x172d3c,0x344450,0x3d4650][i]),p));
  instances(scene,cube,standard(0x99a8af),roofs);
  windows.forEach((p,i)=>instances(scene,cube,flat([0xe3b889,0xa99f94][i]),p));
  const water=mesh(scene,new THREE.PlaneGeometry(110,80),new THREE.ShaderMaterial({
    uniforms:{time:{value:0}},vertexShader:`varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`varying vec3 wp;uniform float time;
    float hash(vec2 p){return fract(sin(dot(p,vec2(41.21,84.57)))*9517.73);}
    void main(){float x=wp.x,z=wp.z;float row=floor(z*11.);
      float waves=sin(z*9.+sin(x*.69+z*1.1+time*.45)*2.+time*.8);
      float glint=max(waves,0.)*hash(vec2(floor(x*1.8+time*.23),row));
      vec3 c=mix(vec3(.032,.067,.10),vec3(.105,.173,.221),.5+.5*sin(z*4.+x*.33+time*.45));
      c+=vec3(.06,.085,.10)*glint;
      for(int i=0;i<8;i++){float lamp=-20.+float(i)*5.5;
        float width=.25+.038*max(0.,z+9.);float column=exp(-abs(x-lamp+sin(z*3.+time*.57)*width*.7)/(width+.03));
        c+=vec3(.68,.32,.095)*column*glint*exp(-max(z+10.,0.)*.065);}
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  }),0,-.14,0);water.rotation.x=-Math.PI/2;
  const masonry=standard(0x59656a),snow=standard(0xbfcbd2),iron=standard(0x27363d,.37,.48);
  block(scene,0,.14,-10.1,87,.55,2.4,masonry);
  block(scene,0,.452,-10.1,87,.085,2.45,snow);
  const glowMap=textureFromCanvas(64,64,ctx2=>{
    const g=ctx2.createRadialGradient(32,32,1,32,32,32);g.addColorStop(0,'rgba(255,240,195,.95)');g.addColorStop(.14,'rgba(255,189,93,.55)');g.addColorStop(1,'rgba(255,151,40,0)');
    ctx2.fillStyle=g;ctx2.fillRect(0,0,64,64);
  });
  const glows=new THREE.SpriteMaterial({map:glowMap,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  const lampMaterial=flat(0xffdc9c);
  for(let i=0;i<8;i++){
    const x=-20+i*5.5,z=-9.35;
    rod(scene,V(x,.48,z),V(x,2.26,z),.048,iron);
    block(scene,x,.57,z,.18,.20,.18,iron);
    const lantern=mesh(scene,new THREE.CylinderGeometry(.145,.092,.32,4),lampMaterial,x,2.31,z);lantern.rotation.y=Math.PI/4;
    mesh(scene,new THREE.ConeGeometry(.215,.16,4),iron,x,2.55,z).rotation.y=Math.PI/4;
    const glow=new THREE.Sprite(glows);glow.position.set(x,2.32,z+.09);glow.scale.set(1.65,1.65,1);scene.add(glow);
  }
  // An actual arched bridge crosses the left reach, with open spans down to the water.
  const bridge=new THREE.Group();bridge.position.set(-13,-.16,-1.8);bridge.rotation.y=Math.PI*.43;scene.add(bridge);
  const outline=new THREE.Shape();outline.moveTo(-8,0);
  for(let i=0;i<5;i++){let a=-7.8+i*3.15;outline.lineTo(a,0);outline.bezierCurveTo(a,.97,a+.52,1.48,a+1.32,1.48);outline.bezierCurveTo(a+2.12,1.48,a+2.64,.97,a+2.64,0);}
  outline.lineTo(8,0);outline.lineTo(8,1.95);outline.lineTo(-8,1.95);outline.closePath();
  mesh(bridge,new THREE.ExtrudeGeometry(outline,{depth:.72,bevelEnabled:false,curveSegments:10}),masonry);
  block(bridge,0,1.97,.36,16,.12,.81,snow);
  block(bridge,0,2.38,.73,16,.045,.05,iron);
  const rail=[];for(let x=-7.9;x<8;x+=.38)rail.push([x,2.16,.73,.028,.43,.035]);
  instances(bridge,cube,iron,rail);
  branchSilhouette(scene,Array.from({length:20},(_,i)=>[-25+i*2.6,.49,-10.6,4+rnd()*1.9]),new THREE.LineBasicMaterial({color:0x273944}),rnd);
  branchSilhouette(scene,[[5.6,-.7,5.9,9.3],[-7.4,-.5,4.1,8.4]],new THREE.LineBasicMaterial({color:0x22303b}),rnd);
  // Snow uses point coordinates for soft flakes, a bounded loop, and no frame uploads.
  const coords=new Float32Array(670*3);for(let i=0;i<coords.length;i+=3){coords[i]=(rnd()-.5)*37;coords[i+1]=rnd()*15;coords[i+2]=(rnd()-.62)*31;}
  const flakes=new THREE.BufferGeometry();flakes.setAttribute('position',new THREE.BufferAttribute(coords,3));
  const snowMat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{t:{value:0},px:{value:1}},
    vertexShader:`uniform float t;uniform float px;varying float opacity;void main(){vec3 p=position;p.y=mod(position.y-t*(.35+.035*abs(p.x)),15.);p.x+=sin(t*.39+p.z)*.25;
      vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(16./max(1.,-mv.z),.7,2.8)*px;opacity=clamp(1.-(-mv.z)/32.,.14,.75);}`,
    fragmentShader:'varying float opacity;void main(){float d=distance(gl_PointCoord,vec2(.5));gl_FragColor=vec4(.88,.92,.96,(1.-smoothstep(.05,.5,d))*opacity);}',
  });scene.add(new THREE.Points(flakes,snowMat));
  const moon=mesh(scene,new THREE.SphereGeometry(1.29,40,28),flat(0xe8e4d4),9,11,-47);
  moon.material.fog=false;
  const viewpointsList=[[V(3.1,2,6.6),V(-1.3,1.75,-10.2)],[V(-3.5,1.64,5.3),V(-9.4,1.68,-8.3)]];
  let index=clamp(state.index||0,0,1), dragAngle=0, dragging;
  controls.describe(config.views[index],'独立概念场景 · 拖动环顾');
  const views=viewpoints(ctx,viewpointsList[index]);
  const choose=i=>{index=i;state.index=i;dragAngle=0;controls.describe(config.views[i],'独立概念场景 · 拖动环顾');};
  controls.button('沿岸漫步',()=>choose((index+1)%2));
  const canvas=ctx.renderer.domElement;
  ctx.on(canvas,'pointerdown',e=>{dragging=[e.clientX,dragAngle];});
  ctx.on(canvas,'pointermove',e=>{if(dragging&&e.buttons)dragAngle=clamp(dragging[1]-(e.clientX-dragging[0])*.012,-3.5,3.5);});
  ctx.on(canvas,'pointerup',()=>{dragging=null;});
  let elapsed=0;
  return {update(dt){elapsed+=dt;const [eye,look]=viewpointsList[index];
    views.go([eye.clone().add(V(.13*Math.sin(elapsed*.14),0,0)),look.clone().add(V(dragAngle,0,0))]);views.frame(dt);
    water.material.uniforms.time.value=elapsed;snowMat.uniforms.t.value=elapsed;snowMat.uniforms.px.value=ctx.renderer.getPixelRatio();
  }};
}

function shell(scene,{floorColor,wallColor,depth=12,width=14,height=5}) {
  const floor=standard(floorColor),plaster=standard(wallColor),trim=standard(0x746e61,.14);
  block(scene,0,-.09,0,width,.18,depth,floor);
  block(scene,0,height*.5,-depth*.5,width,height,.26,plaster);
  for(const dir of [-1,1]) {
    block(scene,dir*width*.5,height*.5,0,.26,height,depth,plaster);
    block(scene,dir*(width*.5-.142),.085,0,.035,.17,depth,trim);
  }
  block(scene,0,.085,-depth*.5+.14,width,.17,.035,trim);
  block(scene,0,height,0,width,.15,depth,plaster);
}
function gallery(ctx,config,state) {
  const {scene,controls}=ctx;
  scene.background=new THREE.Color(0xcfcbb9);interiorLights(scene);
  shell(scene,{floorColor:0xbcb4a2,wallColor:0xdfdacb,width:14,depth:14,height:5.4});
  const plaster=standard(0xe4dfd2),bronze=standard(0x95825d,.76,.32),ivory=standard(0xe7dcc5,.12,.38);
  const wire=standard(0xaf9471,.61,.38), stone=standard(0x7a8078,0,.85);
  block(scene,-2.19,1.69,-4.92,.35,3.38,3.1,plaster);
  block(scene,3.54,1.69,-5.8,.33,3.38,1.75,plaster);
  for(let i=0;i<7;i++){
    block(scene,-5.7+i*1.9,5.14,-1.7,.09,.24,9,stone);
    block(scene,-5.7+i*1.9,5.005,-1.7,.052,.015,7.7,flat(0xfff2ce));
  }
  for(let i=0;i<10;i++) {
    const strip=block(scene,-5.8+i*1.27,.007,-1.92,.45,.008,5.5,
      new THREE.MeshBasicMaterial({color:0xfff3d4,transparent:true,opacity:.14,depthWrite:false}));
    strip.rotation.y=.62;
  }
  const art=[];
  const group=(x,z)=>{const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);art.push(g);return g;};
  const central=group(.63,-2.72);
  const drum=mesh(central,new THREE.CylinderGeometry(.89,.91,.38,72),plaster,0,.19,0);
  contactShadow(scene,.63,-2.72,3.2,2.7);
  const crescent=new THREE.Shape();
  crescent.moveTo(.52,.96);
  crescent.bezierCurveTo(-.39,.98,-.9,.57,-.9,-.08);
  crescent.bezierCurveTo(-.93,-.91,.02,-1.22,.69,-.74);
  crescent.bezierCurveTo(-.43,-.67,-.65,.41,.52,.96);
  const cast=mesh(central,new THREE.ExtrudeGeometry(crescent,{depth:.18,bevelEnabled:true,bevelThickness:.034,bevelSize:.03,bevelSegments:3,curveSegments:32}),bronze,0,1.59,0);
  cast.rotation.z=-.13;
  rod(central,V(-.1,.38,.07),V(-.1,.77,.07),.053,bronze);
  sphere(central,.42,1.66,.105,.28,ivory);
  rod(central,V(.42,.38,.105),V(.42,1.4,.105),.013,wire);
  const side=group(-4.18,-4.4);
  block(side,0,.38,0,1.72,.76,1.24,plaster);contactShadow(scene,-4.18,-4.4,3.2,2.2);
  for(let i=0;i<3;i++){
    const hoop=ring(side,0,1.58,0,.70+i*.13,.026,bronze);
    hoop.rotation.set(.21+i*.37,-.35+i*.59,.25+i*.4);
  }
  rod(side,V(0,.76,0),V(0,1.57,0),.019,wire);
  const stars=group(4.7,-4.22);
  const nodes=[[-.72,2.05,.11],[-.42,2.72,-.16],[.03,2.14,.19],[.48,2.43,-.11],[.8,1.76,.16],[.18,1.60,-.15],[-.22,1.35,.08]];
  for(let i=0;i<nodes.length;i++) {
    const a=V(...nodes[i]);sphere(stars,a.x,a.y,a.z,i===2?.131:.082,ivory);
    rod(stars,a,V(a.x,5.32,a.z),.005,wire,6);
    if(i>0)rod(stars,a,V(...nodes[i-1]),.012,bronze,7);
  }
  inscription(scene,'STUDIES IN ORBIT',-3.3,3.5,-6.855,4.7);
  for(const [i,g] of art.entries()){
    const item=config.works[i];
    inscription(scene,item.label,g.position.x-.64,.75,g.position.z-.7,1.35);
    lightPool(scene,g.position.x,g.position.z,3.8,4.0,.24);
  }
  const points=[[V(1.75,1.81,3.65),V(.28,1.56,-2.66)],
                [V(-2.62,1.64,.62),V(-4.18,1.52,-4.4)],
                [V(4.04,1.81,.44),V(4.7,2.06,-4.22)]];
  let index=clamp(state.index||0,0,2);
  const walk=viewpoints(ctx,points[index]);
  function focus(i){index=i;state.index=i;walk.go(points[i]);controls.describe(config.works[i].title,config.works[i].medium);}
  focus(index);controls.button('上一件',()=>focus((index+2)%3));controls.button('下一件',()=>focus((index+1)%3));
  pickAt(ctx,art,focus);
  return {update(dt){walk.frame(dt);}};
}
// Undertow owns its WebGL state and keyboard shortcuts. Keep it in a separate
// document, driven by the book's frame loop and clipped by the same page iris.
async function photo(ctx,config,state) {
  const surface=document.createElement('iframe');
  surface.title='摄影手记 · 雨幕';
  surface.className='rain-surface';
  surface.inert=true;
  surface.src=import.meta.env.BASE_URL+'undertow/index.html';
  let timeout;
  try {
    const ready=new Promise((resolve,reject)=>{
      timeout=setTimeout(()=>reject(new Error('Undertow load timed out')),20000);
      surface.onload=async()=>{
        try {
          const works=config.works.map(work=>({...work,src:new URL(work.src,document.baseURI).href}));
          resolve(await surface.contentWindow.startUndertow(works,ctx.exitWorld));
        } catch(error){reject(error);}
      };
      ctx.renderer.domElement.after(surface);
    });
    const draw=await ready;
    ctx.controls.remove();
    return {surface,update:draw,dispose(){surface.remove();}};
  } catch(error) {
    surface.remove();
    if(ctx.signal.aborted)throw error;
    console.warn('Undertow unavailable',error);
    return photoGallery(ctx,config,state);
  } finally {
    clearTimeout(timeout);
    surface.onload=null;
  }
}

async function photoGallery(ctx,config,state) {
  const {scene,controls}=ctx;interiorLights(scene);
  scene.background=new THREE.Color(0xc8bfaa);
  shell(scene,{floorColor:0xb8a68c,wallColor:0xd2cab8,width:14,depth:10.8,height:4.6});
  const frame=standard(0x392f26,.08,.39),matboard=standard(0xf0e6cf);
  const frames=[],points=[],loader=new THREE.TextureLoader();
  const images=await Promise.all(config.works.map(work=>loader.loadAsync(work.src).then(tintedTexture)));
  if(ctx.signal?.aborted){images.forEach(tex=>tex.dispose());throw new DOMException('Aborted','AbortError');}
  for(const [i,work] of config.works.entries()) {
    const x=(i-(config.works.length-1)*.5)*3.89, y=2.05,z=-5.19;
    const g=new THREE.Group();g.position.set(x,y,z);scene.add(g);frames.push(g);
    block(g,0,0,.018,2.58,3.12,.122,frame);
    block(g,0,0,.09,2.48,3.02,.035,matboard);
    const img=mesh(g,new THREE.PlaneGeometry(1.99,2.5),new THREE.MeshBasicMaterial({map:images[i],toneMapped:false}),0,.06,.111);
    img.name=work.label;
    inscription(scene,work.label,x-1.14,.33,z+.06,1.5);
    lightPool(scene,x,-4.5,3.25,2.4,.34);
    points.push([V(x+.54,1.91,.58),V(x,1.92,z)]);
  }
  let index=clamp(state.index||0,0,frames.length-1);
  const views=viewpoints(ctx,points[index]);
  function show(i){index=i;state.index=i;views.go(points[i]);controls.describe(config.works[i].title,`雨幕暂不可用 · ${config.works[i].medium}`);}
  show(index);
  controls.button('上一张',()=>show((index+frames.length-1)%frames.length));
  controls.button('下一张',()=>show((index+1)%frames.length));pickAt(ctx,frames,show);
  return {update(dt){views.frame(dt);}};
}

export async function createWorld({kind,scene,camera,renderer,ui,content,signal,exitWorld}) {
  const cleanups=[];
  const ctx={scene,camera,renderer,ui,signal,exitWorld,on(el,type,fn){
    el.addEventListener(type,fn);cleanups.push(()=>el.removeEventListener(type,fn));
  }};
  ctx.controls=panel(ctx);
  const config={...worldContent[kind],...content?.worldData};
  camera.near=.045;camera.far=145;camera.fov=kind==='river'?48:43;
  camera.up.set(0,1,0);camera.updateProjectionMatrix();
  let running,closed=false;
  function dispose(){
    if(closed)return;closed=true;
    cleanups.splice(0).forEach(clean=>clean());running?.dispose?.();ctx.controls.remove();removeResources(scene);
  }
  try {
    const build={river,gallery,film,photo}[kind];
    if(!build)throw new Error('Unknown concept scene '+kind);
    running=await build(ctx,config,saved[kind]??={});
    if(signal?.aborted)throw new DOMException('Aborted','AbortError');
    return {surface:running.surface,update(dt,time){if(!closed)running.update?.(Math.min(dt,.15),time);},dispose};
  } catch(error){dispose();throw error;}
}
