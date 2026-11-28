# Windows Smart App Control blocks the .bat launcher?

**Do not disable Smart App Control, antivirus, or PowerShell security settings.** V6 does not include the old `.bat` launcher.

1. Extract the ZIP. Open the extracted `AeroMind_Operations_V8` directory.
2. In Windows File Explorer, click the folder address bar, type `powershell`, then press Enter.
3. Run `py start_here.py` (requires Python **3.11+**). On some systems use `python start_here.py` instead.
4. On first launch, Python creates `.venv` and downloads the packages listed in `requirements.txt`. No administrator account is needed.
5. Open **http://127.0.0.1:8000** in a desktop browser; keep PowerShell open. Ctrl+C stops the server.

If Windows blocks the Python launcher as well, use these commands in the same project folder:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe run.py
```

To restart later, just run:

```powershell
.\.venv\Scripts\python.exe run.py
```

**Troubleshooting**

- `py` not found: install Python 3.11+ from python.org, selecting the PATH option, and reopen PowerShell.
- `No module named fastapi`: run the pip-install command above in the project folder.
- `Address already in use`: stop the earlier AeroMind server with Ctrl+C, or close its terminal; this app binds to local port 8000.
- Blank graphics: update Chrome/Edge and enable hardware acceleration if appropriate. A 2D fallback exists for browsers without WebGL.
- Run history: saved under `experiments/runs.sqlite3` after you execute your first experiment. You can delete that file when the application is stopped to clear history.
- No site is hosted online; `127.0.0.1` refers to your own computer.
