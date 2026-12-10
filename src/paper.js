import * as T from 'three';

const TAU = Math.PI * 2;
const CENTER = 1.62;
const EDGE = 0.014;
const paperTones = {
  circle: ['#d9cfaa', '#9caeaa', '#677d7e', '#405c68'],
  gallery: ['#decfab', '#bfab86', '#b3af9e', '#918978'],
  arch: ['#ebd8b2', '#d4ae89', '#a57661', '#815e54'],
  frames: ['#efe5cc', '#c4c8b1', '#91a89b', '#526c66'],
};
const accents = { circle:'#294a57', gallery:'#65523c', arch:'#733f30', frames:'#2e544a' };

function randomSource(seed) {
  return () => ((seed = (Math.imul(1664525,seed) + 1013904223) >>> 0) / 4294967296);
}

function canvasSurface(draw, width=512, height=320) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function line(c,x,y,u,v) {
  c.beginPath(); c.moveTo(x,y); c.lineTo(u,v); c.stroke();
}

function fiber(c,w,h,seed) {
  const rand = randomSource(seed);
  for (let i=0;i<3600;i++) {
    c.fillStyle = i%3 ? 'rgba(65,42,22,.06)' : 'rgba(255,250,219,.23)';
    c.fillRect(rand()*w,rand()*h,rand()*3+.4,rand()+.3);
  }
}

function cutPath(kind,halfWidth,height,centerY) {
  const p = new T.Path();
  const y = centerY;
  if (kind==='circle') {
    p.absellipse(0,y,halfWidth,height*.46,0,TAU,true);
  } else if (kind==='frames') {
    const bottom=y-height*.46,top=y+height*.46,r=.035;
    p.moveTo(-halfWidth+r,bottom); p.lineTo(halfWidth-r,bottom);
    p.quadraticCurveTo(halfWidth,bottom,halfWidth,bottom+r);
    p.lineTo(halfWidth,top-r); p.quadraticCurveTo(halfWidth,top,halfWidth-r,top);
    p.lineTo(-halfWidth+r,top); p.quadraticCurveTo(-halfWidth,top,-halfWidth,top-r);
    p.lineTo(-halfWidth,bottom+r); p.quadraticCurveTo(-halfWidth,bottom,-halfWidth+r,bottom);
  } else {
    const bottom=y-height*.48,spring=y+height*.02,cap=y+height*.49;
    p.moveTo(-halfWidth,bottom);p.lineTo(halfWidth,bottom);p.lineTo(halfWidth,spring);
    p.bezierCurveTo(halfWidth,spring+(cap-spring)*.60,halfWidth*.56,cap,0,cap);
    p.bezierCurveTo(-halfWidth*.56,cap,-halfWidth,spring+(cap-spring)*.60,-halfWidth,spring);
    p.closePath();
  }
  return p;
}

function cutBoard(w,h,kind) {
  const s=new T.Shape(), a=w/2,corner=.025;
  s.moveTo(-a+corner,0); s.lineTo(a-corner,0);s.quadraticCurveTo(a,0,a,corner);
  if (kind==='gallery') {
    s.lineTo(a,h*.82);s.lineTo(a*.84,h*.82);s.lineTo(a*.84,h*.90);
    s.lineTo(-a*.09,h);s.lineTo(-a*.86,h*.90);s.lineTo(-a*.86,h*.82);s.lineTo(-a,h*.82);
  } else if (kind==='arch') {
    s.lineTo(a,h*.70);s.lineTo(a*.90,h*.70);
    s.bezierCurveTo(a*.74,h*.89,a*.34,h,0,h);
    s.bezierCurveTo(-a*.34,h,-a*.74,h*.89,-a*.90,h*.70);s.lineTo(-a,h*.70);
  } else {
    s.lineTo(a,h-.048);s.quadraticCurveTo(a,h,a-.05,h);
    s.lineTo(-a+.05,h);s.quadraticCurveTo(-a,h,-a,h-.048);
  }
  s.lineTo(-a,corner);s.quadraticCurveTo(-a,0,-a+corner,0);s.closePath();
  return s;
}

function fabric(geom,w,h) {
  // Shape xy coordinates are also source UVs in front and rear cap groups.
  const pos=geom.getAttribute('position'),uv=geom.getAttribute('uv');
  for(const group of geom.groups) {
    if(group.materialIndex!==0)continue;
    for(let i=group.start;i<group.start+group.count;i++)uv.setXY(i,pos.getX(i)/w+.5,pos.getY(i)/h);
  }
  return geom;
}

