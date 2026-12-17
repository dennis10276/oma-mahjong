'use strict';
// Grow an existing clock trap with pairs that become available during the
// finish. Each addition must leave the entire clock route legal and preserve
// every advertised losing decision before it.
const E=require('../engine');
const P=require('./parts');
const G=require('./narrow_methods');
const F=require('../footprint');
const L=require('../../../www/layouts');
const {rng}=require('./remix');
const {thawSets}=require('./ice_choices');

const search={nodes:90000,ms:750};
const faces=36;
const spotsOverlap=(a,b)=>Math.abs(a[0]-b[0])<2&&Math.abs(a[1]-b[1])<2;
const picturesApart=(a,b)=>Math.abs(a[0]-b[0])>4||Math.abs(a[1]-b[1])>2;

function spots(d,prefix,random) {
  const tiles=d.tiles;
  const x0=Math.min(...tiles.map(t=>t[0])), x1=Math.max(...tiles.map(t=>t[0]));
  const y0=Math.min(...tiles.map(t=>t[1])), y1=Math.max(...tiles.map(t=>t[1]));
  const cameBefore=new Set(prefix);
  const baseLayer=tiles.filter(t=>t[2]===0);
  const needsSide=tiles.filter(t=>t[2]>0).flatMap(([x,y])=>{
    const row=baseLayer.filter(t=>Math.abs(t[1]-y)<2);
    return [-1,1].filter(sign=>!row.some(t=>(t[0]-x)*sign>0)).map(sign=>({x,y,sign}));
  });
  const out=[];
  for(let z=0;z<=2;z++) for(let y=Math.max(0,y0-2);y<=y1+2;y++) for(let x=Math.max(0,x0-2);x<=x1+2;x++) {
    const next=[x,y,z];
    if(tiles.some(t=>t[2]===z&&spotsOverlap(t,next))) continue;
    if(prefix.some(i=>tiles[i][2]<z&&spotsOverlap(tiles[i],next))) continue;
    if(z>0 && tiles.some(t=>t[2]===z-1&&t[0]===x&&t[1]===y)) continue;
    if(z>0 && !G.supported(tiles.concat([next]))) continue;
    // Leave at least one post-clock dependency even if a high tile gets moved.
    const all=tiles.concat([next]).map(([a,b,c])=>({x:a,y:b,z:c}));
    const neighbours=L.iceNeighbors(all).at(-1);
    const early=neighbours.filter(i=>cameBefore.has(i)).length;
    if(early>=3||early===neighbours.length) continue;
    const floor=tiles.filter(t=>t[2]===0&&Math.abs(t[1]-y)<2);
    if(z>0&&(!floor.some(t=>t[0]<x)||!floor.some(t=>t[0]>x))) continue;
    const repairs=z===0?needsSide.filter(t=>Math.abs(t.y-y)<2&&(x-t.x)*t.sign>0).length:0;
    out.push({tile:next,ice:early+1,rank:random()-repairs});
  }
  return out.sort((a,b)=>a.rank-b.rank);
}

function extension(design,a,b,face) {
  const start=design.tiles.length;
  return {...design,tiles:[...design.tiles,a.tile,b.tile],faces:[...design.faces,face,face],
    obst:{...design.obst,ice:{...design.obst?.ice,[start]:a.ice,[start+1]:b.ice}}};
}

// Small, supported additions for the ordinary-board median. The old action
// order stays intact and both new tiles are removed together in the finish.
function* finishPairs(design, seed) {
  const game = E.game(design, { reserveCuts: false });
  const route = E.trace(game, design.solution);
  if (!route.ok) return;
  const clockIndex = route.states.findIndex(state => state.clockTaken);
  const prefix = E.flatten(route.acts.slice(0, clockIndex));
  const choices = spots(design, prefix, rng(seed));
  const earlyFaces = new Set(prefix.map(i => design.faces[i]));
  const groups = Array.from({ length: faces }, () => []);
  design.faces.forEach((face, i) => groups[face]?.push(design.tiles[i]));
  const palette = groups.flatMap((copies, face) => earlyFaces.has(face) || copies.length >= 4 ? [] : [{ copies, face }])
    .sort((a, b) => a.copies.length - b.copies.length);
  for (const [i, a] of choices.slice(0, 40).entries()) {
    for (const b of choices.slice(i + 1).filter(spot => picturesApart(a.tile, spot.tile)).slice(0, 16)) {
      const picture = palette.find(({ copies }) => copies.every(tile => picturesApart(tile, a.tile) && picturesApart(tile, b.tile)));
      if (!picture) continue;
      const grown = extension(design, a, b, picture.face);
      const size = design.tiles.length;
      const game = E.game(grown, { reserveCuts: false });
      if ([size, size+1].some(tile => thawSets(game, tile).length < 2)) continue;
      yield { ...grown, solution: [...design.solution, size, size + 1] };
    }
  }
}

