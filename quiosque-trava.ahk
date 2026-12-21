; ============================================================
; Papelaria Marwan - Trava do quiosque de autoatendimento
;
; Roda junto com o Chrome em modo quiosque e faz três coisas:
;   1. Bloqueia todas as teclas e combinações que tirariam o
;      cliente do autoatendimento (Windows, Alt+Tab, Alt+F4,
;      Ctrl+W/N/T, F11/F12, gerenciador de tarefas etc.)
;   2. Abre o Chrome em tela cheia na tela de autoatendimento
;      e reabre automaticamente se ele fechar por acidente
;   3. Só sai com o atalho reservado do atendente — que
;      desbloqueia as teclas e fecha o quiosque
;
; Para trocar o atalho de saída, mude a linha de hotkey abaixo
; (^ = Ctrl, ! = Alt, + = Shift).
;
; Requer AutoHotkey v2 (server/tools/AutoHotkey64.exe).
; ============================================================

#Requires AutoHotkey v2.0
#SingleInstance Force
#UseHook true
Persistent

; ---------- configuração ----------
chromePadrao := "C:\Program Files\Google\Chrome\Application\chrome.exe"
chromeAlternativo := "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
chrome := FileExist(chromePadrao) ? chromePadrao : chromeAlternativo
urlQuiosque := "https://localhost:5173/autoatendimento"
; Perfil separado do Chrome: garante que o modo quiosque vale mesmo se o
; atendente já estiver com o Chrome comum aberto, e isola o quiosque.
perfilQuiosque := EnvGet("LOCALAPPDATA") "\PapelariaMarwanQuiosque"

pidQuiosque := 0
saindo := false

argumentosQuiosque := '--kiosk'
    . ' --no-first-run --no-default-browser-check'
    . ' --disable-session-crashed-bubble --hide-crash-restore-bubble'
    . ' --overscroll-history-navigation=0'  ; impede voltar página com gesto de arrastar
    . ' --disable-pinch'                     ; impede zoom com gesto de pinça
    . ' --user-data-dir="' perfilQuiosque '"'
    . ' "' urlQuiosque '"'

abrirQuiosque() {
    global pidQuiosque, chrome, argumentosQuiosque
    if !FileExist(chrome)
        return
    Run('"' chrome '" ' argumentosQuiosque, , , &pidQuiosque)
}

; Vigia o Chrome: se fechar por acidente ou falha, reabre em segundos.
vigiarQuiosque() {
    global pidQuiosque, saindo
    if saindo
        return
    if (pidQuiosque = 0 || !ProcessExist(pidQuiosque))
        abrirQuiosque()
}

abrirQuiosque()
SetTimer(vigiarQuiosque, 2000)

; ---------- atalho de saída do atendente ----------
^!+k::sairDoQuiosque()

sairDoQuiosque() {
    global saindo, pidQuiosque
    saindo := true
    SetTimer(vigiarQuiosque, 0)
    if (pidQuiosque != 0 && ProcessExist(pidQuiosque))
        ProcessClose(pidQuiosque)
    ExitApp()
}

; ---------- teclas bloqueadas ----------
; Menu iniciar e todas as combinações com a tecla Windows
LWin::Return
RWin::Return

; Troca de janelas e fechamento
!Tab::Return
!+Tab::Return
!F4::Return
!Esc::Return
!Space::Return
^Esc::Return
^+Esc::Return   ; gerenciador de tarefas

; Tela cheia e ferramentas de desenvolvedor
F11::Return
F12::Return

; Atalhos do navegador: janelas/abas novas, fechar, navegação e recarregar
^n::Return      ; nova janela
^+n::Return     ; nova janela anônima
^t::Return      ; nova aba
^+t::Return     ; reabrir aba
^w::Return      ; fechar aba
^+w::Return     ; fechar janela
^F4::Return
^l::Return      ; barra de endereço
!d::Return
^p::Return      ; diálogo de impressão do navegador (a impressão é pelo sistema)
^+p::Return
^h::Return      ; histórico
^j::Return      ; downloads
^u::Return      ; código-fonte
^s::Return      ; salvar página
^f::Return      ; busca na página
^g::Return
^r::Return      ; recarregar
F5::Return
^+i::Return     ; devtools
^+j::Return
^+c::Return
^+q::Return
^+Delete::Return
^Tab::Return    ; troca de abas
^+Tab::Return
^PgUp::Return
^PgDn::Return
!Left::Return   ; voltar página
!Right::Return  ; avançar página
!Home::Return

; Zoom por teclado (confunde o cliente; a tela já é em tamanho grande)
^=::Return
^-::Return
^0::Return
