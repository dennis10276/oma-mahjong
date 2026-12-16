'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {hintForPosition}=require('../tools/builder/bank/lab_hint');
const {solvePosition}=require('../tools/builder/bank/lab_solver');

const board={tiles:Array.from({length:10},(_,i)=>[i*4,0,0]),faces:[0,1,2,3,3,2,1,0,4,4],
  down:[3],obst:{},clock:{i:4,n:4}};
const fresh={alive:Array(10).fill(1),tray:[],moves:0,peek:-1};

test('a current-position hint proposes the correct tap for a peek already open at a full tray',()=>{
  const atClock={alive:[0,0,0,1,1,1,1,1,1,1],tray:[0,1,2],moves:3,peek:3};
  assert.deepEqual(hintForPosition(board,atClock),{status:'win',taps:[4]});
});

test('a missed clock is a proved loss, and exhausted search stays unknown',()=>{
  const expired={alive:[0,0,0,1,1,0,1,1,1,1],tray:[0,1],moves:4,peek:-1};
  assert.equal(hintForPosition(board,expired).status,'lose');
  assert.equal(hintForPosition(board,fresh,{nodes:0,ms:1000}).status,'unknown');
});

test('invalid board state is rejected before running the search',()=>{
  assert.throws(()=>hintForPosition(board,{...fresh,tray:[2]}),/tray/);
  assert.throws(()=>hintForPosition(board,{...fresh,moves:5}),/moves/);
});

test('solves all the way from a full tray and an already open picture',()=>{
  const atClock={alive:[0,0,0,1,1,1,1,1,1,1],tray:[0,1,2],moves:3,peek:3};
  const answer=solvePosition(board,atClock);
  assert.equal(answer.status,'win');
  assert.equal(answer.route[0].tap,4);
  assert.equal(answer.route.at(-1).moves,10);
});

test('a parked joker can remotely take the clock on the last action',()=>{
  const jokerBoard={tiles:[[0,0,0],[4,0,0],[8,0,0]],faces:[101,4,4],down:[],obst:{ice:{2:2}},clock:{i:2,n:2}};
  const state={alive:[0,1,1],tray:[0],moves:1};
  const answer=solvePosition(jokerBoard,state);
  assert.equal(answer.status,'win');
  assert.deepEqual(answer.route,[{tap:1,moves:3,peek:-1,tray:[],removed:[1,2]}]);
  assert.equal(solvePosition(jokerBoard,{...state,moves:2}).status,'lose');
  assert.equal(solvePosition(jokerBoard,state,{nodes:0}).status,'unknown');
});
