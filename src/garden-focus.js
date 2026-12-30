import * as T from 'three';
import {deskLens} from './desk-lens.js';

// A sloping flower bed in world coordinates. The tabletop and near stems
// occlude it naturally as the camera moves from the jacket to the spread.
function flowerBed(garden){
  const ground=new T.PlaneGeometry(64,52,128,104);
  const pos=ground.attributes.position,uv=ground.attributes.uv;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i);
    const rise=.15*Math.sin(x*1.4+y*.51)+.09*Math.sin(3*x-1.5*y)+.04*Math.cos(4.9*y+x);
    pos.setZ(i,rise);
    uv.setXY(i,.5+x/11.65,.5+y/4.32);
  }
  garden.wrapS=garden.wrapT=T.MirroredRepeatWrapping;
  garden.colorSpace=T.SRGBColorSpace;
  const mat=new T.ShaderMaterial({
    uniforms:{flowers:{value:garden}},side:T.DoubleSide,
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;uniform sampler2D flowers;
      void main(){
        // The bottom sprays are closer to the focus plane than the bushes.
        float depth=smoothstep(.03,.96,st.y);
        vec2 stepUV=vec2(1./2060.,1./764.)*mix(1.8,5.2,depth);
        vec3 petals=vec3(0.);
        for(int i=0;i<7;i++){
          float a=float(i)*2.39996;
          vec2 offset=vec2(cos(a),sin(a))*sqrt(float(i)/6.)*stepUV;
          petals+=texture2D(flowers,st+offset,.95+.62*depth).rgb;
        }
        vec3 light=petals/7.;
        light=mix(light,vec3(dot(light,vec3(.2126,.7152,.0722))),.085);
        gl_FragColor=vec4(light*vec3(.84,.84,.79),1.);
        #include <colorspace_fragment>
      }`
  });
  const bed=new T.Mesh(ground,mat);
  bed.name='Rose garden beyond the desk';
  bed.position.set(2.74,.28,-4.18);bed.rotation.x=-1.02;
  return bed;
}

export function gardenFocus(renderer,scene,studio,garden,book){
  studio.traverse(o=>{
    if(o.isMesh&&/Orchard foliage|Beyond the table/i.test(o.material?.name))o.visible=false;
  });
  const background=new T.Scene();
  background.background=new T.Color('#414c2d');
  background.add(flowerBed(garden));
  scene.background=null;
  const focus=deskLens(renderer,book);
  const render=(cam,open)=>{
    focus.begin();
    renderer.render(background,cam);
    renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,cam);renderer.autoClear=true;
    focus.finish(cam,T.MathUtils.smoothstep(open,0,.81));
  };
  // The book is drawn into a linear light target. Compiling on the default
  // framebuffer would prepare the wrong shader variants for the first fold.
  render.prepare=(object,cam)=>{
    const previous=renderer.getRenderTarget();
    focus.begin();
    try{renderer.compile(object,cam,scene)}
    finally{renderer.setRenderTarget(previous)}
  };
  return render;
}