function framedPrint(kind,index,base) {
  return canvasSurface((c,w,h)=>{
    const ink=accents[kind], rand=randomSource(311+index*63+kind.length);
    c.fillStyle=base;c.fillRect(0,0,w,h);
    c.strokeStyle=ink;c.fillStyle=ink;
    c.globalAlpha=.55;c.lineWidth=1.1;
    c.strokeRect(8,9,w-16,h-18);c.strokeRect(13,14,w-26,h-28);
    if(kind==='circle') {
      for(let i=0;i<13;i++) {
        c.beginPath();c.ellipse(w*.5,h*.53,w*(.239+i*.012),h*(.254+i*.013),0,0,TAU);c.stroke();
      }
      for(let i=0;i<100;i++){
        const a=i*TAU/100, r=i%5===0?1.10:1.035;
        line(c,w*.5+Math.cos(a)*w*.387,h*.53+Math.sin(a)*h*.42,
          w*.5+Math.cos(a)*w*.387*r,h*.53+Math.sin(a)*h*.42*r);
      }
    } else if (kind==='frames') {
      for(let i=0;i<6;i++){c.lineWidth=i%2?.8:1.8;c.strokeRect(25+i*4,19+i*4,w-50-i*8,h-38-i*8);}
      for(let x=20;x<w-15;x+=14){line(c,x,4,x,9);line(c,x,h-4,x,h-9);}
    } else {
      for(let i=0;i<10;i++){
        const x=49+i*4,y=50+i*2.2;
        c.beginPath();c.moveTo(x,h-22);c.lineTo(x,h*.55);
        c.bezierCurveTo(x,y,w*.34,y-16,w*.5,y-16);
        c.bezierCurveTo(w*.66,y-16,w-x,y,w-x,h*.55);c.lineTo(w-x,h-22);c.stroke();
      }
      for(let k=0;k<2;k++)for(let i=0;i<6;i++){
        const x=k===0?15+i*4:w-15-i*4;
        line(c,x,h*.41,x,h*.83);
      }
    }
    c.globalAlpha=.37;
    for(let j=0;j<1380;j++){
      const x=rand()*w,y=rand()*h;
      if(Math.min(x,w-x)<w*.17||y<h*.19)c.fillRect(x,y,1.2,1.2);
    }
    c.globalAlpha=.86;c.textAlign='left';c.font='11px Georgia';
    c.fillText(['I','II','III','IV'][index],23,h-16);
    c.textAlign='right';c.font='8px monospace';c.fillText('B B  /  '+String(index+1).padStart(2,'0'),w-23,h-16);
    c.globalAlpha=1;fiber(c,w,h,index+10);
  });
}

function botanical(c,x,y,length,angle,depth,rand) {
  if(depth<=0)return;
  const a=angle+(rand()-.5)*.21,u=x+Math.cos(a)*length,v=y+Math.sin(a)*length;
  c.lineWidth=depth*.55;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo((x+u)*.5+3,(y+v)*.5,u,v);c.stroke();
  if(depth<4)for(let k=0;k<3;k++){
    const t=(k+1)/4,side=k%2?1:-1,px=x+(u-x)*t,py=y+(v-y)*t;
    c.save();c.translate(px,py);c.rotate(a+side*.58);c.beginPath();c.ellipse(7,0,9,2.1,0,0,TAU);c.fill();c.restore();
  }
  botanical(c,u,v,length*(.65+rand()*.10),a-.39,depth-1,rand);
  botanical(c,u,v,length*(.61+rand()*.12),a+.47,depth-1,rand);
}

