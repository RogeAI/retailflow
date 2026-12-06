// Bounded low-stock maintenance within WF-MGR-03; no new table, service or public action.
function createStockAlerts(R){
 const cp=x=>JSON.parse(JSON.stringify(x)),same=R.equal,hash=x=>R.hash(R.canonical(x)),check=(x,m='INVALID_STOCK_MAINTENANCE')=>{if(!x)throw Error(m)};
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),keys=(x,k)=>obj(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
 const uid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[45][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x),rid=x=>typeof x==='string'&&/^rec[A-Za-z0-9]{14}$/.test(x);
 const ids=['PRD-001','PRD-002','PRD-003'];
 function config(c){check(c.enabled===true&&c.internalCallerVerified===true&&c.ownerIdentityVerified===true&&c.recoveryEvidenceVerified===true&&/^app[A-Za-z0-9]{14}$/.test(c.baseId)&&/^tbl[A-Za-z0-9]{14}$/.test(c.tasksId)&&/^[1-9]\d{0,15}$/.test(c.ownerChatId)&&/^[1-9]\d{0,15}$/.test(c.ownerBotId)&&Number.isSafeInteger(Number(c.ownerChatId))&&Number.isSafeInteger(Number(c.ownerBotId)));}
 const url=(s,id=null)=>'https://api.airtable.com/v0/'+s.cfg.baseId+'/'+s.cfg.tasksId+(id?'/'+id:'');
 const body=r=>{check(obj(r)&&r.statusCode===200&&obj(r.body)&&!r.body.error&&!r.body.details,'PROVIDER_UNCERTAIN');return r.body};
 const ack=(r,status)=>same(r,{status,result:null});
 const finish=(s,status)=>({stockMode:true,stage:'done',result:{status,confirmedAlerts:s.confirmed??[],reconciliation:s.reconciliation??null}});
 function start(input,c,d){try{config(c);check(keys(input,['purpose','originId'])&&input.purpose==='low-stock-maintenance'&&uid(input.originId));const op=d.uuid();check(uid(op));return{stockMode:true,stage:'ls_reconcile',cfg:cp(c),originId:input.originId,reconcileRequest:{operationId:op,kind:'inventory.reconcile',principalScope:'SYSTEM:SALES',payload:{}},queue:[],confirmed:[],owned:false};}catch{return finish({},'configuration_blocked')}}
 function scan(s,d){s.operationId=d.uuid();s.token=d.uuid();check(uid(s.operationId)&&uid(s.token)&&s.operationId!==s.token);s.fingerprint=hash({schemaVersion:1,kind:'snapshot.read',principalScope:'OWNER',payload:{purpose:'pending-low-stock-alerts',originId:s.originId}});s.stage='ls_scan_acquire';s.rows=[];s.offset=null;s.offsets=[];s.pages=0;return s}
 function task(row){check(obj(row)&&rid(row.id)&&obj(row.fields)&&typeof row.createdTime==='string'&&Number.isFinite(Date.parse(row.createdTime)),'INVALID_STOCK_TASK');const f=row.fields;check(typeof f.TaskID==='string'&&f.TaskID.startsWith('TASK-')&&uid(f.TaskID.slice(5))&&typeof f.SourceReference==='string'&&['Open','In progress','Completed','Cancelled'].includes(f.Status),'INVALID_STOCK_TASK');return row}
 function low(row){const f=task(row).fields,m=f.SourceReference.match(/^LOW_STOCK:(PRD-00[123]):([a-f0-9-]{36})$/);check(m&&uid(m[2])&&['Pending','Sent'].includes(f.AlertStatus),'INVALID_LOW_STOCK_HISTORY');return{productId:m[1],episode:m[2]}}
 function next(s,d){s.owned=false;s.current=s.queue.shift();delete s.effects;delete s.plan;delete s.before;delete s.providerRef;if(!s.current)return finish(s,'completed');const identity=low(s.current);s.operationId=d.uuid5('low-stock-alert:'+s.current.fields.TaskID);s.token=d.uuid();check(uid(s.operationId)&&uid(s.token)&&s.operationId!==s.token);s.fingerprint=hash({schemaVersion:1,kind:'alert.low_stock',principalScope:'OWNER',payload:{taskId:s.current.fields.TaskID,ownerChatId:s.cfg.ownerChatId,ownerBotId:s.cfg.ownerBotId}});s.identity=identity;s.stage='ls_acquire';return s}
 const cmd=(s,command,v)=>({route:2,call:{command,operationId:s.operationId,executionToken:s.token,...v}});
 function dispatch(s){
  if(s.stage==='done')return{route:4,call:s.result};
  if(s.stage==='ls_reconcile')return{route:6,call:s.reconcileRequest};
  if(s.stage==='ls_scan_acquire'||s.stage==='ls_acquire')return cmd(s,'acquire',{kind:s.stage==='ls_scan_acquire'?'snapshot.read':'alert.low_stock',principalScope:'OWNER',fingerprint:s.fingerprint});
  if(s.stage==='ls_scan_freeze'||s.stage==='ls_freeze')return cmd(s,'freeze_plan',{plan:s.stage==='ls_scan_freeze'?[]:s.plan});
  if(s.stage==='ls_list')return{route:7,call:{method:'GET',url:url(s),query:{pageSize:100,returnFieldsByFieldId:false,...(s.offset?{offset:s.offset}:{})}}};
  if(s.stage==='ls_task'||s.stage==='ls_readback'||s.stage==='ls_completed_task')return{route:7,call:{method:'GET',url:url(s,s.current.id),query:{returnFieldsByFieldId:false}}};
  if(s.stage==='ls_scan_finish')return cmd(s,'finish',{outcome:'succeeded',resultRef:null,errorCode:null});
  if(s.stage==='ls_intent'||s.stage==='ls_confirm')return cmd(s,'progress',{action:s.stage==='ls_intent'?'intent':'confirmed',...s.plan[s.i],evidence:s.stage==='ls_intent'?null:s.i===0?s.providerEvidence:s.current.id});
  if(s.stage==='ls_send')return{route:3,call:{chatId:s.cfg.ownerChatId,text:s.message}};
  if(s.stage==='ls_mark')return{route:8,call:{method:'PATCH',url:url(s,s.current.id),body:{fields:{AlertStatus:'Sent'},typecast:false}}};
  if(s.stage==='ls_finish')return cmd(s,'finish',{outcome:'succeeded',resultRef:s.providerRef,errorCode:null});
  if(s.stage==='hold')return cmd(s,'progress',{action:'hold',step:null,ref:null,digest:null,evidence:null});
  throw Error('UNKNOWN_STOCK_STAGE');
 }
 function describe(s){return{request:{schemaVersion:1,kind:'alert.low_stock',principalScope:'OWNER',payload:{taskId:s.current.fields.TaskID,ownerChatId:s.cfg.ownerChatId,ownerBotId:s.cfg.ownerBotId}},legacyPlan:s.plan,effects:s.effects};}
 function prepare(s,row){check(row.id===s.current.id&&row.fields.TaskID===s.current.fields.TaskID&&same(low(row),s.identity)&&row.fields.AlertStatus==='Pending','ALERT_TASK_CHANGED');s.before=cp(row);s.message='Recorded low-stock episode for '+s.identity.productId+'.\nEpisode '+s.identity.episode+'.\nReview inventory and the matching task.';const ref=row.fields.TaskID;s.effects=[{step:'SEND_ALERT',ref:ref+':OWNER',semanticEffect:{chatId:s.cfg.ownerChatId,botId:s.cfg.ownerBotId,text:s.message,task:cp(row)}},{step:'ALERT_SENT',ref,semanticEffect:{table:'Tasks',recordId:row.id,before:cp(row.fields),fields:{AlertStatus:'Sent'}}}];s.plan=s.effects.map(e=>({step:e.step,ref:e.ref,digest:hash(e.semanticEffect)}));s.i=0;s.stage='ls_freeze';return s}
 function advance(old,sent,r,d){const s=cp(old);try{
  check(same(sent,dispatch(s)),'STOCK_RESPONSE_MISMATCH');
  switch(s.stage){
   case'ls_reconcile':check(keys(r,['status','resultRef','errorCode','postCommit'])&&r.status==='succeeded'&&r.errorCode===null&&r.resultRef==='STOCK-'+s.reconcileRequest.operationId,'STOCK_RECONCILIATION_UNCONFIRMED');s.reconciliation=r.resultRef;return scan(s,d);
   case'ls_scan_acquire':case'ls_acquire':check(keys(r,['status','result']));if(s.stage==='ls_acquire'&&r.status==='succeeded'){check(keys(r.result,['status','resultRef','errorCode'])&&r.result.status==='succeeded'&&r.result.errorCode===null&&new RegExp('^TG:'+s.cfg.ownerChatId+':[1-9][0-9]*$').test(r.result.resultRef),'ALERT_TERMINAL_MISMATCH');s.stage='ls_completed_task';return s;}if(r.status!=='acquired')return finish(s,['busy','running','conflict','recovery_required'].includes(r.status)?'reconciliation_required':'outcome_unknown');check(keys(r.result,['status','effectiveAt'])&&r.result.status==='acquired'&&Number.isFinite(Date.parse(r.result.effectiveAt)));s.owned=true;s.effectiveAt=r.result.effectiveAt;s.stage=s.stage==='ls_scan_acquire'?'ls_scan_freeze':'ls_task';return s;
   case'ls_scan_freeze':check(ack(r,'frozen'));s.stage='ls_list';return s;
   case'ls_list':{const b=body(r);check(Array.isArray(b.records)&&b.records.length<=100&&s.pages<100);s.pages++;for(const row of b.records){task(row);check(!s.rows.some(x=>x.id===row.id||x.fields.TaskID===row.fields.TaskID),'DUPLICATE_TASK_ID');s.rows.push(cp(row));}check(s.rows.length<=10000);if(Object.hasOwn(b,'offset')){check(typeof b.offset==='string'&&b.offset.length>0&&b.offset.length<=4096&&!s.offsets.includes(b.offset)&&s.pages<100);s.offsets.push(b.offset);s.offset=b.offset;return s;}const stock=s.rows.filter(x=>x.fields.SourceReference.startsWith('LOW_STOCK:'));for(const row of stock)low(row);check(new Set(stock.map(x=>x.fields.SourceReference)).size===stock.length,'DUPLICATE_EPISODE');s.queue=stock.filter(x=>x.fields.AlertStatus==='Pending').sort((a,b)=>a.fields.TaskID.localeCompare(b.fields.TaskID));delete s.rows;s.stage='ls_scan_finish';return s;}
   case'ls_scan_finish':check(ack(r,'succeeded'));return next(s,d);
   case'ls_task':return prepare(s,task(body(r)));
   case'ls_completed_task':{const row=task(body(r));check(row.id===s.current.id&&row.fields.TaskID===s.current.fields.TaskID&&same(low(row),s.identity)&&row.fields.AlertStatus==='Sent','TERMINAL_ALERT_MARKER_MISMATCH');return next(s,d);}
   case'ls_freeze':check(ack(r,'frozen'));s.stage='ls_intent';return s;
   case'ls_intent':check(ack(r,'recorded'));s.stage=s.i===0?'ls_send':'ls_mark';return s;
   case'ls_send':{check(keys(r,['ok','result'])&&r.ok===true&&obj(r.result),'ALERT_SEND_UNCERTAIN');const m=r.result;check(Number.isSafeInteger(m.message_id)&&m.message_id>0&&m.chat?.type==='private'&&String(m.chat.id)===s.cfg.ownerChatId&&m.from?.is_bot===true&&String(m.from.id)===s.cfg.ownerBotId&&m.text===s.message&&Number.isSafeInteger(m.date)&&m.date>=Math.floor(Date.parse(s.effectiveAt)/1000)-1&&m.date<=Math.floor(d.now()/1000)+1&&!m.entities?.length&&!m.reply_markup,'ALERT_DELIVERY_MISMATCH');s.providerRef='TG:'+s.cfg.ownerChatId+':'+m.message_id;s.providerEvidence=s.providerRef+':'+hash(m);s.stage='ls_confirm';return s;}
   case'ls_confirm':check(ack(r,'recorded'));s.i++;s.stage=s.i===1?'ls_intent':'ls_finish';return s;
   case'ls_mark':{const row=task(body(r));check(row.id===s.before.id&&row.createdTime===s.before.createdTime&&same(row.fields,{...s.before.fields,AlertStatus:'Sent'}),'ALERT_MARK_UNCERTAIN');s.stage='ls_readback';return s;}
   case'ls_readback':{const row=task(body(r));check(row.id===s.before.id&&row.createdTime===s.before.createdTime&&same(row.fields,{...s.before.fields,AlertStatus:'Sent'}),'ALERT_MARK_READBACK_MISMATCH');s.stage='ls_confirm';return s;}
   case'ls_finish':check(ack(r,'succeeded'));s.confirmed.push(s.current.fields.TaskID);return next(s,d);
   case'hold':return finish(s,ack(r,'recovery_required')?'recovery_required':'outcome_unknown');
   default:throw Error('UNKNOWN_STOCK_STAGE');
  }
 }catch{if(s.owned&&!['hold','ls_finish','ls_scan_finish'].includes(s.stage)){s.stage='hold';return s}return finish(s,'outcome_unknown')}}
 return{start,dispatch,advance,describe};
}
if(typeof module!=='undefined')module.exports={createStockAlerts};
