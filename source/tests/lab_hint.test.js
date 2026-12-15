'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {hintForPosition}=require('../tools/builder/bank/lab_hint');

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