function vignette(kind) {
  return canvasSurface((c,w,h)=>{
    const rand=randomSource(168+kind.length);
    const themes={circle:['#243b48','#859492'],gallery:['#323d46','#847768'],arch:['#342e32','#8e6e5b'],frames:['#243e40','#46716c']};
    const [dark,light]=themes[kind];
    const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,dark);sky.addColorStop(1,light);
    c.fillStyle=sky;c.fillRect(0,0,w,h);
    if(kind==='circle') {
      c.fillStyle='#f3e1b3';c.beginPath();c.arc(w*.58,h*.34,h*.09,0,TAU);c.fill();
      c.fillStyle='#253a43';let x=-12;
      while(x<w){const b=8+rand()*18,y=h*(.56-rand()*.16);c.fillRect(x,y,b,h*.62-y);
        c.fillStyle='#ddc594';for(let i=0;i<3;i++)if(rand()>.35)c.fillRect(x+rand()*b,y+4+rand()*12,1.7,2);
        c.fillStyle='#253a43';x+=b;}
      c.fillStyle='#a69b7d';c.fillRect(0,h*.59,w,1.4);
      for(let j=0;j<440;j++){const y=h*(.61+rand()*.36),x=rand()*w;c.fillStyle=Math.abs(x-w*.58)<w*.14?'#b5b19a':'#697e81';c.fillRect(x,y,2+rand()*13,.8);}
      c.strokeStyle='#3a4948';c.fillStyle='#3a4948';botanical(c,42,h,38,-1.25,5,rand);
    } else if(kind==='gallery') {
      c.strokeStyle='#c7b58f';c.lineWidth=1.1;
      for(let i=0;i<8;i++){c.beginPath();c.ellipse(w*.5,h*.75,27+i*29,10+i*15,-.24,0,TAU);c.stroke();}
      for(let i=0;i<68;i++){c.fillStyle='#e1ce9f';c.fillRect(rand()*w,rand()*h*.80,1.5,1.5);}
    } else if(kind==='arch') {
      c.fillStyle='#bfa17a';c.fillRect(0,h*.71,w,3);
      c.fillStyle='#c9b58f';c.beginPath();c.moveTo(w*.24,h*.62);c.lineTo(w*.78,h*.13);c.lineTo(w*.78,h*.72);c.fill();
      c.fillStyle='#554c46';c.fillRect(w*.30,h*.53,w*.16,h*.14);
      for(const x of [.31,.44]){c.beginPath();c.arc(w*x,h*.51,h*.085,0,TAU);c.fill();c.strokeStyle='#c2ac83';c.lineWidth=2;c.stroke();
        for(let i=0;i<5;i++){const a=i*TAU/5;c.beginPath();c.arc(w*x+Math.cos(a)*h*.05,h*.51+Math.sin(a)*h*.05,2.7,0,TAU);c.stroke();}}
      c.fillRect(w*.38,h*.66,3,h*.22);
    } else {
      c.fillStyle='#dad7b0';c.strokeStyle='#e4deb8';
      botanical(c,w*.46,h*1.05,h*.27,-1.45,6,rand);
      c.strokeStyle='#b6c4a6';c.fillStyle='#afc0a1';botanical(c,w*.43,h*.99,h*.20,-1.98,5,rand);
    }
    fiber(c,w,h,628);
  });
}

function mesh(geometry,material,parent) {
  const item=new T.Mesh(geometry,material);
  item.castShadow=true;item.receiveShadow=true;parent.add(item);
  return item;
}

function stock(color,map=null) {
  return new T.MeshStandardMaterial({color,map,roughness:.95,metalness:0});
}

function cutout(shape,w,h,depth=EDGE) {
  return fabric(new T.ExtrudeGeometry(shape,{depth,steps:1,curveSegments:28,bevelEnabled:false}),w,h);
}

function moonShape(r) {
  const s=new T.Shape();
  s.moveTo(.14*r,.985*r);
  s.bezierCurveTo(-1.26*r,.83*r,-1.25*r,-.92*r,.16*r,-r);
  s.bezierCurveTo(.72*r,-.94*r,.94*r,-.53*r,.99*r,-.31*r);
  s.bezierCurveTo(-.15*r,-1.00*r,-.68*r,.32*r,.14*r,.985*r);
  return s;
}

function branchSilhouette() {
  const silhouettes=[],rand=randomSource(273);
  function twig(x,y,length,angle,r,depth) {
    const a=angle+(rand()-.5)*.23,u=x+Math.cos(a)*length,v=y+Math.sin(a)*length;
    const nx=-Math.sin(a),ny=Math.cos(a),s=new T.Shape();
    s.moveTo(x+nx*r,y+ny*r);s.quadraticCurveTo((x+u)/2+nx*r*1.2,(y+v)/2+ny*r*1.2,u+nx*r*.6,v+ny*r*.6);
    s.lineTo(u-nx*r*.55,v-ny*r*.55);s.lineTo(x-nx*r,y-ny*r);s.closePath();silhouettes.push(s);
    if(depth>0){twig(u,v,length*(.67+rand()*.09),a+.35+rand()*.33,r*.72,depth-1);
      twig(u,v,length*(.55+rand()*.14),a-.53-rand()*.34,r*.57,depth-1);}
  }
  twig(0,0,.45,1.41,.045,5);twig(.03,.12,.32,.62,.026,4);
  return silhouettes;
}

