import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {buildDisc} from './film-disc.js';
import {makeWindow,makeStage} from './viewer-stage.js';

const clamp=T.MathUtils.clamp,mix=T.MathUtils.lerp,TAU=2*Math.PI;
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const phase=(x,a,b)=>smooth((x-a)/(b-a));
export async function film(ctx,config,state){
  const {scene,camera,renderer,ui,controls}=ctx;
  const loader=new T.TextureLoader(),cache=new Map(),keys=new Set(config.reels.flatMap(r=>r.pairs.flatMap(p=>p.images)));
  await Promise.all([...keys].map(async key=>{const t=await loader.loadAsync(key);t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());cache.set(key,t)}));
  let model;
  try{model=(await new GLTFLoader().loadAsync(config.model)).scene}catch(e){cache.forEach(t=>t.dispose());throw e}
  const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment(),environment=pmrem.fromScene(room,.018);
  scene.environment=environment.texture;scene.environmentIntensity=.22;room.dispose();pmrem.dispose();
  document.body.dataset.world='film';
  const rig=new T.Group();scene.add(rig);rig.add(model);
  scene.background=new T.Color('#070707');scene.add(new T.HemisphereLight(0xfff6e6,0x6f5757,1.38));
  const key=new T.DirectionalLight(0xfff5e7,2.1);key.position.set(-3,5,5);scene.add(key);
  const fill=new T.DirectionalLight(0xd0dfff,1.25);fill.position.set(4,1,3);scene.add(fill);
  // The spring guide is visible through the little trapezoidal inspection port.
  const nickel=new T.MeshStandardMaterial({color:0xc0b6a1,roughness:.29,metalness:.70});
  const axle=new T.Mesh(new T.CylinderGeometry(.018,.018,.53,16),nickel);
  axle.rotation.z=Math.PI/2;axle.position.set(0,.016,.0);rig.add(axle);
  for(const x of [-.15,.11]){
    const roller=new T.Mesh(new T.CylinderGeometry(.035,.035,.12,20),nickel);
    roller.position.set(x,.067,-.006);rig.add(roller);
  }
  const lever=model.getObjectByName('Lever');
  if(!lever)throw new Error('观片器缺少拨杆节点');
  const leverRest=lever.rotation.z;
  const stage=makeStage(scene,config.heading),windows=[makeWindow(scene),makeWindow(scene)];
  const clip=new T.Plane(new T.Vector3(0,1,0),10),previousClip=renderer.localClippingEnabled;renderer.localClippingEnabled=true;
  let selected=clamp(state.disc||0,0,config.reels.length-1);state.frames??={};state.times??={};
  const reel=()=>config.reels[selected],pairIndex=()=>state.frames[selected]||0;
  const slides=()=>reel().pairs.map(p=>p.images.map(src=>cache.get(src)));
  const disc=buildDisc(slides(),clip);rig.add(disc.root);
  const reflections=[-1,1].map(sign=>{
    const m=new T.MeshBasicMaterial({color:0x66615e,transparent:true,opacity:.44,depthWrite:false});
    const o=new T.Mesh(new T.CircleGeometry(.147,48),m);o.position.set(sign*.98,-.26,.46);rig.add(o);return o;
  });
  const video=document.createElement('video');video.playsInline=true;video.muted=true;video.loop=true;video.preload='metadata';
  video.className='world-video-source';video.dataset.purpose='film-viewer';ui.append(video);
  const videoTex=new T.VideoTexture(video);videoTex.colorSpace=T.SRGBColorSpace;
  let load=state.inserted?1:0,goal=load,rotation=pairIndex()*TAU/7,step=null,swap=false,disposed=false,showVideo=false;
  let controlsReady=false,lastAspect=0,spanW=0,spanH=0,layoutW=0,layoutH=0;
  const active=()=>!!step||load!==goal;
  const panel=ui.querySelector('.world-panel');panel.classList.add('film-panel');
  function label(){
    const i=pairIndex(),n=String(i+1).padStart(2,'0');
    controls.describe(reel().title,(goal?n+' / 07　'+reel().pairs[i].title+'　·　':'')+'概念样片');
    panel.dataset.frame=String(i);panel.dataset.disc=String(selected);
  }
  function refresh(){
    label();if(!controlsReady)return;
    panel.dataset.viewer=active()?'moving':load===1?'viewing':'unloaded';
    insert.hidden=load===1;swapBtn.hidden=load===1;advance.hidden=play.hidden=eject.hidden=load!==1;
    for(const b of [insert,swapBtn,advance,play,eject])b.disabled=active();
    play.textContent=video.paused?(video.currentTime>.05?'继续放映':'启动放映'):'暂停放映';
  }
  function showPair(){
    const pair=slides()[pairIndex()];
    windows.forEach((w,i)=>{w.show(i===0&&showVideo&&video.readyState>=2?videoTex:pair[i]);reflections[i].material.map=pair[i];reflections[i].material.needsUpdate=true});
    label();
  }
  function setSource(){video.src=reel().src;video.load();showVideo=false;showPair()}
  ctx.on(video,'loadedmetadata',()=>{const t=state.times[selected]||0;if(t>0)video.currentTime=Math.min(t,video.duration||t)});
  ctx.on(video,'playing',()=>{showVideo=true;showPair();refresh()});ctx.on(video,'pause',()=>{if(!disposed)refresh()});
  function keepTime(){if(video.readyState>=1)state.times[selected]=video.currentTime}
  function insertDisc(){if(active()||load===1)return;goal=1;state.inserted=true;refresh()}
  function ejectDisc(){if(active()||load===0)return;keepTime();video.pause();showVideo=false;goal=0;state.inserted=false;showPair();refresh()}
  function changeDisc(){if(active()||load!==0)return;keepTime();selected=(selected+1)%config.reels.length;state.disc=selected;disc.setPairs(slides());rotation=pairIndex()*TAU/7;setSource();refresh()}
  function nextPair(){if(active()||load!==1)return;video.pause();showVideo=false;
    step={time:0,start:rotation,index:(pairIndex()+1)%7};swap=false;refresh()}
  async function toggle(){if(active()||load!==1)return;if(!video.paused){video.pause();return}try{await video.play()}catch{if(!disposed)controls.describe(reel().title,'未能播放，可再次启动')}}
  const insert=controls.button('装入圆片',insertDisc),swapBtn=controls.button('换圆片',changeDisc),advance=controls.button('拨至下一格',nextPair),
    play=controls.button('启动放映',toggle),eject=controls.button('退出圆片',ejectDisc);
  controlsReady=true;setSource();refresh();
  const ray=new T.Raycaster(),pointer=new T.Vector2();let press=null;
  function hits(e,object){const rect=renderer.domElement.getBoundingClientRect();pointer.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);ray.setFromCamera(pointer,camera);return ray.intersectObject(object,true).length>0}
  ctx.on(renderer.domElement,'pointerdown',e=>{if(!ui.hidden&&!active())press={x:e.clientX,y:e.clientY,on:load===1?hits(e,lever):hits(e,disc.root)}});
  ctx.on(renderer.domElement,'pointercancel',()=>press=null);
  ctx.on(renderer.domElement,'pointerup',e=>{if(!press)return;const p=press;press=null;if(!p.on||ui.hidden)return;
    if(load===1&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<90)nextPair();
    else if(load===0&&e.clientY>=p.y-10)insertDisc();
  });
  ctx.on(window,'keydown',e=>{if(ui.hidden||e.repeat)return;if(e.key==='ArrowRight'&&load===1){e.preventDefault();nextPair()}});
  function layout(){
    lastAspect=camera.aspect;spanH=Math.max(6.20,8.35/lastAspect);spanW=spanH*lastAspect;
    layoutH=Math.min(spanH,7.20);layoutW=Math.min(spanW,layoutH*1.55);
    camera.position.set(0,0,18);camera.lookAt(0,0,0);camera.fov=T.MathUtils.radToDeg(2*Math.atan(spanH/36));camera.updateProjectionMatrix();
  }
  function draw(dt){
    if(camera.aspect!==lastAspect)layout();
    if(load!==goal){const amount=dt/(matchMedia('(prefers-reduced-motion: reduce)').matches?.25:1.35);
      load=goal>load?Math.min(goal,load+amount):Math.max(goal,load-amount);if(load===goal)refresh()}
    let shutter=0;
    if(step){
      step.time+=dt;const p=Math.min(1,step.time/.44);
      lever.rotation.z=leverRest-.34*Math.sin(Math.PI*p);
      rotation=step.start+TAU/7*phase(p,.10,.83);
      shutter=Math.sin(Math.PI*p)**2;
      if(!swap&&p>=.46){state.frames[selected]=step.index;swap=true;showPair()}
      if(p===1){step=null;lever.rotation.z=leverRest;refresh()}
    }
    const lowered=phase(load,0,.68),view=phase(load,.46,1);
    const scale=mix(layoutW*.458/3.2,layoutW*.422/3.2,view);
    rig.scale.setScalar(scale);rig.position.set(0,mix(-layoutH*.366,-layoutH*.319,view),.34);
    // The disc glides behind the front shell. Only its exposed crown remains visible.
    disc.root.position.set(0,mix(2.13,-.43,lowered),-.104);disc.root.rotation.z=rotation;
    clip.constant=-(rig.position.y-.665*scale);
    stage(spanW,spanH,view,layoutW,layoutH);
    const shape=reel().pairs[pairIndex()].format||'PP';
    windows.forEach((w,i)=>{
      const wide=shape[i]==='L',width=layoutW*(wide?.425:.372),height=Math.min(layoutH*(wide?.49:.695),width/(wide?1.32:.69));
      w.pane.scale.set(width,height,1);w.pane.position.set((i?1:-1)*layoutW*.248,layoutH*.025, -.65);
      w.pane.visible=view>.001;w.material.uniforms.aspect.value=width/height;w.material.uniforms.alpha.value=view;w.material.uniforms.shutter.value=shutter;
    });
    reflections.forEach(o=>{o.visible=load>.82});
  }
  layout();draw(0);
  return {update:draw,dispose(){disposed=true;keepTime();video.pause();video.removeAttribute('src');video.load();video.remove();
    delete document.body.dataset.world;scene.environment=null;environment.dispose();renderer.localClippingEnabled=previousClip;videoTex.dispose();cache.forEach(t=>t.dispose());}};
}
