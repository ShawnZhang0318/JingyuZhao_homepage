import * as T from 'three';
import {paperStock} from './paper-stock.js';
import {attachmentPoint,flexCard,slicedCard} from './paper-flex.js';

const TAU = Math.PI * 2;
const CENTER = 1.62;
const EDGE = 0.012;
const paperTones = {
  circle: ['#f4ecd6', '#e5dfc9', '#a5b8b6', '#405c68'],
  gallery: ['#f6eddb', '#ead7b8', '#c5ae87', '#918978'],
  arch: ['#f5e5cc', '#dcb19c', '#905647', '#815e54'],
  frames: ['#f3efdc', '#cad3c3', '#8baaa3', '#526c66'],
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
    s.lineTo(a,h-.056);
    s.quadraticCurveTo(0,h+.056,-a,h-.056);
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
    c.strokeRect(8,9,w-16,h-18);
    if(kind==='circle') {
      for(const i of [0,1,5]) {
        c.beginPath();c.ellipse(w*.5,h*.48,w*(.351+i*.006),h*(.398+i*.008),0,0,TAU);c.stroke();
      }
      for(let i=0;i<100;i++){
        const a=i*TAU/100, r=i%5===0?1.10:1.035;
        line(c,w*.5+Math.cos(a)*w*.37,h*.5+Math.sin(a)*h*.42,
          w*.5+Math.cos(a)*w*.37*r,h*.5+Math.sin(a)*h*.42*r);
      }
    } else if (kind==='frames') {
      for(let i=0;i<6;i++){c.lineWidth=i%2?.8:1.8;c.strokeRect(25+i*4,19+i*4,w-50-i*8,h-38-i*8);}
      for(let x=20;x<w-15;x+=14){line(c,x,4,x,9);line(c,x,h-4,x,h-9);}
    } else {
      for(const i of [0,1,6]){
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
    // A rotated halftone screen with variable ink coverage. Let the
    // pattern run right into the die, as it would on a printed sheet.
    c.globalAlpha=.81;
    const pitch=6.2;
    for(let j=-38;j<=38;j++)for(let k=-50;k<=50;k++){
      const x=.5+pitch*(k*.96-j*.28)/w,y=.5+pitch*(k*.28+j*.96)/h;
      if(x<.02||x>.98||y<.032||y>.97)continue;
      const cloud=.5+.23*Math.sin(11*x+7*y+index)+.19*Math.sin(17*y-5*x)+.08*Math.sin(34*x-17*y);
      const wash=T.MathUtils.smoothstep(cloud,.22,.82);
      c.beginPath();c.arc(w*x,h*y,.25+wash*1.94+rand()*.22,0,TAU);c.fill();
    }
    c.globalAlpha=.32;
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
    // Compose the illustration in the visible part of the rear panel.
    c.save();c.translate(0,h*.43);c.scale(1,.57);
    if(kind==='circle') {
      c.fillStyle='#f3e1b3';c.beginPath();c.ellipse(w*.58,h*.34,w*.051,h*.104,0,0,TAU);c.fill();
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
    c.restore();fiber(c,w,h,628);
  });
}

function mesh(geometry,material,parent) {
  const item=new T.Mesh(geometry,material);
  item.castShadow=true;item.receiveShadow=true;parent.add(item);
  return item;
}

function stock(color,map=null) {
  return new T.MeshStandardMaterial({color,map,roughness:.93,metalness:0,
    emissive:color,emissiveMap:map,emissiveIntensity:.34});
}

function cutout(shape,w,h,depth=EDGE) {
  return fabric(new T.ExtrudeGeometry(shape,{depth,steps:1,curveSegments:28,bevelEnabled:false}),w,h);
}

// The lunar insert stays fixed on its pin. Evaluate the lit hemisphere
// on a projected sphere, with an ink-dark reverse and a thin gilt rim.
function lunarInsert(hinge){
  const radius=.365,disc=new T.Shape();
  disc.absarc(0,0,radius,0,TAU);
  const geo=cutout(disc,2*radius,2*radius,.025);
  const uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setY(i,uv.getY(i)+.5);
  const plate=canvasSurface((c,w,h)=>{
    const rand=randomSource(1027);
    // Broad irregular seas and a finer etched grain, in the same place
    // on the disc at every phase.
    c.fillStyle='#ffebba';c.fillRect(0,0,w,h);
    const wash=document.createElement('canvas');
    const ctx=wash.getContext('2d');
    for(const size of [7,15,32,64,128]){
      wash.width=wash.height=size;
      const field=ctx.createImageData(size,size);
      for(let i=0;i<field.data.length;i+=4){
        field.data[i]=127;field.data[i+1]=84;field.data[i+2]=46;
        field.data[i+3]=rand()**3*(size<16?94:41);
      }
      ctx.putImageData(field,0,0);
      c.drawImage(wash,0,0,w,h);
    }
    for(let i=0;i<320;i++){
      const x=rand()*w,y=rand()*h,r=.45+rand()**5*5;
      c.strokeStyle='rgba(122,88,53,.17)';c.lineWidth=.7;
      c.beginPath();c.arc(x,y,r,.3,4);c.stroke();
      c.strokeStyle='rgba(255,249,206,.68)';
      c.beginPath();c.arc(x,y,r,4,6.4);c.stroke();
    }
    fiber(c,w,h,63);
  },256,256);
  const sun={value:new T.Vector3()};
  const face=new T.MeshBasicMaterial({map:plate});
  face.onBeforeCompile=shader=>{
    shader.uniforms.moonSun=sun;
    shader.fragmentShader='uniform vec3 moonSun;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 xy=vMapUv*2.-1.;
      float z=sqrt(max(0.,1.-dot(xy,xy)));
      float incidence=dot(vec3(xy,z),moonSun);
      float penumbra=max(fwidth(incidence)*.65,.022);
      float day=smoothstep(-penumbra,penumbra,incidence);
      vec3 night=vec3(.031,.043,.068)*(.76+.39*z)*outgoingLight.r;
      vec3 lit=outgoingLight*(.73+.27*sqrt(max(0.,incidence)));
      float rim=smoothstep(.962,.999,length(xy));
      outgoingLight=mix(mix(night,lit,day),vec3(.74,.49,.20),rim*.74);
      #include <opaque_fragment>`);
  };
  const insert=mesh(geo,[face,stock('#b89055')],hinge);
  insert.name='Lunar phases';insert.position.set(.048,.84,.061);insert.scale.y=1.105;
  return {insert,phase(t){sun.value.set(Math.sin(TAU*t),0,-Math.cos(TAU*t))}};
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
    if(o.material)for(const m of [].concat(o.material)){materials.add(m);if(m.map)textures.add(m.map);if(m.aoMap)textures.add(m.aoMap);}
  });
  for(const v of [...geometries,...materials,...textures])v.dispose();
}

