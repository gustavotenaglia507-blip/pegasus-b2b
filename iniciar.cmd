@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Pegasus B2B

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Para abrir o Pegasus, instale o Node.js 24 ou mais novo em https://nodejs.org
  echo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo.
  echo  Instalando o que o sistema precisa na primeira vez...
  echo.
  call npm install
  if errorlevel 1 goto falhou
)

echo.
echo  Compilando a interface...
echo.
call npm run build
if errorlevel 1 goto falhou

echo.
echo  Abrindo o Pegasus no navegador. Deixe esta janela aberta enquanto usar.
echo  Para encerrar, feche esta janela ou aperte Ctrl+C.
echo.
call npm start -- --abrir
goto fim

:falhou
echo.
echo  Algo falhou acima. Copie a mensagem para pedir ajuda.
pause
exit /b 1

:fim
pause
