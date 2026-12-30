import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Cupped, slightly fluted petals. Each spray is built once in world space so
// that it casts and receives the same shadows as the stems in studio.glb.
export function blossoms(studio){
  const petals=[],centers=[],leaves=[];
  function blade(x,y,z,length,width,angle,tilt,roll,leaf=false){
    const g=new T.PlaneGeometry(1,1,6,9),p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)*2,v=p.getY(i)+.5;
      const w=leaf?Math.sin(Math.PI*v):Math.pow(Math.sin(v*2.48),.72);
      const tip=leaf?1:1-.13*u*u+.028*Math.cos(u*8);
      const curl=.22*v*v+.082*u*u*w+.027*Math.cos(8*u+angle)*v;
      p.setXYZ(i,u*w*width,v*length*tip,length*curl);
    }
    g.computeVertexNormals();
    g.rotateY(roll);g.rotateX(tilt-Math.PI/2);g.rotateY(angle);g.translate(x,y,z);
    (leaf?leaves:petals).push(g);
  }
  function flower(x,y,z,r,a){
    for(let i=0;i<10;i++){
      const b=a+i*2*Math.PI/10;
      blade(x,y,z,r*(1+.12*Math.sin(b*3+a)),r*.4,b,.12+.24*(i%2)+.34*Math.sin(b+a),.27*Math.cos(b*5));
    }
    const center=new T.SphereGeometry(r*.224,14,8);center.scale(1,.66,1);center.translate(x,y+.017,z);centers.push(center);
  }
  flower(-1.29,.42,-1.68,.139,1.7);flower(-.93,.52,-2.11,.122,.6);
  flower(-.08,.44,-2.04,.109,2.4);flower(.41,.48,-2.09,.093,-1);
  flower(-.87,.63,2.4,.245,.1);flower(-.57,.61,2.71,.22,-.7);
  flower(-.41,.49,2.95,.14,1.5);
  flower(-.25,.61,3.17,.106,1.3);
  for(let i=0;i<12;i++){
    blade(-.78+i*.039,.48+.06*Math.sin(i),2.59+.042*i,.38,.093,i*2.4,.04+.3*Math.cos(i),Math.sin(i)*.62,true);
    blade(-1.64+.09*i,.34,-1.84-.036*i,.28,.086,i*2.75,.33*Math.cos(i),Math.cos(i)*.55,true);
  }
  for(let i=0;i<6;i++)blade(3.85+.065*i,.48,-2.29+.07*i,.32,.085,i*2.1,-.48,.61*Math.sin(i),true);
  for(const [x,y,z,a] of [[.91,.004,2.22,-.83],[.58,.005,2.36,1.4],[3.64,.004,-1.83,-.6],[3.91,.005,2.38,.74]]){
    blade(x,y,z,.16,.042,a,.03,.12);
    // Keep loose petals below the back board when the folio slides open.
    const loose=petals.at(-1);loose.scale(1,.23,1);loose.translate(0,.003,0);
  }
  // Stems start behind the lip, crossing the table silhouette at
  // different heights. The bud axes follow the tangent of each stem.
  const stems=[],rose=[];
  function bloomAt(tip,r,a,pitch,roll,tint){
    const n=petals.length;
    flower(0,0,0,r,a);
    const heads=petals.splice(n);
    const center=centers.at(-1);
    center.translate(0,-.017+r*.135,0);
    for(const g of [...heads,center]){
      g.rotateX(pitch);g.rotateZ(roll);g.translate(tip.x,tip.y,tip.z);
    }
    tint.push(...heads);
  }
  // A single arching stem from outside the left edge, above the camera.
  // The closest blossom leans towards the lens, the smaller ones recede.
  const V=(...xyz)=>new T.Vector3(...xyz);
  const arch=new T.CatmullRomCurve3([
    V(-6.2,.34,.08),V(-3.36,.94,.18),V(-2.29,1.06,.24),
    V(-1.91,1.11,.08),V(-1.62,1.09,-.33),V(-1.36,1.04,-.73),V(-.86,.94,-.98)
  ]);
  stems.push(new T.TubeGeometry(arch,52,.018,7,false));
  for(let i=0;i<18;i++){
    const t=.31+i*.038,base=arch.getPoint(t);
    const length=(.49-.26*t)*(1+.17*Math.sin(3.7*i));
    const direction=(i%2?-.92:1.07)-.36+.32*Math.sin(2*i);
    blade(...base.toArray(),length,.29*length,direction,.24*Math.cos(4*i),.64*Math.sin(2.2*i),true);
  }
  for(const [t,x,y,z,r,a] of [
    [.40,-2.94,1.06,.09,.16,1.5],[.52,-2.21,1.16,.34,.19,2.3],
    [.58,-1.99,1.12,-.31,.145,.5],[.66,-1.53,1.19,.086,.209,1.8],
    [.73,-1.41,1.13,-.21,.077,3.1],[.80,-1.51,1.08,-.63,.142,1.2],
    [.92,-1.22,1,-.75,.092,2.7],[1,-.835,.968,-1.02,.087,.85]
  ]){
    const start=arch.getPoint(t),tip=V(x,y,z);
    const bend=start.clone().lerp(tip,.5).add(V(-.035,-.06,.04));
    stems.push(new T.TubeGeometry(new T.QuadraticBezierCurve3(start,bend,tip),8,.009,5,false));
    bloomAt(tip,r,a,.27+.18*Math.sin(3*a),-.28+.26*Math.cos(2*a),petals);
  }
  function spray(x,z,reach,h,seed){
    const root=new T.Vector3(x,-.34,z-.28);
    const at=t=>new T.Vector3(x+reach*t, -.34+(h+.34)*Math.sin(1.97*t),z-.28+.57*t+.07*Math.sin(6*t+seed));
    const curve=new T.CatmullRomCurve3([root,at(.24),at(.53),at(.82),at(1)]);
    stems.push(new T.TubeGeometry(curve,16,.012,5,false));
    for(let i=0;i<14;i++){
      const t=.22+i*.055,a=seed+i*2.42;
      const start=at(t),l=.26-.08*t+.06*Math.sin(a);
      blade(start.x,start.y,start.z,l,l*.27,a,.26+.45*Math.cos(2*a),.54*Math.sin(3*a),true);
    }
    for(let i=0;i<6;i++){
      const t=.34+i*.13,a=seed+2.37*i;
      const start=at(t),tip=start.clone().add(new T.Vector3(.13*Math.sin(a),.07+.12*Math.cos(a*2),.1*Math.cos(a)));
      tip.y=Math.max(.08,tip.y);
      stems.push(new T.TubeGeometry(new T.LineCurve3(start,tip),3,.005,4,false));
      const r=.053+.075*Math.pow(Math.sin(a*.83),2);
      const tint=(i+seed)%3===0?rose:petals;
      bloomAt(tip,r,a,.48+.28*Math.sin(a),.44*Math.cos(a),tint);
    }
  }
  spray(-.96,-2.68,1.36,.31,1);
  spray(4.19,-2.66,-1.34,.27,3);
  spray(6.9,-2.79,-.98,.41,5);
  for(const [geos,color,emission] of [[stems,0x536031,.07],[rose,0xe9a092,.16],[petals,0xf8e4c0,.17],[centers,0xf6ac32,.18],[leaves,0x859430,.12]]){
    const material=new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:emission,roughness:.84,side:T.DoubleSide});
    const m=new T.Mesh(mergeGeometries(geos),material);
    m.castShadow=m.receiveShadow=true;studio.add(m);geos.forEach(g=>g.dispose());
  }
}
