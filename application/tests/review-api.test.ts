import assert from 'node:assert/strict';
import { ReviewApi, CID, LID, TID } from '../src/review-api.ts';
import type { DashboardData, Finance, Order, Payload, Product, WriteKind } from '../src/domain.ts';

const api=new ReviewApi();
async function readRows<T>(kind: 'orders.list'|'inventory.list') { return (await api.read<{rows:T[]}>(kind)).rows; }
async function write(kind:WriteKind,payload:Payload) {
  await api.command('review',{reviewed:true});
  const session=await api.command('prepare',{kind,payload});
  assert.ok(session.receipt);assert.equal(session.canDispatch,false);
  await assert.rejects(api.command('dispatch'));
  await api.command('acknowledge',{operationId:session.receipt.operationId,saved:true});
  return api.command('dispatch');
}
await assert.rejects(api.command('prepare',{kind:'customer.create',payload:{}}));
assert.equal((await api.read<DashboardData>('dashboard.read')).revenueAg,77700);
assert.equal((await api.read<{rows:{consentDate:string}[]}>('leads.list')).rows[0].consentDate,'2026-11-25');
assert.equal((await write('customer.create',{name:'Review test',email:'review@example.invalid',phone:'',address:''})).lastStatus,'ok');
assert.equal((await write('customer.create',{name:'Duplicate',email:'review@example.invalid',phone:'',address:''})).lastStatus,'rejected');
assert.equal((await write('order.create',{customerId:CID,lines:[{productId:'PRD-001',quantity:1}]})).lastStatus,'ok');
const order=(await readRows<Order>('orders.list')).at(-1)!;assert.equal(order.totalAg,70682);
assert.equal((await api.read<Finance>('finance.list')).outstandingAg,70682);
assert.equal((await write('order.pay',{orderId:order.id,amountAg:order.totalAg})).lastStatus,'ok');
assert.equal((await api.read<DashboardData>('dashboard.read')).revenueAg,137600);
assert.equal((await readRows<Product>('inventory.list'))[0].physical,98);
assert.equal((await write('order.pay',{orderId:order.id,amountAg:order.totalAg})).lastStatus,'rejected');
const before=await readRows<Product>('inventory.list');
assert.equal((await write('order.create',{customerId:CID,lines:[{productId:'PRD-001',quantity:1},{productId:'PRD-002',quantity:999}]})).lastStatus,'rejected');
assert.deepEqual(await readRows<Product>('inventory.list'),before);
assert.equal((await write('lead.convert',{leadId:LID,ownerConfirmed:true})).lastStatus,'ok');
assert.equal((await write('lead.unsubscribe',{leadId:LID})).lastStatus,'ok');
assert.equal((await write('task.update',{taskId:TID,status:'Completed'})).lastStatus,'ok');
assert.equal((await write('task.update',{taskId:TID,status:'Open'})).lastStatus,'rejected');
const empty=await api.read<DashboardData>('dashboard.read',{startDate:'2026-11-30',endDate:'2026-11-30'});
assert.equal(empty.revenueAg,0);assert.equal(empty.grossMargin,null);
const receipt=(await api.command('prepare',{kind:'order.cancel',payload:{orderId:order.id}})).receipt!;
const restored=new ReviewApi();await restored.command('restore',{raw:JSON.stringify(receipt)});
assert.equal((await restored.session()).canDispatch,false);await assert.rejects(restored.command('dispatch'));
assert.equal((await new ReviewApi().read<DashboardData>('dashboard.read')).revenueAg,77700);
console.log('PASS: review gate, receipt gate, customer duplicate prevention, consent date, order reservation/payment/replay, financial consistency, atomic rollback, conversion/unsubscribe, task terminal guard, empty period, restore/no replay and session isolation.');
