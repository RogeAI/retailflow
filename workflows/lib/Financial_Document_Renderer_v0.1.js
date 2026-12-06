const A=(()=>{// Trusted internal candidate; no network calls. Transport evidence and native digest are supplied only by parent.

const S={
  "Customers": [
    "CustomerID",
    {
      "CustomerID": "key",
      "Name": "text",
      "Email": "email"
    }
  ],
  "Products": [
    "ProductID",
    {
      "ProductID": "key",
      "Name": "text",
      "Category": "text",
      "Model": "text",
      "Description": "text",
      "UnitCost": "money",
      "SellingPrice": "money",
      "ReorderLevel": "uint",
      "Status": [
        "Active",
        "Inactive"
      ],
      "LowStockEpisodeID": "nullableUuid"
    }
  ],
  "Orders": [
    "OrderID",
    {
      "OrderID": "key",
      "CustomerID": "link:Customers",
      "OrderDate": "date",
      "Status": [
        "Preparing",
        "Reserved",
        "Paid",
        "Cancelled",
        "Recovery required"
      ],
      "Subtotal": "money",
      "VATRate": "vat",
      "VATAmount": "money",
      "Total": "money"
    }
  ],
  "OrderItems": [
    "OrderItemID",
    {
      "OrderItemID": "key",
      "OrderID": "link:Orders",
      "ProductID": "link:Products",
      "Quantity": "positive",
      "UnitPrice": "money",
      "UnitCost": "money",
      "LineTotal": "money"
    }
  ],
  "InventoryMovements": [
    "MovementID",
    {
      "MovementID": "key",
      "ProductID": "link:Products",
      "OrderItemID": "optionalLink:OrderItems",
      "MovementType": [
        "Initial",
        "Sale",
        "Replenishment",
        "Adjustment"
      ],
      "QuantityChange": "signed",
      "Date": "date",
      "Reason": "optionalText"
    }
  ],
  "FinancialDocuments": [
    "DocumentID",
    {
      "DocumentID": "key",
      "DocumentNumber": "positive",
      "DocumentType": [
        "Invoice",
        "Tax invoice",
        "Receipt"
      ],
      "OrderID": "link:Orders",
      "PaymentID": "optionalLink:Payments",
      "IssueDate": "date",
      "Amount": "money",
      "VATAmount": "money",
      "Total": "money",
      "Status": [
        "Pending render",
        "Stored",
        "Sent",
        "Delivery failed",
        "Recovery required"
      ],
      "DocumentURL": "optionalText"
    }
  ],
  "Payments": [
    "PaymentID",
    {
      "PaymentID": "key",
      "OrderID": "link:Orders",
      "Amount": "money",
      "PaymentMethod": [
        "Simulated"
      ],
      "PaymentDate": "date",
      "Status": [
        "Confirmed",
        "Recovery required"
      ],
      "Reference": "uuid"
    }
  ],
  "Tasks": [
    "TaskID",
    {
      "TaskID": "key",
      "Title": "text",
      "Description": "text",
      "Priority": [
        "Low",
        "Medium",
        "High"
      ],
      "Status": [
        "Open",
        "In progress",
        "Completed",
        "Cancelled"
      ],
      "DueDate": "optionalDate",
      "SourceReference": "text",
      "AlertStatus": "nullableAlert"
    }
  ]
};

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

function ck(x,m){if(!x)throw Error(m)}

function obj(x){return x!==null&&typeof x==="object"&&!Array.isArray(x)}

function exact(x,ks){return obj(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k))}

function rid(x){return typeof x==="string"&&/^rec[A-Za-z0-9]{14}$/.test(x)}

function bid(x){return typeof x==="string"&&/^[A-Za-z0-9._:-]{1,160}$/.test(x)}

function uid(x){return typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[45][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x)}

function dt(x){ck(typeof x==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x)),"BAD_DATE");return new Date(x).toISOString()}

function cents(x){ck(typeof x==="number"&&Number.isFinite(x)&&x>=0,"BAD_CURRENCY");const s=String(x);ck(/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(s),"BAD_PRECISION");const [a,b=""]=s.split(".");const n=BigInt(a)*100n+BigInt(b.padEnd(2,"0"));ck(n<=BigInt(Number.MAX_SAFE_INTEGER),"UNSAFE_CURRENCY");return Number(n)}

