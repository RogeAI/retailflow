"""Local API integration checks; no live gateway or identity provider is used."""
import json
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from api import Settings, create_app
from demo_gateway import CID, LID, OID, TID


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app(Settings())
        self.client = TestClient(self.app)
        self.session = self.client.get('/api/session').json()
        self.headers = {'X-CSRF-Token': self.session['csrf']}

    def action(self, action, **fields):
        return self.client.post('/api/action', headers=self.headers, json={'action': action, **fields})

    def read(self, kind, **payload):
        response = self.action('read', kind=kind, payload=payload)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def prepare(self, kind, payload):
        self.action('review', reviewed=True)
        response = self.action('prepare', kind=kind, payload=payload)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()['receipt']

    def dispatch(self, kind, payload):
        receipt = self.prepare(kind, payload)
        self.assertEqual(self.action('acknowledge', operationId=receipt['operationId'], saved=True).status_code, 200)
        response = self.action('dispatch')
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_csrf_origin_content_type_and_cookie(self):
        self.assertEqual(self.client.post('/api/action', json={'action':'review','reviewed':True}).status_code, 403)
        self.assertEqual(self.client.post('/api/action', headers={**self.headers,'Origin':'https://other.invalid'}, json={'action':'review','reviewed':True}).status_code, 403)
        self.assertEqual(self.client.post('/api/action', headers=self.headers, content='text').status_code, 415)
        response = TestClient(self.app).get('/api/session')
        self.assertIn('httponly', response.headers['set-cookie'].lower())
        self.assertEqual(response.headers['cache-control'], 'no-store')

    def test_body_limit_unknown_kind_and_excess_fields(self):
        self.assertEqual(self.client.post('/api/action', headers={**self.headers,'Content-Type':'application/json'}, content='x'*65537).status_code, 413)
        self.assertEqual(self.action('read',kind='private.query',payload={}).status_code, 422)
        self.assertEqual(self.action('read',kind='customers.list',payload={'sql':'select'}).status_code, 422)
        self.assertEqual(self.action('review',reviewed=True,extra=1).status_code, 422)

    def test_all_eight_reads(self):
        for kind in ['dashboard.read','customers.list','leads.list','orders.list','inventory.list','finance.list','tasks.list','manager.chat']:
            self.read(kind, **({'message':'Sales overview'} if kind=='manager.chat' else {}))
        self.assertIn('Monitor: 99 units',self.read('manager.chat',message='What stock is available?')['answer'])
        self.assertIn('Outstanding payments',self.read('manager.chat',message='What payments are outstanding?')['answer'])
        self.assertIn('open task',self.read('manager.chat',message='Which tasks need attention?')['answer'])
        self.assertIn('management screens',self.read('manager.chat',message='Please pay this order')['answer'])

    def test_review_and_receipt_gate_and_no_duplicate_dispatch(self):
        payload = {'customerId':CID,'lines':[{'productId':'PRD-001','quantity':1}]}
        self.assertEqual(self.action('prepare',kind='order.create',payload=payload).status_code, 422)
        receipt = self.prepare('order.create',payload)
        self.assertEqual(set(receipt), {'schemaVersion','operationId','kind','preparedAt'})
        self.assertEqual(self.action('dispatch').status_code, 422)
        self.assertEqual(self.action('prepare',kind='order.create',payload=payload).status_code, 422)
        self.action('acknowledge',operationId=receipt['operationId'],saved=True)
        self.assertEqual(self.action('dispatch').json()['lastStatus'],'ok')
        self.assertEqual(self.action('dispatch').status_code,422)
        self.assertEqual(self.read('inventory.list')['rows'][0]['reserved'],1)

    def test_customer_create_update_search_and_duplicate(self):
        payload={'name':'API Customer','email':'api@example.invalid','phone':'','address':''}
        self.assertEqual(self.dispatch('customer.create',payload)['lastStatus'],'ok')
        customer=self.read('customers.list',search='API Customer')['rows'][0]
        self.assertEqual(self.dispatch('customer.update',{**payload,'customerId':customer['id'],'name':'Updated API Customer'})['lastStatus'],'ok')
        self.assertEqual(self.dispatch('customer.create',payload)['lastStatus'],'rejected')
        self.assertEqual(len(self.read('customers.list')['rows']),2)

    def test_lead_saved_consent_date_and_conversion_unsubscribe(self):
        lead=self.read('leads.list')['rows'][0]
        self.assertEqual(lead['consentDate'],'2026-11-25')
        self.assertEqual(self.dispatch('lead.update',{'leadId':LID,'consent':True,'consentDate':'2026-11-25','consentSource':'Owner form'})['lastStatus'],'ok')
        self.assertEqual(self.dispatch('lead.convert',{'leadId':LID,'ownerConfirmed':True})['lastStatus'],'ok')
        self.assertEqual(self.dispatch('lead.unsubscribe',{'leadId':LID})['lastStatus'],'ok')
        lead=self.read('leads.list')['rows'][0]
        self.assertFalse(lead['consent']);self.assertIsNotNone(lead['customerId'])

    def test_reserve_pay_finance_and_dashboard_consistency(self):
        self.assertEqual(self.dispatch('order.create',{'customerId':CID,'lines':[{'productId':'PRD-001','quantity':1}]})['lastStatus'],'ok')
        order=self.read('orders.list')['rows'][-1]
        self.assertEqual(order['totalAg'],70682)
        self.assertEqual(self.read('finance.list')['outstandingAg'],70682)
        self.assertEqual(self.dispatch('order.pay',{'orderId':order['id'],'amountAg':70682})['lastStatus'],'ok')
        self.assertEqual(self.read('inventory.list')['rows'][0]['physical'],98)
        self.assertEqual(self.read('dashboard.read')['revenueAg'],137600)
        self.assertEqual(self.read('finance.list')['outstandingAg'],0)
        self.assertEqual(len(self.read('finance.list')['documents']),6)

    def test_cancel_stock_adjustment_and_terminal_task(self):
        self.dispatch('order.create',{'customerId':CID,'lines':[{'productId':'PRD-002','quantity':2}]})
        order=self.read('orders.list')['rows'][-1]
        self.assertEqual(self.dispatch('order.cancel',{'orderId':order['id']})['lastStatus'],'ok')
        self.assertEqual(self.read('inventory.list')['rows'][1]['available'],98)
        self.assertEqual(self.dispatch('inventory.replenish',{'productId':'PRD-001','quantity':3})['lastStatus'],'ok')
        self.assertEqual(self.dispatch('inventory.adjust',{'productId':'PRD-001','delta':-1,'reason':'Count correction'})['lastStatus'],'ok')
        self.assertEqual(self.dispatch('task.update',{'taskId':TID,'status':'Completed'})['lastStatus'],'ok')
        self.assertEqual(self.dispatch('task.update',{'taskId':TID,'status':'Open'})['lastStatus'],'rejected')

    def test_rejected_order_rolls_back(self):
        self.assertEqual(self.dispatch('order.create',{'customerId':CID,'lines':[{'productId':'PRD-001','quantity':1},{'productId':'PRD-002','quantity':999}]})['lastStatus'],'rejected')
        self.assertEqual(self.read('inventory.list')['rows'][0]['reserved'],0)
        self.assertEqual(len(self.read('orders.list')['rows']),1)

    def test_restore_is_not_replay_and_manual_ack_is_local_only(self):
        receipt=self.prepare('order.cancel',{'orderId':OID})
        other=TestClient(create_app(Settings()))
        token=other.get('/api/session').json()['csrf'];headers={'X-CSRF-Token':token}
        def act(action,**fields):return other.post('/api/action',headers=headers,json={'action':action,**fields})
        restored=act('restore',raw=json.dumps(receipt))
        self.assertEqual(restored.status_code,200);self.assertFalse(restored.json()['canDispatch'])
        self.assertEqual(act('dispatch').status_code,422)
        evidence='EV:'+receipt['operationId']+':'+64*'a'
        self.assertEqual(act('reconcile',operationId=receipt['operationId'],evidenceRef=evidence,confirmed=False).status_code,422)
        self.assertEqual(act('reconcile',operationId=receipt['operationId'],evidenceRef=evidence,confirmed=True).status_code,200)
        rows=act('read',kind='orders.list',payload={}).json()['rows']
        self.assertEqual(rows[0]['status'],'Paid')

    def test_session_isolation(self):
        self.dispatch('task.update',{'taskId':TID,'status':'Completed'})
        other=TestClient(self.app);session=other.get('/api/session').json()
        rows=other.post('/api/action',headers={'X-CSRF-Token':session['csrf']},json={'action':'read','kind':'tasks.list','payload':{}}).json()['rows']
        self.assertEqual(rows[0]['status'],'Open')

    def test_live_mode_fails_closed(self):
        with patch.dict('os.environ',{'ERP_MODE':'live','ERP_ENABLE_LIVE':'false'},clear=True):
            with self.assertRaises(ValueError):Settings.from_env()
        live=create_app(Settings(mode='live',origin='https://owner.example.invalid',session_secret='x'*48,owner_issuer='https://issuer.example.invalid',owner_subject='owner',metadata_url='https://issuer.example.invalid/discovery',client_id='configured-id',client_secret='configured-secret',gateway_url='https://gateway.example.invalid',gateway_key='configured-key'))
        with TestClient(live,base_url='https://owner.example.invalid') as client:
            self.assertEqual(client.get('/api/session').status_code,401)
            self.assertEqual(client.post('/api/action',json={'action':'read','kind':'customers.list','payload':{}}).status_code,401)


if __name__=='__main__':unittest.main(verbosity=2)
