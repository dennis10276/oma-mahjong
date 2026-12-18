'use strict';

const E=require('../engine');
const {decisions,pairs,stays,traySwitches}=require('./parts');
const {guessFree}=require('./fairness');
const {separate}=require('./separate');
const {tuneFeel}=require('./feel_retune');
const {inspect}=require('./launch_audit');

function preservesChoices(original,candidate,forks,{until=Infinity}={}) {
  const route=design=>E.trace(E.game(design),design.solution);
  const before=route(original), after=route(candidate);
  if(!before.ok||!after.ok) return false;
  const checkpoint=(trace,n)=>trace.states.find(state=>state.moves===n&&!state.clockTaken);
  for(const fork of forks) {
    const a=checkpoint(before,fork.at),b=checkpoint(after,fork.at);
    if(!a||!b||a.tray.join()!==b.tray.join()||!a.alive.every((live,i)=>live===b.alive[i])) return false;
  }
  const proved=decisions(candidate,forks.map(f=>f.wrong),{budget:{nodes:90000,ms:450},until});
  return forks.every((fork,i)=>proved.some(w=>w.part===i&&w.at===fork.at&&w.runway>=3));
}

const finishIssues=new Set(['heavyFinish','finishUnproven']);
function polishDraft(record,{seed=1,wallMs=6500}={}) {
  const deadline=Date.now()+wallMs;
  const original=record.design;
  const initial=inspect(record);
  const steps=[];
  const hardIssue=initial.issues.find(issue=>issue!=='closeTwins'&&!finishIssues.has(issue));
  if(hardIssue) return {fail:hardIssue,issues:initial.issues};
  if(!initial.issues.length) return {design:original,steps};

  let design=original,check=initial;
  const validate=d=>{
    if(!preservesChoices(original,d,initial.forks,{until:deadline})) return {ok:false,why:'forks'};
    const remaining=deadline-Date.now();
    if(remaining<=0) return {ok:false,why:'budget'};
    const min=E.clockShortest(E.game(d),{nodes:180000,ms:Math.min(850,remaining)});
    if(!min||min.unsure||min.k!==initial.minimum) return {ok:false,why:'clock'};
    const pairStats=pairs(d,d.solution),waits=stays(d,d.solution);
    if(!pairStats||pairStats.open>1||pairStats.easyPicks>pairStats.picks*.4||!traySwitches(waits))
      return {ok:false,why:'tray'};
    if(guessFree(d,{ms:Math.max(1,Math.min(950,deadline-Date.now()))}).result!=='yes') return {ok:false,why:'guess'};
    return {ok:true};
  };

  if(check.issues.includes('closeTwins')&&Date.now()<deadline) {
    const repair=separate(design,{seed,peek:true,k:initial.minimum,validate,wallMs:Math.min(3500,deadline-Date.now())});
    if(!repair.validated||!repair.after.meets) return {fail:'closeTwins',issues:check.issues};
    design=repair.design;
    steps.push('separateTwins');
    check=inspect({...record,design});
  }
  if(check.issues.some(issue=>finishIssues.has(issue))&&Date.now()<deadline) {
    const trace=E.trace(E.game(design),design.solution);
    const freeze=[...design.solution.slice(0,trace.clockEnd),...initial.forks.flatMap(f=>f.wrong)];
    const repair=tuneFeel(design,{seed,ms:deadline-Date.now(),freeze,validate,
      target:{parks:3,parksMax:4.7,max3:.2},tolerance:0});
    if(repair.ok) {
      design=repair.design;
      steps.push('retuneFinish');
      check=inspect({...record,design});
    }
  }
  return check.issues.length?{fail:check.issues[0],issues:check.issues}:{design,steps};
}

module.exports={polishDraft,preservesChoices};
