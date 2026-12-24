@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js가 필요해요. https://nodejs.org 에서 설치한 뒤 다시 열어 주세요. & pause & exit /b)
set /p ANTHROPIC_API_KEY=Claude API 키를 붙여 넣고 Enter (AI 없이 쓰려면 그냥 Enter): 
start "" http://localhost:8080
node server.js
pause