function ils(x){ck(Number.isSafeInteger(x)&&x>=0,"BAD_AGOROT");const n=x/100;ck(cents(n)===x,"LOSSY_CURRENCY");return n}

function blank(x){return x===undefined||x===null||x===""}

function config(c){ck(exact(c,["baseId","tableIds"])&&typeof c.baseId==="string"&&/^app[A-Za-z0-9]{14}$/.test(c.baseId)&&exact(c.tableIds,Object.keys(S)),"BAD_CONFIG");ck(Object.values(c.tableIds).every(v=>typeof v==="string"&&/^tbl[A-Za-z0-9]{14}$/.test(v))&&new Set(Object.values(c.tableIds)).size===Object.keys(S).length,"BAD_TABLE_IDS")}

function list(c,t,offset=null){config(c);ck(Object.hasOwn(S,t),"BAD_TABLE");ck(offset===null||typeof offset==="string"&&offset.length>0&&offset.length<=4096,"BAD_OFFSET");return {method:"GET",url:`https://api.airtable.com/v0/${c.baseId}/${c.tableIds[t]}`,query:{pageSize:100,returnFieldsByFieldId:false,...(offset===null?{}:{offset})}}}

function get(c,t,id){config(c);ck(Object.hasOwn(S,t)&&rid(id),"BAD_RECORD");return {method:"GET",url:`https://api.airtable.com/v0/${c.baseId}/${c.tableIds[t]}/${id}`,query:{returnFieldsByFieldId:false}}}

function record(r){ck(obj(r)&&rid(r.id)&&obj(r.fields)&&!Object.hasOwn(r,"details")&&!Object.hasOwn(r,"error"),"BAD_OR_REDACTED_RECORD");dt(r.createdTime);return r}

function collect(c,t,pages){ck(Array.isArray(pages)&&pages.length>0,"MISSING_PAGES");let offset=null;const offsets=new Set(),ids=new Set(),out=[];for(let i=0;i<pages.length;i++){const p=pages[i];ck(obj(p)&&canonical(p.request)===canonical(list(c,t,offset))&&p.statusCode===200&&obj(p.body)&&Array.isArray(p.body.records)&&p.body.records.length<=100&&!Object.hasOwn(p.body,"details")&&!Object.hasOwn(p.body,"error"),"BAD_PAGE");for(const r of p.body.records){record(r);ck(!ids.has(r.id),"DUPLICATE_RECORD");ids.add(r.id);out.push(r)}if(Object.hasOwn(p.body,"offset")){const n=p.body.offset;ck(typeof n==="string"&&n.length>0&&n.length<=4096&&!offsets.has(n)&&i<pages.length-1,"INCOMPLETE_OR_CYCLIC_PAGES");offsets.add(n);offset=n}else{ck(i===pages.length-1,"EXTRA_PAGE");offset=null}}ck(offset===null,"INCOMPLETE_PAGES");return out}

function index(c,pages){config(c);ck(exact(pages,Object.keys(S)),"INCOMPLETE_TABLE_SET");const idx={};for(const [t,[k]] of Object.entries(S)){const byKey=new Map(),byRecord=new Map();for(const r of collect(c,t,pages[t])){const x=r.fields[k];ck(bid(x)&&!byKey.has(x),"DUPLICATE_OR_MISSING_BUSINESS_ID");byKey.set(x,r);byRecord.set(r.id,x)}idx[t]={byKey,byRecord}}return idx}

