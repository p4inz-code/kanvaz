#!/usr/bin/env node
/* ============================================================
   Kanvaz Static Linter
   Catches the specific bug classes that have bitten this project:
   - const/let/arrow/forEach (var-only rule)
   - inline onclick (CSP violation — silently dead buttons)
   - version drift across the 6 canonical locations
   - unguarded JSON.parse of external/file data
   - hardcoded dark colors that break light theme
   - stale "final release" / "no further development" language
   - TODO/FIXME/XXX left in shipping code
   Exit code 1 if any ERROR-level issue is found.
   ============================================================ */

var fs = require('fs');
var path = require('path');

var SRC = path.join(__dirname, '..', 'src');
var ROOT = path.join(__dirname, '..');

/* Official plugins' RENDERER-side files (main.js) load into the exact
   same Electron renderer as everything in src/, so this project's own
   var-only/no-forEach/no-inline-onclick conventions apply to them too —
   this was a real, previously-uncaught gap (lint.js only ever scanned
   src/, so these three files had never been checked once). Deliberately
   excludes mcp-bridge/server.js: that one is a standalone Node/ESM
   process, not renderer code, and correctly uses modern const/let/arrow
   syntax on purpose — the var-only rule was never meant to apply there. */
var PLUGIN_RENDERER_FILES = [
  'official-plugins/theme-creator/main.js',
  'official-plugins/template-maker/main.js',
  'official-plugins/mcp-bridge/main.js',
  'official-plugins/ai-export/main.js'
];

var errors = [];
var warnings = [];

function err(file, line, msg)  { errors.push({ file: file, line: line, msg: msg }); }
function warn(file, line, msg) { warnings.push({ file: file, line: line, msg: msg }); }

/* Returns display-friendly relative paths (e.g. "app.js" for src/ files,
   "official-plugins/theme-creator/main.js" for plugin files) — eachLine()
   below resolves each back to a real filesystem path itself. */
function jsFiles() {
  var srcFiles = fs.readdirSync(SRC).filter(function(f) { return f.endsWith('.js'); });
  return srcFiles.concat(PLUGIN_RENDERER_FILES);
}

function resolveFile(file) {
  return PLUGIN_RENDERER_FILES.indexOf(file) !== -1 ? path.join(ROOT, file) : path.join(SRC, file);
}

function eachLine(file, cb) {
  var lines = fs.readFileSync(resolveFile(file), 'utf8').split('\n');
  for (var i = 0; i < lines.length; i++) cb(lines[i], i + 1);
}

