'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const parts=require('../tools/builder/bank/parts');
const board={tiles:[[0,0,0],[4,0,0],[8,0,0],[12,0,0],[16,0,0],[20,0,0]],
  faces:[0,1,2,2,1,0],down:[],obst:{},clock:{i:4,n:5},solution:[0,1,2,3,4,5]};
test('a fourth unmatched tile alone earns no trap evidence',()=>{
  assert.equal(typeof parts.decisions,'function');
  const input={...board,faces:[0,1,2,3,2,1,0,3],tiles:[...board.tiles,[24,0,0],[28,0,0]],
    clock:{i:5,n:6},solution:[0,1,2,4,5,6,3,7]};
  const rows=parts.decisions(input,[[3]]);
  assert.ok(rows.every(x=>x.at!==3));
});
test('a move after missing the clock cannot earn trap evidence',()=>{
  const results=parts.decisions({...board,clock:{i:0,n:1}},[[3]]);
  assert.equal(results.length,0);
});
test('refinement refuses a starting board whose placed parts differ from the requested recipe',()=>{
  const {build}=require('../tools/builder/bank/parts_build');
  const layout={level:1,tiles:board.tiles};
  const r=build({layout,parts:[],initial:{design:board,parts:[{level:4,slots:[0]}]},iters:0});
  assert.equal(r.fail,'initialPartsMismatch');
});
test('the pair and tray surveys replay a required atomic peek with three tiles waiting',()=>{
  const d={tiles:Array.from({length:10},(_,i)=>[i*4,0,0]),faces:[0,1,2,3,3,2,1,0,4,4],
    down:[3],obst:{},clock:{i:5,n:6},solution:[0,1,2,3,4,5,6,7,8,9]};
  assert.equal(require('../tools/builder/engine').replay(d,d.solution).ok,true);
  assert.equal(parts.stays(d,d.solution)?.k,6);
  assert.ok(parts.pairs(d,d.solution)?.easy>0);
});
test('a solver-route partner can be moved behind a cover while keeping all part tiles fixed',()=>{
  const {partnerSwaps}=require('../tools/builder/bank/parts');
  assert.equal(typeof partnerSwaps,'function');
  const d={tiles:[[0,0,0],[4,0,0],[8,0,0],[8,0,1]],faces:[0,0,1,1],down:[],obst:{},
    clock:{i:2,n:4},solution:[0,1,3,2]};
  assert.ok(partnerSwaps(d,new Set([0,3])).some(([a,b])=>a===1 && b===2));
  assert.deepEqual(partnerSwaps(d,new Set([0,1,3])),[]);
});
test('disjoint placement excludes occupied slots during the search',()=>{
  const {places}=require('../tools/builder/bank/parts');
  const tiles=[[0,0,0],[4,0,0],[8,0,0]], part={source:[0],on:[],side:[]};
  const first=places(tiles,part,1,7)[0][0];
  const next=places(tiles,part,1,7,new Set([first]));
  assert.equal(next.length,1);
  assert.notEqual(next[0][0],first);
});
test('a deal can preserve filler partnerships on a host without changing donor pictures',()=>{
  const {fillerPairs}=require('../tools/builder/bank/parts_build');
  assert.equal(typeof fillerPairs,'function');
  const faces=[0,0,-1,-1,-1,-1,-1,-1];
  fillerPairs(faces,[4,5,4,5,6,6,7,7],1,()=>0.5);
  assert.deepEqual(faces.slice(0,2),[0,0]);
  assert.equal(faces[4],faces[5]);
  assert.equal(faces[6],faces[7]);
  assert.notEqual(faces[4],faces[6]);
});