function read(t,v,idx){
 if(Array.isArray(t)){ck(t.includes(v),"BAD_SELECT");return v}
 if(t.startsWith("link:")||t.startsWith("optionalLink:")){if(t.startsWith("optionalLink:")&&(blank(v)||Array.isArray(v)&&v.length===0))return null;const target=t.split(":")[1];ck(Array.isArray(v)&&v.length===1&&rid(v[0])&&idx[target].byRecord.has(v[0]),"BAD_LINK_CARDINALITY_OR_TARGET");return idx[target].byRecord.get(v[0])}
 switch(t){case"key":ck(bid(v),"BAD_KEY");return v;case"text":ck(typeof v==="string"&&v.trim().length>0,"BAD_TEXT");return v;case"email":ck(typeof v==="string"&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),"BAD_EMAIL");return v;case"optionalText":return blank(v)?null:read("text",v,idx);case"date":return dt(v);case"optionalDate":return blank(v)?null:dt(v);case"money":return cents(v);case"vat":{const n=cents(v);ck(n<=10000,"BAD_VAT");return n}case"uint":case"positive":case"signed":ck(Number.isSafeInteger(v)&&(t==="uint"?v>=0:t==="positive"?v>0:v!==0),"BAD_INTEGER");return v;case"uuid":ck(uid(v),"BAD_UUID");return v;case"nullableUuid":return blank(v)?null:read("uuid",v,idx);case"nullableAlert":return blank(v)?null:read(["Pending","Sent"],v,idx);default:throw Error("BAD_TYPE")}
}

function normalize(c,pages){
 const idx=index(c,pages),r={};
 for(const [t,[,fields]] of Object.entries(S))r[t]=[...idx[t].byKey.values()].map(x=>Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,read(v,x.fields[k],idx)])));
 const snap={complete:true,
 customers:r.Customers.map(x=>({id:x.CustomerID})),
 products:r.Products.map(x=>({id:x.ProductID,status:x.Status,priceAg:x.SellingPrice,costAg:x.UnitCost,threshold:x.ReorderLevel,episode:x.LowStockEpisodeID})),
 orders:r.Orders.map(x=>({id:x.OrderID,customerId:x.CustomerID,status:x.Status,subtotalAg:x.Subtotal,vatAg:x.VATAmount,totalAg:x.Total,vatBps:x.VATRate})),
 items:r.OrderItems.map(x=>{ck(BigInt(x.Quantity)*BigInt(x.UnitPrice)===BigInt(x.LineTotal),"LINE_TOTAL_MISMATCH");return {id:x.OrderItemID,orderId:x.OrderID,productId:x.ProductID,quantity:x.Quantity,priceAg:x.UnitPrice,costAg:x.UnitCost}}),
 payments:r.Payments.map(x=>({id:x.PaymentID,orderId:x.OrderID,status:x.Status,amountAg:x.Amount})),
 movements:r.InventoryMovements.map(x=>{ck((x.MovementType==="Sale")===(x.OrderItemID!==null)&&(x.MovementType!=="Adjustment"||x.Reason!==null),"MOVEMENT_LINK_OR_REASON");return {id:x.MovementID,productId:x.ProductID,delta:x.QuantityChange,type:x.MovementType,itemId:x.OrderItemID}}),
 documents:r.FinancialDocuments.map(x=>{ck(!["Stored","Sent"].includes(x.Status)||x.DocumentURL!==null,"MISSING_DOCUMENT_URL");return {id:x.DocumentID,orderId:x.OrderID,type:x.DocumentType,number:x.DocumentNumber,paymentId:x.PaymentID,amountAg:x.Amount,vatAg:x.VATAmount,totalAg:x.Total}}),
 tasks:r.Tasks.map(x=>({id:x.TaskID,sourceRef:x.SourceReference,status:x.Status,alertStatus:x.AlertStatus}))};
 const low=snap.tasks.filter(t=>t.sourceRef.startsWith("LOW_STOCK:"));ck(new Set(low.map(t=>t.sourceRef)).size===low.length&&low.every(t=>/^LOW_STOCK:PRD-00[123]:[a-f0-9-]{36}$/.test(t.sourceRef)&&uid(t.sourceRef.split(":")[2])&&["Pending","Sent"].includes(t.alertStatus)),"BAD_LOW_STOCK_HISTORY");
 ck(snap.tasks.every(t=>t.sourceRef.startsWith("LOW_STOCK:")||t.alertStatus===null),"UNEXPECTED_ALERT_STATUS");return snap
}

