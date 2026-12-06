"""Synthetic cross-language contract tests; no UI, network or target runtime."""
import copy
import json
from pathlib import Path
import unittest
from unittest.mock import patch
from erp_client import validate_owner_read, validate_response, request
F=json.loads(Path(__file__).with_name('owner_read_fixture.json').read_text())
NOW=F['nowMs']
class OwnerReadTests(unittest.TestCase):
    def data(self,kind): return copy.deepcopy(F['data'][kind])
    def valid(self,kind,d,now=NOW): return validate_owner_read(kind,d,now)
    def bad(self,kind,mutations):
        for mutate in mutations:
            d=self.data(kind);mutate(d)
            with self.subTest(data=d),self.assertRaises((ValueError,TypeError,KeyError,OverflowError)):self.valid(kind,d)
    def test_01_generated_five_native_wire_results(self):
        for kind,d in F['data'].items():self.assertTrue(self.valid(kind,d))
    def test_02_typed_live_response_acceptance(self):
        with patch('erp_client._now_ms',return_value=NOW):
            for kind in F['data']:
                r=request(kind,{});body={'requestId':r['operationId'],'status':'ok','data':self.data(kind)}
                self.assertEqual(validate_response(r,200,body),body)
    def test_03_correlation_http_and_envelope(self):
        r=request('customers.list',{});b={'requestId':r['operationId'],'status':'ok','data':self.data('customers.list')}
        for code,body in [(201,b),(200,{**b,'requestId':'other'}),(200,{**b,'extra':1}),(503,{**b,'status':'outcome_unknown'})]:self.assertEqual(validate_response(r,code,body)['status'],'outcome_unknown')
    def test_04_freshness_edges(self):
        d=self.data('customers.list');self.assertTrue(self.valid('customers.list',d,NOW+120000))
        for now in [NOW-1,NOW+120001,float('nan'),True]:
            with self.assertRaises(ValueError):self.valid('customers.list',d,now)
    def test_05_calendar_strictness(self):
        self.bad('customers.list',[lambda d:d.update(asOf='2026-02-30T10:00:00Z'),lambda d:d.update(asOf='2026-12-03T10:00:00+00:00'),lambda d:d.update(asOf='2026-12-03')])
    def test_06_customer_fields_and_duplicate_emails(self):
        self.bad('customers.list',[lambda d:d['rows'][0].update(email='OWNER@EXAMPLE.INVALID'),lambda d:d['rows'][0].update(email='a..b@example.invalid'),lambda d:d['rows'][0].update(phone=123),lambda d:d['rows'][1].update(email=d['rows'][0]['email']),lambda d:d['rows'][0].update(name='bad\nname')])
    def test_07_utf16_limits_match_javascript(self):
        d=self.data('customers.list');d['rows'][0]['name']='😀'*100;self.assertTrue(self.valid('customers.list',d));d['rows'][0]['name']+='😀'
        with self.assertRaises(ValueError):self.valid('customers.list',d)
    def test_08_exact_keys_and_no_extra_private_fields(self):
        for kind in F['data']:
            d=self.data(kind);d['rawSource']='private'
            with self.assertRaises(ValueError):self.valid(kind,d)
    def test_09_lead_retained_history_and_inactive_interest(self):
        d=self.data('leads.list')['rows'][1];self.assertFalse(d['consent']);self.assertEqual(d['consentDate'],'2026-12-02');self.assertIn('PRD-003',d['productInterest']);self.assertIsNotNone(d['customerId'])
    def test_10_consent_contradictions(self):
        self.bad('leads.list',[lambda d:d['rows'][0].update(consent='false'),lambda d:d['rows'][0].update(consent=True),lambda d:d['rows'][1].update(consent=True),lambda d:d['rows'][1].update(consentDate='2026-12-04'),lambda d:d['rows'][1].update(consentSource=None),lambda d:d['rows'][2].update(customerId=None)])
    def test_11_interest_unknown_duplicate_and_overflow(self):
        self.bad('leads.list',[lambda d:d['rows'][0].update(productInterest=['PRD-004']),lambda d:d['rows'][0].update(productInterest=['PRD-001']*2),lambda d:d['rows'][0].update(productInterest='PRD-001')])
    def test_12_money_integer_boolean_bounds_and_totals(self):
        self.bad('orders.list',[lambda d:d['rows'][0].update(totalAg=True),lambda d:d['rows'][0].update(totalAg=70682.0),lambda d:d['rows'][0].update(totalAg=-1),lambda d:d['rows'][0].update(totalAg=2**53),lambda d:d['rows'][0].update(totalAg=1)])
    def test_13_order_identity_and_lines(self):
        self.bad('orders.list',[lambda d:d['rows'][0].update(customerId='rec12345678901234'),lambda d:d['rows'][0].update(status='Preparing'),lambda d:d['rows'][0].update(lines=[]),lambda d:d['rows'][0]['lines'][0].update(quantity=True),lambda d:d['rows'][0]['lines'].append(copy.deepcopy(d['rows'][0]['lines'][0]))])
    def test_14_finance_url_and_document_status(self):
        for url in ['http://drive.google.com/file/d/abcdefghijk/view','https://drive.google.com.evil.invalid/file/d/abcdefghijk/view','https://user@drive.google.com/file/d/abcdefghijk/view','https://drive.google.com/file/d/abcdefghijk/view?token=x','https://drive.google.com:443/file/d/abcdefghijk/view','javascript:alert(1)']:
            d=self.data('finance.list');next(x for x in d['documents'] if x['url'])['url']=url
            with self.assertRaises(ValueError):self.valid('finance.list',d)
        self.bad('finance.list',[lambda d:d['documents'][0].update(status='Recovery required'),lambda d:d['documents'][0].update(url='https://drive.google.com/file/d/abcdefghijk/view'),lambda d:d['payments'][0].update(id='PAY-bad'),lambda d:d.update(outstandingAg=True)])
    def test_15_task_projection_and_enums(self):
        self.bad('tasks.list',[lambda d:d['rows'][0].update(description='private'),lambda d:d['rows'][0].update(priority='Urgent'),lambda d:d['rows'][0].update(status='Pending'),lambda d:d['rows'][0].update(title='')])
    def test_16_duplicate_id_and_cardinality(self):
        for kind in ['customers.list','leads.list','orders.list','tasks.list']:
            self.bad(kind,[lambda d:d['rows'].append(copy.deepcopy(d['rows'][0])),lambda d:d.update(rows=[d['rows'][0]]*10001)])
    def test_17_malformed_success_maps_to_unknown_without_fabricated_rows(self):
        with patch('erp_client._now_ms',return_value=NOW):
            for kind in F['data']:
                r=request(kind,{});d=self.data(kind);d['unexpected']='x';b=validate_response(r,200,{'requestId':r['operationId'],'status':'ok','data':d});self.assertEqual(b,{'requestId':r['operationId'],'status':'outcome_unknown','data':None})
    def test_18_israel_date_not_utc_date_at_midnight(self):
        d=self.data('leads.list');d['asOf']='2026-12-02T23:30:00.000Z';d['rows'][1]['consentDate']='2026-12-03';self.assertTrue(self.valid('leads.list',d,1796254200000))
if __name__=='__main__':unittest.main(verbosity=2)
