#!/usr/bin/env node
'use strict';
// Draft generation from measured losing choices. The two players may be caught
// at different decisions. Donor minutes remain observations on the source board.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {parseArgs} = require('node:util');
const P = require('./parts');
const {build} = require('./parts_build');
const {measureForBuild} = require('../footprint');
const geometry = require('./narrow_methods');
const {MAX_CLOCK} = require('../clock_limit');

function selectEvidence(evidence, donors, players) {
  let best = null, bestScore = -1;
  for (const a of evidence) for (const b of evidence) {
    if (a.at >= b.at || a.part === b.part || a.wrong.some(tile => b.wrong.includes(tile))) continue;
    const support = players.map(name => (donors[a.part].minutes[name] || 0) + (donors[b.part].minutes[name] || 0));
    const score = Math.min(...support);
    if (score > 0 && score > bestScore) { best = [a,b]; bestScore = score; }
  }
  return best;
}

function layoutEntry(tiles, level, faces) {
  if ((tiles.length !== 96 && (tiles.length < 72 || tiles.length > 88 || tiles.length%2)) ||
      !measureForBuild({tiles},{targets:{ordinaryTileFloor:true,bigTileFloor:true}}).ok ||
      tiles.some(tile=>tile[2]>2) || !geometry.valid(tiles)) return null;
  const outline=tiles.filter(t=>t[2]===0);
  const left=Math.min(...outline.map(t=>t[0])), top=Math.min(...outline.map(t=>t[1]));
  const right=Math.max(...outline.map(t=>t[0])), bottom=Math.max(...outline.map(t=>t[1]));
  const shape=[[left,top],[right,top],[left,bottom],[right,bottom]].map(([a,b])=>
    outline.map(([x,y])=>[Math.abs(x-a),Math.abs(y-b)].join(',')).sort().join(';')).sort()[0];
  return {level,tiles,shape,faces};
}

function catalogue(rows) {
  const layouts=[], donors=[], players=Object.keys(rows.find(r=>r.minutes)?.minutes || {});
  if (players.length!==2) throw Error('Provide the two-player trap-minutes report');
  const shapes=new Set();
  function addLayout(layout) {
    if (!layout) return;
    const key=(layout.tiles.length===96?'tenth:':'ordinary:')+layout.shape;
    if (shapes.has(key)) return;
    shapes.add(key);
    layouts.push(layout);
  }
  for(const r of rows) {
    if (!r.design?.clock || r.score==null) continue;
    addLayout(layoutEntry(r.design.tiles,r.lv,r.design.faces));
    for (const [decision, fatal] of (r.decisions || r.fatal || []).entries()) {
      if (!fatal.before || !players.some(p=>fatal.minutes[p]>0)) continue;
      const part=P.cut(r.design,fatal,{level:r.lv});
      donors.push({level:r.lv,decision,tiles:fatal.tiles,minutes:fatal.minutes,part});
    }
  }
  for(const [id, layout] of Object.entries(require('./hand').layouts())) {
    addLayout(layoutEntry(layout.tiles,10000+Number(id)));
  }
  donors.sort((a,b)=>b.part.minutes-a.part.minutes || a.level-b.level);
  return {layouts:layouts.sort((a,b)=>a.level-b.level),donors,players};
}

function random(seed) {
  let v=seed>>>0;
  return () => { v=(Math.imul(v,1664525)+1013904223)>>>0; return v/2**32; };
}

function recipes(catalog, from, to, generation=0) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from<350 || to>1000 || from>to) throw Error('Expected levels within 350–1000');
  // Walk from 350 even for a resumed subrange so adjoining jobs share history.
  const result=[], used=new Set(), recent=[];
  for (let level=350; level<=to; level++) {
    const rng=random(Math.imul(level,2654435761));
    const tenth=level%10===0;
    const hosts=catalog.layouts.filter(l=>(l.tiles.length===96)===tenth && !recent.slice(-8).includes(l.shape));
    const varied=tenth?hosts.filter(l=>!recent.slice(-10).includes(l.shape)):hosts;
    const available=varied.length?varied:hosts;
    const host=available[Math.floor(rng()*available.length)];
    const donorRandom=random((Math.imul(level,2654435761) + Math.imul(generation,2246822519))>>>0);
    let recipe;
    if (host) {
      const pool=catalog.donors.filter(p=>p.level!==host.level);
      for (let tryNo=0;tryNo<100 && !recipe;tryNo++) {
        const parts=[];
        for (let i=0;i<3;i++) {
          const fitsSize=x=>i===2 || (x.part.source?.length??0)<=7;
          const options=pool.filter(x=>fitsSize(x) && !parts.some(p=>p.level===x.level));
          if (!options.length) break;
          parts.push(options[Math.floor(donorRandom()**2*options.length)]);
        }
        if (parts.length!==3 || !catalog.players.every(n=>parts.some(p=>p.minutes[n]>0))) continue;
        const id=parts.map(p=>p.level+'/'+p.decision).sort().join('|');
        if (used.has(id)) continue;
        used.add(id);
        recipe={level,layout:host.level,donors:parts.map(p=>({level:p.level,decision:p.decision,tiles:p.tiles,minutes:p.minutes})),
          spare:(level-350)%3===0?1:0};
      }
    }
    recent.push(recipe?host.shape:null);
    if(level>=from) result.push(recipe || {level,shortage:host?'donor combinations':'eligible layout'});
  }
  return result;
}

