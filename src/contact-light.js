import * as T from 'three';

// Ground-contact occlusion complements the longer shadows from the directional sun.
function contact(parent,x,z,width,depth,soft,rotation,density=.42){
  const size=new T.Vector2(width/2,depth/2),pad=soft*3;
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
    uniforms:{density:{value:density},halfSize:{value:size},soft:{value:soft}},
    vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 p;uniform float density;uniform vec2 halfSize;uniform float soft;void main(){vec2 d=abs(p)-halfSize;float edge=length(max(d,0.))+min(max(d.x,d.y),0.);float a=density*(1.-smoothstep(-soft,soft*2.,edge));gl_FragColor=vec4(.032,.019,.010,a);
#include <colorspace_fragment>
}`});
  const q=new T.Mesh(new T.PlaneGeometry(width+pad*2,depth+pad*2),mat);
  q.rotation.order='YXZ';q.rotation.x=-Math.PI/2;q.rotation.y=rotation;q.position.set(x,.0015,z);
  parent.add(q);return q;
}
export function addContacts(scene,book){
  contact(book.root,1.61,.012,3.20,book.depth,.07,0,.62);
  const cast=contact(book.root,1.46,.18,3.20,book.depth,.047,0,.47);
  const left=contact(book.root,-1.61,.012,3.20,book.depth,.065,0);
  contact(scene,-.92,-.584,1.27,.42,.115,.89,.74);
  contact(scene,-1.07,-.449,1.27,.49,.21,.89,.36);
  contact(scene,-.9,.916,1.18,.89,.033,-.4,.42);
  return opened=>{cast.material.uniforms.density.value=.47*(1-opened);left.visible=opened>.92};
}

