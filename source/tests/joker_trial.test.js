'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {jokerSpend,proveGate}=require('../tools/builder/bank/joker_trial');
const E=require('../tools/builder/engine');
const {auditJokerApproach}=require('../tools/builder/bank/joker_approach');
const {frozenCycle}=require('../tools/builder/bank/joker_variants');

const board={tiles:[[0,0,0],[0,0,1],[4,0,0],[8,0,0],[12,0,0],[16,0,0],[20,0,0],
  [24,0,0],[28,0,0],[32,0,0],[36,0,0],[40,0,0],[44,0,0]],
  faces:[0,1,0,1,2,2,3,3,4,4,5,5,101],down:[],obst:{keys:[0,6],locks:[1,3,4,5]},clock:{i:4,n:6}};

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
