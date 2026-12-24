#!/usr/bin/env node
/* ============================================================
   Kanvaz — Full Validation Suite
   Runs every check in sequence. Exit 1 if anything fails.
   Usage: node test/validate.js
   ============================================================ */

var cp = require('child_process');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var SRC = path.join(ROOT, 'src');
var pass = true;

function section(name) { console.log('\n\u2501\u2501\u2501 ' + name + ' \u2501\u2501\u2501'); }
function ok(msg)  { console.log('  \u2713 ' + msg); }
function bad(msg) { console.log('  \u2717 ' + msg); pass = false; }

/* 1. Syntax check every JS file */
section('1. Syntax (node --check)');
var jsFiles = fs.readdirSync(SRC).filter(function(f){ return f.endsWith('.js'); });
var syntaxFail = 0;
jsFiles.forEach(function(f) {
  try {
    cp.execSync('node --check "' + path.join(SRC, f) + '"', { stdio: 'pipe' });
  } catch (e) {
    bad(f + ' — ' + e.message.split('\n')[0]);
    syntaxFail++;
  }
});
if (syntaxFail === 0) ok('all ' + jsFiles.length + ' files parse');

/* 2. Static lint */
section('2. Static lint');
try {
  var lintOut = cp.execSync('node "' + path.join(__dirname, 'lint.js') + '"', { encoding: 'utf8' });
  if (/CLEAN/.test(lintOut)) ok('no lint issues');
  else if (/0 errors/.test(lintOut)) ok('0 errors (warnings acceptable)');
  else { bad('lint reported errors'); console.log(lintOut); }
} catch (e) {
  bad('lint FAILED');
  console.log(e.stdout || e.message);
}

/* 3. Port alignment (real browser) — only if a Chrome/Chromium binary can be found.
   Never hardcode one path/version — that silently breaks on every other machine. */
