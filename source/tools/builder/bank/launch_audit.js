#!/usr/bin/env node
'use strict';
// Independently check an offline batch. Reports unresolved evidence and gaps.
const fs=require('node:fs');
const path=require('node:path');
const {parseArgs}=require('node:util');
const {createHash}=require('node:crypto');
const E=require('../engine');
const P=require('./parts');
const F=require('../footprint');
const Fair=require('./fairness');
const {outline}=require('./remix');
const calibration=require('./trap_calibration');
const {closeTwins}=require('./separate');
const {expert}=require('./feel');
const ledger=require('./ledger');
const {jokerReservation}=require('./range');

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ranges=[{from:350,to:500},{from:501,to:650},{from:651,to:800},{from:801,to:1000}];
const target={targets:{ordinaryTileFloor:true,bigTileFloor:true,requireSupportedLayout:true}};
const budget={nodes:250000,ms:6000};

function canonicalBody(d) {
  // Coordinate order and picture names are presentation details. Four copies
  // stay in one group, so an arbitrary two-by-two split cannot hide a rerun.
  const representations=[];
  for(const [sx,sy] of [[1,1],[-1,1],[1,-1],[-1,-1]]) {
    const x0=Math.min(...d.tiles.map(t=>sx*t[0])), y0=Math.min(...d.tiles.map(t=>sy*t[1]));
    const cells=d.tiles.map(([x,y,z])=>[sx*x-x0,sy*y-y0,z].join(','));
    const groups=new Map();
    for(const [i,face] of d.faces.entries()) {
      if(!groups.has(face)) groups.set(face,[]);
      groups.get(face).push(cells[i]);
    }
    const groupKeys=[...groups].map(([face,ids])=>[face===101?'joker':'picture',ids.sort()]).sort((a,b)=>a[1].join('/').localeCompare(b[1].join('/')));
    const tag=name=>(d.obst?.[name]||[]).map(i=>cells[i]).sort();
    const ice=Object.entries(d.obst?.ice||{}).map(([i,n])=>[cells[i],n]).sort();
    representations.push(JSON.stringify([cells.slice().sort(),groupKeys,(d.down||[]).map(i=>cells[i]).sort(),
      tag('keys'),tag('locks'),tag('keys2'),tag('locks2'),ice,d.clock?cells[d.clock.i]:null]));
  }
  return digest(representations.sort()[0]);
}

function coverage(rows,from,to) {
  if(!Number.isInteger(from)||!Number.isInteger(to)||from>to) throw Error('Invalid audit range');
  const counts=new Map();
  for(const r of rows) counts.set(r.level,(counts.get(r.level)||0)+1);
  const missing=[], duplicates=[], unexpected=[];
  for(let n=from;n<=to;n++) {
    if(!counts.has(n)) missing.push(n);
    else if(counts.get(n)>1) duplicates.push(n);
  }
  for(const level of counts.keys()) if(!Number.isInteger(level)||level<from||level>to) unexpected.push(level);
  return {total:to-from+1,missing,duplicates,unexpected,complete:!missing.length&&!duplicates.length&&!unexpected.length};
}

function median(xs) {
  const values=xs.slice().sort((a,b)=>a-b),mid=Math.floor(values.length/2);
  return values.length%2?values[mid]:(values[mid-1]+values[mid])/2;
}

function curve(rows,bands,players) {
  const blocks=bands.map(({from,to})=>{
    const candidates=rows.filter(r=>r.level>=from&&r.level<=to);
    const medians=Object.fromEntries(players.map(name=>{
      const values=candidates.map(r=>r.progress?.[name]);
      return [name,values.length&&values.every(Number.isFinite)?median(values):null];
    }));
    return {from,to,boards:candidates.length,medians};
  });
  const unproven=players.length<2||blocks.length<2||blocks.some(b=>Object.values(b.medians).some(v=>v===null));
  const rising=!unproven&&players.every(name=>blocks.slice(1).every((b,i)=>b.medians[name]>blocks[i].medians[name]));
  return {status:unproven?'unproven':rising?'rising':'flatOrFalling',blocks};
}

