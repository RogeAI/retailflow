// Binds existing business coordinators to RC-01 without replacing their validators or replaying them.
function createRecoveryBoundary(R,describe,cfg,recoveryRoute){
 const copy=x=>JSON.parse(JSON.stringify(x)),check=(x,m='RECOVERY_BOUNDARY_MISMATCH')=>{if(!x)throw Error(m)},active=r=>r&&!['acquiring','preparing','complete','failed'].includes(r.phase);
 function descriptor(s){const d=describe(s);check(d&&Array.isArray(d.effects)&&Array.isArray(d.legacyPlan)&&d.effects.length===d.legacyPlan.length&&d.effects.every((e,i)=>e.step===d.legacyPlan[i].step&&e.ref===d.legacyPlan[i].ref));return d}
 function guard(s,r){const d=descriptor(s);check(R.hash(R.canonical(d.legacyPlan))===r.legacyPlanHash,'LEGACY_PLAN_CHANGED');const record=R.verify(r.seal.bytes,{...r.identity,capsuleFileId:r.fileId,plan:r.seal.plan},cfg);check(R.equal(d.request,record.request)&&R.equal(d.effects,record.effects),'PREPARED_ORIGINAL_CHANGED');return d}
 function dispatch(original,baseDispatch){const s=copy(original),call=baseDispatch(s),r=s._rc;
  if(call.call?.command==='acquire'&&call.call.kind!=='snapshot.read'){
   R.privateConfig(cfg);if(!r||r.identity.operationId!==call.call.operationId||r.identity.executionToken!==call.call.executionToken)s._rc={phase:'acquiring',identity:{operationId:call.call.operationId,executionToken:call.call.executionToken,kind:call.call.kind,principalScope:call.call.principalScope,fingerprint:call.call.fingerprint}};
   return{state:s,...call};
  }
  if(active(r)){
   if(r.phase==='freeze'){guard(s,r);return{state:s,route:call.route,call:{...call.call,plan:copy(r.seal.plan)}}}
   if(r.seal)guard(s,r);return{state:s,route:recoveryRoute,call:R.request(r,cfg)};
  }
  if(call.call?.command==='freeze_plan'&&call.call.plan.length){check(r?.phase==='preparing'&&r.identity.operationId===call.call.operationId,'MISSING_ACQUIRED_RECOVERY_IDENTITY');const d=descriptor(s);check(R.equal(d.legacyPlan,call.call.plan)&&R.hash(R.canonical(d.request))===r.identity.fingerprint);r.legacyPlanHash=R.hash(R.canonical(d.legacyPlan));r.phase='folder_meta';return{state:s,route:recoveryRoute,call:R.request(r,cfg)}}
  const businessIntent=call.call?.command==='progress'&&['intent','confirmed'].includes(call.call.action);
  const businessEffect=typeof call.call?.method==='string'&&['POST','PATCH','PUT','DELETE'].includes(call.call.method)||['send','create'].includes(s.stage);
  if(businessIntent||businessEffect){check(r?.phase==='complete','ORIGINAL_NOT_RETAINED');guard(s,r)}
  if(businessIntent){const p=r.seal.plan.find(x=>x.step===call.call.step&&x.ref===call.call.ref);check(p,'UNKNOWN_ORIGINAL_STEP');return{state:s,route:call.route,call:{...call.call,digest:p.digest}}}
  return{state:s,...call};
 }
 function advance(original,sent,response,dep,baseDispatch,baseAdvance){const prepared=dispatch(original,baseDispatch),s=prepared.state,r=s._rc;check(R.equal(sent,Object.fromEntries(Object.entries(prepared).filter(([k])=>k!=='state'))),'UNMATCHED_RECOVERY_RESPONSE');
  try{
   if(active(r)){
    if(r.phase==='freeze'){check(R.equal(response,{status:'frozen',result:null}),'FROZEN_PLAN_UNCERTAIN');r.phase='store';return s}
    R.advanceStorage(r,response,cfg,descriptor(s));
    if(r.phase!=='complete')return s;
    guard(s,r);return baseAdvance(s,baseDispatch(s),{status:'frozen',result:null},dep);
   }
   const oldCall=baseDispatch(s),next=baseAdvance(s,oldCall,response,dep);
   if(oldCall.call?.command==='acquire'&&oldCall.call.kind!=='snapshot.read'&&response?.status==='acquired'&&next.stage!=='done'){
    check(response.result?.status==='acquired'&&typeof response.result.effectiveAt==='string');next._rc={phase:'preparing',identity:{...s._rc.identity,effectiveAt:new Date(response.result.effectiveAt).toISOString()}};
   }
   if(oldCall.call?.command==='acquire'&&oldCall.call.kind==='snapshot.read')delete next._rc;
   return next;
  }catch(e){if(r&&r.phase!=='acquiring'){r.phase='failed';s.stage='hold';return s}throw e}
 }
 return{dispatch,advance};
}
if(typeof module!=='undefined')module.exports={createRecoveryBoundary};
