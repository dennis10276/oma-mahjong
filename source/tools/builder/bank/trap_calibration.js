'use strict';

const fs = require('node:fs');
const { createHash } = require('node:crypto');
const E = require('../engine');
const O = require('../loop/obvious');
const { MAX_CLOCK } = require('../clock_limit');

const cues = ['clock', 'key', 'tray match', 'thaw', 'clock cover', 'visible pair', 'single'];
const minNeighbours = 4;
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const median = a => {
  const sorted = [...a].sort((x, y) => x - y);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

function layoutGroup(tiles) {
  // Keep the entire footprint, including reskins, translations and mirror images, in one fold.
  const shapes = [[1,1],[-1,1],[1,-1],[-1,-1]].map(([dx,dy]) => {
    const coords = tiles.map(([x,y,z]) => [x*dx, y*dy, z]);
    const left = Math.min(...coords.map(p => p[0])), top = Math.min(...coords.map(p => p[1]));
    return coords.map(([x,y,z]) => [x-left,y-top,z].join(',')).sort().join('/');
  });
  return createHash('sha256').update(shapes.sort()[0]).digest('hex');
}

function view(game, state) {
  const legal = E.legal(game, state).filter(Number.isInteger);
  const visible = O.visibility(game, state), roles = O.visibleRoles(game, state, visible);
  return { legal, visible, roles, obvious: O.obviousMoves(game, state) };
}

function cue(game, state, tiles, v) {
  const reasons = tiles.flatMap(i => v.obvious.get(i) || []);
  if (tiles.includes(game.clock.i) && v.visible[game.clock.i].role) return 'clock';
  if (reasons.includes('key')) return 'key';
  if (tiles.some(i => v.visible[i].picture && state.tray.some(t => game.faces[t] === game.faces[i]))) return 'tray match';
  if (tiles.some(i => game.iceRev[i].some(j => /^ice/.test(v.roles[j] || '')))) return 'thaw';
  if (reasons.includes('blocker')) return 'clock cover';
  if (tiles.length > 1 || tiles.some(i => v.visible[i].picture && v.legal.some(j =>
      i !== j && v.visible[j].picture && game.faces[i] === game.faces[j]))) return 'visible pair';
  return 'single';
}

function cueForLoss(design, loss) {
  const game = E.game(design), state = loss.before;
  return cue(game, state, loss.tiles, view(game, state));
}

function profile(design) {
  // A fresh cache makes a report independent of which deals the caller evaluated first.
  const game = E.game({...design}), opening = E.start(game);
  const witness = E.winnable(game, opening, {nodes: 48000, ms: Infinity});
  const failures = Object.fromEntries(cues.map(c => [c, 0]));
  const offers = { wins: 0, unknown: 0, total: 0 };
  const checkpoints = [opening];
  let state = opening;
  for (const move of witness.path || []) {
    state = E.step(game,state,move);
    if (!state || state.clockTaken) break;
    if (state.moves <= 3 || state.moves % 3 === 0) checkpoints.push(state);
  }
  let fullTray = 0, misleading = 0, purposefulWins = 0;
  const seen = new Set();
  for (const checkpoint of checkpoints) {
    const v = view(game,checkpoint);
    if (checkpoint.tray.length >= 2) fullTray++;
    for (const move of E.legal(game,checkpoint)) {
      const tiles = Number.isInteger(move) ? [move] : move.pair;
      const next = E.step(game,checkpoint,move);
      if (!next || (!next.clockTaken && next.moves >= game.clock.n)) continue;
      const reason = cue(game,checkpoint,tiles,v);
      const result = E.winnable(game,next,{nodes:2000,ms:Infinity}).result;
      offers.total++;
      if (result === 'unknown') { offers.unknown++; continue; }
      if (result === 'win') {
        offers.wins++;
        if (reason !== 'single') purposefulWins++;
        continue;
      }
      // A bait visible on consecutive turns is a single opportunity. A different
      // tray context can change what makes the same tile tempting.
      const id = [reason,tiles.join(','),checkpoint.tray.map(i=>game.faces[i]).sort().join(',')].join('|');
      if (seen.has(id)) continue;
      seen.add(id);
      failures[reason]++;
      if (reason !== 'single' && E.longest(game,next,4,300).depth >= 4) misleading++;
    }
  }
  const structural = [Object.keys(design.obst?.ice || {}).length,
    (design.obst?.locks || []).length, (design.obst?.keys || []).length,
    game.nb.above[game.clock.i].length, fullTray, misleading, purposefulWins/checkpoints.length];
  const vector = [...structural,...Object.values(failures)].map(x => Math.log2(1+x));
  return {group:layoutGroup(design.tiles), failures, offers, vector,
    checkpoints:checkpoints.length,routeProven:witness.result==='win'};
}

function distance(a,b) {
  return Math.sqrt(mean(a.vector.map((x,i) => (x-b.vector[i])**2)));
}

function predict(p, rows) {
  // One vote per geometry, including for families with many recorded variants.
  const byGroup = new Map();
  for (const r of rows) {
    const d = distance(p,r.profile), prior = byGroup.get(r.profile.group);
    if (!prior || d < prior.d) byGroup.set(r.profile.group,{r,d});
  }
  const near = [...byGroup.values()].sort((a,b) => a.d-b.d).slice(0,7);
  if (near.length < minNeighbours) return null;
  const weight = near.map(x => 1/(0.2+x.d)**2);
  const average = f => near.reduce((sum,x,i) => sum+weight[i]*f(x.r),0) / weight.reduce((a,b)=>a+b,0);
  // First-clear times are right-skewed; average relative differences between neighbours.
  const minutes = Math.expm1(average(r => Math.log1p(r.minutes)));
  const byTrap = Object.fromEntries(cues.filter(c => p.failures[c] && c !== 'single')
    .map(c => [c,average(r => r.byTrap[c] || 0)]));
  return {minutes, byTrap, attributedMinutes:Object.values(byTrap).reduce((a,b)=>a+b,0),
    distance:near[0].d, neighbours:near.map(x => x.r.lv)};
}

function rankCorrelation(pairs) {
  if (pairs.length < 2) return null;
  function ranks(values) {
    return values.map(x => values.filter(y=>y<x).length+(values.filter(y=>y===x).length-1)/2);
  }
  const a=ranks(pairs.map(p=>p[0])), b=ranks(pairs.map(p=>p[1])), mid=(a.length-1)/2;
  const denominator=Math.sqrt(a.reduce((s,x)=>s+(x-mid)**2,0)*b.reduce((s,x)=>s+(x-mid)**2,0));
  return denominator ? a.reduce((s,x,i)=>s+(x-mid)*(b[i]-mid),0)/denominator : null;
}

function validate(rows) {
  const tests=[];
  for(const row of rows) {
    const train=rows.filter(r=>r.profile.group!==row.profile.group), p=predict(row.profile,train);
    if (!p) continue;
    tests.push({lv:row.lv, actual:row.minutes,predicted:p.minutes,attributed:p.attributedMinutes,
      baseline:median(train.map(r=>r.minutes)),distance:p.distance});
  }
  const result={observations:rows.length,groups:new Set(rows.map(r=>r.profile.group)).size,tested:tests.length,
    minuteMAE:null,baselineMAE:null,rank:null,trapRank:null,validated:false,maxDistance:0,tests};
  if (!tests.length) return result;
  result.minuteMAE=mean(tests.map(t=>Math.abs(t.predicted-t.actual)));
  result.baselineMAE=mean(tests.map(t=>Math.abs(t.baseline-t.actual)));
  result.rank=rankCorrelation(tests.map(t=>[t.predicted,t.actual]));
  result.trapRank=rankCorrelation(tests.map(t=>[t.attributed,t.actual]));
  result.maxDistance=tests.map(t=>t.distance).sort((a,b)=>a-b)[Math.floor((tests.length-1)*0.9)];
  result.validated=tests.length>=12 && result.groups>=minNeighbours+1 &&
    result.rank>0 && result.trapRank>0 && result.minuteMAE<result.baselineMAE;
  return result;
}

function fit(observations) {
  const samples={}, validation={}, cache=new Map();
  for (const [player,rows] of Object.entries(observations)) {
    samples[player]=[];
    for (const row of rows) {
      if(row.status!=='cleared' || !Number.isFinite(row.minutes) || row.minutes<0 ||
          !(row.design?.clock?.n>0 && row.design.clock.n<=MAX_CLOCK)) continue;
      const key=JSON.stringify([row.design.tiles,row.design.obst,row.design.faces,row.design.down,row.design.clock]);
      if (!cache.has(key)) cache.set(key,profile(row.design));
      const byTrap={};
      for (const loss of row.losses || []) {
        if (!loss.before || !loss.tiles?.length || !(loss.ms>0)) continue;
        const c=cueForLoss(row.design,loss);
        byTrap[c]=(byTrap[c]||0)+loss.ms/60000;
      }
      samples[player].push({lv:row.lv,profile:cache.get(key),minutes:row.minutes,byTrap});
    }
    validation[player]=validate(samples[player]);
  }
  return {version:1,samples,validation};
}

function estimate(design, model) {
  const players={}, reasons=[];
  if (!model || model.version!==1 || Object.keys(model.samples || {}).length<2)
    return {status:'uncertain',players,score:null,reasons:['two calibrated players required']};
  if (!design.clock || design.clock.n>MAX_CLOCK)
    return {status:'uncertain',players,score:null,reasons:['outside clock range']};
  const p=profile(design);
  if (!p.routeProven || !p.offers.total || p.offers.unknown>p.offers.total/2) reasons.push('opening underproved');
  for (const [name,rows] of Object.entries(model.samples)) {
    const estimate=predict(p,rows), check=model.validation[name];
    players[name]=estimate || {minutes:null};
    if (!estimate || !check?.validated) reasons.push(name+' lacks held-out accuracy');
    else if (estimate.distance>check.maxDistance) reasons.push(name+' lacks a comparable board');
    if (estimate && !estimate.attributedMinutes) reasons.push(name+' lacks a matched fatal cue');
  }
  const score=reasons.length ? null : Math.min(...Object.values(players).map(x=>x.attributedMinutes));
  return {status:reasons.length?'uncertain':'estimated',players,score,reasons};
}

module.exports={fit,estimate,cueForLoss,profile};
if(require.main===module) {
  const [input,output,report]=process.argv.slice(2);
  if (!input || !output) throw new Error('Usage: node trap_calibration.js observations.json model.json [validation.json]');
  const model=fit(JSON.parse(fs.readFileSync(input,'utf8')));
  fs.writeFileSync(output,JSON.stringify(model));
  if (report) fs.writeFileSync(report,JSON.stringify(model.validation,null,2));
}
