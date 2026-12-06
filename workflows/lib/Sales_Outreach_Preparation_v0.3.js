function normalizeLeadEmail(v){
  if(typeof v!=="string")throw Error("INVALID_EMAIL");
  const s=v.trim().toLowerCase();
  if(s.length>254||!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(s)||s.split("@")[0].length>64||s.split("@")[0].split(".").some(x=>!x)||s.split("@")[1].split(".").some(x=>x.startsWith("-")||x.endsWith("-")||x.length>63))throw Error("INVALID_EMAIL");
  return s;
}

function selectUniqueLead(records,email){
  if(!Array.isArray(records))throw Error("INCOMPLETE_LOOKUP");
  const key=normalizeLeadEmail(email);
  const matches=records.filter(r=>normalizeLeadEmail(r.Email)===key);
  if(matches.length>1)throw Error("AMBIGUOUS_LEAD");
  return matches[0]??null;
}

function consentValid(lead,nowMs){
  return Number.isSafeInteger(nowMs)&&lead.MarketingConsent===true&&typeof lead.ConsentSource==="string"&&lead.ConsentSource.trim().length>0&&typeof lead.ConsentDate==="string"&&Number.isFinite(Date.parse(lead.ConsentDate))&&Date.parse(lead.ConsentDate)<=nowMs&&lead.Status!=="Unsubscribed";
}

function salesEligibility(lead,nowMs,mailboxReview){
  if(!consentValid(lead,nowMs)||![0,1].includes(lead.FollowUpCount)||mailboxReview!=="clear")return "none";
  if(lead.Status==="New"&&lead.FollowUpCount===0&&!lead.LastContact&&!lead.EmailThreadID)return "initial";
  if(!["Contacted","Follow-up required"].includes(lead.Status)||lead.FollowUpCount!==0||typeof lead.EmailThreadID!=="string"||!lead.EmailThreadID)return "none";
  const last=Date.parse(lead.LastContact), due=Date.parse(lead.NextFollowUp);
  return Number.isFinite(last)&&Number.isFinite(due)&&due>=last+259200000&&nowMs>=due?"followup":"none";
}


