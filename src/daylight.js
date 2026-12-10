import * as T from 'three';

// Fine twigs and leaves above the frame break up the sunlight across the table.
// The geometry is shadow-only, so looking around the book never exposes a flat image.
export function createCanopy(scene){
  let seed=71343;const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const shape=new T.Shape();shape.moveTo(-.5,0);shape.bezierCurveTo(-.21,.32,.22,.3,.53,0);shape.bezierCurveTo(.19,-.23,-.22,-.27,-.5,0);
  const mesh=new T.InstancedMesh(new T.ShapeGeometry(shape,5),new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false,depthWrite:false}),680);
  mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  const m=new T.Object3D();let n=0;
  for(let b=0;b<32;b++){
    const x=-2.7+random()*10,z=-5+random()*9,a=random()*Math.PI*2,len=1+random()*1.8;
    for(let j=0;j<20;j++){const t=j/20,side=j%2?-1:1;
      const px=x+t*len*Math.cos(a)+side*.19*Math.sin(a),pz=z+t*len*Math.sin(a)-side*.19*Math.cos(a);
      m.position.set(px-1.70,3.4+random()*.29,pz+.73);m.rotation.set(-1.25+random()*.66,random()*.5,a+side*.62);m.scale.set(.23+random()*.25,.15+random()*.24,1);m.updateMatrix();mesh.setMatrixAt(n++,m.matrix);
    }
  }
  mesh.count=n;mesh.castShadow=true;scene.add(mesh);return mesh;
}