function approvedEvidence(d, evidence) {
  // Group alternate orders of the same wrong choice under one trap.
  const candidates=evidence.filter(w=>Array.isArray(w.wrong)&&w.wrong.length);
  const choices=candidates.map(w=>w.wrong);
  const proved=new Map();
  for(const w of P.decisions(d,choices)) {
    if(w.runway<3||(candidates[w.part].at!==undefined&&w.at!==candidates[w.part].at)) continue;
    const key=[w.at,...w.wrong.slice().sort((a,b)=>a-b)].join(',');
    if(!proved.has(key)||proved.get(key).runway<w.runway) proved.set(key,w);
  }
  return [...proved.values()];
}

function inspect(record,model) {
  const {level,design:d}=record;
  const out={level,issues:[],progress:null,progressStatus:'unproven'};
  const joker=d?.faces?.includes(101) || false;
  const reservation=jokerReservation(level);
  if(reservation&&!joker) out.issues.push('missingScheduledJoker');
  if(joker&&!reservation) out.issues.push('unscheduledJoker');
  if(!d?.tiles?.length||!d.faces||d.faces.length!==d.tiles.length||!d.clock||(!joker&&!Array.isArray(d.solution))) {
    out.issues.push('missingDesign');return out;
  }
  const problem=name=>out.issues.push(name);
  const assignedJoker=joker&&reservation&&record.jokerDraft===reservation.jokerDraft;
  const badSize=assignedJoker?d.tiles.length!==reservation.jokerTiles:
    level%10===0?d.tiles.length!==96:d.tiles.length<72||d.tiles.length>88;
  if(badSize) problem('tileCount');
  const footprint=F.measureForBuild(d,target);
  out.tilePx=footprint.tilePx;
  if(!footprint.ok) problem('phoneFootprint');
  if(d.tiles.some(t=>t[2]>2)) problem('layers');
  const layoutIssue=F.layoutFailure(d,target);if(layoutIssue) problem(layoutIssue);
  if(d.down?.some(i=>d.obst?.ice?.[i])) problem('faceDownIce');
  if(!Number.isInteger(d.clock.n)||d.clock.n<1||d.clock.n>30||!d.tiles[d.clock.i]) { problem('clock');return out; }
  out.clock=d.clock.n;
  out.corners=P.seen(d.tiles,d.clock.i);
  if(!out.corners) problem('clockHidden');
  out.outline=outline(d);
  out.layoutFamily=record.layout??record.recipe?.layout??record.source??null;
  if(out.layoutFamily===null) problem('missingLayoutFamily');
  out.body=canonicalBody(d);
  // The ordinary replay, shortest-clock and difficulty proofs below need a
  // Joker-aware counterpart before a scheduled Joker draft can qualify.
  if(joker) {problem('jokerQualificationPending');return out;}
  const game=E.game(d),trace=E.trace(game,d.solution);
  if(!trace.ok) {problem('noWinningRoute');return out;}
  const min=E.clockShortest(game,budget);
  if(!min||min.unsure) problem('clockMinimumUnproven');
  else {
    out.minimum=min.k;
    if(d.clock.n-min.k!==((level-350)%3===0?1:0)) problem('spare');
  }
  const pairs=P.pairs(d,d.solution),waits=P.stays(d,d.solution);
  if(!pairs||pairs.open>1||pairs.easyPicks>pairs.picks*.4) problem('easyPairs');
  if(!waits||waits.s2>=.6) problem('stagnantTray');
  if(!Fair.keysApart(d).ok) problem('keysTogether');
  if(Fair.guessFree(d,{ms:5000}).result!=='yes') problem('guessFreeUnproven');
  const twins=closeTwins(d);
  out.twins={visible:twins.closeVisible.length,four:twins.closeFour.length,share:twins.share};
  if(twins.closeVisible.length||twins.closeFour.length||twins.share>.05) problem('closeTwins');
  const finish=[9,844].map(seed=>{
    const f=expert(d,{playouts:12,seed,wrong:false});
    return {parks:+(f.parkAt[1]+f.parkAt[2]).toFixed(2),full:f.waiting[3],won:f.games,lost:f.lostGames};
  });
  out.finish=finish;
  if(finish.some(x=>x.won!==12||x.lost))problem('finishUnproven');
  if(finish.some(x=>x.parks>5||x.full>.25))problem('heavyFinish');
  const evidence=[...(record.evidence||[]),...(record.matched||[]),...(record.sourceParts||[]),
    ...(record.compactParts||[]),...(record.novel?[record.novel]:[])];
  const proved=approvedEvidence(d,evidence);
  out.forks=proved.map(w=>({at:w.at,wrong:w.wrong,runway:w.runway}));
  if(!proved.some(a=>proved.some(b=>a.at!==b.at&&a.wrong.every(t=>!b.wrong.includes(t))))) problem('multipleTrapsUnproven');
  const free=E.legal(game,E.start(game));
  if([d.clock.i,...game.keys,...game.keys2].some(t=>free.includes(t)&&!proved.some(w=>w.at===0&&w.wrong.includes(t)))) problem('freeSpecial');
  const recipe=record.sources||record.recipe?.donors||record.compactParts||record.sourceParts||[];
  const provenance=recipe.map(p=>[p.level,p.decision??p.sourceDecision])
    .filter(([lv,decision])=>Number.isInteger(lv)&&Number.isInteger(decision)).map(x=>x.join('/'));
  if(provenance.length)out.trapMix=[...new Set(provenance)].sort().join('|');
  else if(Number.isInteger(record.layout)&&record.evidence?.length) {
    const decisions=record.evidence.map(e=>e.sourceDecision).filter(Number.isInteger).sort((a,b)=>a-b);
    if(decisions.length) out.trapMix=[...new Set(decisions)].map(i=>record.layout+'/'+i).join('|');
  }
  if(!out.trapMix) problem('missingTrapProvenance');
  const prediction=model?calibration.estimate(d,model):null;
  if(prediction?.status==='estimated') {
    out.progress=Object.fromEntries(Object.entries(prediction.players).map(([name,value])=>[name,value.minutes]));
    out.progressStatus='estimated';
  }
  return out;
}

