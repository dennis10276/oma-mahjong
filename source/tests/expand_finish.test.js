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
