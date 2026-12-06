"""Server-side gateway contract and safety guards; no direct database access."""
from __future__ import annotations
import math
import json
from copy import deepcopy
import re
import time
from datetime import datetime, timezone, date
from zoneinfo import ZoneInfo
from urllib.parse import urlsplit
from uuid import UUID, uuid4

READS = frozenset({'dashboard.read','customers.list','leads.list','orders.list', 'inventory.list','finance.list','tasks.list','manager.chat'})
WRITES = frozenset({'customer.create','customer.update','lead.register','lead.update','lead.unsubscribe','lead.convert','order.create','order.pay','order.cancel','inventory.replenish','inventory.adjust','task.update'})
STATUS_HTTP = {'ok':(200,),'rejected':(400,422),'conflict':(409,),'busy':(409,),'in_progress':(409,),'recovery_required':(503,),'outcome_unknown':(503,)}

PRODUCT_IDS = frozenset({'PRD-001','PRD-002','PRD-003'})

def normalize_product_interest(value):
    if not isinstance(value,list) or len(value)>3 or any(not isinstance(x,str) or x not in PRODUCT_IDS for x in value) or len(set(value))!=len(value):
        raise ValueError('Invalid product interest selection')
    return sorted(value)

def product_interest_options(data):
    if not isinstance(data,dict) or not isinstance(data.get('rows'),list) or len(data['rows'])!=3:
        raise ValueError('Product catalogue unavailable')
    options={}; seen=set()
    for row in data['rows']:
        if not isinstance(row,dict) or not isinstance(row.get('id'),str) or row['id'] not in PRODUCT_IDS or row['id'] in seen or not isinstance(row.get('name'),str) or not row['name'].strip() or type(row.get('active')) is not bool:
            raise ValueError('Invalid product catalogue')
        seen.add(row['id'])
        if row['active']: options[row['id']]=row['name']
    return dict(sorted(options.items()))

def owner_allowed(claims, issuer, subject, now):
    exp=claims.get('exp')
    return bool(issuer and subject and claims.get('iss')==issuer and claims.get('sub')==subject and isinstance(exp,(int,float)) and not isinstance(exp,bool) and math.isfinite(exp) and exp>now)

def request(kind,payload,operation_id=None):
    if kind not in READS|WRITES or not isinstance(payload,dict): raise ValueError('Unsupported request')
    if kind=='lead.register' and 'productInterest' in payload:
        payload=dict(payload); selected=normalize_product_interest(payload.pop('productInterest'))
        if selected: payload['productInterest']=selected
    uid=UUID(operation_id) if operation_id else uuid4()
    if uid.version!=4: raise ValueError('Invalid operation ID')
    return {'operationId':str(uid),'kind':kind,'payload':payload}

def unknown(req):
    return {'requestId':req['operationId'],'status':'outcome_unknown','data':None}


OWNER_READS = frozenset({'customers.list','leads.list','orders.list','finance.list','tasks.list'})
LEAD_STATUSES = frozenset({'New','Contacted','Interested','Converted','Follow-up required','Not interested','No response','Unsubscribed'})

def _now_ms():
    return time.time() * 1000

