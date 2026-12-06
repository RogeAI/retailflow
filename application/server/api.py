"""Same-origin React API. Existing gateway and recovery classes remain authoritative.

Default: isolated local sample gateway. Live access requires explicit configuration,
validated OIDC owner identity and a saved receipt before every protected dispatch.
"""
from __future__ import annotations
import json
import os
import re
import secrets
import threading
import time
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from starlette.concurrency import run_in_threadpool
from starlette.middleware.sessions import SessionMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.staticfiles import StaticFiles

from demo_gateway import DemoGateway
from erp_client import Gateway, PendingMutation, READS, WRITES, owner_allowed, request as gateway_request


@dataclass
class Settings:
    mode: str = 'demo'
    session_secret: str = field(default_factory=lambda: secrets.token_urlsafe(48))
    origin: str = 'http://127.0.0.1:8000'
    gateway_url: str = ''
    gateway_key: str = ''
    owner_issuer: str = ''
    owner_subject: str = ''
    client_id: str = ''
    client_secret: str = ''
    metadata_url: str = ''

    @classmethod
    def from_env(cls):
        mode = os.getenv('ERP_MODE', 'demo')
        if mode not in {'demo', 'live'}:
            raise ValueError('Invalid ERP_MODE')
        if mode == 'live' and os.getenv('ERP_ENABLE_LIVE') != 'true':
            raise ValueError('Live access is not enabled')
        obj = cls(mode=mode, **{key: os.getenv('ERP_' + key.upper(), getattr(cls(), key)) for key in ['session_secret','origin','gateway_url','gateway_key','owner_issuer','owner_subject','client_id','client_secret','metadata_url']})
        if mode == 'live':
            if any(not getattr(obj, key) for key in ['gateway_url','gateway_key','owner_issuer','owner_subject','client_id','client_secret','metadata_url']) or len(obj.session_secret) < 32 or not os.getenv('ERP_SESSION_SECRET'):
                raise ValueError('Complete the live server configuration first')
            for value in [obj.origin, obj.metadata_url, obj.owner_issuer]:
                parsed = urlsplit(value)
                if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.fragment:
                    raise ValueError('Live identity and origin URLs must use HTTPS')
            Gateway(obj.gateway_url, obj.gateway_key, lambda: False)
        elif urlsplit(obj.origin).hostname not in {'127.0.0.1', 'localhost'}:
            raise ValueError('Local sample mode must use a loopback origin')
        return obj


@dataclass
class OwnerSession:
    csrf: str = field(default_factory=lambda: secrets.token_urlsafe(32))
    reviewed: bool = False
    mutation: PendingMutation = field(default_factory=PendingMutation)
    gateway: DemoGateway = field(default_factory=DemoGateway)
    lock: threading.RLock = field(default_factory=threading.RLock)


