@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Zeyd O.S
python ulash.py
start "" /b cmd /c "timeout /t 3 >nul & start http://127.0.0.1:8765"
rem Server Ace'ning faqat o'qiydigan jarayonini o'zi ishga tushiradi. Bu oyna yopilsa, hammasi to'xtaydi.
python server.py
pause
