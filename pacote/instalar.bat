@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Papelaria Marwan - Instalacao inicial

echo ============================================================
echo   Papelaria Marwan - INSTALACAO INICIAL
echo.
echo   Este passo prepara o computador para o sistema.
echo   So precisa ser feito UMA VEZ neste computador.
echo ============================================================
echo.

rem --- precisa de permissao de administrador (firewall e certificado) ---
net session >nul 2>&1
if errorlevel 1 (
    echo O Windows vai pedir permissao de administrador.
    echo Clique em "Sim" na janela que aparecer.
    echo.
    powershell -Command "Start-Process '%~f0' -Verb RunAs"
    exit /b
)

rem --- 1) verifica o Google Chrome ---
echo [1/5] Verificando o Google Chrome...
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" goto chrome_ok
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" goto chrome_ok
if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" goto chrome_ok
echo.
echo  *** ATENCAO: Google Chrome NAO encontrado! ***
echo  O sistema precisa do Chrome instalado. Baixe em google.com/chrome,
echo  instale e rode este arquivo de novo.
echo.
pause
exit /b 1
:chrome_ok
echo      Chrome encontrado.
echo.

rem --- 2) certificado de seguranca (HTTPS) ---
echo [2/5] Instalando o certificado de seguranca...
echo      Se o Windows perguntar sobre instalar certificado, confirme.
"%~dp0server\tools\mkcert.exe" -install
if errorlevel 1 (
    echo.
    echo  *** ERRO ao instalar a autoridade do certificado. ***
    pause
    exit /b 1
)

if not exist "%~dp0certs" mkdir "%~dp0certs"

rem descobre o endereco IP deste computador na rede da loja
set IP_LOJA=
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "$c = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -ne $null } | Select-Object -First 1; if ($c) { $c.IPv4Address.IPAddress }"`) do set IP_LOJA=%%I

if "%IP_LOJA%"=="" (
    echo      Nenhuma rede detectada; gerando certificado so para este computador.
    "%~dp0server\tools\mkcert.exe" -cert-file "%~dp0certs\papelaria.pem" -key-file "%~dp0certs\papelaria-key.pem" localhost 127.0.0.1 ::1 %COMPUTERNAME%
) else (
    echo      Endereco da loja detectado: %IP_LOJA%
    "%~dp0server\tools\mkcert.exe" -cert-file "%~dp0certs\papelaria.pem" -key-file "%~dp0certs\papelaria-key.pem" localhost 127.0.0.1 ::1 %COMPUTERNAME% %IP_LOJA%
)
if errorlevel 1 (
    echo.
    echo  *** ERRO ao gerar o certificado. ***
    pause
    exit /b 1
)

rem copia a autoridade para a pasta publica do sistema: outros aparelhos
rem (celular, segundo computador) baixam por /certificado-papelaria.crt
for /f "usebackq delims=" %%I in (`"%~dp0server\tools\mkcert.exe" -CAROOT`) do set CAROOT=%%I
if exist "%CAROOT%\rootCA.pem" copy /y "%CAROOT%\rootCA.pem" "%~dp0dist\certificado-papelaria.crt" >nul
echo      Certificado gerado.
echo.

rem --- 3) firewall: libera a porta do sistema na rede da loja ---
echo [3/5] Liberando o sistema no firewall do Windows...
netsh advfirewall firewall delete rule name="Papelaria Marwan" >nul 2>&1
netsh advfirewall firewall add rule name="Papelaria Marwan" dir=in action=allow protocol=TCP localport=5173 profile=private,public >nul
if errorlevel 1 (
    echo  *** ATENCAO: nao consegui liberar o firewall. ***
    echo  Outros computadores da loja podem nao conseguir acessar.
) else (
    echo      Porta 5173 liberada.
)
echo.

rem --- 4) verifica a impressora ---
echo [4/5] Verificando a impressora...
powershell -NoProfile -Command "$p = Get-Printer | Where-Object { $_.Name -like '*EPSON*' -or $_.Name -like '*Epson*' } | Select-Object -First 1; if (-not $p) { $p = Get-Printer | Select-Object -First 1 }; $d = Get-CimInstance Win32_Printer | Where-Object { $_.Default -eq $true } | Select-Object -First 1; if ($d) { Write-Output ('      Impressora padrao: ' + $d.Name) } else { Write-Output '      *** ATENCAO: nenhuma impressora padrao definida! ***'; Write-Output '      Instale a impressora da loja e defina como padrao.' }"
echo.

rem --- 5) atalhos na area de trabalho ---
echo [5/5] Criando atalhos na area de trabalho...
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\Iniciar Papelaria Marwan.lnk'); $s.TargetPath = '%~dp0iniciar-papelaria.bat'; $s.WorkingDirectory = '%~dp0'; $s.Description = 'Liga o sistema da papelaria'; $s.Save()"
echo      Atalho criado.
echo.

echo ============================================================
echo   INSTALACAO CONCLUIDA!
echo.
echo   Proximos passos:
echo   1. De um duplo clique em "Iniciar Papelaria Marwan"
echo      (atalho na area de trabalho ou iniciar-papelaria.bat)
echo   2. Abra o Chrome em:  https://localhost:5173
echo   3. Crie o primeiro usuario (administrador da loja)
echo.
echo   Para o quiosque de autoatendimento, use o arquivo
echo   iniciar-autoatendimento.bat  (saida pelo atalho do atendente)
echo.
echo   Leia o arquivo LEIA-ME.txt para os detalhes.
echo ============================================================
echo.
pause
