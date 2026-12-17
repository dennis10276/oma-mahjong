'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const range=require('../tools/builder/bank/parts_range');
test('a later choice can catch the other player and a single checkpoint cannot qualify as two parts',()=>{
  assert.equal(typeof range.selectEvidence,'function');
  const donors=[{minutes:{first:3}},{minutes:{second:4}},{minutes:{second:7}}];
  const evidence=[{part:0,at:0,wrong:[1],runway:4},{part:1,at:3,wrong:[2],runway:4}];
  const chosen=range.selectEvidence(evidence,donors,['first','second']);
  assert.deepEqual(chosen.map(w=>w.part),[0,1]);
  assert.equal(range.selectEvidence(evidence.map(w=>({...w,at:1})),donors,['first','second']),null);
  assert.equal(range.selectEvidence(evidence,[donors[0],donors[0]],['first','second']),null);
});
test('range jobs cover both endpoints and change donors on retry while preserving the host and spare',()=>{
  const layouts=Array.from({length:23},(_,i)=>({level:i+100,shape:'s'+i,tiles:Array(i<3?96:72)}));
  const donors=Array.from({length:44},(_,i)=>({level:i,decision:0,tiles:[i],minutes:{A:3,B:2},part:{minutes:2.5}}));
  const catalog={layouts,donors,players:['A','B']}, a=range.recipes(catalog,350,1000), b=range.recipes(catalog,350,500,1);
  assert.equal(a.length,651); assert.equal(b.length,151);
  assert.deepEqual(a.slice(0,151),range.recipes(catalog,350,500));
  const jokers=a.filter(r=>r.jokerRequired);
  assert.deepEqual(jokers.map(r=>[r.level,r.jokerDraft]),[[350,1005],[375,1001],[400,1006],[425,1007],[450,1002],[475,1004],[500,1003]]);
  assert.equal(jokers.filter(r=>r.tenth).length,4);
  assert.ok(jokers.every(r=>r.shortage==='qualified Joker draft pending'&&!r.layout));
  assert.ok(a.filter(r=>!r.jokerRequired).every(r=>!r.shortage));
  assert.deepEqual(a.slice(0,151).map(r=>[r.layout,r.spare]),b.map(r=>[r.layout,r.spare]));
  assert.notDeepEqual(a[1].donors,b[1].donors);
});
test('96-tile growth rotates ordinary templates and excludes the adjacent tenth family',()=>{
  const board=(layout,count=84)=>({layout,design:{tiles:Array(count)}});
  const templates=[board(11),board(12),board(13),board(14,96)];
  assert.deepEqual(range.growthPool(templates,[],350,1).map(b=>b.layout),[11,12,13]);
  assert.deepEqual(range.growthPool(templates,[],360,1).map(b=>b.layout),[12,13,11]);
  assert.deepEqual(range.growthPool(templates,[],360,2).map(b=>b.layout),[13,11,12]);
  const accepted=[{recipe:{level:350},board:board(11,96)}];
  assert.deepEqual(range.growthPool(templates,accepted,360,1).map(b=>b.layout),[13,12]);
});
test('live pair separation can verify an atomic clock peek while strict callers keep their rules',()=>{
  const {defaultValidator}=require('../tools/builder/bank/separate');
  const design={tiles:Array.from({length:10},(_,i)=>[i*4,0,0]),faces:[0,1,2,3,3,2,1,0,4,4],
    down:[3],obst:{},clock:{i:3,n:4},solution:[0,1,2,3,4,5,6,7,8,9]};
  assert.equal(defaultValidator(design,1)(design).why,'replay');
  assert.equal(defaultValidator(design,1,{peek:true})(design).ok,true);
});
