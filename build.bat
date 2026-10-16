@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==== Kho dam keo HAK - dong goi ban 3.1.49 ====

where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] Chua cai Node.js. Cai ban LTS tu https://nodejs.org roi chay lai.
  pause
  exit /b 1
)

if not exist node_modules (
  echo [1/4] Cai thu vien ^(npm install^) - can mang, mat vai phut...
  call npm install
  if errorlevel 1 goto loi
) else (
  echo [1/4] Da co node_modules, bo qua npm install.
)

echo [2/4] Chay kiem thu ^(npm test^)...
call npm test
if errorlevel 1 goto loi

echo [3/4] Dong goi ^(npm run dist^)...
call npm run dist
if errorlevel 1 goto loi

echo [4/4] Xong. File nam trong thu muc dist\
dir /b dist\*.exe
pause
exit /b 0

:loi
echo.
echo [LOI] Dong goi that bai. Xem thong bao ben tren.
pause
exit /b 1
