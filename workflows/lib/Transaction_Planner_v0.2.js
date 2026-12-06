// Shared deterministic planning component for WF-SAL-05 / WF-FIN-02.
// Candidate source. No external read/write; requires verified locked snapshot.
function safe(n){
  if(n>BigInt(Number.MAX_SAFE_INTEGER)||n<BigInt(Number.MIN_SAFE_INTEGER))throw Error("UNSAFE_INTEGER");
  return Number(n);
}

function amountToAgorot(v){
  if(typeof v!=="number"&&typeof v!=="string")throw Error("INVALID_AMOUNT");
  const s=String(v);
  if(!/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(s))throw Error("INVALID_AMOUNT");
  const [whole,frac=""]=s.split(".");
  return safe(BigInt(whole)*100n+BigInt(frac.padEnd(2,"0")));
}

function sum(a,b){return safe(BigInt(a)+BigInt(b))}

function multiply(a,b){return safe(BigInt(a)*BigInt(b))}

function normalizedLines(lines){
  if(!Array.isArray(lines)||lines.length===0)throw Error("EMPTY_ORDER");
  const m={};
  for(const l of lines){
    if(!l||!["PRD-001","PRD-002","PRD-003"].includes(l.productId)||!Number.isSafeInteger(l.quantity)||l.quantity<=0)throw Error("INVALID_LINE");
    m[l.productId]=sum(m[l.productId]??0,l.quantity);
  }
  return Object.keys(m).sort().map(productId=>({productId,quantity:m[productId]}));
}

function stock(physical,reserved){
  if(!Number.isSafeInteger(physical)||!Number.isSafeInteger(reserved)||physical<0||reserved<0||physical<reserved)throw Error("STOCK_INCONSISTENT");
  return physical-reserved;
}

function quote(lines,products,vatBps=1800){
  if(!Number.isSafeInteger(vatBps)||vatBps<0||vatBps>10000)throw Error("INVALID_VAT_RATE");
  let net=0,cost=0;
  const captured=normalizedLines(lines).map(l=>{
    const p=products[l.productId];if(!p||p.status!=="Active")throw Error("INACTIVE_OR_MISSING_PRODUCT");
    if(l.quantity>stock(p.physical,p.reserved))throw Error("INSUFFICIENT_STOCK");
    const price=amountToAgorot(p.price),unitCost=amountToAgorot(p.cost);
    const lineNet=multiply(l.quantity,price),lineCost=multiply(l.quantity,unitCost);
    net=sum(net,lineNet);cost=sum(cost,lineCost);
    return {...l,unitPriceAg:price,unitCostAg:unitCost,lineNetAg:lineNet};
  });
  const vat=safe((BigInt(net)*BigInt(vatBps)+5000n)/10000n);
  return {lines:captured,subtotalAg:net,vatAg:vat,totalAg:sum(net,vat),costAg:cost,grossProfitAg:sum(net,-cost),vatBps};
}

function validatePayment(order,amount,existingConfirmedPayment){
  if(!order||order.status!=="Reserved"||existingConfirmedPayment===true||existingConfirmedPayment!==false)throw Error("ORDER_NOT_PAYABLE");
  if(!Number.isSafeInteger(order.totalAg)||order.totalAg<0||!Number.isSafeInteger(amount)||amount!==order.totalAg)throw Error("FULL_PAYMENT_REQUIRED");
  return true;
}

function stockAfter(physical,reserved,quantity,operation){
  if(!Number.isSafeInteger(quantity)||quantity<=0)throw Error("INVALID_QUANTITY");
  const available=stock(physical,reserved);
  if(operation==="reserve"){if(quantity>available)throw Error("INSUFFICIENT_STOCK");reserved=sum(reserved,quantity);}
  else if(operation==="pay"){if(quantity>reserved)throw Error("NOT_RESERVED");physical=sum(physical,-quantity);reserved=sum(reserved,-quantity);}
  else if(operation==="cancel"){if(quantity>reserved)throw Error("NOT_RESERVED");reserved=sum(reserved,-quantity);}
  else if(operation==="replenish")physical=sum(physical,quantity);
  else if(operation==="reduce"){if(quantity>available)throw Error("STOCK_RESERVED");physical=sum(physical,-quantity);}
  else throw Error("UNKNOWN_STOCK_OPERATION");
  return {physical,reserved,available:stock(physical,reserved)};
}

