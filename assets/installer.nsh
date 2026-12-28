; Custom Windows NSIS installer/uninstaller behavior for OX Music.
; - Best-effort single uninstall ping for OX Music Analytics (real uninstalls only).
; - Optional checkbox on uninstall to completely remove all user data, settings, and caches.
; - Leaves zero background processes behind; fails silently within 3s if offline/blocked.

!macro _oxTrimCrLf _var
  ${Do}
    StrCpy $R9 ${_var} 1 -1
    ${If} $R9 == "$\r"
    ${OrIf} $R9 == "$\n"
      StrCpy ${_var} ${_var} -1
    ${Else}
      ${ExitDo}
    ${EndIf}
  ${Loop}
!macroend

!ifndef BUILD_UNINSTALLER
!ifndef ONE_CLICK
!macro customInit
  ; In assisted (oneClick: false) builds, installSection.nsh skips CHECK_APP_RUNNING
  ; when UAC_IsInnerInstance is true (silent per-machine updates after UAC elevation).
  ; Wait briefly and force-close lingering app processes so old-uninstaller.exe does
  ; not fail silently under /S.
  ${if} ${Silent}
  ${andIf} ${isUpdated}
  ${andIf} ${UAC_IsInnerInstance}
    Sleep 1500
    ${if} ${FileExists} "$SYSDIR\taskkill.exe"
      Push $R8
      nsExec::Exec '"$SYSDIR\taskkill.exe" /F /T /IM "${APP_EXECUTABLE_FILENAME}"'
      Pop $R8
      Pop $R8
    ${endIf}
    Sleep 500
  ${endIf}
!macroend
!endif
!endif

!ifdef BUILD_UNINSTALLER
  !include "nsDialogs.nsh"
  !include "LogicLib.nsh"

  Var oxCompleteRemove
  Var oxCompleteRemoveDialog
  Var oxCompleteRemoveCheckbox

  !macro customUnInit
    StrCpy $oxCompleteRemove "0"
    ClearErrors
    ${GetParameters} $R0
    ${GetOptions} $R0 "--delete-app-data" $R1
    ${IfNot} ${Errors}
      StrCpy $oxCompleteRemove "1"
    ${EndIf}
  !macroend

  !macro customUnWelcomePage
    !insertmacro MUI_UNPAGE_WELCOME
    UninstPage custom un.oxOptionsCreate un.oxOptionsLeave

    Function un.oxOptionsCreate
      ${If} ${Silent}
      ${OrIf} ${isUpdated}
        Abort
      ${EndIf}

      !insertmacro MUI_HEADER_TEXT "Uninstall Options" "Choose whether to remove all OX Music files from this computer."
      nsDialogs::Create 1018
      Pop $oxCompleteRemoveDialog
      ${If} $oxCompleteRemoveDialog == error
        Abort
      ${EndIf}

      ${NSD_CreateCheckbox} 0 14u 100% 16u "Completely remove OX Music (delete all settings, playlists, cache, and data)"
      Pop $oxCompleteRemoveCheckbox
      ${If} $oxCompleteRemove == "1"
        ${NSD_SetState} $oxCompleteRemoveCheckbox ${BST_CHECKED}
      ${Else}
        ${NSD_SetState} $oxCompleteRemoveCheckbox ${BST_UNCHECKED}
      ${EndIf}

      ${NSD_CreateLabel} 12u 34u 95% 44u "Deletes all OX Music AppData, LocalAppData, lyrics SQLite database, motion cover cache, logs, updater cache, and temp files. Leave unchecked to keep your data for future installs."
      Pop $0

      nsDialogs::Show
    FunctionEnd

    Function un.oxOptionsLeave
      ${NSD_GetState} $oxCompleteRemoveCheckbox $0
      ${If} $0 == ${BST_CHECKED}
        StrCpy $oxCompleteRemove "1"
      ${Else}
        StrCpy $oxCompleteRemove "0"
      ${EndIf}
    FunctionEnd
  !macroend

  Function un.oxRemoveTempByPattern
    Exch $0 ; pattern (e.g. ox-dlna-cache*)
    Push $1
    Push $2

    FindFirst $2 $1 "$TEMP\$0"
    ${DoWhile} $1 != ""
      ${If} $1 != "."
      ${AndIf} $1 != ".."
        ${If} ${FileExists} "$TEMP\$1\*.*"
          RMDir /r "$TEMP\$1"
        ${Else}
          Delete "$TEMP\$1"
        ${EndIf}
      ${EndIf}
      FindNext $2 $1
    ${Loop}
    FindClose $2

    Pop $2
    Pop $1
    Pop $0
  FunctionEnd