function audit(records,{from=350,to=1000,model=null}={}) {
  const levels=coverage(records,from,to);
  const players=Object.keys(model?.samples||{});
  const timingValidation=Object.fromEntries(players.map(name=>[name,validateFiveMinutes(model.validation?.[name]?.tests)]));
  const timingProven=players.length>=2&&Object.values(timingValidation).every(v=>v.qualifies);
  const rows=records.map(record=>inspect(record,timingProven?model:null)).sort((a,b)=>a.level-b.level);
  const bodies=new Map(), usedMixes=new Map(), prior=[], tens=[];
  for(const r of rows) {
    if(!r.body)continue;
    if(bodies.has(r.body)) r.issues.push({repeatBoard:bodies.get(r.body)});
    bodies.set(r.body,r.level);
    const close=prior.find(a=>r.level-a.level<=ledger.RULES.layoutWindow &&
      ((r.layoutFamily!==null&&a.layoutFamily===r.layoutFamily)||a.outline===r.outline ||
        ledger.overlap({cells:a.outline.split(';')},{cells:r.outline.split(';')})>ledger.RULES.overlap));
    if(close)r.issues.push({repeatNearbyOutline:close.level});
    if(r.level%10===0) {
      const match=tens.at(-1);
      if(r.layoutFamily!=null&&match?.layoutFamily===r.layoutFamily) r.issues.push({repeatTenthLayoutFamily:match.level});
      tens.push(r);
    }
    if(r.trapMix) {
      const keys=['outline/'+r.outline+'@'+r.trapMix];
      if(r.layoutFamily!==null) keys.push('family/'+r.layoutFamily+'@'+r.trapMix);
      const repeat=keys.find(k=>usedMixes.has(k));
      if(repeat) r.issues.push({repeatLayoutAndTraps:usedMixes.get(repeat)});
      for(const key of keys) if(!usedMixes.has(key)) usedMixes.set(key,r.level);
    }
    prior.push(r);
  }
  const bands=ranges.flatMap(b=>b.to<from||b.from>to?[]:[{from:Math.max(from,b.from),to:Math.min(to,b.to)}]);
  const trend=curve(rows,bands,players);
  const mechanicalPass=rows.filter(r=>!r.issues.length).length;
  const minuteTarget=fiveMinuteTarget(rows,players);
  const fullRange=from===ranges[0].from&&to===ranges.at(-1).to;
  const variety={outlines:new Set(rows.map(r=>r.outline).filter(Boolean)).size,
    layoutFamilies:new Set(rows.map(r=>r.layoutFamily).filter(x=>x!=null)).size,
    tenthFamilies:new Set(tens.map(r=>r.layoutFamily).filter(x=>x!=null)).size,
    trapMixes:new Set(rows.map(r=>r.trapMix).filter(Boolean)).size};
  return {range:{from,to,fullRange},coverage:levels,mechanicalPass,variety,curve:trend,timingValidation,fiveMinuteTarget:minuteTarget,
    ready:fullRange&&levels.complete&&mechanicalPass===levels.total&&trend.status==='rising'&&minuteTarget.qualifies,rows};
}

