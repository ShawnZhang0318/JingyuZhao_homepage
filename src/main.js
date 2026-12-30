import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {createBook} from './book.js';
import {chapters,publication} from './content.js';
import {calibration as cal} from './calibration.js';
import {addContacts} from './contact-light.js';
import {gardenFocus} from './garden-focus.js';
import {finishStudio} from './studio.js';
import {createDaylight} from './daylight.js';
import {rowFromUV} from './print.js';
import './style.css';

const $=s=>document.querySelector(s),canvas=$('#stage'),actions=$('#actions'),info=$('#progress'),worldUI=$('#world-ui'),toc=$('#toc');
const V=(...v)=>new T.Vector3(...v), lerp=T.MathUtils.lerp, clamp=T.MathUtils.clamp;
const ease=t=>t*t*(3-2*t), remap=(x,a,b)=>ease(clamp((x-a)/(b-a),0,1));
let portraitSide=1,focusSide=1;
let mode='loading',busy=false,chapter=0,intro=0,introGoal=0,openPhase=0,travel=0,envOn=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let camera,renderer,scene,book,studio,world,worldScene,worldCam,worldAbort,portalOrigin,anim=null;
let dpr=1,readyAt=0,last=performance.now(),time=0,frames=[],lastQuality=0;
let environment,iris,irisScene,irisCam,target;
const diagnostic={get mode(){return mode},get busy(){return busy||!!anim},get chapter(){return chapter},get intro(){return intro},get fold(){return book?.folded},get dial(){return book?.angle},get slide(){return book?.paper.slider?book.paper.slide:null},get readyMs(){return readyAt},get fps(){return frames.length?1000*frames.length/frames.reduce((a,b)=>a+b,0):null},get draws(){return renderer?.info.render.calls},get dpr(){return dpr}};
window.bareBranches=diagnostic;
function status(s){info.textContent=s}
function button(text,fn,label,primary=false){
  const b=document.createElement('button');b.textContent=text;if(label)b.setAttribute('aria-label',label);if(primary)b.className='primary';b.addEventListener('click',fn);actions.append(b);return b;
}
let preparing=-1;
function preparePaper(){
  if(!book||busy||chapter===preparing)return;
  const current=preparing=chapter,work=book.prepareAdjacent(renderer,camera,renderDesk.prepare);
  const schedule=window.requestIdleCallback
    ?fn=>window.requestIdleCallback(fn,{timeout:150})
    :fn=>setTimeout(fn,48);
  function advance(){
    if(chapter!==current)return;
    if(busy||down||intro!==introGoal){setTimeout(advance,160);return}
    if(!work.next().done)schedule(advance);
  }
  schedule(advance);
}
function controls(){
  preparePaper();
  canvas.style.cursor="";actions.replaceChildren();document.body.dataset.mode=mode;document.body.dataset.chapter=String(chapter);
  $('#mast').hidden=mode==='loading'||mode==='world'||mode==='travel';
  const locked=busy||!!anim;
  if(mode==='intro'||mode==='desk')button('打开作品集',openBook,'打开作品集',true);
  if(mode==='book'){
    button('合上书',closeBook);if(camera.aspect<.78)button(portraitSide?'查看左页':'查看右页',()=>{portraitSide=1-portraitSide;controls()});if(chapter)button('返回目录',()=>go(0));else button('选择章节',()=>{toc.hidden=!toc.hidden});
    button('上一页',()=>go(chapter-1)).disabled=chapter===0;
    const page=document.createElement('span');page.textContent=(chapter*2+1)+' – '+(chapter*2+2);actions.append(page);
    button('下一页',()=>go(chapter+1)).disabled=chapter===chapters.length-1;
    if(chapters[chapter].type==='circle')button('转动纸盘',()=>book.dial(book.angle+Math.PI/4));
    if(chapters[chapter].world)button('进入作品',enterWorld,null,true);
  }
  if(mode==='world')button('返回书页',exitWorld,null,true);
  actions.classList.toggle("moving",locked);
  if(locked)actions.querySelectorAll('button').forEach(b=>b.disabled=true);
}
chapters.slice(1).forEach((ch,i)=>{const b=document.createElement('button');b.textContent=String(i+1).padStart(2,'0')+'　'+ch.title;const en=document.createElement('small');en.textContent=ch.en;b.append(en);b.onclick=()=>go(i+1);toc.append(b)});
$('#motion').onclick=()=>{envOn=!envOn;motionUI()};
function motionUI(){$('#motion').setAttribute('aria-pressed',String(envOn));$('#motion').textContent=envOn?'动态 · 开':'动态 · 关'}motionUI();
function tween(duration,draw){
  const effective=matchMedia('(prefers-reduced-motion: reduce)').matches?Math.min(duration,.20):duration;
  return new Promise(resolve=>{anim={duration:effective,draw,resolve,elapsed:0,last:performance.now()};draw(0)});
}
function setIntro(v){
  if(busy||!['desk','intro'].includes(mode))return;introGoal=clamp(v,0,1);if(introGoal===0)orbitGoal=0;mode='intro';controls();
}
async function openBook(){
  if(busy||!['intro','desk'].includes(mode))return;
  introGoal=intro;busy=true;portraitSide=1;controls();
  await tween(2.06,t=>{openPhase=t;book.open(t)});
  mode='book';busy=false;controls();
}
async function closeBook(){
  if(busy||mode!=='book')return;toc.hidden=true;busy=true;controls();
  await foldTo(0);
  if(chapter!==0){const old=chapter;await tween(.72,t=>book.turn(old,0,ease(t)));chapter=0;book.change(0)}
  await tween(1.55,t=>{openPhase=1-t;book.open(openPhase)});
  busy=false;mode='desk';controls();
}
// First flatten the cuts, then lift the page. On arrival the scored outlines
// stay readable for a beat before the farthest brace pulls the panels upright.
async function foldTo(to){
  const from=book.folded;if(from===to)return;
  // Closing runs the hinge path backwards without the pause at the flat end.
  await tween(to?1.06:.59,t=>book.fold(lerp(from,to,t)));
}
async function go(i){
  if(busy||mode!=='book'||i===chapter||!chapters[i])return;busy=true;toc.hidden=true;controls();await foldTo(0);
  portraitSide=1;
  const old=chapter;await tween(.86,t=>book.turn(old,i,ease(t)));chapter=i;book.change(i);
  if(i)await foldTo(1);busy=false;controls();
}
function resize(){
  renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;if(mode==='book')controls();
  if(worldCam){worldCam.aspect=camera.aspect;worldCam.updateProjectionMatrix()}
  if(target)target.setSize(Math.ceil(innerWidth*dpr),Math.ceil(innerHeight*dpr));
}
function framed(at,dir,span,depth,fov){
  const aspect=camera.aspect, half=Math.max(span/(2*aspect),depth/2), dist=half/Math.tan(T.MathUtils.degToRad(fov/2));
  return {pos:dir.normalize().multiplyScalar(dist).add(at),at,fov,up:V(0,1,0)};
}
function mixPose(a,b,t){return {pos:a.pos.clone().lerp(b.pos,t),at:a.at.clone().lerp(b.at,t),up:a.up.clone().lerp(b.up,t).normalize(),fov:lerp(a.fov,b.fov,t)}}
function bookPose(){
  const portrait=1-T.MathUtils.smoothstep(camera.aspect,.52,1.25);
  const narrow=camera.aspect<.78;
  // One orbit for the entire cover range. Scrolling only changes the lens.
  const wide=ease(intro),lift=remap(openPhase,0,.81);
  const arc=remap(openPhase,0,.30)*(1-remap(openPhase,.64,.98));
  const margin=1+.39*Math.abs(orbit);
  const closed=framed(V(1.45,.10,.06),V(.182,.816+.34*portrait,1),
    (6.70-1.63*portrait)*margin,3.77*margin,22);
  closed.fov*=lerp(.92,1,wide);
  // Pitch down with the cuts instead of zooming out and back on every turn.
  const stage=remap(book.folded,.14,1);
  const reading=framed(V(narrow?(focusSide-.5)*3.2:0,lerp(.44,.48,stage),lerp(-.25,.04,stage)),
    V(.014,1,lerp(.42,1.43,stage)),narrow?3.74:7.38,lerp(5.52,4.78,stage),26);
  const p=mixPose(closed,reading,lift);
  // Follow the binding while leaving room for the arc of the boards and leaves.
  p.at.add(book.root.position);p.pos.add(book.root.position);
  const room=arc;
  p.at.y+=1.06*room;p.pos.y+=1.02*room;
  p.fov+=room*(narrow?2.1:8.6);
  return p;
}
function moveCamera(){
  const pose=bookPose();if(travel>0&&portalOrigin){
    const destination={pos:portalOrigin.clone().add(V(0,.012,.045)),at:portalOrigin.clone().add(V(0,-.015,-.45)),fov:53,up:V(0,1,0)};
    const endDir=destination.at.clone().sub(destination.pos).normalize();
    pose.pos.lerp(destination.pos,ease(travel));const aim=pose.at.clone().lerp(portalOrigin,remap(travel,0,.42));
    if(travel>.48){const focus=aim.clone().sub(pose.pos).normalize();aim.copy(pose.pos).add(focus.lerp(endDir,remap(travel,.48,1)).normalize())}
    pose.at=aim;pose.fov=lerp(pose.fov,53,ease(travel));
  }
  if(orbit&&travel<1){const offset=pose.pos.clone().sub(pose.at).applyAxisAngle(V(0,1,0),orbit*(1-ease(openPhase))*(1-travel));pose.pos.copy(pose.at).add(offset)}
  camera.position.copy(pose.pos);camera.up.copy(pose.up);camera.lookAt(pose.at);camera.fov=pose.fov;camera.near=travel>.6?.015:.18;camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
async function enterWorld(){
  if(busy||mode!=='book'||!chapters[chapter].world)return;busy=true;toc.hidden=true;controls();status('正在打开作品…');
  try{
    worldAbort=new AbortController();worldScene=new T.Scene();worldCam=new T.PerspectiveCamera(48,camera.aspect,.035,160);
    worldUI.hidden=true;
    const {createWorld}=await import('./worlds.js');
    world=await createWorld({kind:chapters[chapter].world,scene:worldScene,camera:worldCam,renderer,ui:worldUI,content:chapters[chapter],signal:worldAbort.signal,exitWorld});
    portalOrigin=book.portal();mode='travel';controls();status('');
    await tween(1.5,t=>travel=ease(t));mode='world';worldUI.hidden=false;busy=false;controls();
    if(world.surface){
      world.surface.style.clipPath='none';
      world.surface.inert=false;
      world.surface.contentWindow.focus();
    }
  }catch(err){console.error(err);cleanWorld();mode='book';busy=false;travel=0;status('作品加载失败，可重新进入。');controls()}
}
function cleanWorld(){worldAbort?.abort();world?.dispose();world=null;worldScene=null;worldCam=null;worldUI.replaceChildren()}
async function exitWorld(){
  if(busy||mode!=='world')return;busy=true;mode='travel';worldUI.hidden=true;controls();
  if(world.surface)world.surface.inert=true;
  await tween(1.45,t=>travel=1-ease(t));cleanWorld();busy=false;mode='book';controls();
}
function makeIris(){
  target=new T.WebGLRenderTarget(1,1,{type:T.UnsignedByteType});target.texture.colorSpace=T.SRGBColorSpace;
  irisScene=new T.Scene();irisCam=new T.Camera();
  iris=new T.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,uniforms:{view:{value:target.texture},center:{value:new T.Vector2(.5,.5)},aspect:{value:1},radius:{value:0}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`uniform sampler2D view;uniform vec2 center;uniform float aspect,radius;varying vec2 v;void main(){float d=length((v-center)*vec2(aspect,1.));float a=1.-smoothstep(radius*.96,radius+.001,d);gl_FragColor=vec4(texture2D(view,v).rgb,a);
#include <colorspace_fragment>
}`});
  irisScene.add(new T.Mesh(new T.PlaneGeometry(2,2),iris));
}
function renderWorldTransition(){
  const p=remap(travel,.50,.985);
  if(!p){
    if(world.surface)world.surface.style.clipPath='circle(0px)';
    return;
  }
  const pt=portalOrigin.clone().project(camera);iris.uniforms.center.value.set(clamp(.5+.5*pt.x,0,1),clamp(.5+.5*pt.y,0,1));iris.uniforms.aspect.value=camera.aspect;iris.uniforms.radius.value=(Math.hypot(camera.aspect,1)+.02)*p*p;
  if(world.surface){
    const {x,y}=iris.uniforms.center.value;
    world.surface.style.clipPath=`circle(${iris.uniforms.radius.value*innerHeight}px at ${x*100}% ${(1-y)*100}%)`;
    return;
  }
  renderer.setRenderTarget(target);renderer.render(worldScene,worldCam);renderer.setRenderTarget(null);
  renderer.autoClear=false;renderer.render(irisScene,irisCam);renderer.autoClear=true;
}
function frame(now){
  requestAnimationFrame(frame);const elapsed=now-last;last=now;const dt=clamp(elapsed/1000,0,.1);time+=dt;
  if(document.visibilityState==='visible'&&elapsed>0&&elapsed<2000){if(elapsed<160)frames.push(elapsed);if(frames.length>100)frames.shift()}
  if(now-lastQuality>3500&&frames.length>=35){lastQuality=now;const fps=diagnostic.fps;if(fps<33&&dpr>1){dpr=Math.max(1,dpr-.2);renderer.setPixelRatio(dpr);resize()}}
  if(anim){
    // A slow frame (shader warm-up or a background tab) should not skip the
    // trailing sheets and jump straight to the resting page.
    const a=anim;
    a.elapsed+=clamp((now-a.last)/1000,0,.066);a.last=now;
    const t=Math.min(a.elapsed/a.duration,1);a.draw(t);
    if(t===1){anim=null;a.resolve()}
  }
  if(mode==='intro'&&intro!==introGoal){
    intro=lerp(intro,introGoal,1-Math.exp(-7*dt));if(Math.abs(intro-introGoal)<.002)intro=introGoal;
    if(intro===1){mode='desk';controls()}
  }
  if(mode!=='world'){
    focusSide=lerp(focusSide,portraitSide,1-Math.exp(-7*dt));
    book.root.position.set(2.99*remap(openPhase,0,.64),0,.28*remap(openPhase,0,.64));orbit=lerp(orbit,orbitGoal,1-Math.exp(-6*dt));moveCamera();
    clearForeEdge(book.root.position.x);
    daylight.update(openPhase,envOn?time:0);
    updateContacts(openPhase);renderDesk(camera,openPhase);
  }
  if(world){
    if(!world.surface||travel>.5)world.update(dt,time);
    if(mode==='world'&&!world.surface)renderer.render(worldScene,worldCam);
    else if(mode==='travel')renderWorldTransition();
  }
}
let renderDesk, updateContacts, daylight, clearForeEdge, orbitGoal=0, orbit=0;
async function boot(){
  renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});dpr=Math.min(devicePixelRatio,1.65);renderer.setPixelRatio(dpr);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.outputColorSpace=T.SRGBColorSpace;scene=new T.Scene();scene.background=new T.Color('#3f4432');camera=new T.PerspectiveCamera(32,1,.012,180);makeIris();resize();addEventListener('resize',resize);
  const generator=new T.PMREMGenerator(renderer),room=new RoomEnvironment();environment=generator.fromScene(room,.025);scene.environment=environment.texture;scene.environmentIntensity=.28;room.dispose();generator.dispose();
  const photoCam=new T.PerspectiveCamera(cal.fov,cal.imageWidth/cal.imageHeight,.012,180);photoCam.position.fromArray(cal.position);photoCam.up.fromArray(cal.up);photoCam.lookAt(...cal.target);photoCam.updateMatrixWorld();
  const projector=photoCam.projectionMatrix.clone().multiply(photoCam.matrixWorldInverse);
  const textures=new T.TextureLoader();
  daylight=createDaylight(scene);
  const cover=textures.loadAsync(publication.cover).then(tex=>{
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=renderer.capabilities.getMaxAnisotropy();
    return createBook(scene,tex,projector,daylight);
  });
  let garden;
  [book,studio,garden]=await Promise.all([cover,new GLTFLoader().loadAsync(publication.studio),
    textures.loadAsync(import.meta.env.BASE_URL+'textures/garden-roses.png')]);
  studio.scene.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.castShadow=!/Walnut|Tabletop/i.test(o.name)}});scene.add(studio.scene);
  updateContacts=addContacts(scene,book);
  clearForeEdge=finishStudio(studio.scene);
  renderDesk=gardenFocus(renderer,scene,studio.scene,garden,book);
  daylight.lightStudio(studio.scene);
  const directWorld=['#film','#photo'].includes(location.hash);
  if(directWorld){
    chapter=chapters.findIndex(c=>c.world===location.hash.slice(1));intro=introGoal=openPhase=1;book.open(1);book.change(chapter);book.fold(1);mode='book';
  }else if(location.hash==='#desk'){intro=introGoal=1;mode='desk'}else{mode='intro'}
  controls();last=performance.now();frame(last);$('#loading').hidden=true;readyAt=performance.now();lastQuality=readyAt;
  if(directWorld)await enterWorld();
}
const ray=new T.Raycaster(),pointer=new T.Vector2();let down=null;
function hits(e,objects){
  pointer.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight);ray.setFromCamera(pointer,camera);return ray.intersectObjects(objects.filter(Boolean),true);
}
// Track gestures in the page plane even when the book is seen obliquely.
function mechanismPoint(e){
  const p=book.paper;
  const local=p.slider||p.root;
  const plane=new T.Plane(V(0,1,0),0).applyMatrix4(local.matrixWorld);
  pointer.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight);
  ray.setFromCamera(pointer,camera);
  const point=ray.ray.intersectPlane(plane,V());
  if(!point)return null;
  local.worldToLocal(point);
  if(p.slider){
    const value=point.x/1.76+.5;
    // The miniature phases above the slot act as exact stops.
    return chapters[chapter].type==='gallery'&&point.z<-.155?Math.round(value*8)/8:value;
  }
  point.sub(p.handle.position);
  return Math.atan2(point.x,point.z);
}
canvas.addEventListener('pointerdown',e=>{
  if(down||busy||!book||mode==='world')return;
  const p=book.paper;
  const handle=mode==='book'&&p.handle&&hits(e,[p.slider||p.handle]).length>0;
  down={id:e.pointerId,x:e.clientX,y:e.clientY,handle,startOrbit:orbitGoal,angle:book.angle,grab:handle?mechanismPoint(e):null};
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(busy||!book||(down&&down.id!==e.pointerId))return;
  if(mode==='desk'||mode==='intro'){
    if(down)orbitGoal=clamp(down.startOrbit+(e.clientX-down.x)*.0027,-.52,.52);
    canvas.style.cursor=down?'grabbing':hits(e,[book.cover]).length?'pointer':'grab';
  }else if(mode==='book'){
    if(down?.handle){
      const point=mechanismPoint(e);if(point==null)return;
      if(book.paper.slider)book.paper.setSlide(point);
      else book.dial(down.angle+point-down.grab);
      canvas.style.cursor='grabbing';return;
    }
    if(book.paper.handle&&hits(e,[book.paper.slider||book.paper.handle]).length){canvas.style.cursor='grab';return}
    const page=hits(e,[book.right,book.left])[0];
    const edge=page&&(page.object===book.right?page.uv.x>.85:page.uv.x<.15);
    const entry=chapter===0?page?.object===book.right&&rowFromUV(page.uv.y):
      chapters[chapter].world&&hits(e,book.paper.windows).length;
    canvas.style.cursor=edge||entry?'pointer':'';
  }
});
function cancelGesture(){
  if(!down)return;
  const {id}=down;down=null;canvas.style.cursor='';
  if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
}
for(const type of ['pointercancel','lostpointercapture']){
  canvas.addEventListener(type,e=>{if(down?.id===e.pointerId)cancelGesture()});
}
addEventListener('blur',cancelGesture);
canvas.addEventListener('pointerup',e=>{
  if(down?.id!==e.pointerId)return;
  const d=down;down=null;
  if(busy)return;
  const dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(d.handle){
    if(book.paper.slider)book.paper.setSlide(mechanismPoint(e)??book.paper.slide);
    else if(Math.hypot(dx,dy)<6)book.dial(d.angle+Math.PI/4);
    canvas.style.cursor='grab';return;
  }
  if(mode==='desk'||mode==='intro'){
    if(Math.abs(dx)>10)return;
    if(Math.abs(dy)>40){setIntro(dy<0?1:0);return}
    if(hits(e,[book.cover,book.hinge]).length)openBook();
    return;
  }
  if(mode!=='book')return;
  if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.25){go(chapter+(dx<0?1:-1));return}
  if(Math.hypot(dx,dy)>12)return;
  if(chapter>0&&chapters[chapter].world&&hits(e,book.paper.windows).length){enterWorld();return}
  const hit=hits(e,[book.right,book.left])[0];if(!hit)return;
  if(chapter===0&&hit.object===book.right){const i=rowFromUV(hit.uv.y);if(i){go(i);return}}
  if(hit.object===book.right&&hit.uv.x>.85)go(chapter+1);else if(hit.object===book.left&&hit.uv.x<.15)go(chapter-1);
});
canvas.addEventListener('wheel',e=>{if(!busy&&['intro','desk'].includes(mode)){e.preventDefault();setIntro(introGoal+e.deltaY*(e.deltaMode===1?.04:.0025))}},{passive:false});
addEventListener('keydown',e=>{
  if(e.key==='Escape'){cancelGesture();if(!toc.hidden){toc.hidden=true;return}if(mode==='world')exitWorld();else if(mode==='book')closeBook();return}
  if(busy||down||e.target.matches('input,select,textarea'))return;
  if(mode==='book'&&book.paper.slider&&['ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();
    const dir=e.key==='ArrowUp'?1:-1;
    const v=book.paper.slide;
    book.paper.setSlide(chapters[chapter].type==='gallery'?(Math.round(v*8)+dir)/8:v+dir*.1);
    return;
  }
  if(mode==='book'&&['ArrowLeft','ArrowRight','Home'].includes(e.key)){e.preventDefault();go(e.key==='Home'?0:chapter+(e.key==='ArrowRight'?1:-1))}
  if((mode==='intro'||mode==='desk')&&['ArrowDown','ArrowUp','PageDown'].includes(e.key)){e.preventDefault();setIntro(e.key==='ArrowUp'?0:1)}
  if((mode==='desk'||mode==='intro')&&e.key==='Enter'&&e.target.tagName!=='BUTTON')openBook();
});
boot().catch(err=>{console.error(err);status('三维作品集载入失败。请使用支持 WebGL 2 的浏览器并刷新。')});
