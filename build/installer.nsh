; Kanvaz — Windows "Open with" registration, generated file, do not hand-edit.
; Regenerate with: node tools/gen-nsis-associations.js
; Source of truth: src/openable-types.js (see that file's and this script's own
; header comments for why this exists as a separate, default-handler-safe path).

!ifndef BUILD_UNINSTALLER
Var kzDesktop
Var kzStartMenu
Var kzAssoc
Var kzQuiet

; In: $R0 = flag text such as "/DESKTOP=". Out: $R1 = the one character after it, or "" when absent.
Function kzFlag
  Push $R2
  Push $R3
  Push $R4
  Push $R5
  StrCpy $R1 ""
  StrLen $R2 $R0
  StrLen $R3 $CMDLINE
  StrCpy $R4 0
  kzFlagLoop:
    IntCmp $R4 $R3 kzFlagDone +1 kzFlagDone
    StrCpy $R5 $CMDLINE $R2 $R4
    StrCmp $R5 $R0 kzFlagFound
    IntOp $R4 $R4 + 1
    Goto kzFlagLoop
  kzFlagFound:
    IntOp $R4 $R4 + $R2
    StrCpy $R1 $CMDLINE 1 $R4
  kzFlagDone:
  Pop $R5
  Pop $R4
  Pop $R3
  Pop $R2
FunctionEnd
!endif

!macro KANVAZ_FLAG NAME TARGET DEFAULT
  StrCpy $R0 "/${NAME}="
  Call kzFlag
  ${If} $R1 == ""
    ReadRegStr ${TARGET} SHELL_CONTEXT "Software\Kanvaz\SetupChoices" "Opt${NAME}"
    ${If} ${TARGET} == ""
      StrCpy ${TARGET} "${DEFAULT}"
    ${EndIf}
  ${Else}
    ${If} $R1 != "0"
      StrCpy $R1 "1"
    ${EndIf}
    StrCpy ${TARGET} $R1
    WriteRegStr SHELL_CONTEXT "Software\Kanvaz\SetupChoices" "Opt${NAME}" ${TARGET}
  ${EndIf}
!macroend

!macro KANVAZ_OPEN_WITH EXT PROGID DESCRIPTION
  WriteRegStr SHELL_CONTEXT "Software\Classes\${PROGID}" "" "${DESCRIPTION}"
  WriteRegStr SHELL_CONTEXT "Software\Classes\${PROGID}\DefaultIcon" "" "$appExe,0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\${PROGID}\shell\open\command" "" '"$appExe" "%1"'
  WriteRegNone SHELL_CONTEXT "Software\Classes\.${EXT}\OpenWithProgids" "${PROGID}"
!macroend

!macro KANVAZ_OPEN_WITH_REMOVE EXT PROGID
  DeleteRegKey SHELL_CONTEXT "Software\Classes\${PROGID}"
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.${EXT}\OpenWithProgids" "${PROGID}"
!macroend

