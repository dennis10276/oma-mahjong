'use strict';

const E = require('../engine');
const P = require('./parts');
const FAIR = require('./fairness');
const {rng, mirror, outline} = require('./remix');
const {cueForLoss} = require('./trap_calibration');
const {measureForBuild} = require('../footprint');
const {valid,supported} = require('./narrow_methods');

const SEARCH = {nodes: 90000, ms: 850};
const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);

function matchingPartners(before, after) {
  return before.flatMap((f,i)=>before.some((g,j)=>(f===g)!==(after[i]===after[j]))?[i]:[]);
}

function tileSet(move) {
  return move.pair || [move];
}

function selectEvidence(evidence, donors, players) {
  let best=null, bestScore=0;
  for (const a of evidence) for (const b of evidence) {
    if (a.at>=b.at || a.part===b.part || a.wrong.some(tile=>b.wrong.includes(tile))) continue;
    const support=players.map(name=>(donors[a.part].minutes[name]||0)+(donors[b.part].minutes[name]||0));
    const score=Math.min(...support);
    if(score>bestScore) {best=[a,b];bestScore=score;}
  }
  return best;
}

function changedChoice(original, changed, state, candidates, budget=SEARCH) {
  const prior=E.game({...original,clock:{...original.clock,n:changed.clock.n}});
  const revised=E.game(changed);
  const oldTray=state.tray.map(i=>prior.faces[i]);
  if(new Set(oldTray).size!==oldTray.length) return null;
  if (E.winnable(prior,state,budget).result!=='win') return null;
  for (const move of candidates) {
    const tiles=tileSet(move);
    if (!E.legal(prior,state).some(a=>same(tileSet(a).slice().sort(),tiles.slice().sort()))) continue;
    const old=E.step(prior,state,move), now=E.step(revised,state,move);
    if (!old||!now || (!now.clockTaken && now.moves>=changed.clock.n)) continue;
    if (E.winnable(revised,now,budget).result!=='lose') continue;
    if (E.winnable(prior,old,budget).result!=='win') continue;
    const runway=E.longest(revised,now,4,500).depth;
    if (runway>=3) return {at:state.moves,wrong:tiles,runway,
      cue:cueForLoss(changed,{before:state,tiles})};
  }
  return null;
}

function anchorRows(rows, players) {
  return rows.filter(r=>r.score!=null && r.design?.clock && !r.design.faces.includes(101) &&
    players.every(p=>r.decisions?.some(x=>x.minutes[p]>=0.25)) &&
    valid(r.design.tiles) &&
    measureForBuild(r.design,{targets:{ordinaryTileFloor:true,bigTileFloor:true}}).ok)
    .sort((a,b)=>Math.min(...players.map(p=>b.minutes[p]||0))-Math.min(...players.map(p=>a.minutes[p]||0)));
}

const phone={targets:{ordinaryTileFloor:true,bigTileFloor:true}};
function restack(tiles,r,{repairTowers=false}={}) {
  const floor=tiles.filter(t=>t[2]===0);
  const tower=([x,y,z])=> {
    if(z===0) return false;
    const row=floor.filter(t=>Math.abs(t[1]-y)<2);
    return tiles.some(t=>t[2]===z-1&&t[0]===x&&t[1]===y) ||
      !row.some(t=>t[0]<x)||!row.some(t=>t[0]>x);
  };
  const moved=new Set(tiles.flatMap((t,i)=>t[2]>2||repairTowers&&tower(t)?[i]:[]));
  if(!moved.size) return tiles;
  // Drop higher dependents when a supporting tile is being relocated.
  for(let z=1;z<=2;z++) for(const [i,t] of tiles.entries()) {
    if(t[2]!==z||moved.has(i)) continue;
    const under=tiles.filter((p,j)=>p[2]===z-1&&!moved.has(j));
    if(!supported(under.concat([t]).map(([a,b,c])=>[a,b,c-z+1]))) moved.add(i);
  }
  const kept=tiles.filter((_,i)=>!moved.has(i));
  const x0=Math.min(...kept.map(t=>t[0])), x1=Math.max(...kept.map(t=>t[0]));
  const y0=Math.min(...kept.map(t=>t[1])), y1=Math.max(...kept.map(t=>t[1]));
  const result=tiles.slice();
  for(const id of moved) {
    const choices=[];
    for(let z=0;z<=2;z++) for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) {
      if(kept.some(t=>t[2]===z&&Math.abs(t[0]-x)<2&&Math.abs(t[1]-y)<2)) continue;
      const tile=[x,y,z];
      if(repairTowers&&z>0){
        if(kept.some(t=>t[0]===x&&t[1]===y&&t[2]===z-1)) continue;
        const under=kept.filter(t=>t[2]===0&&Math.abs(t[1]-y)<2);
        if(!under.some(t=>t[0]<x)||!under.some(t=>t[0]>x)) continue;
      }
      if(valid(kept.concat([tile]))) choices.push(tile);
    }
    const selected=choices[Math.floor(r()*choices.length)];
    if(!selected) return null;
    kept.push(selected);result[id]=selected;
  }
  return measureForBuild({tiles:result},phone).ok ? result : null;
}

