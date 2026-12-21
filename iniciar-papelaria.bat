@echo off
rem ============================================================
rem  Papelaria Marwan - Iniciar sistema
rem  Duplo clique neste arquivo para ligar o sistema.
rem  O backup diario e feito automaticamente neste momento.
rem  Para desligar, feche esta janela.
rem ============================================================

cd /d "%~dp0"

echo Iniciando o sistema da Papelaria Marwan...
echo.
echo Quando aparecer "Local: https://localhost:5173", abra o Google Chrome
echo nesse endereco. Para outros computadores da loja, use o endereco
echo "Rede" que aparece na lista.
echo.

npm run dev:all

pause
