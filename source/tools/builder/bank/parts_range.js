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
const MAX_CLOCK = 30; // Production drafts. Older one-part certificates still use their original limits.

const {anchorRows, compose, selectEvidence} = require('./replay_compose');
const {outline} = require('./remix');
const {expandFinish} = require('./expand_finish');
const {layoutFailure} = require('../footprint');
const Fair = require('./fairness');
const Engine = require('../engine');
const {polishDraft} = require('./repair_replay_finish');
const {canonicalBody} = require('./launch_audit');
const {jokerReservation} = require('./range');
const ledger = require('./ledger');
const QUALIFICATION = 1;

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
      donors.push({level:r.lv,decision,tiles:fatal.tiles,minutes:fatal.minutes,part,
        ...(fatal.removals ? {removals:fatal.removals, measuredMs:fatal.measuredMs, minutesPerMove:fatal.minutesPerMove} : {})});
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

function growthPool(templates, accepted, level, attempt) {
  const adjacentFamilies=new Set(accepted.filter(row=>Math.abs(row.recipe.level-level)===10).map(row=>row.board.layout));
  const candidates=[...templates,...accepted.map(row=>({...row.board,recipe:row.recipe}))]
    .filter(candidate=>!adjacentFamilies.has(candidate.layout??candidate.source)&&candidate.design?.tiles?.length<96);
  const offset=(Math.floor((level-350)/10)+attempt-1)%Math.max(candidates.length,1);
  return candidates.slice(offset).concat(candidates.slice(0,offset));
}

function recipes(catalog, from, to, generation=0) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from<350 || to>1000 || from>to) throw Error('Expected levels within 350–1000');
  // Walk from 350 even for a resumed subrange so adjoining jobs share history.
  const result=[], used=new Set(), recent=[];
  for (let level=350; level<=to; level++) {
    const reserved=jokerReservation(level);
    if (reserved) {
      recent.push(null);
      if (level>=from) result.push(reserved);
      continue;
    }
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

function growTemplate(candidate, recipe, players, seed, wallMs) {
  const {design}=candidate;
  if(!design?.solution||design.tiles.length<76||design.tiles.length>=96) return {fail:'growthTemplate'};
  const evidence=candidate.evidence||candidate.sourceParts||[];
  const sources=candidate.recipe?.donors||evidence.map(w=>({
    level:w.level??candidate.layout??candidate.source,decision:w.sourceDecision,minutes:w.minutes,tiles:w.wrong,
  }));
  if(evidence.length<2||sources.length<2||sources.some(s=>!Number.isInteger(s.level)||!Number.isInteger(s.decision))||
      !players.every(name=>sources.some(s=>s.minutes?.[name]>0))) return {fail:'growthEvidence'};
  const g=Engine.game(design), minimum=Engine.clockShortest(g,{nodes:250000,ms:700});
  if(!minimum||minimum.unsure||minimum.k+recipe.spare>MAX_CLOCK) return {fail:'growthClock'};
  const resized=expandFinish({...design,clock:{...design.clock,n:minimum.k+recipe.spare}},
    {seed,wallMs,forks:candidate.novel?[...evidence,candidate.novel]:evidence});
  if(resized.fail) return resized;
  const d=resized.design;
  const problem=layoutFailure(d,{targets:{requireSupportedLayout:true}});
  if(problem) return {fail:problem};
  if(Fair.guessFree(d,{ms:3000}).result!=='yes') return {fail:'growthGuessFree'};
  const matched=resized.evidence;
  return {board:{...resized,layout:candidate.layout??candidate.source??sources[0].level},
    matched,recipe:{...recipe,method:'expanded-replay',layout:candidate.layout??candidate.source??sources[0].level,donors:sources}};
}

function write(file,data) {
  const tmp=file+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(data)+'\n');
  fs.renameSync(tmp,file);
}

