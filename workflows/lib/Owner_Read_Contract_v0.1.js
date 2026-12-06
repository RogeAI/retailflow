// Original shared owner-only wire contract. No API requests or business mutations.
function createOwnerReadContract(DateTime){
 const kinds=['customers.list','leads.list','orders.list','finance.list','tasks.list'];
 const queries=Object.fromEntries(kinds.map(x=>[x,'owner.'+x.split('.')[0]]));
 const statuses=['New','Contacted','Interested','Converted','Follow-up required','Not interested','No response','Unsubscribed'];
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 const check=(x)=>{if(!x)throw Error('INVALID_OWNER_READ')};
 const uid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[45][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x),id=(x,p)=>typeof x==='string'&&x.startsWith(p)&&uid(x.slice(p.length));
 const str=(x,n,empty=false)=>typeof x==='string'&&x.length<=n&&(empty||x.trim().length>0)&&!/[\u0000-\u001f\u007f]/u.test(x),uint=x=>Number.isSafeInteger(x)&&x>=0;
 const email=x=>str(x,254)&&x===x.trim().toLowerCase()&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(x)&&x.split('@')[0].length<=64&&!x.split('@')[0].split('.').some(x=>!x)&&!x.split('@')[1].split('.').some(x=>x.startsWith('-')||x.endsWith('-')||x.length>63);
 function instant(x){check(typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(x)&&Number.isFinite(Date.parse(x)));const ms=Date.parse(x);check(new Date(ms).toISOString().replace('.000Z','Z')===x.replace('.000Z','Z'));return ms}
 const day=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
 const product=x=>typeof x==='string'&&/^PRD-00[123]$/.test(x);
 const url=x=>typeof x==='string'&&/^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]{10,160}\/view$/.test(x);
 const list=(a,fn,cap=10000)=>Array.isArray(a)&&a.length<=cap&&a.every(fn),distinct=a=>new Set(a.map(x=>x.id)).size===a.length;
 function validate(kind,data,nowMs=Date.now()){
  check(kinds.includes(kind)&&obj(data)&&Number.isFinite(nowMs));const t=instant(data.asOf);check(t<=nowMs&&nowMs-t<=120000);
  if(kind==='finance.list'){
   check(exact(data,['asOf','payments','documents','outstandingAg'])&&uint(data.outstandingAg));
   check(list(data.payments,x=>exact(x,['id','orderId','amountAg','status'])&&id(x.orderId,'ORD-')&&x.id==='PAY-'+x.orderId.slice(4)&&uint(x.amountAg)&&x.status==='Confirmed')&&distinct(data.payments));
   const code={'Invoice':'INV','Tax invoice':'TAX','Receipt':'REC'};
   check(list(data.documents,x=>exact(x,['id','orderId','type','status','url'])&&id(x.orderId,'ORD-')&&Object.hasOwn(code,x.type)&&x.id==='DOC-'+x.orderId.slice(4)+'-'+code[x.type]&&['Pending render','Stored','Sent','Delivery failed'].includes(x.status)&&(x.url===null||url(x.url))&&(!['Stored','Sent'].includes(x.status)||x.url!==null)&&(x.status!=='Pending render'||x.url===null))&&distinct(data.documents));return true;
  }
  check(exact(data,['asOf','rows']));let fn;
  if(kind==='customers.list')fn=x=>exact(x,['id','name','email','phone','address'])&&id(x.id,'CUST-')&&str(x.name,200)&&email(x.email)&&str(x.phone,100,true)&&str(x.address,500,true);
  else if(kind==='leads.list')fn=x=>exact(x,['id','name','email','status','consent','consentDate','consentSource','customerId','productInterest'])&&id(x.id,'LEAD-')&&str(x.name,200)&&email(x.email)&&statuses.includes(x.status)&&typeof x.consent==='boolean'&&(x.consentDate===null||day(x.consentDate))&&(x.consentSource===null||str(x.consentSource,500))&&((x.consentDate===null)===(x.consentSource===null))&&(!x.consent||(x.consentDate!==null&&x.status!=='Unsubscribed'))&&(x.customerId===null||id(x.customerId,'CUST-')&&['Converted','Unsubscribed'].includes(x.status))&&(x.status!=='Converted'||x.customerId!==null)&&list(x.productInterest,product,3)&&new Set(x.productInterest).size===x.productInterest.length;
  else if(kind==='orders.list')fn=x=>exact(x,['id','customerId','status','subtotalAg','vatAg','totalAg','lines'])&&id(x.id,'ORD-')&&id(x.customerId,'CUST-')&&['Reserved','Paid','Cancelled'].includes(x.status)&&['subtotalAg','vatAg','totalAg'].every(k=>uint(x[k]))&&BigInt(x.subtotalAg)+BigInt(x.vatAg)===BigInt(x.totalAg)&&list(x.lines,l=>exact(l,['productId','quantity'])&&product(l.productId)&&Number.isSafeInteger(l.quantity)&&l.quantity>0,3)&&x.lines.length>0&&new Set(x.lines.map(l=>l.productId)).size===x.lines.length;
  else fn=x=>exact(x,['id','title','status','priority'])&&id(x.id,'TASK-')&&str(x.title,500)&&['Open','In progress','Completed','Cancelled'].includes(x.status)&&['Low','Medium','High'].includes(x.priority);
  check(list(data.rows,fn)&&distinct(data.rows));if(['customers.list','leads.list'].includes(kind))check(new Set(data.rows.map(x=>x.email)).size===data.rows.length);
  if(kind==='leads.list')check(data.rows.every(x=>x.consentDate===null||x.consentDate<=DateTime.fromMillis(t,{zone:'Asia/Jerusalem'}).toISODate()));
  return true;
 }
 function filter(kind,data,payload){check(kinds.includes(kind));if(!['customers.list','leads.list'].includes(kind))return JSON.parse(JSON.stringify(data));check(exact(payload,[])||exact(payload,['search']));const q=Object.hasOwn(payload,'search')?payload.search:'';check(str(q,200,true));const needle=q.trim().normalize('NFC').toLowerCase();return{asOf:data.asOf,rows:data.rows.filter(x=>!needle||[x.id,x.name,x.email].some(v=>v.normalize('NFC').toLowerCase().includes(needle))).map(x=>JSON.parse(JSON.stringify(x)))}}
 return{kinds,queries,statuses,obj,exact,check,uid,id,str,uint,email,instant,day,product,url,list,distinct,validate,filter};
}
// Source projection is included only in the trusted snapshot workflow.
function projectOwnerRead(A,cfg,pages,query,asOf,DateTime,ledger){
 const P=createOwnerReadContract(DateTime),{check,id,str,email,product,url}=P;const kind=Object.keys(P.queries).find(k=>P.queries[k]===query);check(kind);const cache={},indexes={};const rows=t=>cache[t]??(cache[t]=A.collect(cfg,t,pages[t]));const index=t=>indexes[t]??(indexes[t]=new Map(rows(t).map(r=>[r.id,r])));
 const text=(v,n,empty=false)=>{if(empty&&(v===undefined||v===null||v===''))return '';check(str(v,n,empty));return v};
 const address=v=>{const s=text(v,254).trim().toLowerCase();check(email(s));return s};
 const link=(value,table,optional=false)=>{if(optional&&(value===undefined||value===null||Array.isArray(value)&&value.length===0))return null;check(Array.isArray(value)&&value.length===1&&index(table).has(value[0]));const f=index(table).get(value[0]).fields;return f[table==='Customers'?'CustomerID':table==='Orders'?'OrderID':'ProductID']};
 const sorted=a=>a.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0),keys=t=>{const r=rows(t);check(r.length<=10000);return r};
 if(kind==='customers.list')return{rows:sorted(keys('Customers').map(({fields:f})=>({id:f.CustomerID,name:text(f.Name,200),email:address(f.Email),phone:text(f.Phone,100,true),address:text(f.Address,500,true)})))};
 if(kind==='leads.list')return{rows:sorted(keys('Leads').map(({fields:f})=>{const consent=f.MarketingConsent===undefined?false:f.MarketingConsent;check(typeof consent==='boolean');let consentDate=null,consentSource=null;if(f.ConsentDate!==undefined&&f.ConsentDate!==null&&f.ConsentDate!==''){const dt=DateTime.fromISO(f.ConsentDate,{setZone:true});check(typeof f.ConsentDate==='string'&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(f.ConsentDate)&&dt.isValid&&dt.toMillis()<=P.instant(asOf));consentDate=dt.setZone('Asia/Jerusalem').toISODate()}if(f.ConsentSource!==undefined&&f.ConsentSource!==null&&f.ConsentSource!=='')consentSource=text(f.ConsentSource,500);const interest=f.ProductInterest??[];check(Array.isArray(interest)&&interest.length<=3&&new Set(interest).size===interest.length);const products=index('Products');const productInterest=interest.map(rid=>{check(products.has(rid));const pid=products.get(rid).fields.ProductID;check(product(pid));return pid}).sort();return{id:f.LeadID,name:text(f.Name,200),email:address(f.Email),status:f.Status,consent,consentDate,consentSource,customerId:link(f.CustomerID,'Customers',true),productInterest}}))};
 if(kind==='orders.list'){const itemsByOrder=new Map();for(const item of rows('OrderItems')){const key=item.fields.OrderID[0];const group=itemsByOrder.get(key)??[];group.push(item);itemsByOrder.set(key,group)}const ordersById=new Map(ledger.orders.map(x=>[x.id,x]));return{rows:sorted(keys('Orders').map(({id:rid,fields:f})=>({id:f.OrderID,customerId:link(f.CustomerID,'Customers'),status:f.Status,subtotalAg:ordersById.get(f.OrderID).subtotalAg,vatAg:ordersById.get(f.OrderID).vatAg,totalAg:ordersById.get(f.OrderID).totalAg,lines:(itemsByOrder.get(rid)??[]).map(({fields:l})=>({productId:link(l.ProductID,'Products'),quantity:l.Quantity})).sort((a,b)=>a.productId<b.productId?-1:a.productId>b.productId?1:0)})))}}
 if(kind==='tasks.list')return{rows:sorted(keys('Tasks').map(({fields:f})=>({id:f.TaskID,title:text(f.Title,500),status:f.Status,priority:f.Priority})))};
 const paymentsById=new Map(ledger.payments.map(x=>[x.id,x]));return{payments:sorted(keys('Payments').map(({fields:f})=>({id:f.PaymentID,orderId:link(f.OrderID,'Orders'),amountAg:paymentsById.get(f.PaymentID).amountAg,status:f.Status}))),documents:sorted(keys('FinancialDocuments').map(({fields:f})=>({id:f.DocumentID,orderId:link(f.OrderID,'Orders'),type:f.DocumentType,status:f.Status,url:f.DocumentURL===undefined||f.DocumentURL===null||f.DocumentURL===''?null:text(f.DocumentURL,1000)})))};
}
if(typeof module!=='undefined')module.exports={createOwnerReadContract,projectOwnerRead};
