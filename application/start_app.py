"""Start the prebuilt React application and local API from one Python process."""
from pathlib import Path
import subprocess
import sys

if __name__ == '__main__':
    root = Path(__file__).resolve().parent
    print('RetailFlow: open http://127.0.0.1:8000 in your browser.', flush=True)
    raise SystemExit(subprocess.call([sys.executable, str(root / 'server' / 'run.py')], cwd=root))