const Sales=(function salesPreparation(normalizeLeadEmail,salesEligibility){
 const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
 const ck=(b,m="INVALID_INPUT")=>{if(!b)throw Error(m)};
 const txt=(v,max)=>{ck(typeof v==="string"&&v.trim().length>0&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v));return v.trim()};
 const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[45][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
 const leadId=v=>typeof v==="string"&&v.startsWith("LEAD-")&&uid(v.slice(5));
 const iso=v=>typeof v==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v)&&Number.isFinite(Date.parse(v));
 const opaque=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,200}$/.test(v);
 const mid=v=>typeof v==="string"&&/^<[A-Za-z0-9._+-]{1,150}@[A-Za-z0-9.-]{1,100}>$/.test(v);
 const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
 const productId=v=>["PRD-001","PRD-002","PRD-003"].includes(v);
 function canonical(x){if(x===null||typeof x==="string"||typeof x==="boolean"||Number.isSafeInteger(x))return JSON.stringify(x);if(Array.isArray(x))return "["+x.map(canonical).join(",")+"]";ck(x&&typeof x==="object");return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}"}
 const eq=(a,b)=>canonical(a)===canonical(b);
 const hash=(d,x)=>{let h=d.sha256(canonical(x));ck(digest(h),"INVALID_DIGEST");return h};
 // This is an offline pure preparation component, not a permission or transport layer.
 // Caller must supply lock-owned current lead and complete, correlated mailbox evidence.
 function leadState(l){
  ck(exact(l,["LeadID","Name","Email","Status","MarketingConsent","ConsentDate","ConsentSource","FollowUpCount","LastContact","NextFollowUp","EmailThreadID","ProductInterest"]));
  ck(leadId(l.LeadID)&&typeof l.MarketingConsent==="boolean"&&[0,1].includes(l.FollowUpCount));
  ck(["New","Contacted","Interested","Converted","Follow-up required","Not interested","No response","Unsubscribed"].includes(l.Status));
  for(const k of ["ConsentDate","LastContact","NextFollowUp"])ck(l[k]===null||iso(l[k]));
  ck(l.ConsentSource===null||txt(l.ConsentSource,500));
  ck(l.EmailThreadID===null||opaque(l.EmailThreadID));
  ck(Array.isArray(l.ProductInterest)&&l.ProductInterest.length<=3&&new Set(l.ProductInterest).size===l.ProductInterest.length&&l.ProductInterest.every(productId));
  return {...l,Name:txt(l.Name,200),Email:normalizeLeadEmail(l.Email),ProductInterest:[...l.ProductInterest].sort()};
 }
 function checkMailbox(m,lead,now,mode,cfg){
  ck(exact(m,["leadId","recipient","mailboxId","checkedAt","complete","disposition","prior"]),"BAD_MAILBOX_EVIDENCE");
  ck(m.leadId===lead.LeadID&&m.recipient===lead.Email&&m.mailboxId===cfg.mailboxId&&m.complete===true&&m.disposition==="clear"&&iso(m.checkedAt),"MAILBOX_NOT_CLEAR");
  const age=now-Date.parse(m.checkedAt);
  ck(age>=0&&age<=30000,"MAILBOX_EVIDENCE_STALE"); // proposed 30s final-check freshness; not a proof of no subsequent arrival
  if(mode==="initial"){ck(m.prior===null,"UNEXPECTED_PRIOR_MESSAGE");return null}
  const p=m.prior;
  ck(exact(p,["threadId","messageId","internetMessageId","subject","recipient","sentAt","sender"])&&opaque(p.threadId)&&opaque(p.messageId)&&mid(p.internetMessageId)&&p.threadId===lead.EmailThreadID&&p.recipient===lead.Email&&p.sender===cfg.sender&&p.sentAt===lead.LastContact,"PRIOR_MESSAGE_MISMATCH");
  txt(p.subject,200);return p;
 }
 function catalog(rows){
  ck(Array.isArray(rows)&&rows.length>0&&rows.length<=3);
  const map=new Map();
  for(const row of rows){
   ck(exact(row,["id","name","description","active"])&&productId(row.id)&&!map.has(row.id)&&row.active===true);
   map.set(row.id,{id:row.id,name:txt(row.name,100),description:txt(row.description,300),active:true});
  }return map;
 }
 function approvedDraft(plan,language,lead,rows){
  ck(exact(plan,["action","language","refs"])&&plan.action==="draft"&&plan.language===language&&["en","he"].includes(language)&&Array.isArray(plan.refs)&&plan.refs.length>=1&&plan.refs.length<=3&&new Set(plan.refs).size===plan.refs.length,"REVIEW_REQUIRED");
  const map=catalog(rows);
  ck(plan.refs.every(x=>map.has(x)&&lead.ProductInterest.includes(x)),"UNSUPPORTED_PRODUCT_EVIDENCE");
  return plan.refs.map(x=>map.get(x));
 }
 function validateConfig(cfg){
  ck(exact(cfg,["mailboxId","sender","businessName","postalAddress","replyAddress","messageIdDomain","syntheticOnly"]));
  ck(cfg.syntheticOnly===true&&opaque(cfg.mailboxId));
  for(const k of ["sender","replyAddress"])ck(normalizeLeadEmail(cfg[k])===cfg[k]&&cfg[k].endsWith(".invalid"),"SYNTHETIC_ADDRESS_REQUIRED");
  ck(typeof cfg.messageIdDomain==="string"&&/^[a-z0-9.-]+\.invalid$/.test(cfg.messageIdDomain));
  txt(cfg.businessName,150);txt(cfg.postalAddress,250);
 }
 function prepare(input,dep){
  ck(exact(input,["operationId","mode","draftLead","currentLead","draftCatalog","currentCatalog","language","plan","mailbox","now","config"]));
  const {operationId,mode,language,plan,mailbox,now,config:cfg}=input;
  ck(uid(operationId)&&["initial","followup"].includes(mode)&&Number.isSafeInteger(now));
  validateConfig(cfg);
  const l=leadState(input.currentLead),draft=leadState(input.draftLead);
  ck(l.Email.endsWith(".invalid"),"SYNTHETIC_ADDRESS_REQUIRED");
  ck(eq(l,draft),"LEAD_CHANGED");
  ck(eq([...catalog(input.draftCatalog).values()].sort((a,b)=>a.id.localeCompare(b.id)),[...catalog(input.currentCatalog).values()].sort((a,b)=>a.id.localeCompare(b.id))),"CATALOG_CHANGED");
  ck(salesEligibility(l,now,"clear")===mode,"INELIGIBLE");
  // Initial and follow-up explicitly require nonempty approved source; no inferred consent.
  ck(l.ConsentSource!==null&&l.ConsentSource.trim()!==""&&l.ConsentDate!==null,"CONSENT_REQUIRED");
  const prior=checkMailbox(mailbox,l,now,mode,cfg);
  const chosen=approvedDraft(plan,language,l,input.currentCatalog);
  const firstName=txt(l.Name,200).split(/\s+/)[0];
  const english=language==="en", label=english?"Advertisement":"פרסומת";
  const subject=prior?prior.subject:(english?"Advertisement: Computer accessories":"פרסומת: אביזרי מחשב");
  ck(subject.startsWith(label+":"),"ADVERTISING_SUBJECT_REQUIRED");
  const body=[
   english?`Hello ${firstName},`:`שלום ${firstName},`,
   mode==="initial"?(english?"Based on your recorded interests, these products may be relevant:":"בהתאם לתחומי העניין שנרשמו, המוצרים הבאים עשויים להתאים:"):(english?"Following up once on our earlier message:":"זוהי פנייה אחת נוספת בעקבות ההודעה הקודמת:"),
   ...chosen.map(p=>`${p.name}: ${p.description}`),
   english?"Reply if you would like more information.":"אפשר להשיב להודעה לקבלת מידע נוסף.",
   `${cfg.businessName}\n${cfg.postalAddress}\n${cfg.replyAddress}`,
   english?`To stop marketing emails, reply to ${cfg.replyAddress} with UNSUBSCRIBE.`:`להפסקת הודעות שיווקיות, השיבו לכתובת ${cfg.replyAddress} עם המילה הסרה.`
  ].join("\n\n");
  const messageId=`<${operationId}@${cfg.messageIdDomain}>`;
  const message={sender:cfg.sender,recipient:l.Email,replyTo:cfg.replyAddress,subject,body,messageId,threadId:prior?.threadId??null,inReplyTo:prior?.internetMessageId??null,references:prior?.internetMessageId??null};
  const sendStep=mode==="initial"?"SEND_INITIAL":"SEND_FOLLOWUP";
  const sendEffect={kind:"gmail.send",leadId:l.LeadID,mode,message,mailboxId:cfg.mailboxId};
  const sendDigest=hash(dep,sendEffect);
  // Dynamic provider fields are semantic references to the confirmed prior step, not invented provider IDs.
  // Requires persistent original effect storage and trusted proof retrieval before enablement.
  const transition={kind:"lead.transition",leadId:l.LeadID,priorState:l,sendStep,sendDigest,mode,status:mode==="initial"?"Contacted":"Follow-up required",count:mode==="initial"?0:1,nextFollowUpRule:mode==="initial"?"verifiedInternalDate+72h":null,threadRule:"verifiedSendThread",lastContactRule:"verifiedInternalDate"};
  const transitionDigest=hash(dep,transition);
  return {operationId,leadId:l.LeadID,mode,sendEffect,transition,plan:[{step:sendStep,ref:messageId.slice(1,-1).replace("@",":"),digest:sendDigest},{step:"LEAD_STATE",ref:l.LeadID,digest:transitionDigest}],canExecute:false};
 }
 // Verify normalized readback evidence. Raw MIME parsing, authenticated account, provider proof and journal lookup belong to trusted caller.
 function confirmedTransition(prepared,evidence,dep){
  ck(exact(evidence,["operationId","sendDigest","messageId","threadId","internalDate","sender","recipient","replyTo","subject","body","internetMessageId","inReplyTo","references","sentLabel"]));
  const p=prepared.sendEffect.message,t=prepared.transition;
  ck(evidence.operationId===prepared.operationId&&hash(dep,prepared.sendEffect)===t.sendDigest&&evidence.sendDigest===t.sendDigest,"ORIGINAL_EFFECT_MISMATCH");
  ck(hash(dep,t)===prepared.plan[1].digest&&opaque(evidence.messageId)&&opaque(evidence.threadId)&&evidence.sentLabel===true&&Number.isSafeInteger(evidence.internalDate)&&evidence.internalDate>=0,"UNVERIFIED_SEND");
  ck(evidence.sender===p.sender&&evidence.recipient===p.recipient&&evidence.replyTo===p.replyTo&&evidence.subject===p.subject&&evidence.body===p.body&&evidence.internetMessageId===p.messageId&&evidence.inReplyTo===p.inReplyTo&&evidence.references===p.references,"SEND_CONTENT_MISMATCH");
  if(p.threadId!==null)ck(evidence.threadId===p.threadId,"THREAD_MISMATCH");
  ck(evidence.internalDate>=Date.parse(t.priorState.ConsentDate)&&(!t.priorState.LastContact||evidence.internalDate>=Date.parse(t.priorState.LastContact)),"INVALID_SEND_TIME");
  const last=new Date(evidence.internalDate).toISOString(),next=t.mode==="initial"?new Date(evidence.internalDate+259200000).toISOString():null;
  return {LeadID:t.leadId,Status:t.status,FollowUpCount:t.count,LastContact:last,NextFollowUp:next,EmailThreadID:evidence.threadId};
 }
 return {prepare,confirmedTransition,canonical,leadState};
})(normalizeLeadEmail,salesEligibility);

