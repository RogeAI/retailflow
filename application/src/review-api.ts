/** Isolated browser review transport. Never imported by a connected build.
 * The Python API reuses the original gateway/client; this fixture is for UI review only.
 */
import type { Customer, DashboardData, Finance, Lead, OperationStatus, Order, Payload, Product, ReadKind, Receipt, RetailApi, Session, Task, WriteKind } from './domain';

export const CID = 'CUST-12345678-1234-4abc-8abc-1234567890ab';
export const LID = 'LEAD-22345678-1234-4abc-8abc-1234567890ab';
export const OID = 'ORD-32345678-1234-4abc-8abc-1234567890ab';
export const TID = 'TASK-42345678-1234-4abc-8abc-1234567890ab';
const DAY = '2026-11-29', ASOF = DAY + 'T10:00:00Z', STORAGE = 'retailflow-review-v2';
const WRITES: WriteKind[] = ['customer.create','customer.update','lead.register','lead.update','lead.unsubscribe','lead.convert','order.create','order.pay','order.cancel','inventory.replenish','inventory.adjust','task.update'];
type State = { customers: Customer[]; leads: Lead[]; products: Product[]; orders: Order[]; finance: Finance; tasks: Task[] };
export function initialState(): State {
  return {
    customers: [{ id: CID, name: 'Example Customer', email: 'customer@example.invalid', phone: '', address: '' }],
    leads: [{ id: LID, name: 'Example Lead', email: 'lead@example.invalid', status: 'Interested', consent: true, consentDate: '2026-11-25', consentSource: 'Customer registration', createdDate: DAY, customerId: null, productInterest: [] }],
    products: [
      { id: 'PRD-001', name: 'Monitor', priceAg: 59900, costAg: 35000, physical: 99, reserved: 0, available: 99, threshold: 10, active: true },
      { id: 'PRD-002', name: 'Keyboard', priceAg: 8900, costAg: 4500, physical: 98, reserved: 0, available: 98, threshold: 10, active: true },
      { id: 'PRD-003', name: 'Mouse', priceAg: 6900, costAg: 3500, physical: 100, reserved: 0, available: 100, threshold: 10, active: true },
    ],
    orders: [{ id: OID, customerId: CID, status: 'Paid', subtotalAg: 77700, vatAg: 13986, totalAg: 91686, costAg: 44000, lines: [{ productId: 'PRD-001', quantity: 1 }, { productId: 'PRD-002', quantity: 2 }] }],
    finance: { asOf: ASOF, payments: [{ id: 'PAY-' + OID.slice(4), orderId: OID, amountAg: 91686, status: 'Confirmed' }], documents: ['Invoice','Tax invoice','Receipt'].map((type, index) => ({ id: 'DOC-' + OID.slice(4) + '-' + ['INV','TAX','REC'][index], orderId: OID, type, status: 'Prepared', url: null })), outstandingAg: 0 },
    tasks: [{ id: TID, title: 'Review customer enquiry', status: 'Open', priority: 'Medium' }],
  };
}
const uuid4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
function required(value: unknown, max = 500): string { if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error('Complete the required fields.'); return value.trim(); }
function count(value: unknown): number { if (!Number.isSafeInteger(value) || Number(value) <= 0) throw new Error('Enter a positive whole quantity.'); return Number(value); }