def validate_payload(kind, payload):
    """Reject excess/wrongly typed API fields before the existing gateway contract."""
    if not isinstance(payload, dict):
        raise ValueError('Invalid request fields')
    fields = {
        'customer.create': ('name email phone address', ''), 'customer.update': ('customerId name email phone address', ''),
        'lead.register': ('name email consent consentDate consentSource', 'productInterest'),
        'lead.update': ('leadId consent consentDate consentSource', ''), 'lead.unsubscribe': ('leadId', ''),
        'lead.convert': ('leadId ownerConfirmed', ''), 'order.create': ('customerId lines', ''),
        'order.pay': ('orderId amountAg', ''), 'order.cancel': ('orderId', ''),
        'inventory.replenish': ('productId quantity', ''), 'inventory.adjust': ('productId delta reason', ''),
        'task.update': ('taskId status', ''),
        'dashboard.read': ('', 'startDate endDate'), 'manager.chat': ('message', ''),
        'customers.list': ('', 'search'), 'leads.list': ('', 'search'), 'orders.list': ('', ''),
        'inventory.list': ('', ''), 'finance.list': ('', ''), 'tasks.list': ('', ''),
    }
    if kind not in fields:
        raise ValueError('Unsupported operation')
    required_fields, optional = (set(value.split()) for value in fields[kind])
    if not required_fields <= payload.keys() or not payload.keys() <= required_fields | optional:
        raise ValueError('Invalid request fields')
    for key, value in payload.items():
        if key in {'quantity', 'delta', 'amountAg'}:
            if type(value) is not int or abs(value) > 2**53 - 1 or key != 'delta' and value <= 0 or key == 'delta' and value == 0:
                raise ValueError('Enter a valid whole quantity or amount')
        elif key in {'consent', 'ownerConfirmed'}:
            if type(value) is not bool:
                raise ValueError('Invalid confirmation')
        elif key == 'lines':
            if not isinstance(value, list) or not 1 <= len(value) <= 3 or any(not isinstance(line, dict) or set(line) != {'productId','quantity'} or line['productId'] not in {'PRD-001','PRD-002','PRD-003'} or type(line['quantity']) is not int or not 0 < line['quantity'] <= 2**53-1 for line in value) or len({line['productId'] for line in value}) != len(value):
                raise ValueError('Choose valid products and quantities')
        elif key == 'productInterest':
            from erp_client import normalize_product_interest
            normalize_product_interest(value)
        elif value is None and key in {'consentDate','consentSource'}:
            continue
        elif not isinstance(value, str) or len(value) > (3500 if key == 'message' else 500) or any(ord(char) < 32 and not (key in {'message','address'} and char in '\n\t') for char in value):
            raise ValueError('Invalid field value')
        if key in {'startDate','endDate','consentDate'} and value is not None:
            if date.fromisoformat(value).isoformat() != value:
                raise ValueError('Invalid date')
        if key == 'email' and (value != value.strip() or '@' not in value or '.' not in value.rsplit('@',1)[-1]):
            raise ValueError('Enter a valid email address')
    if payload.get('consent') and (not payload.get('consentDate') or not str(payload.get('consentSource') or '').strip()):
        raise ValueError('A consent date and evidence source are required')
    return payload