function pairStats(d) {
  const pairs=P.pairs(d,d.solution), waits=P.stays(d,d.solution);
  return pairs && waits ? {pairs,waits,
    pass:pairs.open<=1 && pairs.easyPicks<=pairs.picks*.4 && P.traySwitches(waits)} : null;
}

function timeDeal(d, spare, maxClock, budget) {
  const onTime={...d,clock:{...d.clock,n:maxClock-spare}};
  const g=E.game(onTime);
  const min=E.clockShortest(g,{...budget,totalNodes:budget.nodes*3,finishNodes:budget.nodes,finishMs:budget.ms});
  if (!min || min.unsure || min.k+spare>maxClock) return null;
  return {...d,clock:{...d.clock,n:min.k+spare},solution:E.flatten(min.path)};
}

function keyMoves(base,prefix) {
  const game=E.game(base),free=new Set(E.legal(game,E.start(game)).filter(Number.isInteger));
  const apart=FAIR.keysApart(base).ok;
  const available=prefix.filter(i=>!free.has(i)&&i!==game.clock.i&&!game.lockT[i]&&!game.isKey[i]);
  const moves=[];
  for(const [group,keys] of [['keys',game.keys],['keys2',game.keys2]]) for(const key of keys) {
    if(apart&&!free.has(key)) continue;
    for(const to of available) {
      const move={kind:'key',group,at:key,with:to,priority:apart?3:5};
      if(FAIR.keysApart(edit(base,move)).ok) moves.push(move);
    }
    if(free.has(key)&&!base.down.includes(key)&&game.iceH[key]<3) moves.push({kind:'ice',at:key,priority:4});
  }
  return moves;
}

function variations(base, r) {
  const g=E.game(base);
  const trace=E.trace(g,base.solution);
  const clockIndex=trace.states.findIndex(s=>s.clockTaken);
  const prefix=E.flatten(trace.acts.slice(0,clockIndex));
  const options=keyMoves(base,prefix);
  const free=new Set(E.legal(g,E.start(g)).filter(Number.isInteger));
  for(const [a,b] of P.partnerSwaps(base,new Set([base.clock.i,...g.keys,...g.keys2]))) {
    if(a!==b) options.push({kind:'partners',at:a,with:b,
      priority:free.has(a)&&!free.has(b)&&[...free].some(i=>i!==a&&g.faces[i]===g.faces[a])?2:0});
  }
  for(const i of prefix) {
    if(!base.down.includes(i) && g.iceH[i]<3) options.push({kind:'ice',at:i});
    if(g.keys.length===2 && !g.isKey[i] && !g.lockT[i]) options.push({kind:'lock',at:i});
  }
  return [...new Map(options.map(o=>[JSON.stringify(o),o])).values()].map(o=>({o,rank:r()-(o.priority||0)*.35}))
    .sort((a,b)=>a.rank-b.rank).map(x=>x.o);
}

function edit(d, edit) {
  const result={...d,faces:d.faces.slice(),obst:{...d.obst,ice:{...d.obst?.ice},locks:[...d.obst?.locks||[]]}};
  if(edit.kind==='partners') [result.faces[edit.at],result.faces[edit.with]]=[result.faces[edit.with],result.faces[edit.at]];
  if(edit.kind==='ice') result.obst.ice[edit.at]=(result.obst.ice[edit.at]||0)+1;
  if(edit.kind==='lock') result.obst.locks.push(edit.at);
  if(edit.kind==='key') result.obst[edit.group]=d.obst[edit.group].map(i=>i===edit.at?edit.with:i);
  return result;
}

function novelChoice(base, d, witness, budget) {
  const trace=E.trace(E.game(d),d.solution);
  const game=E.game(d), previous=E.game({...base,clock:{...base.clock,n:d.clock.n}});
  const prefix=[];
  for (const [i,state] of trace.states.entries()) {
    if(state.clockTaken) break;
    const before=E.trace(previous,E.flatten(prefix),{complete:false});
    if (!before.ok || !same(before.states.at(-1).tray,state.tray)) break;
    prefix.push(trace.acts[i]);
    if(witness.some(x=>x.at===state.moves)) continue;
    const candidates=E.legal(game,state).filter(a=>!same(a,trace.acts[i]) &&
      witness.every(x=>x.wrong.every(t=>!tileSet(a).includes(t))) &&
      cueForLoss(d,{before:state,tiles:tileSet(a)})!=='single');
    const changed=changedChoice(base,d,state,candidates,budget);
    if(changed) return changed;
  }
  return null;
}

