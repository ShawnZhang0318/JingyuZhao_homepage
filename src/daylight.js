import * as T from 'three';

// Sun direction per unit height. The long shadow falls toward the lower left.
const sunX=.91, sunZ=-1.15;
function canopyMap(){
  // A negative of a canopy, in table coordinates. Broad crowns occlude most of
  // the sun on the right. Separate sprays give the penumbra two levels of detail.
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1536;
  const g=canvas.getContext('2d');
  let seed=247;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  g.fillStyle='#fff';g.fillRect(0,0,1536,1536);
  g.translate(512,768);g.scale(170.6667,170.6667);
  g.fillStyle=g.strokeStyle='#000';g.lineCap='round';
  function spray(x,z,a,len,depth){
    const dx=Math.cos(a)*len,dz=Math.sin(a)*len;
    g.lineWidth=len*(depth>.5?.066:.03);
    g.beginPath();g.moveTo(x,z);g.quadraticCurveTo(x+dx*.55-dz*.09,z+dz*.55+dx*.09,x+dx,z+dz);g.stroke();
    if(depth>0){
      for(let i=0;i<3;i++){
        const t=i===0?1:.35+rand()*.63;
        spray(x+dx*t,z+dz*t,a+(i===0?rand()*.5-.25:(i===1?1:-1)*(.48+rand()*.8)),len*(.56+rand()*.27),depth-1);
      }
    }else{
      for(let j=0;j<9;j++){
        const t=rand()*1.2,b=a+(j%2?1:-1)*(.27+rand()*1.35),r=.038+rand()*.114;
        g.beginPath();g.ellipse(x+dx*t+Math.cos(b)*r,z+dz*t+Math.sin(b)*r,r,r*(.19+.38*rand()),b,0,Math.PI*2);g.fill();
      }
    }
  }
  for(const args of [[5.5,-3,2.43,1.33,4],[5.1,-.3,2.85,.94,4],[5.6,2.9,3.58,1.08,4],
    [2.1,3.6,-1.98,.9,4],[-1.4,3.5,-.99,.93,4],[-2.3,-2,.36,1.01,4],[1,-3.5,1.6,.73,4],
    [-2.7,.05,-.42,.7,3],[3.7,3.2,-.68,.93,4]])spray(...args);
  // A layer of smaller, nearer leaves cuts into the large pools of light.
  for(let j=0;j<75;j++){
    const x=rand()*7-2,z=rand()*6-3;
    if(z>-.6&&x<-.53)continue;
    spray(x,z,rand()*6.28,.20+rand()*.12,1);
  }
  // Small gaps above the loose blossoms and along the front lip of the book.
  // Coordinates describe sunlight on the wood, independent of the camera.
  for(const [x,z,r] of [[-.39,.31,.32],[3.59,1.23,.26],[3.49,.09,.2],[3.62,-.8,.16],
      [1.45,2.13,.42],[2.41,2.12,.4],[.45,2.04,.29],[-1.39,-1.06,.55],
      [-.4,-1.44,.31],[.19,-1.66,.33],[3.55,-1.41,.36],[-1.33,.48,.88],[.34,-2.08,.27]]){
    const patch=g.createRadialGradient(x,z,0,x,z,r);
    patch.addColorStop(0,'#fff');patch.addColorStop(.27,'#ffffffbe');patch.addColorStop(1,'#ffffff00');
    g.fillStyle=patch;g.fillRect(x-r,z-r,r*2,r*2);
  }
  // Broken rim light filtering through the canopy along the right edge.
  for(let j=0;j<58;j++){
    const z=-2.1+rand()*4.4,x=3.28+rand()*.99;
    g.fillStyle='rgba(255,255,255,'+(.22+rand()*.71)+')';
    g.beginPath();g.ellipse(x,z,.024+rand()*.042,.035+rand()*.105,.23+.64*rand(),0,Math.PI*2);g.fill();
  }
  // Fixed physical blur radius, independent of the viewport or pixel ratio.
  const soft=document.createElement('canvas');soft.width=soft.height=canvas.width;
  const ctx=soft.getContext('2d');ctx.filter='blur(2.6px)';ctx.drawImage(canvas,0,0);
  ctx.globalAlpha=.16;ctx.filter='blur(13px)';ctx.drawImage(canvas,0,0);
  const tex=new T.CanvasTexture(soft);tex.flipY=false;tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping;
  return tex;
}

