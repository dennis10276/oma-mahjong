'use strict';

const E = require('../engine');
const F = require('../footprint');
const P = require('./parts');
const Layouts = require('../../../www/layouts');

const JOKER = 101;
const target = { targets:{ ordinaryTileFloor:true, requireSupportedLayout:true } };
const makeGame = design => E.game(design,{reserveCuts:false});

// Reproduce a live tap on a joker with a settled tray.
function jokerSpend(game,state,joker) {
  if (!state.clockTaken && state.moves >= game.clock.n) return null;
  const legal = new Set(E.legal(game,state).filter(Number.isInteger));
  if (!legal.has(joker) || game.faces[joker] !== JOKER || !state.tray.length) return null;
  const possible = state.tray.map(tile => ({tile,mates:game.faceTiles.get(game.faces[tile]).filter(i => state.alive[i])}));
  const chosen = possible.find(x => !x.mates.some(i => legal.has(i))) || possible[0];
  const priority = i => Number(Layouts.isFree(i,state.alive,game.nb))*1000 + game.tiles[i].z;
  const mate = chosen.mates.reduce((best,i) => best === undefined || priority(i) > priority(best) ? i : best, undefined);
  const alive = state.alive.slice();
  alive[joker] = 0;
  if(mate!==undefined)alive[mate]=0;
  return { target:chosen.tile, mate, state:{ alive,
    tray:state.tray.filter(i => i !== chosen.tile), moves:state.moves+1+Number(mate!==undefined),
    clockTaken:state.clockTaken || mate === game.clock.i } };
}

function proveGate(design,{key,roof,joker}) {
  const g = makeGame(design), clock = g.clock?.i;
  if (!g.clock || g.faceTiles.get(JOKER)?.length !== 1 || g.faces[joker] !== JOKER ||
      !g.keys.includes(key) || !g.nb.above[key].includes(roof)) return {ok:false};
  const faces = [key,roof,clock].map(i => g.faces[i]);
  if (new Set(faces).size !== 3 || faces.includes(JOKER)) return {ok:false};
  const [keyPair,roofPair,clockPair] = faces.map(f => g.faceTiles.get(f));
  if ([keyPair,roofPair,clockPair].some(pair => pair.length !== 2) ||
      [...roofPair,...clockPair].some(i => !(g.lockT[i]&1))) return {ok:false};

  // Even with all ice and locks kept intact, these tiles can be peeled in
  // order. Before the deadline at least one must remain geometrically free,
  // so the game's automatic relief cannot break the lock cycle.
  const alive = E.start(g).alive, peel = [];
  for (;;) {
    const next = alive.findIndex((live,i) => live && !g.lockT[i] && !g.iceH[i] && Layouts.isFree(i,alive,g.nb));
    if (next < 0) break;
    peel.push(next);
    alive[next] = 0;
  }
  return {ok:peel.length>g.clock.n, reliefPool:peel.length, mate:keyPair.find(i => i !== key)};
}

function jokerSites(design) {
  const {tiles} = design, xs=tiles.map(t=>t[0]),ys=tiles.map(t=>t[1]),out=[];
  for(let y=Math.max(0,Math.min(...ys)-2);y<=Math.max(...ys)+2;y++) {
    for(let x=Math.max(0,Math.min(...xs)-2);x<=Math.max(...xs)+2;x++) {
      if(!tiles.some(([a,b,z])=>!z&&Math.abs(a-x)<2&&Math.abs(b-y)<2)) out.push([x,y,0]);
    }
  }
  const distance=site=>Math.min(...tiles.map(t=>Math.abs(t[0]-site[0])+Math.abs(t[1]-site[1])));
  return out.sort((a,b)=>distance(a)-distance(b));
}

function findWrongUse(g,joker,key) {
  const start = E.start(g);
  for (const tile of E.legal(g,start).filter(Number.isInteger)) {
    if (tile === joker || g.down[tile]) continue;
    const taken = E.step(g,start,tile);
    const used = taken && jokerSpend(g,taken,joker);
    if (!used || !used.state.alive[key] || used.state.clockTaken) continue;
    const runway=E.longest(g,used.state,4,500).depth;
    if (runway >= 3) return {tap:tile, mate:used.mate, runway};
  }
  return null;
}

