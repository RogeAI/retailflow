function normalizeLeadEmail(v){
  if(typeof v!=="string")throw Error("INVALID_EMAIL");
  const s=v.trim().toLowerCase();
  if(s.length>254||!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(s)||s.split("@")[0].length>64||s.split("@")[0].split(".").some(x=>!x)||s.split("@")[1].split(".").some(x=>x.startsWith("-")||x.endsWith("-")||x.length>63))throw Error("INVALID_EMAIL");
  return s;
}


const Lead=(()=>{
 const kinds=["lead.register","lead.update","lead.unsubscribe"],states=["New","Contacted","Interested","Converted","Follow-up required","Not interested","No response","Unsubscribed"];
 const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x),exact=(x,k)=>obj(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const assert=(x,m="INVALID_CONTRACT")=>{if(!x)throw Error(m)},copy=x=>JSON.parse(JSON.stringify(x));
 const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[45][0-9a-f]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
 const uuid4=x=>uuid(x)&&x[14]==="4",lid=x=>typeof x==="string"&&x.startsWith("LEAD-")&&uuid(x.slice(5)),rec=x=>typeof x==="string"&&/^rec[A-Za-z0-9]{14}$/.test(x);
 const text=(x,n)=>{assert(typeof x==="string"&&x.trim().length>0&&x.length<=n&&!/[\u0000-\u001f\u007f]/.test(x));return x.trim()};
 const blank=x=>x===undefined||x===null||x==="";
 const optText=(x,n)=>blank(x)?null:text(x,n);
 const dt=x=>{assert(typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x)),"BAD_TIMESTAMP");return new Date(x).toISOString()};

 function link(v,multiple){if(v===undefined||v===null)return [];assert(Array.isArray(v)&&v.every(rec)&&new Set(v).size===v.length&&(multiple||v.length<=1),"BAD_LINK");return [...v].sort()}
 function record(r){
  assert(obj(r)&&rec(r.id)&&obj(r.fields)&&!Object.hasOwn(r,"error")&&!Object.hasOwn(r,"details"),"BAD_RECORD");
  const f=r.fields;assert(lid(f.LeadID)&&states.includes(f.Status)&&[0,1].includes(f.FollowUpCount),"BAD_LEAD");
  const consent=f.MarketingConsent===undefined?false:f.MarketingConsent;assert(typeof consent==="boolean");
  const z={id:r.id,createdTime:dt(r.createdTime),fields:{LeadID:f.LeadID,Name:text(f.Name,200),Email:normalizeLeadEmail(f.Email),Company:optText(f.Company,500),Status:f.Status,LastContact:blank(f.LastContact)?null:dt(f.LastContact),NextFollowUp:blank(f.NextFollowUp)?null:dt(f.NextFollowUp),CustomerID:link(f.CustomerID,false),Created:dt(f.Created),MarketingConsent:consent,ConsentDate:blank(f.ConsentDate)?null:dt(f.ConsentDate),ConsentSource:optText(f.ConsentSource,500),ProductInterest:link(f.ProductInterest,true),FollowUpCount:f.FollowUpCount,EmailThreadID:optText(f.EmailThreadID,500),LastProcessedMessageID:optText(f.LastProcessedMessageID,500)}};
  assert((!consent||z.fields.ConsentDate!==null&&z.fields.ConsentSource!==null&&f.Status!=="Unsubscribed")&&(f.Status!=="Converted"||z.fields.CustomerID.length===1)&&(!z.fields.CustomerID.length||["Converted","Unsubscribed"].includes(f.Status)),"BAD_LEAD_INVARIANT");
  assert(f.Status!=="Unsubscribed"||!z.fields.NextFollowUp,"UNSUBSCRIBED_DUE");return z;
 }

return {record};})();


