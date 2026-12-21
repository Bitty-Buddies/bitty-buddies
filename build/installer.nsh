; Bitty Hub is for personal computers: the setup stops on a work or school computer, meaning one joined to
; an organisation's network (Windows domain) or its Microsoft Entra ID (Azure AD). A personal PC with just a
; work account added (Outlook, Teams) is not blocked. (Plain string checks, no helper functions, so the
; uninstaller build has nothing unused to warn about.)
!macro customInit
  ; The setup runs as 32-bit, so reach the real System32 through Sysnative when it's there.
  StrCpy $R1 "$WINDIR\Sysnative\dsregcmd.exe"
  IfFileExists $R1 +2 0
    StrCpy $R1 "$SYSDIR\dsregcmd.exe"
  IfFileExists $R1 0 bb_fallback
    nsExec::ExecToStack '"$R1" /status'
    Pop $R0
    Pop $R2
    StrCmp $R0 "0" 0 bb_fallback
    StrLen $R5 $R2
    StrCpy $R6 0
  bb_loop:
    IntCmp $R6 $R5 bb_ok 0 bb_ok
    StrCpy $R7 $R2 18 $R6
    StrCmp $R7 "DomainJoined : YES" bb_work
    StrCpy $R7 $R2 19 $R6
    StrCmp $R7 "AzureAdJoined : YES" bb_work
    StrCpy $R7 $R2 22 $R6
    StrCmp $R7 "EnterpriseJoined : YES" bb_work
    IntOp $R6 $R6 + 1
    Goto bb_loop
  bb_fallback:
    ReadEnvStr $R3 USERDNSDOMAIN
    StrCmp $R3 "" bb_ok bb_work
  bb_work:
    MessageBox MB_OK|MB_ICONSTOP "Bitty Hub can't be installed on work or school computers.$\r$\n$\r$\nThis computer belongs to a company, school or other organisation. Bitty Hub is only for personal computers.$\r$\n$\r$\nPlease don't try to install it on a work or school computer: organisations often monitor what's installed, so it may be picked up by their IT team and could break their rules." /SD IDOK
    SetErrorLevel 3
    Quit
  bb_ok:
!macroend