// Derive the flat score lines from the actual die and its apertures. Because
// they share a hinge there is no hand-off between a drawing and a separate prop.
function score(hinge,shape,material){
  const points=[];
  for(const path of [shape,...shape.holes]){
    const p=path.getPoints(40);
    for(let i=0;i<p.length;i++){
      const a=p[i],b=p[(i+1)%p.length];
      const segments=Math.max(1,Math.ceil(Math.abs(b.y-a.y)/.11));
      for(let j=0;j<segments;j++)for(const t of [j/segments,(j+1)/segments]){
        points.push(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,-.001);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  hinge.add(new T.LineSegments(geometry,material));
  return flexCard(geometry);
}

const radius=.595, dialZ=1.034, tabZ=1.08, travel=1.76;
function die(kind,layer){
  const z=.012-layer*.253, w=2.28-layer*.053, h=1.79+layer*.069;
  const s=cutBoard(w,h,kind);
  if(layer<3){
    const half=(kind==='circle'?.793:kind==='frames'?.921:.787)-layer*.112;
    const centerY=.927-layer*.113;
    s.holes.push(cutPath(kind,half,1.515-layer*.211,centerY));
    if(kind==='gallery'||kind==='arch')for(const side of [-1,1]){
      for(let i=0;i<3;i++){
        const x=side*w*(.433-i*.015),y=h*(.27+i*.19);
        const slot=new T.Path();
        slot.moveTo(x-.029,y);slot.lineTo(x-.029,y+.074);
        slot.absarc(x,y+.074,.029,Math.PI,0,true);
        slot.lineTo(x+.029,y);slot.closePath();s.holes.push(slot);
      }
    }
  }
  if(layer===0&&kind==='circle'){
    for(let i=0;i<12;i++){
      const a=i*TAU/12;
      // These registration holes are only a few pixels wide at reading distance.
      const hole=new T.Path();
      for(let j=0;j<12;j++){
        const theta=-TAU*j/12;
        const x=.946*Math.cos(a)+.018*Math.cos(theta),y=.913+.781*Math.sin(a)+.018*Math.sin(theta);
        if(j)hole.lineTo(x,y);else hole.moveTo(x,y);
      }
      hole.closePath();s.holes.push(hole);
    }
  }
  return {z,w,h,s};
}

// Project the previous die onto this layer to approximate occlusion of
// diffuse skylight. Preserve the little slots as well as the main aperture.
function skylight(kind,layer,w,h){
  const front=die(kind,layer-1).s;
  const matte=canvasSurface((c,width,height)=>{
    c.fillStyle='white';c.fillRect(0,0,width,height);
    c.translate(width*.5,height);c.scale(width/w,-height/h);
    c.translate(-.092,-.165);
    const path=new Path2D();
    for(const contour of [front,...front.holes]){
      const points=contour.getPoints(24);
      path.moveTo(points[0].x,points[0].y);
      for(const pt of points)path.lineTo(pt.x,pt.y);
      path.closePath();
    }
    c.fillStyle='#151515';
    c.filter='blur(7px)';c.fill(path,'evenodd');
  },256,224);
  matte.colorSpace=T.NoColorSpace;
  return matte;
}

function creaseShadow(parent,length){
  const shadow=new T.Mesh(new T.PlaneGeometry(length+.1,.19),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{lift:{value:0}},
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;uniform float lift;
      void main(){
        float x=smoothstep(0.,.04,min(st.x,1.-st.x));
        float d=abs(st.y-.5);
        float a=.32*exp(-26.*d)+.20*exp(-7.*d);
        gl_FragColor=vec4(.072,.034,.014,x*a*lift);
        #include <colorspace_fragment>
      }`
  }));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.001;
  parent.add(shadow);
  return shadow;
}

// Folded mechanisms travel on the deforming sheet. Reuse the same dies and
// page coordinates as the upright leaves, including the user's dial position.
export function flatPrint(kind,base,width,depth,dial,slide=.12){
  if(!paperTones[kind])return base;
  const image=base.image;
  return canvasSurface((c,w,h)=>{
    c.drawImage(image,0,0);
    c.translate(0,h/2);c.scale(w/width,h/depth);c.translate(CENTER-.005,0);
    c.strokeStyle='#78634594';c.lineWidth=.005;
    if(kind==='circle'){
      const face=dialFace();
      c.save();c.translate(0,dialZ);c.rotate(-dial);
      c.save();c.beginPath();c.arc(0,0,radius,0,TAU);c.clip();
      c.drawImage(face.image,-radius,-radius,2*radius,2*radius);c.restore();
      c.fillStyle='#ac6246';c.fillRect(-.05,radius-.056,.1,.113);c.restore();
      face.dispose();
    }else{
      c.fillStyle='#79664e';c.fillRect(-.98,tabZ-.016,1.96,.032);
      c.fillStyle='#b15132';c.fillRect((slide-.5)*travel-.117,tabZ-.0835,.234,.167);
    }
    for(let layer=0;layer<4;layer++){
      const {z,s}=die(kind,layer);
      for(const path of [s,...s.holes]){
        c.beginPath();
        for(const point of path.getPoints(40))c.lineTo(point.x,point.y+z);
        c.closePath();c.stroke();
      }
    }
  },800,940);
}

export function* assemblePaper(chapter) {
  const kind=chapter.type,root=new T.Group(),hinges=[],braces=[];
  root.name='Paper theatre / '+kind;
  const portal=new T.Vector3(CENTER,.92,.025),windows=[];

  const hardware=new T.Group();root.add(hardware);
  let scenery,moon,slider;
  let setting=.12;
  const fittings=[];
  const addFitting=o=>fittings.push({object:o,offset:o.position.z,height:o.position.y});
  let handle=null,ring=null,contact=null;
  const edgeMaterial=stock('#b19b78'),bracing=stock('#aa9473');
  const addHinge=(z,layer,x=CENTER)=>{
    const g=new T.Group();g.position.set(x,.003,z);root.add(g);
    hinges.push({g,layer});return g;
  };
  function addBrace(hinge,x,attachment=.32) {
    const material=bracing;
    const stripGeom=new T.BoxGeometry(.064,.006,1);
    const pieces=[mesh(stripGeom,material,root),mesh(stripGeom,material,root)];
    braces.push({hinge,x,attachment,pieces});
  }
  if(paperTones[kind]){
    const tones=paperTones[kind];
    for(let layer=0;layer<4;layer++){
      const {z,w,h,s}=die(kind,layer);
      const hinge=addHinge(z,layer);
      const drawing=new T.LineBasicMaterial({color:'#786345',transparent:true,depthWrite:false});
      const trace=score(hinge,s,drawing);
      const print=layer===3?vignette(kind):framedPrint(kind,layer,tones[layer]);
      if(layer===3)scenery=print;
      const face=paperStock(stock('#ffffff',print),{layer});
      if(layer)face.aoMap=skylight(kind,layer,w,h);
      const shadow=creaseShadow(root,w);
      shadow.position.set(CENTER,.001,z);
      Object.assign(hinges[layer],{shadow,face});
      // Indirect light falls off inside successive openings.
      face.emissiveIntensity=[.255,.085,.055,.24][layer];
      if(layer===1||layer===2)face.color.multiplyScalar(1-layer*.09);
      // ExtrudeGeometry emits the back cap first. Leave it unprinted so
      // the artwork never shows upside down while the fold is edge-on.
      const geometry=cutout(s,w,h),caps=geometry.groups[0];
      caps.count/=2;
      geometry.addGroup(caps.start+caps.count,caps.count,0);
      caps.materialIndex=2;
      const reverse=stock('#f5efdf');
      reverse.transparent=true;reverse.depthWrite=false;reverse.emissiveIntensity=.03;
      const board=mesh(slicedCard(geometry),[face,edgeMaterial,reverse],hinge);
      Object.assign(hinges[layer],{drawing,trace,reverse,bend:flexCard(board.geometry),board});
      board.name='Creased leaf '+(layer+1);
      windows.push(board);
      if(layer===0||layer===2){addBrace(hinges[layer],-w*.464);addBrace(hinges[layer],w*.464);}
      if(kind==='gallery'&&layer===1){
        moon=lunarInsert(hinge);
        windows.push(moon.insert);
        const plinth=mesh(new T.BoxGeometry(.39,.09,.14),stock('#a58b61'),hinge);
        plinth.position.set(.055,.205,.045);
        const post=mesh(new T.BoxGeometry(.019,.35,.027),edgeMaterial,hinge);
        post.position.set(.048,.405,.06);
        addFitting(moon.insert);addFitting(post);addFitting(plinth);
      }
      if(kind==='circle'&&layer===1){
        // The moving star chart is a separate piece of stock behind the first aperture.
        ring=new T.Group();ring.position.set(0,.80,.028);ring.scale.set(1.195,1.08,1);hinge.add(ring);addFitting(ring);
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
      yield; // One die per idle slice.
    }
    if(kind==='circle'){
      const disk=new T.Shape(),r=radius;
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
      handle=mesh(g,[stock('#ffffff',dialFace()),stock('#9e8366')],hardware);
      handle.material[0].emissiveIntensity=.06;
      handle.name='Rotating paper dial';handle.userData.paperDial=true;
      handle.position.set(CENTER,.002,dialZ);handle.rotation.order='YXZ';handle.rotation.x=-Math.PI/2;
      const tab=mesh(new T.BoxGeometry(.10,.113,.018),stock('#ac6246'),handle);
      tab.position.set(0,-r,.019);tab.userData.paperDial=true;
      const pin=mesh(new T.CylinderGeometry(.034,.038,.018,28),stock('#594332'),hardware);
      pin.position.set(CENTER,.031,dialZ);
    }else{
      // A paper pull-tab runs in a real slot parallel to the crease.
      slider=new T.Group();hardware.add(slider);slider.position.set(CENTER,.012,tabZ);
      const slot=mesh(new T.BoxGeometry(1.96,.005,.032),stock('#79664e'),slider);
      slot.position.y=-.006;
      for(const side of [-1,1]){
        const cap=mesh(new T.BoxGeometry(.05,.007,.06),stock('#b6a78a'),slider);
        cap.position.set(side*.97,-.004,0);
      }
      handle=mesh(new T.BoxGeometry(.234,.031,.167),stock('#b15132'),slider);
      for(let i=-1;i<=1;i++){
        const rib=mesh(new T.BoxGeometry(.009,.004,.09),stock('#edd1a1'),handle);
        rib.position.set(i*.038,.016,0);
      }
      // The invisible grab area extends beyond the narrow printed slot.
      const target=mesh(new T.BoxGeometry(2.04,.04,moon?.68:.32),new T.MeshBasicMaterial({visible:false}),slider);
      if(moon)target.position.z=-.14;
      target.castShadow=target.receiveShadow=false;
    }
  } else if(kind==='branch'){
    contact=addHinge(-.42,0,2.02);
    mesh(cutout(branchSilhouette(),2,1.6,.018),stock('#47544a'),contact);
    const base=new T.Shape();base.moveTo(-.48,0);base.quadraticCurveTo(0,.12,.54,0);base.closePath();
    mesh(cutout(base,1.1,.14,.025),stock('#83745b'),contact);
  }

  // Keep the hardware clear of the folded stack's shadow until it opens.
  const dialShadow={value:0};
  if(kind==='circle')paperStock(handle.material[0],{lift:dialShadow});
  // Rear leaves lift first and settle last on the way down. The printed
  // face stays opaque throughout. Only the tracing on the unprinted back
  // recedes as the cut edge turns past the viewer.
  function setFold(progress) {
    const t=T.MathUtils.clamp(progress,0,1);
    const lift=T.MathUtils.smoothstep(t,.12,.79);
    dialShadow.value=T.MathUtils.smoothstep(t,.23,.58);
    root.visible=!!handle || (!!contact && lift>0);
    for(const h of hinges){
      const {g,layer,board}=h;
      const delay=(3-layer)*.033;
      const step=T.MathUtils.smoothstep(t,.105+delay,.742+delay);
      const wave=Math.sin(Math.PI*step);
      const settle=T.MathUtils.smoothstep(t,.742+delay,1);
      const recoil=.031*step*(1-settle);
      const bend=.224*wave+.028*step-.052*step*Math.sin(Math.PI*settle);
      const twist=.046*wave+.009*step;
      g.position.y=.0015+(.014+layer*.013)*(1-step);
      g.rotation.x=(1-step)*Math.PI/2-step*(.065+layer*.009)-.175*wave-recoil;
      if(board){
        board.visible=step>0;
        h.shadow.material.uniforms.lift.value=T.MathUtils.smoothstep(step,0,.69);
        h.face.aoMapIntensity=.89*T.MathUtils.smoothstep(step,.23,.96);
        h.drawing.opacity=.35*(1-T.MathUtils.smoothstep(step,.32,.72));
        h.reverse.opacity=.95*T.MathUtils.smoothstep(step,.04,.58);
        h.curvature=bend;h.twist=twist;
        if(h.drawing.opacity>0)h.trace(bend,twist);
        if(board.visible)h.bend(bend,twist);
      }
    }
    // The spacer folds flat with the leaf. Even the shallow rim and the
    // little moon are carried by the same hinge as their backing card.
    const fit=T.MathUtils.smoothstep(t,.28,.65);
    for(const {object,offset,height} of fittings){
      const leaf=hinges[1];
      const point=attachmentPoint(leaf.curvature+leaf.twist*object.position.x,height,offset*fit);
      object.visible=fit>0;object.scale.z=fit;
      object.position.y=point.y;object.position.z=point.z;
      object.rotation.x=point.angle;
    }

    for(const {hinge:leaf,x,attachment,pieces} of braces){
      const hinge=leaf.g,angle=hinge.rotation.x;
      const foot=attachmentPoint(leaf.curvature+x*leaf.twist,attachment);
      const fy=.003,fz=hinge.position.z-.116;
      const ty=hinge.position.y+foot.y*Math.cos(angle)-foot.z*Math.sin(angle);
      const tz=hinge.position.z+foot.y*Math.sin(angle)+foot.z*Math.cos(angle);
      const dy=ty-fy,dz=tz-fz,dist=Math.max(.001,Math.hypot(dy,dz));
      const arm=(attachment+.116)/2;
      const offset=Math.sqrt(Math.max(0,arm*arm-dist*dist/4));
      const my=(fy+ty)/2+offset*dz/dist,mz=(fz+tz)/2-offset*dy/dist;
      const points=[[fy,fz],[my,mz],[ty,tz]];
      for(let i=0;i<2;i++){
        const [ay,az]=points[i],[by,bz]=points[i+1],part=pieces[i];
        part.visible=lift>.14;
        part.position.set(hinge.position.x+x,(ay+by)/2,(az+bz)/2);
        part.scale.z=Math.hypot(by-ay,bz-az);part.rotation.x=-Math.atan2(by-ay,bz-az);
      }
    }
  }
  function setDial(value){
    if(!ring)return;
    handle.rotation.y=value;
    ring.rotation.z=-value;
    scenery.offset.x=.147*Math.sin(value);
  }
  function setSlide(value){
    if(!slider)return;
    setting=T.MathUtils.clamp(value,0,1);
    handle.position.x=(setting-.5)*travel;
    if(moon)moon.phase(setting);
    else scenery.offset.x=(.5-setting)*.42;
  }
  setSlide(setting);
  return {root,portal,windows,handle,slider,setFold,setDial,setSlide,get slide(){return setting},dispose(){
    disposeTree(root);edgeMaterial.dispose();bracing.dispose();root.clear();root.removeFromParent();
  }};
}