function main(argv) {
  const {values:v}=parseArgs({args:argv, options:{from:{type:'string'},to:{type:'string'},minutes:{type:'string'},
    out:{type:'string'},limit:{type:'string',default:'1'},seed:{type:'string'},templates:{type:'string'},'plan-only':{type:'boolean'},
    'wall-ms':{type:'string',default:'45000'},'repair-ms':{type:'string',default:'6500'},'repair-seed':{type:'string'}}});
  if (!v.minutes || !v.out) throw Error('Use --minutes report.json --out directory --from 350 --to 500 [--plan-only | --limit N]');
  const limit=Number(v.limit),wallMs=Number(v['wall-ms']),repairMs=Number(v['repair-ms']);
  const firstSeed=v.seed===undefined?null:Number(v.seed), firstRepairSeed=v['repair-seed']===undefined?null:Number(v['repair-seed']);
  if ([limit,wallMs,repairMs].some(n=>!Number.isSafeInteger(n)||n<1)||
      [firstSeed,firstRepairSeed].some(n=>n!==null&&!Number.isSafeInteger(n))) throw Error('Invalid job budget or seed');
  const bytes=fs.readFileSync(v.minutes), rows=JSON.parse(bytes);
  const catalog=catalogue(rows), plan=recipes(catalog,+v.from,+v.to);
  const templates=v.templates?JSON.parse(fs.readFileSync(v.templates,'utf8')):[];
  const digest=crypto.createHash('sha256').update(bytes).digest('hex');
  fs.mkdirSync(v.out,{recursive:true});
  // Separate invocations share progress by slot. Reserve the output directory so
  // concurrent runs cannot assign the same seed or partially replace a board.
  const lock=path.join(v.out,'parts-range.lock'), handle=fs.openSync(lock,'wx');
  try {
    write(path.join(v.out,'plan-'+v.from+'-'+v.to+'.json'),{source:digest,players:catalog.players,plan});
    if (v['plan-only']) return console.log(JSON.stringify({slots:plan.length,recipes:plan.filter(r=>!r.shortage).length}));
    const jobs=[], selected=new Set(), bodies=new Set(), acceptedRows=[];
    const anchors=anchorRows(rows,catalog.players);
    const combination=r=>r.donors.map(d=>d.level+'/'+d.decision).sort().join('|');
    for (const name of fs.readdirSync(v.out).filter(name=>/^slot-\d+\.json$/.test(name))) {
      const row=JSON.parse(fs.readFileSync(path.join(v.out,name)));
      if (row.source!==digest) throw Error('Different source report in '+name);
      if (jokerReservation(row.recipe.level)) continue;
      if (row.accepted&&row.qualification===QUALIFICATION) {
        selected.add(combination(row.recipe));
        bodies.add(canonicalBody(row.board.design));
        acceptedRows.push(row);
      }
    }
    for(const recipe of plan.filter(r=>!r.shortage)) {
      const file=path.join(v.out,'slot-'+recipe.level+'.json');
      const prior=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):null;
      if (prior && prior.source!==digest) throw Error('Different source report in '+file);
      if (!prior?.accepted||prior.qualification!==QUALIFICATION) {
        const legacy=prior?.priorDraft||(prior?.accepted?{board:prior.board,recipe:prior.recipe,matched:prior.matched}:null);
        jobs.push({file,recipe,legacy,attempt:(prior?.attempt || 0)+1});
      }
    }
    jobs.sort((a,b)=>a.attempt-b.attempt || a.recipe.level-b.recipe.level);
    const alternatives=new Map();
    for(const job of jobs.slice(0,limit)) {
      const {file,attempt,legacy}=job;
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
      const seed=(firstSeed===null?recipe.level:firstSeed+recipe.level-350)+1009*(attempt-1);
      // Changing the finish search seed must not change which trap is constructed.
      const repairSeed=firstRepairSeed===null?seed:firstRepairSeed+recipe.level-Number(v.from)+1009*(attempt-1);
      const until=Date.now()+wallMs;
      const previous=acceptedRows.filter(x=>Math.abs(x.recipe.level-recipe.level)<=ledger.RULES.layoutWindow);
      const avoid=previous.map(x=>outline(x.board.design));
      const tally={};
      const reject=why=>{tally[why]=(tally[why]||0)+1;return null;};
      const qualify=proposed=>{
        const {board,matched,recipe}=proposed;
        const remaining=until-Date.now();
        if(remaining<=0) return reject('qualificationBudget');
        if(selected.has(combination(recipe))) return reject('reusedDecisions');
        const cells=outline(board.design).split(';');
        if(previous.some(x=>x.board.layout===board.layout)||
          avoid.some(shape=>ledger.overlap({cells},{cells:shape.split(';')})>ledger.RULES.overlap)) return reject('nearbyLayout');
        const repaired=polishDraft({...board,level:recipe.level,recipe,matched},{seed:repairSeed,wallMs:Math.min(repairMs,remaining)});
        if(repaired.fail) return reject(repaired.fail);
        if(bodies.has(canonicalBody(repaired.design))) return reject('repeatedBoard');
        return {...proposed,board:{...board,design:repaired.design},repairs:repaired.steps};
      };
      const eligible=anchors.filter(r=>(r.design.tiles.length===96)===(recipe.level%10===0) &&
        r.design.tiles.length>=72 && (r.design.tiles.length<=88 || r.design.tiles.length===96) &&
        !previous.some(x=>x.board.layout===r.lv));
      const offset=(recipe.level-350+attempt-1)%Math.max(eligible.length,1);
      const ordered=eligible.slice(offset).concat(eligible.slice(0,offset));
      let acceptedDraft=legacy?qualify(legacy):null;
      // Leave room for composing small parts directly on the planned host.
      const replayEnd=Date.now()+Math.max(0,Math.floor((until-Date.now())*.75));
      if(!acceptedDraft&&recipe.level%10===0) {
        for(const candidate of growthPool(templates,acceptedRows,recipe.level,attempt)) {
          const left=replayEnd-Date.now();
          if(left<=0) break;
          const result=growTemplate(candidate,recipe,catalog.players,seed,Math.min(left,5500));
          if(result.fail) {reject(result.fail);continue;}
          acceptedDraft=qualify(result);
          if(acceptedDraft) break;
        }
      }
      for(const row of acceptedDraft?[]:ordered) {
        const remaining=replayEnd-Date.now();
        if (remaining<=0) break;
        const candidate=compose(row,{players:catalog.players,spare:recipe.spare,maxClock:MAX_CLOCK,seed,
          wallMs:Math.min(8000,remaining),avoid,attempts:150,repairTowers:true});
        if (candidate.design) {
          const shape=layoutFailure(candidate.design,{targets:{requireSupportedLayout:true}});
          if(shape) {tally[shape]=(tally[shape]||0)+1;continue;}
          const selectedRecipe={...recipe,layout:row.lv,method:'replay',donors:candidate.evidence.map(w=>({
            level:row.lv,decision:w.sourceDecision,tiles:w.wrong,minutes:w.minutes,
          }))};
          acceptedDraft=qualify({board:candidate,matched:candidate.evidence,recipe:selectedRecipe});
          if(acceptedDraft) break;
        } else {
          reject(candidate.fail);
          for(const [cause,count] of Object.entries(candidate.failures||{})) tally[cause]=(tally[cause]||0)+count;
        }
      }
      const coldTime=until-Date.now();
      if (!acceptedDraft && coldTime>1 && !avoid.includes(outline({tiles:layout.tiles}))) {
        const board=build({layout,parts:donors.map(d=>d.part),seed,minClock:10,maxClock:MAX_CLOCK,spare:recipe.spare,
          multipleDecisions:true,wallMs:Math.floor(coldTime*.8)});
        const matched=board.fail?null:selectEvidence(board.evidence,donors,catalog.players);
        if(matched) acceptedDraft=qualify({board,matched,recipe});
        else reject(board.fail||'playerEvidence');
      }
      const accepted=!!acceptedDraft;
      const result={source:digest,recipe,attempt,seed,repairSeed,accepted,diagnostics:tally,...(accepted?
        {...acceptedDraft,qualification:QUALIFICATION}:{reason:'noQualifiedDraft',...(legacy?{priorDraft:legacy}:{})})};
      if (accepted) {
        selected.add(combination(result.recipe));
        bodies.add(canonicalBody(result.board.design));
        acceptedRows.push(result);
      }
      write(file,result);
      console.log(JSON.stringify({level:result.recipe.level,attempt,accepted,method:result.recipe.method,reason:result.reason,
        ...(accepted?{clock:result.board.clock.n,layout:result.board.layout,repairs:result.repairs}:{})}));
    }
  } finally { fs.closeSync(handle); fs.unlinkSync(lock); }
}
module.exports={recipes,catalogue,selectEvidence,growTemplate,growthPool};
if(require.main===module) main(process.argv.slice(2));