function spec(step){
 const f={ORDER_HEADER:["Orders","create","OrderID OrderDate Status Subtotal VATRate VATAmount Total","CustomerID","",{Status:"Preparing"}],INVOICE:["FinancialDocuments","create","DocumentID DocumentNumber DocumentType IssueDate Amount VATAmount Total Status","OrderID","",{DocumentType:"Invoice",Status:"Pending render"}],ORDER_RESERVED:["Orders","update","Status","","Status",{Status:"Reserved"},{Status:"Preparing"}],ORDER_CANCELLED:["Orders","update","Status","","Status",{Status:"Cancelled"},{Status:"Reserved"}],PAYMENT:["Payments","create","PaymentID Amount PaymentMethod PaymentDate Status Reference","OrderID","",{PaymentMethod:"Simulated",Status:"Confirmed"}],TAX_INVOICE:["FinancialDocuments","create","DocumentID DocumentNumber DocumentType IssueDate Amount VATAmount Total Status","OrderID PaymentID","",{DocumentType:"Tax invoice",Status:"Pending render"}],RECEIPT:["FinancialDocuments","create","DocumentID DocumentNumber DocumentType IssueDate Amount VATAmount Total Status","OrderID PaymentID","",{DocumentType:"Receipt",Status:"Pending render"}],ORDER_PAID:["Orders","update","Status","","Status",{Status:"Paid"},{Status:"Reserved"}]};
 if(Object.hasOwn(f,step))return f[step];
 if(/^ITEM_PRD-00[123]$/.test(step))return ["OrderItems","create","OrderItemID Quantity UnitPrice UnitCost LineTotal","OrderID ProductID","",{}];
 if(/^SALE_PRD-00[123]$/.test(step))return ["InventoryMovements","create","MovementID MovementType QuantityChange Date","ProductID OrderItemID","",{MovementType:"Sale"}];
 if(/^MOVEMENT_PRD-00[123]$/.test(step))return ["InventoryMovements","create",null,"ProductID","",{}];
 if(/^LOW_STOCK_TASK_PRD-00[123]$/.test(step))return ["Tasks","create","TaskID Title Description Priority Status SourceReference AlertStatus","","",{Status:"Open",AlertStatus:"Pending",Priority:"High"}];
 if(/^LOW_STOCK_MARK_PRD-00[123]$/.test(step))return ["Products","update","LowStockEpisodeID","","LowStockEpisodeID",{},{LowStockEpisodeID:null}];
 if(/^LOW_STOCK_CLEAR_PRD-00[123]$/.test(step))return ["Products","update","LowStockEpisodeID","","LowStockEpisodeID",{LowStockEpisodeID:null}];
 if(/^LOW_STOCK_CLOSE_PRD-00[123]$/.test(step))return ["Tasks","update","Status","","Status",{Status:"Completed"}];throw Error("UNAPPROVED_STEP")
}

function write(t,v,idx){
 if(Array.isArray(t))return read(t,v,idx);
 if(t.startsWith("link:")||t.startsWith("optionalLink:")){ck(bid(v),"BAD_LOGICAL_LINK");const r=idx[t.split(":")[1]].byKey.get(v);ck(r,"MISSING_LOGICAL_LINK");return [r.id]}
 if(t==="money")return ils(v);
 if(t==="vat"){ck(cents(v)<=10000,"BAD_VAT");return v}
 if(t==="nullableUuid"&&v===null)return null;
 ck(v!==null&&v!==undefined,"NULL_REQUIRED_FIELD");return read(t,v,idx)
}

function eq(t,actual,want,idx){return read(t,actual,idx)===(t==="vat"?cents(want):want)}