const Delivery=(function nativeDelivery(Sales,normalizeLeadEmail){
 const check=(x,m="INVALID_DELIVERY_EVIDENCE")=>{if(!x)throw Error(m)};
 const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 const same=(x,y)=>Sales.canonical(x)===Sales.canonical(y);
 const opaque=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,200}$/.test(x);
 const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[45][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
 const digest=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
 const msgId=x=>typeof x==="string"&&/^<[A-Za-z0-9._+-]{1,150}@[A-Za-z0-9.-]{1,100}>$/.test(x);
 const iso=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(x)&&Number.isFinite(Date.parse(x));
 const response=x=>{check(obj(x)&&x.statusCode===200&&obj(x.body)&&!Object.hasOwn(x.body,"error"),"PROVIDER_READ_FAILED");return x.body};
 const timestamp=x=>{check(typeof x==="string"&&/^[0-9]{1,16}$/.test(x)&&Number.isSafeInteger(Number(x))&&Number(x)>=0&&Number.isFinite(new Date(Number(x)).valueOf()),"BAD_PROVIDER_TIME");return Number(x)};
 const strictHeader=x=>{check(typeof x==="string"&&x.length>0&&x.length<=500&&!/[\u0000-\u001f\u007f]/.test(x),"BAD_HEADER");return x};
 const syntheticAddress=x=>{check(normalizeLeadEmail(x)===x&&x.endsWith(".invalid"),"SYNTHETIC_ADDRESS_REQUIRED");return x};
 function operationId(leadId,mode,crypto,BufferType){
  check(typeof leadId==="string"&&leadId.startsWith("LEAD-")&&uuid(leadId.slice(5))&&["initial","followup"].includes(mode),"BAD_OPERATION_IDENTITY");
  // Project-specific, fixed namespace. No per-run clock or random value in the operation name.
  const ns=BufferType.from("6dbe3b729cd54fa6a7e1116201a6ca2d","hex");
  const b=crypto.createHash("sha1").update(ns).update(Sales.canonical(["WF-SAL-02",leadId,mode]),"utf8").digest().subarray(0,16);
  b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;
  const h=b.toString("hex");return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join("-");
 }
 function sha256(crypto){return s=>crypto.createHash("sha256").update(s,"utf8").digest("hex")}
 function assertPlan(prepared,plan,dep){
  check(obj(prepared)&&uuid(prepared.operationId)&&Array.isArray(plan)&&plan.length===2&&same(plan,prepared.plan),"FROZEN_PLAN_MISMATCH");
  const s=prepared.sendEffect,t=prepared.transition;
  check(obj(s)&&obj(t)&&s.leadId===prepared.leadId&&t.leadId===prepared.leadId&&s.mode===prepared.mode&&t.mode===prepared.mode&&["initial","followup"].includes(prepared.mode),"INVALID_ORIGINAL_EFFECT");
  const step=prepared.mode==="initial"?"SEND_INITIAL":"SEND_FOLLOWUP";
  const h=dep.sha256(Sales.canonical(s));
  check(digest(h)&&plan[0].step===step&&t.sendStep===step&&t.sendDigest===h&&plan[0].digest===h&&msgId(s.message.messageId)&&plan[0].ref===s.message.messageId.slice(1,-1).replace("@",":"),"SEND_DIGEST_MISMATCH");
  check(plan[1].step==="LEAD_STATE"&&plan[1].ref===prepared.leadId&&plan[1].digest===dep.sha256(Sales.canonical(t)),"TRANSITION_DIGEST_MISMATCH");
  return true;
 }
 function sealOriginal(prepared,dep){
  assertPlan(prepared,prepared.plan,dep);
  const content=Sales.canonical({schemaVersion:1,prepared});
  return {content,sha256:dep.sha256(content)};
 }
 function recoverOriginal(content,expectedSha256,plan,dep){
  check(typeof content==="string"&&content.length>0&&content.length<=100000&&digest(expectedSha256)&&dep.sha256(content)===expectedSha256,"ORIGINAL_CONTENT_MISMATCH");
  const x=JSON.parse(content);check(exact(x,["schemaVersion","prepared"])&&x.schemaVersion===1&&Sales.canonical(x)===content,"ORIGINAL_FORMAT_MISMATCH");
  assertPlan(x.prepared,plan,dep);return x.prepared;
 }
 function encodeSubject(s,B){
  strictHeader(s);check(s.length<=200,"SUBJECT_TOO_LONG");
  if(/^[\x20-\x7e]+$/.test(s))return s;
  const parts=[];let buf="";
  for(const c of s){if(B.byteLength(buf+c,"utf8")>42){parts.push(buf);buf=""}buf+=c}if(buf)parts.push(buf);
  return parts.map(x=>"=?UTF-8?B?"+B.from(x,"utf8").toString("base64")+"?=").join("\r\n ");
 }
 function decodeSubject(s,B){
  if(!s.includes("=?"))return strictHeader(s);
  check(/^(?:=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=)(?: +(?:=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=))*$/i.test(s),"UNSUPPORTED_SUBJECT_ENCODING");
  return strictHeader(s.split(/ +/).map(w=>{const v=w.match(/^=\?UTF-8\?B\?([A-Za-z0-9+/=]+)\?=$/i)[1],b=B.from(v,"base64");check(b.toString("base64")===v,"BAD_ENCODED_WORD");const t=b.toString("utf8");check(B.from(t,"utf8").equals(b),"BAD_UTF8");return t}).join(""));
 }
 function mime(prepared,plan,dep,B){
  assertPlan(prepared,plan,dep);const m=prepared.sendEffect.message;
  check(exact(m,["sender","recipient","replyTo","subject","body","messageId","threadId","inReplyTo","references"]),"INVALID_MIME_FIELDS");
  for(const k of ["sender","recipient","replyTo"])syntheticAddress(m[k]);
  check(msgId(m.messageId)&&typeof m.body==="string"&&m.body.length>0&&m.body.length<=12000&&!/\r|\u0000/.test(m.body),"INVALID_MIME_BODY");
  const h=["From: "+m.sender,"To: "+m.recipient,"Reply-To: "+m.replyTo,"Subject: "+encodeSubject(m.subject,B),"Message-ID: "+m.messageId];
  if(m.threadId!==null){check(opaque(m.threadId)&&msgId(m.inReplyTo)&&msgId(m.references),"INVALID_THREAD");h.push("In-Reply-To: "+m.inReplyTo,"References: "+m.references)}else check(m.inReplyTo===null&&m.references===null,"INVALID_THREAD");
  h.push("MIME-Version: 1.0","Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64");
  const body=B.from(m.body.replace(/\n/g,"\r\n"),"utf8").toString("base64").match(/.{1,76}/g).join("\r\n");
  const raw=B.from(h.join("\r\n")+"\r\n\r\n"+body+"\r\n","utf8").toString("base64url");
  return {raw,...(m.threadId===null?{}:{threadId:m.threadId})};
 }
 function parseRaw(raw,B){
  check(typeof raw==="string"&&raw.length>0&&raw.length<=150000&&/^[A-Za-z0-9_-]+={0,2}$/.test(raw),"BAD_RAW_MESSAGE");
  const bytes=B.from(raw,"base64url");check(bytes.toString("base64url")===raw.replace(/=+$/,""),"BAD_RAW_ENCODING");
  const s=bytes.toString("utf8");check(B.from(s,"utf8").equals(bytes),"BAD_MESSAGE_UTF8");
  const cut=s.indexOf("\r\n\r\n");check(cut>0&&cut<=32000,"BAD_MIME_SEPARATOR");
  const lines=s.slice(0,cut).replace(/\r\n[ \t]+/g," ").split("\r\n"),headers=new Map();
  for(const line of lines){const m=line.match(/^([!-9;-~]+):[ \t]*(.*)$/);check(m&&!/[\u0000-\u001f\u007f]/.test(m[2]),"BAD_MIME_HEADER");const key=m[1].toLowerCase();if(!headers.has(key))headers.set(key,[]);headers.get(key).push(m[2].trim())}
  const get=(name,optional=false)=>{const a=headers.get(name);if(optional&&!a)return null;check(a?.length===1,"MISSING_OR_DUPLICATE_"+name);return a[0]};
  check(/^text\/plain\s*;\s*charset\s*=\s*"?utf-8"?$/i.test(get("content-type"))&&get("content-transfer-encoding").toLowerCase()==="base64","UNSUPPORTED_MIME");
  check(!headers.has("bcc")&&!headers.has("cc"),"UNEXPECTED_RECIPIENT_HEADER");
  const compact=s.slice(cut+4).replace(/\r\n/g,"");check(/^[A-Za-z0-9+/]+={0,2}$/.test(compact),"BAD_BODY_ENCODING");
  const bb=B.from(compact,"base64");check(bb.toString("base64")===compact,"BAD_BODY_ENCODING");
  const body=bb.toString("utf8");check(B.from(body,"utf8").equals(bb),"BAD_BODY_UTF8");
  return {sender:get("from"),recipient:get("to"),replyTo:get("reply-to"),subject:decodeSubject(get("subject"),B),body:body.replace(/\r\n/g,"\n"),internetMessageId:get("message-id"),inReplyTo:get("in-reply-to",true),references:get("references",true)};
 }
 function verifiedSend(prepared,plan,sendResponse,getResponse,dep,B){
  assertPlan(prepared,plan,dep);
  const sent=response(sendResponse),read=response(getResponse);
  check(opaque(sent.id)&&opaque(sent.threadId)&&read.id===sent.id&&read.threadId===sent.threadId&&Array.isArray(read.labelIds)&&read.labelIds.every(x=>typeof x==="string")&&read.labelIds.includes("SENT"),"UNVERIFIED_SEND_RESPONSE");
  const parsed=parseRaw(read.raw,B);
  const evidence={operationId:prepared.operationId,sendDigest:plan[0].digest,messageId:read.id,threadId:read.threadId,internalDate:timestamp(read.internalDate),...parsed,sentLabel:true};
  const transition=Sales.confirmedTransition(prepared,evidence,dep);
  return {evidence,transition};
 }
 // Produce a clear-mailbox assertion only from correlated, complete provider results.
 // The workflow, not model output or a client, must construct these records.
 const gmail="https://gmail.googleapis.com/gmail/v1/users/me";
 const profileCall=()=>({method:"GET",url: gmail+"/profile",query:{}});
 const listCall=(token=null)=>{check(token===null||typeof token==="string"&&token.length>0&&token.length<=4096,"BAD_PAGE_TOKEN");return {method:"GET",url:gmail+"/messages",query:{maxResults:100,includeSpamTrash:true,...(token===null?{}:{pageToken:token})}}};
 const metadataCall=id=>{check(opaque(id),"BAD_MESSAGE_ID");return {method:"GET",url:gmail+"/messages/"+id,query:{format:"metadata"}}};
 const rawCall=id=>{check(opaque(id),"BAD_MESSAGE_ID");return {method:"GET",url:gmail+"/messages/"+id,query:{format:"raw"}}};
 function transportResult(item,expected){check(exact(item,["request","response"])&&same(item.request,expected),"PROVIDER_REQUEST_MISMATCH");return response(item.response)}
 function metadata(m){
  check(opaque(m.id)&&opaque(m.threadId)&&Array.isArray(m.labelIds)&&m.labelIds.every(x=>typeof x==="string")&&obj(m.payload)&&Array.isArray(m.payload.headers),"BAD_MESSAGE_METADATA");
  const hs=new Map();
  for(const h of m.payload.headers){check(obj(h)&&typeof h.name==="string"&&typeof h.value==="string","BAD_METADATA_HEADER");const n=h.name.toLowerCase();if(!hs.has(n))hs.set(n,[]);hs.get(n).push(h.value)}
  const get=(n,optional=false)=>{const a=hs.get(n);if(optional&&!a)return null;check(a?.length===1,"AMBIGUOUS_HEADER");return strictHeader(a[0])};
  const address=x=>{const v=x.match(/^(?:[^<>,]+ )?<([^<>,]+)>$/);return normalizeLeadEmail(v?v[1]:x)};
  // Multiple recipients or unparseable addresses require review in the dedicated synthetic mailbox.
  const sender=address(get("from")),recipient=address(get("to")),replyTo=get("reply-to",true);
  const cc=get("cc",true),bcc=get("bcc",true);check(cc===null&&bcc===null,"AMBIGUOUS_RECIPIENT");
  return {id:m.id,threadId:m.threadId,sender,recipient,replyTo:replyTo===null?null:address(replyTo),subject:get("subject"),internetMessageId:get("message-id"),sent:m.labelIds.includes("SENT"),internalDate:timestamp(m.internalDate)};
 }
 function verifyMailbox(lead,cfg,mode,scan,now){
  const l=Sales.leadState(lead);syntheticAddress(l.Email);syntheticAddress(cfg.sender);
  check(["initial","followup"].includes(mode)&&Number.isSafeInteger(now)&&exact(scan,["before","pages","messages","after","checkedAt"]),"BAD_MAILBOX_SCAN");
  const b=transportResult(scan.before,profileCall()),a=transportResult(scan.after,profileCall());
  check(b.emailAddress===cfg.sender&&a.emailAddress===cfg.sender&&typeof b.historyId==="string"&&/^\d+$/.test(b.historyId)&&a.historyId===b.historyId,"MAILBOX_CHANGED");
  check(iso(scan.checkedAt)&&now>=Date.parse(scan.checkedAt)&&now-Date.parse(scan.checkedAt)<=30000,"MAILBOX_EVIDENCE_STALE");
  check(Array.isArray(scan.pages)&&scan.pages.length>=1&&scan.pages.length<=5&&Array.isArray(scan.messages)&&scan.messages.length<=500,"MAILBOX_SCAN_LIMIT");
  const ids=new Map(),tokens=new Set();let token=null;
  for(let i=0;i<scan.pages.length;i++){
   const p=transportResult(scan.pages[i],listCall(token));const rows=p.messages??[];
   check(Array.isArray(rows)&&rows.length<=100,"BAD_MESSAGE_PAGE");
   for(const m of rows){check(obj(m)&&opaque(m.id)&&opaque(m.threadId)&&!ids.has(m.id),"DUPLICATE_MESSAGE");ids.set(m.id,m.threadId)}
   if(Object.hasOwn(p,"nextPageToken")){const next=p.nextPageToken;check(typeof next==="string"&&next.length>0&&next.length<=4096&&!tokens.has(next)&&i<scan.pages.length-1,"INCOMPLETE_MESSAGE_PAGES");tokens.add(next);token=next}else{check(i===scan.pages.length-1,"EXTRA_MESSAGE_PAGE");token=null}
  }
  check(Number.isSafeInteger(b.messagesTotal)&&b.messagesTotal>=0&&Number.isSafeInteger(a.messagesTotal)&&a.messagesTotal===b.messagesTotal&&ids.size===b.messagesTotal,"MAILBOX_COUNT_MISMATCH");
  check(token===null&&ids.size===scan.messages.length&&ids.size<=500,"INCOMPLETE_MESSAGE_SCAN");
  const seen=new Set(),related=[];
  for(const item of scan.messages){
   const body=item?.response?.body;check(opaque(body?.id)&&ids.has(body.id)&&!seen.has(body.id),"UNCORRELATED_MESSAGE");
   const m=metadata(transportResult(item,metadataCall(body.id)));check(m.threadId===ids.get(m.id)&&m.internalDate<=now,"MESSAGE_CHANGED_OR_FUTURE");seen.add(m.id);
   if(m.sender===l.Email||m.recipient===l.Email||m.replyTo===l.Email||(l.EmailThreadID!==null&&m.threadId===l.EmailThreadID))related.push(m);
  }
  let prior=null;
  if(mode==="initial")check(related.length===0,"PRIOR_OR_INBOUND_MESSAGE_PRESENT");
  else{
   check(related.length===1,"REPLY_OR_AMBIGUOUS_THREAD_PRESENT");const m=related[0];
   check(m.sent&&m.sender===cfg.sender&&m.recipient===l.Email&&m.threadId===l.EmailThreadID&&msgId(m.internetMessageId)&&new Date(m.internalDate).toISOString()===l.LastContact,"PRIOR_MESSAGE_MISMATCH");
   prior={threadId:m.threadId,messageId:m.id,internetMessageId:m.internetMessageId,subject:m.subject,recipient:m.recipient,sentAt:new Date(m.internalDate).toISOString(),sender:m.sender};
  }
  return {leadId:l.LeadID,recipient:l.Email,mailboxId:cfg.mailboxId,checkedAt:scan.checkedAt,complete:true,disposition:"clear",prior};
 }
 return {operationId,sha256,assertPlan,sealOriginal,recoverOriginal,mime,parseRaw,verifiedSend,profileCall,listCall,metadataCall,rawCall,verifyMailbox};
})(Sales,normalizeLeadEmail);
if(typeof module!=='undefined'&&module.exports)module.exports={...Sales,...Delivery};