!endif

!macro customUnInstall
  ${ifNot} ${isUpdated}
    Push $0
    Push $1
    Push $2
    Push $3
    Push $4
    Push $R9

    StrCpy $4 "0"
    ${If} $installMode == "all"
      SetShellVarContext current
      StrCpy $4 "1"
    ${EndIf}

    StrCpy $3 "$APPDATA\ox-music\ox-uninstall.txt"
    ${If} ${FileExists} "$3"
      ClearErrors
      FileOpen $R9 "$3" r
      IfErrors _ox_skip_ping
      FileRead $R9 $0
      FileRead $R9 $1
      FileRead $R9 $2
      FileClose $R9

      !insertmacro _oxTrimCrLf $0
      !insertmacro _oxTrimCrLf $1
      !insertmacro _oxTrimCrLf $2

      ${If} $0 != ""
      ${AndIf} $1 != ""
      ${AndIf} $2 != ""
        StrCpy $R9 "$SYSDIR\curl.exe"
        ${IfNot} ${FileExists} "$R9"
          StrCpy $R9 "$WINDIR\Sysnative\curl.exe"
        ${EndIf}
        ${If} ${FileExists} "$R9"
          nsExec::Exec '"$R9" --max-time 3 --silent --fail -X POST -H "x-install-id: $1" -H "Authorization: Bearer $2" -H "content-type: application/json" -d "{}" "$0/v1/uninstall"'
          Pop $R9
        ${EndIf}
      ${EndIf}

      _ox_skip_ping:
      Delete "$3"
    ${EndIf}

    !ifdef BUILD_UNINSTALLER
      ${If} $oxCompleteRemove == "1"
        RMDir /r "$APPDATA\ox-music"
        RMDir /r "$APPDATA\OX Music"
        RMDir /r "$APPDATA\${APP_FILENAME}"
        !ifdef APP_PRODUCT_FILENAME
          RMDir /r "$APPDATA\${APP_PRODUCT_FILENAME}"
        !endif
        !ifdef APP_PACKAGE_NAME
          RMDir /r "$APPDATA\${APP_PACKAGE_NAME}"
        !endif

        RMDir /r "$LOCALAPPDATA\ox-music"
        RMDir /r "$LOCALAPPDATA\OX Music"
        RMDir /r "$LOCALAPPDATA\ox-music-updater"

        Push "ox-dlna-cache*"
        Call un.oxRemoveTempByPattern
        Push "ox-music-diagnostics-*"
        Call un.oxRemoveTempByPattern
        Push "dlna-speed-*"
        Call un.oxRemoveTempByPattern

        DeleteRegKey HKCU "Software\OX Music"
        DeleteRegKey HKCU "Software\ox-music"
        ${If} $4 == "1"
          DeleteRegKey HKLM "Software\OX Music"
          DeleteRegKey HKLM "Software\ox-music"
        ${EndIf}
      ${EndIf}
    !endif

    ${If} $4 == "1"
      SetShellVarContext all
    ${EndIf}

    Pop $R9
    Pop $4
    Pop $3
    Pop $2
    Pop $1
    Pop $0
  ${endif}
!macroend