function prepare(c,pages,e,frozen,digest){
 ck(exact(e,["step","table","mode","ref","fields","links","before"])&&typeof e.step==="string"&&bid(e.ref)&&exact(frozen,["step","ref","digest"])&&frozen.step===e.step&&frozen.ref===e.ref&&typeof frozen.digest==="string"&&/^[a-f0-9]{64}$/.test(frozen.digest)&&digest(canonical(e))===frozen.digest,"FROZEN_EFFECT_MISMATCH");
 const [table,mode,fs,ls,bs,fixed,beforeFixed={}]=spec(e.step),split=x=>x?x.split(" "):[];
 const fieldKeys=split(fs??(e.fields?.MovementType==="Adjustment"?"MovementID MovementType QuantityChange Date Reason":"MovementID MovementType QuantityChange Date"));
 ck(e.table===table&&e.mode===mode&&exact(e.fields,fieldKeys)&&exact(e.links,split(ls))&&exact(e.before,split(bs))&&Object.entries(fixed).every(([k,v])=>e.fields[k]===v)&&Object.entries(beforeFixed).every(([k,v])=>e.before[k]===v),"EFFECT_SCHEMA_MISMATCH");
 if(/^MOVEMENT_/.test(e.step))ck(["Adjustment","Replenishment"].includes(e.fields.MovementType)&&(e.fields.MovementType!=="Replenishment"||e.fields.QuantityChange>0),"INVALID_MOVEMENT");
 if(/^SALE_/.test(e.step))ck(e.fields.QuantityChange<0,"INVALID_SALE");
 if(/^LOW_STOCK_MARK_/.test(e.step))ck(uid(e.fields.LowStockEpisodeID),"INVALID_EPISODE");
 if(/^LOW_STOCK_CLEAR_/.test(e.step))ck(uid(e.before.LowStockEpisodeID),"INVALID_EPISODE");
 if(/^LOW_STOCK_CLOSE_/.test(e.step))ck(["Open","In progress"].includes(e.before.Status),"INVALID_TASK_STATUS");
 const suffix=e.step.match(/PRD-00[123]$/)?.[0];
 if(suffix&&Object.hasOwn(e.links,"ProductID"))ck(e.links.ProductID===suffix,"PRODUCT_STEP_MISMATCH");
 if(table==="Products")ck(e.ref===suffix,"PRODUCT_STEP_MISMATCH");
 if(/^LOW_STOCK_TASK_/.test(e.step))ck(e.fields.SourceReference.startsWith("LOW_STOCK:"+suffix+":")&&uid(e.fields.SourceReference.split(":")[2]),"TASK_STEP_MISMATCH");
 const idx=index(c,pages),[pk,types]=S[table],existing=idx[table].byKey.get(e.ref);
 if(mode==="create")ck(!existing&&e.fields[pk]===e.ref,"CREATE_COLLISION");
 else{ck(existing,"UPDATE_TARGET_MISSING");for(const [k,v] of Object.entries(e.before))ck(eq(types[k],existing.fields[k],v,idx),"BEFORE_STATE_MISMATCH")}
 if(/^LOW_STOCK_CLOSE_/.test(e.step))ck(typeof existing.fields.SourceReference==="string"&&existing.fields.SourceReference.startsWith("LOW_STOCK:"+suffix+":"),"TASK_STEP_MISMATCH");
 const fields=Object.fromEntries(Object.entries({...e.fields,...e.links}).map(([k,v])=>[k,write(types[k],v,idx)]));
 return {method:mode==="create"?"POST":"PATCH",url:`https://api.airtable.com/v0/${c.baseId}/${c.tableIds[table]}`+(existing?"/"+existing.id:""),body:{fields,typecast:false},table,ref:e.ref,step:e.step,recordId:existing?.id??null}
}

function verify(c,pages,e,prepared,response,readback){
 ck(prepared.table===e.table&&prepared.step===e.step&&prepared.ref===e.ref&&prepared.method===(e.mode==="create"?"POST":"PATCH"),"PREPARED_MISMATCH");
 ck(obj(response)&&response.statusCode===200&&obj(response.body),"UNCERTAIN_WRITE_RESPONSE");
 const returned=record(response.body);ck(prepared.recordId===null||returned.id===prepared.recordId,"RECORD_ID_CHANGED");
 const idx=index(c,pages),[pk,types]=S[e.table],r=idx[e.table].byKey.get(e.ref);
 ck(r?.id===returned.id&&obj(readback)&&readback.statusCode===200&&canonical(readback.request)===canonical(get(c,e.table,returned.id)),"READBACK_NOT_CORRELATED");
 const fresh=record(readback.body);ck(fresh.id===returned.id&&fresh.fields[pk]===e.ref&&returned.fields[pk]===e.ref,"READBACK_ID_MISMATCH");
 for(const [k,v] of Object.entries({...e.fields,...e.links}))ck(eq(types[k],returned.fields[k],v,idx)&&eq(types[k],fresh.fields[k],v,idx)&&eq(types[k],r.fields[k],v,idx),"READBACK_VALUE_MISMATCH");
 return {step:e.step,ref:e.ref,recordId:returned.id,evidence:returned.id}
}


