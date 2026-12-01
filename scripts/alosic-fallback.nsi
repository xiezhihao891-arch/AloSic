Unicode True
!define APPNAME "AloSic"
!ifndef APPVERSION
  !define APPVERSION "0.3.0"
!endif
!ifndef SRCDIR
  !define SRCDIR "dist-app/win-unpacked"
!endif
!ifndef OUTFILE
  !define OUTFILE "dist-app/AloSic-Setup-${APPVERSION}-windows-x64.exe"
!endif
!ifndef ICONFILE
  !define ICONFILE "docs/brand/alosic.ico"
!endif

Name "${APPNAME}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\\Programs\\AloSic"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Icon "${ICONFILE}"
UninstallIcon "${ICONFILE}"

Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "${SRCDIR}/*.*"
  CreateShortCut "$DESKTOP\\AloSic.lnk" "$INSTDIR\\AloSic.exe" "" "$INSTDIR\\AloSic.exe"
  CreateDirectory "$SMPROGRAMS\\AloSic"
  CreateShortCut "$SMPROGRAMS\\AloSic\\AloSic.lnk" "$INSTDIR\\AloSic.exe" "" "$INSTDIR\\AloSic.exe"
  WriteUninstaller "$INSTDIR\\Uninstall.exe"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AloSic" "DisplayName" "AloSic"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AloSic" "DisplayVersion" "${APPVERSION}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AloSic" "Publisher" "AloSic"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AloSic" "UninstallString" "$INSTDIR\\Uninstall.exe"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AloSic" "DisplayIcon" "$INSTDIR\\AloSic.exe"
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AloSic" "NoModify" 1
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AloSic" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\\AloSic.lnk"
  RMDir /r "$SMPROGRAMS\\AloSic"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AloSic"
SectionEnd
