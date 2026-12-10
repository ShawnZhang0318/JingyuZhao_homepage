import * as T from 'three';

// Render the actual distant orchard through an out-of-focus optical pass.
// Foreground props, pages and their silhouettes are rendered at full resolution.
export function gardenFocus(renderer,scene,studio){
  const orchard=new T.Scene();orchard.background=new T.Color('#495237');
  orchard.add(new T.HemisphereLight(0xffecbb,0x554d32,1.2));
  const sun=new T.DirectionalLight(0xffe09c,1.7);sun.position.set(-4,7,2);orchard.add(sun);
  const far=[];studio.traverse(o=>{if(o.isMesh&&/Orchard foliage|Beyond the table/i.test(o.material?.name))far.push(o)});
  for(const o of far)orchard.attach(o);
  const target=new T.WebGLRenderTarget(192,112,{depthBuffer:true});
  target.texture.colorSpace=T.SRGBColorSpace;
  const quadScene=new T.Scene(),lens=new T.Camera(),filter=new T.ShaderMaterial({uniforms:{img:{value:target.texture},px:{value:new T.Vector2()}},depthWrite:false,depthTest:false,
    vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 uv0;uniform sampler2D img;uniform vec2 px;void main(){vec3 c=vec3(0.);float weight=0.;for(int i=0;i<19;i++){float a=float(i)*2.39996;float r=sqrt(float(i)/18.);vec3 s=texture2D(img,uv0+vec2(cos(a),sin(a))*r*px).rgb;float w=1.+dot(s,vec3(.22,.7,.08))*2.;c+=s*w;weight+=w;}gl_FragColor=vec4(c/weight,1.);
#include <colorspace_fragment>
}`});
  quadScene.add(new T.Mesh(new T.PlaneGeometry(2,2),filter));scene.background=null;
  return cam=>{
    renderer.setRenderTarget(target);renderer.render(orchard,cam);renderer.setRenderTarget(null);
    filter.uniforms.px.value.set(.009,.009*cam.aspect);renderer.render(quadScene,lens);
    renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,cam);renderer.autoClear=true;
  };
}
