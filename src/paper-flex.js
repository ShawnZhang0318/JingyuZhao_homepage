import * as T from 'three';

// An extruded cutout has long triangles across the whole face. Split at
// common heights so the face, rim and reverse follow the same curved strip.
export function slicedCard(source){
  const out=new T.BufferGeometry(),pos=[],norm=[],tex=[];
  const {position:p,normal:n,uv}=source.attributes;
  function read(i){
    return [p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),uv.getX(i),uv.getY(i)];
  }
  function emit(poly){
    for(let i=2;i<poly.length;i++)for(const a of [poly[0],poly[i-1],poly[i]]){
      pos.push(a[0],a[1],a[2]);norm.push(a[3],a[4],a[5]);tex.push(a[6],a[7]);
    }
  }
  const spacing=.115;
  for(const group of source.groups){
    const start=pos.length/3;
    for(let i=group.start;i<group.start+group.count;i+=3){
      let poly=[read(i),read(i+1),read(i+2)];
      const low=Math.min(poly[0][1],poly[1][1],poly[2][1]);
      const high=Math.max(poly[0][1],poly[1][1],poly[2][1]);
      for(let y=(Math.floor(low/spacing)+1)*spacing;y<high;y+=spacing){
        const bottom=[],top=[];
        for(let j=0;j<poly.length;j++){
          const a=poly[j],b=poly[(j+1)%poly.length];
          if(a[1]<=y)bottom.push(a);
          if(a[1]>=y)top.push(a);
          if((a[1]-y)*(b[1]-y)<0){
            const t=(y-a[1])/(b[1]-a[1]);
            const cut=a.map((v,k)=>v+(b[k]-v)*t);
            bottom.push(cut);top.push(cut);
          }
        }
        emit(bottom);poly=top;
      }
      emit(poly);
    }
    out.addGroup(start,pos.length/3-start,group.materialIndex);
  }
  out.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  out.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  out.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
  source.dispose();
  return out;
}

// Locate glued parts, including the ends of the folding braces, on the
// same circular arc used by the die. Offset follows its surface normal.
export function attachmentPoint(k,height,offset=0){
  const angle=k*height;
  if(Math.abs(k)<.00001)return {y:height,z:offset,angle};
  return {y:Math.sin(angle)*(1/k-offset),z:(1-Math.cos(angle))/k+offset*Math.cos(angle),angle};
}

// The hinge sets the tangent at the foot. Integrating that tangent along
// the sheet preserves arc length, even while its free end is trailing.
export function flexCard(geometry){
  const {position,normal}=geometry.attributes;
  const base=position.array.slice(),original=normal?.array.slice();
  // A circular arc cannot reach farther than the flat stock. An
  // origin-centred bound covers the whole motion without scanning it again.
  geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox;
  const radius=Math.hypot(Math.max(-min.x,max.x),Math.max(-min.y,max.y))+Math.max(-min.z,max.z);
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),radius);
  geometry.boundingBox=null;
  position.setUsage(T.DynamicDrawUsage);normal?.setUsage(T.DynamicDrawUsage);
  return (bend,twist)=>{
    for(let i=0;i<base.length;i+=3){
      const x=base[i],y=base[i+1],z=base[i+2];
      const k=bend+twist*x,a=y*k,s=Math.sin(a),c=Math.cos(a);
      const arc=Math.abs(k)<.00001?y:s/k;
      const drop=Math.abs(k)<.00001?0:(1-c)/k;
      position.array[i+1]=arc-z*s;position.array[i+2]=drop+z*c;
      if(normal){
        normal.array[i]=original[i]-.5*twist*y*y*original[i+2];
        normal.array[i+1]=original[i+1]*c-original[i+2]*s;
        normal.array[i+2]=original[i+1]*s+original[i+2]*c;
      }
    }
    position.needsUpdate=true;
    if(normal)normal.needsUpdate=true;
  };
}
