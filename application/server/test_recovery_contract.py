"""Offline client/session checks with synthetic fixtures and transport stubs. No UI or network."""
import copy,json,sys,types,unittest
from pathlib import Path
from unittest.mock import patch
import erp_client as C
F=json.loads(Path(__file__).with_name('owner_read_fixture.json').read_text());NOW=F['nowMs'];STAMP='2026-12-03T10:00:00.000Z';OP='10000000-0000-4000-8000-000000000001'
class RecoveryClientTests(unittest.TestCase):
 def req(self,k):return C.request(k,{'customerId':'CUST-'+OP,'leadId':'LEAD-'+OP,'orderId':'ORD-'+OP,'productId':'PRD-001','taskId':'TASK-'+OP},OP)
 def body(self,r,status='ok',data=None):return {'requestId':r['operationId'],'status':status,'data':data}
 def test_01_all_twelve_expected_write_references(self):
  for k in C.WRITES:
   r=self.req(k);good=self.body(r,data={'reference':C.expected_reference(r)})
   self.assertEqual(C.validate_response(r,200,good),good)
   self.assertEqual(C.validate_response(r,200,self.body(r,data={'reference':'WRONG'}))['status'],'outcome_unknown')
 def test_02_both_rejection_codes_and_wrong_pairings(self):
  r=self.req('order.create');b=self.body(r,'rejected')
  for code in [400,422]:self.assertEqual(C.validate_response(r,code,b),b)
  for code in [200,409,503,True,'400']:self.assertEqual(C.validate_response(r,code,b)['status'],'outcome_unknown')
 def test_03_exact_response_identity_keys_and_null_failure(self):
  r=self.req('order.create')
  for b in [None,[],{'status':'ok'},self.body(r,'ok',{'reference':C.expected_reference(r),'private':1}),self.body(r,'busy',{}),{**self.body(r,'rejected'),'requestId':'other'}]:self.assertEqual(C.validate_response(r,200,b)['status'],'outcome_unknown')
 def test_04_manager_schema_text_and_utf16_limits(self):
  for answer in ['normal\nreply','😀'*1750]:self.assertTrue(C.validate_summary_read('manager.chat',{'asOf':STAMP,'answer':answer},NOW))
  for d in [{'asOf':STAMP,'arbitrary':1},{'asOf':STAMP,'answer':''},{'asOf':STAMP,'answer':'bad\x00text'},{'asOf':STAMP,'answer':'😀'*1751},{'asOf':STAMP,'answer':'ok','private':1}]:
   with self.assertRaises(ValueError):C.validate_summary_read('manager.chat',d,NOW)
 def test_05_all_three_summary_freshness_edges(self):
  data={'asOf':STAMP,'answer':'ok'}
  self.assertTrue(C.validate_summary_read('manager.chat',data,NOW+120000))
  for now in [NOW-1,NOW+120001,True,float('nan')]:
   with self.assertRaises(ValueError):C.validate_summary_read('manager.chat',data,now)
 def inventory(self):return {'asOf':STAMP,'rows':[{'id':'PRD-00'+str(i),'name':'Product '+str(i),'priceAg':1,'physical':3,'reserved':1,'available':2,'threshold':1,'active':True}for i in [1,2,3]]}
 def test_06_inventory_exact_three_products_and_stock_invariants(self):
  d=self.inventory();self.assertTrue(C.validate_summary_read('inventory.list',d,NOW))
  for change in [lambda x:x['rows'].pop(),lambda x:x['rows'][0].update(available=3),lambda x:x['rows'][0].update(priceAg=True),lambda x:x['rows'][1].update(id='PRD-001'),lambda x:x['rows'][0].update(costAg=1)]:
   bad=copy.deepcopy(d);change(bad)
   with self.assertRaises(ValueError):C.validate_summary_read('inventory.list',bad,NOW)
 def dashboard(self):return {'asOf':STAMP,'revenueAg':100,'grossProfitAg':50,'grossMargin':.5,'outstandingAg':20,'conversionRate':None,'paidOrders':1,'openTasks':0,'bestSelling':['PRD-001','PRD-003'],'inventory':[{'name':'Product '+str(i),'available':2}for i in [1,2,3]],'productSales':[{'name':'Product '+str(i),'quantity':2 if i!=2 else 1}for i in [1,2,3]],'leadStatuses':{},'alerts':[],'openTaskRows':[]}
 def test_07_dashboard_ratios_exact_ties_order_tasks_and_fields(self):
  d=self.dashboard();self.assertTrue(C.validate_summary_read('dashboard.read',d,NOW))
  for change in [lambda x:x.update(bestSelling=['PRD-001','PRD-002']),lambda x:x.update(grossMargin=.2),lambda x:x.update(openTasks=1),lambda x:x['productSales'][0].update(name='Wrong order'),lambda x:x.update(paidOrders=True),lambda x:x.update(conversionRate=float('inf')),lambda x:x.update(rawSource='private')]:
   bad=copy.deepcopy(d);change(bad)
   with self.assertRaises(ValueError):C.validate_summary_read('dashboard.read',bad,NOW)
 def test_08_all_eight_success_contracts_fail_closed(self):
  fixtures={**F['data'],'manager.chat':{'asOf':STAMP,'answer':'ok'},'inventory.list':self.inventory(),'dashboard.read':self.dashboard()}
  with patch('erp_client._now_ms',return_value=NOW):
   for kind,d in fixtures.items():
    r=C.request(kind,{},OP);self.assertEqual(C.validate_response(r,200,self.body(r,data=d))['status'],'ok');bad={**d,'private':1};self.assertEqual(C.validate_response(r,200,self.body(r,data=bad))['status'],'outcome_unknown')
 def mutation(self):
  m=C.PendingMutation();r=m.begin('order.create',{'customerId':'CUST-'+OP},prior_reviewed=True);return m,r
 def test_09_receipt_before_dispatch_and_owner_review_required(self):
  m=C.PendingMutation()
  with self.assertRaises(ValueError):m.begin('order.create',{})
  m,r=self.mutation();self.assertEqual(set(json.loads(m.receipt_json())),{'schemaVersion','operationId','kind','preparedAt'})
  self.assertNotIn('customerId',m.receipt_json())
  with self.assertRaises(ValueError):m.mark_dispatched()
  m.acknowledge_saved_receipt(r['operationId']);self.assertEqual(m.mark_dispatched(),r)
  with self.assertRaises(ValueError):m.mark_dispatched()
 def test_10_unknown_and_conflict_preserve_original_and_block_new_uuid(self):
  for status in ['outcome_unknown','in_progress','conflict','recovery_required']:
   m,r=self.mutation();receipt=m.receipt_json();m.acknowledge_saved_receipt(r['operationId']);m.mark_dispatched();m.finish(self.body(r,status));self.assertEqual(m.pending,r);self.assertEqual(m.receipt_json(),receipt)
   with self.assertRaises(ValueError):m.begin('order.create',{},prior_reviewed=True)
   with self.assertRaises(ValueError):m.mark_dispatched()
 def test_11_busy_is_only_explicit_same_request_retry(self):
  m,r=self.mutation();m.acknowledge_saved_receipt(r['operationId']);m.mark_dispatched();m.finish(self.body(r,'busy'));self.assertEqual(m.mark_dispatched(),r)
 def test_12_restore_receipt_never_restores_payload_or_resends(self):
  m,r=self.mutation();other=C.PendingMutation();other.restore(m.receipt_json());self.assertIsNone(other.pending);self.assertEqual(other.receipt,m.receipt)
  with self.assertRaises(ValueError):other.mark_dispatched()
  with self.assertRaises(ValueError):other.begin('order.create',{},prior_reviewed=True)
 def test_13_receipt_strict_schema_duplicate_keys_and_future_time(self):
  good={'schemaVersion':1,'operationId':OP,'kind':'order.create','preparedAt':STAMP};self.assertEqual(C.parse_recovery_receipt(json.dumps(good),NOW),good)
  for raw in [json.dumps({**good,'payload':{}}),json.dumps({**good,'schemaVersion':True}),json.dumps({**good,'preparedAt':'2027-01-01T00:00:00.000Z'}),json.dumps({**good,'kind':'dashboard.read'}),'x'*1025,'{"schemaVersion":1,"schemaVersion":1}']:
   with self.assertRaises(ValueError):C.parse_recovery_receipt(raw,NOW)
 def test_14_manual_ack_is_only_local_and_requires_identity_evidence_locator(self):
  m,r=self.mutation()
  with self.assertRaises(ValueError):m.acknowledge_manual_reconciliation('wrong','none')
  ref='EV:'+OP+':'+64*'a';m.acknowledge_manual_reconciliation(r['operationId'],ref);self.assertIsNone(m.pending);self.assertEqual(m.last_local_ack,{'operationId':r['operationId'],'evidenceRef':ref})
 def test_15_transport_one_attempt_tls_timeouts_redirect_and_receipt_gate(self):
  seen=[];r=self.req('order.create');b=self.body(r,data={'reference':'ORD-'+OP})
  transport=lambda *args,**kw:(seen.append((args,kw))or types.SimpleNamespace(status_code=200,json=lambda:b))
  fake=types.SimpleNamespace(post=transport,RequestException=OSError)
  with patch.dict(sys.modules,{'requests':fake}):
   g=C.Gateway('https://synthetic.example.invalid/gateway','synthetic-test-key',lambda:True,transport)
   with self.assertRaises(ValueError):g.call(r)
   self.assertEqual(seen,[]);self.assertEqual(g.call(r,receipt_saved=True),b);self.assertEqual(len(seen),1);kw=seen[0][1];self.assertTrue(kw['verify']);self.assertFalse(kw['allow_redirects']);self.assertEqual(kw['timeout'],(5,60))
 def test_16_transport_timeout_keeps_uncertainty_no_retry(self):
  count=[]
  def transport(*a,**k):count.append(1);raise OSError('synthetic timeout')
  fake=types.SimpleNamespace(post=transport,RequestException=OSError);r=self.req('order.create')
  with patch.dict(sys.modules,{'requests':fake}):self.assertEqual(C.Gateway('https://synthetic.example.invalid/gateway','synthetic-test-key',lambda:True,transport).call(r,receipt_saved=True),C.unknown(r))
  self.assertEqual(len(count),1)
 def test_17_wrong_success_does_not_clear_pending(self):
  m,r=self.mutation();self.assertEqual(m.finish(self.body(r,data={'reference':'wrong'}))['status'],'outcome_unknown');self.assertEqual(m.pending,r)
 def test_18_terminal_matched_success_or_rejection_clears_only_current_pending(self):
  for status in ['ok','rejected']:
   m,r=self.mutation();m.finish(self.body(r,status,{'reference':C.expected_reference(r)}if status=='ok'else None));self.assertIsNone(m.pending);self.assertIsNone(m.receipt)
if __name__=='__main__':unittest.main(verbosity=2)