function validateFiveMinutes(tests=[]) {
  // A low average minute error can hide a model that misses every long clear.
  // Require a minimum held-out sample of long clears and report both error modes.
  const usable=tests.filter(t=>Number.isFinite(t.actual)&&Number.isFinite(t.predicted));
  const long=usable.filter(t=>t.actual>5);
  const predicted=usable.filter(t=>t.predicted>5);
  const hits=predicted.filter(t=>t.actual>5).length;
  const precision=predicted.length?hits/predicted.length:null, recall=long.length?hits/long.length:null;
  return {observedLong:long.length,predictedLong:predicted.length,hits,precision,recall,
    qualifies:long.length>=5&&precision>=.75&&recall>=.6};
}

function fiveMinuteTarget(rows,players) {
  const aboveFiveByPlayer=Object.fromEntries(players.map(name=>[name,
    rows.filter(r=>Number.isFinite(r.progress?.[name])&&r.progress[name]>5).length]));
  const qualifies=players.length>=2&&rows.length>0&&Object.values(aboveFiveByPlayer).every(count=>count===rows.length);
  return {qualifies,aboveFiveByPlayer};
}

function loadDrafts(input) {
  const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
  if(!fs.statSync(input).isDirectory()) {
    const rows=read(input);if(!Array.isArray(rows)) throw Error('Expected a draft array');
    return rows.map(r=>({...r,level:r.level??r.draft??r.recipe?.level,...r.board}));
  }
  return fs.readdirSync(input).filter(name=>/^slot-\d+\.json$/.test(name)).map(name=>read(path.join(input,name)))
    .filter(r=>r.accepted).map(r=>({level:r.recipe.level,...r.board,matched:r.matched,recipe:r.recipe}));
}

module.exports={canonicalBody,coverage,curve,validateFiveMinutes,fiveMinuteTarget,inspect,audit,loadDrafts};
if(require.main===module) {
  const {values}=parseArgs({options:{input:{type:'string',multiple:true},output:{type:'string'},model:{type:'string'},
    from:{type:'string',default:'350'},to:{type:'string',default:'1000'}}});
  if(!values.input||!values.output)throw Error('Use --input draft-directory-or-array --output report.json');
  const model=values.model?JSON.parse(fs.readFileSync(values.model,'utf8')):null;
  const result=audit(values.input.flatMap(loadDrafts),{from:+values.from,to:+values.to,model});
  fs.writeFileSync(values.output,JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({ready:result.ready,slots:result.coverage.total,found:result.rows.length,
    mechanicalPass:result.mechanicalPass,curve:result.curve.status}));
  if(!result.ready) process.exitCode=2;
}
