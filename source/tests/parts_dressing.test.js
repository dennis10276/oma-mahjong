'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {dress,fillerPairs}=require('../tools/builder/bank/parts_build');
test('reserving all authored part slots keeps their tray partners and picture counts intact',()=>{
  const tiles=[[0,0,0],[4,0,0],[0,0,1],[4,0,1],[14,0,0],[14,0,1],[22,0,0],[26,0,0]];
  const part=(clock=false)=>({labels:[0],tray:[0],down:[false],ice:[0],key:[false],lock:[false],clock:[clock]});
  const d=dress(tiles,[{part:part(true),slots:[0]},{part:part(),slots:[1]}],()=>0);
  assert.notEqual(d.faces[0],d.faces[1]);
  assert.equal(d.faces.filter(f=>f===d.faces[0]).length,2);
  assert.equal(d.faces.filter(f=>f===d.faces[1]).length,2);
  assert.equal(d.faces.length,tiles.length);
});

test('new filler pairs follow the base route when four old partners were consumed by trap parts',()=>{
  const faces=[-1,-1,-1,-1,22,22];
  fillerPairs(faces,[0,1,2,3,4,4],0,()=>0,[0,2,1,3,4,5]);
  assert.equal(faces[0],faces[2]);
  assert.equal(faces[1],faces[3]);
  assert.notEqual(faces[0],faces[1]);
  assert.deepEqual(faces.slice(4),[22,22]);
});

test('filler pairs never wrap around into pictures reserved by the authored parts',()=>{
  const faces =[0,0,-1,-1,-1,-1,-1,-1];
  fillerPairs(faces,[0,0,1,1,2,2,3,3],35,()=>0.99);
  assert.deepEqual(faces,[0,0,35,35,35,35,35,35]);
});

test('a warm deal retains the base clock and untouched obstacles',()=>{
  const tiles=[[0,0,0],[4,0,0],[0,0,1],[4,0,1],[14,0,0],[15,0,1],[22,0,0],[26,0,0]];
  const part={labels:[0,0],tray:[],down:[false,false],ice:[0,0],key:[false,false],lock:[false,false],clock:[false,false]};
  const host={clock:{i:4,n:10},obst:{keys:[0,1],locks:[4],ice:{2:1,6:1}},
    down:[3],solution:[2,3,0,1,5,4,6,7]};
  const result=dress(tiles,[{part,slots:[6,7]}],()=>0,0,[0,0,1,1,2,2,3,3],host);
  assert.equal(result.clock.i,4);
  assert.deepEqual(result.obst,{keys:[0,1],locks:[4],ice:{2:1}});
  assert.deepEqual(result.down,[3]);
});
