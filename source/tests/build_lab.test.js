'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const {withJokerTip}=require('../tools/lab/joker_home_tip');

test('the Joker tip joins the home rotation once and respects unlock progress',()=>{
  const {tips,lang}=withJokerTip({tips:"const HOME_TIPS = [['⏰', 'clock', () => true]];",lang:"const TEXT = {\n  tip_clock: ['nl','en'],\n};"});
  const context={S:{level:12,seenSp:{}},RULES:{specials:{jokerFrom:30}},help:()=>({jokersGoneFrom:50})};
  vm.createContext(context);
  const visible=vm.runInContext(tips+"\n() => HOME_TIPS.filter(t => t[2]()).map(t => t[1]).join(',')",context);
  assert.equal(visible(),'clock');
  context.S.level=30;
  assert.equal(visible(),'joker,clock');
  context.S.level=201;
  context.S.seenSp.joker2=true;
  assert.equal(visible(),'joker,clock');
  assert.deepEqual(withJokerTip({tips,lang}),{tips,lang});
  assert.match(lang,/tip_joker:.*meest linkse.*leftmost/);
});

test('the lab boots a split save build and restores the default theme once',t=>{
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

  const bootstrap=html.match(/<script>\s*(\/\* level lab:[\s\S]*?)<\/script>/)[1];
  const boot=store=>vm.runInNewContext(bootstrap,{
    window:{},navigator:{},XMLHttpRequest:function(){},
    localStorage:{getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)},
  });
  const saveKey='omamj.v1';
  const fresh=new Map();
  boot(fresh);
  const saved=JSON.parse(fresh.get(saveKey));
  assert.equal(saved.theme,'sunflower');
  assert.equal(saved.bg,'sunfield');

  const existing=new Map([[saveKey,JSON.stringify({level:201,theme:'classic',bg:'jade',owned:{tiles:['classic'],bg:['jade']}})],
    ['omamj.lab.ratings','ratings'],['omamj.cur','in-progress']]);
  boot(existing);
  const updated=JSON.parse(existing.get(saveKey));
  assert.equal(updated.theme,'sunflower');
  assert.equal(updated.bg,'sunfield');
  assert.deepEqual(updated.owned.tiles,['classic','sunflower']);
  assert.deepEqual(updated.owned.bg,['jade','sunfield']);
  assert.equal(existing.get('omamj.lab.ratings'),'ratings');
  assert.equal(existing.get('omamj.cur'),'in-progress');

  const custom=new Map([[saveKey,JSON.stringify({theme:'fruit',bg:'forest'})]]);
  boot(custom);
  assert.equal(JSON.parse(custom.get(saveKey)).theme,'fruit');
  assert.equal(JSON.parse(custom.get(saveKey)).bg,'forest');

  existing.set(saveKey,JSON.stringify({...updated,theme:'classic',bg:'jade'}));
  boot(existing);
  assert.equal(JSON.parse(existing.get(saveKey)).theme,'classic');
  assert.equal(JSON.parse(existing.get(saveKey)).bg,'jade');
});

test('a lab file with help off gets pages without the hint, solve and clock-route buttons',t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'oma-lab-help-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const tools=path.join(tmp,'tools','lab'),www=path.join(tmp,'www');
  fs.mkdirSync(tools,{recursive:true});
  fs.mkdirSync(path.join(www,'js','core'),{recursive:true});
  fs.copyFileSync(path.resolve(__dirname,'../tools/lab/build_lab.js'),path.join(tools,'build_lab.js'));
  for(const name of ['lab.js','lab-ideas.js']) fs.writeFileSync(path.join(tools,name),'');
  fs.writeFileSync(path.join(www,'js','core','save.js'),"const RESET_ID = 'lab-test-marker';");
  fs.writeFileSync(path.join(www,'index.html'),"<!doctype html><html><head><meta charset=\"utf-8\"></head><body><script>var FILES=['js/main.js'];</script></body></html>");
  const pages=(name,ideas)=>{
    const file=path.join(tmp,name+'.js'),out=path.join(tmp,name);
    fs.writeFileSync(file,'const LAB_IDEAS = '+JSON.stringify(ideas)+';');
    const result=spawnSync(process.execPath,[path.join(tools,'build_lab.js'),out,file],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    return ['index.html','lab.html'].map(page=>fs.readFileSync(path.join(out,page),'utf8'));
  };
  const hides=/#labHintControls,#labHintStatus,#labWay\{display:none!important\}/;
  for(const page of pages('timed',{help:false,ideas:[]})) assert.match(page,hides);
  for(const page of pages('helped',{ideas:[]})) assert.doesNotMatch(page,hides);
});