function nextNumber(numbers){
  if(!Array.isArray(numbers)||numbers.some(n=>!Number.isSafeInteger(n)||n<=0)||new Set(numbers).size!==numbers.length)throw Error("INVALID_DOCUMENT_SERIES");
  return sum(numbers.reduce((m,n)=>Math.max(m,n),0),1);
}


function episodePlan(productId, beforeAvailable, afterAvailable, threshold, currentEpisode, task, operationId){
  if(!["PRD-001","PRD-002","PRD-003"].includes(productId)||![beforeAvailable,afterAvailable,threshold].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error("INVALID_STOCK");
  const id=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
  if(!id(operationId)||(currentEpisode!==null&&!id(currentEpisode)))throw Error("INVALID_EPISODE_ID");
  if(currentEpisode!==null){
    if(!task||task.sourceRef!==`LOW_STOCK:${productId}:${currentEpisode}`||!["Open","In progress","Completed","Cancelled"].includes(task.status)||!["Pending","Sent"].includes(task.alertStatus))throw Error("EPISODE_INCONSISTENT");
    if(afterAvailable<=threshold)return {action:"keep",episode:currentEpisode,steps:[]};
    return {action:"reset",episode:null,steps:[...(["Open","In progress"].includes(task.status)?["LOW_STOCK_CLOSE_"+productId]:[]),"LOW_STOCK_CLEAR_"+productId]};
  }
  if(task!==null)throw Error("UNEXPECTED_TASK");
  if(afterAvailable>threshold)return {action:"none",episode:null,steps:[]};
  return {action:"open",episode:operationId,sourceRef:`LOW_STOCK:${productId}:${operationId}`,steps:["LOW_STOCK_TASK_"+productId,"LOW_STOCK_MARK_"+productId]};
}

function expectedSteps(kind, plan) {
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) throw Error("INVALID_PLAN");
  const fixed = {
    "customer.create":["CUSTOMER"],"customer.update":["CUSTOMER"],
    "lead.register":["LEAD"],"lead.update":["LEAD_STATE"],"lead.reply":["LEAD_STATE"],"lead.unsubscribe":["LEAD_STATE"],
    "task.update":["TASK_STATE"],"task.escalate":["TASK"],
    "document.store":["DRIVE_FILE","DOCUMENT_STORED"],"document.send":["SEND_DOCUMENT","DOCUMENT_SENT"],
    "alert.send":["SEND_ALERT"],"alert.low_stock":["SEND_ALERT","ALERT_SENT"],"snapshot.read":[]
  };
  const bool = k => {
    if (typeof plan[k] !== "boolean") throw Error("INVALID_PLAN_FLAG");
    return plan[k];
  };
  const products = () => {
    const ids=plan.productIds;
    if (!Array.isArray(ids)||!ids.length||ids.length>3||new Set(ids).size!==ids.length||
        ids.some(x=>!["PRD-001","PRD-002","PRD-003"].includes(x))) throw Error("INVALID_PRODUCTS");
    return [...ids].sort();
  };
  const episodes = (ids) => {
    if(!Array.isArray(plan.episodeSteps)||new Set(plan.episodeSteps).size!==plan.episodeSteps.length)throw Error("INVALID_EPISODE_STEPS");
    for(const step of plan.episodeSteps){
      if(typeof step!=="string"||!ids.some(p=>["TASK","MARK","CLOSE","CLEAR"].some(k=>step===`LOW_STOCK_${k}_${p}`)))throw Error("INVALID_EPISODE_STEP");
    }
    for(const p of ids){
      const actual=plan.episodeSteps.filter(s=>s.endsWith("_"+p));
      const forms=[[],[`LOW_STOCK_TASK_${p}`,`LOW_STOCK_MARK_${p}`],[`LOW_STOCK_CLEAR_${p}`],[`LOW_STOCK_CLOSE_${p}`,`LOW_STOCK_CLEAR_${p}`]];
      if(!forms.some(f=>JSON.stringify(f)===JSON.stringify(actual)))throw Error("INVALID_EPISODE_TRANSITION");
    }
    return plan.episodeSteps;
  };
  if (Object.prototype.hasOwnProperty.call(fixed,kind)) return fixed[kind];
  switch(kind){
    case "lead.convert": return [...(bool("createCustomer")?["CUSTOMER"]:[]),"LEAD_CONVERTED"];
    case "sales.initial": return ["SEND_INITIAL","LEAD_STATE"];
    case "sales.followup": return ["SEND_FOLLOWUP","LEAD_STATE"];
    case "order.create": {const ids=products();return ["ORDER_HEADER",...ids.map(x=>"ITEM_"+x),"INVOICE","ORDER_RESERVED",...episodes(ids)];}
    case "order.pay": {const ids=products();return ["PAYMENT",...ids.map(x=>"SALE_"+x),"TAX_INVOICE","RECEIPT","ORDER_PAID",...episodes(ids)];}
    case "order.cancel": {const ids=products();return ["ORDER_CANCELLED",...episodes(ids)];}
    case "inventory.reconcile":return episodes(products());
    case "inventory.replenish":
    case "inventory.adjust": {
      const ids=products();if(ids.length!==1)throw Error("ONE_PRODUCT_REQUIRED");
      return ["MOVEMENT_"+ids[0],...episodes(ids)];
    }
    default: throw Error("UNKNOWN_OPERATION");
  }
}