function finishTrial(design,base,gate,{cap,spare,deadline}) {
  const g = makeGame(design);
  const proof=proveGate(design,gate);
  if (proof.mate === undefined || !E.legal(g,E.start(g)).includes(gate.joker) ||
      E.legal(g,E.start(g)).includes(proof.mate)) return null;
  const k=base.solution.indexOf(proof.mate);
  if(k<4 || k>cap-4) return null;
  const before=E.trace(g,base.solution.slice(0,k+1),{complete:false});
  if(!before.ok)return null;
  const used=jokerSpend(g,before.states.at(-1),gate.joker);
  if(!used||used.mate!==gate.key)return null;
  const finish=E.winnable(g,used.state,{nodes:160000,ms:Math.min(650,Math.max(1,deadline-Date.now()))});
  if(finish.result!=='win')return null;
  let state=used.state,clock;
  for(const action of finish.path){
    const next=E.step(g,state,action);
    if(!next)return null;
    if(!state.clockTaken&&next.clockTaken)clock=state.moves+1;
    state=next;
  }
  if(!clock||clock+spare>cap||!E.won(g,state))return null;
  const final={...design,clock:{...design.clock,n:clock+spare}};
  delete final.solution;
  const certificate=proveGate(final,gate);
  if(!certificate.ok)return null;
  const wrong=findWrongUse(makeGame(final),gate.joker,gate.key);
  if(!wrong)return null;
  return {design:final,gate,proof:certificate,wrong,route:[...before.acts,gate.joker,...finish.path],
    useAt:before.states.at(-1).moves,witnessClock:clock};
}

function buildJokerTrial(base,{cap=28,spare=1,wallMs=25000}={}) {
  if(!base.solution||!base.clock||base.faces.includes(JOKER)||base.tiles.some(t=>t[2]>2))return null;
  const plain=makeGame(base),positions=new Map(base.solution.map((tile,index)=>[tile,index]));
  const deadline=Date.now()+wallMs, sites=jokerSites(base), joker=base.tiles.length;
  const clocks=[...new Set([base.clock.i,...base.solution.slice(12,cap-1)])].filter(i=>P.seen(base.tiles,i));
  for(const key of base.solution.slice(8)){
    if(Date.now()>=deadline)break;
    if((base.down||[]).includes(key))continue;
    const pair=plain.faceTiles.get(base.faces[key]);
    if(pair.length!==2)continue;
    const oldMate=pair.find(i=>i!==key);
    for(const roof of plain.nb.above[key]){
      const roofPair=plain.faceTiles.get(base.faces[roof]);
      if(roofPair.length!==2||roofPair.some(i=>pair.includes(i)))continue;
      const mates=[...new Set([oldMate,...base.solution.slice(5,Math.min(16,cap-4))])];
      for(const mate of mates){
        const at=positions.get(mate);
        if(at<4||at>cap-4||at>=positions.get(key)||roofPair.some(i=>positions.get(i)<=at)||
            plain.down[mate]||plain.faceTiles.get(base.faces[mate]).length!==2)continue;
        const beforeMate=new Set(base.solution.slice(0,at));
        const hits=plain.iceNb[mate].filter(i=>beforeMate.has(i)).length;
        const ice={...base.obst?.ice};
        if(hits>=2)ice[mate]=Math.max(ice[mate]||0,2);
        const faces=base.faces.slice();
        [faces[mate],faces[oldMate]]=[faces[oldMate],faces[mate]];
        for(const clock of clocks){
          const clockPair=faces.flatMap((f,i)=>f===faces[clock]?[i]:[]);
          if(clockPair.length!==2||clockPair.some(i=>positions.get(i)<=at||roofPair.includes(i)||i===key))continue;
          const locks=[...roofPair,...clockPair];
          const other=[...(base.obst?.keys||[]),...beforeMate].find(i=>beforeMate.has(i)&&!locks.includes(i)&&i!==mate);
          if(other===undefined)continue;
          for(const site of sites.slice(0,35)){
            if(Date.now()>=deadline)return null;
            const d={...base,tiles:[...base.tiles,site],faces:[...faces,JOKER],clock:{i:clock,n:cap},
              obst:{ice,keys:[key,other],locks}};
            if(!F.measureForBuild(d,target).ok||F.layoutFailure(d,target)||!P.seen(d.tiles,clock))continue;
            const candidate=finishTrial(d,base,{key,roof,joker},{cap,spare,deadline});
            if(candidate)return candidate;
          }
        }
      }
    }
  }
  return null;
}

module.exports = { jokerSpend,proveGate,jokerSites,buildJokerTrial };
