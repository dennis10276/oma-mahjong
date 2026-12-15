'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {dress}=require('../tools/builder/bank/parts_build');
test('reserving all authored part slots keeps their tray partners and picture counts intact',()=>{
  const tiles=[[0,0,0],[4,0,0],[0,0,1],[4,0,1],[14,0,0],[14,0,1],[22,0,0],[26,0,0]];
  const part=(clock=false)=>({labels:[0],tray:[0],down:[false],ice:[0],key:[false],lock:[false],clock:[clock]});
  const d=dress(tiles,[{part:part(true),slots:[0]},{part:part(),slots:[1]}],()=>0);
  assert.notEqual(d.faces[0],d.faces[1]);
  assert.equal(d.faces.filter(f=>f===d.faces[0]).length,2);
  assert.equal(d.faces.filter(f=>f===d.faces[1]).length,2);
  assert.equal(d.faces.length,tiles.length);
});
