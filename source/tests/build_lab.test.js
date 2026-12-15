'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');

test('the lab builder reads the reset marker from the split save module',t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'oma-lab-builder-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const tools=path.join(tmp,'tools','lab'),www=path.join(tmp,'www'),out=path.join(tmp,'out');
  fs.mkdirSync(tools,{recursive:true});
  fs.mkdirSync(path.join(www,'js','core'),{recursive:true});
  fs.copyFileSync(path.resolve(__dirname,'../tools/lab/build_lab.js'),path.join(tools,'build_lab.js'));
  for(const name of ['lab.js','lab-ideas.js']) fs.writeFileSync(path.join(tools,name),'');
  fs.writeFileSync(path.join(www,'js','core','save.js'),"const RESET_ID = 'lab-test-marker';");
  fs.writeFileSync(path.join(www,'index.html'),"<!doctype html><html><head><meta charset=\"utf-8\"></head><body><script>var FILES=['js/main.js'];</script></body></html>");
  const result=spawnSync(process.execPath,[path.join(tools,'build_lab.js'),out],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const html=fs.readFileSync(path.join(out,'index.html'),'utf8');
  assert.match(html,/localStorage\.setItem\('omamj\.reset', 'lab-test-marker'\)/);
  assert.match(html,/lab-ideas\.js/);
});
