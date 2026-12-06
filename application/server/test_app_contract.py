import unittest
import sys,types
from unittest.mock import patch
from erp_client import Gateway, PendingMutation, owner_allowed, request, validate_response, product_interest_options
from demo_gateway import DemoGateway, CID, LID, TID

class AppChecks(unittest.TestCase):
    def setUp(self): self.d=DemoGateway()
    def call(self,k,p=None): return self.d.call(request(k,p or {}))
    def create_order(self,n=1): return self.call('order.create',{'customerId':CID,'lines':[{'productId':'PRD-001','quantity':n}]})
    def test_01_owner_claims(self):
        c={'iss':'issuer','sub':'owner','exp':101};self.assertTrue(owner_allowed(c,'issuer','owner',100));self.assertFalse(owner_allowed(c,'issuer','wrong',100));self.assertFalse(owner_allowed(c,'issuer','owner',101));self.assertFalse(owner_allowed({},'issuer','owner',100))
    def test_02_invalid_gateway(self):
        for u in ['http://example.invalid','https://u:p@example.invalid','https://example.invalid?x=1']:
            with self.assertRaises(ValueError): Gateway(u,'test',lambda:True)
    def test_03_no_unauthorized_transport(self):
        def forbidden(*a,**k):self.fail('Transport called')
        with self.assertRaises(PermissionError):Gateway('https://example.invalid','test',lambda:False,forbidden).call(request('dashboard.read',{}))
    def test_04_transport_options_and_response(self):
        req=request('customer.create',{});result={'requestId':req['operationId'],'status':'ok','data':{'reference':'CUST-'+req['operationId']}}
        class R:
            status_code=200
            def json(self):return result
        def transport(url,**kwargs):
            self.assertEqual(kwargs['json'],req);self.assertTrue(kwargs['verify']);self.assertFalse(kwargs['allow_redirects']);self.assertEqual(kwargs['timeout'],(5,60));return R()
        with patch.dict(sys.modules,{'requests':types.SimpleNamespace(post=transport,RequestException=OSError)}):
            self.assertEqual(Gateway('https://example.invalid','test',lambda:True,transport).call(req,receipt_saved=True),result)
    def test_05_wrong_or_default_response(self):
        r=request('order.cancel',{});self.assertEqual(validate_response(r,200,{'message':'Workflow started'})['status'],'outcome_unknown');self.assertEqual(validate_response(r,200,{'requestId':'other','status':'ok','data':{}})['status'],'outcome_unknown')
    def test_06_pending_id_retained(self):
        m=PendingMutation();r=m.begin('order.cancel',{},prior_reviewed=True);m.finish({'requestId':r['operationId'],'status':'outcome_unknown','data':None});self.assertEqual(m.pending,r)
        with self.assertRaises(ValueError):m.begin('order.cancel',{},prior_reviewed=True)
        m.finish({'requestId':r['operationId'],'status':'rejected','data':None});self.assertIsNone(m.pending)
    def test_07_all_eight_reads(self):
        for k in ['dashboard.read','customers.list','leads.list','orders.list','inventory.list','finance.list','tasks.list','manager.chat']: self.assertEqual(self.call(k)['status'],'ok')
    def test_08_create_update_customer(self):
        r=self.call('customer.create',{'name':'Test','email':'t@example.invalid','phone':'','address':''});self.assertEqual(r['status'],'ok');cid=r['data']['reference'];self.assertEqual(self.call('customer.update',{'customerId':cid,'name':'Updated','email':'t@example.invalid','phone':'','address':''})['status'],'ok');self.assertEqual(self.call('customers.list',{'search':'Updated'})['data']['rows'][0]['id'],cid)
    def test_09_duplicate_customer(self):self.assertEqual(self.call('customer.create',{'name':'Duplicate','email':'CUSTOMER@EXAMPLE.INVALID'})['status'],'rejected')
    def test_10_lead_consent_and_conversion(self):
        self.assertEqual(self.call('lead.register',{'name':'Invalid','email':'new@example.invalid','consent':True,'consentDate':None,'consentSource':None})['status'],'rejected');self.assertEqual(self.call('lead.convert',{'leadId':LID,'ownerConfirmed':False})['status'],'rejected');self.assertEqual(self.call('lead.convert',{'leadId':LID,'ownerConfirmed':True})['status'],'ok');self.assertEqual(self.call('lead.unsubscribe',{'leadId':LID})['status'],'ok');self.assertEqual(self.call('lead.update',{'leadId':LID,'consent':True,'consentDate':'2026-11-29','consentSource':'synthetic'})['status'],'rejected')
    def test_11_reserve_pay_replay(self):
        req=request('order.create',{'customerId':CID,'lines':[{'productId':'PRD-001','quantity':1}]});r=self.d.call(req);self.assertEqual(r,self.d.call(req));oid=r['data']['reference'];self.assertEqual(self.d.state['products'][0]['reserved'],1);self.assertEqual(self.call('order.pay',{'orderId':oid,'amountAg':1})['status'],'rejected');self.assertEqual(self.call('order.pay',{'orderId':oid,'amountAg':70682})['status'],'ok');self.assertEqual(self.d.state['products'][0]['physical'],98);self.assertEqual(self.d.state['products'][0]['reserved'],0);self.assertEqual(self.call('order.pay',{'orderId':oid,'amountAg':70682})['status'],'rejected')
    def test_12_cancel_releases(self):
        r=self.create_order(2);self.assertEqual(r['status'],'ok');self.assertEqual(self.call('order.cancel',{'orderId':r['data']['reference']})['status'],'ok');self.assertEqual(self.d.state['products'][0]['reserved'],0);self.assertEqual(self.d.state['products'][0]['physical'],99)
    def test_13_stock_guard(self):
        self.assertEqual(self.create_order(100)['status'],'rejected');self.create_order(2);self.assertEqual(self.call('inventory.adjust',{'productId':'PRD-001','delta':-98,'reason':'Count'})['status'],'rejected');self.assertEqual(self.call('inventory.replenish',{'productId':'PRD-001','quantity':1})['status'],'ok');self.assertEqual(self.d.state['products'][0]['physical'],100)
    def test_14_task_and_isolation(self):
        self.assertEqual(self.call('task.update',{'taskId':TID,'status':'Completed'})['status'],'ok');self.assertEqual(DemoGateway().state['tasks'][0]['status'],'Open');self.assertEqual(self.call('manager.chat',{'message':'purchase'})['data']['fixture'],True)
    def test_15_demo_dashboard_chat_consistency(self):
        r=self.create_order();self.assertEqual(self.call('dashboard.read')['data']['outstandingAg'],70682);self.call('order.pay',{'orderId':r['data']['reference'],'amountAg':70682});d=self.call('dashboard.read')['data'];self.assertEqual(d['revenueAg'],137600);self.assertEqual(d['grossProfitAg'],58600);self.assertEqual(d['outstandingAg'],0);self.assertIn('1,376.00',self.call('manager.chat',{'message':'revenue'})['data']['answer'])
    def lead_payload(self, **extra):
        return dict(name='New Lead',email='new@example.invalid',consent=False,consentDate=None,consentSource=None,**extra)
    def test_16_product_interest_empty(self):
        p=self.lead_payload(productInterest=[]);r=request('lead.register',p)
        self.assertNotIn('productInterest',r['payload']);self.assertEqual(self.d.call(r)['status'],'ok')
        self.assertEqual(self.d.state['leads'][-1]['productInterest'],[])
    def test_17_product_interest_selection_and_consent(self):
        r=request('lead.register',self.lead_payload(productInterest=['PRD-003','PRD-001']))
        self.assertEqual(r['payload']['productInterest'],['PRD-001','PRD-003'])
        self.assertEqual(self.d.call(r)['status'],'ok');self.assertEqual(self.d.call(r)['status'],'ok')
        lead=self.d.state['leads'][-1];self.assertFalse(lead['consent']);self.assertEqual(lead['productInterest'],['PRD-001','PRD-003'])
        self.assertEqual(len(self.d.state['leads']),2)
    def test_18_invalid_interest(self):
        for value in [None,'PRD-001',['PRD-004'],['PRD-001','PRD-001'],['rec00000000000001'],[[]]]:
            with self.assertRaises(ValueError):request('lead.register',self.lead_payload(productInterest=value))
    def test_19_inactive_interest(self):
        self.d.state['products'][0]['active']=False
        self.assertEqual(self.call('lead.register',self.lead_payload(productInterest=['PRD-001']))['status'],'rejected')
        self.assertEqual(len(self.d.state['leads']),1)
    def test_20_catalogue_options(self):
        data=self.call('inventory.list')['data'];self.assertEqual(len(product_interest_options(data)),3)
        data['rows'][0]['active']=False;self.assertNotIn('PRD-001',product_interest_options(data))
        for bad in [None,{'rows':[]},{'rows':[data['rows'][0]]*3}]:
            with self.assertRaises(ValueError):product_interest_options(bad)
    def test_21_interest_preserved_on_unsubscribe(self):
        res=self.call('lead.register',self.lead_payload(productInterest=['PRD-002']));lid=res['data']['reference']
        self.assertEqual(self.call('lead.unsubscribe',{'leadId':lid})['status'],'ok')
        self.assertEqual(self.d.state['leads'][-1]['productInterest'],['PRD-002']);self.assertFalse(self.d.state['leads'][-1]['consent'])
if __name__=='__main__':unittest.main(verbosity=2)