def validate_owner_read(kind, data, now_ms=None):
    """Exact owner-only wire contract. Validation never substitutes missing facts."""
    def check(ok):
        if not ok: raise ValueError('Invalid owner read response')
    def exact(v, keys): return isinstance(v, dict) and set(v) == set(keys.split())
    def uid(v, prefix): return isinstance(v,str) and re.fullmatch(re.escape(prefix)+r'[a-f0-9]{8}-[a-f0-9]{4}-[45][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}',v) is not None
    def text(v,n,empty=False): return isinstance(v,str) and len(v.encode('utf-16-le'))//2<=n and (empty or bool(v.strip())) and re.search(r'[\x00-\x1f\x7f]',v) is None
    def uint(v): return type(v) is int and 0<=v<=2**53-1
    def email(v):
        if not text(v,254) or v!=v.strip().lower() or not re.fullmatch(r"[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+",v): return False
        local,host=v.split('@')
        return len(local)<=64 and all(local.split('.')) and all(len(x)<=63 and not x.startswith('-') and not x.endswith('-') for x in host.split('.'))
    def rows(v,fn,cap=10000): return isinstance(v,list) and len(v)<=cap and all(fn(x) for x in v)
    def distinct(v): return len({x['id'] for x in v})==len(v)
    def day(v):
        try: return isinstance(v,str) and re.fullmatch(r'\d{4}-\d\d-\d\d',v) is not None and date.fromisoformat(v).isoformat()==v
        except ValueError: return False
    def url(v): return isinstance(v,str) and re.fullmatch(r'https://drive\.google\.com/file/d/[A-Za-z0-9_-]{10,160}/view',v) is not None
    check(kind in OWNER_READS and isinstance(data,dict))
    dt=_fresh_asof(data.get('asOf'),now_ms)
    if kind=='finance.list':
        check(exact(data,'asOf payments documents outstandingAg') and uint(data['outstandingAg']))
        def payment(x): return exact(x,'id orderId amountAg status') and uid(x['orderId'],'ORD-') and x['id']=='PAY-'+x['orderId'][4:] and uint(x['amountAg']) and x['status']=='Confirmed'
        codes={'Invoice':'INV','Tax invoice':'TAX','Receipt':'REC'}
        def document(x):
            return exact(x,'id orderId type status url') and uid(x['orderId'],'ORD-') and isinstance(x['type'],str) and x['type'] in codes and x['id']=='DOC-'+x['orderId'][4:]+'-'+codes[x['type']] and isinstance(x['status'],str) and x['status'] in {'Pending render','Stored','Sent','Delivery failed'} and (x['url'] is None or url(x['url'])) and (x['status'] not in {'Stored','Sent'} or x['url'] is not None) and (x['status']!='Pending render' or x['url'] is None)
        check(rows(data['payments'],payment) and distinct(data['payments']) and rows(data['documents'],document) and distinct(data['documents']))
        return True
    check(exact(data,'asOf rows'))
    def customer(x): return exact(x,'id name email phone address') and uid(x['id'],'CUST-') and text(x['name'],200) and email(x['email']) and text(x['phone'],100,True) and text(x['address'],500,True)
    def lead(x):
        return exact(x,'id name email status consent consentDate consentSource customerId productInterest') and uid(x['id'],'LEAD-') and text(x['name'],200) and email(x['email']) and isinstance(x['status'],str) and x['status'] in LEAD_STATUSES and type(x['consent']) is bool and (x['consentDate'] is None or day(x['consentDate']) and x['consentDate']<=dt.astimezone(ZoneInfo('Asia/Jerusalem')).date().isoformat()) and (x['consentSource'] is None or text(x['consentSource'],500)) and ((x['consentDate'] is None)==(x['consentSource'] is None)) and (not x['consent'] or x['consentDate'] is not None and x['status']!='Unsubscribed') and (x['customerId'] is None or uid(x['customerId'],'CUST-') and x['status'] in {'Converted','Unsubscribed'}) and (x['status']!='Converted' or x['customerId'] is not None) and rows(x['productInterest'],lambda v:isinstance(v,str) and v in PRODUCT_IDS,3) and len(set(x['productInterest']))==len(x['productInterest'])
    def order(x):
        return exact(x,'id customerId status subtotalAg vatAg totalAg lines') and uid(x['id'],'ORD-') and uid(x['customerId'],'CUST-') and isinstance(x['status'],str) and x['status'] in {'Reserved','Paid','Cancelled'} and all(uint(x[k]) for k in ('subtotalAg','vatAg','totalAg')) and x['subtotalAg']+x['vatAg']==x['totalAg'] and rows(x['lines'],lambda l:exact(l,'productId quantity') and isinstance(l['productId'],str) and l['productId'] in PRODUCT_IDS and type(l['quantity']) is int and 0<l['quantity']<=2**53-1,3) and bool(x['lines']) and len({l['productId'] for l in x['lines']})==len(x['lines'])
    def task(x): return exact(x,'id title status priority') and uid(x['id'],'TASK-') and text(x['title'],500) and isinstance(x['status'],str) and x['status'] in {'Open','In progress','Completed','Cancelled'} and isinstance(x['priority'],str) and x['priority'] in {'Low','Medium','High'}
    check(rows(data['rows'],{'customers.list':customer,'leads.list':lead,'orders.list':order,'tasks.list':task}[kind]) and distinct(data['rows']))
    if kind in {'customers.list','leads.list'}: check(len({x['email'] for x in data['rows']})==len(data['rows']))
    return True

