import * as T from 'three';

// One relief map for the book. The coarse pulp, fine grain and longer fibres
// stay in sheet coordinates through every deformation, including the verso.
let pulp;
function relief(){
  if(pulp)return pulp;
  let seed=1124;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const paper=document.createElement('canvas');
  paper.width=paper.height=1024;
  const ctx=paper.getContext('2d');
  for(const [size,alpha] of [[24,1],[94,.68],[340,.65],[1024,.58]]){
    const noise=document.createElement('canvas');
    noise.width=noise.height=size;
    const n=noise.getContext('2d'),im=n.createImageData(size,size);
    for(let i=0;i<im.data.length;i+=4){
      im.data[i]=im.data[i+1]=im.data[i+2]=rand()*255;im.data[i+3]=255;
    }
    n.putImageData(im,0,0);ctx.globalAlpha=alpha;
    ctx.drawImage(noise,0,0,1024,1024);
  }
  ctx.globalAlpha=.36;ctx.lineWidth=.86;
  for(let i=0;i<14500;i++){
    const x=rand()*1024,y=rand()*1024,a=rand()*Math.PI,l=2+rand()**4*14;
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.quadraticCurveTo(x+Math.cos(a)*l*.56,y+Math.sin(a)*l*.52+1,x+Math.cos(a)*l,y+Math.sin(a)*l);
    ctx.strokeStyle=i%2?'#fff':'#161616';ctx.stroke();
  }
  pulp=new T.CanvasTexture(paper);pulp.anisotropy=4;
  return pulp;
}

// The print and the relief use separate UV transforms. Moving a panorama
// behind the aperture must not slide the fibres across the card.
export function paperStock(material,{exposure,lift,layer=-1}={}){
  material.bumpMap=relief();
  material.bumpScale=layer<0?.135:.16;
  material.customProgramCacheKey=()=>lift?'bound-sheet':'die-cut';
  material.onBeforeCompile=shader=>{
    const vars=shader.uniforms;
    vars.paperLayer={value:layer};
    vars.stockExposure=exposure||{value:1};
    vars.paperLift=lift||{value:1};
    let code=shader.fragmentShader;
    if(lift){
      // A folded die is flush with the printed sheet. Its shadow develops
      // as the paper separates, without switching on an entire silhouette.
      const lights=T.ShaderChunk.lights_fragment_begin.replace(
        'directionalLightShadow.shadowIntensity,','directionalLightShadow.shadowIntensity * paperLift,');
      code=code.replace('#include <lights_fragment_begin>',lights);
    }
    shader.fragmentShader=`
      uniform float stockExposure, paperLayer, paperLift;
    `+code.replace('#include <opaque_fragment>',`
      vec2 sheet=vBumpMapUv;
      float fibre=texture2D(bumpMap,sheet).r-.5;
      vec2 rim=min(sheet,1.-sheet);
      float edge=min(rim.x,rim.y);
      outgoingLight*=stockExposure;
      if(paperLayer<0.){
        // A broad pool of sunlight, soft edge falloff and a fine cut edge.
        float falloff=dot(sheet-.5,sheet-.5);
        outgoingLight*=1.018-.25*falloff-.065*exp(-max(edge,0.)*175.);
      }else{
        // The upper lip receives more skylight than the bottom of a deep cut.
        float light=smoothstep(.07,.94,sheet.y);
        float lip=exp(-max(0.,sheet.y)*24.);
        float depth=smoothstep(0.,2.5,paperLayer);
        float opening=1.-smoothstep(.22,.54,length((sheet-vec2(.49,.39))*vec2(1.,1.08)));
        outgoingLight*=.93+.16*light-.35*lip+depth*(.28*opening-.23);
        outgoingLight*=mix(vec3(1.),vec3(1.,.95,.87),depth*(1.-light));
      }
      vec3 shoulder=max(outgoingLight-.74,0.);
      outgoingLight=min(outgoingLight,vec3(.74))+.32*shoulder/(.32+shoulder);
      outgoingLight*=1.+.23*fibre;
      #include <opaque_fragment>`);
  };
  return material;
}
