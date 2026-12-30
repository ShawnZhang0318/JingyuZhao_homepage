import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {attachmentPoint,flexCard,slicedCard} from '../src/paper-flex.js';

test('both sides and the inside cut preserve the hinge line and follow the braces',()=>{
  const die=new T.Shape();
  die.moveTo(-1,0);die.lineTo(1,0);die.lineTo(1,2);die.lineTo(-1,2);die.closePath();
  const hole=new T.Path();hole.absarc(0,1,.6,0,Math.PI*2,true);die.holes.push(hole);
  const source=new T.ExtrudeGeometry(die,{depth:.012,bevelEnabled:false});
  const card=slicedCard(source),pos=card.attributes.position;
  assert.deepEqual(card.groups.map(g=>g.materialIndex),[0,1]);
  assert.equal(card.groups.reduce((n,g)=>n+g.count,0),pos.count);
  const rest=pos.array.slice(),flex=flexCard(card);
  for(const [k,twist] of [[.24,.046],[-.025,.009],[.028,.009],[0,0]]){
    flex(k,twist);
    for(let i=0;i<pos.count;i++){
      const [x,y,z]=rest.subarray(i*3,i*3+3);
      const point=attachmentPoint(k+twist*x,y,z);
      assert.equal(pos.getX(i),x);
      assert.ok(Math.abs(pos.getY(i)-point.y)<1e-6 && Math.abs(pos.getZ(i)-point.z)<1e-6);
      if(y===0 && z===0)assert.equal(pos.getY(i),0);
    }
  }
  assert.deepEqual(pos.array,rest);
});

test('a strip keeps its length through the lift and recoil',()=>{
  for(const k of [.27,.06,0,-.03]){
    let length=0,prev=attachmentPoint(k,0);
    for(let i=1;i<=100;i++){
      const pt=attachmentPoint(k,i/50);
      length+=Math.hypot(pt.y-prev.y,pt.z-prev.z);
      prev=pt;
    }
    assert.ok(Math.abs(length-2)<.00001);
  }
});