function proveForks(design,forks,until) {
  if(!forks.length) return [];
  const choices=P.decisions(design,forks.map(f=>f.wrong),{budget:search,until});
  const evidence=forks.map((f,i)=>{
    const proved=choices.find(w=>w.part===i&&w.at===f.at&&w.runway>=3);
    return proved?{...f,...proved}:null;
  });
  return evidence.every(Boolean)?evidence:null;
}

function expandFinish(input,{target=96,seed=1,wallMs=25000,forks=[]}={}) {
  if(!Number.isInteger(target)||target>96||target<input.tiles.length||(target-input.tiles.length)%2) return {fail:'tileCount'};
  if(input.tiles.some(t=>t[2]>2)) return {fail:'sourceLayers'};
  const base=E.game(input),route=E.trace(base,input.solution);
  if(!route.ok||!route.clockStart||!P.seen(input.tiles,input.clock.i)) return {fail:'invalidSource'};
  const step=route.states.findIndex(s=>s.clockTaken), prefix=E.flatten(route.acts.slice(0,step));
  const until=Date.now()+wallMs, random=rng(seed);
  let current=input;
  let evidence=proveForks(current,forks,until);
  if(!evidence)return {fail:'lostTrap'};
  let rejectedForks=0;
  while(current.tiles.length<target) {
    const choices=spots(current,prefix,random);
    const earlyFaces=new Set(prefix.map(i=>input.faces[i]));
    const groups=Array.from({length:faces},()=>[]);
    for(const [i,f] of current.faces.entries()) groups[f]?.push(current.tiles[i]);
    const palette=groups.flatMap((copies,face)=>earlyFaces.has(face)||copies.length>=4?[]:[{face,copies}])
      .sort((a,b)=>a.copies.length-b.copies.length);
    if(!palette.length) return {fail:'noFinishPicture'};
    let next;
    for(const [i,a] of choices.slice(0,45).entries()) {
      if(next||Date.now()>=until)break;
      const distant=choices.slice(i+1).filter(b=>picturesApart(a.tile,b.tile));
      for(const b of distant.slice(0,14)) {
        if(Date.now()>=until)break;
        const picture=palette.find(p=>p.copies.every(t=>picturesApart(t,a.tile)&&picturesApart(t,b.tile)));
        if(!picture)continue;
        const d=extension(current,a,b,picture.face);
        // All sizes must fit the envelope the 96-tile board will ultimately use.
        if(!F.measure(d,{minimum:53.5}).ok)continue;
        if(!P.seen(d.tiles,d.clock.i))continue;
        const game=E.game(d), shown=E.trace(game,prefix,{complete:false});
        if ([current.tiles.length,current.tiles.length+1].some(tile => thawSets(game, tile).length < 2)) continue;
        if(!shown.ok||shown.clockStart!==route.clockStart)continue;
        if(shown.states.some(s=>!s.clockTaken&&E.flatten(E.legal(game,s)).some(i=>i>=input.tiles.length)))continue;
        const tail=E.winnable(game,shown.states.at(-1),search);
        if(tail.result!=='win')continue;
        d.solution=prefix.concat(E.flatten(tail.path));
        if(!E.replay(d,d.solution).ok)continue;
        const preserved=proveForks(d,forks,until);
        if(!preserved){rejectedForks++;continue;}
        evidence=preserved;
        next=d;break;
      }
    }
    if(!next)return {fail:'noFinishPair',tiles:current.tiles.length,rejectedForks};
    current=next;
  }
  const game=E.game(current), earliest=E.clockShortest(game,{nodes:250000,ms:2500});
  if(!earliest||earliest.unsure||earliest.k!==route.clockStart) return {fail:'clockChanged'};
  return {design:current,evidence,clock:{min:earliest.k,n:current.clock.n}};
}
module.exports={expandFinish,finishPairs};