function dialFace() {
  return canvasSurface((c,w,h)=>{
    const center=w/2,rad=w*.46;c.fillStyle='#e8ddc1';c.fillRect(0,0,w,h);
    c.strokeStyle='#485953';c.fillStyle='#485953';c.lineWidth=1.8;
    for(const f of [.97,.89,.64,.18]){
      c.beginPath();c.arc(center,center,rad*f,0,TAU);c.stroke();
    }
    c.textAlign='center';c.textBaseline='middle';c.font='15px Georgia';
    for(let i=0;i<72;i++){
      const a=i/72*TAU;c.save();c.translate(center,center);c.rotate(a);
      line(c,0,-rad*.89,0,-rad*(i%6===0?.72:.83));
      if(i%6===0)c.fillText(String(i*5),0,-rad*.55);c.restore();
    }
    c.fillStyle='#435955';c.beginPath();c.arc(center,center,8,0,TAU);c.fill();fiber(c,w,h,963);
  },256,256);
}

function disposeTree(root) {
  const geometries=new Set(),materials=new Set(),textures=new Set();
  root.traverse(o=>{
    if(o.geometry)geometries.add(o.geometry);
    if(o.material)for(const m of [].concat(o.material)){materials.add(m);if(m.map)textures.add(m.map);}
  });
  for(const v of [...geometries,...materials,...textures])v.dispose();
}

