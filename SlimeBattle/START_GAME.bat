@echo off
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 server.py
) else (
  python server.py
)
if errorlevel 1 echo Please install Python 3 from https://www.python.org/downloads/ and try again.
pause
