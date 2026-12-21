@echo off
rem ============================================================
rem  Papelaria Marwan - Quiosque de autoatendimento BLOQUEADO
rem
rem  Abre o autoatendimento em tela cheia com o computador
rem  travado: o cliente nao consegue sair para o Windows, trocar
rem  de janela, abrir outras paginas nem fechar o programa.
rem  Se o navegador fechar por acidente, ele reabre sozinho
rem  em segundos.
rem
rem  PARA SAIR (somente o atendente):
rem     aperte as quatro teclas juntas:  Ctrl + Alt + Shift + K
rem
rem  IMPORTANTE: abra primeiro o iniciar-papelaria.bat e espere
rem  o sistema subir.
rem ============================================================

cd /d "%~dp0"

if not exist "%~dp0server\tools\AutoHotkey64.exe" (
    echo.
    echo  ERRO: arquivo server\tools\AutoHotkey64.exe nao encontrado.
    echo  A instalacao esta incompleta.
    echo.
    pause
    exit /b 1
)

rem verifica se o sistema esta no ar; se nao estiver, avisa
curl -sk -o nul --max-time 4 https://localhost:5173/autoatendimento
if errorlevel 1 (
    echo.
    echo  ATENCAO: o sistema da papelaria nao esta respondendo.
    echo  Abra primeiro o iniciar-papelaria.bat e espere aparecer
    echo  "Local: https://localhost:5173".
    echo.
    echo  O quiosque vai abrir mesmo assim em 10 segundos.
    echo  Feche esta janela se quiser cancelar.
    timeout /t 10 >nul
)

start "" "%~dp0server\tools\AutoHotkey64.exe" "%~dp0quiosque-trava.ahk"

echo.
echo  Quiosque de autoatendimento no ar.
echo  Para sair: aperte Ctrl + Alt + Shift + K juntas.
echo.
timeout /t 5 >nul
