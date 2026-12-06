export type Customer = { id: string; name: string; email: string; phone: string; address: string };
export type Lead = { id: string; name: string; email: string; status: string; consent: boolean; consentDate: string | null; consentSource: string | null; customerId: string | null; productInterest: string[]; createdDate?: string };
export type Product = { id: string; name: string; priceAg: number; physical: number; reserved: number; available: number; threshold: number; active: boolean; costAg?: number };
export type Order = { id: string; customerId: string; status: 'Reserved' | 'Paid' | 'Cancelled'; subtotalAg: number; vatAg: number; totalAg: number; lines: { productId: string; quantity: number }[]; costAg?: number };
export type Task = { id: string; title: string; status: string; priority: string };
export type DocumentRecord = { id: string; orderId: string; type: string; status: string; url: string | null };
export type Payment = { id: string; orderId: string; amountAg: number; status: string };
export type Finance = { asOf: string; payments: Payment[]; documents: DocumentRecord[]; outstandingAg: number };
export type DashboardData = { asOf: string; revenueAg: number; grossProfitAg: number; grossMargin: number | null; outstandingAg: number; paidOrders: number; openTasks: number; conversionRate: number | null; bestSelling: string[]; inventory: { name: string; available: number }[]; productSales: { name: string; quantity: number }[]; leadStatuses: Record<string, number>; alerts: { product: string; available: number; threshold: number }[]; openTaskRows: Pick<Task, 'title' | 'status' | 'priority'>[] };
export type ReadKind = 'dashboard.read' | 'customers.list' | 'leads.list' | 'orders.list' | 'inventory.list' | 'finance.list' | 'tasks.list' | 'manager.chat';
export type WriteKind = 'customer.create' | 'customer.update' | 'lead.register' | 'lead.update' | 'lead.unsubscribe' | 'lead.convert' | 'order.create' | 'order.pay' | 'order.cancel' | 'inventory.replenish' | 'inventory.adjust' | 'task.update';
export type Receipt = { schemaVersion: 1; operationId: string; kind: WriteKind; preparedAt: string };
export type OperationStatus = 'ok' | 'rejected' | 'busy' | 'in_progress' | 'conflict' | 'outcome_unknown' | 'recovery_required' | null;
export type Session = { reviewed: boolean; receipt: Receipt | null; receiptSaved: boolean; canDispatch: boolean; lastStatus: OperationStatus; owner: string; reportingDate: string; csrf?: string; authenticated?: boolean };
export type Payload = Record<string, unknown>;
export interface RetailApi {
  session(): Promise<Session>;
  read<T>(kind: ReadKind, payload?: Payload): Promise<T>;
  command(action: 'review' | 'prepare' | 'acknowledge' | 'dispatch' | 'restore' | 'reconcile', payload?: Payload): Promise<Session>;
  logout?(): Promise<void>;
}
export const ref = (id: string) => id.split('-').slice(0, 2).join('-');
export const dateLabel = (iso: string | null | undefined) => iso ? iso.slice(0,10).split('-').reverse().join('/') : '—';
export const labelStatus = (status: string) => status === 'Simulated' ? 'Prepared' : status;
export const taskLabel = (title: string) => title.replace(/synthetic\s+/gi, 'customer ');