function canonical(value){
  if(value===null||typeof value==="boolean"||typeof value==="string")return JSON.stringify(value);
  if(typeof value==="number"){
    if(!Number.isSafeInteger(value))throw Error("INTEGER_REQUIRED");
    return JSON.stringify(value);
  }
  if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
  if(value && typeof value==="object" && (Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null)){
    return "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+canonical(value[k])).join(",")+"}";
  }
  throw Error("UNSUPPORTED_CANONICAL_VALUE");
}

function assert(b,code){if(!b)throw Error(code)}

function uid(v){return typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[45][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v)}

function domain(v,p){return typeof v==="string"&&v.startsWith(p)&&uid(v.slice(p.length))}

function uniqueRows(rows,key){assert(Array.isArray(rows),"INCOMPLETE_SNAPSHOT");const m=new Map();for(const row of rows){assert(row&&typeof row[key]==="string"&&row[key]&&!m.has(row[key]),"DUPLICATE_OR_MISSING_KEY");m.set(row[key],row)}return m}

function strictKeys(x,keys){return x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))}

function ag(n){assert(Number.isSafeInteger(n)&&n>=0,"INVALID_AMOUNT");return n}

function utc(s){assert(typeof s==="string"&&Number.isFinite(Date.parse(s))&&/(Z|[+-]\d\d:\d\d)$/.test(s),"INVALID_EFFECTIVE_TIME");return new Date(s).toISOString()}

function uuid5(namespace,name,crypto){
  assert(uid(namespace)||namespace==="6ba7b810-9dad-11d1-80b4-00c04fd430c8","INVALID_NAMESPACE");
  assert(typeof name==="string"&&name.length>0,"INVALID_NAME");
  const ns=Buffer.from(namespace.replace(/-/g,""),"hex");
  const b=crypto.createHash("sha1").update(ns).update(name,"utf8").digest().subarray(0,16);
  b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;
  const h=b.toString("hex");
  return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join("-");
}

function freezeEffects(effects,sha256){
  assert(Array.isArray(effects)&&effects.length>0&&effects.length<=64,"INVALID_EFFECTS");
  const seen=new Set();
  return effects.map(e=>{
    assert(!seen.has(e.step),"DUPLICATE_EFFECT");seen.add(e.step);
    const digest=sha256(canonical(e));
    assert(typeof digest==="string"&&/^[a-f0-9]{64}$/.test(digest),"INVALID_DIGEST");
    return {step:e.step,ref:e.ref,digest};
  });
}