function compose(row,{players,spare=0,maxClock=30,seed=1,wallMs=25000,attempts=72,avoid=[],repairTowers=false}={}) {
  const end=Date.now()+wallMs;
  const r=rng(seed+row.lv*104729), failures={}, fail=key=>{failures[key]=(failures[key]||0)+1;};
  const source=mirror(row.design);
  const tiles=restack(source.tiles,r,{repairTowers});
  if (!tiles) return {fail:'restack'};
  source.tiles=tiles;
  if (!P.seen(source.tiles,source.clock.i)) return {fail:'hiddenClock'};
  const base=timeDeal(source,spare,maxClock,SEARCH);
  if (!base) return {fail:'clock'};
  const key=outline(base);
  if(avoid.includes(key)) return {fail:'recentOutline'};
  const donors=row.decisions.map((a,i)=>({...a,sourceDecision:i})).filter(a=>Object.values(a.minutes).some(m=>m>=.25));
  const choices=donors.map(d=>d.tiles);
  const options=variations(base,r);
  const specials=options.filter(o=>o.priority>=3);
  const candidates=[...options];
  // Moving a loose key and making a free pair harder can require two edits.
  for(const first of specials.slice(0,4))
    for(const second of options.filter(o=>o.kind==='partners').slice(0,16)) candidates.push([first,second]);
  const shortlisted=candidates.slice(0,Math.floor(attempts/2)).concat(candidates.slice(options.length),candidates.slice(Math.floor(attempts/2)));
  function verify(d,revealed) {
    if(!d) return {fail:'route'};
    const stats=pairStats(d);
    if(!stats?.pass) return {fail:'tray'};
    if(!FAIR.keysApart(d).ok) return {fail:'keysTogether'};
    const g=E.game(d),opening=E.legal(g,E.start(g));
    const forks=P.decisions(d,choices,{budget:{nodes:18000,ms:250},until:end}).filter(x=>x.runway>=3);
    const matched=selectEvidence(forks,donors,players);
    if(!matched) return {fail:'evidence'};
    const exposed=[d.clock.i,...g.keys,...g.keys2].filter(i=>opening.includes(i));
    if(exposed.some(i=>!forks.some(f=>f.at===0&&f.wrong.includes(i)))) return {fail:'freeSpecial'};
    const comparable=revealed.length?{...base,down:base.down.filter(i=>!revealed.includes(i))}:base;
    const novel=novelChoice(comparable,d,matched,SEARCH);
    if(!novel) return {fail:'novel'};
    if(FAIR.guessFree(d,{ms:Math.max(1,Math.min(2000,end-Date.now()))}).result!=='yes') return {fail:'guess'};
    return {novel,matched,stats};
  }
  for (const mutation of shortlisted.slice(0,attempts)) {
    if (Date.now()>=end) break;
    const edits=Array.isArray(mutation)?mutation:[mutation];
    const altered=edits.reduce(edit,base);
    if(edits.every(x=>x.kind==='partners')&&!matchingPartners(base.faces,altered.faces).length) continue;
    let d=timeDeal(altered,spare,maxClock,SEARCH);
    const revealed=[];
    let check=verify(d,revealed);
    while(check.fail==='guess'&&Date.now()<end) {
      const bet=FAIR.firstHiddenBet(d,{until:end});
      if(!bet||bet.revealed===d.clock.i||E.game(d).isKey[bet.revealed]) break;
      revealed.push(bet.revealed);
      const visible={...d,down:d.down.filter(i=>i!==bet.revealed)};
      d=timeDeal(visible,spare,maxClock,SEARCH);
      check=verify(d,revealed);
    }
    if(check.fail) {fail(check.fail);continue;}
    const {novel,matched,stats}=check;
    const evidence=matched.map(w=>({...w,sourceMoves:donors[w.part].before.moves,sourceDecision:donors[w.part].sourceDecision,minutes:donors[w.part].minutes}));
    return {design:d,layout:row.lv,outline:key,clock:{min:d.clock.n-spare,n:d.clock.n},
      mutation,...(revealed.length?{revealed}:{}),novel,evidence,clockCorners:P.seen(d.tiles,d.clock.i),...stats,failures};
  }
  return {fail:'noComposition',failures};
}

module.exports={anchorRows,changedChoice,compose,keyMoves,matchingPartners,selectEvidence,restack};