def expected_reference(req):
    k,p,op=req['kind'],req['payload'],req['operationId']
    if k=='customer.create': return 'CUST-'+op
    if k=='customer.update': return p['customerId']
    if k=='lead.register': return 'LEAD-'+op
    if k in {'lead.update','lead.unsubscribe','lead.convert'}: return p['leadId']
    if k=='order.create': return 'ORD-'+op
    if k in {'order.pay','order.cancel'}: return p['orderId']
    if k in {'inventory.replenish','inventory.adjust'}: return 'MOV-'+op+'-'+p['productId']
    if k=='task.update': return p['taskId']
    raise ValueError('Not a mutation')

def _fresh_asof(value, now_ms=None):
    if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z',value):
        raise ValueError('Invalid observation time')
    dt=datetime.fromisoformat(value.replace('Z','+00:00'))
    now_ms=_now_ms() if now_ms is None else now_ms
    if isinstance(now_ms,bool) or not isinstance(now_ms,(int,float)) or not math.isfinite(now_ms) or not 0<=now_ms-dt.timestamp()*1000<=120000:
        raise ValueError('Stale observation')
    return dt

def validate_summary_read(kind,data,now_ms=None):
    """Mirror the existing gateway projection, never fill in missing business facts."""
    def ck(ok):
        if not ok: raise ValueError('Invalid read response')
    def exact(v,keys): return isinstance(v,dict) and set(v)==set(keys.split())
    def uint(v): return type(v)is int and 0<=v<=2**53-1
    def sint(v): return type(v)is int and abs(v)<=2**53-1
    def text(v,n): return isinstance(v,str) and bool(v.strip()) and len(v.encode('utf-16-le'))//2<=n and re.search(r'[\x00-\x1f\x7f]',v)is None
    def array(v,fn,cap): return isinstance(v,list) and len(v)<=cap and all(fn(x)for x in v)
    def ratio(v): return v is None or type(v)in(int,float)and math.isfinite(v)and v<=1
    ck(isinstance(data,dict));_fresh_asof(data.get('asOf'),now_ms)
    if kind=='manager.chat':
        answer=data.get('answer');ck(exact(data,'asOf answer')and isinstance(answer,str)and bool(answer.strip())and len(answer.encode('utf-16-le'))//2<=3500 and re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]',answer)is None)
    elif kind=='inventory.list':
        def row(v):return exact(v,'id name priceAg physical reserved available threshold active')and isinstance(v['id'],str)and v['id']in PRODUCT_IDS and text(v['name'],200)and all(uint(v[k])for k in ['priceAg','physical','reserved','available','threshold'])and type(v['active'])is bool and v['physical']-v['reserved']==v['available']
        ck(exact(data,'asOf rows')and array(data['rows'],row,3)and len(data['rows'])==3 and len({v['id']for v in data['rows']})==3)
    else:
        ck(kind=='dashboard.read'and exact(data,'asOf revenueAg grossProfitAg grossMargin outstandingAg conversionRate paidOrders openTasks bestSelling inventory productSales leadStatuses alerts openTaskRows'))
        ck(uint(data['revenueAg'])and sint(data['grossProfitAg'])and data['grossProfitAg']<=data['revenueAg']and ratio(data['grossMargin'])and (data['grossMargin']is None if data['revenueAg']==0 else data['grossMargin']==data['grossProfitAg']/data['revenueAg'])and uint(data['outstandingAg'])and ratio(data['conversionRate'])and (data['conversionRate']is None or data['conversionRate']>=0)and uint(data['paidOrders'])and uint(data['openTasks']))
        ck(array(data['bestSelling'],lambda v:isinstance(v,str)and v in PRODUCT_IDS,3)and len(set(data['bestSelling']))==len(data['bestSelling']))
        ck(array(data['inventory'],lambda v:exact(v,'name available')and text(v['name'],200)and uint(v['available']),3)and len(data['inventory'])==3)
        ck(array(data['productSales'],lambda v:exact(v,'name quantity')and text(v['name'],200)and uint(v['quantity']),3)and len(data['productSales'])==3)
        ck(all(x['name']==y['name']for x,y in zip(data['inventory'],data['productSales'])))
        ck(isinstance(data['leadStatuses'],dict)and all(k in LEAD_STATUSES and uint(v)for k,v in data['leadStatuses'].items()))
        ck(array(data['alerts'],lambda v:exact(v,'product available threshold')and text(v['product'],200)and uint(v['available'])and uint(v['threshold'])and v['available']<=v['threshold'],3))
        ck(array(data['openTaskRows'],lambda v:exact(v,'title status priority')and text(v['title'],500)and isinstance(v['status'],str)and v['status']in {'Open','In progress'}and isinstance(v['priority'],str)and v['priority']in {'Low','Medium','High'},10000)and len(data['openTaskRows'])==data['openTasks'])
        maximum=max(x['quantity']for x in data['productSales']);ck(data['bestSelling']==(['PRD-00'+str(i+1)for i,x in enumerate(data['productSales'])if x['quantity']==maximum]if maximum else []))
    return True

def validate_response(req,code,body):
    if not isinstance(body,dict) or set(body)!={'requestId','status','data'} or body['requestId']!=req['operationId'] or not isinstance(body['status'],str) or type(code)is not int or code not in STATUS_HTTP.get(body['status'],()):
        return unknown(req)
    if body['status']=='ok':
        data=body['data']
        if not isinstance(data,dict): return unknown(req)
        if req['kind'] in READS:
            try: (validate_owner_read if req['kind'] in OWNER_READS else validate_summary_read)(req['kind'],data)
            except (ValueError,TypeError,KeyError,OverflowError,UnicodeError): return unknown(req)
        if req['kind'] in WRITES:
            try:
                if set(data)!={'reference'} or data['reference']!=expected_reference(req): return unknown(req)
            except (KeyError,TypeError,ValueError): return unknown(req)
    elif body['data'] is not None: return unknown(req)
    return body

class Gateway:
    """Use only after deployment approval. One request, no automatic retries."""
    def __init__(self,url,key,authorize,transport=None):
        u=urlsplit(url)
        if u.scheme!='https' or not u.hostname or u.username or u.password or u.fragment or u.query or not key or key.startswith('<'):
            raise ValueError('Invalid gateway configuration')
        self.url,self.key,self.authorize,self.transport=url,key,authorize,transport
    def call(self,req,*,receipt_saved=False):
        if req.get('kind')in WRITES and receipt_saved is not True: raise ValueError('Save recovery receipt before dispatch')
        if not self.authorize(): raise PermissionError('Owner authorization required')
        import requests
        try:
            post=self.transport or requests.post
            r=post(self.url,json=req,headers={'X-ERP-Gateway-Key':self.key,'Accept':'application/json'},timeout=(5,60),verify=True,allow_redirects=False)
            return validate_response(req,r.status_code,r.json())
        except (requests.RequestException,ValueError,TypeError):
            return unknown(req)

def parse_recovery_receipt(raw,now_ms=None):
    """An opaque locator only. It cannot authorize, reconstruct or replay a request."""
    def unique(pairs):
        out={}
        for k,v in pairs:
            if k in out: raise ValueError('Duplicate receipt key')
            out[k]=v
        return out
    if not isinstance(raw,(str,bytes)) or len(raw.encode('utf-8')if isinstance(raw,str)else raw)>1024:
        raise ValueError('Invalid recovery receipt')
    v=json.loads(raw,object_pairs_hook=unique)
    if not isinstance(v,dict) or set(v)!={'schemaVersion','operationId','kind','preparedAt'} or type(v['schemaVersion'])is not int or v['schemaVersion']!=1 or not isinstance(v['kind'],str) or v['kind']not in WRITES:
        raise ValueError('Invalid recovery receipt')
    op=v['operationId']
    if not isinstance(op,str) or not re.fullmatch(r'[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}',op):
        raise ValueError('Invalid receipt identity')
    stamp=v['preparedAt']
    if not isinstance(stamp,str) or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z',stamp):
        raise ValueError('Invalid receipt time')
    t=datetime.fromisoformat(stamp.replace('Z','+00:00')).timestamp()*1000
    now_ms=_now_ms()if now_ms is None else now_ms
    if type(now_ms)not in(int,float)or not math.isfinite(now_ms)or t>now_ms: raise ValueError('Future receipt')
    return v

class PendingMutation:
    """Manual Phase 1 session gate. A restored receipt can never be resent."""
    def __init__(self):
        self.pending=None;self.last_status=None;self.receipt=None;self.receipt_saved=False;self.last_local_ack=None
    def begin(self,kind,payload,*,prior_reviewed=False):
        if self.pending is not None or self.receipt is not None: raise ValueError('Reconcile outstanding operation first')
        if prior_reviewed is not True: raise ValueError('Review outstanding recovery records first')
        if kind not in WRITES: raise ValueError('Not a mutation')
        self.pending=deepcopy(request(kind,payload));self.last_status=None;self.receipt_saved=False
        self.receipt={'schemaVersion':1,'operationId':self.pending['operationId'],'kind':kind,'preparedAt':datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')}
        return deepcopy(self.pending)
    def receipt_json(self):
        if self.receipt is None: raise ValueError('No receipt')
        return json.dumps(self.receipt,separators=(',',':'))
    def acknowledge_saved_receipt(self,operation_id):
        if self.pending is None or operation_id!=self.pending['operationId']: raise ValueError('Receipt mismatch')
        self.receipt_saved=True
    def mark_dispatched(self):
        if self.pending is None or not self.receipt_saved or self.last_status not in (None,'busy'): raise ValueError('Dispatch is not permitted')
        self.last_status='in_progress'
        return deepcopy(self.pending)
    def finish(self,response):
        if self.pending is None: raise ValueError('No prepared request')
        status=response.get('status')if isinstance(response,dict)else None
        codes=STATUS_HTTP.get(status,())if isinstance(status,str)else ()
        normalized=validate_response(self.pending,codes[0]if codes else 0,response)
        self.last_status=normalized['status']
        if self.last_status in {'ok','rejected'}:
            self.pending=None;self.receipt=None;self.receipt_saved=False
        return normalized
    def restore(self,raw):
        if self.pending is not None or self.receipt is not None: raise ValueError('Resolve existing receipt first')
        self.receipt=parse_recovery_receipt(raw);self.last_status='recovery_required';self.receipt_saved=False
    def acknowledge_manual_reconciliation(self,operation_id,evidence_ref):
        # Owner attestation clears this local display only. It never changes/verifies the journal or grants replay authority.
        if self.receipt is None or operation_id!=self.receipt['operationId'] or not isinstance(evidence_ref,str) or not re.fullmatch(r'EV:[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}:[a-f0-9]{64}',evidence_ref):
            raise ValueError('Manual reconciliation identity/evidence required')
        self.last_local_ack={'operationId':operation_id,'evidenceRef':evidence_ref}
        self.pending=None;self.receipt=None;self.receipt_saved=False;self.last_status=None
