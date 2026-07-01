@echo off
cd /d "%~dp0"
echo Starting CarePilot AI local server...
echo.
echo Keep this window open while testing the MVP.
echo Open: http://127.0.0.1:5177/
echo.
python -m http.server 5177 --bind 127.0.0.1
pause
