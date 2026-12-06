"""Isolated in-memory mock gateway. Synthetic demo only, not business authority."""
from copy import deepcopy
from erp_client import READS, WRITES, normalize_product_interest

ASOF='2026-11-29T10:00:00Z'
CID='CUST-12345678-1234-4abc-8abc-1234567890ab'
LID='LEAD-22345678-1234-4abc-8abc-1234567890ab'
OID='ORD-32345678-1234-4abc-8abc-1234567890ab'
TID='TASK-42345678-1234-4abc-8abc-1234567890ab'

def initial():
    return {'customers':[{'id':CID,'name':'Example Customer','email':'customer@example.invalid','phone':'','address':''}],
      'leads':[{'id':LID,'name':'Example Lead','email':'lead@example.invalid','status':'Interested','consent':True,'consentDate':'2026-11-25','consentSource':'Synthetic consent','createdDate':'2026-11-29','customerId':None,'productInterest':[]}],
      'products':[{'id':'PRD-001','name':'Monitor','priceAg':59900,'costAg':35000,'physical':99,'reserved':0,'threshold':10,'active':True},{'id':'PRD-002','name':'Keyboard','priceAg':8900,'costAg':4500,'physical':98,'reserved':0,'threshold':10,'active':True},{'id':'PRD-003','name':'Mouse','priceAg':6900,'costAg':3500,'physical':100,'reserved':0,'threshold':10,'active':True}],
      'orders':[{'id':OID,'customerId':CID,'status':'Paid','subtotalAg':77700,'vatAg':13986,'totalAg':91686,'costAg':44000,'lines':[{'productId':'PRD-001','quantity':1},{'productId':'PRD-002','quantity':2}]}],
      'payments':[{'id':'PAY-'+OID[4:],'orderId':OID,'amountAg':91686,'status':'Confirmed'}],
      'documents':[{'id':'DOC-'+OID[4:]+'-'+x,'orderId':OID,'type':y,'status':'Simulated','url':None} for x,y in [('INV','Invoice'),('TAX','Tax invoice'),('REC','Receipt')]],
      'tasks':[{'id':TID,'title':'Review synthetic enquiry','status':'Open','priority':'Medium'}]}

