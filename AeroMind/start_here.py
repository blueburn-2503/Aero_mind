"""Portable Windows-friendly launcher. Run with: py start_here.py

Creates an isolated Python environment and installs dependencies on first use.
No .bat or .ps1 needs to execute. No elevated permissions required.
"""
from __future__ import annotations
import os
import subprocess
import sys
import venv
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VENV = ROOT / '.venv'
PYTHON = VENV / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')


def main() -> int:
    print('\nAEROMIND V7 / Local Airport AI Project')
    print('Project folder:', ROOT)
    if sys.version_info < (3, 11):
        print('ERROR: Python 3.11 or newer is needed. Current:', sys.version.split()[0])
        return 1
    if not PYTHON.exists():
        print('Creating isolated Python environment...')
        venv.EnvBuilder(with_pip=True).create(VENV)
    check = subprocess.run([str(PYTHON), '-c', "import importlib.util; assert all(importlib.util.find_spec(m) for m in ['fastapi','uvicorn','pydantic','httpx'])"], cwd=ROOT, check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if check.returncode:
        print('Installing dependencies inside .venv (requires internet on first use)...')
        install = subprocess.run([str(PYTHON), '-m', 'pip', 'install', '-r', 'requirements.txt'], cwd=ROOT, check=False)
        if install.returncode:
            print('Dependency installation failed. See RUN_WITHOUT_BAT.md for manual steps.')
            return install.returncode
    print('Opening the server. Visit http://127.0.0.1:8000 in Chrome or Edge.')
    print('Keep this terminal open. Press Ctrl+C to stop.\n')
    try:
        return subprocess.call([str(PYTHON), 'run.py'], cwd=ROOT)
    except KeyboardInterrupt:
        print('\nServer stopped.')
        return 0


if __name__ == '__main__':
    raise SystemExit(main())
