// Original owner-only customer/task mutations. R is the existing RC-01 contract; email normalization is reused.
function createOwnerMutationModel(R,normalizeEmail){
 const kinds=['customer.create','customer.update','task.update'],states=['Open','In progress','Completed','Cancelled'];
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),exact=(x,k)=>obj(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const check=(x,m='INVALID_OWNER_MUTATION')=>{if(!x)throw Error(m)},copy=x=>JSON.parse(JSON.stringify(x)),same=R.equal;
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[45][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x),id=(x,p)=>typeof x==='string'&&x.startsWith(p)&&uuid(x.slice(p.length)),rid=x=>typeof x==='string'&&/^rec[A-Za-z0-9]{14}$/.test(x);
 const text=(x,n,empty=false)=>{check(typeof x==='string'&&x.length<=n&&(empty||x.trim().length>0)&&!/[\u0000-\u001f\u007f]/u.test(x));return x.trim()};
 const bounded=(x,n,multi=false)=>{check(typeof x==='string'&&x.trim().length>0&&x.length<=n&&!(multi?/[\u0000-\u0008\u000b-\u001f\u007f]/u:/[\u0000-\u001f\u007f]/u).test(x));return x};
 const optional=(x,n)=>x===null||x===undefined||x===''?'':text(x,n,true);
 function instant(x){check(typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().replace('.000Z','Z')===x.replace('.000Z','Z'),'INVALID_TIMESTAMP');return new Date(x).toISOString()}
 const links=x=>{if(x===null||x===undefined)return [];check(Array.isArray(x)&&x.length<=10000&&x.every(rid)&&new Set(x).size===x.length,'INVALID_LINKS');return [...x].sort()};
 function input(r){
  check(exact(r,['operationId','kind','payload','principalScope'])&&uuid(r.operationId)&&r.operationId[14]==='4'&&r.principalScope==='OWNER'&&kinds.includes(r.kind));const p=r.payload;let q;
  if(r.kind==='task.update'){check(exact(p,['taskId','status'])&&id(p.taskId,'TASK-')&&states.includes(p.status));q=copy(p)}
  else{const update=r.kind==='customer.update';check(exact(p,['name','email','phone','address',...(update?['customerId']:[])])&&(!update||id(p.customerId,'CUST-')));q={...(update?{customerId:p.customerId}:{}),name:text(p.name,200),email:normalizeEmail(p.email),phone:text(p.phone,100,true),address:text(p.address,500,true)}}
  return{operationId:r.operationId,kind:r.kind,payload:q,principalScope:'OWNER'};
 }
 function config(c){check(exact(c,['baseId','customersId','tasksId'])&&/^app[A-Za-z0-9]{14}$/.test(c.baseId)&&/^tbl[A-Za-z0-9]{14}$/.test(c.customersId)&&/^tbl[A-Za-z0-9]{14}$/.test(c.tasksId)&&c.customersId!==c.tasksId,'INVALID_OWNER_CONFIGURATION')}
 const requestPreimage=r=>({schemaVersion:1,kind:r.kind,principalScope:'OWNER',payload:r.payload});
 const expectedRef=r=>r.kind==='customer.create'?'CUST-'+r.operationId:r.kind==='customer.update'?r.payload.customerId:r.payload.taskId;
 const result=(s,status,resultRef=null,errorCode=null)=>({stage:'done',result:{operationId:s.request?.operationId??null,status,resultRef,errorCode,postCommit:null}});
 function start(raw,c,d){const s={owned:false,request:{operationId:uuid(raw?.operationId)?raw.operationId:null}};
  if(!['enabled','recoveryEvidenceVerified','apiPermissionsVerified','nativeSchemaVerified'].every(k=>c[k]===true))return result(s,'unavailable',null,'CONFIGURATION_BLOCKED');
  try{const request=input(raw);config(c.airtable);const token=d.uuid();check(uuid(token)&&token!==request.operationId);return {...s,request,token,cfg:copy(c.airtable),table:request.kind==='task.update'?'Tasks':'Customers',fingerprint:R.hash(R.canonical(requestPreimage(request))),stage:'acquire'}}catch{return result(s,'rejected',null,'INVALID_INPUT')}
 }
 function record(r,table){
  check(obj(r)&&rid(r.id)&&obj(r.fields)&&!Object.hasOwn(r,'error')&&!Object.hasOwn(r,'details'),'INVALID_RECORD');const f=r.fields,createdTime=instant(r.createdTime);check(instant(f.Created)===createdTime,'CREATED_CHANGED');let fields;
  if(table==='Customers'){
   check(id(f.CustomerID,'CUST-'));fields={CustomerID:f.CustomerID,Name:text(f.Name,200),Email:normalizeEmail(f.Email),Phone:optional(f.Phone,100),Address:optional(f.Address,500),Created:createdTime,Orders:links(f.Orders),Leads:links(f.Leads)};
  }else{
   check(table==='Tasks'&&id(f.TaskID,'TASK-')&&states.includes(f.Status)&&['Low','Medium','High'].includes(f.Priority));
   const source=text(f.SourceReference,160);check(/^(?:LOW_STOCK:PRD-00[123]:[a-f0-9-]{36}|CUSTOMER_ESCALATION:[A-Za-z0-9._:-]{1,120})$/.test(source),'INVALID_TASK_SOURCE');
   const low=source.startsWith('LOW_STOCK:');check(low?uuid(source.split(':')[2]):uuid(source.slice('CUSTOMER_ESCALATION:'.length)));const alert=f.AlertStatus??null;check(low?['Pending','Sent'].includes(alert):alert===null,'INVALID_ALERT_STATE');
   fields={TaskID:f.TaskID,Title:bounded(f.Title,500),Description:bounded(f.Description,2000,true),Priority:f.Priority,Status:f.Status,DueDate:f.DueDate===undefined||f.DueDate===null||f.DueDate===''?null:instant(f.DueDate),SourceReference:source,Created:createdTime,AlertStatus:alert};
  }return{id:r.id,createdTime,fields};
 }
 function ordered(rows,table){const key=table==='Customers'?'CustomerID':'TaskID',ids=new Set(),keys=new Set(),emails=new Set(),sources=new Set(),activeLow=new Set();for(const r of rows){check(!ids.has(r.id)&&!keys.has(r.fields[key]),'DUPLICATE_RECORD');ids.add(r.id);keys.add(r.fields[key]);if(table==='Customers'){check(!emails.has(r.fields.Email),'AMBIGUOUS_CUSTOMER_EMAIL');emails.add(r.fields.Email)}else{const source=r.fields.SourceReference;check(!sources.has(source),'DUPLICATE_TASK_SOURCE');sources.add(source);if(source.startsWith('LOW_STOCK:')&&['Open','In progress'].includes(r.fields.Status)){const product=source.split(':')[1];check(!activeLow.has(product),'DUPLICATE_ACTIVE_LOW_STOCK');activeLow.add(product)}}}return [...rows].sort((a,b)=>a.fields[key].localeCompare(b.fields[key]))}
 function plan(r,rows){const p=r.payload,ref=expectedRef(r),create=r.kind==='customer.create',key=r.kind==='task.update'?'TaskID':'CustomerID',old=rows.find(x=>x.fields[key]===ref);check(create?!old:!!old,create?'STABLE_ID_COLLISION':'RECORD_NOT_FOUND');let fields;
  if(r.kind==='task.update'){
   check(old.fields.Status===p.status||['Open','In progress'].includes(old.fields.Status),'TERMINAL_TASK');fields={Status:p.status};
  }else{
   check(!rows.some(x=>x.fields.CustomerID!==ref&&x.fields.Email===p.email),'DUPLICATE_CUSTOMER_EMAIL');fields={...(create?{CustomerID:ref}:{}),Name:p.name,Email:p.email,Phone:p.phone,Address:p.address};
  }
  if(!create&&Object.keys(fields).every(k=>same(old.fields[k],fields[k])))return null;
  return{step:r.kind==='task.update'?'TASK_STATE':'CUSTOMER',ref,table:r.kind==='task.update'?'Tasks':'Customers',mode:create?'create':'update',recordId:old?.id??null,before:old??null,fields};
 }
 const effect=p=>({table:p.table,mode:p.mode,before:p.before?.fields??null,fields:p.fields});
 const describe=s=>({request:requestPreimage(s.request),legacyPlan:s.entry?[s.entry]:[],effects:s.entry?[{step:s.plan.step,ref:s.plan.ref,semanticEffect:effect(s.plan)}]:[]});
 const url=s=>'https://api.airtable.com/v0/'+s.cfg.baseId+'/'+(s.table==='Customers'?s.cfg.customersId:s.cfg.tasksId);
 const readStage=(s,stage)=>{s.stage=stage;s.rows=[];s.offset=null;s.seen=[];s.pages=0;return s};
 function dispatch(s){
  if(s.stage==='done')return{route:3,call:s.result};
  if(['read','prewrite','final'].includes(s.stage))return{route:1,call:{method:'GET',url:url(s),query:{pageSize:100,returnFieldsByFieldId:false,...(s.offset?{offset:s.offset}:{})}}};
  if(s.stage==='get')return{route:1,call:{method:'GET',url:url(s)+'/'+s.writeRecord.id,query:{returnFieldsByFieldId:false}}};
  if(s.stage==='write')return{route:2,call:{method:s.plan.mode==='create'?'POST':'PATCH',url:url(s)+(s.plan.recordId?'/'+s.plan.recordId:''),body:{fields:copy(s.plan.fields),typecast:false,returnFieldsByFieldId:false}}};
  const cmd=(command,extra)=>({command,operationId:s.request.operationId,executionToken:s.token,...extra});let call;
  switch(s.stage){
   case'acquire':call=cmd('acquire',{kind:s.request.kind,principalScope:'OWNER',fingerprint:s.fingerprint});break;
   case'freeze':call=cmd('freeze_plan',{plan:s.entry?[s.entry]:[]});break;
   case'intent':call=cmd('progress',{action:'intent',...s.entry,evidence:null});break;
   case'confirm':call=cmd('progress',{action:'confirmed',...s.entry,evidence:s.writeRecord.id});break;
   case'finish':call=cmd('finish',{outcome:'succeeded',resultRef:expectedRef(s.request),errorCode:null});break;
   case'reject':call=cmd('finish',{outcome:'rejected',resultRef:null,errorCode:s.errorCode??'OWNER_VALIDATION_FAILED'});break;
   case'hold':call=cmd('progress',{action:'hold',step:null,ref:null,digest:null,evidence:null});break;
   default:throw Error('INVALID_OWNER_STAGE');
  }return{route:0,call};
 }
 function verifyRecord(s,r){const p=s.plan;if(p.mode==='create'){check(r.fields.CustomerID===p.ref&&same(r.fields,{...p.fields,Created:r.createdTime,Orders:[],Leads:[]}),'CREATE_READBACK_MISMATCH')}
  else check(r.id===p.recordId&&r.createdTime===p.before.createdTime&&same(r.fields,{...p.before.fields,...p.fields}),'UPDATE_READBACK_MISMATCH');return r;
 }
 const shape=(r,status)=>exact(r,['status','result'])&&r.status===status&&r.result===null;
 const knownRejections=['STABLE_ID_COLLISION','RECORD_NOT_FOUND','TERMINAL_TASK','DUPLICATE_CUSTOMER_EMAIL'];
 function advance(original,sent,response,d){const s=copy(original);if(!same(sent,dispatch(s)))return result(s,'outcome_unknown',null,'UNMATCHED_RESPONSE');try{
  switch(s.stage){
   case'acquire':{
    check(exact(response,['status','result']));const v=response.result;
    if(response.status==='acquired'){check(exact(v,['status','effectiveAt'])&&v.status==='acquired');s.owned=true;s.effectiveAt=instant(v.effectiveAt);return readStage(s,'read')}
    if(response.status==='succeeded'&&v?.status==='succeeded'){check(v.resultRef===expectedRef(s.request)&&v.errorCode===null);return result(s,'succeeded',v.resultRef)}
    if(response.status==='rejected'&&v?.status==='rejected')return result(s,'rejected',null,'PREVIOUS_REJECTION');
    if(['busy','running','conflict','recovery_required'].includes(response.status)&&v?.status===response.status)return result(s,response.status);
    return result(s,'outcome_unknown',null,'RECONCILE_REQUIRED');
   }
   case'read':case'prewrite':case'final':{
    check(obj(response)&&response.statusCode===200&&obj(response.body)&&Array.isArray(response.body.records)&&response.body.records.length<=100&&!Object.hasOwn(response.body,'error')&&!Object.hasOwn(response.body,'details'),'INCOMPLETE_READ');const b=response.body;
    s.rows.push(...b.records.map(x=>record(x,s.table)));s.pages++;check(s.pages<=100&&s.rows.length<=10000);ordered(s.rows,s.table);
    if(Object.hasOwn(b,'offset')){check(typeof b.offset==='string'&&b.offset.length>0&&b.offset.length<=4096&&!s.seen.includes(b.offset)&&s.pages<100,'CYCLIC_OR_INCOMPLETE_PAGE');s.offset=b.offset;s.seen.push(b.offset);return s}
    const rows=ordered(s.rows,s.table);
    if(s.stage==='read'){try{s.plan=plan(s.request,rows)}catch(e){if(knownRejections.includes(e.message)){s.errorCode=e.message;s.stage='reject';return s}throw e}s.before=rows;s.entry=s.plan?{step:s.plan.step,ref:s.plan.ref,digest:R.hash(R.canonical(effect(s.plan)))}:null;s.stage='freeze'}
    else if(s.stage==='prewrite'){check(same(rows,s.before),'SNAPSHOT_CHANGED');s.stage='intent'}
    else{const expected=s.plan.mode==='create'?[...s.before,s.writeRecord]:s.before.map(x=>x.id===s.writeRecord.id?s.writeRecord:x);check(same(rows,ordered(expected,s.table)),'FINAL_SNAPSHOT_CHANGED');s.stage='confirm'}
    delete s.rows;return s;
   }
   case'freeze':check(shape(response,'frozen'));return s.entry?readStage(s,'prewrite'):{...s,stage:'finish'};
   case'intent':check(shape(response,'recorded'));s.stage='write';return s;
   case'write':check(obj(response)&&response.statusCode===200&&obj(response.body),'WRITE_UNCERTAIN');s.writeRecord=verifyRecord(s,record(response.body,s.table));s.stage='get';return s;
   case'get':check(obj(response)&&response.statusCode===200&&same(verifyRecord(s,record(response.body,s.table)),s.writeRecord),'GET_READBACK_MISMATCH');return readStage(s,'final');
   case'confirm':check(shape(response,'recorded'));s.stage='finish';return s;
   case'finish':check(shape(response,'succeeded'));return result(s,'succeeded',expectedRef(s.request));
   case'reject':check(shape(response,'rejected'));return result(s,'rejected',null,s.errorCode??'OWNER_VALIDATION_FAILED');
   case'hold':return result(s,'recovery_required',null,'RECONCILE_REQUIRED');
   default:throw Error('INVALID_OWNER_STAGE');
  }
 }catch{if(!s.owned)return result(s,'outcome_unknown',null,'RECONCILE_REQUIRED');s.stage='hold';return s}}
 return{start,dispatch,advance,describe,input,record,plan};
}
if(typeof module!=='undefined')module.exports={createOwnerMutationModel};
