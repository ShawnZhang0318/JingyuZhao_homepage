import * as T from 'three';

function fabric(){
  const c=document.createElement('canvas');c.width=c.height=256;
  const g=c.getContext('2d'),img=g.createImageData(256,256);let s=853;
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    s=(Math.imul(s,1664525)+1013904223)>>>0;
    const weave=((x>>2)+(y>>2))%2?Math.sin(x*Math.PI/2):Math.cos(y*Math.PI/2);
    const light=(s/4294967296-.5)*12+weave*9-(x%4===0||y%4===0?7:0),i=4*(y*256+x);
    img.data[i]=66+light;img.data[i+1]=43+light*.82;img.data[i+2]=40+light*.77;img.data[i+3]=255;
  }g.putImageData(img,0,0);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;return tex;
}
function titleInk(text){
  const c=document.createElement('canvas');c.width=1024;c.height=256;
  const g=c.getContext('2d');g.textAlign='center';g.textBaseline='middle';g.fillStyle='#49aee2';
  g.font='italic 174px "Freestyle Script","French Script MT","Brush Script MT",Georgia,serif';g.translate(512,132);const measured=g.measureText(text).width;g.scale(920/measured,1);g.fillText(text,0,0);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
export function makeStage(scene,label){
  const clothTex=fabric(),cloth=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:clothTex,transparent:true,depthWrite:false}));cloth.position.z=-2;scene.add(cloth);
  const stars=new T.Group();scene.add(stars);
  const star=new T.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?.45:1;if(i)star.lineTo(r*Math.cos(a),r*Math.sin(a));else star.moveTo(r*Math.cos(a),r*Math.sin(a))}star.closePath();
  const geo=new T.ExtrudeGeometry(star,{depth:.035,bevelEnabled:false});
  // The cut-paper stars frame the viewer, leaving the central insertion track clear.
  for(const [x,y,size,color] of [[-.41,.36,.15,0xd8e9f5],[-.31,.28,.095,0x9ac6ef],[-.44,.08,.12,0xb2d8f5],[-.32,.04,.13,0xa0c6eb],[-.39,-.29,.13,0xf0d7b6],[.33,.34,.14,0xc2ddff],[.45,.23,.14,0xa6c8ee],[.35,.00,.12,0xf0daba],[.45,-.24,.14,0x99c9f2],[.29,-.29,.095,0xf3debf],[-.17,.43,.085,0xf2debf],[.18,.40,.09,0x92b8db]]){
    const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.94,transparent:true}));m.userData={x,y,size};m.rotation.z=x*11;m.position.z=-1.90;stars.add(m);
  }
  const title=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:titleInk(label),transparent:true,depthWrite:false,depthTest:false}));scene.add(title);title.position.z=1.0;title.renderOrder=3;
  return (w,h,loaded,artW,artH)=>{
    cloth.scale.set(w*1.23,h*1.24,1);clothTex.repeat.set(w*.66,h*.66);cloth.material.opacity=1-loaded;
    stars.visible=cloth.visible=loaded<.999;
    for(const m of stars.children){m.position.x=m.userData.x*artW;m.position.y=m.userData.y*artH;m.scale.setScalar(m.userData.size*Math.min(w/8,1.4));m.material.opacity=1-loaded}
    const tw=artW*.325;title.scale.set(tw,tw*.25,1);title.position.y=artH*.408;
  };
}
export function makeWindow(scene){
  const material=new T.ShaderMaterial({uniforms:{image:{value:null},alpha:{value:0},aspect:{value:1},imageAspect:{value:1},shutter:{value:0}},transparent:true,depthWrite:false,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D image;uniform float alpha,aspect,imageAspect,shutter;varying vec2 v;
    void main(){vec2 p=v-.5;vec2 q=abs(p*vec2(aspect,1.))-vec2(.5*aspect,.5)+.12;
    float edge=length(max(q,0.))+min(max(q.x,q.y),0.)-.12;
    float opening=1.-smoothstep(-.035,.001,edge);
    vec2 crop=vec2(min(1.,aspect/imageAspect),min(1.,imageAspect/aspect));
    vec3 color=texture2D(image,p*crop+.5).rgb;
    float vignette=1.-.27*pow(min(1.,length(p)*1.45),3.);
    gl_FragColor=vec4(color*vignette*(1.-shutter*.94),opening*alpha);
#include <colorspace_fragment>
}`});
  const pane=new T.Mesh(new T.PlaneGeometry(1,1),material);pane.position.z=-.65;scene.add(pane);
  return {pane,material,show(texture){material.uniforms.image.value=texture;const img=texture.image;material.uniforms.imageAspect.value=(img.videoWidth||img.width||1)/(img.videoHeight||img.height||1)}};
}
