import type { Payload, ReadKind, RetailApi, Session } from './domain';

class ServerApi implements RetailApi {
  private csrf = '';
  async session(): Promise<Session> {
    const response = await fetch('/api/session', { credentials: 'same-origin', cache: 'no-store' });
    if (response.status === 401) throw new Error('Sign in to access your owner workspace.');
    if (!response.ok) throw new Error('The application server is unavailable. Please try again.');
    const session = await response.json() as Session; this.csrf = session.csrf ?? ''; return session;
  }
  private async send<T>(body: Payload): Promise<T> {
    if (!this.csrf) await this.session();
    let response: Response;
    try { response = await fetch('/api/action', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': this.csrf }, body: JSON.stringify(body) }); }
    catch { throw new Error('Connection interrupted. Check Operations before submitting anything again.'); }
    const result = await response.json();
    if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : 'The request could not be completed.');
    return result as T;
  }
  read<T>(kind: ReadKind, payload: Payload = {}) { return this.send<T>({ action: 'read', kind, payload }); }
  command(action: 'review' | 'prepare' | 'acknowledge' | 'dispatch' | 'restore' | 'reconcile', payload: Payload = {}) { return this.send<Session>({ action, ...payload }); }
  async logout() {
    const response = await fetch('/api/logout', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': this.csrf }, body: '{}' });
    if (!response.ok) { const body = await response.json(); throw new Error(body.detail ?? 'Sign-out could not be completed.'); }
    window.location.assign('/auth/login');
  }
}

export async function createApi(): Promise<RetailApi> {
  // This adapter exists only for the separately published browser review.
  // Connected builds always use the Python API and never fall back to fixtures.
  if (import.meta.env.MODE !== 'connected') {
    const { ReviewApi } = await import('./review-api');
    return new ReviewApi();
  }
  return new ServerApi();
}