/* ---- 1. var-only rule ---- */
function checkVarRule() {
  jsFiles().forEach(function(file) {
    /* Real bug, found live: the old single-line stripping regex only
       handled a block comment that opens and closes on the same line —
       a multi-line block comment (this project's own convention for
       every substantial explanatory comment) left every line inside it
       completely unstripped, so an ordinary English word like "let" in
       prose ("let the toast paint") false-positived as the keyword.
       Tracked across lines per file now, not just within one line. */
    var inBlockComment = false;
    eachLine(file, function(line, n) {
      var stripped = line;
      if (inBlockComment) {
        var endIdx = stripped.indexOf('*/');
        if (endIdx === -1) return; /* whole line still inside the comment */
        stripped = stripped.slice(endIdx + 2);
        inBlockComment = false;
      }
      stripped = stripped.replace(/\/\*.*?\*\//g, '');
      var startIdx = stripped.indexOf('/*');
      if (startIdx !== -1) {
        stripped = stripped.slice(0, startIdx);
        inBlockComment = true;
      }
      stripped = stripped.replace(/\/\/.*$/, '');
      if (/\bconst\s/.test(stripped)) err(file, n, 'uses "const" (var-only rule)');
      if (/\blet\s/.test(stripped))   err(file, n, 'uses "let" (var-only rule)');
      if (/=>/.test(stripped))        err(file, n, 'uses arrow function (var-only rule)');
      if (/\.forEach\s*\(/.test(stripped)) err(file, n, 'uses .forEach (var-only rule)');
    });
  });
}

/* ---- 2. CSP: no inline event handlers in HTML ---- */
function checkCSP() {
  var html = path.join(SRC, 'index.html');
  if (!fs.existsSync(html)) return;
  var lines = fs.readFileSync(html, 'utf8').split('\n');
  for (var i = 0; i < lines.length; i++) {
    if (/\son(click|change|input|mouseenter|mouseleave|load)\s*=/.test(lines[i])) {
      err('index.html', i + 1, 'inline event handler — CSP will silently block it');
    }
  }
}

/* ---- 3. Version consistency ---- */
function checkVersion() {
  var pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  var v = pkg.version;
  var found = { 'package.json': v };

  var boards = fs.readFileSync(path.join(SRC, 'boards.js'), 'utf8');
  var m = boards.match(/var VERSION\s*=\s*'([\d.]+)'/);
  found['boards.js'] = m ? m[1] : 'MISSING';

  Object.keys(found).forEach(function(loc) {
    if (found[loc] !== v) {
      err(loc, 0, 'version mismatch: found "' + found[loc] + '", expected "' + v + '"');
    }
  });

  /* ui.js's About screen reads the version dynamically off
     KanvazBoards.getVersion() rather than embedding its own literal
     "Version X.Y.Z" string (fixed a real bug: it used to hardcode that
     string 3 separate times, independent of boards.js's VERSION
     constant — see CHANGELOG 7.12.0). No version number lives here to
     compare against package.json any more; just confirm the dynamic
     read is still wired up instead of silently reverting to a literal. */
  var ui = fs.readFileSync(path.join(SRC, 'ui.js'), 'utf8');
  if (!/KanvazBoards\.getVersion/.test(ui)) {
    err('ui.js', 0, 'About screen no longer reads KanvazBoards.getVersion() — version display may be hardcoded again');
  }

  /* Scan for any OTHER version-like strings that don't match (stale refs).
     This check was hardcoded to "3.x.y" — the major version it was written
     at. By 9.x it could no longer match a stale app version at all, and its
     only remaining hits were SVG path geometry: the star icon's
     "...1.6 3.4 3.7.5-2.7..." reads as "3.7.5" and produced two permanent
     warnings (app.js, boards.js). Derive the major from package.json so the
     scan follows the app instead of reading icon coordinates. */
  var major = String(v).split('.')[0];
  var versionRe = new RegExp('\\b' + major + '\\.\\d+\\.\\d+\\b', 'g');
  /* Comments are prose, not shipped strings: this codebase documents its own
     history inline ('Scratch Board (9.5.0)', 'Krita previews (9.3.0)'), and
     every one of those is a correct historical reference, not drift. Strip
     comments first (same block-comment tracking checkVarRule uses) so only
     real code literals are considered. Without this, deriving the major
     version from package.json trades two SVG false positives for twenty
     comment ones. */
  var inBlockComment = false;
  jsFiles().forEach(function(file) {
    inBlockComment = false;
    eachLine(file, function(line, n) {
      var stripped = line;
      if (inBlockComment) {
        var endIdx = stripped.indexOf('*/');
        if (endIdx === -1) return;
        stripped = stripped.slice(endIdx + 2);
        inBlockComment = false;
      }
      stripped = stripped.replace(/\/\*.*?\*\//g, '');
      var startIdx = stripped.indexOf('/*');
      if (startIdx !== -1) {
        stripped = stripped.slice(0, startIdx);
        inBlockComment = true;
      }
      stripped = stripped.replace(/\/\/.*$/, '');
      var vm = stripped.match(versionRe);
      if (vm) {
        vm.forEach(function(vs) {
          if (vs !== v && !/CHANGELOG|prior|previous|was /.test(stripped)) {
            warn(file, n, 'possible stale version "' + vs + '" (current is ' + v + ')');
          }
        });
      }
    });
  });
}

/* ---- 4. Unguarded JSON.parse of external data ---- */
function checkJsonParse() {
  jsFiles().forEach(function(file) {
    var full = resolveFile(file);
    var lines = fs.readFileSync(full, 'utf8').split('\n');
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      // Only care about parsing FILE/IPC data (result.data, fs.readFileSync, raw)
      if (/JSON\.parse\s*\(\s*(result\.data|raw|fs\.readFileSync)/.test(line)) {
        // Look backwards up to 3 lines for a try
        var guarded = false;
        for (var j = Math.max(0, i - 3); j <= i; j++) {
          if (/\btry\s*\{/.test(lines[j])) guarded = true;
        }
        if (!guarded) {
          warn(file, i + 1, 'JSON.parse of external data without nearby try/catch');
        }
      }
    }
  });
}

/* ---- 5. Hardcoded dark colors that break light theme ---- */
function checkHardcodedColors() {
  var darkHexes = ['#0E0E10', '#131318', '#1A1A22', '#1A1A28', '#22222C'];
  jsFiles().forEach(function(file) {
    // main.js is the Electron main process — its backgroundColor is set
    // before any CSS loads, so a hardcoded value is correct there.
    if (file === 'main.js') return;
    eachLine(file, function(line, n) {
      // Skip CSS var definitions, comments, and decorative SVG fills
      if (/--color|\/\*|\* |<rect|<circle|<path|fill="#/.test(line)) return;
      darkHexes.forEach(function(hex) {
        if (line.indexOf(hex) !== -1 && line.indexOf('var(') === -1) {
          warn(file, n, 'hardcoded dark color ' + hex + ' — use a CSS variable for theme support');
        }
      });
      if (/rgba\(0\s*,\s*0\s*,\s*0/.test(line) && /style|cssText|setAttribute/.test(line)) {
        warn(file, n, 'hardcoded black rgba in inline style — use var(--color-shadow/overlay)');
      }
    });
  });
}

/* ---- 6. Stale release language ---- */
function checkStaleLanguage() {
  ['CHANGELOG.md', 'README.md'].forEach(function(f) {
    var full = path.join(ROOT, f);
    if (!fs.existsSync(full)) return;
    var lines = fs.readFileSync(full, 'utf8').split('\n');
    for (var i = 0; i < lines.length; i++) {
      var low = lines[i].toLowerCase();
      if (/—\s*final release|no further development|development is complete|feature-complete\b/.test(low)
          && !/removed|updated from|was /.test(low)) {
        warn(f, i + 1, 'stale "final release" language for an actively-developed app');
      }
    }
  });
}

/* ---- 7. TODO/FIXME left in code ---- */
function checkTodos() {
  jsFiles().forEach(function(file) {
    eachLine(file, function(line, n) {
      if (/\b(TODO|FIXME|XXX|HACK)\b/.test(line)) {
        warn(file, n, 'leftover ' + line.match(/\b(TODO|FIXME|XXX|HACK)\b/)[0] + ' marker');
      }
    });
  });
}

/* ---- Run all ---- */
checkVarRule();
checkCSP();
checkVersion();
checkJsonParse();
checkHardcodedColors();
checkStaleLanguage();
checkTodos();

/* ---- Report ---- */
console.log('\n=== Kanvaz Static Lint ===\n');
if (errors.length === 0 && warnings.length === 0) {
  console.log('  CLEAN — no issues found.\n');
  process.exit(0);
}

if (errors.length) {
  console.log('ERRORS (' + errors.length + '):');
  errors.forEach(function(e) {
    console.log('  [ERROR] ' + e.file + (e.line ? ':' + e.line : '') + ' — ' + e.msg);
  });
  console.log('');
}
if (warnings.length) {
  console.log('WARNINGS (' + warnings.length + '):');
  warnings.forEach(function(w) {
    console.log('  [warn]  ' + w.file + (w.line ? ':' + w.line : '') + ' — ' + w.msg);
  });
  console.log('');
}

console.log('Summary: ' + errors.length + ' errors, ' + warnings.length + ' warnings.\n');
process.exit(errors.length > 0 ? 1 : 0);
