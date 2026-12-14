'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = '../tools/builder/bank/trap_calibration';
const fs = require('node:fs');
const calibration = fs.existsSync(require('node:path').resolve(__dirname, path + '.js')) ? require(path) : {};
const board = {tiles:[[0,0,0],[4,0,0],[8,0,0],[12,0,0]],faces:[0,0,1,1],down:[],
  obst:{keys:[],locks:[],ice:{}},clock:{i:0,n:1},solution:[0,1,2,3]};
const row = {lv:350,design:board,status:'cleared',minutes:5,losses:[]};

test('a clock count and a single observation cannot qualify a new deal', () => {
  assert.equal(typeof calibration.fit, 'function');
  const model = calibration.fit({first:[row],second:[{...row,status:'unknown',minutes:null}]});
  const result = calibration.estimate(board,model);
  assert.equal(result.status,'uncertain');
  assert.equal(result.score,null);
  assert.equal(model.validation.second.observations,0);
});
test('repeated layouts cannot score their own held-out performances', () => {
  const recolored={...board,faces:[5,5,8,8]};
  const model=calibration.fit({first:[row,{...row,lv:351,design:recolored}],second:[row]});
  assert.equal(model.validation.first.tested,0);
  assert.equal(model.validation.first.groups,1);
});
test('a fatal tray match and a free clock remain distinguishable', () => {
  const state={alive:[1,1,1,0],tray:[3],moves:1,clockTaken:false};
  assert.equal(calibration.cueForLoss(board,{before:state,tiles:[0]}),'clock');
  assert.equal(calibration.cueForLoss(board,{before:state,tiles:[2]}),'tray match');
});
test('the survey sees decisions that only appear after the opening', () => {
  const hiddenClock={...board,tiles:[[0,0,2],[0,0,1],[0,0,0],[6,0,0]],clock:{i:2,n:3}};
  const p=calibration.profile(hiddenClock);
  assert.ok(p.checkpoints>=2);
  assert.ok(p.failures['clock cover']+p.failures['visible pair']+p.failures.single>0);
});
