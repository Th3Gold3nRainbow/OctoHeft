Var EscapedInstDir
Var OctoHeftLangCode

!macro NSIS_HOOK_POSTINSTALL
  ; Persist NSIS installer UI language so first launch matches the user's selected setup language
  StrCpy $OctoHeftLangCode "en"
  ${If} $LANGUAGE = ${LANG_FRENCH}
  ${OrIf} $LANGUAGE = 1036
    StrCpy $OctoHeftLangCode "fr"
  ${ElseIf} $LANGUAGE = ${LANG_SPANISH}
  ${OrIf} $LANGUAGE = 1034
  ${OrIf} $LANGUAGE = 3082
    StrCpy $OctoHeftLangCode "es"
  ${ElseIf} $LANGUAGE = ${LANG_GERMAN}
  ${OrIf} $LANGUAGE = 1031
    StrCpy $OctoHeftLangCode "de"
  ${ElseIf} $LANGUAGE = ${LANG_RUSSIAN}
  ${OrIf} $LANGUAGE = 1049
    StrCpy $OctoHeftLangCode "ru"
  ${ElseIf} $LANGUAGE = ${LANG_SIMPCHINESE}
  ${OrIf} $LANGUAGE = 2052
    StrCpy $OctoHeftLangCode "zh"
  ${ElseIf} $LANGUAGE = ${LANG_ARABIC}
  ${OrIf} $LANGUAGE = 1025
    StrCpy $OctoHeftLangCode "ar"
  ${EndIf}

  ; Write chosen 2-letter installer language code next to OctoHeft.exe for first-launch sync
  FileOpen $0 "$INSTDIR\install_lang.txt" w
  FileWrite $0 "$OctoHeftLangCode"
  FileClose $0

  WriteRegStr HKCU "Software\OctoHeft" "Language" "$OctoHeftLangCode"
  ${If} $UpdateMode <> 1
    WriteRegStr HKCU "Software\OctoHeft" "InstallerLanguageOverride" "$OctoHeftLangCode"
  ${EndIf}

  ; Seed AppData settings_state.json when absent so initial SettingsStore hydration uses $OctoHeftLangCode immediately
  SetShellVarContext current
  CreateDirectory "$APPDATA\octoheft"
  ${IfNot} ${FileExists} "$APPDATA\octoheft\settings_state.json"
    FileOpen $0 "$APPDATA\octoheft\settings_state.json" w
    FileWrite $0 '{"language":"$OctoHeftLangCode"}$\r$\n'
    FileClose $0
  ${EndIf}

  ; Register custom URI protocol handler: octoheft://download?url=...
  WriteRegStr HKCU "Software\Classes\octoheft" "" "URL:OctoHeft Protocol"
  WriteRegStr HKCU "Software\Classes\octoheft" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\octoheft\DefaultIcon" "" "$INSTDIR\OctoHeft.exe,0"
  WriteRegStr HKCU "Software\Classes\octoheft\shell\open\command" "" '"$INSTDIR\OctoHeft.exe" "%1"'

  ; Register Explorer right-click context menu: Verify checksum with OctoHeft
  WriteRegStr HKCU "Software\Classes\*\shell\OctoHeftChecksum" "" "Verify checksum with OctoHeft"
  WriteRegStr HKCU "Software\Classes\*\shell\OctoHeftChecksum" "Icon" "$INSTDIR\OctoHeft.exe"
  WriteRegStr HKCU "Software\Classes\*\shell\OctoHeftChecksum\command" "" '"$INSTDIR\OctoHeft.exe" --verify "%1"'

  ; Generate Native Messaging Host manifests inside $INSTDIR\resources\ pointing directly to OctoHeft.exe
  ; (Chromium CreateProcess rejects CLI flags in "path"; OctoHeft.exe auto-handles both --native-host and browser origin args)
  CreateDirectory "$INSTDIR\resources"
  ${StrRep} $EscapedInstDir "$INSTDIR" "\" "\\"

  FileOpen $0 "$INSTDIR\resources\com.octoheft.downloader.json" w
  FileWrite $0 '{$\r$\n'
  FileWrite $0 '  "name": "com.octoheft.downloader",$\r$\n'
  FileWrite $0 '  "description": "OctoHeft Modern Download Accelerator Native Messaging Host",$\r$\n'
  FileWrite $0 '  "path": "$EscapedInstDir\\OctoHeft.exe",$\r$\n'
  FileWrite $0 '  "type": "stdio",$\r$\n'
  FileWrite $0 '  "allowed_origins": [$\r$\n'
  FileWrite $0 '    "chrome-extension://aibolmgfkghipkcfafhloliegldllgop/",$\r$\n'
  FileWrite $0 '    "chrome-extension://kalfiofhhhcdnnkjehidagebfikodflp/"$\r$\n'
  FileWrite $0 '  ]$\r$\n'
  FileWrite $0 '}$\r$\n'
  FileClose $0

  FileOpen $0 "$INSTDIR\resources\com.octoheft.downloader.firefox.json" w
  FileWrite $0 '{$\r$\n'
  FileWrite $0 '  "name": "com.octoheft.downloader",$\r$\n'
  FileWrite $0 '  "description": "OctoHeft Modern Download Accelerator Native Messaging Host",$\r$\n'
  FileWrite $0 '  "path": "$EscapedInstDir\\OctoHeft.exe",$\r$\n'
  FileWrite $0 '  "type": "stdio",$\r$\n'
  FileWrite $0 '  "allowed_extensions": [$\r$\n'
  FileWrite $0 '    "octoheft@octoheft.dev"$\r$\n'
  FileWrite $0 '  ]$\r$\n'
  FileWrite $0 '}$\r$\n'
  FileClose $0

  ; Register Native Messaging Host keys for Chrome, Edge, Brave, and Firefox
  WriteRegStr HKCU "Software\Google\Chrome\NativeMessagingHosts\com.octoheft.downloader" "" "$INSTDIR\resources\com.octoheft.downloader.json"
  WriteRegStr HKCU "Software\Microsoft\Edge\NativeMessagingHosts\com.octoheft.downloader" "" "$INSTDIR\resources\com.octoheft.downloader.json"
  WriteRegStr HKCU "Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\com.octoheft.downloader" "" "$INSTDIR\resources\com.octoheft.downloader.json"
  WriteRegStr HKCU "Software\Mozilla\NativeMessagingHosts\com.octoheft.downloader" "" "$INSTDIR\resources\com.octoheft.downloader.firefox.json"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Cleanly remove all OctoHeft shell hooks, protocol schemes, startup keys, and browser integrations
  DeleteRegKey HKCU "Software\OctoHeft"
  DeleteRegKey HKCU "Software\Classes\octoheft"
  DeleteRegKey HKCU "Software\Classes\*\shell\OctoHeftChecksum"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "OctoHeft"

  DeleteRegKey HKCU "Software\Google\Chrome\NativeMessagingHosts\com.octoheft.downloader"
  DeleteRegKey HKCU "Software\Microsoft\Edge\NativeMessagingHosts\com.octoheft.downloader"
  DeleteRegKey HKCU "Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\com.octoheft.downloader"
  DeleteRegKey HKCU "Software\Mozilla\NativeMessagingHosts\com.octoheft.downloader"

  Delete "$INSTDIR\install_lang.txt"
  Delete "$INSTDIR\resources\com.octoheft.downloader.json"
  Delete "$INSTDIR\resources\com.octoheft.downloader.firefox.json"
  RMDir /r "$INSTDIR\resources\extension"
  RMDir "$INSTDIR\resources"
  RMDir "$INSTDIR"

  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    SetShellVarContext current
    RMDir /r "$APPDATA\octoheft"
    RMDir /r "$LOCALAPPDATA\OctoHeft"
  ${EndIf}
!macroend
