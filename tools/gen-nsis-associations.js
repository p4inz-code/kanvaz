#!/usr/bin/env node
/* gen-nsis-associations.js — generates build/installer.nsh from
   src/openable-types.js, the one list openable-types.js's own header
   comment already says three things must never disagree about; this is
   the fourth.

   Why this exists at all: electron-builder's package.json `fileAssociations`
   array feeds Windows NSIS, macOS Info.plist and (indirectly) the reasoning
   for Linux all from ONE shared list, but only .kanvaz should ever become
   the OS *default* handler for its extension. On macOS, `role`/`rank` are
   real per-type fields (LSHandlerRank "Alternate" genuinely keeps Kanvaz out
   of the default slot) — but per app-builder-lib's own FileAssociation.d.ts,
   both are documented "macOS-only". On Windows, electron-builder's NSIS
   target ignores them entirely: every fileAssociations entry, regardless of
   role, gets `WriteRegStr SHELL_CONTEXT "Software\Classes\.ext" "" FILECLASS`
   — i.e. it always takes over the extension's default handler. Kanvaz listing
   .png/.jpg/.mp4/.mp3/.pdf/etc. there would silently steal the Windows
   default for Photos/VLC/Acrobat/whatever the user already had, on every
   install — not what "Viewer, Alternate" was supposed to mean.

   The fix: those extensions are NOT in package.json's build.fileAssociations
   (see package.json — only .kanvaz, an Editor association, is there; macOS's
   non-default "Open with" media types come from build.mac.extendInfo's own
   CFBundleDocumentTypes instead, independent of this file). This script
   generates the Windows-only equivalent as a custom NSIS include
   (nsis.include in package.json): it registers a ProgID and adds Kanvaz to
   `OpenWithProgids` for each extension (so "Open with > Kanvaz" works from
   Explorer) but never writes the extension's own default-handler key.

   Run: node tools/gen-nsis-associations.js
   Registered in package.json's build:win/build:all/dist scripts, and
   test/openable-types-test.js fails if the committed file is stale. */

var fs = require('fs');
var path = require('path');
var openable = require('../src/openable-types');

var OUT_PATH = path.join(__dirname, '..', 'build', 'installer.nsh');

/* One ProgID per group, e.g. "Kanvaz.Image" — matches the grouping
   openable-types.js already uses for names shown in the OS UI. */
function progId(groupKey) {
  return 'Kanvaz.' + groupKey.charAt(0).toUpperCase() + groupKey.slice(1);
}