export class ReviewApi implements RetailApi {
  state = initialState();
  reviewed = false;
  receipt: Receipt | null = null;
  receiptSaved = false;
  lastStatus: OperationStatus = null;
  private pending: { kind: WriteKind; payload: Payload } | null = null;
  private journal: Record<string, { kind: WriteKind; payload: Payload }> = {};
  private storage: Storage | undefined;
  constructor(storage: Storage | undefined = typeof sessionStorage === 'undefined' ? undefined : sessionStorage) {
    this.storage = storage;
    try {
      const saved = storage?.getItem(STORAGE);
      if (saved) { const parsed = JSON.parse(saved); if (parsed.version === 2) { this.state = parsed.state; this.receipt = parsed.receipt; this.lastStatus = this.receipt ? 'recovery_required' : null; } }
    } catch { this.state = initialState(); }
  }
  private persist() { try { this.storage?.setItem(STORAGE, JSON.stringify({ version: 2, state: this.state, receipt: this.receipt })); } catch { /* Downloaded receipts remain the recovery locator. */ } }
  async session(): Promise<Session> { return { reviewed: this.reviewed, receipt: this.receipt, receiptSaved: this.receiptSaved, lastStatus: this.lastStatus, canDispatch: !!this.pending && this.receiptSaved && [null, 'busy'].includes(this.lastStatus), owner: 'Roger Liftel', reportingDate: DAY }; }
  async read<T>(kind: ReadKind, payload: Payload = {}): Promise<T> {
    const state = this.state;
    for (const product of state.products) product.available = product.physical - product.reserved;
    const lookup = { 'customers.list': state.customers, 'leads.list': state.leads, 'orders.list': state.orders, 'inventory.list': state.products, 'tasks.list': state.tasks };
    if (kind in lookup) {
      const search = String(payload.search ?? '').trim().toLowerCase();
      const rows = lookup[kind as keyof typeof lookup].filter(row => !search || JSON.stringify(row).toLowerCase().includes(search));
      return structuredClone({ asOf: ASOF, rows }) as T;
    }
    if (kind === 'finance.list') return structuredClone({ ...state.finance, outstandingAg: state.orders.filter(order => order.status === 'Reserved').reduce((sum, order) => sum + order.totalAg, 0) }) as T;
    if (kind === 'manager.chat') {
      const data = await this.read<DashboardData>('dashboard.read');
      const question = required(payload.message, 3500).toLowerCase();
      const format = (value: number) => `₪${(value / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const answer = /\b(buy|purchase|change|delete|pay|reserve|adjust|update)\b/.test(question) ? 'I can report on your business, but I cannot make purchases, payments or changes. Use the relevant management screen for those actions.' : /stock|inventory|available/.test(question) ? 'Current available stock:\n' + state.products.map(product => `${product.name}: ${product.available} units`).join('\n') : /task/.test(question) ? `You have ${data.openTasks} open task${data.openTasks === 1 ? '' : 's'}.\n` + data.openTaskRows.map(task => `${task.title} — ${task.status}, ${task.priority} priority`).join('\n') : `Revenue: ${format(data.revenueAg)} excluding VAT.\nGross profit: ${format(data.grossProfitAg)}.\nOutstanding payments: ${format(data.outstandingAg)}.\nPaid orders: ${data.paidOrders}.`;
      return { asOf: ASOF, answer } as T;
    }
    if (kind !== 'dashboard.read') throw new Error('Unsupported read request.');
    const start = String(payload.startDate ?? DAY), end = String(payload.endDate ?? DAY);
    if (start > end) throw new Error('The start date must be on or before the end date.');
    const paid = state.orders.filter(order => order.status === 'Paid' && start <= DAY && DAY <= end);
    const revenueAg = paid.reduce((sum, order) => sum + order.subtotalAg, 0), costAg = paid.reduce((sum, order) => sum + (order.costAg ?? 0), 0);
    const sold = Object.fromEntries(state.products.map(product => [product.id, 0]));
    for (const order of paid) for (const line of order.lines) sold[line.productId] += line.quantity;
    const max = Math.max(0, ...Object.values(sold)), cohort = state.leads.filter(lead => start <= (lead.createdDate ?? DAY) && (lead.createdDate ?? DAY) <= end);
    const open = state.tasks.filter(task => ['Open','In progress'].includes(task.status));
    return { asOf: ASOF, revenueAg, grossProfitAg: revenueAg - costAg, grossMargin: revenueAg ? (revenueAg - costAg) / revenueAg : null, outstandingAg: state.orders.filter(order => order.status === 'Reserved').reduce((sum, order) => sum + order.totalAg, 0), paidOrders: paid.length, openTasks: open.length, conversionRate: cohort.length ? cohort.filter(lead => lead.customerId).length / cohort.length : null, bestSelling: state.products.filter(product => max && sold[product.id] === max).map(product => product.id), inventory: state.products.map(product => ({ name: product.name, available: product.available })), productSales: state.products.map(product => ({ name: product.name, quantity: sold[product.id] })), leadStatuses: state.leads.reduce<Record<string, number>>((statuses, lead) => ({ ...statuses, [lead.status]: (statuses[lead.status] ?? 0) + 1 }), {}), alerts: state.products.filter(product => product.available <= product.threshold).map(product => ({ product: product.name, available: product.available, threshold: product.threshold })), openTaskRows: open.map(({ title, status, priority }) => ({ title, status, priority })) } as T;
  }
  async command(action: 'review' | 'prepare' | 'acknowledge' | 'dispatch' | 'restore' | 'reconcile', payload: Payload = {}): Promise<Session> {
    if (action === 'review') this.reviewed = payload.reviewed === true;
    if (action === 'prepare') {
      if (!this.reviewed || this.receipt) throw new Error('Review recovery records in Operations before starting another request.');
      if (!WRITES.includes(payload.kind as WriteKind) || !payload.payload || typeof payload.payload !== 'object' || Array.isArray(payload.payload)) throw new Error('Unsupported request.');
      this.pending = { kind: payload.kind as WriteKind, payload: structuredClone(payload.payload) as Payload };
      this.receipt = { schemaVersion: 1, operationId: crypto.randomUUID(), kind: this.pending.kind, preparedAt: new Date().toISOString() }; this.lastStatus = null; this.receiptSaved = false;
    }
    if (action === 'acknowledge') { if (!this.pending || payload.operationId !== this.receipt?.operationId || payload.saved !== true) throw new Error('Confirm the saved receipt for this request.'); this.receiptSaved = true; }
    if (action === 'dispatch') {
      if (!this.pending || !this.receipt || !this.receiptSaved || ![null,'busy'].includes(this.lastStatus)) throw new Error('This request cannot be sent. Review Operations.');
      const original = this.pending, operationId = this.receipt.operationId, before = structuredClone(this.state);
      this.lastStatus = 'in_progress'; this.persist();
      try { this.write(original.kind, original.payload, operationId); this.journal[operationId] = original; this.lastStatus = 'ok'; }
      catch { this.state = before; this.lastStatus = 'rejected'; }
      this.pending = null; this.receipt = null; this.receiptSaved = false;
    }
    if (action === 'restore') {
      if (this.receipt) throw new Error('Resolve the current request first.');
      const raw = required(payload.raw, 1024); const receipt = JSON.parse(raw) as Receipt;
      if (Object.keys(receipt).sort().join() !== ['kind','operationId','preparedAt','schemaVersion'].sort().join() || receipt.schemaVersion !== 1 || !uuid4.test(receipt.operationId) || !WRITES.includes(receipt.kind) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(receipt.preparedAt) || !Number.isFinite(Date.parse(receipt.preparedAt)) || Date.parse(receipt.preparedAt) > Date.now()) throw new Error('Invalid recovery receipt.');
      this.receipt = receipt; this.pending = null; this.receiptSaved = false; this.lastStatus = 'recovery_required';
    }
    if (action === 'reconcile') {
      if (!this.receipt || payload.confirmed !== true || payload.operationId !== this.receipt.operationId || !/^EV:[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}:[a-f0-9]{64}$/.test(String(payload.evidenceRef))) throw new Error('Enter the original operation ID and verified operator evidence reference.');
      this.pending = null; this.receipt = null; this.receiptSaved = false; this.lastStatus = null;
    }
    this.persist(); return this.session();
  }
  private write(kind: WriteKind, payload: Payload, op: string): void {
    const s = this.state;
    const find = <T extends { id: string }>(rows: T[], id: unknown): T => { const row = rows.find(item => item.id === id); if (!row) throw new Error('Record unavailable.'); return row; };
    if (this.journal[op]) { if (JSON.stringify(this.journal[op]) !== JSON.stringify({ kind, payload })) throw new Error('Conflicting request.'); return; }
    if (kind === 'customer.create' || kind === 'lead.register') {
      const name = required(payload.name, 200), email = required(payload.email, 254).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid email.');
      const rows = kind === 'customer.create' ? s.customers : s.leads;
      if (rows.some(item => item.email.toLowerCase() === email)) throw new Error('Email already registered.');
      if (kind === 'customer.create') s.customers.push({ id: 'CUST-' + op, name, email, phone: String(payload.phone ?? ''), address: String(payload.address ?? '') });
      else {
        const interests = (payload.productInterest ?? []) as string[];
        if (!Array.isArray(interests) || interests.length > 3 || new Set(interests).size !== interests.length || interests.some(id => !find(s.products, id).active)) throw new Error('Invalid product interest.');
        if (payload.consent && (!payload.consentDate || !payload.consentSource)) throw new Error('Consent evidence required.');
        s.leads.push({ id: 'LEAD-' + op, name, email, status: 'New', consent: payload.consent === true, consentDate: payload.consent ? String(payload.consentDate) : null, consentSource: payload.consent ? required(payload.consentSource) : null, createdDate: DAY, customerId: null, productInterest: [...interests].sort() });
      }
    } else if (kind === 'customer.update') {
      const customer = find(s.customers, payload.customerId), name = required(payload.name, 200), email = required(payload.email, 254).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || s.customers.some(item => item.id !== customer.id && item.email === email)) throw new Error('Invalid or duplicate email.');
      Object.assign(customer, { name, email, phone: String(payload.phone ?? ''), address: String(payload.address ?? '') });
    } else if (kind.startsWith('lead.')) {
      const lead = find(s.leads, payload.leadId);
      if (kind === 'lead.convert') {
        if (payload.ownerConfirmed !== true || lead.status !== 'Interested' || lead.customerId) throw new Error('Lead is not eligible for conversion.');
        const existing = s.customers.find(customer => customer.email === lead.email);
        if (!existing) this.write('customer.create', { name: lead.name, email: lead.email, phone: '', address: '' }, op);
        lead.customerId = existing?.id ?? 'CUST-' + op; lead.status = 'Converted';
      } else if (kind === 'lead.unsubscribe' || !payload.consent) { lead.consent = false; lead.status = 'Unsubscribed'; }
      else { if (lead.status === 'Unsubscribed' || !payload.consentDate || !payload.consentSource) throw new Error('Consent evidence required.'); lead.consent = true; lead.consentDate = String(payload.consentDate); lead.consentSource = required(payload.consentSource); }
    } else if (kind === 'order.create') {
      find(s.customers, payload.customerId); const lines = payload.lines as Order['lines'];
      if (!Array.isArray(lines) || !lines.length || lines.length > 3 || new Set(lines.map(line => line.productId)).size !== lines.length) throw new Error('Select products.');
      let net = 0, cost = 0;
      for (const line of lines) { const product = find(s.products, line.productId), quantity = count(line.quantity); if (!product.active || quantity > product.physical - product.reserved) throw new Error('Insufficient stock.'); product.reserved += quantity; net += product.priceAg * quantity; cost += (product.costAg ?? 0) * quantity; }
      const vat = Math.floor((net * 1800 + 5000) / 10000), id = 'ORD-' + op;
      s.orders.push({ id, customerId: String(payload.customerId), status: 'Reserved', subtotalAg: net, vatAg: vat, totalAg: net + vat, costAg: cost, lines: structuredClone(lines) });
      s.finance.documents.push({ id: 'DOC-' + op + '-INV', orderId: id, type: 'Invoice', status: 'Prepared', url: null });
    } else if (kind === 'order.pay' || kind === 'order.cancel') {
      const order = find(s.orders, payload.orderId); if (order.status !== 'Reserved' || kind === 'order.pay' && payload.amountAg !== order.totalAg) throw new Error('Order is not eligible.');
      for (const line of order.lines) { const product = find(s.products, line.productId); product.reserved -= line.quantity; if (kind === 'order.pay') product.physical -= line.quantity; }
      order.status = kind === 'order.pay' ? 'Paid' : 'Cancelled';
      if (kind === 'order.pay') { s.finance.payments.push({ id: 'PAY-' + order.id.slice(4), orderId: order.id, amountAg: order.totalAg, status: 'Confirmed' }); for (const [code, type] of [['TAX','Tax invoice'],['REC','Receipt']]) s.finance.documents.push({ id: 'DOC-' + order.id.slice(4) + '-' + code, orderId: order.id, type, status: 'Prepared', url: null }); }
    } else if (kind === 'inventory.replenish' || kind === 'inventory.adjust') {
      const product = find(s.products, payload.productId); const delta = kind === 'inventory.replenish' ? count(payload.quantity) : payload.delta;
      if (typeof delta !== 'number' || !Number.isSafeInteger(delta) || !delta || product.physical + delta < product.reserved || kind === 'inventory.adjust' && !String(payload.reason ?? '').trim()) throw new Error('Invalid stock adjustment.'); product.physical += delta;
    } else if (kind === 'task.update') {
      const task = find(s.tasks, payload.taskId); if (!['Open','In progress'].includes(task.status) || !['Open','In progress','Completed','Cancelled'].includes(String(payload.status))) throw new Error('Task cannot be changed.'); task.status = String(payload.status);
    } else throw new Error('Unsupported request.');
    for (const product of s.products) product.available = product.physical - product.reserved;
  }
}