!macro customInstall
  !insertmacro KANVAZ_FLAG "DESKTOP" $kzDesktop "1"
  !insertmacro KANVAZ_FLAG "STARTMENU" $kzStartMenu "1"
  !insertmacro KANVAZ_FLAG "ASSOC" $kzAssoc "1"
  !insertmacro KANVAZ_FLAG "QUIET" $kzQuiet "0"
  ${If} $kzDesktop == "0"
    Delete "$newDesktopLink"
  ${EndIf}
  ${If} $kzStartMenu == "0"
    Delete "$newStartMenuLink"
    !ifdef MENU_FILENAME
      RMDir "$SMPROGRAMS\${MENU_FILENAME}"
    !endif
  ${EndIf}
  ${If} $kzAssoc != "0"
  !insertmacro KANVAZ_OPEN_WITH "ai" "Kanvaz.Adobe" "Adobe File (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "indd" "Kanvaz.Adobe" "Adobe File (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "indt" "Kanvaz.Adobe" "Adobe File (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "psb" "Kanvaz.Adobe" "Adobe File (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "psd" "Kanvaz.Adobe" "Adobe File (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "xd" "Kanvaz.Adobe" "Adobe File (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "m4a" "Kanvaz.Audio" "Audio (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "mp3" "Kanvaz.Audio" "Audio (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "ogg" "Kanvaz.Audio" "Audio (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "wav" "Kanvaz.Audio" "Audio (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "blend" "Kanvaz.Blender" "Blender File (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "gif" "Kanvaz.Gif" "Animated GIF (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "exr" "Kanvaz.Hdr" "HDR/EXR Image (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "hdr" "Kanvaz.Hdr" "HDR/EXR Image (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "pic" "Kanvaz.Hdr" "HDR/EXR Image (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "bmp" "Kanvaz.Image" "Image (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "jpeg" "Kanvaz.Image" "Image (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "jpg" "Kanvaz.Image" "Image (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "png" "Kanvaz.Image" "Image (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "webp" "Kanvaz.Image" "Image (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "kra" "Kanvaz.Krita" "Krita File (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "fbx" "Kanvaz.Model" "3D Model (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "glb" "Kanvaz.Model" "3D Model (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "gltf" "Kanvaz.Model" "3D Model (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "obj" "Kanvaz.Model" "3D Model (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "ply" "Kanvaz.Model" "3D Model (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "stl" "Kanvaz.Model" "3D Model (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "usd" "Kanvaz.Model" "3D Model (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "usda" "Kanvaz.Model" "3D Model (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "usdc" "Kanvaz.Model" "3D Model (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "usdz" "Kanvaz.Model" "3D Model (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "vox" "Kanvaz.Model" "3D Model (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "pdf" "Kanvaz.Pdf" "PDF Document (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "avi" "Kanvaz.Video" "Video (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "mkv" "Kanvaz.Video" "Video (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "mov" "Kanvaz.Video" "Video (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "mp4" "Kanvaz.Video" "Video (opens as a card on a Kanvaz board)"
  !insertmacro KANVAZ_OPEN_WITH "webm" "Kanvaz.Video" "Video (opens as a card on a Kanvaz board)"
  ${EndIf}
  ${If} $kzStartMenu != "0"
    !ifdef MENU_FILENAME
      CreateShortCut "$SMPROGRAMS\${MENU_FILENAME}\Kanvaz Doctor.lnk" "$appExe" "--doctor" "$appExe" 0
    !else
      CreateShortCut "$SMPROGRAMS\Kanvaz Doctor.lnk" "$appExe" "--doctor" "$appExe" 0
    !endif
  ${If} $kzStartMenu == "0"
    Delete "$SMPROGRAMS\Kanvaz Doctor.lnk"
    !ifdef MENU_FILENAME
      Delete "$SMPROGRAMS\${MENU_FILENAME}\Kanvaz Doctor.lnk"
    !endif
  ${EndIf}
  ${EndIf}
!macroend

!macro customUnInstall
  DeleteRegKey SHELL_CONTEXT "Software\Classes\.kanvaz"
  Delete "$SMPROGRAMS\Kanvaz Doctor.lnk"
  !ifdef MENU_FILENAME
    Delete "$SMPROGRAMS\${MENU_FILENAME}\Kanvaz Doctor.lnk"
  !endif
  ${ifNot} ${isUpdated}
    DeleteRegKey SHELL_CONTEXT "Software\Kanvaz\SetupChoices"
    DeleteRegKey /ifempty SHELL_CONTEXT "Software\Kanvaz"
  ${endIf}
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "ai" "Kanvaz.Adobe"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "indd" "Kanvaz.Adobe"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "indt" "Kanvaz.Adobe"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "psb" "Kanvaz.Adobe"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "psd" "Kanvaz.Adobe"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "xd" "Kanvaz.Adobe"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "m4a" "Kanvaz.Audio"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "mp3" "Kanvaz.Audio"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "ogg" "Kanvaz.Audio"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "wav" "Kanvaz.Audio"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "blend" "Kanvaz.Blender"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "gif" "Kanvaz.Gif"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "exr" "Kanvaz.Hdr"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "hdr" "Kanvaz.Hdr"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "pic" "Kanvaz.Hdr"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "bmp" "Kanvaz.Image"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "jpeg" "Kanvaz.Image"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "jpg" "Kanvaz.Image"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "png" "Kanvaz.Image"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "webp" "Kanvaz.Image"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "kra" "Kanvaz.Krita"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "fbx" "Kanvaz.Model"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "glb" "Kanvaz.Model"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "gltf" "Kanvaz.Model"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "obj" "Kanvaz.Model"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "ply" "Kanvaz.Model"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "stl" "Kanvaz.Model"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "usd" "Kanvaz.Model"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "usda" "Kanvaz.Model"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "usdc" "Kanvaz.Model"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "usdz" "Kanvaz.Model"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "vox" "Kanvaz.Model"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "pdf" "Kanvaz.Pdf"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "avi" "Kanvaz.Video"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "mkv" "Kanvaz.Video"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "mov" "Kanvaz.Video"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "mp4" "Kanvaz.Video"
  !insertmacro KANVAZ_OPEN_WITH_REMOVE "webm" "Kanvaz.Video"
!macroend
