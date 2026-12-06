// Explicit minimized originals for each existing effect family. No model, input-controlled adapter or arbitrary table support.
function recoveryDescription(family,s){
 const standard=(kind,payload,scope='OWNER')=>({schemaVersion:1,kind,principalScope:scope,payload}),pack=(request,plan,effects)=>({request,legacyPlan:plan,effects:effects.map((e,i)=>({step:plan[i].step,ref:plan[i].ref,semanticEffect:e}))});
 if(['WF-FIN-02','WF-SAL-05'].includes(family))return pack(standard(s.request.kind,s.request.payload,s.request.principalScope),s.plan.frozenPlan,s.plan.effects);
 if(family==='WF-FIN-03')return pack(standard(s.input.kind,{documentId:s.input.documentId,approvedRecipient:s.input.approvedRecipient}),s.frozenPlan,s.effects.map(e=>e.step==='DRIVE_FILE'?{...e,content:s.html,mimeType:'text/html',document:s.document}:e.step==='SEND_DOCUMENT'?{...e,rawMime:s.mime.raw,sender:s.cfg.sender,document:s.document,ownerApproval:{confirmed:s.input.ownerConfirmed,recipient:s.input.approvedRecipient}}:e));
 if(family==='WF-SAL-01'){const p=s.plan,e={step:p.step,ref:p.ref,mode:p.mode,before:p.before?.fields??null,fields:p.fields,...(p.productInterest?{productInterest:p.productInterest}:{})};return pack(standard(s.request.kind,s.request.payload,s.request.principalScope),[s.entry],[e])}
 if(family==='WF-SAL-04')return pack(standard(s.request.kind,s.request.payload,s.request.principalScope),s.entries,s.p.effects);
 if(family==='WF-SAL-02')return pack(standard(s.kind,{leadId:s.candidate.lead.LeadID,mode:s.candidate.mode},'SYSTEM:SALES'),s.plan,[s.prepared.sendEffect,s.prepared.transition]);
 if(family==='WF-SAL-03')return pack(standard(s.kind,{mailboxId:s.cfg.mailboxId,messageId:s.current.id,evidenceDigest:s.current.evidenceDigest},'SYSTEM:SALES'),s.plan,[s.effect]);
 if(family==='WF-CS-04'){
  if(s.mode==='alert')return pack({kind:'alert.send',taskId:s.taskFields.TaskID,ownerChatId:s.cfg.ownerChatId,ownerBotId:s.cfg.ownerBotId,digest:s.alertDigest},[{step:'SEND_ALERT',ref:s.taskFields.TaskID+':OWNER',digest:s.alertDigest}],[{chatId:s.cfg.ownerChatId,botId:s.cfg.ownerBotId,text:s.message}]);
  return pack({kind:'task.escalate',principalScope:'CUSTOMER',payload:s.p},[{step:'TASK',ref:s.taskFields.TaskID,digest:s.taskDigest}],[{table:'Tasks',fields:s.taskFields}]);
 }
 const native={executionId:s.executionId,workflowId:s.workflowId,eventId:s.eventId,originalContextDigest:s.recoveryContext?.digest};
 const message={chatId:s.chatId,botId:s.botId,text:s.replyText,htmlText:s.htmlText,native};
 if(family==='WF-CS-01')return pack({kind:'alert.send',scope:'CUSTOMER',eventId:s.eventId,botId:s.botId,chatId:s.chatId,updateId:s.updateId,messageId:s.messageId,eventAt:s.eventAt,questionHash:s.questionHash},[{step:'SEND_ALERT',ref:'CS_REPLY:'+s.eventId+':EXEC:'+s.executionId,digest:s.replyDigest}],[message]);
 if(family==='WF-MGR-01')return pack({kind:'alert.send',scope:'OWNER',eventId:s.eventId,botId:s.botId,chatId:s.chatId,userId:s.userId,updateId:s.updateId,messageId:s.messageId,eventAt:s.eventAt,questionHash:s.questionHash},[{step:'SEND_ALERT',ref:'OWNER_REPLY:'+s.eventId+':EXEC:'+s.executionId,digest:s.replyDigest}],[{...message,asOf:s.resultAsOf}]);
 if(family==='WF-MGR-03'&&s.stockMode)return{request:standard('alert.low_stock',{taskId:s.current.fields.TaskID,ownerChatId:s.cfg.ownerChatId,ownerBotId:s.cfg.ownerBotId}),legacyPlan:s.plan,effects:s.effects};
 if(family==='WF-MGR-03')return pack({kind:'alert.send',scope:'OWNER',purpose:'daily-owner-summary',workflowId:s.workflowId,botId:s.botId,chatId:s.chatId,reportDate:s.reportDate,period:s.intent.period,language:s.language},[{step:'SEND_ALERT',ref:'DAILY_REPORT:'+s.reportDate+':EXEC:'+s.executionId,digest:s.replyDigest}],[{...message,scheduledAt:s.scheduledAt,startedAt:s.startedAt,deadline:s.deadline,reportDate:s.reportDate,period:s.intent.period,reportAvailable:s.reportAvailable}]);
 throw Error('UNSUPPORTED_RECOVERY_FAMILY');
}
if(typeof module!=='undefined')module.exports={recoveryDescription};