def create_app(settings: Settings | None = None):
    cfg = settings or Settings.from_env()
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    store: dict[str, OwnerSession] = {}
    app.state.sessions = store
    app.state.settings = cfg
    hostname = urlsplit(cfg.origin).hostname
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=[hostname] if cfg.mode == 'live' else ['127.0.0.1','localhost','testserver'])
    app.add_middleware(SessionMiddleware, secret_key=cfg.session_secret, session_cookie='retailflow_session', same_site='lax', https_only=cfg.mode == 'live', max_age=3600)

    def authorize(req):
        if cfg.mode == 'live' and not owner_allowed(req.session.get('owner', {}), cfg.owner_issuer, cfg.owner_subject, time.time()):
            raise HTTPException(401, 'Owner sign-in is required or has expired.')

    def owner_session(req, create=False):
        authorize(req)
        sid = req.session.get('sid')
        if create and (not sid or sid not in store):
            if len(store) >= 1000:
                raise HTTPException(503, 'Session capacity reached. Contact the operator.')
            sid = secrets.token_urlsafe(32)
            req.session['sid'] = sid
            store[sid] = OwnerSession()
        if sid not in store:
            raise HTTPException(409, 'Your session has ended. Reload and restore any saved recovery receipt.')
        return store[sid]

    def snapshot(state):
        mut = state.mutation
        return {'reviewed': state.reviewed, 'receipt': mut.receipt, 'receiptSaved': mut.receipt_saved, 'authenticated': cfg.mode == 'live',
                'lastStatus': mut.last_status, 'canDispatch': mut.pending is not None and mut.receipt_saved and mut.last_status in (None,'busy'),
                'owner': 'Roger Liftel', 'reportingDate': '2026-11-29' if cfg.mode == 'demo' else datetime.now(ZoneInfo('Asia/Jerusalem')).date().isoformat(), 'csrf': state.csrf}

    @app.middleware('http')
    async def boundaries(req: Request, call_next):
        if cfg.mode == 'live' and req.url.scheme != 'https':
            return JSONResponse({'detail': 'HTTPS is required.'}, status_code=400)
        if req.url.path.startswith('/api/') and req.method != 'GET':
            if req.headers.get('origin') not in (None, cfg.origin) or req.headers.get('sec-fetch-site') == 'cross-site':
                return JSONResponse({'detail': 'Cross-origin requests are not allowed.'}, status_code=403)
            if req.headers.get('content-type','').split(';')[0] != 'application/json':
                return JSONResponse({'detail': 'JSON content is required.'}, status_code=415)
            body = bytearray()
            async for chunk in req.stream():
                body.extend(chunk)
                if len(body) > 65536:
                    return JSONResponse({'detail': 'Request is too large.'}, status_code=413)
            req._body = bytes(body)
        response = await call_next(req)
        if req.url.path.startswith('/api/') or req.url.path.startswith('/auth/'):
            response.headers['Cache-Control'] = 'no-store'
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Referrer-Policy'] = 'same-origin'
        response.headers['X-Frame-Options'] = 'DENY'
        return response

    @app.get('/api/session')
    def session(req: Request):
        return snapshot(owner_session(req, create=True))

    def execute(req, state, body):
        with state.lock:
            action, mut = body.get('action'), state.mutation
            if action == 'read':
                if set(body) != {'action','kind','payload'} or body['kind'] not in READS:
                    raise ValueError('Unsupported read request')
                kind = body['kind']; payload = validate_payload(kind, body['payload'])
                gateway = state.gateway if cfg.mode == 'demo' else Gateway(cfg.gateway_url, cfg.gateway_key, lambda: (authorize(req) or True))
                result = gateway.call(gateway_request(kind, payload))
                if result['status'] != 'ok':
                    raise HTTPException(503, 'Data is temporarily unavailable. Please refresh.')
                data = result['data']
                # Display-only wording changes; the source fixture remains unchanged.
                if cfg.mode == 'demo':
                    if kind == 'tasks.list':
                        for row in data['rows']: row['title'] = row['title'].replace('synthetic', 'customer')
                    elif kind == 'leads.list':
                        for row in data['rows']: row['consentSource'] = (row.get('consentSource') or '').replace('Synthetic consent','Customer registration') or None
                    elif kind == 'finance.list':
                        for row in data['documents']:
                            if row['status'] == 'Simulated': row['status'] = 'Prepared'
                    elif kind == 'manager.chat':
                        d = state.gateway.read('dashboard.read', {})
                        question = payload['message'].lower()
                        if re.search(r'\b(buy|purchase|change|delete|pay|reserve|adjust|update)\b', question):
                            data['answer'] = 'I can report on the business. Use the management screens to make changes.'
                        elif re.search(r'stock|inventory|available', question):
                            products = state.gateway.read('inventory.list', {})['rows']
                            data['answer'] = 'Current available stock:\n' + '\n'.join(f"{p['name']}: {p['available']} units" for p in products)
                        elif 'task' in question:
                            tasks = state.gateway.read('tasks.list', {})['rows']
                            active = [task for task in tasks if task['status'] in {'Open','In progress'}]
                            data['answer'] = f"You have {len(active)} open task(s).\n" + '\n'.join(f"{task['title'].replace('synthetic', 'customer')} — {task['status']}" for task in active)
                        else:
                            data['answer'] = f"Revenue: ₪{d['revenueAg']/100:,.2f} excluding VAT.\nGross profit: ₪{d['grossProfitAg']/100:,.2f}.\nOutstanding payments: ₪{d['outstandingAg']/100:,.2f}."
                return data
            if action == 'review' and set(body) == {'action','reviewed'} and type(body['reviewed']) is bool:
                state.reviewed = body['reviewed']
            elif action == 'prepare' and set(body) == {'action','kind','payload'}:
                if body['kind'] not in WRITES:
                    raise ValueError('Unsupported business operation')
                mut.begin(body['kind'], validate_payload(body['kind'], body['payload']), prior_reviewed=state.reviewed)
            elif action == 'acknowledge' and set(body) == {'action','operationId','saved'} and body['saved'] is True:
                mut.acknowledge_saved_receipt(body['operationId'])
            elif action == 'dispatch' and set(body) == {'action'}:
                original = mut.mark_dispatched()
                gateway = state.gateway if cfg.mode == 'demo' else Gateway(cfg.gateway_url, cfg.gateway_key, lambda: (authorize(req) or True))
                try:
                    result = gateway.call(original, receipt_saved=mut.receipt_saved) if cfg.mode == 'live' else gateway.call(original)
                except HTTPException:
                    # Dispatch identity remains in progress; expiry never authorizes replay.
                    raise
                except Exception:
                    result = {'requestId': original['operationId'], 'status': 'outcome_unknown', 'data': None}
                mut.finish(result)
            elif action == 'restore' and set(body) == {'action','raw'}:
                mut.restore(body['raw'])
            elif action == 'reconcile' and set(body) == {'action','operationId','evidenceRef','confirmed'} and body['confirmed'] is True:
                mut.acknowledge_manual_reconciliation(body['operationId'], body['evidenceRef'])
            else:
                raise ValueError('Unsupported action or fields')
            return snapshot(state)

    @app.post('/api/action')
    async def action(req: Request):
        state = owner_session(req)
        if not secrets.compare_digest(req.headers.get('x-csrf-token', ''), state.csrf):
            raise HTTPException(403, 'Reload the application before making this request.')
        try:
            body = await req.json()
            if not isinstance(body, dict):
                raise ValueError('Invalid request')
            return await run_in_threadpool(execute, req, state, body)
        except (ValueError, TypeError, KeyError, OverflowError) as error:
            raise HTTPException(422, str(error) if isinstance(error, ValueError) else 'Invalid request fields.') from None

    if cfg.mode == 'live':
        from authlib.integrations.starlette_client import OAuth
        oauth = OAuth()
        oauth.register('owner', client_id=cfg.client_id, client_secret=cfg.client_secret, server_metadata_url=cfg.metadata_url, client_kwargs={'scope':'openid profile email', 'code_challenge_method':'S256'})

        @app.get('/auth/login')
        async def login(req: Request):
            return await oauth.owner.authorize_redirect(req, cfg.origin + '/auth/callback')

        @app.get('/auth/callback')
        async def callback(req: Request):
            try:
                token = await oauth.owner.authorize_access_token(req, leeway=0)
                claims = token.get('userinfo', {})
                if not owner_allowed(claims, cfg.owner_issuer, cfg.owner_subject, time.time()):
                    raise ValueError('Owner authorization denied')
                # Keep opaque session identity and minimal verified claims; never tokens.
                req.session['owner'] = {key: claims[key] for key in ['iss','sub','exp']}
                return RedirectResponse('/', status_code=303)
            except Exception:
                req.session.pop('owner', None)
                return JSONResponse({'detail':'Owner sign-in could not be verified.'}, status_code=401)

    @app.post('/api/logout')
    def logout(req: Request):
        state = owner_session(req)
        if not secrets.compare_digest(req.headers.get('x-csrf-token',''),state.csrf): raise HTTPException(403,'Invalid request')
        if state.mutation.receipt: raise HTTPException(409,'Retain the receipt and reconcile the outstanding request before signing out.')
        store.pop(req.session.get('sid'), None); req.session.clear()
        return {'ok': True}

    dist = Path(__file__).resolve().parent.parent / 'dist'
    if (dist / 'assets').is_dir(): app.mount('/assets', StaticFiles(directory=dist / 'assets'), name='assets')

    @app.get('/')
    def index():
        if not (dist / 'index.html').exists(): raise HTTPException(503,'Build the connected frontend first.')
        return FileResponse(dist / 'index.html')

    return app


app = create_app()
