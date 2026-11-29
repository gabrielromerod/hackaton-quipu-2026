@echo off
setlocal
cd /d "%~dp0"
set "OPEN_QUIPU_DIR="
if exist "runtime\python\python.exe" (
    "runtime\python\python.exe" -B -X utf8 "visualization\serve_3d.py" --port 0 --open
) else (
    python -B -X utf8 "visualization\serve_3d.py" --port 0 --open
)
if errorlevel 1 pause
