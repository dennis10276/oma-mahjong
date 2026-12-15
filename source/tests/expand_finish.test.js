'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../tools/builder/engine');
const P=require('../tools/builder/bank/parts');
const {expandFinish}=require('../tools/builder/bank/expand_finish');
const {closeTwins}=require('../tools/builder/bank/separate');

test('extra finish pairs preserve the proved clock action and stay out of reach until the clock',()=>{
  const base={tiles:[[0,0,0],[4,0,0],[0,2,0],[2,2,0],[4,2,0],[6,2,0]],
    faces:[0,0,1,1,2,2],clock:{i:0,n:1},obst:{ice:{}},down:[],solution:[0,1,2,3,4,5]};
  const result=expandFinish(base,{target:8,seed:27,wallMs:4000});
  assert.ok(result.design,result.fail);
  const design=result.design;
  assert.equal(design.tiles.length,8);
  assert.equal(closeTwins(design).close.some(([a,b])=>a>=6||b>=6),false);
  assert.deepEqual(design.clock,base.clock);
  assert.ok(P.seen(design.tiles,design.clock.i)>0);
  const game=E.game(design),trace=E.trace(game,design.solution);
  assert.equal(trace.ok,true);
  assert.ok(trace.states.filter(s=>!s.clockTaken).every(s=>[6,7].every(i=>!E.legal(game,s).includes(i))));
});

test('growth tries other placements when a locally winnable pair steals an opening trap',()=>{
  const {mirror}=require('../tools/builder/bank/remix');
  const d=mirror(require('./fixtures/remix-307.json').design);
  d.tiles[81]=[4,12,1];
  d.tiles[82]=[6,12,1];
  d.tiles[83]=[3,0,2];
  d.clock.n=12;
  d.obst.ice[75]=1;
  [d.faces[76],d.faces[59]]=[d.faces[59],d.faces[76]];
  const g=E.game(d),prefix=E.trace(g,[28,65],{complete:false});
  const finish=E.winnable(g,prefix.states.at(-1),{nodes:200000,ms:3000});
  assert.equal(finish.result,'win');
  d.solution=[28,65,...E.flatten(finish.path)];
  const forks=[{at:0,wrong:[61]},{at:1,wrong:[63]},{at:2,wrong:[66]}];
  const result=expandFinish(d,{target:96,seed:1,wallMs:15000,forks});
  assert.ok(result.design,result.fail);
  assert.equal(result.design.tiles.length,96);
  assert.deepEqual(result.evidence.map(({at,wrong})=>({at,wrong})),forks);
  assert.ok(result.evidence.every(f=>f.runway>=3));
});