section('3. Port alignment (real Chromium)');
if (fs.existsSync(path.join(__dirname, 'run-port-test.js'))) {
  try {
    var portOut = cp.execSync('node "' + path.join(__dirname, 'run-port-test.js') + '"', { encoding: 'utf8', timeout: 60000 });
    if (/ALL CASES PASS/.test(portOut)) ok('formula matches DOM, 0px error at all zoom/pan');
    else if (/^SKIP/m.test(portOut)) console.log('  ' + portOut.trim().split('\n').join('\n  '));
    else { bad('port alignment test failed'); console.log(portOut); }
  } catch (e) {
    bad('port alignment test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/run-port-test.js missing)');
}

/* 4. .kanvaz container format round trip */
section('4. Board container format round trip');
if (fs.existsSync(path.join(__dirname, 'format-roundtrip-test.js'))) {
  try {
    var formatOut = cp.execSync('node "' + path.join(__dirname, 'format-roundtrip-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL FORMAT ROUND-TRIP TESTS PASSED/.test(formatOut)) ok('pack/unpack lossless, old files still detected, corruption handled safely');
    else { bad('format round-trip test failed'); console.log(formatOut); }
  } catch (e) {
    bad('format round-trip test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/format-roundtrip-test.js missing)');
}

/* 5. Plugin loader — manifest validation, permission escalation, path safety */
section('5. Plugin loader');
if (fs.existsSync(path.join(__dirname, 'plugin-loader-test.js'))) {
  try {
    var pluginOut = cp.execSync('node "' + path.join(__dirname, 'plugin-loader-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL PLUGIN LOADER TESTS PASSED/.test(pluginOut)) ok('manifest validation, permission escalation, and path-traversal guard all correct');
    else { bad('plugin loader test failed'); console.log(pluginOut); }
  } catch (e) {
    bad('plugin loader test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/plugin-loader-test.js missing)');
}

/* 5b. SSRF guard — URL-card preview must never reach private/loopback addresses */
section('5b. SSRF guard (URL preview fetch)');
if (fs.existsSync(path.join(__dirname, 'net-guard-test.js'))) {
  try {
    var guardOut = cp.execSync('node "' + path.join(__dirname, 'net-guard-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL NET GUARD TESTS PASSED/.test(guardOut)) ok('private/loopback/link-local/reserved addresses blocked, public allowed, real loopback request refused');
    else { bad('net guard test failed'); console.log(guardOut); }
  } catch (e) {
    bad('net guard test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/net-guard-test.js missing)');
}

/* 5d. Path guard — file IPC scope, UNC/NTLM refusal, open-path blocklist */
section('5d. Path guard (file IPC trust boundary)');
if (fs.existsSync(path.join(__dirname, 'path-guard-test.js'))) {
  try {
    var pgOut = cp.execSync('node "' + path.join(__dirname, 'path-guard-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL PATH GUARD TESTS PASSED/.test(pgOut)) ok('remote/UNC refused, board paths need .kanvaz + a main-issued grant, widened launcher blocklist');
    else { bad('path guard test failed'); console.log(pgOut); }
  } catch (e) {
    bad('path guard test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/path-guard-test.js missing)');
}

/* 5d2. Save guard — shared-drive overwrite detection */
section('5d2. Save guard (shared-drive overwrite)');
if (fs.existsSync(path.join(__dirname, 'save-guard-test.js'))) {
  try {
    var sgOut = cp.execSync('node "' + path.join(__dirname, 'save-guard-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL SAVE GUARD TESTS PASSED/.test(sgOut)) ok('foreign saves detected, own saves and 2 s mtime rounding are not, force and deleted-target paths behave');
    else { bad('save guard test failed'); console.log(sgOut); }
  } catch (e) {
    bad('save guard test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/save-guard-test.js missing)');
}

/* 5d3. Release-asset verifier — the tool CI runs against every draft release */
section('5d3. Release-asset verifier');
if (fs.existsSync(path.join(__dirname, 'verify-release-test.js'))) {
  try {
    var vrOut = cp.execSync('node "' + path.join(__dirname, 'verify-release-test.js') + '"', { encoding: 'utf8', timeout: 60000 });
    if (/ALL VERIFY RELEASE TESTS PASSED/.test(vrOut)) ok('catches missing installers, bad checksum names, hash mismatch, wrong guide filenames, duplicate drafts; accepts a correct release');
    else { bad('verify-release test failed'); console.log(vrOut); }
  } catch (e) {
    bad('verify-release test crashed');
    console.log(e.stdout || e.message);
  }
  var buildYml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'build.yml'), 'utf8');
  if (/verify-release:/.test(buildYml) && /tools\/verify-release\.js/.test(buildYml)) ok('build.yml still runs tools/verify-release.js against the draft');
  else bad('build.yml no longer has the verify-release job — release assets are unchecked again');
} else {
  console.log('  (skipped — test/verify-release-test.js missing)');
}

/* 5d4. Doc + installer assets: broken references, installer art validity */
section('5d4. Doc and installer assets');
if (fs.existsSync(path.join(__dirname, 'doc-assets-test.js'))) {
  try {
    var daOut = cp.execSync('node "' + path.join(__dirname, 'doc-assets-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL DOC ASSET TESTS PASSED/.test(daOut)) ok('no broken asset references in README/landing/guide; installer sidebar and icon files valid');
    else { bad('doc assets test failed'); console.log(daOut); }
  } catch (e) {
    bad('doc assets test failed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/doc-assets-test.js missing)');
}

/* 5d5. Always-on-top vs other topmost apps (ZBrush) */
section('5d5. Keep on top');
if (fs.existsSync(path.join(__dirname, 'keep-on-top-test.js'))) {
  try {
    var kotOut = cp.execSync('node "' + path.join(__dirname, 'keep-on-top-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL KEEP-ON-TOP TESTS PASSED/.test(kotOut)) ok('re-raises above other topmost apps without taking focus; stops when off; macOS full-screen level');
    else { bad('keep-on-top test failed'); console.log(kotOut); }
  } catch (e) {
    bad('keep-on-top test failed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/keep-on-top-test.js missing)');
}

/* 5d6. Remembered MoodLock window position */
section('5d6. Window bounds');
if (fs.existsSync(path.join(__dirname, 'window-bounds-test.js'))) {
  try {
    var wbOut = cp.execSync('node "' + path.join(__dirname, 'window-bounds-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL WINDOW BOUNDS TESTS PASSED/.test(wbOut)) ok('a remembered window position is only restored if it is still reachable on a connected display');
    else { bad('window bounds test failed'); console.log(wbOut); }
  } catch (e) {
    bad('window bounds test failed');
    console.log(e.stdout || e.message);
  }
}

/* 5e. MCP bridge token auth */
section('5e. MCP token auth');
if (fs.existsSync(path.join(__dirname, 'mcp-auth-test.js'))) {
  try {
    var maOut = cp.execSync('node "' + path.join(__dirname, 'mcp-auth-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL MCP AUTH TESTS PASSED/.test(maOut)) ok('256-bit per-start token, constant-time verify, atomic token file, removed on stop');
    else { bad('mcp auth test failed'); console.log(maOut); }
  } catch (e) {
    bad('mcp auth test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/mcp-auth-test.js missing)');
}

/* 5f. Board container decompression limits */
section('5f. Board container limits (zip-bomb defense)');
if (fs.existsSync(path.join(__dirname, 'board-container-limits-test.js'))) {
  try {
    var bcOut = cp.execSync('node "' + path.join(__dirname, 'board-container-limits-test.js') + '"', { encoding: 'utf8', timeout: 60000 });
    if (/ALL BOARD CONTAINER LIMIT TESTS PASSED/.test(bcOut)) ok('oversized board.json/asset/total/entry-count rejected before inflating; normal board unchanged');
    else { bad('board container limits test failed'); console.log(bcOut); }
  } catch (e) {
    bad('board container limits test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/board-container-limits-test.js missing)');
}

/* 5g. Local crash log */
section('5g. Crash log (local only)');
if (fs.existsSync(path.join(__dirname, 'crash-log-test.js'))) {
  try {
    var clOut = cp.execSync('node "' + path.join(__dirname, 'crash-log-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL CRASH LOG TESTS PASSED/.test(clOut)) ok('JSON lines, home dir masked, fields clipped, rotates at 1 MB, never throws');
    else { bad('crash log test failed'); console.log(clOut); }
  } catch (e) {
    bad('crash log test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/crash-log-test.js missing)');
}

/* 5c. Blender detection — finds installs on any drive/version */
section('5c. Blender detection');
if (fs.existsSync(path.join(__dirname, 'blender-detect-test.js'))) {
  try {
    var bdOut = cp.execSync('node "' + path.join(__dirname, 'blender-detect-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL BLENDER DETECT TESTS PASSED/.test(bdOut)) ok('newest-version pick, plain/other-drive folders, PATH, override, registry parser, null when absent');
    else { bad('blender detect test failed'); console.log(bdOut); }
  } catch (e) {
    bad('blender detect test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/blender-detect-test.js missing)');
}

/* 5h. Kanvaz Link listener — token, consent, whitelist, caps, real pipe */
section('5h. Kanvaz Link listener');
if (fs.existsSync(path.join(__dirname, 'link-server-test.js'))) {
  try {
    var lkOut = cp.execSync('node "' + path.join(__dirname, 'link-server-test.js') + '"', { encoding: 'utf8', timeout: 120000 });
    if (/ALL LINK SERVER TESTS PASSED/.test(lkOut)) ok('token on every request, four-method whitelist, consent gating, hostile input refused, real pipe/socket');
    else { bad('link server test failed'); console.log(lkOut); }
  } catch (e) {
    bad('link server test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/link-server-test.js missing)');
}

/* 5i. Kanvaz Link controller — consent, drop dir, queue, delivery, off switch */
section('5i. Kanvaz Link controller');
if (fs.existsSync(path.join(__dirname, 'link-controller-test.js'))) {
  try {
    var lcOut = cp.execSync('node "' + path.join(__dirname, 'link-controller-test.js') + '"', { encoding: 'utf8', timeout: 120000 });
    if (/ALL LINK CONTROLLER TESTS PASSED/.test(lcOut)) ok('native-consent flow, private drop dir, delivery to the renderer, hostile files refused, off switch');
    else { bad('link controller test failed'); console.log(lcOut); }
  } catch (e) {
    bad('link controller test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/link-controller-test.js missing)');
}

/* 5j. Adobe previews — PSD/PSB composite, XD, XMP thumbnails, AI, Fresco */
section('5j. Adobe previews');
if (fs.existsSync(path.join(__dirname, 'adobe-preview-test.js'))) {
  try {
    var adOut = cp.execSync('node "' + path.join(__dirname, 'adobe-preview-test.js') + '"', { encoding: 'utf8', timeout: 120000 });
    if (/ALL ADOBE PREVIEW TESTS PASSED/.test(adOut)) ok('PSD/PSB (raw+RLE, 8/16-bit, RGB/gray/indexed/CMYK, alpha), XD, XMP thumbnails, AI, Fresco; broken files refused');
    else { bad('adobe preview test failed'); console.log(adOut); }
  } catch (e) {
    bad('adobe preview test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/adobe-preview-test.js missing)');
}

/* 5k. Open with Kanvaz — launch-argument filter, and that package.json registers exactly the supported types */
section('5k. Open with Kanvaz (OS integration)');
if (fs.existsSync(path.join(__dirname, 'openable-types-test.js'))) {
  try {
    var otOut = cp.execSync('node "' + path.join(__dirname, 'openable-types-test.js') + '"', { encoding: 'utf8', timeout: 60000 });
    if (/ALL OPENABLE TYPES TESTS PASSED/.test(otOut)) ok('argv filter safe; package.json fileAssociations + Linux MIME types match the supported types exactly');
    else { bad('openable types test failed'); console.log(otOut); }
  } catch (e) {
    bad('openable types test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/openable-types-test.js missing)');
}

/* 5f. Blender export script — hidden objects / extra scenes excluded, alpha kept (real Blender if installed) */
section('5f. Blender export script');
if (fs.existsSync(path.join(__dirname, 'blender-export-test.js'))) {
  try {
    var beOut = cp.execSync('node "' + path.join(__dirname, 'blender-export-test.js') + '"', { encoding: 'utf8', timeout: 240000 });
    if (/ALL BLENDER EXPORT TESTS PASSED/.test(beOut)) ok(/skipped/.test(beOut) ? 'script text checked (no Blender here, real-export part skipped)' : 'real Blender: hidden object and other scenes left out, alpha kept');
    else { bad('blender export test failed'); console.log(beOut); }
  } catch (e) {
    bad('blender export test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/blender-export-test.js missing)');
}

/* 5g. 3D render modes — colour/opacity/sidedness survive every mode (real Three.js) */
section('5g. 3D render modes');
if (fs.existsSync(path.join(__dirname, 'model3d-modes-test.js'))) {
  try {
    var mmOut = cp.execSync('node "' + path.join(__dirname, 'model3d-modes-test.js') + '"', { encoding: 'utf8', timeout: 60000 });
    if (/ALL MODEL3D MODES TESTS PASSED/.test(mmOut)) ok('Shaded/Normals/Matcap/Wireframe/Albedo/Alpha keep colour, opacity and sidedness; original materials untouched');
    else { bad('model3d modes test failed'); console.log(mmOut); }
  } catch (e) {
    bad('model3d modes test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/model3d-modes-test.js missing)');
}

/* 5l. Platform labels — Mac/Linux/Windows shortcut wording and modifier keys */
section('5l. Platform labels (Mac/Linux shortcut wording)');
if (fs.existsSync(path.join(__dirname, 'platform-test.js'))) {
  try {
    var plOut = cp.execSync('node "' + path.join(__dirname, 'platform-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL PLATFORM TESTS PASSED/.test(plOut)) ok('Apple modifier glyphs on mac, Ctrl elsewhere; mac window flags correct');
    else { bad('platform test failed'); console.log(plOut); }
  } catch (e) {
    bad('platform test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/platform-test.js missing)');
}

/* 5m. Auto-update support — platform rules (Windows/Linux real update, portable/mac fall back) and error wording */
section('5m. Auto-update support (Check for updates flow)');
if (fs.existsSync(path.join(__dirname, 'auto-update-support-test.js'))) {
  try {
    var auOut = cp.execSync('node "' + path.join(__dirname, 'auto-update-support-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL AUTO-UPDATE SUPPORT TESTS PASSED/.test(auOut)) ok('installed Windows + Linux get the real check; portable/mac fall back to the release page; error text is plain-language');
    else { bad('auto-update support test failed'); console.log(auOut); }
  } catch (e) {
    bad('auto-update support test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/auto-update-support-test.js missing)');
}

/* 5n. Preview quality — Low/Medium/High numbers shared by main.js (Adobe worker), cards.js (3D/PDF) and Properties */
section('5n. Preview quality (Low/Medium/High)');
if (fs.existsSync(path.join(__dirname, 'preview-quality-test.js'))) {
  try {
    var pqOut = cp.execSync('node "' + path.join(__dirname, 'preview-quality-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL PREVIEW QUALITY TESTS PASSED/.test(pqOut)) ok('resolve() prefers a card override over the global setting; pixel-ratio/DPI/maxSide climb low->high consistently');
    else { bad('preview quality test failed'); console.log(pqOut); }
  } catch (e) {
    bad('preview quality test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/preview-quality-test.js missing)');
}

/* 5n2. Crop tool maths (issue 26) — validation, view box, sizes, export source rectangle, drag clamps */
section('5n2. Crop tool maths');
if (fs.existsSync(path.join(__dirname, 'crop-test.js'))) {
  try {
    var cropOut = cp.execSync('node "' + path.join(__dirname, 'crop-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/crop-test: all passed/.test(cropOut)) ok('crop rectangles are validated, dropped when malformed, and every drag stays inside the picture');
    else { bad('crop test failed'); console.log(cropOut); }
  } catch (e) {
    bad('crop test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/crop-test.js missing)');
}

/* 5n2b. Error messages are plain and calm */
section('5n2b. Error messages');
try {
  var errOut = cp.execSync('node "' + path.join(__dirname, 'errors-copy-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
  if (/errors-copy-test: all passed/.test(errOut)) ok('every error code has a calm message and a fix, with no dashes, arrows or missing menus');
  else { bad('error copy test failed'); console.log(errOut); }
} catch (e) { bad('error copy test crashed'); console.log(e.stdout || e.message); }

/* 5n2c. Settings window data and search */
section('5n2c. Settings model and search');
try {
  var smOut = cp.execSync('node "' + path.join(__dirname, 'settings-model-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
  if (/settings-model-test: all passed/.test(smOut)) ok('every setting has a home, a real default and a control; search finds each by name, synonym and section');
  else { bad('settings model test failed'); console.log(smOut); }
} catch (e) { bad('settings model test crashed'); console.log(e.stdout || e.message); console.log(e.stderr || ''); }

/* 5n2m. Every source file parses (a stray character once stopped the whole app from loading) */
section('5n2m. Syntax');
(function() {
  var cp = require('child_process'), broken = [];
  fs.readdirSync(SRC).filter(function(f) { return /\.js$/.test(f); }).forEach(function(f) {
    var r = cp.spawnSync(process.execPath, ['--check', path.join(SRC, f)], { encoding: 'utf8' });
    if (r.status !== 0) broken.push(f + ': ' + String(r.stderr).split('\n').slice(0, 2).join(' '));
  });
  if (!broken.length) ok('all source files parse'); else bad(broken.join('; '));
})();

/* 5n2l. Templates are worth using */
section('5n2l. Templates');
(function() {
  var dir = path.join(__dirname, '..', 'assets', 'templates');
  var man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')), problems = [];
  man.forEach(function(e) {
    var d = JSON.parse(fs.readFileSync(path.join(dir, e.file), 'utf8')), cards = d.cards || [], ids = {};
    cards.forEach(function(c) { if (ids[c.id]) problems.push(e.id + ': duplicate id ' + c.id); ids[c.id] = 1; if (/[—–�]/.test((c.text || '') + (c.name || ''))) problems.push(e.id + ': a dash or broken character in ' + c.id); });
    (d.connections || []).forEach(function(k) { if (!ids[k.fromRefId] || !ids[k.toRefId]) problems.push(e.id + ': a connection points at a missing card'); });
    if (!cards.some(function(c) { return c.frame; })) problems.push(e.id + ': no frames');
    if (!cards.some(function(c) { return c.name === 'Start here'; })) problems.push(e.id + ': no Start here note');
    if (!d.tasks || d.tasks.length < 3) problems.push(e.id + ': fewer than three starter tasks');
    ['audience', 'level', 'time', 'gets', 'description'].forEach(function(k) { if (!e[k]) problems.push(e.id + ': manifest has no ' + k); });
  });
  if (!problems.length) ok(man.length + ' templates: frames, a Start here note, starter tasks, who it is for, no dashes, valid links'); else bad(problems.join('; '));
})();

/* 5n2k. Every number box can be dragged (p4inz rule 14) */
section('5n2k. Number boxes');
(function() {
  var html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8'), css = fs.readFileSync(path.join(SRC, 'main.css'), 'utf8');
  if (/<script src="number-drag\.js"><\/script>/.test(html)) ok('number-drag.js is loaded, so every number box drags'); else bad('number-drag.js is not in index.html');
  if (/::-webkit-inner-spin-button/.test(css) && /ew-resize/.test(css)) ok('the browser spinner is hidden and the drag cursor is set'); else bad('number box CSS is missing');
  var W = require(path.join(SRC, 'number-drag.js'));
  if (W.valueFor(10, 5, 1, {}) === 15 && W.valueFor(10, 5, 1, { shift: true }) === 60 && W.valueFor(10, 5, 1, { alt: true }) === 10.5 && W.valueFor(10, 500, 1, {}, 0, 100) === 100) ok('drag maths: step, Shift x10, Alt x0.1, clamped to min and max'); else bad('number-drag valueFor is wrong');
})();

/* 5n2j. Every link out of the app asks first */
section('5n2j. Link warning');
(function() {
  var bare = [];
  fs.readdirSync(SRC).filter(function(f) { return /\.js$/.test(f) && f !== 'preload.js' && f !== 'main.js'; }).forEach(function(f) {
    fs.readFileSync(path.join(SRC, f), 'utf8').split(/\r?\n/).forEach(function(line, i) {
      if (/KanvazBridge\.openExternal\(/.test(line) && !/^\s*(\/\*|\*|\/\/)/.test(line) && !/confirmExternalLink/.test(line) && !/else KanvazBridge\.openExternal|\{ KanvazBridge\.openExternal\(url\); return; \}|^\s*KanvazBridge\.openExternal\(url\);$/.test(line)) bare.push(f + ':' + (i + 1));
    });
  });
  if (!bare.length) ok('every link opened from the app goes through the Leaving Kanvaz warning'); else bad('links that skip the warning: ' + bare.join(', '));
})();

/* 5n2i. Island position and Settings closing on a board click */
section('5n2i. Island position');
(function() {
  var uiS = fs.readFileSync(path.join(SRC, 'ui.js'), 'utf8'), model = fs.readFileSync(path.join(SRC, 'settings-model.js'), 'utf8');
  var isl = fs.readFileSync(path.join(SRC, 'island.js'), 'utf8'), win = fs.readFileSync(path.join(SRC, 'settings-window.js'), 'utf8'), css = fs.readFileSync(path.join(SRC, 'main.css'), 'utf8');
  if (/islandPos:\s*'top'/.test(uiS) && /islandFree:\s*null/.test(uiS)) ok('islandPos and islandFree have defaults'); else bad('islandPos/islandFree defaults are missing in ui.js');
  if (/key: 'islandPos'/.test(model) && /action: 'islandReset'/.test(model)) ok('Settings has an island position row and a reset button'); else bad('the island position rows are missing in settings-model.js');
  if (/island-grip/.test(isl) && /applyPosition/.test(isl) && /ArrowLeft/.test(isl)) ok('the island has a grip that drags, nudges with arrow keys and applies the saved spot'); else bad('island.js lacks the grip or applyPosition');
  if (/onCanvasDown/.test(win) && /closest\('\.island'\)/.test(win)) ok('a click on the board closes Settings, the island keeps its own clicks'); else bad('Settings does not close on a board click');
  if (/island-pos-left/.test(css) && /island-pos-right/.test(css) && /island-pos-bottom/.test(css)) ok('CSS covers top, bottom, left, right and free'); else bad('island position CSS is missing');
})();

/* 5n2h. Readability floor */
section('5n2h. Readability floor');
(function() {
  var css = fs.readFileSync(path.join(SRC, 'main.css'), 'utf8');
  if (/font-size:11px\"\][\s\S]{0,1500}font-size: 12px !important/.test(css) && /#startup-screen \[style\*="font-size:10px"\]/.test(css)) ok('inline text under 12 px on Home, the side panel and dialogs is lifted to 12 px');
  else bad('the 12 px floor rule is missing from main.css');
  /* New files must not set text under 12 px at all. */
  var newFiles = ['settings-window.js', 'settings-model.js', 'appearance.js', 'rich-text.js', 'pen-touch.js', 'plugin-search.js', 'radial-menu.js'], small = [];
  newFiles.forEach(function(f) { var s = fs.readFileSync(path.join(SRC, f), 'utf8'); var m = s.match(/font(-size)?:\s*(\d{1,2}(?:\.\d)?)px/g) || []; m.forEach(function(x) { var n = parseFloat(x.replace(/[^0-9.]/g, '').replace(/^\./, '')); if (/font-size/.test(x) && n < 12) small.push(f + ' ' + x); }); });
  if (!small.length) ok('the new modules set no text under 12 px'); else { bad('text under 12 px in new code: ' + small.join(', ')); }
})();

/* 5n2g. Radial menu */
section('5n2g. Radial menu');
try {
  var rmOut = cp.execSync('node "' + path.join(__dirname, 'radial-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
  if (/radial-test: all passed/.test(rmOut)) ok('the wheel picks the right slot at every angle, stays on screen, and cleans saved wheels');
  else { bad('radial test failed'); console.log(rmOut); }
} catch (e) { bad('radial test crashed'); console.log(e.stdout || e.message); console.log(e.stderr || ''); }

/* 5n2f. Profiles: colour and PIN */
section('5n2f. Profiles');
try {
  var prOut = cp.execSync('node "' + path.join(__dirname, 'profiles-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
  if (/profiles-test: all passed/.test(prOut)) ok('profiles have a colour, an optional PIN stored as a salted hash, and the hash never reaches the renderer');
  else { bad('profiles test failed'); console.log(prOut); }
} catch (e) { bad('profiles test crashed'); console.log(e.stdout || e.message); console.log(e.stderr || ''); }

/* 5n2e. Plugin search */
section('5n2e. Plugin search, filters and sort');
try {
  var psOut = cp.execSync('node "' + path.join(__dirname, 'plugin-search-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
  if (/plugin-search-test: all passed/.test(psOut)) ok('plugin search understands synonyms, forgives a typo, filters and sorts');
  else { bad('plugin search test failed'); console.log(psOut); }
} catch (e) { bad('plugin search test crashed'); console.log(e.stdout || e.message); console.log(e.stderr || ''); }

/* 5n2d. Text protection */
section('5n2d. Text protection');
(function() {
  var partsSrc = fs.readFileSync(path.join(SRC, 'parts.js'), 'utf8'), cssSrc = fs.readFileSync(path.join(SRC, 'main.css'), 'utf8');
  if (/addEventListener\('selectstart'/.test(partsSrc) && /body \* \{ -webkit-user-select: none; user-select: none;/.test(cssSrc)) ok('the interface cannot be selected or dragged by accident');
  else bad('text protection is missing from parts.js or main.css');
  if (/\.toast\.error[^{]*\{[^}]*user-select: text|\.toast\.error \*[\s\S]{0,200}user-select: text/.test(cssSrc)) ok('error messages and logs stay selectable');
  else bad('error messages are not marked selectable');
})();

/* 5n3b. Paste guard (issue 40) */
section('5n3b. Paste guard (issue 40)');
try {
  var out_5n3b = cp.execSync('node "' + path.join(__dirname, 'paste-guard-test.js') + '"', { encoding: 'utf8', timeout: 60000 });
  if (/paste-guard-test: all passed/.test(out_5n3b)) ok('a paste right after a middle release is ignored, a real paste key always wins, the window expires');
  else { bad('paste-guard-test.js failed'); console.log(out_5n3b); }
} catch (e) {
  bad('paste-guard-test.js crashed');
  console.log(e.stdout || e.message);
}

/* 5n3d. Trackpad scroll gesture and PDF export */
section('5n3d. Trackpad scroll gesture and PDF export');
['wheel-utils-test.js', 'pdf-writer-test.js'].forEach(function(name) {
  try {
    var o = cp.execSync('node "' + path.join(__dirname, name) + '"', { encoding: 'utf8', timeout: 60000 });
    if (/all passed/.test(o)) ok(name.replace('.js', '') + ': ' + (name.indexOf('wheel') === 0 ? 'a mouse wheel zooms, a trackpad scroll pans, a pinch zooms' : 'the PDF has a valid structure, the right page size and the JPEG bytes unchanged'));
    else { bad(name + ' failed'); console.log(o); }
  } catch (e) { bad(name + ' crashed'); console.log(e.stdout || e.message); }
});

/* 5n3f. Drawing is a tool on the board (the island), not a view */
section('5n3f. Island and drawing tools');
(function() {
  var html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  var island = fs.readFileSync(path.join(SRC, 'island.js'), 'utf8');
  var scratch = fs.readFileSync(path.join(SRC, 'scratch-board.js'), 'utf8');
  if (html.indexOf('id="island"') !== -1 && html.indexOf('id="btn-island-tray"') !== -1 && html.indexOf('<script src="island.js"></script>') !== -1) ok('the island, its tray button and its script are in index.html');
  else bad('the island markup or script is missing from index.html');
  if (html.indexOf('btn-view-scratch') === -1) ok('there is no Scratch view button any more');
  else bad('the Scratch view button is back');
  var tools = ['pen', 'highlighter', 'line', 'arrow', 'rect', 'ellipse', 'eraser', 'select'];
  var missing = tools.filter(function(t) { return html.indexOf('data-tool="' + t + '"') === -1; });
  if (!missing.length) ok('every draw tool is in the tray');
  else bad('tools missing from the tray: ' + missing.join(', '));
  if (/KanvazShortcuts\.labelFor/.test(island)) ok('island tooltips read the live key bindings');
  else bad('island tooltips no longer read the keymap');
  if (/function setActive\(on\)/.test(scratch) && !/btn-view-scratch/.test(scratch)) ok('the drawing layer no longer drives a view button');
  else bad('scratch-board.js still drives a Scratch view button');
})();

/* 5n3g. Kanvaz Doctor is wired end to end */
section('5n3g. Kanvaz Doctor wiring');
(function() {
  var main = fs.readFileSync(path.join(SRC, 'main.js'), 'utf8');
  var pre = fs.readFileSync(path.join(SRC, 'preload.js'), 'utf8');
  var html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  var cmds = fs.readFileSync(path.join(SRC, 'commands.js'), 'utf8');
  var ui = fs.readFileSync(path.join(SRC, 'ui.js'), 'utf8');
  var app = fs.readFileSync(path.join(SRC, 'app.js'), 'utf8');
  if (/ipcMain\.handle\('doctor-run'/.test(main) && /ipcMain\.handle\('doctor-repair'/.test(main) && /doctorRun/.test(pre) && /doctorRepair/.test(pre)) ok('main.js and preload.js carry doctor-run and doctor-repair');
  else bad('the Doctor IPC is not wired in main.js and preload.js');
  if (/fixId !== 'cleanRecovery' && fixId !== 'resetSettings'/.test(main)) ok('only the two named repairs can be asked for from the window');
  else bad('doctor-repair no longer limits itself to the engine repairs');
  if (html.indexOf('<script src="doctor.js"></script>') !== -1) ok('doctor.js is loaded by index.html');
  else bad('doctor.js is not loaded');
  var entries = [/registerCommand\('core\.doctor'/.test(cmds), /Kanvaz Doctor \(check this install\)/.test(ui), /KanvazDoctor\.helpMenu/.test(app)];
  if (entries.every(Boolean)) ok('the Doctor is reachable from the Command Palette, Settings and the Help menu');
  else bad('a Doctor entry point is missing: palette ' + entries[0] + ', settings ' + entries[1] + ', help menu ' + entries[2]);
})();

/* 5n3h. Title bar, motion system, focus mode */
section('5n3h. Title bar, motion and focus mode');
(function() {
  var html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  var motion = fs.readFileSync(path.join(SRC, 'motion.css'), 'utf8');
  var keymapSrc = fs.readFileSync(path.join(SRC, 'keymap.js'), 'utf8');
  var inTitle = ['btn-new', 'btn-open', 'btn-import', 'btn-save', 'btn-undo', 'btn-redo', 'btn-help', 'btn-account'].every(function(id) {
    var at = html.indexOf('id="' + id + '"');
    return at > html.indexOf('<div id="titlebar">') && at < html.indexOf('<div id="top-chrome-end">') || (at > -1 && at < html.indexOf('id="main-area"'));
  });
  if (inTitle && html.indexOf('<div id="toolbar">') === -1) ok('File, undo, redo, Help and account buttons live in the single title bar, the second toolbar row is gone');
  else bad('the title bar layout regressed: second toolbar row or a button is back in the wrong place');
  if (html.indexOf('href="motion.css"') !== -1 && /--motion-base:\s*220ms/.test(motion) && /prefers-reduced-motion/.test(motion)) ok('motion.css is loaded, has the shared durations and respects Windows Reduce motion');
  else bad('motion.css is missing its tokens, the link, or the Reduce motion rule');
  if (/core\.focusCanvas/.test(keymapSrc) && /focus-canvas/.test(motion)) ok('Tab focus mode is a registry action with its styles');
  else bad('the Tab focus action or its styles are missing');
})();

/* 5n3i. Hand, Frame and the Doctor launch flag */
section('5n3i. Hand, Frame and --doctor');
(function() {
  var cards = fs.readFileSync(path.join(SRC, 'cards.js'), 'utf8');
  var canvas = fs.readFileSync(path.join(SRC, 'canvas.js'), 'utf8');
  var island = fs.readFileSync(path.join(SRC, 'island.js'), 'utf8');
  var main = fs.readFileSync(path.join(SRC, 'main.js'), 'utf8');
  var gen = fs.readFileSync(path.join(__dirname, '..', 'build', 'installer.nsh'), 'utf8');
  if (/function createFrame\(/.test(cards) && /frame:     !!c\.frame/.test(cards) && /if \(!c\.frame\) c\.frame = false/.test(cards) && /if \(card\.frame\) return;/.test(cards)) ok('Frame is created, saved, restored with a default and kept behind other cards');
  else bad('Frame creation, saving or stacking is missing');
  if (/card\.frame && !\(multiSelectedIds/.test(cards)) ok('dragging a frame carries the cards inside it');
  else bad('a frame no longer carries the cards inside it');
  if (/function setHandTool/.test(canvas) && /spaceDown \|\| handMode/.test(canvas) && /island-hand/.test(island)) ok('the Hand tool pans over cards and is wired into the island');
  else bad('the Hand tool is not wired');
  if (/parseLaunchFlags\(process\.argv\.slice\(1\)\)\.doctor/.test(main) && /Kanvaz Doctor\.lnk/.test(gen)) ok('--doctor opens the Doctor and the installer writes the Start Menu entry');
  else bad('the --doctor flag or its Start Menu entry is missing');
})();

/* 5n3j. Update card and contrast */
section('5n3j. Update card and contrast');
['update-format-test.js', 'contrast-test.js'].forEach(function(name) {
  try {
    var o = cp.execSync('node "' + path.join(__dirname, name) + '"', { encoding: 'utf8', timeout: 60000 });
    if (/all passed/.test(o)) ok(name.replace('.js', '') + ': ' + (name.indexOf('update') === 0 ? 'sizes, speed and time left read correctly' : 'text on every background passes AA in both themes, and red and green differ in lightness'));
    else { bad(name + ' failed'); console.log(o); }
  } catch (e) { bad(name + ' failed'); console.log(e.stdout || e.message); }
});
(function() {
  var main = fs.readFileSync(path.join(SRC, 'main.js'), 'utf8');
  var ui = fs.readFileSync(path.join(SRC, 'update-ui.js'), 'utf8');
  if (/quitAndInstall\(true, true\)/.test(main) && /cancel-update-download/.test(main) && /bytesPerSecond/.test(main)) ok('updates install silently and relaunch, can be cancelled, and report real download speed');
  else bad('the update backend lost silent install, cancel or real progress numbers');
  if (/upd-line/.test(ui) && /Save and restart/.test(ui) && /role', 'progressbar/.test(ui)) ok('the update card has a one-line progress bar and asks about unsaved work before restarting');
  else bad('the update card lost its progress scale or the unsaved-work step');
})();

/* 5n3e. Every Settings row is findable by search */
section('5n3e. Settings search covers every row');
(function() {
  var ui = fs.readFileSync(path.join(SRC, 'ui.js'), 'utf8');
  var start = ui.indexOf('var rows = [');
  var rowsBlock = ui.slice(start, ui.indexOf('    ];', start));
  var labels = [], re = /label: '([^']+)'/g, m;
  while ((m = re.exec(rowsBlock)) !== null) labels.push(m[1]);
  var idxStart = ui.indexOf('var SETTINGS_SEARCH_INDEX = [');
  var idxBlock = ui.slice(idxStart, ui.indexOf('];', idxStart));
  var missing = labels.filter(function(l) { return idxBlock.indexOf("'" + l + "'") === -1; });
  if (labels.length > 15 && !missing.length) ok('all ' + labels.length + ' Settings rows are in the search index');
  else bad('Settings rows missing from the search index: ' + missing.join('; '));
})();

/* 5n3c. Installer flag reader (found by the CI smoke test: it never read a flag) */
section('5n3c. Installer flag reader');
(function() {
  var nsh = fs.readFileSync(path.join(__dirname, '..', 'build', 'installer.nsh'), 'utf8');
  if (/IntCmp \$R4 \$R3 kzFlagDone \+1 kzFlagDone/.test(nsh)) ok('kzFlag scans the whole command line (less-than continues, equal or more stops)');
  else bad('kzFlag IntCmp must continue when the position is below the length, or no /DESKTOP= /STARTMENU= /ASSOC= flag is ever read');
})();

/* 5n3. Keymap engine (issue 31) */
section('5n3. Keymap engine (issue 31)');
if (fs.existsSync(path.join(__dirname, 'keymap-test.js'))) {
  try {
    var out_5n3 = cp.execSync('node "' + path.join(__dirname, 'keymap-test.js') + '"', { encoding: 'utf8', timeout: 60000 });
    if (/keymap-test: all passed/.test(out_5n3)) ok('default keys are unique per scope, Caps Lock and Shift punctuation match, conflicts are refused, rebind and reset work, the text guard wins');
    else { bad('keymap-test.js failed'); console.log(out_5n3); }
  } catch (e) {
    bad('keymap-test.js crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/keymap-test.js missing)');
}

/* 5n3b. Mouse bindings (issue 66) */
section('5n3b. Mouse bindings (issue 66)');
if (fs.existsSync(path.join(__dirname, 'mouse-binding-test.js'))) {
  try {
    var out_5n3b = cp.execSync('node "' + path.join(__dirname, 'mouse-binding-test.js') + '"', { encoding: 'utf8', timeout: 60000 });
    if (/mouse-binding-test: all passed/.test(out_5n3b)) ok('old saved values still work, buttons and held keys parse, matching is exact, clashes are found');
    else { bad('mouse-binding-test.js failed'); console.log(out_5n3b); }
  } catch (e) {
    bad('mouse-binding-test.js crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped: test/mouse-binding-test.js missing)');
}

/* 5n3c. Export file writers (issue 78) */
section('5n3c. Export file writers (issue 78)');
try {
  var out_5n3c = cp.execSync('node "' + path.join(__dirname, 'export-encode-test.js') + '"', { encoding: 'utf8', timeout: 60000 });
  if (/export-encode-test: all passed/.test(out_5n3c)) ok('ICO, BMP and 24 and 8 bit PNG bytes read back correctly');
  else { bad('export-encode-test.js failed'); console.log(out_5n3c); }
} catch (e) {
  bad('export-encode-test.js crashed');
  console.log(e.stdout || e.message);
}

/* 5n4. Update manifest and state machine */
section('5n4. Update manifest and state machine');
if (fs.existsSync(path.join(__dirname, 'update-model-test.js'))) {
  try {
    var out_5n4 = cp.execSync('node "' + path.join(__dirname, 'update-model-test.js') + '"', { encoding: 'utf8', timeout: 60000 });
    if (/update-model-test: all passed/.test(out_5n4)) ok('update.json is strictly validated, versions compare correctly, an update cannot start without a safety snapshot');
    else { bad('update-model-test.js failed'); console.log(out_5n4); }
  } catch (e) {
    bad('update-model-test.js crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/update-model-test.js missing)');
}

/* 5n5. Doctor engine */
section('5n5. Doctor engine');
if (fs.existsSync(path.join(__dirname, 'doctor-engine-test.js'))) {
  try {
    var out_5n5 = cp.execSync('node "' + path.join(__dirname, 'doctor-engine-test.js') + '"', { encoding: 'utf8', timeout: 60000 });
    if (/doctor-engine-test: all passed/.test(out_5n5)) ok('Doctor checks run, repairs stay inside their folder, autosave and boards are never deleted, reports hide personal paths');
    else { bad('doctor-engine-test.js failed'); console.log(out_5n5); }
  } catch (e) {
    bad('doctor-engine-test.js crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/doctor-engine-test.js missing)');
}

/* 5n6a. Setup window shows only real values (no demo data may ship) */
section('5n6a. Setup window content');
(function() {
  var ui = path.join(__dirname, '..', 'setup', 'ui');
  var src = fs.readFileSync(path.join(ui, '_src.html'), 'utf8');
  var built = fs.existsSync(path.join(ui, 'index.html')) ? fs.readFileSync(path.join(ui, 'index.html'), 'utf8') : '';
  var banned = [
    [/\d+\.\d+\.\d+/, 'a hard-coded version number'],
    [/mock/i, 'the word mock'],
    [/\(example\)/i, 'an example value'],
    [/182 GB|214 MB|about 52/, 'a made-up size or count'],
    [/sceneSeg|Open Launcher|Run the Doctor|Open the Doctor|Checked just now/, 'a demo-only scene or control'],
    [/C:\\Users\\you\\/, 'a fake user folder']
  ];
  var bad1 = [];
  for (var bi = 0; bi < banned.length; bi++) {
    if (banned[bi][0].test(src)) bad1.push(banned[bi][1]);
    if (built && banned[bi][0].test(built.replace(/data:[a-z\/+-]+;base64,[A-Za-z0-9+\/=]+/g, ''))) bad1.push(banned[bi][1] + ' (built page)');
  }
  if (!bad1.length) ok('the setup page has no demo data: no version, size, scene switcher or fake path in the source or the built page');
  else bad('setup page still has: ' + bad1.join(', '));
  var nsh = fs.readFileSync(path.join(__dirname, '..', 'build', 'installer.nsh'), 'utf8');
  var types = (nsh.match(/^  !insertmacro KANVAZ_OPEN_WITH "/gm) || []).length;
  if (src.indexOf(types + ' file types.') !== -1) ok('the "Open with" count on the setup page is the real one (' + types + ')');
  else bad('the setup page claims a file-type count that does not match build/installer.nsh (' + types + ')');
  var appRs = fs.readFileSync(path.join(__dirname, '..', 'setup', 'stub', 'src', 'app.rs'), 'utf8');
  if (/installedMb/.test(appRs) && /KZ_APP_VERSION/.test(appRs) && /KZ_APP_VERSION/.test(fs.readFileSync(path.join(__dirname, '..', 'tools', 'wrap-setup.ps1'), 'utf8'))) ok('the window takes its version and size from the build and the attached installer');
  else bad('the setup window no longer receives its real version and size');
})();

/* 5n6. Setup window logic (Rust): attached installer, silent NSIS command, folder rules, progress, window messages */
section('5n6. Setup window logic');
(function() {
  var haveCargo = false;
  try { cp.execSync('cargo --version', { stdio: 'ignore' }); haveCargo = true; } catch (e) { /* not installed */ }
  if (!haveCargo) { console.log('  (skipped — cargo is not installed)'); return; }
  try {
    var rustOut = cp.execSync('cargo test --no-default-features --lib --manifest-path "' + path.join(__dirname, '..', 'setup', 'stub', 'Cargo.toml') + '"', { encoding: 'utf8', timeout: 600000, stdio: ['ignore', 'pipe', 'ignore'] });
    var m = /test result: ok\. (\d+) passed; 0 failed/.exec(rustOut);
    if (m) ok(m[1] + ' Rust tests pass: a damaged installer is refused, /D= is last and unquoted, bad folders are refused, progress never goes backwards, only our own links open');
    else { bad('setup window Rust tests did not report a clean pass'); console.log(rustOut.slice(-800)); }
  } catch (e) {
    bad('setup window Rust tests failed');
    console.log(((e.stdout || '') + '').slice(-1500) || e.message);
  }
})();

/* 5o. HDR/EXR previews — Radiance RGBE and OpenEXR (NONE/RLE) decoding, tone-mapping, downscale */
section('5o. HDR/EXR previews');
if (fs.existsSync(path.join(__dirname, 'hdr-preview-test.js'))) {
  try {
    var hdrOut = cp.execSync('node "' + path.join(__dirname, 'hdr-preview-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL HDR\/EXR PREVIEW TESTS PASSED/.test(hdrOut)) ok('real spec-built HDR (RLE) and EXR (NONE + RLE) files round-trip correctly; unsupported EXR compression and malformed files are refused with a clear reason; tone-mapping and downscale stay in range');
    else { bad('hdr/exr preview test failed'); console.log(hdrOut); }
  } catch (e) {
    bad('hdr/exr preview test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/hdr-preview-test.js missing)');
}

/* 5p. Krita (.kra) previews — real preview.png/mergedimage.png extraction from the zip container */
section('5p. Krita previews');
if (fs.existsSync(path.join(__dirname, 'paint-preview-test.js'))) {
  try {
    var krOut = cp.execSync('node "' + path.join(__dirname, 'paint-preview-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL PAINT PREVIEW TESTS PASSED/.test(krOut)) ok('finds the real whole-canvas preview in a spec-built .kra zip, not a per-layer thumbnail or a smaller decoy; honest failure for a file with none');
    else { bad('paint preview test failed'); console.log(krOut); }
  } catch (e) {
    bad('paint preview test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/paint-preview-test.js missing)');
}

/* 6. Command registry — registration validation, palette filtering, fuzzy match */
section('6. Command registry');
if (fs.existsSync(path.join(__dirname, 'command-registry-test.js'))) {
  try {
    var cmdOut = cp.execSync('node "' + path.join(__dirname, 'command-registry-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL COMMAND REGISTRY TESTS PASSED/.test(cmdOut)) ok('registerCommand validation, palette filtering, and fuzzy match all correct');
    else { bad('command registry test failed'); console.log(cmdOut); }
  } catch (e) {
    bad('command registry test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/command-registry-test.js missing)');
}

/* 7. MCP Bridge end-to-end (real MCP protocol, both ends) */
section('7. MCP Bridge end-to-end');
if (fs.existsSync(path.join(__dirname, 'mcp-bridge-e2e-test.mjs'))) {
  try {
    var mcpOut = cp.execSync('node "' + path.join(__dirname, 'mcp-bridge-e2e-test.mjs') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL MCP BRIDGE E2E TESTS PASSED/.test(mcpOut)) ok('real MCP client <-> server.js <-> fake Kanvaz round trip all correct');
    else if (/^SKIP/m.test(mcpOut)) console.log('  ' + mcpOut.trim().split('\n').join('\n  '));
    else { bad('MCP Bridge e2e test failed'); console.log(mcpOut); }
  } catch (e) {
    bad('MCP Bridge e2e test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/mcp-bridge-e2e-test.mjs missing)');
}

/* 8. Plugin permission scoping (real browser) */
section('8. Plugin permission scoping');
if (fs.existsSync(path.join(__dirname, 'plugin-scope-test.js'))) {
  try {
    var scopeOut = cp.execSync('node "' + path.join(__dirname, 'plugin-scope-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL PLUGIN SCOPE TESTS PASSED/.test(scopeOut)) ok('gated namespaces are correctly scoped per plugin, resting global is never left mis-scoped');
    else if (/^SKIP/m.test(scopeOut)) console.log('  ' + scopeOut.trim().split('\n').join('\n  '));
    else { bad('plugin scope test failed'); console.log(scopeOut); }
  } catch (e) {
    bad('plugin scope test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/plugin-scope-test.js missing)');
}

/* 8b. Undo history aliasing */
section('8b. Undo history snapshot integrity');
if (fs.existsSync(path.join(__dirname, 'history-alias-test.js'))) {
  try {
    var histOut = cp.execSync('node "' + path.join(__dirname, 'history-alias-test.js') + '"', { encoding: 'utf8', timeout: 15000 });
    if (/ALL HISTORY ALIAS TESTS PASSED/.test(histOut)) ok('restore() never lets a live edit alias back into a stored snapshot');
    else { bad('history alias test failed'); console.log(histOut); }
  } catch (e) {
    bad('history alias test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/history-alias-test.js missing)');
}

/* 9. PureRef .pur import (correctness, O(n) scaling, worker boundary) */
section('9. PureRef .pur import');
if (fs.existsSync(path.join(__dirname, 'pur-import-test.js'))) {
  try {
    var purOut = cp.execSync('node "' + path.join(__dirname, 'pur-import-test.js') + '"', { encoding: 'utf8', timeout: 30000 });
    if (/ALL PUR-IMPORT TESTS PASSED/.test(purOut)) ok('parses correctly, scales O(n) not O(n²), worker boundary round-trips');
    else { bad('pur-import test failed'); console.log(purOut); }
  } catch (e) {
    bad('pur-import test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/pur-import-test.js missing)');
}

/* 9b. Smart Search (lemmatized/fuzzy matching, real worker boundary) */
section('9b. Smart Search');
if (fs.existsSync(path.join(__dirname, 'smart-search-test.js'))) {
  try {
    var smartOut = cp.execSync('node "' + path.join(__dirname, 'smart-search-test.js') + '"', { encoding: 'utf8', timeout: 15000 });
    if (/ALL SMART SEARCH TESTS PASSED/.test(smartOut)) ok('lemmatized matching, ranking, and re-index all correct against the real worker');
    else { bad('smart-search test failed'); console.log(smartOut); }
  } catch (e) {
    bad('smart-search test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/smart-search-test.js missing)');
}

/* 9c. Shared cards across boards (registry round-trip, pruning) */
section('9c. Shared cards across boards');
if (fs.existsSync(path.join(__dirname, 'shared-cards-test.js'))) {
  try {
    var sharedOut = cp.execSync('node "' + path.join(__dirname, 'shared-cards-test.js') + '"', { encoding: 'utf8', timeout: 15000 });
    if (/ALL SHARED CARDS TESTS PASSED/.test(sharedOut)) ok('content registry round-trips across boards, positions stay independent, pruning works');
    else { bad('shared-cards test failed'); console.log(sharedOut); }
  } catch (e) {
    bad('shared-cards test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/shared-cards-test.js missing)');
}

/* 9d. Task Tracker (v1) — add/remove, subtask gating, 5-subtask cap, progress, card link, serialise round trip */
section('9d. Task Tracker');
if (fs.existsSync(path.join(__dirname, 'task-tracker-test.js'))) {
  try {
    var taskOut = cp.execSync('node "' + path.join(__dirname, 'task-tracker-test.js') + '"', { encoding: 'utf8', timeout: 15000 });
    if (/ALL TASK TRACKER TESTS PASSED/.test(taskOut)) ok('add/remove task+subtask, done gating only-when-subtasks-exist, 5-subtask cap on both addSubtask and load, progress aggregation, card link, malformed-file tolerance');
    else { bad('task tracker test failed'); console.log(taskOut); }
  } catch (e) {
    bad('task tracker test crashed');
    console.log(e.stdout || e.message);
  }
} else {
  console.log('  (skipped — test/task-tracker-test.js missing)');
}

/* 9f. Save-guard wiring — static guard (main.js/boards.js are not loadable
   outside Electron/DOM, so the unit test above covers the logic and this
   only guards that the wiring is not quietly removed). */
section('9f. Save guard wiring');
(function() {
  var mainSrc = fs.readFileSync(path.join(SRC, 'main.js'), 'utf8');
  var preloadSrc = fs.readFileSync(path.join(SRC, 'preload.js'), 'utf8');
  var boardsSrc2 = fs.readFileSync(path.join(SRC, 'boards.js'), 'utf8');
  if (/saveGuard\.guardedWrite\(/.test(mainSrc)) ok('main.js file-write goes through saveGuard.guardedWrite');
  else bad('main.js file-write no longer uses saveGuard.guardedWrite — shared-drive overwrite guard is gone');
  if (/mtimeMs: st\.mtimeMs/.test(mainSrc)) ok('main.js file-read still returns mtimeMs');
  else bad('main.js file-read no longer returns mtimeMs — renderer cannot detect conflicts');
  if (/ipcRenderer\.invoke\('file-write', p, d, opts\)/.test(preloadSrc)) ok('preload forwards the opts argument to file-write');
  else bad('preload no longer forwards file-write opts');
  if (/expectedMtimeMs: expectedMtime/.test(boardsSrc2) && /result\.conflict/.test(boardsSrc2)) ok('boards.js sends expectedMtimeMs and handles result.conflict');
  else bad('boards.js no longer sends expectedMtimeMs / handles conflicts');
})();

/* 9g. MoodLock + keep-on-top wiring: static guards (these modules are DOM/Electron-coupled) */
section('9g. MoodLock and keep-on-top wiring');
(function() {
  var mainSrc3 = fs.readFileSync(path.join(SRC, 'main.js'), 'utf8');
  var appSrc = fs.readFileSync(path.join(SRC, 'app.js'), 'utf8');
  var cardsSrc = fs.readFileSync(path.join(SRC, 'cards.js'), 'utf8');
  var scSrc = fs.readFileSync(path.join(SRC, 'shortcuts.js'), 'utf8');
  var cssSrc = fs.readFileSync(path.join(SRC, 'main.css'), 'utf8');
  if (/keepOnTop\.set\(/.test(mainSrc3) && /mainWindow\.on\('blur'/.test(mainSrc3) && !/mainWindow\.setAlwaysOnTop\(flag\)/.test(mainSrc3)) ok('main.js sets always-on-top through keep-on-top and re-raises on blur');
  else bad('main.js no longer routes always-on-top through keep-on-top (the ZBrush bug is back)');
  if (/toggleMoodLock:\s+toggleMoodLock/.test(appSrc) && /isMoodLockActive:\s+isMoodLockActive/.test(appSrc)) ok('app.js exports toggleMoodLock / isMoodLockActive');
  else bad('app.js lost the MoodLock exports');
  var guards = (cardsSrc.match(/isMoodLockActive/g) || []).length;
  if (guards >= 2) ok('cards.js keeps both read-only choke points aware of MoodLock (' + guards + ' references)');
  else bad('cards.js no longer blocks card edits while MoodLock is on');
  if (/'core\.moodLock'/.test(scSrc) && /isMoodLockActive/.test(scSrc) && /'moodlock\.exit'/.test(scSrc)) ok('shortcuts.js has the MoodLock toggle and the MoodLock key allowlist');
  else bad('shortcuts.js lost MoodLock handling');
  var idxSrc = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  if (idxSrc.indexOf('id="btn-moodlock"') > 0 && idxSrc.indexOf('id="btn-moodlock"') < idxSrc.indexOf('id="btn-minimize"') && /on\('btn-moodlock',\s+function\(\) \{ toggleMoodLock\(\); \}\)/.test(appSrc)) ok('titlebar has the MoodLock button right before Minimize, wired to toggleMoodLock');
  else bad('the titlebar MoodLock button is missing or not wired');
  var preloadSrc3 = fs.readFileSync(path.join(SRC, 'preload.js'), 'utf8');
  if (/window-moodlock-window/.test(mainSrc3) && /window-moodlock-window/.test(preloadSrc3) && /setMoodLockWindow\(true\)/.test(appSrc) && /setMoodLockWindow\(false\)/.test(appSrc)) ok('MoodLock saves/restores the window position through main.js (enter and exit)');
  else bad('MoodLock window remember/restore wiring is incomplete');
  if (/function isolateOnly\(/.test(cardsSrc) && /moodLockStep:\s+moodLockStep/.test(appSrc) && /moodLockStep\(1\)/.test(scSrc) && /'moodlock\.next'/.test(scSrc)) ok('Left/Right step through references while MoodLock is on');
  else bad('MoodLock card stepping wiring is incomplete');
  if (/body\.mood-lock-active #top-chrome[\s\S]*?body\.mood-lock-active #side-panel[\s\S]*?body\.mood-lock-active #statusbar/.test(cssSrc)) ok('main.css hides titlebar/toolbar, side panel and status bar under .mood-lock-active');
  else bad('main.css no longer hides all chrome for MoodLock');
})();

/* 10. Version consistency */
section('9e. switchBoard async contract');
/* Regression guard for a real bug (see CHANGELOG 9.7.0): switchBoard()
   used to defer its real work via setTimeout but return before that
   fired, so callers that did switchBoard(id).then(...) got a
   TypeError instead of correct sequencing. Nothing else in this suite
   exercises boards.js directly (it's DOM-coupled, no isolated harness
   exists for it), so this is a deliberately narrow static check
   rather than a full functional test — it only guards against the
   exact regression shape (a future edit quietly making either
   function synchronous again), not against every possible board-
   switch bug. */
var boardsSrc = fs.readFileSync(path.join(SRC, 'boards.js'), 'utf8');
var switchBoardBody = (function() {
  var m = boardsSrc.match(/function switchBoard\(idx\) \{([\s\S]*?)\n  \}\n/);
  return m ? m[1] : '';
})();
var switchBoardByIdBody = (function() {
  var m = boardsSrc.match(/function switchBoardById\(id\) \{([\s\S]*?)\n  \}\n/);
  return m ? m[1] : '';
})();
if (!switchBoardBody || !switchBoardByIdBody) {
  bad('could not locate switchBoard/switchBoardById in boards.js — check the regex above still matches');
} else {
  var switchBoardReturnsPromise = /return new Promise\(/.test(switchBoardBody) && /return Promise\.resolve\(/.test(switchBoardBody);
  var switchBoardByIdChainsPromise = /return switchBoard\([^)]*\)\.then\(/.test(switchBoardByIdBody);
  if (switchBoardReturnsPromise) ok('switchBoard() still returns a real Promise on every path');
  else bad('switchBoard() no longer returns a Promise on every path — this is the exact 9.7.0 regression shape');
  if (switchBoardByIdChainsPromise) ok('switchBoardById() still chains onto switchBoard()\'s Promise instead of returning a bare object');
  else bad('switchBoardById() no longer chains onto switchBoard() — callers using .then() will break again');
}

section('9h. Scratch Board grid state');
/* Regression guard for issue #32. Scratch Board used to clear the grid's
   inline display and draw its own lines without reading dotGridVisible,
   so turning Grid lines off and visiting Scratch brought the grid back.
   These are static checks: the real visual behavior still needs a manual
   pass, but a future edit cannot quietly drop the setting again. */
(function() {
  var scratchSrc = fs.readFileSync(path.join(SRC, 'scratch-board.js'), 'utf8');
  var uiSrc = fs.readFileSync(path.join(SRC, 'ui.js'), 'utf8');
  var helper = /function gridLinesEnabled\(\)[\s\S]*?dotGridVisible !== false/.test(scratchSrc);
  /* Drawing is a tool on the board now, so the drawing layer must never touch the board's grid. */
  var saStart = scratchSrc.indexOf('function setActive(on) {');
  var saEnd = scratchSrc.indexOf('updateToggleBtn') === -1 ? -1 : scratchSrc.indexOf('function isActive()', saStart);
  var setActiveSrc = (saStart === -1 || saEnd === -1) ? '' : scratchSrc.slice(saStart, saEnd);
  var deactivate = setActiveSrc.length > 0 && setActiveSrc.indexOf('canvas-grid') === -1 && setActiveSrc.indexOf('bgCanvas') === -1;
  var background = /if \(!gridLinesEnabled\(\)\) return;/.test(scratchSrc);
  var settingsRedraw = /KanvazScratchBoard\.redraw\(\)/.test(uiSrc);
  if (helper) ok('Scratch Board reads dotGridVisible through gridLinesEnabled()');
  else bad('Scratch Board no longer reads dotGridVisible — issue #32 can return');
  if (deactivate) ok('the drawing layer never touches the board grid, so Grid lines alone decides it');
  else bad('the drawing layer touches the board grid again, issue #32 can return');
  if (background) ok('Scratch background stops drawing lines when Grid lines is off');
  else bad('Scratch background ignores Grid lines again');
  if (settingsRedraw) ok('changing Grid lines redraws Scratch immediately');
  else bad('changing Grid lines no longer redraws Scratch');
})();

section('9i. Auto-hide toolbar reveal');
/* Regression guard for issue #34. The hidden strip used to be an OS drag
   region, which can swallow hover events on Linux, and the coordinate
   fallback only fired in the top 4px. */
(function() {
  var appUiSrc = fs.readFileSync(path.join(SRC, 'app-ui.js'), 'utf8');
  var cssSrc = fs.readFileSync(path.join(SRC, 'main.css'), 'utf8');
  var hoverRule = (cssSrc.match(/#moodlock-hover-zone \{([\s\S]*?)\n\}/) || [])[1] || '';
  var topEdge = /if \(e\.clientY <= 24 && e\.clientX > 44\) chromeShow\(\);/.test(appUiSrc);
  if (/pointer-events:\s*none/.test(hoverRule) && !/-webkit-app-region:\s*drag/.test(hoverRule)) ok('hidden toolbar strip takes no pointer input and is not an OS drag region');
  else bad('hidden toolbar strip is a drag region again — issue #34 can return on Linux');
  if (topEdge) ok('toolbar reveal uses the forgiving 24px top edge');
  else bad('toolbar reveal shrank back to a strict top-edge check');
})();

section('9j. Help button and official plugin identity');
/* The ? button was promised for 9.8.8 but only the keyboard shortcut
   existed. This guards the visible control, its wiring, and the rename
   of the stale studio.northbyte.* ids to studio.p4inz.*. */
(function() {
  var htmlSrc = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  var appSrc = fs.readFileSync(path.join(SRC, 'app.js'), 'utf8');
  var helpUISrc = fs.readFileSync(path.join(SRC, 'ui.js'), 'utf8');
  var loaderSrc = fs.readFileSync(path.join(SRC, 'plugin-loader.js'), 'utf8');
  var catalogSrc = fs.readFileSync(path.join(ROOT, 'official-plugins', 'catalog.json'), 'utf8');

  var helpButton = /<button class="toolbar-btn" id="btn-help"[^>]*>\?<\/button>/.test(htmlSrc);
  var helpWired = /on\('btn-help',\s*function\(\)\s*\{[\s\S]*?KanvazDoctor\.helpMenu[\s\S]*?else KanvazUI\.showShortcuts\(\);/.test(appSrc);
  var helpRow = /\['\?',\s*'This screen'\]/.test(helpUISrc);
  if (helpButton && helpWired) ok('the ? button sits beside the profile avatar and opens the Help menu, which lists the shortcuts screen');
  else bad('the promised ? help button is missing or unwired');
  if (helpRow) ok('the shortcuts screen documents its own opener');
  else bad('the shortcuts screen no longer documents its own opener');

  var catalog = JSON.parse(catalogSrc);
  var oldIds = catalog.filter(function(p) { return /^studio\.northbyte\./.test(p.id); });
  var newIds = catalog.filter(function(p) { return /^studio\.p4inz\./.test(p.id); });
  if (!oldIds.length && newIds.length === catalog.length) ok('official plugin catalog uses only studio.p4inz.*');
  else bad('official plugin catalog still carries a stale studio.northbyte.* id');

  var manifestMismatch = [];
  catalog.forEach(function(entry) {
    var manifestPath = path.join(ROOT, 'official-plugins', entry.id.split('.').pop(), 'plugin.json');
    if (!fs.existsSync(manifestPath)) { manifestMismatch.push(entry.id + ' (missing manifest)'); return; }
    var manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (manifest.id !== entry.id) manifestMismatch.push(entry.id + ' -> ' + manifest.id);
    if (manifest.author !== 'P4inz Interactive Labs') manifestMismatch.push(entry.id + ' author');
  });
  if (!manifestMismatch.length) ok('every official manifest matches its catalog id and current studio name');
  else bad('catalog/manifest identity mismatch: ' + manifestMismatch.join(', '));

  if (/LEGACY_OFFICIAL_PLUGIN_IDS/.test(loaderSrc) && /studio\.p4inz\.theme-creator/.test(loaderSrc)) ok('installed old plugin folders migrate to the current studio id');
  else bad('old studio.northbyte.* installs would be left behind as duplicates');
})();

/* 5n7. No Windows-made parts (P4INZ_RULES.md rule 1). parts.js upgrades every select, colour input and
   number box; this section keeps new code from bringing the system boxes back. */
section('5n7. Our own parts only');
(function() {
  var html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  if (/parts\.js/.test(html) && /parts\.css/.test(html)) ok('index.html loads parts.js and parts.css'); else bad('parts.js or parts.css is not loaded');
  var offenders = [];
  fs.readdirSync(SRC).forEach(function(f) {
    if (!/\.js$/.test(f)) return;
    var t = fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    if (/(^|[^.\w])(alert|confirm|prompt)\s*\(/.test(t) && f !== 'main.js') offenders.push(f);
  });
  if (!offenders.length) ok('no alert, confirm or prompt calls in src'); else bad('system boxes used in: ' + offenders.join(', '));
  var mainT = fs.readFileSync(path.join(SRC, 'main.js'), 'utf8');
  if (!/dialog\.showMessageBox\(/.test(mainT) && !/dialog\.showErrorBox\(/.test(mainT)) ok('main.js has no system message or error boxes'); else bad('main.js still opens a system message or error box');
})();

section('5n8. Layering and PDFs');
(function() {
  var css = fs.readFileSync(path.join(SRC, 'main.css'), 'utf8');
  var m = /#scratch-strokes-canvas\s*\{[^}]*z-index:\s*(\d+)/.exec(css);
  var bar = /\.ssb\s*\{[^}]*z-index:\s*(\d+)/.exec(css);
  if (m && bar && +m[1] < 20000 && +bar[1] > +m[1]) ok('the drawing layer sits below menus and the island, and the style bar sits above it'); else bad('the drawing layer is above something it must stay under');
  var cardsSrc = fs.readFileSync(path.join(SRC, 'cards.js'), 'utf8');
  if (!/isRealDoc\s*=\s*[^;]*destroy/.test(cardsSrc) && /releasePdfDoc/.test(cardsSrc)) ok('a PDF document is recognised by getPage, not by a destroy method this pdf.js build does not have'); else bad('PDF documents are checked with destroy(), which this pdf.js build lacks, so no PDF would ever show');
})();

section('10. Version consistency');
var pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
var v = pkg.version;
var boards = fs.readFileSync(path.join(SRC, 'boards.js'), 'utf8');
var ui = fs.readFileSync(path.join(SRC, 'ui.js'), 'utf8');
var readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
var checks = [
  ['boards.js VERSION', new RegExp("var VERSION\\s*=\\s*'" + v.replace(/\./g,'\\.') + "'").test(boards)],
  /* ui.js's About screen reads the version dynamically off
     KanvazBoards.getVersion() (fixed a real bug: it used to hardcode
     the string 3 separate times, independent of the real version
     constant — see CHANGELOG 7.12.0) rather than embedding it as a
     literal string, so there's no "Version X.Y.Z" substring to search
     for any more. Check that the dynamic read is still wired up
     instead. */
  ['ui.js About',       /appVersion\s*=\s*.*KanvazBoards\.getVersion/.test(ui) && ui.indexOf('<b>\' + appVersion') !== -1],
  ['README build cmd',  readme.indexOf(v) !== -1]
];
checks.forEach(function(c) { c[1] ? ok(c[0] + ' = ' + v) : bad(c[0] + ' != ' + v); });

/* Summary */
console.log('\n' + '\u2501'.repeat(40));
if (pass) console.log('  ALL CHECKS PASSED \u2014 ship it.');
else      console.log('  SOME CHECKS FAILED \u2014 do not ship.');
console.log('\u2501'.repeat(40) + '\n');
process.exit(pass ? 0 : 1);
