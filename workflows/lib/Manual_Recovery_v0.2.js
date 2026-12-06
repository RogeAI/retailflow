// Manual operator review only. No network, SQL execution, worker, retries or autonomous effects.
const {createRecoveryContract}=require('./Recovery_Contract_v0.2.js'),crypto=require('crypto');
const R=createRecoveryContract(crypto,Buffer),uid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
function inspectOriginal(exactBytes,independentJournal,privateConfig){
 const record=R.verify(exactBytes,independentJournal,privateConfig);
 // Intentionally print no original payload, recipient, text, price or other business data.
 return{operationId:record.operationId,kind:record.kind,principalScope:record.principalScope,contractRelease:record.contractRelease,effectiveAt:record.effectiveAt,steps:independentJournal.plan.map(x=>({step:x.step,ref:x.ref,digest:x.digest})),originalBindingVerified:true,permissionAndProviderEvidenceVerified:false,transferOrEffectAuthorized:false};
}
function originalLookup(operationId,folderId,pageToken=null){
 if(typeof operationId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[45][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(operationId)||typeof folderId!=='string'||!/^[A-Za-z0-9_-]{10,160}$/.test(folderId)||pageToken!==null&&(typeof pageToken!=='string'||!pageToken||pageToken.length>4096))throw Error('INVALID_LOOKUP');
 return{method:'GET',url:'https://www.googleapis.com/drive/v3/files',query:{q:"'"+folderId+"' in parents and name = '"+operationId+".json' and trashed = false",spaces:'drive',pageSize:100,fields:'nextPageToken,incompleteSearch,files(id,name,mimeType,parents,owners(permissionId),ownedByMe,trashed,driveId,size)',...(pageToken===null?{}:{pageToken})}};
}
function evidenceLocator(incidentId,exactBytes){
 if(!uid(incidentId)||typeof exactBytes!=='string'||!exactBytes||Buffer.byteLength(exactBytes,'utf8')>1048576)throw Error('INVALID_INCIDENT');
 const x=JSON.parse(exactBytes);if(!x||typeof x!=='object'||Array.isArray(x)||x.incidentId!==incidentId)throw Error('INCIDENT_ID_MISMATCH');
 // The record does not embed its own locator/hash. Preserve these bytes in the fixed private service.
 if(Object.hasOwn(x,'evidenceLocator')||Object.hasOwn(x,'sha256'))throw Error('SELF_REFERENTIAL_INCIDENT');
 return'EV:'+incidentId+':'+R.hash(exactBytes);
}
function reviewStep(recorded,observation,priorConfirmed,operatorProofComplete){
 // This advisory value is not proof. An authorized operator must independently establish the observations/quiescence.
 if(operatorProofComplete!==true||priorConfirmed!==true||!['none','intent','not_applied','confirmed'].includes(recorded)||!['exact','definitive_no_effect','unknown'].includes(observation))return'hold';
 if(recorded==='confirmed')return observation==='exact'?'verify_and_skip':'hold';
 if(recorded==='intent')return observation==='exact'?'confirm_original_step':observation==='definitive_no_effect'?'record_not_applied':'hold';
 if(['none','not_applied'].includes(recorded)&&observation==='definitive_no_effect')return'operator_may_prepare_original_intent';
 return'hold';
}
module.exports={inspectOriginal,originalLookup,evidenceLocator,reviewStep};
if(require.main===module){
 const fs=require('fs'),args=process.argv.slice(2);try{
 if(args.length!==3)throw Error('Usage: node Manual_Recovery_v0.2.js ORIGINAL_UTF8_FILE INDEPENDENT_JOURNAL_JSON TRUSTED_PRIVATE_CONFIG_JSON');
 const bytes=fs.readFileSync(args[0]);if(bytes.length>1048576||!Buffer.from(bytes.toString('utf8'),'utf8').equals(bytes))throw Error('INVALID_ORIGINAL_UTF8');
 console.log(JSON.stringify(inspectOriginal(bytes.toString('utf8'),JSON.parse(fs.readFileSync(args[1],'utf8')),JSON.parse(fs.readFileSync(args[2],'utf8'))),null,2));
 }catch{console.error('RECOVERY_VALIDATION_FAILED: retain lock and request authorized operator review.');process.exitCode=1}
}