const Reply=(function replyFlow(Lead){
 const ck=(v,m="INVALID_EVIDENCE")=>{if(!v)throw Error(m)}, obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x), exact=(x,k)=>obj(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y)),copy=x=>JSON.parse(JSON.stringify(x));
 const opaque=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,150}$/.test(x), uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[0-9a-f]{4}-[45][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x), digest=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x), mid=x=>typeof x==="string"&&/^<[A-Za-z0-9._+-]{1,150}@[A-Za-z0-9.-]{1,100}>$/.test(x);
 function canonical(x){if(x===null||typeof x==="string"||typeof x==="boolean"||Number.isSafeInteger(x))return JSON.stringify(x);if(Array.isArray(x))return "["+x.map(canonical).join(",")+"]";ck(obj(x));return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}"}
 const same=(x,y)=>canonical(x)===canonical(y), hash=(d,x)=>{const h=d.sha256(canonical(x));ck(digest(h));return h};
 const gmail="https://gmail.googleapis.com/gmail/v1/users/me",get=(url,query={})=>({method:"GET",url,query});
 const profileCall=()=>get(gmail+"/profile"), listCall=token=>get(gmail+"/messages",{maxResults:100,includeSpamTrash:true,...(token===null?{}:{pageToken:token})}), messageCall=id=>{ck(opaque(id));return get(gmail+"/messages/"+id,{format:"full"})};
 const body=r=>{ck(obj(r)&&r.statusCode===200&&obj(r.body)&&!Object.hasOwn(r.body,"error")&&!Object.hasOwn(r.body,"details"),"PROVIDER_READ_FAILED");return r.body};
 const shape=(r,status)=>exact(r,["status","result"])&&r.status===status&&r.result===null;
 const end=(s,status)=>({stage:"done",result:{status,processed:s.results??[],runtimeEvidence:false}});
 const scope="SYSTEM:SALES";
 const synthetic=x=>typeof x==="string"&&normalizeLeadEmail(x)===x&&x.endsWith(".invalid");
 const configured=c=>c.enabled===true&&c.recoveryEvidenceVerified===true&&c.nativeSchemaVerified===true&&["fixture","trusted_receiver"].includes(c.authMode)&&(!c.syntheticOnly||synthetic(c.mailboxAddress))&&/^app[A-Za-z0-9]{14}$/.test(c.baseId)&&/^tbl[A-Za-z0-9]{14}$/.test(c.leadsId)&&opaque(c.mailboxId)&&normalizeLeadEmail(c.mailboxAddress)===c.mailboxAddress&&/^tbl[A-Za-z0-9]{14}$/.test(c.tasksId)&&Number.isSafeInteger(c.projectStartMs)&&c.projectStartMs>=0&&obj(c.verifiedFixtures)&&Object.keys(c.verifiedFixtures).length<=500&&Object.entries(c.verifiedFixtures).every(([k,v])=>opaque(k)&&digest(v));
 function begin(c,d){if(!configured(c))return end({},"configuration_blocked");return {stage:"profile_before",cfg:copy(c),results:[],messages:[],ids:[],cursor:null,cursors:[],pages:0,index:0,queue:[],blocked:[]}}
 const table=c=>"https://api.airtable.com/v0/"+c.baseId+"/"+c.leadsId;
 
 function profile(r,c){const b=body(r);ck(b.emailAddress===c.mailboxAddress&&typeof b.historyId==="string"&&/^\d+$/.test(b.historyId)&&Number.isSafeInteger(b.messagesTotal)&&b.messagesTotal>=0&&b.messagesTotal<=500,"MAILBOX_NOT_COMPLETE");return {email:b.emailAddress,historyId:b.historyId,count:b.messagesTotal}}
 function message(raw,expected,c,d){
  ck(canonical(raw).length<=131072,"MESSAGE_TOO_LARGE_FOR_AUTOMATION");ck(obj(raw)&&raw.id===expected.id&&raw.threadId===expected.threadId&&opaque(raw.id)&&opaque(raw.threadId)&&Array.isArray(raw.labelIds)&&raw.labelIds.every(x=>typeof x==="string")&&typeof raw.internalDate==="string"&&/^\d{1,16}$/.test(raw.internalDate)&&Number.isSafeInteger(Number(raw.internalDate))&&Number(raw.internalDate)<=d.now()&&obj(raw.payload)&&Array.isArray(raw.payload.headers),"INVALID_MESSAGE");
  const headers=new Map();for(const h of raw.payload.headers){ck(obj(h)&&typeof h.name==="string"&&typeof h.value==="string");const key=h.name.toLowerCase();if(!headers.has(key))headers.set(key,[]);headers.get(key).push(h.value)}
  const one=(n,opt=false)=>{const a=headers.get(n);if(opt&&!a)return null;ck(a?.length===1&&a[0].length<=2000&&!/[\u0000-\u001f\u007f]/.test(a[0]),"AMBIGUOUS_HEADER");return a[0].trim()};
  let m={id:raw.id,threadId:raw.threadId,time:Number(raw.internalDate),labels:[...new Set(raw.labelIds)].sort(),valid:false,original:copy(raw),evidenceDigest:hash(d,raw)};
  try{
   const address=x=>{const a=x.match(/^(?:[^<>,]+ )?<([^<>,]+)>$/);return normalizeLeadEmail(a?a[1]:x)};
   m.sender=address(one("from"));m.recipient=address(one("to"));m.internetId=one("message-id");m.inReplyTo=one("in-reply-to",true);m.references=one("references",true);m.subject=one("subject",true)??"";const rt=one("reply-to",true);ck(mid(m.internetId)&&(!m.inReplyTo||mid(m.inReplyTo))&&one("cc",true)===null&&one("bcc",true)===null&&(rt===null||address(rt)===m.sender),"AMBIGUOUS_MESSAGE");
   m.valid=!c.syntheticOnly||synthetic(m.sender)&&synthetic(m.recipient);
  }catch{return m}
  if(m.labels.includes("SENT")||m.sender===c.mailboxAddress)return {...m,own:true};
  if(m.labels.some(x=>["SPAM","TRASH","DRAFT"].includes(x)))return {...m,valid:false};
  try{
   const p=raw.payload;
   // Bounded Gmail-decoded UTF-8 plain text only. Unsupported MIME or attachments remain review.
   ck(p.mimeType==="text/plain"&&(!p.parts||p.parts.length===0)&&!p.filename&&obj(p.body)&&!p.body.attachmentId&&typeof p.body.data==="string"&&Number.isSafeInteger(p.body.size)&&p.body.size>0&&p.body.size<=16000,"UNSUPPORTED_MIME");
   const ct=one("content-type");ck(/^text\/plain\s*;\s*charset\s*=\s*"?utf-8"?$/i.test(ct),"UNSUPPORTED_CHARSET");
   const text=d.decode(p.body.data,p.body.size).replace(/\r\n/g,"\n");ck(text.length>0&&text.length<=4000&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text),"BAD_TEXT");
   m.text=text.trim();ck(m.text.length>0);
   // Do not trust forwarded, quoted or automated text as a direct instruction from a lead.
   ck(!/(^|\n)\s*>|(^|\n)\s*(?:On .+wrote:|From:|Sent:|-----Original Message-----|[- ]*Forwarded message|מאת:|בתאריך .+כתב)/im.test(m.text)&&!/^fw[d]?:/i.test(m.subject)&&one("auto-submitted",true)===null,"QUOTED_OR_AUTOMATED");
   m.evidenceDigest=hash(d,{id:m.id,threadId:m.threadId,time:m.time,sender:m.sender,recipient:m.recipient,internetId:m.internetId,inReplyTo:m.inReplyTo,references:m.references,subject:m.subject,text:m.text});
   m.authenticated=m.valid&&(c.authMode==="fixture"?c.syntheticOnly===true&&c.fixtureAuthenticationApproved===true&&Object.hasOwn(c.verifiedFixtures,m.id)&&c.verifiedFixtures[m.id]===m.evidenceDigest:receiverAuthenticated(one("authentication-results",true),m.sender,c));
   m.valid=m.valid&&m.authenticated;
  }catch{m.valid=false}
  return m;
 }
 function refusal(text){
  // Narrow explicit phrases, plus a wider conservative refusal signal. Unknown or negated phrases cannot authorize a change.
  const s=text.normalize("NFKC").toLowerCase().trim().replace(/[.!?]+$/g,"").trim();
  if(/^(?:unsubscribe|please unsubscribe me|please remove me from your mailing list|remove me from your mailing list|stop sending me (?:marketing )?emails|please stop sending me (?:marketing )?emails|הסרה|נא להסיר אותי מרשימת התפוצה|הסירו אותי מרשימת התפוצה|אל תשלחו לי יותר הודעות שיווקיות)$/.test(s))return "explicit";
  if(/unsubscribe|opt[\s-]?out|remove me|stop.{0,40}(?:email|mail|message)|do not.{0,30}(?:email|contact|send)|don't.{0,30}(?:email|contact|send)|הסרה|להסיר|הסירו|אל תשלחו|לא לשלוח|לא מעוניי[נ ן]/i.test(s))return "possible";
  return "none";
 }
 function order(a,b){return a.time-b.time||a.id.localeCompare(b.id)}
 function uniqueLeads(rows){const ids=new Set(),rs=new Set(),out=[];for(const r of rows){const x=Lead.record(r);ck(!ids.has(x.fields.LeadID)&&!rs.has(x.id),"DUPLICATE_LEAD_ID");ids.add(x.fields.LeadID);rs.add(x.id);out.push(x)}return out}
 function correlate(m,rows,all,c){
  if(!m.valid||m.own||m.recipient!==c.mailboxAddress||!m.authenticated)return null;
  const found=rows.filter(r=>r.fields.Email===m.sender);if(found.length!==1)return null;const r=found[0],f=r.fields;
  if(!f.EmailThreadID||f.EmailThreadID!==m.threadId||!m.inReplyTo||!m.references||!m.references.split(/\s+/).includes(m.inReplyTo))return null;
  const prior=all.filter(x=>x.valid&&x.own&&x.labels.includes("SENT")&&x.sender===c.mailboxAddress&&x.recipient===m.sender&&x.threadId===m.threadId&&x.internetId===m.inReplyTo&&order(x,m)<0);
  if(prior.length!==1||!f.LastContact||prior[0].time>Date.parse(f.LastContact)||m.time<Date.parse(f.Created))return null;
  return r;
 }
 function patch(m,row,classification,all){
  const f=row.fields,signal=refusal(m.text);
  let k=classification;if(signal==="explicit")k="unsubscribe";else if(signal==="possible"||k==="unsubscribe")return null;
  if(!["interested","not_interested","unsubscribe"].includes(k))return null;
  if(k!=="unsubscribe"&&(f.Status==="Unsubscribed"||f.Status==="Converted"||!["Contacted","Follow-up required","Interested","Not interested","No response"].includes(f.Status)))return null;
  const pointer=f.LastProcessedMessageID;let latest=null;
  if(pointer!==null){latest=all.find(x=>x.id===pointer&&x.sender===m.sender&&x.threadId===m.threadId&&x.valid&&x.authenticated);if(!latest&&k!=="unsubscribe")return null;if(latest&&order(m,latest)<0&&k!=="unsubscribe")return null}
  const p=k==="unsubscribe"?{Status:"Unsubscribed",MarketingConsent:false,NextFollowUp:null}:{Status:k==="interested"?"Interested":"Not interested",NextFollowUp:null};
  p.LastProcessedMessageID=pointer!==null&&(!latest||order(m,latest)<0)?pointer:m.id;return p;
 }
 function reset(s,stage){s.stage=stage;s.rows=[];s.offset=null;s.offsets=[];s.pageCount=0;return s}
 function page(s,r){const b=body(r);ck(Array.isArray(b.records)&&b.records.length<=100);s.rows.push(...b.records);s.pageCount++;ck(s.pageCount<=100&&s.rows.length<=10000);if(Object.hasOwn(b,"offset")){const x=b.offset;ck(typeof x==="string"&&x.length>0&&x.length<=4096&&!s.offsets.includes(x)&&s.pageCount<100);s.offsets.push(x);s.offset=x;return false}return true}
 function operation(s,id,kind,payload,d){s.op=id;s.token=d.uuid();ck(uuid(s.token)&&uuid(id)&&s.token!==id);s.kind=kind;s.fingerprint=hash(d,{schemaVersion:1,kind,principalScope:scope,payload});s.owned=false;s.frozen=false;return s}
 
 function next(s,d){s.reviewMode=false;s.owned=false;s.frozen=false;delete s.before;delete s.classification;delete s.effect;delete s.plan;delete s.rows;delete s.current;s.current=s.queue.shift();if(!s.current)return end(s,"completed");if(!s.current.valid||!s.current.authenticated||s.current.recipient!==s.cfg.mailboxAddress)return review(s,"UNVERIFIED_OR_UNSUPPORTED_MESSAGE",d);if(s.blocked.includes(s.current.sender)&&refusal(s.current.text)!=="explicit")return review(s,"EARLIER_UNRESOLVED_REPLY",d);operation(s,d.uuid(),"snapshot.read",{purpose:"lead.reply",eventId:s.current.id},d);s.stage="snap_acquire";return s}
 function review(s,reason,d){
  ck(s.current&&opaque(s.current.id)&&digest(s.current.evidenceDigest),"REVIEW_ORIGINAL_REQUIRED");
  s.reviewMode=true;s.reviewReason=reason;delete s.reviewTask;delete s.effect;delete s.plan;
  operation(s,d.eventId(s.cfg.mailboxId,"review:"+s.current.id),"task.escalate",{mailboxId:s.cfg.mailboxId,messageId:s.current.id,evidenceDigest:s.current.evidenceDigest},d);
  s.reviewTaskId="TASK-"+s.op;s.stage="acquire";return s;
 }
 function receiverAuthenticated(value,sender,c){
  // A deliberately restricted RFC8601 consumer. Unknown formats go to owner review.
  // The receiver must strip forged local Authentication-Results at ingress; a matching header name is never proof by itself.
  if(c.mailIngressTrustVerified!==true||typeof c.authservId!=="string"||!c.authservId||c.authservId.startsWith("REPLACE_WITH_")||typeof value!=="string"||value.length>2000)return false;
  const clean=value.replace(/\([^()]{0,600}\)/g," ");if(/[()\r\n]/.test(clean))return false;
  const parts=clean.split(";").map(x=>x.trim());if(parts.shift()!==c.authservId)return false;
  const results={};for(const item of parts){const m=item.match(/^([a-z][a-z0-9_-]*)=(pass|fail|softfail|neutral|none|temperror|permerror)(?:\s+(.*))?$/);if(!m||results[m[1]])return false;
   const props={};for(const token of (m[3]??"").split(/\s+/).filter(Boolean)){const q=token.match(/^([a-z]+\.[a-z]+)=([A-Za-z0-9@._+\/-]+)$/);if(!q||props[q[1]])return false;props[q[1]]=q[2].toLowerCase()}results[m[1]]={status:m[2],props};
  }
  const domain=sender.split("@")[1],dk=results.dkim,dm=results.dmarc,identity=dk?.props["header.i"],dkDomain=dk?.props["header.d"]??identity?.split("@").at(-1);
  return !!(dk?.status==="pass"&&dm?.status==="pass"&&dkDomain===domain&&dm.props["header.from"]===domain);
 }
 function taskUrl(s,id=null){return "https://api.airtable.com/v0/"+s.cfg.baseId+"/"+s.cfg.tasksId+(id?"/"+id:"")}
 function reviewDone(s,d){s.results.push({messageId:s.current.id,status:"review",reason:s.reviewReason,taskId:s.reviewTaskId});if(s.current.sender&&!s.blocked.includes(s.current.sender))s.blocked.push(s.current.sender);s.reviewMode=false;return next(s,d)}
 function reviewRecord(row){ck(obj(row)&&/^rec[A-Za-z0-9]{14}$/.test(row.id)&&typeof row.createdTime==="string"&&Number.isFinite(Date.parse(row.createdTime))&&obj(row.fields),"INVALID_REVIEW_TASK");const f=row.fields;ck(typeof f.TaskID==="string"&&/^TASK-[a-f0-9-]{36}$/.test(f.TaskID)&&["Open","In progress","Completed","Cancelled"].includes(f.Status),"INVALID_REVIEW_TASK");return row}
 function prepareReview(s,d){
  const rows=s.rows.map(reviewRecord),sameSource=rows.filter(x=>x.fields.SourceReference==="LEAD_REPLY:"+s.op),sameId=rows.filter(x=>x.fields.TaskID===s.reviewTaskId);
  ck(new Set(rows.map(x=>x.id)).size===rows.length&&new Set(rows.map(x=>x.fields.TaskID)).size===rows.length&&!sameSource.length&&!sameId.length,"REVIEW_TASK_COLLISION");
  s.reviewFields={TaskID:s.reviewTaskId,Title:"Review sales reply",Description:"Mailbox "+s.cfg.mailboxId+"\nMessage "+s.current.id+"\nReason "+s.reviewReason+"\nVerify sender and inspect the retained original before any lead action.",Priority:"Medium",Status:"Open",SourceReference:"LEAD_REPLY:"+s.op};
  s.effect={kind:"task.escalate",table:"Tasks",fields:copy(s.reviewFields),originalMessage:copy(s.current.original)};
  s.plan=[{step:"TASK",ref:s.reviewTaskId,digest:hash(d,s.effect)}];delete s.rows;s.stage="review_freeze";return s;
 }
 function cmd(s,command,other){return {route:0,call:{command,operationId:s.op,executionToken:s.token,...other}}}
 function dispatch(s){
  const t=s.stage,c=s.cfg;
  if(t==="done")return {route:5,call:s.result};
  if(["profile_before","profile_after","final_profile"].includes(t))return {route:3,call:profileCall()};
  if(t==="list")return {route:3,call:listCall(s.cursor)};
  if(t==="get")return {route:3,call:messageCall(s.ids[s.index].id)};
  if(t==="event_recheck")return {route:3,call:messageCall(s.current.id)};
  if(t==="snap_acquire"||t==="acquire")return cmd(s,"acquire",{kind:s.kind,principalScope:scope,fingerprint:s.fingerprint});
  if(t==="snap_freeze")return cmd(s,"freeze_plan",{plan:[]});
  if(t==="freeze")return cmd(s,"freeze_plan",{plan:s.plan});
  if(t==="snap_finish")return cmd(s,"finish",{outcome:"succeeded",resultRef:null,errorCode:null});
  if(t==="finish")return cmd(s,"finish",{outcome:"succeeded",resultRef:s.before.fields.LeadID,errorCode:null});
  if(t==="review_finish")return cmd(s,"finish",{outcome:"succeeded",resultRef:s.reviewTaskId,errorCode:null});
  if(t==="review_freeze")return cmd(s,"freeze_plan",{plan:s.plan});
  if(t==="review_intent"||t==="review_confirm")return cmd(s,"progress",{action:t==="review_intent"?"intent":"confirmed",...s.plan[0],evidence:t==="review_intent"?null:s.reviewRow.id});
  if(t==="review_read")return {route:1,call:get(taskUrl(s),{pageSize:100,returnFieldsByFieldId:false,...(s.offset?{offset:s.offset}:{})})};
  if(t==="review_write")return {route:7,call:{method:"POST",url:taskUrl(s),body:{fields:s.reviewFields,typecast:false}}};
  if(t==="review_get")return {route:1,call:get(taskUrl(s,s.reviewRow.id),{returnFieldsByFieldId:false})};
  if(t==="reject"||t==="snap_reject")return cmd(s,"finish",{outcome:"rejected",resultRef:null,errorCode:"REPLY_REVIEW_REQUIRED"});
  if(t==="hold")return cmd(s,"progress",{action:"hold",step:null,ref:null,digest:null,evidence:null});
  if(t==="intent"||t==="confirm")return cmd(s,"progress",{action:t==="intent"?"intent":"confirmed",...s.plan[0],evidence:t==="intent"?null:s.before.id});
  if(t==="snap_read"||t==="read")return {route:1,call:get(table(c),{pageSize:100,returnFieldsByFieldId:false,...(s.offset===null?{}:{offset:s.offset})})};
  if(t==="model")return {route:4,call:{text:s.current.text}};
  if(t==="write")return {route:2,call:{method:"PATCH",url:table(c)+"/"+s.before.id,body:{fields:s.effect.patch,typecast:false}}};
  if(t==="readback")return {route:1,call:get(table(c)+"/"+s.before.id,{returnFieldsByFieldId:false})};
  throw Error("UNKNOWN_STAGE")
 }
 function acquireEvent(s,d){operation(s,d.eventId(s.cfg.mailboxId,s.current.id),"lead.reply",{mailboxId:s.cfg.mailboxId,messageId:s.current.id,evidenceDigest:s.current.evidenceDigest},d);s.stage="acquire";return s}
 function apply(old,sent,r,d){
  const s=copy(old);
  try{
   if(!same(sent,dispatch(s)))return end(s,"outcome_unknown");
   switch(s.stage){
    case "profile_before":s.profile=profile(r,s.cfg);s.stage="list";return s;
    case "list":{const b=body(r),rows=b.messages??[];ck(Array.isArray(rows)&&rows.length<=100&&s.pages<5);s.pages++;for(const x of rows){ck(obj(x)&&opaque(x.id)&&opaque(x.threadId)&&!s.ids.some(y=>y.id===x.id));s.ids.push({id:x.id,threadId:x.threadId})}if(Object.hasOwn(b,"nextPageToken")){const v=b.nextPageToken;ck(typeof v==="string"&&v.length>0&&v.length<=4096&&!s.cursors.includes(v)&&s.pages<5);s.cursors.push(v);s.cursor=v;return s}ck(s.ids.length===s.profile.count);s.stage=s.ids.length?"get":"profile_after";return s}
    case "get":s.messages.push(message(body(r),s.ids[s.index],s.cfg,d));s.index++;if(s.index===s.ids.length)s.stage="profile_after";return s;
    case "profile_after":ck(same(profile(r,s.cfg),s.profile)&&s.messages.length===s.profile.count,"MAILBOX_CHANGED");s.queue=s.messages.filter(x=>!x.own&&!x.labels.includes("SENT")&&!x.labels.includes("DRAFT")&&x.time>=s.cfg.projectStartMs).sort(order);return next(s,d);
    case "snap_acquire":case "acquire":{
     ck(exact(r,["status","result"]));
     if(r.status==="acquired"){s.owned=true;ck(exact(r.result,["status","effectiveAt"])&&r.result.status==="acquired"&&Number.isFinite(Date.parse(r.result.effectiveAt)));if(s.stage==="snap_acquire"){s.stage="snap_freeze";return s}return reset(s,s.reviewMode?"review_read":"read")}
     if(s.stage==="acquire"&&r.status==="succeeded"&&r.result?.status==="succeeded"&&r.result.resultRef===(s.reviewMode?s.reviewTaskId:s.before.fields.LeadID)&&r.result.errorCode===null){if(s.reviewMode)return reviewDone(s,d);s.results.push({messageId:s.current.id,status:"already_completed"});return next(s,d)}
     if(s.stage==="acquire"&&r.status==="rejected"&&r.result?.status==="rejected")return s.reviewMode?end(s,"review_reconciliation_required"):review(s,"PREVIOUS_REJECTION",d);
     return end(s,["busy","running","conflict","recovery_required"].includes(r.status)&&r.result?.status===r.status?r.status:"outcome_unknown");
    }
    case "review_read":if(!page(s,r))return s;return prepareReview(s,d);
    case "review_freeze":ck(shape(r,"frozen"));s.frozen=true;s.stage="review_intent";return s;
    case "review_intent":ck(shape(r,"recorded"));s.stage="review_write";return s;
    case "review_write":case "review_get":{const row=reviewRecord(body(r)),actual=copy(row.fields);delete actual.Created;ck(same(actual,s.reviewFields),"REVIEW_READBACK_MISMATCH");if(s.stage==="review_get")ck(row.id===s.reviewRow.id&&row.createdTime===s.reviewRow.createdTime,"REVIEW_IDENTITY_CHANGED");s.reviewRow=row;s.stage=s.stage==="review_write"?"review_get":"review_confirm";return s;}
    case "review_confirm":ck(shape(r,"recorded"));s.stage="review_finish";return s;
    case "review_finish":ck(shape(r,"succeeded"));return reviewDone(s,d);
    case "snap_freeze":ck(shape(r,"frozen"));s.frozen=true;return reset(s,"snap_read");
    case "snap_read":case "read":{
     if(!page(s,r))return s;const rows=uniqueLeads(s.rows);delete s.rows;const lead=correlate(s.current,rows,s.messages,s.cfg);
     if(s.stage==="snap_read"){s.before=lead;s.stage="snap_finish";return s}
     ck(lead&&same(lead,s.before),"LEAD_CHANGED");s.effect={kind:"lead.reply",eventId:s.current.id,evidenceDigest:s.current.evidenceDigest,leadId:lead.fields.LeadID,before:lead.fields,originalMessage:copy(s.current.original),patch:patch(s.current,lead,s.classification,s.messages)};ck(s.effect.patch!==null,"REPLY_REVIEW_REQUIRED");s.stage="event_recheck";return s;
    }
    case "snap_finish":ck(shape(r,"succeeded"));if(!s.before)return review(s,"AMBIGUOUS_OR_UNKNOWN_THREAD",d);if(refusal(s.current.text)==="possible")return review(s,"POSSIBLE_REFUSAL",d);if(refusal(s.current.text)==="explicit"){s.classification="unsubscribe";return acquireEvent(s,d)}s.stage="model";return s;
    case "model":{let p;try{ck(obj(r)&&Object.keys(r).length===1&&(Object.hasOwn(r,"text")||Object.hasOwn(r,"output")));p=r.text??r.output;if(typeof p==="string"){ck(p.length<=1000);p=JSON.parse(p)}ck(exact(p,["classification"])&&["interested","not_interested","unsubscribe","review"].includes(p.classification));if(p.classification==="review"||p.classification==="unsubscribe")return review(s,"CLASSIFIER_REQUIRES_REVIEW",d)}catch{return review(s,"MODEL_INVALID",d)}s.classification=p.classification;return acquireEvent(s,d)}
    case "event_recheck":{const m=message(body(r),{id:s.current.id,threadId:s.current.threadId},s.cfg,d);ck(m.valid&&same(m,s.current),"EVENT_CHANGED");s.stage="final_profile";return s}
    case "final_profile":ck(same(profile(r,s.cfg),s.profile),"MAILBOX_CHANGED");s.plan=[{step:"LEAD_STATE",ref:s.before.fields.LeadID,digest:hash(d,s.effect)}];s.stage="freeze";return s;
    case "freeze":ck(shape(r,"frozen"));s.frozen=true;s.stage="intent";return s;
    case "intent":ck(shape(r,"recorded"));s.stage="write";return s;
    case "write":case "readback":{const row=Lead.record(body(r));ck(row.id===s.before.id&&row.createdTime===s.before.createdTime&&same(row.fields,{...s.before.fields,...s.effect.patch}),"LEAD_READBACK_MISMATCH");s.stage=s.stage==="write"?"readback":"confirm";return s}
    case "confirm":ck(shape(r,"recorded"));s.stage="finish";return s;
    case "finish":ck(shape(r,"succeeded"));s.results.push({messageId:s.current.id,status:"confirmed",classification:s.classification});return next(s,d);
    case "reject":return shape(r,"rejected")?review(s,"PRE_EFFECT_VALIDATION_FAILED",d):end(s,"outcome_unknown");
    case "snap_reject":return end(s,shape(r,"rejected")?"snapshot_unavailable":"outcome_unknown");
    case "hold":return end(s,shape(r,"recovery_required")?"recovery_required":"outcome_unknown");
    default:throw Error("UNKNOWN_STAGE");
   }
  }catch{
   if(!s.owned||["snap_finish","finish","review_finish","reject","snap_reject","hold"].includes(s.stage))return end(s,"outcome_unknown");
   if(["snap_freeze","freeze","review_freeze"].includes(s.stage)||s.kind!=="snapshot.read"&&s.frozen){s.stage="hold";return s}
   s.stage=s.kind==="snapshot.read"?"snap_reject":"reject";return s;
  }
 }
 return {begin,dispatch,apply,canonical};
})(Lead);
