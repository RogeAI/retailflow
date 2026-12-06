import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, ChevronRight, Keyboard, Monitor, Mouse, X, type LucideIcon } from 'lucide-react';
import type { Customer, DashboardData, Finance, Lead, Order, Payload, Product, RetailApi, Session, Task, WriteKind } from './domain';

export type WorkspaceData = { customers: Customer[]; leads: Lead[]; orders: Order[]; products: Product[]; tasks: Task[]; finance: Finance; dashboard: DashboardData };
export type Workspace = { api: RetailApi; data: WorkspaceData; session: Session; busy: boolean; prepare: (kind: WriteKind, payload: Payload) => Promise<void>; refresh: () => void; operations: () => void; notify: (text: string) => void };
export const WorkspaceContext = createContext<Workspace | null>(null);
export function useWorkspace() { const workspace = useContext(WorkspaceContext); if (!workspace) throw new Error('Workspace is not ready.'); return workspace; }
export function Panel({ title, description, icon: Icon, action, children, className = '' }: { title: string; description?: string; icon?: LucideIcon; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><div className="panel-heading"><div><h2>{Icon && <Icon size={17} aria-hidden="true" />}{title}</h2>{description && <p>{description}</p>}</div>{action}</div>{children}</section>;
}
export function ProductIcon({ name }: { name: string }) { const Icon = name === 'Monitor' ? Monitor : name === 'Keyboard' ? Keyboard : Mouse; return <span className="product-icon"><Icon size={19} strokeWidth={1.65} aria-hidden="true" /></span>; }
export function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const element = ref.current; element?.showModal(); return () => element?.close(); }, []);
  return <dialog ref={ref} className={`detail-dialog ${wide ? 'wide-dialog' : ''}`} aria-label={title} onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}><div className="dialog-heading"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close details"><X size={21} /></button></div>{children}</dialog>;
}
export function Status({ value }: { value: string }) { return <span className={`status-chip ${['Paid','Completed','Confirmed','Stored','Sent'].includes(value) ? 'paid' : ['Cancelled','Unsubscribed','Delivery failed','Not interested'].includes(value) ? 'closed' : value === 'Interested' ? 'interested' : 'open'}`}>{value === 'Paid' && <Check size={12} aria-hidden="true" />}{value}</span>; }
export type Column<T> = { label: string; render: (row: T) => ReactNode; numeric?: boolean };
export function Table<T extends { id: string }>({ rows, columns, empty = 'No records found.', description }: { rows: T[]; columns: Column<T>[]; empty?: string; description?: string }) {
  return <div className="table-wrap"><table className="records-table">{description && <caption className="sr-only">{description}</caption>}<thead><tr>{columns.map(column => <th key={column.label} scope="col" className={column.numeric ? 'numeric' : ''}>{column.label}</th>)}</tr></thead><tbody>{rows.length ? rows.map(row => <tr key={row.id}>{columns.map(column => <td key={column.label} className={column.numeric ? 'numeric' : ''}>{column.render(row)}</td>)}</tr>) : <tr><td colSpan={columns.length} className="empty-state"><strong>{empty}</strong></td></tr>}</tbody></table></div>;
}
export function DetailsButton({ onClick, label = 'Details' }: { onClick: () => void; label?: string }) { return <button className="row-button" onClick={onClick}>{label}<ChevronRight size={15} aria-hidden="true" /></button>; }
export function SubmitGate({ disabled = false, label = 'Prepare request' }: { disabled?: boolean; label?: string }) {
  const { session, busy, operations } = useWorkspace(); const blocked = !session.reviewed || !!session.receipt;
  return <div className="form-actions"><div>{blocked && <div className="gate-message"><span>{session.receipt ? 'Resolve the outstanding request before making another change.' : 'Review recovery records in Operations to enable changes.'}</span><button type="button" className="text-button" onClick={operations}>Open Operations</button></div>}</div><button className="primary-button" type="submit" disabled={busy || blocked || disabled}>{busy ? 'Preparing…' : label}</button></div>;
}
export function Form({ children, onSubmit }: { children: ReactNode; onSubmit: (values: FormData) => Promise<void> | void }) {
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setError(''); try { await onSubmit(new FormData(event.currentTarget)); } catch (cause) { setError(cause instanceof Error ? cause.message : 'The request could not be prepared.'); } }
  return <form onSubmit={submit} className="business-form">{children}{error && <div role="alert" className="inline-error">{error}</div>}</form>;
}
export const textValue = (values: FormData, name: string) => String(values.get(name) ?? '').trim();
export function downloadFile(name: string, contents: string, type = 'application/json') { const url = URL.createObjectURL(new Blob([contents], { type })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
export function Search({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) { return <label className="search-control"><span className="sr-only">{label}</span><input type="search" value={value} onChange={event => onChange(event.target.value)} placeholder={label} /></label>; }
export function SummaryCards({ items }: { items: { label: string; value: ReactNode; description: string; icon: LucideIcon }[] }) { return <section className="page-summary">{items.map(({ label, value, description, icon: Icon }) => <div className="summary-card" key={label}><div><span>{label}</span><strong>{value}</strong><small>{description}</small></div><span className="metric-icon teal"><Icon size={19} aria-hidden="true" /></span></div>)}</section>; }