function write(file,data) {
  const tmp=file+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(data)+'\n');
  fs.renameSync(tmp,file);
}

function main(argv) {
  const {values:v}=parseArgs({args:argv, options:{from:{type:'string'},to:{type:'string'},minutes:{type:'string'},
    out:{type:'string'},limit:{type:'string',default:'1'},'plan-only':{type:'boolean'},'wall-ms':{type:'string',default:'45000'}}});
  if (!v.minutes || !v.out) throw Error('Use --minutes report.json --out directory --from 350 --to 500 [--plan-only | --limit N]');
  const limit=Number(v.limit),wallMs=Number(v['wall-ms']);
  if (!Number.isSafeInteger(limit)||limit<1||!Number.isSafeInteger(wallMs)||wallMs<1) throw Error('Invalid job budget');
  const bytes=fs.readFileSync(v.minutes), catalog=catalogue(JSON.parse(bytes)), plan=recipes(catalog,+v.from,+v.to);
  const digest=crypto.createHash('sha256').update(bytes).digest('hex');
  fs.mkdirSync(v.out,{recursive:true});
  // Separate invocations share progress by slot. Reserve the output directory so
  // concurrent runs cannot assign the same seed or partially replace a board.
  const lock=path.join(v.out,'parts-range.lock'), handle=fs.openSync(lock,'wx');
  try {
    write(path.join(v.out,'plan-'+v.from+'-'+v.to+'.json'),{source:digest,players:catalog.players,plan});
    if (v['plan-only']) return console.log(JSON.stringify({slots:plan.length,recipes:plan.filter(r=>!r.shortage).length}));
    const jobs=[], selected=new Set();
    const combination=r=>r.donors.map(d=>d.level+'/'+d.decision).sort().join('|');
    for (const name of fs.readdirSync(v.out).filter(name=>/^slot-\d+\.json$/.test(name))) {
      const row=JSON.parse(fs.readFileSync(path.join(v.out,name)));
      if (row.source!==digest) throw Error('Different source report in '+name);
      if (row.accepted) selected.add(combination(row.recipe));
    }
    for(const recipe of plan.filter(r=>!r.shortage)) {
      const file=path.join(v.out,'slot-'+recipe.level+'.json');
      const prior=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):null;
      if (prior && prior.source!==digest) throw Error('Different source report in '+file);
      if (!prior?.accepted) jobs.push({file,recipe,attempt:(prior?.attempt || 0)+1});
    }
    jobs.sort((a,b)=>a.attempt-b.attempt || a.recipe.level-b.recipe.level);
    const alternatives=new Map();
    for(const job of jobs.slice(0,limit)) {
      const {file,attempt}=job;
      let recipe=job.recipe, generation=attempt-1;
      while(generation || selected.has(combination(recipe))) {
        if (!generation) generation=1;
        if (!alternatives.has(generation)) alternatives.set(generation,recipes(catalog,+v.from,+v.to,generation));
        recipe=alternatives.get(generation)[job.recipe.level-Number(v.from)];
        if (recipe.shortage || !selected.has(combination(recipe))) break;
        if (++generation > attempt+100) throw Error('Donor combinations exhausted');
      }
      if (recipe.shortage) {write(file,{source:digest,recipe,attempt,accepted:false,reason:recipe.shortage});continue;}
      const donors=recipe.donors.map(d=>catalog.donors.find(x=>x.level===d.level && x.decision===d.decision));
      const layout=catalog.layouts.find(l=>l.level===recipe.layout);
      const seed=recipe.level+1009*(attempt-1);
      const board=build({layout,parts:donors.map(d=>d.part),seed,minClock:10,maxClock:MAX_CLOCK,spare:recipe.spare,multipleDecisions:true,wallMs});
      const matched=board.fail?null:selectEvidence(board.evidence,donors,catalog.players);
      const accepted=!!matched;
      if (accepted) selected.add(combination(recipe));
      write(file,{source:digest,recipe,attempt,seed,accepted,...(accepted?{board,matched}:{reason:board.fail || 'player evidence'})});
      console.log(JSON.stringify({level:recipe.level,attempt,accepted,reason:board.fail || (accepted?null:'player evidence')}));
    }
  } finally { fs.closeSync(handle); fs.unlinkSync(lock); }
}
module.exports={recipes,catalogue,selectEvidence};
if(require.main===module) main(process.argv.slice(2));