export function createDaylight(scene){
  const fill=new T.HemisphereLight(0xffeee0,0xffc695,.66);
  const sun=new T.DirectionalLight(0xffe2bb,13);
  sun.target.position.set(1.5,0,.85);
  sun.position.copy(sun.target.position).add(new T.Vector3(sunX,1,sunZ).multiplyScalar(6));
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-5,right:5,top:4.5,bottom:-4.5,near:.4,far:21});
  sun.shadow.bias=-.00012;sun.shadow.normalBias=.002;sun.shadow.radius=3.6;
  scene.add(fill,sun,sun.target);
  const mask={value:canopyMap()},wind={value:new T.Vector2()},studioGain={value:1};
  // Project the same moving canopy onto the wood and the deforming sheets.
  function project(shader){
    shader.uniforms.canopyTex=mask;shader.uniforms.wind=wind;
    shader.vertexShader='varying vec3 sunPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nsunPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader=`
      varying vec3 sunPoint;
      uniform sampler2D canopyTex;
      uniform vec2 wind;
      vec2 canopyUV(){
        vec2 foot=sunPoint.xz-sunPoint.y*vec2(${sunX},${sunZ});
        return (foot+vec2(3.,4.5)+wind)/9.;
      }
    `+shader.fragmentShader;
  }
  function lightSheet(sheet){
    const stock=sheet.onBeforeCompile,key=sheet.customProgramCacheKey();
    sheet.customProgramCacheKey=()=>key+'-canopy';
    sheet.onBeforeCompile=shader=>{
      stock(shader);
      project(shader);
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        // Broad, low-contrast leaf shadows at the outer edges. Keep the
        // printed area open and avoid a bright seam along the binding.
        float margin=1.-smoothstep(0.,.27,edge);
        float shade=1.-texture2D(canopyTex,canopyUV(),1.85).r;
        outgoingLight*=1.-shade*(.052+.25*margin);
        #include <opaque_fragment>`);
    };
  }
  const lights=T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );',
    `getDirectionalLightInfo( directionalLight, directLight );
     directLight.color *= daylight;`);
  function lightStudio(studio){
    const materials=new Set();
    studio.traverse(o=>{
      if(!o.isMesh||!o.material.isMeshStandardMaterial||materials.has(o.material))return;
      materials.add(o.material);
      o.material.onBeforeCompile=shader=>{
        project(shader);
        shader.uniforms.studioGain=studioGain;
        shader.fragmentShader='uniform float studioGain;\n'+shader.fragmentShader.replace('#include <lights_fragment_begin>',`
          float daylight=studioGain*texture2D(canopyTex,canopyUV()).r;
          ${lights}`);
      };
    });
  }
  function update(open,t){
    wind.value.set(.04*Math.sin(t*.39),.026*Math.sin(t*.51));
    // The paper theatre needs softer illumination than the tabletop.
    // Compensate on studio materials so its exposure never dims the garden.
    const f=T.MathUtils.smoothstep(open,0,.83);
    sun.intensity=T.MathUtils.lerp(13.3,2.13,f);
    studioGain.value=T.MathUtils.lerp(13.3,10.75,f)/sun.intensity;
    sun.shadow.intensity=1-.08*f;
    fill.intensity=.53+.32*f;
    scene.environmentIntensity=.19+.09*f;
  }
  return {lightStudio,lightSheet,update};
}
