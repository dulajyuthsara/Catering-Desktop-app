; Added to the installer by electron-builder (nsis.include in electron-builder.yml).
;
; ADR 0005, PC-25: the records are in one folder for every Windows account on this computer. In ProgramData a
; folder belongs to the account that made it first, and other accounts may only read it. The installer runs as
; administrator, so it makes the folder and lets the local Users group change what is inside.
; The folder name must stay the same as FOLDER_NAME in src/main/app/paths.js.
; S-1-5-32-545 is the Users group in every language of Windows.
; Uninstalling never removes this folder (deleteAppDataOnUninstall: false, S-10).

!macro customInstall
  Push $0
  Push $1
  ReadEnvStr $0 PROGRAMDATA
  ${If} $0 != ""
    CreateDirectory "$0\Lakshitha Catering"
    nsExec::ExecToLog '"$SYSDIR\icacls.exe" "$0\Lakshitha Catering" /grant *S-1-5-32-545:(OI)(CI)M /Q'
    Pop $1
    DetailPrint "Records folder permission for all Windows accounts: $1"
  ${EndIf}
  Pop $1
  Pop $0
!macroend
