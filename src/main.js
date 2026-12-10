import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {createBook} from './book.js';
import {chapters,publication} from './content.js';
import {calibration as cal} from './calibration.js';
import {addContacts} from './contact-light.js';
import {gardenFocus} from './garden-focus.js';
import {createCanopy} from './daylight.js';
import {rowFromUV} from './print.js';
import './style.css';

const $=s=>document.querySelector(s),canvas=$('#stage'),actions=$('#actions'),info=$('#progress'),worldUI=$('#world-ui'),toc=$('#toc');
const V=(...v)=>new T.Vector3(...v), lerp=T.MathUtils.lerp, clamp=T.MathUtils.clamp;
const ease=t=>t*t*(3-2*t), remap=(x,a,b)=>ease(clamp((x-a)/(b-a),0,1));
let portraitSide=1,focusSide=1,readingAngle=.55;
let mode='loading',busy=false,chapter=0,intro=0,introGoal=0,openPhase=0,travel=0,envOn=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let camera,renderer,scene,book,studio,world,worldScene,worldCam,worldAbort,portalOrigin,anim=null;
let dpr=1,readyAt=0,last=performance.now(),time=0,frames=[],lastQuality=0;
let environment,skyLight,iris,irisScene,irisCam,target;
const diagnostic={get mode(){return mode},get busy(){return busy||!!anim},get chapter(){return chapter},get intro(){return intro},get fold(){return book?.folded},get dial(){return book?.angle},get readyMs(){return readyAt},get fps(){return frames.length?1000*frames.length/frames.reduce((a,b)=>a+b,0):null},get draws(){return renderer?.info.render.calls},get dpr(){return dpr}};
window.bareBranches=diagnostic;
function status(s){info.textContent=s}
function button(text,fn,label,primary=false){
  const b=document.createElement('button');b.textContent=text;if(label)b.setAttribute('aria-label',label);if(primary)b.className='primary';b.addEventListener('click',fn);actions.append(b);return b;
}
function controls(){
  actions.replaceChildren();document.body.dataset.mode=mode;document.body.dataset.chapter=String(chapter);
  $('#mast').hidden=mode==='intro'||mode==='loading'||mode==='world'||mode==='travel';
  const locked=busy||!!anim;
  if(mode==='intro'){button('向下滚动 · 拉远镜头',()=>setIntro(1),null,true)}
  if(mode==='desk'){button('返回封面',()=>setIntro(0));button('打开作品集',openBook,null,true)}
  if(mode==='book'){
    button('合上书',closeBook);if(camera.aspect<.78)button(portraitSide?'查看左页':'查看右页',()=>{portraitSide=1-portraitSide;controls()});if(chapter)button('返回目录',()=>go(0));else button('选择章节',()=>{toc.hidden=!toc.hidden});
    button('上一页',()=>go(chapter-1)).disabled=chapter===0;
    const page=document.createElement('span');page.textContent=(chapter*2+1)+' – '+(chapter*2+2);actions.append(page);
    button('下一页',()=>go(chapter+1)).disabled=chapter===chapters.length-1;
    if(chapters[chapter].type==='circle')button('转动纸盘',()=>book.dial(book.angle+Math.PI/4));
    if(chapters[chapter].world)button('进入作品',enterWorld,null,true);
  }
  if(mode==='world')button('返回书页',exitWorld,null,true);
  if(locked)actions.querySelectorAll('button').forEach(b=>b.disabled=true);
}
chapters.slice(1).forEach((ch,i)=>{const b=document.createElement('button');b.textContent=String(i+1).padStart(2,'0')+'　'+ch.title;const en=document.createElement('small');en.textContent=ch.en;b.append(en);b.onclick=()=>go(i+1);toc.append(b)});
$('#motion').onclick=()=>{envOn=!envOn;motionUI()};
function motionUI(){$('#motion').setAttribute('aria-pressed',String(envOn));$('#motion').textContent=envOn?'动态 · 开':'动态 · 关'}motionUI();
function tween(duration,draw){
  const effective=matchMedia('(prefers-reduced-motion: reduce)').matches?Math.min(duration,.20):duration;
  return new Promise(resolve=>{anim={duration:effective,draw,resolve,start:performance.now()};draw(0)});
}
function setIntro(v){
  if(busy||!['desk','intro'].includes(mode))return;introGoal=clamp(v,0,1);if(introGoal===0)orbitGoal=0;mode='intro';controls();
}
async function openBook(){
  if(busy||mode!=='desk')return;busy=true;controls();
  await tween(1.45,t=>{openPhase=ease(t);book.open(openPhase);book.fold(0)});
  mode='book';busy=false;controls();
}
async function closeBook(){
  if(busy||mode!=='book')return;toc.hidden=true;busy=true;controls();
  await foldTo(0);
  if(chapter!==0){const old=chapter;await tween(.72,t=>book.turn(old,0,ease(t)));chapter=0;book.change(0)}
  await tween(1.22,t=>{openPhase=1-ease(t);book.open(openPhase)});
  busy=false;mode='desk';controls();
}
async function foldTo(to){const from=book.folded;if(from===to)return;await tween(.48,t=>book.fold(lerp(from,to,ease(t))))}
async function go(i){
  if(busy||mode!=='book'||i===chapter||!chapters[i])return;busy=true;toc.hidden=true;controls();await foldTo(0);
  const old=chapter;await tween(.98,t=>book.turn(old,i,ease(t)));chapter=i;book.change(i);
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
function introPose(){
  const fit=Math.max(1,cal.imageWidth/cal.imageHeight/camera.aspect);
  const start={pos:V(...cal.position),at:V(...cal.target),up:V(...cal.up),fov:T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(cal.fov/2))*fit))};
  const desk=framed(V(1.46,.10,.06),V(.21,.82,1),6.58,3.69,22);
  // Interpolate image magnification, then solve distance. Directly blending distance
  // and FOV would produce a large mid-gesture zoom-out on this long-lens match.
  const x=remap(intro,.15,1),p=mixPose(start,desk,x), dst=pose=>pose.pos.distanceTo(pose.at)*Math.tan(T.MathUtils.degToRad(pose.fov/2));
  const distance=lerp(dst(start),dst(desk),x)/Math.tan(T.MathUtils.degToRad(p.fov/2));
  const dir=start.pos.clone().sub(start.at).normalize().lerp(desk.pos.clone().sub(desk.at).normalize(),x).normalize();
  p.pos.copy(p.at).addScaledVector(dir,distance);return p;
}
function bookPose(){
  const narrow=camera.aspect<.78;
  const reading=framed(V(2.82+(narrow?(focusSide-.5)*3.2:0),.12,3.48),V(.018,1,readingAngle),narrow?3.56:7.2,4.58,32);
  return mixPose(introPose(),reading,ease(openPhase));
}
function moveCamera(){
  const pose=bookPose();if(travel>0&&portalOrigin){
    const destination={pos:portalOrigin.clone().add(V(0,.012,.045)),at:portalOrigin.clone().add(V(0,-.015,-.45)),fov:53,up:V(0,1,0)};
    const endDir=destination.at.clone().sub(destination.pos).normalize();
    pose.pos.lerp(destination.pos,ease(travel));const aim=pose.at.clone().lerp(portalOrigin,remap(travel,0,.42));
    if(travel>.48){const focus=aim.clone().sub(pose.pos).normalize();aim.copy(pose.pos).add(focus.lerp(endDir,remap(travel,.48,1)).normalize())}
    pose.at=aim;pose.fov=lerp(pose.fov,53,ease(travel));
  }
  if(orbit&&travel<1){const offset=pose.pos.clone().sub(pose.at).applyAxisAngle(V(0,1,0),orbit*intro*(1-openPhase)*(1-travel));pose.pos.copy(pose.at).add(offset)}
  camera.position.copy(pose.pos);camera.up.copy(pose.up);camera.lookAt(pose.at);camera.fov=pose.fov;camera.near=travel>.6?.015:.18;camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
async function enterWorld(){
  if(busy||mode!=='book'||!chapters[chapter].world)return;busy=true;toc.hidden=true;controls();status('正在打开作品…');
  try{
    worldAbort=new AbortController();worldScene=new T.Scene();worldCam=new T.PerspectiveCamera(48,camera.aspect,.035,160);
    worldUI.hidden=true;
    const {createWorld}=await import('./worlds.js');
    world=await createWorld({kind:chapters[chapter].world,scene:worldScene,camera:worldCam,renderer,ui:worldUI,content:chapters[chapter],signal:worldAbort.signal});
    portalOrigin=book.portal();mode='travel';controls();status('');
    await tween(1.5,t=>travel=ease(t));mode='world';worldUI.hidden=false;busy=false;controls();
  }catch(err){console.error(err);cleanWorld();mode='book';busy=false;travel=0;status('作品加载失败，可重新进入。');controls()}
}
function cleanWorld(){worldAbort?.abort();world?.dispose();world=null;worldScene=null;worldCam=null;worldUI.replaceChildren()}
async function exitWorld(){
  if(busy||mode!=='world')return;busy=true;mode='travel';worldUI.hidden=true;controls();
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
  const p=remap(travel,.50,.985);if(!p)return;
  renderer.setRenderTarget(target);renderer.render(worldScene,worldCam);renderer.setRenderTarget(null);
  const pt=portalOrigin.clone().project(camera);iris.uniforms.center.value.set(clamp(.5+.5*pt.x,0,1),clamp(.5+.5*pt.y,0,1));iris.uniforms.aspect.value=camera.aspect;iris.uniforms.radius.value=(Math.hypot(camera.aspect,1)+.02)*p*p;
  renderer.autoClear=false;renderer.render(irisScene,irisCam);renderer.autoClear=true;
}
function frame(now){
  requestAnimationFrame(frame);const elapsed=now-last;last=now;const dt=clamp(elapsed/1000,0,.1);time+=dt;
  if(document.visibilityState==='visible'&&elapsed>0&&elapsed<2000){if(elapsed<160)frames.push(elapsed);if(frames.length>100)frames.shift()}
  if(now-lastQuality>3500&&frames.length>=35){lastQuality=now;const fps=diagnostic.fps;if(fps<33&&dpr>.8){dpr=Math.max(.8,dpr-.2);renderer.setPixelRatio(dpr);resize()}}
  if(anim){const a=anim,t=clamp((now-a.start)/1000/a.duration,0,1);a.draw(t);if(t>=1){anim=null;a.resolve()}}
  if(mode==='intro'&&intro!==introGoal){
    intro=lerp(intro,introGoal,1-Math.exp(-7*dt));if(Math.abs(intro-introGoal)<.002)intro=introGoal;
    if(intro===1){mode='desk';controls()}
  }
  if(mode!=='world'){
    focusSide=lerp(focusSide,portraitSide,1-Math.exp(-7*dt));readingAngle=lerp(readingAngle,chapter?.90:.55,1-Math.exp(-5*dt));
    book.root.position.set(2.82*ease(openPhase),0,3.42*ease(openPhase));orbit=lerp(orbit,orbitGoal,1-Math.exp(-6*dt));moveCamera();
    const reveal=remap(intro,0,.20);
    coverIntro.style.opacity=String(1-reveal);coverIntro.hidden=reveal>=1;
    book.cover.material.userData.match.value=reveal;canopy.rotation.y=envOn?.013*Math.sin(time*.32):0;
    skyLight.shadow.intensity=1-.63*openPhase;
    if(envOn){skyLight.position.x=-3.5+.14*Math.sin(time*.19);skyLight.position.z=1.8+.12*Math.sin(time*.15)}
    updateContacts(openPhase);renderDesk(camera);
  }
  if(world){world.update(dt,time);if(mode==='world')renderer.render(worldScene,worldCam);else if(mode==='travel')renderWorldTransition()}
}
let renderDesk, updateContacts, canopy, coverIntro, orbitGoal=0, orbit=0;
async function boot(){
  renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});dpr=Math.min(devicePixelRatio,1.65);renderer.setPixelRatio(dpr);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.outputColorSpace=T.SRGBColorSpace;scene=new T.Scene();scene.background=new T.Color('#3f4432');camera=new T.PerspectiveCamera(32,1,.012,180);makeIris();resize();addEventListener('resize',resize);
  scene.add(new T.HemisphereLight(0xfff7e6,0xa79783,0.82));skyLight=new T.DirectionalLight(0xffe4bd,1.48);skyLight.position.set(-3.5,7,1.8);skyLight.castShadow=true;skyLight.shadow.mapSize.set(1536,1536);Object.assign(skyLight.shadow.camera,{left:-5.8,right:5.8,top:5.0,bottom:-5.0,near:.4,far:18});skyLight.shadow.normalBias=.003;skyLight.shadow.bias=-.00022;scene.add(skyLight);
  const generator=new T.PMREMGenerator(renderer),room=new RoomEnvironment();environment=generator.fromScene(room,.025);scene.environment=environment.texture;scene.environmentIntensity=.28;room.dispose();generator.dispose();
  const photoCam=new T.PerspectiveCamera(cal.fov,cal.imageWidth/cal.imageHeight,.012,180);photoCam.position.fromArray(cal.position);photoCam.up.fromArray(cal.up);photoCam.lookAt(...cal.target);photoCam.updateMatrixWorld();
  const projector=photoCam.projectionMatrix.clone().multiply(photoCam.matrixWorldInverse);
  const tex=await new T.TextureLoader().loadAsync(publication.cover);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=renderer.capabilities.getMaxAnisotropy();
  [book,studio]=await Promise.all([createBook(scene,tex,projector),new GLTFLoader().loadAsync(publication.studio)]);
  studio.scene.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.castShadow=!/Walnut|Tabletop/i.test(o.name)}});scene.add(studio.scene);
  updateContacts=addContacts(scene,book);
  studio.scene.traverse(o=>{if(o.isMesh&&o.material.name==='Coated blue-grey lens glass'){const glass=new T.MeshPhysicalMaterial({color:'#34484c',metalness:.55,roughness:.105,clearcoat:1,clearcoatRoughness:.055,iridescence:.58,iridescenceIOR:1.48,envMapIntensity:1.6});o.material=glass}});
  renderDesk=gardenFocus(renderer,scene,studio.scene);
  canopy=createCanopy(scene);coverIntro=$('#loading');coverIntro.style.pointerEvents='none';coverIntro.style.boxShadow='0 0 0 100vmax #292b24';
  // The photographic introduction is screen-space only. Punch out the front
  // board so its pixels are supplied by the actual hinged 3D jacket throughout.
  coverIntro.firstElementChild.style.clipPath='polygon(evenodd,0% 0%,100% 0%,100% 100%,0% 100%,0% 0%,31.88% 15.41%,19.86% 79.91%,76.20% 87.46%,81.04% 20.83%,31.88% 15.41%)';
  function fitMatte(){const w=Math.min(innerWidth,innerHeight*cal.imageWidth/cal.imageHeight);
    const h=w*cal.imageHeight/cal.imageWidth;Object.assign(coverIntro.style,{width:w+'px',height:h+'px',left:((innerWidth-w)/2)+'px',top:((innerHeight-h)/2)+'px',right:'auto',bottom:'auto',background:'transparent'});}
  fitMatte();addEventListener('resize',fitMatte);
  if(location.hash==='#film'){
    chapter=chapters.findIndex(c=>c.world==='film');intro=introGoal=openPhase=1;book.open(1);book.change(chapter);book.fold(1);mode='book';
  }else if(location.hash==='#desk'){intro=introGoal=1;mode='desk'}else{mode='intro'}
  controls();last=performance.now();frame(last);readyAt=performance.now();lastQuality=readyAt;
  if(location.hash==='#film')await enterWorld();
}
const ray=new T.Raycaster(),pointer=new T.Vector2();let down=null;
function hits(e,objects){
  pointer.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight);ray.setFromCamera(pointer,camera);return ray.intersectObjects(objects.filter(Boolean),true);
}
canvas.addEventListener('pointerdown',e=>{
  if(busy||mode==='world')return;let handle=mode==='book'&&book.paper.handle&&hits(e,[book.paper.handle]).length>0;down={x:e.clientX,y:e.clientY,handle,startOrbit:orbitGoal,angle:book?.angle||0};canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{if(mode==='desk'&&down&&!busy){orbitGoal=clamp(down.startOrbit+(e.clientX-down.x)*.0027,-.52,.52);return}if(!down?.handle||busy)return;book.dial(down.angle+(e.clientX-down.x-(e.clientY-down.y)*.35)*.018)});
canvas.addEventListener('pointercancel',()=>down=null);
canvas.addEventListener('pointerup',e=>{
  if(!down||busy)return;const d=down;down=null;const dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(d.handle){if(Math.hypot(dx,dy)<6)book.dial(book.angle+Math.PI/4);return}
  if(mode==='intro'){setIntro(Math.abs(dy)>20?(dy<0?1:0):1);return}
  if(mode==='desk'){if(Math.abs(dx)>10)return;if(dy>45){setIntro(0);return}if(hits(e,[book.cover,book.hinge]).length)openBook();return}
  if(mode!=='book')return;
  if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.25){go(chapter+(dx<0?1:-1));return}
  if(Math.hypot(dx,dy)>12)return;
  if(chapter>0&&chapters[chapter].world&&hits(e,[book.paper.root]).length){enterWorld();return}
  const hit=hits(e,[book.right,book.left])[0];if(!hit)return;
  if(chapter===0&&hit.object===book.right){const i=rowFromUV(hit.uv.y);if(i){go(i);return}}
  if(hit.object===book.right&&hit.uv.x>.85)go(chapter+1);else if(hit.object===book.left&&hit.uv.x<.15)go(chapter-1);
});
canvas.addEventListener('wheel',e=>{if(!busy&&['intro','desk'].includes(mode)){e.preventDefault();setIntro(introGoal+e.deltaY*(e.deltaMode===1?.04:.0025))}},{passive:false});
addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(!toc.hidden){toc.hidden=true;return}if(mode==='world')exitWorld();else if(mode==='book')closeBook();return}
  if(busy||e.target.matches('input,select,textarea'))return;
  if(mode==='book'&&['ArrowLeft','ArrowRight','Home'].includes(e.key)){e.preventDefault();go(e.key==='Home'?0:chapter+(e.key==='ArrowRight'?1:-1))}
  if(mode==='intro'&&['ArrowDown','ArrowUp','PageDown'].includes(e.key)){e.preventDefault();setIntro(e.key==='ArrowUp'?0:1)}
  if(mode==='desk'&&e.key==='Enter'&&e.target.tagName!=='BUTTON')openBook();
});
boot().catch(err=>{console.error(err);status('三维作品集载入失败。请使用支持 WebGL 2 的浏览器并刷新。')});
