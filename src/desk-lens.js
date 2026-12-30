import * as T from 'three';

// Keep the book's plane sharp. Objects rising toward the lens leave that plane
// faster than the paper, like a tilted focus plane in a still life.
export function deskLens(renderer,book){
  const size=new T.Vector2(),view=new T.Camera(),screen=new T.Scene();
  const image=new T.WebGLRenderTarget(1,1,{samples:Math.min(4,renderer.capabilities.maxSamples),
    depthTexture:new T.DepthTexture(1,1)});
  image.texture.colorSpace=T.SRGBColorSpace;
  const u={
    plate:{value:image.texture},zBuffer:{value:image.depthTexture},size:{value:size},
    invPV:{value:new T.Matrix4()},reading:{value:0},
    binding:{value:book.root.position},halfSpread:{value:new T.Vector2(book.width,book.depth*.5)}
  };
  const mat=new T.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
    varying vec2 st;
    uniform sampler2D plate,zBuffer;
    uniform vec2 size,halfSpread;
    uniform vec3 binding;
    uniform float reading;
    uniform mat4 invPV;
    void main(){
      float z=texture2D(zBuffer,st).x;
      vec4 p=invPV*vec4(st*2.-1.,z*2.-1.,1.);
      vec3 world=p.xyz/p.w;
      // The spread and its upright cuts stay in focus, including when the
      // camera pitches down. Do not blur petals onto the ink or the dials.
      vec2 outside=abs(world.xz-binding.xz)-halfSpread;
      float rear=smoothstep(1.12,1.78,-world.z)*smoothstep(.04,.3,world.y);
      float paper=reading*(1.-smoothstep(0.,.12,max(outside.x,outside.y)))*(1.-rear);
      if(paper>=1.){
        gl_FragColor=texture2D(plate,st);
        #include <colorspace_fragment>
        return;
      }
      float foreground=smoothstep(1.2,2.75,world.z)*smoothstep(.22,.52,world.y);
      // The raised spray passes above the camera, then curves away from us.
      float arch=smoothstep(.79,.99,world.y)*smoothstep(.65,.87,-world.x);
      foreground=max(foreground,arch*mix(.1,.76,smoothstep(-1.1,.32,world.z)));
      float distanceBlur=smoothstep(1.7,3.15,-world.z);
      float radius=.36+1.06*smoothstep(.23,.8,world.y)+1.55*distanceBlur+10.*foreground;
      radius+=reading*(3.9*rear+1.45*arch+1.7*distanceBlur);
      if(z>.99999)radius=1.+reading*4.;
      radius*=1.-paper;
      vec3 col=texture2D(plate,st).rgb;
      vec2 delta=vec2(1.,0.);
      float total=1.;
      float scale=min(size.x/1120.,size.y/660.);
      // Include near petal silhouettes in the blur on the surrounding wood.
      float spill=0.;
      bool lower=world.x<.6 && world.z>1.55 && world.y<.4;
      bool backEdge=reading>0. && world.z< -1.12 && world.y<.08;
      if(lower || backEdge || (st.x<.38 && st.y>.55 && arch<.1)){
        for(int j=0;j<9;j++){
          delta=mat2(-.73737,.67549,-.67549,-.73737)*delta;
          vec2 sampleUV=st+delta*(lower?7.:4.)*scale/size;
          // Both render targets have just one level. Avoid implicit texture
          // gradients where adjacent fragments take different focus paths.
          float nearZ=textureLod(zBuffer,sampleUV,0.).r;
          if(!lower && !backEdge){
            vec4 nearP=invPV*vec4(sampleUV*2.-1.,nearZ*2.-1.,1.);
            if(nearP.y<.83*nearP.w || nearP.x>-.7*nearP.w)continue;
          }
          spill=max(spill,smoothstep(.00045,.0018,z-nearZ));
        }
      }
      radius=max(radius,(lower?8.:4.5)*spill*(1.-paper)*(backEdge?reading:1.));
      if(radius>.44){
        for(int i=0;i<22;i++){
          delta=mat2(-.73737,.67549,-.67549,-.73737)*delta;
          vec2 at=st+delta*sqrt((float(i)+.5)/22.)*radius*scale/size;
          vec3 tap=textureLod(plate,at,0.).rgb;
          float weight=1.+tap.g*1.3;
          col+=tap*weight;total+=weight;
        }
        col/=total;
      }
      // Gentle halation around sunlit paper and petals, leaving the ink black.
      vec3 glow=vec3(0.);
      for(int i=0;i<10;i++){
        delta=mat2(-.73737,.67549,-.67549,-.73737)*delta;
        vec3 tap=textureLod(plate,st+delta*(float(i)+1.)*scale/size,0.).rgb;
        glow+=max(tap-.64,0.);
      }
      float corner=dot(st-.5,st-.5);
      vec3 grade=col*(1.04-.36*corner)+glow*vec3(.043,.031,.019);
      grade+=vec3(.0045,.002,.001);
      gl_FragColor=vec4(mix(grade,col,paper),1.);
      #include <colorspace_fragment>
    }`});
  screen.add(new T.Mesh(new T.PlaneGeometry(2,2),mat));
  return {
    begin(){
      renderer.getDrawingBufferSize(size);
      image.setSize(size.x,size.y);renderer.setRenderTarget(image);
    },
    finish(cam,reading){
      u.invPV.value.multiplyMatrices(cam.matrixWorld,cam.projectionMatrixInverse);
      u.reading.value=reading;
      renderer.setRenderTarget(null);renderer.render(screen,view);
    }
  };
}
