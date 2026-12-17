'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {jokerSpend,proveGate}=require('../tools/builder/bank/joker_trial');
const E=require('../tools/builder/engine');
const {auditJokerApproach}=require('../tools/builder/bank/joker_approach');
const {frozenCycle,auditDirectClock}=require('../tools/builder/bank/joker_variants');
const Hard=require('../www/hard');

const board={tiles:[[0,0,0],[0,0,1],[4,0,0],[8,0,0],[12,0,0],[16,0,0],[20,0,0],
  [24,0,0],[28,0,0],[32,0,0],[36,0,0],[40,0,0],[44,0,0]],
  faces:[0,1,0,1,2,2,3,3,4,4,5,5,101],down:[],obst:{keys:[0,6],locks:[1,3,4,5]},clock:{i:4,n:6}};

test('authored level packing preserves a single Joker and legacy packed Joker faces',()=>{
  const design={...board,info:{rate:0,strong:0}};
  const row=Hard.pack(design);
  assert.equal(row[1].length,board.tiles.length);
  assert.deepEqual(Hard.unpack(399,row).faces,board.faces);
  const legacy=Hard.pack({...design,faces:board.faces.map(f=>f===101?63:f)});
  assert.deepEqual(Hard.unpack(399,legacy).faces,board.faces);
});

test('a joker removes the harder waiting picture and its covered mate',()=>{
  const game=E.game(board), earliest=E.start(game);
  const parked=E.step(game,E.step(game,earliest,8),2);
  const use=jokerSpend(game,parked,12);
  assert.equal(use.target,2);
  assert.equal(use.mate,0);
  assert.equal(use.state.alive[0],0);
  assert.equal(use.state.alive[12],0);
  assert.deepEqual(use.state.tray,[8]);
});

test('a joker uses the leftmost tray tile when all waiting pictures have a free twin',()=>{
  const game=E.game(board), earliest=E.start(game);
  const parked=E.step(game,E.step(game,earliest,10),8);
  const use=jokerSpend(game,parked,12);
  assert.equal(use.target,10);
  assert.equal(use.mate,11);
});

test('the lock cycle secures the clock against using the joker on its mate',()=>{
  const setup={key:0,roof:1,joker:12};
  assert.equal(proveGate(board,setup).ok,true);
  assert.equal(proveGate({...board,obst:{...board.obst,locks:[1,3,4]}},setup).ok,false);
  assert.equal(proveGate({...board,clock:{...board.clock,n:10}},setup).ok,false);
});

test('the approach audit distinguishes a single clock tile set from optional routes',()=>{
  const gate={key:0,roof:1,joker:12};
  const exact={...board,clock:{...board.clock,n:5}};
  const one=auditJokerApproach(exact,gate);
  assert.equal(one.status,'complete');
  assert.deepEqual(one.clockSets,[[0,2,4,6,12]]);
  const withSpare=auditJokerApproach(board,gate);
  assert.equal(withSpare.status,'complete');
  assert.ok(withSpare.clockSets.length>1);
  assert.equal(auditJokerApproach(exact,gate,{nodes:0}).status,'unknown');
});

test('a frozen cover needs two unavailable thaw neighbors to survive a wrong joker spend',()=>{
  const design={tiles:[[1,0,1],[0,0,0],[2,0,0],[1,2,1]],faces:[0,1,2,3],obst:{ice:{0:3}}};
  assert.deepEqual(frozenCycle(E.game(design,{reserveCuts:false}),0),[1,2]);
  const loose={...design,obst:{ice:{0:2}}};
  assert.deepEqual(frozenCycle(E.game(loose,{reserveCuts:false}),0),[]);
});

test('a direct-clock audit detects a three-move opening and rules it out behind two keys',()=>{
  const design={tiles:[[1,0,1],[0,0,0],[2,0,0],...Array.from({length:11},(_,i)=>[6+i*4,0,0])],
    faces:[0,1,1,0,101,2,2,3,3,4,4,5,5,6],obst:{ice:{0:2}},clock:{i:0,n:6}};
  const gate={kind:'direct',target:0,joker:4};
  assert.equal(auditDirectClock(design,gate,3).status,'possible');
  const locked={...design,obst:{...design.obst,keys:[5,6],locks:[3]}};
  assert.equal(auditDirectClock(locked,gate,4).status,'ruledOut');
  assert.equal(auditDirectClock(locked,gate,5,{nodes:0}).status,'unknown');
});

test('a late Joker builder can skip clocks that are too early for the slot',()=>{
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
  const {buildJokerVariant}=require('../tools/builder/bank/joker_variants');
  const file=path.join(__dirname,'../analysis/builder/bank/range-350-1000/levels-hard.draft.js');
  const table=vm.runInNewContext(fs.readFileSync(file,'utf8')+';HARD_LEVELS');
  const source=Hard.unpack(351,table.levels[351-table.from]);
  const first=buildJokerVariant(source,'late',{cap:26,wallMs:2500});
  assert.ok(first&&first.clock<10,'expected the original easy opening');
  const later=buildJokerVariant(source,'late',{minClock:10,cap:26,wallMs:2500});
  assert.ok(!later||later.clock>=10);
});