class DemoGateway:
    def __init__(self): self.state=initial(); self.journal={}
    def call(self,req):
        rid=req['operationId']; kind=req['kind']; p=req['payload']
        if rid in self.journal:
            old,res=self.journal[rid]
            return deepcopy(res) if old==req else {'requestId':rid,'status':'conflict','data':None}
        before=deepcopy(self.state)
        try:
            if kind in READS: data=self.read(kind,p)
            elif kind in WRITES: data={'reference':self.write(kind,p,rid)}
            else: raise ValueError('Unknown route')
            res={'requestId':rid,'status':'ok','data':data}
        except (ValueError,KeyError,StopIteration,TypeError):
            self.state=before;res={'requestId':rid,'status':'rejected','data':None}
        self.journal[rid]=(deepcopy(req),deepcopy(res));return res
    def read(self,kind,p):
        s=self.state
        if kind=='dashboard.read':return self.dashboard(p)
        if kind=='manager.chat':
            if not isinstance(p.get('message',''),str):raise ValueError('Invalid message')
            d=self.dashboard({});return {'answer':f"Synthetic report fixture: revenue ₪{d['revenueAg']/100:,.2f}; gross profit ₪{d['grossProfitAg']/100:,.2f}; outstanding ₪{d['outstandingAg']/100:,.2f}. No live AI call.",'asOf':ASOF,'fixture':True}
        if kind=='finance.list': return {'asOf':ASOF,'payments':deepcopy(s['payments']),'documents':deepcopy(s['documents']),'outstandingAg':sum(o['totalAg'] for o in s['orders'] if o['status']=='Reserved')}
        key={'customers.list':'customers','leads.list':'leads','orders.list':'orders','inventory.list':'products','tasks.list':'tasks'}[kind]
        rows=deepcopy(s[key]);
        if key=='products':
            for r in rows: r['available']=r['physical']-r['reserved']
        q=p.get('search','').lower().strip();rows=[r for r in rows if not q or q in str(r).lower()]
        return {'asOf':ASOF,'rows':rows}
    def dashboard(self,p):
        # Only the mock service calculates synthetic fixture results; live UI uses WF-MGR-02.
        s=self.state; day='2026-11-29'; start=p.get('startDate',day);end=p.get('endDate',day)
        from datetime import date
        if date.fromisoformat(start)>date.fromisoformat(end):raise ValueError('Period')
        paid=[o for o in s['orders'] if o['status']=='Paid' and start<=day<=end]
        revenue=sum(o['subtotalAg'] for o in paid);cost=sum(o['costAg'] for o in paid)
        sold={p['id']:0 for p in s['products']}
        for o in paid:
            for l in o['lines']:sold[l['productId']]+=l['quantity']
        maximum=max(sold.values(),default=0)
        cohort=[l for l in s['leads'] if start<=l['createdDate']<=end];statuses={}
        for l in s['leads']:statuses[l['status']]=statuses.get(l['status'],0)+1
        return {'asOf':ASOF,'revenueAg':revenue,'grossProfitAg':revenue-cost,'grossMargin':(revenue-cost)/revenue if revenue else None,'outstandingAg':sum(o['totalAg'] for o in s['orders'] if o['status']=='Reserved'),'conversionRate':sum(bool(l['customerId']) for l in cohort)/len(cohort) if cohort else None,'paidOrders':len(paid),'openTasks':sum(t['status'] in ('Open','In progress') for t in s['tasks']),'bestSelling':[id for id,n in sold.items() if maximum and n==maximum],'inventory':[{'name':p['name'],'available':p['physical']-p['reserved']} for p in s['products']],'leadStatuses':statuses,'productSales':[{'name':p['name'],'quantity':sold[p['id']]} for p in s['products']],'alerts':[{'product':p['name'],'available':p['physical']-p['reserved'],'threshold':p['threshold']} for p in s['products'] if p['active'] and p['physical']-p['reserved']<=p['threshold']],'openTaskRows':[{'title':t['title'],'status':t['status'],'priority':t['priority']} for t in s['tasks'] if t['status'] in ('Open','In progress')],'fixture':True}
    def write(self,k,p,operation_id):
        s=self.state; find=lambda key,id:next(x for x in s[key] if x['id']==id)
        def nonblank(v):
            if not isinstance(v,str) or not v.strip(): raise ValueError('Required')
            return v.strip()
        def qty(v):
            if type(v) is not int or v<=0:raise ValueError('Quantity')
            return v
        if k in {'customer.create','lead.register'}:
            key='customers' if k=='customer.create' else 'leads'; email=nonblank(p['email']).lower()
            if '@' not in email or any(x['email'].lower()==email for x in s[key]):raise ValueError('Duplicate/invalid email')
            id=('CUST-' if key=='customers' else 'LEAD-')+operation_id; row={'id':id,'name':nonblank(p['name']),'email':email}
            if key=='customers':row.update(phone=p.get('phone',''),address=p.get('address',''))
            else:
                if p['consent'] and not (p.get('consentDate') and p.get('consentSource')):raise ValueError('Consent evidence')
                interests=normalize_product_interest(p.get('productInterest',[]))
                if any(not find('products',x)['active'] for x in interests):raise ValueError('Inactive product interest')
                row.update(status='New',consent=p['consent'],consentDate=p.get('consentDate'),consentSource=p.get('consentSource'),createdDate='2026-11-29',customerId=None,productInterest=interests)
            s[key].append(row);return id
        if k=='customer.update':
            row=find('customers',p['customerId']);email=nonblank(p['email']).lower()
            if any(x['id']!=row['id'] and x['email'].lower()==email for x in s['customers']):raise ValueError('Duplicate')
            row.update(name=nonblank(p['name']),email=email,phone=p['phone'],address=p['address']);return row['id']
        if k in {'lead.update','lead.unsubscribe','lead.convert'}:
            row=find('leads',p['leadId'])
            if k=='lead.convert':
                if p.get('ownerConfirmed') is not True or row['status']!='Interested' or row['customerId']:raise ValueError('Ineligible')
                matches=[x for x in s['customers'] if x['email']==row['email']]
                if len(matches)>1:raise ValueError('Ambiguous')
                cid=matches[0]['id'] if matches else self.write('customer.create',{'name':row['name'],'email':row['email'],'phone':'','address':''},operation_id);row.update(customerId=cid,status='Converted');return row['id']
            if k=='lead.unsubscribe' or not p['consent']:row.update(consent=False,status='Unsubscribed');return row['id']
            if row['status']=='Unsubscribed' or not p.get('consentDate') or not p.get('consentSource'):raise ValueError('Consent')
            row.update(consent=True,consentDate=p['consentDate'],consentSource=p['consentSource']);return row['id']
        if k=='order.create':
            find('customers',p['customerId']); lines=p['lines'];net=0;cost=0
            if not lines or len({x['productId'] for x in lines})!=len(lines):raise ValueError('Lines')
            for l in lines:
                r=find('products',l['productId']);n=qty(l['quantity'])
                if not r['active'] or n>r['physical']-r['reserved']:raise ValueError('Stock')
                r['reserved']+=n;net+=r['priceAg']*n;cost+=r['costAg']*n
            id='ORD-'+operation_id;vat=(net*1800+5000)//10000;s['orders'].append({'id':id,'customerId':p['customerId'],'status':'Reserved','subtotalAg':net,'vatAg':vat,'totalAg':net+vat,'costAg':cost,'lines':deepcopy(lines)});s['documents'].append({'id':'DOC-'+id[4:]+'-INV','orderId':id,'type':'Invoice','status':'Simulated','url':None});return id
        if k in {'order.pay','order.cancel'}:
            o=find('orders',p['orderId'])
            if o['status']!='Reserved' or (k=='order.pay' and p['amountAg']!=o['totalAg']):raise ValueError('Order not eligible')
            for l in o['lines']:
                r=find('products',l['productId']);r['reserved']-=l['quantity']
                if k=='order.pay':r['physical']-=l['quantity']
            o['status']='Paid' if k=='order.pay' else 'Cancelled'
            if k=='order.pay':
                s['payments'].append({'id':'PAY-'+o['id'][4:],'orderId':o['id'],'amountAg':o['totalAg'],'status':'Confirmed'})
                for x,y in [('TAX','Tax invoice'),('REC','Receipt')]:s['documents'].append({'id':'DOC-'+o['id'][4:]+'-'+x,'orderId':o['id'],'type':y,'status':'Simulated','url':None})
            return o['id']
        if k in {'inventory.replenish','inventory.adjust'}:
            r=find('products',p['productId']); delta=qty(p['quantity']) if k=='inventory.replenish' else p['delta']
            if type(delta) is not int or delta==0 or r['physical']+delta<r['reserved']:raise ValueError('Stock')
            if k=='inventory.adjust':nonblank(p['reason'])
            r['physical']+=delta
            return 'MOV-'+operation_id+'-'+r['id']
        if k=='task.update':
            r=find('tasks',p['taskId'])
            if r['status'] not in {'Open','In progress'} or p['status'] not in {'Open','In progress','Completed','Cancelled'}:raise ValueError('Task state')
            r['status']=p['status'];return r['id']
        raise ValueError('Unsupported mutation')
