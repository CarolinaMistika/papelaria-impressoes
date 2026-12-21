@echo off
rem ============================================================
rem  Papelaria Marwan - Iniciar sistema
rem
rem  Duplo clique neste arquivo para LIGAR o sistema.
rem  Enquanto esta janela estiver aberta, o sistema esta no ar.
rem  O backup diario e feito automaticamente neste momento.
rem
rem  Para usar: abra o Google Chrome em  https://localhost:5173
rem  Para desligar o sistema: feche esta janela.
rem ============================================================

cd /d "%~dp0"
title Papelaria Marwan - sistema no ar (NAO feche esta janela)

echo.
echo   Iniciando o sistema da Papelaria Marwan...
echo.
echo   Quando aparecer a mensagem "Sistema da papelaria rodando",
echo   abra o Google Chrome no endereco:
echo.
echo        https://localhost:5173
echo.
echo   Em outros computadores ou celulares da loja, use o endereco
echo   de rede deste computador (exemplo: https://192.168.0.10:5173).
echo.
echo ------------------------------------------------------------
echo.

set PORTA=5173
"%~dp0runtime\node.exe" "%~dp0node_modules\tsx\dist\cli.mjs" "%~dp0server\src\index.ts"

echo.
echo ------------------------------------------------------------
echo   O sistema parou. Se isso aconteceu sozinho, anote a
echo   mensagem de erro acima e avise o suporte.
echo ------------------------------------------------------------
pause