function planTransaction(input,taskUuid){
  assert(strictKeys(input,["operationId","kind","payload","effectiveAt","snapshot"]),"INVALID_REQUEST");
  const {operationId,kind,payload,snapshot:s}=input;
  assert(uid(operationId),"INVALID_OPERATION_ID");
  const now=utc(input.effectiveAt);
  const kinds=["order.create","order.pay","order.cancel","inventory.replenish","inventory.adjust","inventory.reconcile"];
  assert(kinds.includes(kind),"INVALID_KIND");
  // Only an authenticated lock-owning parent may assert completeness.
  assert(s?.complete===true,"INCOMPLETE_SNAPSHOT");
  const productIds=["PRD-001","PRD-002","PRD-003"];
  const products=uniqueRows(s.products,"id"),customers=uniqueRows(s.customers,"id"),orders=uniqueRows(s.orders,"id"),items=uniqueRows(s.items,"id"),payments=uniqueRows(s.payments,"id"),movements=uniqueRows(s.movements,"id"),docs=uniqueRows(s.documents,"id"),tasks=uniqueRows(s.tasks,"id");
  assert(products.size===3&&productIds.every(id=>products.has(id)),"INCOMPLETE_CATALOGUE");
  const state=new Map(productIds.map(id=>[id,{physical:0,reserved:0}]));
  for(const p of products.values()){
    assert(["Active","Inactive"].includes(p.status)&&Number.isSafeInteger(p.threshold)&&p.threshold>=0,"INVALID_PRODUCT");
    ag(p.priceAg);ag(p.costAg);assert(p.episode===null||uid(p.episode),"INVALID_EPISODE");
  }
  const byOrder=new Map([...orders.keys()].map(id=>[id,[]]));
  for(const o of orders.values()){
    assert(domain(o.id,"ORD-")&&customers.has(o.customerId)&&["Reserved","Paid","Cancelled"].includes(o.status),"INVALID_ORDER_STATE");
    ag(o.subtotalAg);ag(o.vatAg);ag(o.totalAg);
    assert(Number.isSafeInteger(o.vatBps)&&o.vatBps>=0&&o.vatBps<=10000,"INVALID_VAT_RATE");
  }
  for(const l of items.values()){
    assert(orders.has(l.orderId)&&products.has(l.productId)&&l.id===`OI-${l.orderId.slice(4)}-${l.productId}`&&Number.isSafeInteger(l.quantity)&&l.quantity>0,"INVALID_LINE");
    ag(l.priceAg);ag(l.costAg);assert(!byOrder.get(l.orderId).some(x=>x.productId===l.productId),"DUPLICATE_LINE");
    byOrder.get(l.orderId).push(l);
  }
  const payByOrder=new Map(),saleByItem=new Map(),initialByProduct=new Set();
  for(const p of payments.values()){
    assert(orders.has(p.orderId)&&p.id==="PAY-"+p.orderId.slice(4)&&p.status==="Confirmed"&&!payByOrder.has(p.orderId),"INVALID_PAYMENT");
    ag(p.amountAg);payByOrder.set(p.orderId,p);
  }
  for(const m of movements.values()){
    assert(products.has(m.productId)&&Number.isSafeInteger(m.delta)&&m.delta!==0&&["Initial","Sale","Replenishment","Adjustment"].includes(m.type),"INVALID_MOVEMENT");
    if(m.type==="Initial"){
      assert(m.id==="INIT-"+m.productId&&m.delta===100&&!initialByProduct.has(m.productId)&&m.itemId===null,"INVALID_INITIAL_STOCK");initialByProduct.add(m.productId);
    }else if(m.type==="Sale"){
      const l=items.get(m.itemId);assert(l&&l.productId===m.productId&&m.delta===-l.quantity&&orders.get(l.orderId).status==="Paid"&&!saleByItem.has(l.id),"INVALID_SALE");saleByItem.set(l.id,m);
    }else assert(m.itemId===null&&(m.type!=="Replenishment"||m.delta>0),"INVALID_MOVEMENT");
    state.get(m.productId).physical=sum(state.get(m.productId).physical,m.delta);
  }
  assert(initialByProduct.size===3,"MISSING_INITIAL_STOCK");
  const series={"Invoice":[],"Tax invoice":[],"Receipt":[]},docsByOrder=new Map([...orders.keys()].map(id=>[id,new Set()]));
  const typeCode={"Invoice":"INV","Tax invoice":"TAX","Receipt":"REC"};
  for(const f of docs.values()){
    assert(orders.has(f.orderId)&&Object.hasOwn(series,f.type)&&Number.isSafeInteger(f.number)&&f.number>0&&f.id===`DOC-${f.orderId.slice(4)}-${typeCode[f.type]}`,"INVALID_DOCUMENT");
    const o=orders.get(f.orderId);assert(f.amountAg===o.subtotalAg&&f.vatAg===o.vatAg&&f.totalAg===o.totalAg&&!docsByOrder.get(o.id).has(f.type),"INVALID_DOCUMENT_TOTAL");
    assert(f.type==="Invoice"?f.paymentId===null:o.status==="Paid"&&payByOrder.get(o.id)?.id===f.paymentId,"INVALID_DOCUMENT_LINK");
    series[f.type].push(f.number);docsByOrder.get(o.id).add(f.type);
  }
  for(const nums of Object.values(series))nextNumber(nums);
  for(const o of orders.values()){
    const ls=byOrder.get(o.id);assert(ls.length>0,"MISSING_ORDER_LINES");
    const subtotal=ls.reduce((n,l)=>sum(n,multiply(l.quantity,l.priceAg)),0);
    const vat=safe((BigInt(subtotal)*BigInt(o.vatBps)+5000n)/10000n);
    assert(subtotal===o.subtotalAg&&vat===o.vatAg&&sum(subtotal,vat)===o.totalAg,"ORDER_TOTAL_MISMATCH");
    const paid=o.status==="Paid",pay=payByOrder.get(o.id),types=docsByOrder.get(o.id);
    assert(types.has("Invoice")&&types.size===(paid?3:1),"DOCUMENT_SET_MISMATCH");
    assert(paid?pay?.amountAg===o.totalAg:!pay,"PAYMENT_STATE_MISMATCH");
    for(const l of ls){
      assert(paid===saleByItem.has(l.id),"SALE_STATE_MISMATCH");
      if(o.status==="Reserved"){const v=state.get(l.productId);v.reserved=sum(v.reserved,l.quantity)}
    }
  }
  for(const v of state.values())stock(v.physical,v.reserved);
  const effects=[],changed=new Map(),created=new Set();
  const tables={Customers:customers,Products:products,Orders:orders,OrderItems:items,Payments:payments,InventoryMovements:movements,FinancialDocuments:docs,Tasks:tasks};
  const add=(step,table,mode,ref,fields,links={},before={})=>{
    assert(Object.hasOwn(tables,table),"INVALID_TABLE");
    if(mode==="create"){assert(!tables[table].has(ref)&&!created.has(table+":"+ref),"STABLE_KEY_COLLISION");created.add(table+":"+ref)}
    else assert(mode==="update"&&(tables[table].has(ref)||created.has(table+":"+ref)),"MISSING_UPDATE_TARGET");
    effects.push({step,table,mode,ref,fields,links,before});
  };
  const setStock=(id,quantity,op)=>{const v=state.get(id);assert(v,"UNKNOWN_PRODUCT");changed.set(id,stockAfter(v.physical,v.reserved,quantity,op));};
  const doc=(o,type,step,paymentId=null)=>{
    const id=`DOC-${o.id.slice(4)}-${typeCode[type]}`;
    const links={OrderID:o.id};if(paymentId!==null)links.PaymentID=paymentId;
    add(step,"FinancialDocuments","create",id,{DocumentID:id,DocumentNumber:nextNumber(series[type]),DocumentType:type,IssueDate:now,Amount:o.subtotalAg,VATAmount:o.vatAg,Total:o.totalAg,Status:"Pending render"},links);
  };
  let resultRef;
  if(kind==="order.create"){
    assert(strictKeys(payload,["customerId","lines"])&&domain(payload.customerId,"CUST-")&&customers.has(payload.customerId),"INVALID_CUSTOMER");
    assert(Array.isArray(payload.lines)&&payload.lines.length>0&&payload.lines.length<=100&&payload.lines.every(l=>strictKeys(l,["productId","quantity"])),"INVALID_LINES");
    const ps=Object.fromEntries([...products].map(([id,p])=>[id,{status:p.status,price:(p.priceAg/100).toFixed(2),cost:(p.costAg/100).toFixed(2),...state.get(id)}]));
    const q=quote(payload.lines,ps,1800),id="ORD-"+operationId;resultRef=id;
    // quote expects decimal ILS. Verify captured values against exact agorot to guard conversion.
    for(const l of q.lines)assert(l.unitPriceAg===products.get(l.productId).priceAg&&l.unitCostAg===products.get(l.productId).costAg,"AMOUNT_CONVERSION_MISMATCH");
    add("ORDER_HEADER","Orders","create",id,{OrderID:id,OrderDate:now,Status:"Preparing",Subtotal:q.subtotalAg,VATRate:18,VATAmount:q.vatAg,Total:q.totalAg},{CustomerID:payload.customerId});
    for(const l of q.lines){
      const item=`OI-${operationId}-${l.productId}`;
      add("ITEM_"+l.productId,"OrderItems","create",item,{OrderItemID:item,Quantity:l.quantity,UnitPrice:l.unitPriceAg,UnitCost:l.unitCostAg,LineTotal:l.lineNetAg},{OrderID:id,ProductID:l.productId});
      setStock(l.productId,l.quantity,"reserve");
    }
    doc({id,...q},"Invoice","INVOICE");
    add("ORDER_RESERVED","Orders","update",id,{Status:"Reserved"},{},{Status:"Preparing"});
  }else if(kind==="order.pay"||kind==="order.cancel"){
    assert(strictKeys(payload,kind==="order.pay"?["orderId","amountAg"]:["orderId"])&&domain(payload.orderId,"ORD-"),"INVALID_ORDER_ID");
    const o=orders.get(payload.orderId);assert(o?.status==="Reserved"&&!payByOrder.has(o.id),"ORDER_NOT_PAYABLE_OR_CANCELLABLE");
    resultRef=o.id;const ls=[...byOrder.get(o.id)].sort((a,b)=>a.productId.localeCompare(b.productId));
    if(kind==="order.pay"){
      validatePayment(o,payload.amountAg,false);
      const paymentId="PAY-"+o.id.slice(4);
      add("PAYMENT","Payments","create",paymentId,{PaymentID:paymentId,Amount:o.totalAg,PaymentMethod:"Simulated",PaymentDate:now,Status:"Confirmed",Reference:operationId},{OrderID:o.id});
      for(const l of ls){
        const id=`MOV-${operationId}-${l.productId}`;
        add("SALE_"+l.productId,"InventoryMovements","create",id,{MovementID:id,MovementType:"Sale",QuantityChange:-l.quantity,Date:now},{ProductID:l.productId,OrderItemID:l.id});
        setStock(l.productId,l.quantity,"pay");
      }
      doc(o,"Tax invoice","TAX_INVOICE",paymentId);doc(o,"Receipt","RECEIPT",paymentId);
      add("ORDER_PAID","Orders","update",o.id,{Status:"Paid"},{},{Status:"Reserved"});
    }else{
      add("ORDER_CANCELLED","Orders","update",o.id,{Status:"Cancelled"},{},{Status:"Reserved"});
      for(const l of ls)setStock(l.productId,l.quantity,"cancel");
    }
  }else if(kind==="inventory.reconcile"){
    assert(strictKeys(payload,[]),"INVALID_INPUT");resultRef="STOCK-"+operationId;
    for(const id of productIds){const v=state.get(id);changed.set(id,{...v,available:stock(v.physical,v.reserved)})}
  }else{
    const replenish=kind==="inventory.replenish";
    assert(strictKeys(payload,replenish?["productId","quantity"]:["productId","delta","reason"])&&products.get(payload.productId)?.status==="Active","INVALID_PRODUCT");
    const delta=replenish?payload.quantity:payload.delta;
    assert(Number.isSafeInteger(delta)&&delta!==0&&(!replenish||delta>0),"INVALID_QUANTITY");
    if(!replenish)assert(typeof payload.reason==="string"&&payload.reason.trim().length>0&&payload.reason.trim().length<=500&&!/[\u0000-\u001f\u007f]/.test(payload.reason),"INVALID_REASON");
    const id=`MOV-${operationId}-${payload.productId}`;resultRef=id;
    const fields={MovementID:id,MovementType:replenish?"Replenishment":"Adjustment",QuantityChange:delta,Date:now};if(!replenish)fields.Reason=payload.reason.trim();
    add("MOVEMENT_"+payload.productId,"InventoryMovements","create",id,fields,{ProductID:payload.productId});
    setStock(payload.productId,Math.abs(delta),delta>0?"replenish":"reduce");
  }
  const episodeSteps=[];
  for(const id of [...changed.keys()].sort()){
    const p=products.get(id),before=state.get(id),after=changed.get(id);
    const related=[...tasks.values()].filter(t=>typeof t.sourceRef==="string"&&t.sourceRef.startsWith("LOW_STOCK:"+id+":"));
    const active=related.filter(t=>["Open","In progress"].includes(t.status));
    const current=related.filter(t=>t.sourceRef===`LOW_STOCK:${id}:${p.episode}`);
    assert(current.length<2&&active.length<=1&&(!active.length||active[0]===current[0]),"EPISODE_INCONSISTENT");
    if(p.episode===null)assert(active.length===0,"ORPHAN_ACTIVE_TASK");
    const e=episodePlan(id,stock(before.physical,before.reserved),after.available,p.threshold,p.episode,current[0]??null,operationId);
    if(e.action==="open"){
      assert(!related.some(t=>t.sourceRef===e.sourceRef),"EPISODE_REFERENCE_COLLISION");
      const idPart=taskUuid(id,e.episode);assert(uid(idPart),"INVALID_TASK_UUID");const taskId="TASK-"+idPart;
      add("LOW_STOCK_TASK_"+id,"Tasks","create",taskId,{TaskID:taskId,Title:"Low stock: "+id,Description:"Review available stock and replenishment.",Priority:"High",Status:"Open",SourceReference:e.sourceRef,AlertStatus:"Pending"});
      add("LOW_STOCK_MARK_"+id,"Products","update",id,{LowStockEpisodeID:e.episode},{},{LowStockEpisodeID:null});
    }else if(e.action==="reset"){
      if(e.steps.includes("LOW_STOCK_CLOSE_"+id))add("LOW_STOCK_CLOSE_"+id,"Tasks","update",current[0].id,{Status:"Completed"},{},{Status:current[0].status});
      add("LOW_STOCK_CLEAR_"+id,"Products","update",id,{LowStockEpisodeID:null},{},{LowStockEpisodeID:p.episode});
    }
    episodeSteps.push(...e.steps);
  }
  const required=expectedSteps(kind,{productIds:[...changed.keys()],episodeSteps});
  assert(JSON.stringify(required)===JSON.stringify(effects.map(e=>e.step)),"INCOMPLETE_EFFECT_SET");
  return {resultRef,effects,postStock:Object.fromEntries(changed)};
}

function compileTransaction(input,crypto){
  const namespace="cd64f1b8-e5d8-4b8a-9207-2c5750953d1b";
  const result=planTransaction(input,(id,episode)=>uuid5(namespace,canonical(["low-stock-task",id,episode]),crypto));
  return {...result,frozenPlan:result.effects.length?freezeEffects(result.effects,value=>crypto.createHash("sha256").update(value,"utf8").digest("hex")):[]};
}

// n8n Code wrapper: const crypto = require('crypto');
// const items = $input.all(); if (items.length !== 1) throw Error('INVALID_ITEM_COUNT');
// return [{json:compileTransaction(items[0].json, crypto)}];
if (typeof module !== 'undefined' && module.exports) module.exports={planTransaction,freezeEffects,uuid5,canonical,compileTransaction};

