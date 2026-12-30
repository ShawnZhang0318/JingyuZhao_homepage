import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Coordinates relative to the Blender camera chassis, with +Z along the lens.
export function trimRangefinder(body,env){
  const silver=new T.MeshStandardMaterial({color:0xd3c4ad,metalness:.93,roughness:.22,envMap:env,envMapIntensity:1.55});
  const black=new T.MeshStandardMaterial({color:0x322b26,roughness:.34,metalness:.74,envMap:env});
  const brass=new T.MeshStandardMaterial({color:0xa98156,roughness:.29,metalness:.86,envMap:env});
  const parts=new Map();
  function add(g,m,x,y,z){
    if(!parts.has(m))parts.set(m,[]);
    parts.get(m).push(g.translate(x,y,z));
  }
  function wheel(x,y,z,r,height,m){
    add(new T.CylinderGeometry(r,r,height,40),m,x,y,z);
  }
  // Accessory shoe, winding crank and mechanical exposure scale.
  for(const side of [-1,1]){
    add(new T.BoxGeometry(.034,.032,.169),silver,side*.096,.755,.162);
    add(new T.BoxGeometry(.046,.009,.17),black,side*.088,.775,.162);
    const x=side*.43;
    wheel(x,.794,.157,.062,.012,black);
    wheel(x,.801,.157,.044,.007,silver);
    wheel(x,.807,.157,.013,.006,brass);
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16;
      const offset=side===1?.083:.098;
      add(new T.BoxGeometry(.0036,.037,.005).rotateY(-a),silver,x+offset*Math.cos(a),.749,.157+offset*Math.sin(a));
    }
  }
  add(new T.BoxGeometry(.17,.012,.145),black,0,.748,.16);
  wheel(-.247,.757,.17,.069,.05,black);
  wheel(-.247,.785,.17,.059,.009,silver);
  wheel(-.247,.791,.17,.042,.007,brass);
  // Mount rings, edge highlights and focus grip.
  for(const [r,z,w,m] of [[.299,.352,.006,silver],[.271,.426,.009,brass],[.259,.455,.005,silver],
    [.262,.533,.006,brass],[.231,.579,.008,black],[.22,.616,.005,silver],[.181,.647,.009,black]]){
    add(new T.TorusGeometry(r,w,5,64),m,-.06,.321,z);
  }
  for(let i=0;i<104;i++){
    const a=i*Math.PI/52;
    add(new T.BoxGeometry(.008,.008,.073).rotateZ(a),black,-.06+.261*Math.cos(a),.321+.261*Math.sin(a),.495);
  }
  for(const [mat,geoms] of parts){
    const m=new T.Mesh(mergeGeometries(geoms),mat);m.castShadow=m.receiveShadow=true;
    body.add(m);geoms.forEach(g=>g.dispose());
  }
  // A convex coated front element with a warm window reflection and violet rim.
  const glass=new T.ShaderMaterial({
    vertexShader:`varying vec3 N,V;varying vec2 disk;
      void main(){
        vec4 pt=modelViewMatrix*vec4(position,1.);
        N=normalMatrix*normal;V=-pt.xyz;disk=position.xy/.157;
        gl_Position=projectionMatrix*pt;
      }`,
    fragmentShader:`varying vec3 N,V;varying vec2 disk;
      void main(){
        vec3 R=reflect(-normalize(V),normalize(N));
        float rim=pow(1.-max(0.,dot(normalize(V),normalize(N))),2.);
        float r=length(disk);
        vec3 c=mix(vec3(.009,.005,.004),vec3(.022,.011,.008),smoothstep(.28,.94,r));
        c+=vec3(.013,.003,.009)*exp(-pow(abs(r-.84)*22.,2.));
        c+=vec3(.091,.026,.009)*exp(-14.*dot(disk-vec2(.22,-.26),disk-vec2(.22,-.26)));
        float light=distance(R.xy,vec2(.49,-.32));
        c+=vec3(.41,.158,.085)*exp(-90.*light*light);
        c+=vec3(.96,.78,.53)*exp(-980.*light*light);
        float arc=abs(length(disk-vec2(-.19,.07))-.71);
        c+=vec3(.38,.16,.07)*exp(-75.*arc)*smoothstep(.45,.71,-disk.y);
        c+=rim*vec3(.08,.05,.034);
        vec2 window=abs((R.xy-vec2(.37,-.39))*vec2(1.5,1.));
        c+=vec3(.074,.051,.098)*(1.-smoothstep(.05,.15,max(window.x,window.y)));
        c+=vec3(.32,.19,.084)*exp(-900.*pow(abs(R.x-.37),2.))*(1.-smoothstep(0.,.073,window.y));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`});
  const element=new T.Mesh(new T.SphereGeometry(.157,48,24),glass);
  element.position.set(-.06,.321,.65);element.scale.z=.28;body.add(element);
}
