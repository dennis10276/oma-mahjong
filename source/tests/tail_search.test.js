'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../tools/builder/engine');
const {boundary,capped}=require('../tools/builder/bank/tail_search');

test('the finish starts after both tiles in an atomic clock peek even when the stored tail is stale',()=>{
  const design={tiles:Array.from({length:10},(_,i)=>[i*4,0,0]),faces:[0,1,2,3,3,2,1,0,4,4],
    down:[3],obst:{},clock:{i:3,n:4},solution:[0,1,2,3,4,9,9,9,9,9]};
  const afterClock=boundary(design);
  assert.deepEqual(afterClock.prefix,[0,1,2,3,4]);
  assert.deepEqual(afterClock.s.tray,[0,1,2]);
  const finish=capped(design,3);
  assert.equal(finish.result,'win');
  assert.equal(E.replay(design,finish.solution).ok,true);
});
