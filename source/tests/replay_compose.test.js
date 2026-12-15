'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../tools/builder/engine');
const {changedChoice,matchingPartners}=require('../tools/builder/bank/replay_compose');

test('regrouping two pairs changes the partners without changing tile counts',()=>{
  const faces=[0,0,1,1,2,2];
  const next=faces.slice();
  [next[1],next[2]]=[next[2],next[1]];
  assert.deepEqual(matchingPartners(faces,next),[0,1,2,3]);
  assert.deepEqual(matchingPartners(faces,faces.map(f=>f+10)),[]);
});

test('a clock-deadline-only mutation cannot certify a new trap',()=>{
  const design={tiles:[[0,0,0],[4,0,0],[8,0,0],[12,0,0]],faces:[0,0,1,1],down:[],obst:{},
    clock:{i:0,n:1},solution:[0,1,2,3]};
  const proof=changedChoice(design,{...design,clock:{i:0,n:2}},E.start(E.game(design)),[2],{nodes:1000,ms:1000});
  assert.equal(proof,null);
});
test('a rewired visible pair creates a new delayed loss on a live-layout witness',()=>{
  const {design}=require('./fixtures/remix-307.json');
  const {mirror}=require('../tools/builder/bank/remix');
  const old=mirror(design);
  old.tiles[81]=[4,12,1];
  old.tiles[82]=[6,12,1];
  old.tiles[83]=[3,0,2];
  old.clock.n=12;
  const draft={...old,faces:old.faces.slice(),obst:{...old.obst,ice:{...old.obst.ice,75:1}}};
  [draft.faces[76],draft.faces[59]]=[draft.faces[59],draft.faces[76]];
  const prefix=E.trace(E.game(draft),[28,65],{complete:false});
  assert.equal(prefix.ok,true);
  const proof=changedChoice(old,draft,prefix.states.at(-1),[66],{nodes:200000,ms:3000});
  assert.deepEqual(proof,{at:2,wrong:[66],runway:4,cue:'visible pair'});

  const {preservesChoices}=require('../tools/builder/bank/repair_replay_finish');
  for(const candidate of [draft,old]) {
    const game=E.game(candidate), state=E.trace(game,[28,65],{complete:false}).states.at(-1);
    const finish=E.winnable(game,state,{nodes:200000,ms:3000});
    assert.equal(finish.result,'win');
    candidate.solution=[28,65,...E.flatten(finish.path)];
  }
  assert.equal(preservesChoices(draft,draft,[proof]),true);
  assert.equal(preservesChoices(draft,old,[proof]),false);
});
test('a buried clock with all four corners covered cannot enter synthesis',()=>{
  const {compose}=require('../tools/builder/bank/replay_compose');
  const design={tiles:[[0,0,0],[0,0,1],[6,0,0],[10,0,0]],faces:[0,0,1,1],
    down:[],obst:{},clock:{i:0,n:4},solution:[1,0,2,3]};
  assert.deepEqual(compose({lv:1,design}),{fail:'hiddenClock'});
});
test('a same-position tower is repaired even when its height already fits three layers',()=>{
  const {restack}=require('../tools/builder/bank/replay_compose');
  const F=require('../tools/builder/footprint');
  const original=[[0,0,0],[2,0,0],[4,0,0],[6,0,0],[2,0,1]];
  const changed=restack(original,()=>0.1,{repairTowers:true});
  assert.equal(changed.length,original.length);
  assert.notDeepEqual(changed.at(-1),original.at(-1));
  assert.equal(F.layoutFailure({tiles:changed},{targets:{requireSupportedLayout:true}}),null);
});
test('key movement can repair two covered keys whose stacks overlap',()=>{
  const {keyMoves}=require('../tools/builder/bank/replay_compose');
  const {keysApart}=require('../tools/builder/bank/fairness');
  const design={tiles:[[0,0,0],[0,0,1],[0,0,2],[6,0,0],[6,0,1],[12,0,0],[18,0,0],[24,0,0]],
    faces:[0,0,1,1,2,2,3,3],down:[],obst:{keys:[0,1],locks:[7]},clock:{i:6,n:7}};
  assert.equal(keysApart(design).ok,false);
  const moves=keyMoves(design,[2,1,4,3,6]);
  assert.ok(moves.some(move=>move.kind==='key'&&move.at===1&&move.with===3));
  assert.ok(moves.every(move=>move.with===3));
});
