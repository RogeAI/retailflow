"""One local process preserves the existing session-bound recovery model."""
import os
import uvicorn

if __name__ == '__main__':
    host = '127.0.0.1' if os.getenv('ERP_MODE','demo') == 'demo' else os.getenv('ERP_BIND_HOST','127.0.0.1')
    uvicorn.run('api:app', host=host, port=int(os.getenv('ERP_PORT','8000')), workers=1, proxy_headers=False)