export function createPaper(chapter) {
  const kind=chapter.type,root=new T.Group(),hinges=[],braces=[];
  root.name='Paper theatre / '+kind;
  const portal=new T.Vector3(CENTER,.67,-.35);
  let handle=null,ring=null,contact=null;
  const edgeMaterial=stock('#ae9877'),bracing=stock('#b9a98a');
  const addHinge=(z,layer,x=CENTER)=>{
    const g=new T.Group();g.position.set(x,.021+layer*.009,z);root.add(g);
    hinges.push({g,layer});return g;
  };
  function addBrace(hinge,x,attachment=.48) {
    const material=bracing;
    const stripGeom=new T.BoxGeometry(.058,.012,1);
    const pieces=[mesh(stripGeom,material,root),mesh(stripGeom,material,root)];
    braces.push({hinge,x,attachment,pieces});
  }
  if(paperTones[kind]){
    const tones=paperTones[kind];
    for(let layer=0;layer<4;layer++){
      const z=.22-layer*.235, w=2.08-layer*.085, h=1.03+layer*.104;
      const hinge=addHinge(z,layer);
      const s=cutBoard(w,h,kind);
      if(layer<3){
        const half=(kind==='circle'?.615:kind==='frames'?.765:.695)-layer*.045;
        const centerY=.54+layer*.033;
        s.holes.push(cutPath(kind,half,.82-layer*.025,centerY));
        if(kind==='gallery'||kind==='arch')for(const side of [-1,1]){
          const slot=new T.Path();slot.absellipse(side*(w*.424),h*.60,.032,.083,0,TAU,true);s.holes.push(slot);
        }
      }
      const print=layer===3?vignette(kind):framedPrint(kind,layer,tones[layer]);
      const board=mesh(cutout(s,w,h),[stock('#ffffff',print),edgeMaterial],hinge);
      board.name='Creased leaf '+(layer+1);
      if(layer===0||layer===2){addBrace(hinge,-w*.464);addBrace(hinge,w*.464);}
      if(kind==='gallery'&&layer===1){
        const lunar=mesh(cutout(moonShape(.24),.56,.7,.027),stock('#dfbd78'),hinge);
        lunar.position.set(.06,.54,.06);
        const plinth=mesh(new T.BoxGeometry(.39,.09,.14),stock('#a58b61'),hinge);
        plinth.position.set(.055,.205,.045);
        const post=mesh(new T.BoxGeometry(.019,.17,.027),edgeMaterial,hinge);
        post.position.set(.048,.32,.06);
      }
      if(kind==='circle'&&layer===1){
        // The moving star chart is a separate piece of stock behind the first aperture.
        ring=new T.Group();ring.position.set(0,.55,.028);ring.scale.set(1,.69,1);hinge.add(ring);
        const outer=new T.Shape();outer.absarc(0,0,.55,0,TAU);
        const hole=new T.Path();hole.absarc(0,0,.526,0,TAU,true);outer.holes.push(hole);
        const rim=mesh(cutout(outer,1.1,1.1,.011),stock('#d2b884'),ring);
        const markers=[];
        for(let i=0;i<4;i++){
          const star=new T.Shape();for(let j=0;j<8;j++){
            const a=j*TAU/8,r=j%2?.014:.039;const x=Math.cos(i*1.38)*.521+Math.cos(a)*r,y=Math.sin(i*1.38)*.521+Math.sin(a)*r;
            if(j===0)star.moveTo(x,y);else star.lineTo(x,y);
          }star.closePath();markers.push(star);
        }
        mesh(cutout(markers,1.1,1.1,.012),rim.material,ring);
      }
    }
    if(kind==='circle'){
      const disk=new T.Shape(),r=.39;
      for(let i=0;i<144;i++){
        const a=TAU*i/144, radius=r*(i%4===0?.985:1);
        const x=Math.cos(a)*radius,y=Math.sin(a)*radius;
        if(i===0)disk.moveTo(x,y);else disk.lineTo(x,y);
      }
      disk.closePath();
      const g=cutout(disk,r*2,r*2,.018);
      const uv=g.getAttribute('uv'),pos=g.getAttribute('position');
      for(const group of g.groups)if(group.materialIndex===0){
        for(let i=group.start;i<group.start+group.count;i++)uv.setXY(i,pos.getX(i)/(2*r)+.5,pos.getY(i)/(2*r)+.5);
      }
      handle=mesh(g,[stock('#ffffff',dialFace()),edgeMaterial],root);
      handle.name='Rotating paper dial';handle.userData.paperDial=true;
      handle.position.set(CENTER,.03,.85);handle.rotation.order='YXZ';handle.rotation.x=-Math.PI/2;
      const tab=mesh(new T.BoxGeometry(.10,.113,.018),stock('#ac6246'),handle);
      tab.position.set(0,-r,.019);tab.userData.paperDial=true;
    }
  } else if(kind==='branch'){
    contact=addHinge(-.42,0,2.02);
    mesh(cutout(branchSilhouette(),2,1.6,.018),stock('#47544a'),contact);
    const base=new T.Shape();base.moveTo(-.48,0);base.quadraticCurveTo(0,.12,.54,0);base.closePath();
    mesh(cutout(base,1.1,.14,.025),stock('#83745b'),contact);
  }

  function setFold(progress) {
    const t=T.MathUtils.clamp(progress,0,1);
    root.visible=t>.002 && kind!=='index';
    for(const {g,layer} of hinges){
      const delay=layer*.023,step=T.MathUtils.clamp((t-delay)/(1-delay),0,1);
      const eased=step*step*(3-2*step);
      g.rotation.x=(1-eased)*Math.PI/2+eased*(.011*layer-.022);
    }
    if(handle)handle.visible=t>.58;
    // Two equal-length creased stays span the fixed foot and a rotating paper leaf.
    // Their free crease rises between the two attachment points as the page opens.
    for(const {hinge,x,attachment,pieces} of braces){
      const fy=.027,fz=hinge.position.z-.108;
      const ty=hinge.position.y+attachment*Math.cos(hinge.rotation.x);
      const tz=hinge.position.z+attachment*Math.sin(hinge.rotation.x);
      const dy=ty-fy,dz=tz-fz,dist=Math.max(.001,Math.hypot(dy,dz));
      const normalOffset=Math.sqrt(Math.max(0,.305*.305-dist*dist/4))*t;
      const my=(fy+ty)/2+normalOffset*dz/dist,mz=(fz+tz)/2-normalOffset*dy/dist;
      const points=[[fy,fz],[my,mz],[ty,tz]];
      for(let i=0;i<2;i++){
        const [ay,az]=points[i],[by,bz]=points[i+1],part=pieces[i];
        part.position.set(hinge.position.x+x,(ay+by)/2,(az+bz)/2);
        part.scale.z=Math.hypot(by-ay,bz-az);part.rotation.x=-Math.atan2(by-ay,bz-az);
      }
    }
  }
  function setDial(value){
    if(handle)handle.rotation.y=value;
    if(ring)ring.rotation.z=-value;
  }
  setFold(1);
  return {root,portal,handle,setFold,setDial,dispose(){
    disposeTree(root);edgeMaterial.dispose();bracing.dispose();root.clear();root.removeFromParent();
  }};
}