function nsisEscape(s) {
  return String(s).replace(/\$/g, '$$$$').replace(/"/g, '$\\"');
}

function generate() {
  var lines = [];
  lines.push('; Kanvaz — Windows "Open with" registration, generated file, do not hand-edit.');
  lines.push('; Regenerate with: node tools/gen-nsis-associations.js');
  lines.push('; Source of truth: src/openable-types.js (see that file\'s and this script\'s own');
  lines.push('; header comments for why this exists as a separate, default-handler-safe path).');
  lines.push('');
  /* Choices from the Kanvaz setup window (or any command line):
       /DESKTOP=0|1  /STARTMENU=0|1  /ASSOC=0|1  /QUIET=0|1
     An absent flag keeps the previous choice (read back from the install's own registry
     key) or the default, so a silent update from the app never undoes what the person
     picked in setup. A plain double-click of the NSIS installer sends no flags and
     behaves exactly as before. */
  lines.push('!ifndef BUILD_UNINSTALLER');
  lines.push('Var kzDesktop');
  lines.push('Var kzStartMenu');
  lines.push('Var kzAssoc');
  lines.push('Var kzQuiet');
  lines.push('');
  lines.push('; In: $R0 = flag text such as "/DESKTOP=". Out: $R1 = the one character after it, or "" when absent.');
  lines.push('Function kzFlag');
  lines.push('  Push $R2');
  lines.push('  Push $R3');
  lines.push('  Push $R4');
  lines.push('  Push $R5');
  lines.push('  StrCpy $R1 ""');
  lines.push('  StrLen $R2 $R0');
  lines.push('  StrLen $R3 $CMDLINE');
  lines.push('  StrCpy $R4 0');
  lines.push('  kzFlagLoop:');
  lines.push('    IntCmp $R4 $R3 kzFlagDone +1 kzFlagDone');
  lines.push('    StrCpy $R5 $CMDLINE $R2 $R4');
  lines.push('    StrCmp $R5 $R0 kzFlagFound');
  lines.push('    IntOp $R4 $R4 + 1');
  lines.push('    Goto kzFlagLoop');
  lines.push('  kzFlagFound:');
  lines.push('    IntOp $R4 $R4 + $R2');
  lines.push('    StrCpy $R1 $CMDLINE 1 $R4');
  lines.push('  kzFlagDone:');
  lines.push('  Pop $R5');
  lines.push('  Pop $R4');
  lines.push('  Pop $R3');
  lines.push('  Pop $R2');
  lines.push('FunctionEnd');
  lines.push('!endif');
  lines.push('');
  lines.push('!macro KANVAZ_FLAG NAME TARGET DEFAULT');
  lines.push('  StrCpy $R0 "/${NAME}="');
  lines.push('  Call kzFlag');
  lines.push('  ${If} $R1 == ""');
  lines.push('    ReadRegStr ${TARGET} SHELL_CONTEXT "Software\\Kanvaz\\SetupChoices" "Opt${NAME}"');
  lines.push('    ${If} ${TARGET} == ""');
  lines.push('      StrCpy ${TARGET} "${DEFAULT}"');
  lines.push('    ${EndIf}');
  lines.push('  ${Else}');
  lines.push('    ${If} $R1 != "0"');
  lines.push('      StrCpy $R1 "1"');
  lines.push('    ${EndIf}');
  lines.push('    StrCpy ${TARGET} $R1');
  lines.push('    WriteRegStr SHELL_CONTEXT "Software\\Kanvaz\\SetupChoices" "Opt${NAME}" ${TARGET}');
  lines.push('  ${EndIf}');
  lines.push('!macroend');
  lines.push('');
  lines.push('!macro KANVAZ_OPEN_WITH EXT PROGID DESCRIPTION');
  lines.push('  WriteRegStr SHELL_CONTEXT "Software\\Classes\\${PROGID}" "" "${DESCRIPTION}"');
  lines.push('  WriteRegStr SHELL_CONTEXT "Software\\Classes\\${PROGID}\\DefaultIcon" "" "$appExe,0"');
  lines.push('  WriteRegStr SHELL_CONTEXT "Software\\Classes\\${PROGID}\\shell\\open\\command" "" \'"$appExe" "%1"\'');
  lines.push('  WriteRegNone SHELL_CONTEXT "Software\\Classes\\.${EXT}\\OpenWithProgids" "${PROGID}"');
  lines.push('!macroend');
  lines.push('');
  lines.push('!macro KANVAZ_OPEN_WITH_REMOVE EXT PROGID');
  lines.push('  DeleteRegKey SHELL_CONTEXT "Software\\Classes\\${PROGID}"');
  lines.push('  DeleteRegValue SHELL_CONTEXT "Software\\Classes\\.${EXT}\\OpenWithProgids" "${PROGID}"');
  lines.push('!macroend');
  lines.push('');

  var groupKeys = Object.keys(openable.GROUPS).sort();   /* stable order -> stable diffs */
  var installLines = [
    '!macro customInstall',
    '  !insertmacro KANVAZ_FLAG "DESKTOP" $kzDesktop "1"',
    '  !insertmacro KANVAZ_FLAG "STARTMENU" $kzStartMenu "1"',
    '  !insertmacro KANVAZ_FLAG "ASSOC" $kzAssoc "1"',
    '  !insertmacro KANVAZ_FLAG "QUIET" $kzQuiet "0"',
    '  ${If} $kzDesktop == "0"',
    '    Delete "$newDesktopLink"',
    '  ${EndIf}',
    '  ${If} $kzStartMenu == "0"',
    '    Delete "$newStartMenuLink"',
    '    !ifdef MENU_FILENAME',
    '      RMDir "$SMPROGRAMS\\${MENU_FILENAME}"',
    '    !endif',
    '  ${EndIf}',
    '  ${If} $kzAssoc != "0"'
  ];
  /* electron-builder's own built-in APP_UNASSOCIATE (used for .kanvaz, the
     one real fileAssociations entry) only removes the OpenWithProgids entry
     and the ProgID key — verified live (install, inspect the registry,
     uninstall, inspect again): Software\Classes\.kanvaz's own default value
     is left pointing at that now-deleted ProgID. Not a hijack risk (.kanvaz
     files just show a broken/generic icon until Windows re-associates them),
     but a real leftover. Clean it up ourselves since this is the one
     extension electron-builder's uninstaller doesn't fully cover. */
  /* The person's setup choices live in their own key, because an update runs the old uninstaller
     first and that wipes the install key. Only a real uninstall (not an update) removes them. */
  var uninstallLines = ['!macro customUnInstall', '  DeleteRegKey SHELL_CONTEXT "Software\\Classes\\.kanvaz"',
    '  Delete "$SMPROGRAMS\\Kanvaz Doctor.lnk"', '  !ifdef MENU_FILENAME', '    Delete "$SMPROGRAMS\\${MENU_FILENAME}\\Kanvaz Doctor.lnk"', '  !endif',
    '  ${ifNot} ${isUpdated}', '    DeleteRegKey SHELL_CONTEXT "Software\\Kanvaz\\SetupChoices"', '    DeleteRegKey /ifempty SHELL_CONTEXT "Software\\Kanvaz"', '  ${endIf}'];
  for (var gi = 0; gi < groupKeys.length; gi++) {
    var key = groupKeys[gi];
    var group = openable.GROUPS[key];
    var id = progId(key);
    var desc = nsisEscape(group.name + ' (opens as a card on a Kanvaz board)');
    var exts = group.exts.slice().sort();
    for (var ei = 0; ei < exts.length; ei++) {
      installLines.push('  !insertmacro KANVAZ_OPEN_WITH "' + exts[ei] + '" "' + id + '" "' + desc + '"');
      uninstallLines.push('  !insertmacro KANVAZ_OPEN_WITH_REMOVE "' + exts[ei] + '" "' + id + '"');
    }
  }
  installLines.push('  ${EndIf}');
  /* The Start Menu entry "Kanvaz Doctor" starts the app straight into the Doctor, for when a board will not
     load. It follows the Start Menu choice: no Start Menu shortcuts, no Doctor entry. */
  installLines.push('  ${If} $kzStartMenu != "0"');
  installLines.push('    !ifdef MENU_FILENAME');
  installLines.push('      CreateShortCut "$SMPROGRAMS\\${MENU_FILENAME}\\Kanvaz Doctor.lnk" "$appExe" "--doctor" "$appExe" 0');
  installLines.push('    !else');
  installLines.push('      CreateShortCut "$SMPROGRAMS\\Kanvaz Doctor.lnk" "$appExe" "--doctor" "$appExe" 0');
  installLines.push('    !endif');
  installLines.push('  ${If} $kzStartMenu == "0"');
  installLines.push('    Delete "$SMPROGRAMS\\Kanvaz Doctor.lnk"');
  installLines.push('    !ifdef MENU_FILENAME');
  installLines.push('      Delete "$SMPROGRAMS\\${MENU_FILENAME}\\Kanvaz Doctor.lnk"');
  installLines.push('    !endif');
  installLines.push('  ${EndIf}');
  installLines.push('  ${EndIf}');
  installLines.push('!macroend');
  uninstallLines.push('!macroend');

  lines = lines.concat(installLines, [''], uninstallLines, ['']);
  return lines.join('\n');
}

function main() {
  var content = generate();
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, content);
  console.log('wrote ' + OUT_PATH);
}

if (require.main === module) {
  main();
} else {
  module.exports = { generate: generate, OUT_PATH: OUT_PATH, progId: progId };
}
