'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {canonicalBody,coverage,curve,validateFiveMinutes,fiveMinuteTarget,inspect}=require('../tools/builder/bank/launch_audit');

const simple={tiles:[[0,0,0],[4,0,0],[8,0,0],[12,0,0],[16,0,0],[20,0,0]],
  faces:[0,1,1,0,1,1],down:[2],obst:{ice:{3:1},keys:[0,5],locks:[4]},clock:{i:4,n:12}};
test('ordinary drafts cannot qualify in scheduled Joker slots, and experimental Joker proofs stay pending',()=>{
  const misplaced=inspect({level:375,design:{...simple,solution:[0,1,2,3,4,5]}});
  assert.ok(misplaced.issues.includes('missingScheduledJoker'));
  const joker={...simple,faces:[101,...simple.faces.slice(1)]};
  for(const level of [350,375,400,425,450,475,500]) {
    assert.ok(inspect({level,design:joker}).issues.includes('jokerQualificationPending'));
    assert.ok(!inspect({level,design:joker}).issues.includes('unscheduledJoker'));
  }
  for(const level of [399,499,549,550,1000]) assert.ok(inspect({level,design:joker}).issues.includes('unscheduledJoker'));
});
test('only the assigned Joker drafts are exempt from the tenth-slot tile count',()=>{
  const design={...simple,tiles:Array.from({length:85},(_,i)=>[i%8*2,Math.floor(i/8)*2,0]),
    faces:Array.from({length:85},(_,i)=>i===0?101:i%36)};
  assert.ok(!inspect({level:450,jokerDraft:1002,design}).issues.includes('tileCount'));
  assert.ok(inspect({level:450,jokerDraft:1004,design}).issues.includes('tileCount'));
});
test('a free second-set key must have a proved opening trap',()=>{
  const design={tiles:[[0,0,0],[0,0,1],[8,0,0],[12,0,0],[12,0,1],[18,0,0]],
    faces:[0,0,1,1,2,2],down:[],obst:{keys2:[2,3],locks2:[5]},clock:{i:0,n:2},solution:[1,0,2,4,3,5]};
  const check=inspect({level:352,layout:1,design});
  assert.ok(check.issues.includes('freeSpecial'));
});
function reflected(d){
  const indices=[4,5,0,1,2,3],map=new Map(indices.map((oldId,newId)=>[oldId,newId]));
  return {tiles:indices.map(i=>[30-d.tiles[i][0],d.tiles[i][1]+11,d.tiles[i][2]]),
    faces:indices.map(i=>d.faces[i]+10),down:d.down.map(i=>map.get(i)),
    obst:{ice:{[map.get(3)]:1},keys:d.obst.keys.map(i=>map.get(i)),locks:d.obst.locks.map(i=>map.get(i))},
    clock:{i:map.get(d.clock.i),n:28}};
}
test('body identity survives reflection, coordinates, index order, pictures and clock retiming',()=>{
  assert.equal(canonicalBody(simple),canonicalBody(reflected(simple)));
  assert.notEqual(canonicalBody(simple),canonicalBody({...simple,obst:{...simple.obst,ice:{3:2}}}));
  assert.notEqual(canonicalBody(simple),canonicalBody({...simple,faces:[0,0,1,1,1,1]}));
});
test('coverage fails on gaps and duplicate slots, even if the number of records looks complete',()=>{
  const results=coverage([{level:350},{level:350},{level:352}],350,352);
  assert.deepEqual(results.missing,[351]);
  assert.deepEqual(results.duplicates,[350]);
  assert.equal(results.total,3);
  assert.equal(results.complete,false);
});
test('a late band must rise for both players and abstentions keep the trend unresolved',()=>{
  const score=(level,a,b)=>({level,progress:{A:a,B:b}});
  const bands=[{from:350,to:399},{from:400,to:449}];
  assert.equal(curve([score(350,2,4),score(400,4,3)],bands,['A','B']).status,'flatOrFalling');
  assert.equal(curve([score(350,2,2),score(400,4,3),score(401,5,null)],bands,['A','B']).status,'unproven');
  assert.equal(curve([score(350,2,2),score(400,4,3)],bands,['A','B']).status,'rising');
});
test('the five-minute target applies to every candidate and both players',()=>{
  const long={progress:{A:7,B:6}}, borderline={progress:{A:10,B:5}};
  assert.deepEqual(fiveMinuteTarget([long,borderline],['A','B']),{qualifies:false,aboveFiveByPlayer:{A:2,B:1}});
  assert.equal(fiveMinuteTarget([long,{progress:null}],['A','B']).qualifies,false);
  assert.equal(fiveMinuteTarget([long],['A']).qualifies,false);
  assert.equal(fiveMinuteTarget([long],['A','B']).qualifies,true);
});
test('held-out long clears need enough hits and few false alarms',()=>{
  const grade=(hits,misses,falseAlarms)=>validateFiveMinutes([
    ...Array(hits).fill({actual:7,predicted:6}),...Array(misses).fill({actual:6,predicted:4}),
    ...Array(falseAlarms).fill({actual:5,predicted:6}),
  ]);
  assert.equal(grade(0,8,0).qualifies,false);
  assert.equal(grade(4,0,0).qualifies,false);
  assert.equal(grade(4,1,2).qualifies,false);
  assert.equal(grade(4,1,1).qualifies,true);
});