return {list,get,normalize,canonical,cents,ils};})();
const D=(function renderer(A){
 const ck=(v,e)=>{if(!v)throw Error(e)}, uid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[45][a-f0-9]{3}-[89ab][a-f0-9]{12}$/.test(x);
 const esc=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const money=x=>{ck(Number.isSafeInteger(x)&&x>=0,"INVALID_MONEY");return `${Math.floor(x/100)}.${String(x%100).padStart(2,"0")} ₪`};
 const date=x=>{ck(typeof x==="string"&&Number.isFinite(Date.parse(x)),"INVALID_DATE");return new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Jerusalem",day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date(x))};
 const email=x=>typeof x==="string"&&x.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(x)&&!x.split("@")[0].split(".").some(y=>!y);
 const names={"PRD-001":"מסך","PRD-002":"מקלדת","PRD-003":"עכבר"};
 const titles={"Invoice":"דרישת תשלום","Tax invoice":"חשבונית מס לימודית","Receipt":"קבלה לימודית"};
 function extract(cfg,pages,documentId){
  const s=A.normalize(cfg,pages), docs=s.documents.filter(x=>x.id===documentId);ck(docs.length===1,"DOCUMENT_NOT_FOUND");const d=docs[0],o=s.orders.find(x=>x.id===d.orderId);ck(o&&["Reserved","Paid","Cancelled"].includes(o.status),"ORDER_NOT_COMMITTED");
  const raw=(t,k,v)=>{const x=pages[t].flatMap(p=>p.body.records).filter(r=>r.fields[k]===v);ck(x.length===1,"RAW_ID_MISMATCH");return x[0]};
  const doc=raw("FinancialDocuments","DocumentID",d.id),customer=raw("Customers","CustomerID",o.customerId),order=raw("Orders","OrderID",o.id);
  const l=s.items.filter(x=>x.orderId===o.id).sort((a,b)=>a.productId.localeCompare(b.productId));ck(l.length>0&&new Set(l.map(x=>x.productId)).size===l.length&&l.every(x=>Object.hasOwn(names,x.productId)),"BAD_ITEMS");
  const net=l.reduce((n,x)=>n+BigInt(x.quantity)*BigInt(x.priceAg),0n),vat=(net*BigInt(o.vatBps)+5000n)/10000n;ck(net===BigInt(o.subtotalAg)&&vat===BigInt(o.vatAg)&&net+vat===BigInt(o.totalAg)&&d.amountAg===o.subtotalAg&&d.vatAg===o.vatAg&&d.totalAg===o.totalAg,"DOCUMENT_TOTAL_MISMATCH");
  const paid=s.payments.filter(x=>x.orderId===o.id);
  if(d.type==="Invoice"){ck(d.paymentId===null,"INVOICE_PAYMENT_LINK");if(o.status==="Paid")ck(paid.length===1&&paid[0].status==="Confirmed"&&paid[0].amountAg===o.totalAg,"PAYMENT_MISMATCH");else ck(paid.length===0,"UNEXPECTED_PAYMENT")}
  else ck(o.status==="Paid"&&paid.length===1&&paid[0].id===d.paymentId&&paid[0].status==="Confirmed"&&paid[0].amountAg===o.totalAg,"PAYMENT_REQUIRED");
  ck(d.id===`DOC-${o.id.slice(4)}-${({"Invoice":"INV","Tax invoice":"TAX","Receipt":"REC"})[d.type]}`,"DOCUMENT_ID_MISMATCH");
  ck(s.documents.filter(x=>x.type===d.type&&x.number===d.number).length===1,"DUPLICATE_NUMBER");
  ck(email(customer.fields.Email)&&typeof customer.fields.Name==="string"&&customer.fields.Name.trim().length>0&&customer.fields.Name.length<=200,"INVALID_CUSTOMER");
  return {documentId:d.id,documentNumber:d.number,type:d.type,issueDate:doc.fields.IssueDate,orderId:o.id,orderDate:order.fields.OrderDate,orderStatus:o.status,status:doc.fields.Status,recordId:doc.id,documentURL:doc.fields.DocumentURL??null,customerId:o.customerId,customerName:customer.fields.Name,recipient:customer.fields.Email,subtotalAg:d.amountAg,vatAg:d.vatAg,totalAg:d.totalAg,vatBps:o.vatBps,items:l.map(x=>({productId:x.productId,quantity:x.quantity,unitPriceAg:x.priceAg,lineTotalAg:x.quantity*x.priceAg})),paymentDate:d.paymentId?raw("Payments","PaymentID",d.paymentId).fields.PaymentDate:null,paymentId:d.paymentId};
 }
 function render(d){
  ck(Object.hasOwn(titles,d.type)&&Number.isSafeInteger(d.documentNumber)&&d.documentNumber>0,"INVALID_DOCUMENT");
  ck(d.type==="Invoice"||d.orderStatus==="Paid"&&d.paymentDate!==null,"PAYMENT_REQUIRED");
  const title=titles[d.type],rows=d.items.map(x=>`<tr><td>${esc(names[x.productId])} <bdi>${esc(x.productId)}</bdi></td><td>${x.quantity}</td><td><bdi>${money(x.unitPriceAg)}</bdi></td><td><bdi>${money(x.lineTotalAg)}</bdi></td></tr>`).join("");
  const status=d.orderStatus==="Cancelled"?"הזמנה בוטלה – אין לדרוש תשלום.":d.orderStatus==="Paid"?"התשלום המדומה אושר.":"דרישת תשלום מדומה בלבד.";
  const payment=d.paymentDate?`<p>מועד תשלום מדומה: ${esc(date(d.paymentDate))}</p>`:"";
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} ${d.documentNumber}</title><style>*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#203046;background:#f5f7fa;margin:0;padding:30px}main{max-width:850px;margin:auto;background:white;padding:30px;border:1px solid #d8e0e9}header{border-bottom:3px solid #28776c;padding-bottom:16px}h1{margin:10px 0;color:#203046}small{color:#52677e}.notice{background:#fff4d8;border:1px solid #d6b96b;padding:12px;font-weight:bold;margin:18px 0}table{border-collapse:collapse;width:100%;margin:20px 0}th,td{padding:10px;border-bottom:1px solid #dbe2eb;text-align:right}th{background:#edf2f7}.totals{max-width:360px;margin-right:auto}.total{font-weight:bold;background:#e4f3ee}footer{border-top:1px solid #dbe2eb;margin-top:30px;padding-top:15px;font-size:12px;color:#52677e}bdi{direction:ltr}@media print{body{background:white;padding:0}main{border:0}}</style></head><body><main><header><small>AI-ERP | חנות מחשבים ואביזרים – עסק מדומה</small><h1>${title} מס׳ ${d.documentNumber}</h1><div>תאריך הנפקה: ${esc(date(d.issueDate))}</div><div>מזהה מסמך: <bdi>${esc(d.documentId)}</bdi></div></header><div class="notice">מסמך לימודי בלבד – אינו מסמך מס תקף ואינו מעיד על עסקה או תשלום אמיתיים.</div><p>לקוח: ${esc(d.customerName)}</p><p>הזמנה: <bdi>${esc(d.orderId)}</bdi> | תאריך: ${esc(date(d.orderDate))}</p><p>${status}</p>${payment}<table><thead><tr><th>מוצר</th><th>כמות</th><th>מחיר יחידה לפני מע״מ</th><th>סה״כ לפני מע״מ</th></tr></thead><tbody>${rows}</tbody></table><table class="totals"><tr><td>סכום לפני מע״מ</td><td><bdi>${money(d.subtotalAg)}</bdi></td></tr><tr><td>מע״מ (${(d.vatBps/100).toFixed(2)}%)</td><td><bdi>${money(d.vatAg)}</bdi></td></tr><tr class="total"><td>סה״כ</td><td><bdi>${money(d.totalAg)}</bdi></td></tr></table><footer>הדגמה סינתטית במסגרת פרויקט לימודי. מצב ההזמנה מוצג בזמן יצירת הקובץ; יש לבדוק מצב עדכני במערכת. אין פרטי סליקה או התחייבות משפטית.</footer></main></body></html>`;
 }
 function publicProjection(d){return Object.fromEntries(Object.entries(d).filter(([k])=>!["recordId","status","documentURL","recipient","customerId"].includes(k)))}
 return {extract,render,publicProjection,email};
})(A);
if(typeof module!=='undefined'&&module.exports)module.exports={...D,adapter:A};