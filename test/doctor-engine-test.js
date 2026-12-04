#!/usr/bin/env node
/* doctor-engine-test.js — src/doctor-engine.js (Part 1: the Kanvaz Doctor).

   Drives the real engine against a real temp folder, because the safety rules
   (stay inside the folder, never touch autosave or boards, back up settings) are
   about real files. Run: node test/doctor-engine-test.js */
var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var D = require('../src/doctor-engine');

var root = fs.mkdtempSync(path.join(os.tmpdir(), 'kanvaz-doctor-'));
var DAY = 24 * 60 * 60 * 1000;
var NOW = Date.now();

function write(rel, text, ageDays) {
  var p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text);
  if (ageDays) { var t = new Date(NOW - ageDays * DAY); fs.utimesSync(p, t, t); }
  return p;
}

function env(over) {
  var e = {
    fs: fs, path: path, platform: process.platform, now: NOW,
    installDir: path.join(root, 'app'), expectedFiles: ['Kanvaz.exe', 'resources/app.asar'],
    settingsFile: path.join(root, 'profile', 'settings.json'),
    boardsDir: path.join(root, 'boards'),
    recoveryDir: path.join(root, 'profile', 'recovery'),
    openWithRegistered: function() { return 35; },
    gpuStatus: 'enabled', freeBytes: 50 * 1024 * 1024 * 1024
  };
  for (var k in over) e[k] = over[k];
  return e;
}

function byId(results, id) { return results.filter(function(r) { return r.id === id; })[0]; }

function cleanup() { try { fs.rmSync(root, { recursive: true, force: true }); } catch (e) { /* temp folder */ } }

function testHealthy() {
  write('app/Kanvaz.exe', 'binary'); write('app/resources/app.asar', 'asar');
  write('profile/settings.json', '{"theme":"light"}');
  fs.mkdirSync(path.join(root, 'boards'), { recursive: true });
  var r = D.runChecks(env());
  assert.strictEqual(r.length, 7);
  r.forEach(function(x) { assert(['ok', 'skip'].indexOf(x.status) !== -1, x.id + ' should be fine: ' + x.status + ' ' + x.detail); });
  assert.deepStrictEqual(D.summary(r), { ok: r.filter(function(x) { return x.status === 'ok'; }).length, warn: 0, fail: 0, skip: r.filter(function(x) { return x.status === 'skip'; }).length });
  assert.strictEqual(byId(r, 'install').detail, 'All 2 files present');
}

function testInstallProblems() {
  fs.rmSync(path.join(root, 'app', 'resources', 'app.asar'));
  var r = byId(D.runChecks(env()), 'install');
  assert.strictEqual(r.status, 'fail');
  assert(/1 of 2/.test(r.detail) && /app\.asar/.test(r.detail));
  write('app/resources/app.asar', '');
  assert.strictEqual(byId(D.runChecks(env()), 'install').status, 'fail', 'an empty file counts as missing');
  write('app/resources/app.asar', 'asar');
  assert.strictEqual(byId(D.runChecks(env({ installDir: null })), 'install').status, 'skip', 'a portable or dev copy skips the check');
}

function testSettings() {
  var f = path.join(root, 'profile', 'settings.json');
  assert.strictEqual(byId(D.runChecks(env({ settingsFile: path.join(root, 'nope.json') })), 'settings').status, 'ok', 'no file is fine');
  fs.writeFileSync(f, '{broken');
  var bad = byId(D.runChecks(env()), 'settings');
  assert.strictEqual(bad.status, 'fail'); assert.strictEqual(bad.fix, 'resetSettings');
  fs.writeFileSync(f, '[1,2]');
  assert.strictEqual(byId(D.runChecks(env()), 'settings').status, 'fail', 'an array is not a settings object');
  fs.writeFileSync(f, 'null');
  assert.strictEqual(byId(D.runChecks(env()), 'settings').status, 'fail');
  fs.writeFileSync(f, '{"theme":"light"}');
  assert.strictEqual(byId(D.runChecks(env()), 'settings').status, 'ok');
}

function testRecovery() {
  var dir = path.join(root, 'profile', 'recovery');
  var auto = write('profile/recovery/autosave.kanvaz.tmp', 'UNSAVED WORK', 40);   /* old, but precious */
  var a = write('profile/recovery/old-a.tmp', 'aaaa', 30);
  var b = write('profile/recovery/old-b.tmp', 'bbbbbb', 20);
  var fresh = write('profile/recovery/fresh.tmp', 'new', 1);
  var notTmp = write('profile/recovery/notes.txt', 'keep me', 90);
  var c = byId(D.runChecks(env()), 'recovery');
  assert.strictEqual(c.status, 'warn'); assert.strictEqual(c.fix, 'cleanRecovery');
  assert(/2 old temp files/.test(c.detail) && /Your autosave is kept/.test(c.detail), c.detail);
  var stale = D.listStaleTemp(env()).map(function(x) { return x.name; }).sort();
  assert.deepStrictEqual(stale, ['old-a.tmp', 'old-b.tmp'], 'only stale .tmp files, never autosave, fresh files or other types');
  /* Dry run changes nothing. */
  var dry = D.repair(env(), 'cleanRecovery', { dryRun: true });
  assert(dry.ok && dry.dryRun && dry.removed.length === 2 && dry.freedBytes === 10);
  assert(fs.existsSync(a) && fs.existsSync(b), 'dry run deletes nothing');
  /* The real repair. */
  var res = D.repair(env(), 'cleanRecovery');
  assert(res.ok && res.removed.length === 2 && res.freedBytes === 10, JSON.stringify(res));
  assert(!fs.existsSync(a) && !fs.existsSync(b), 'stale files are gone');
  assert(fs.existsSync(auto), 'the autosave is never deleted');
  assert.strictEqual(fs.readFileSync(auto, 'utf8'), 'UNSAVED WORK');
  assert(fs.existsSync(fresh) && fs.existsSync(notTmp), 'fresh temp files and other files stay');
  assert.strictEqual(byId(D.runChecks(env()), 'recovery').status, 'ok', 'clean after the repair');
  /* A subfolder is never entered or removed. */
  fs.mkdirSync(path.join(dir, 'sub.tmp'));
  write('profile/recovery/sub.tmp/inner.txt', 'x', 60);
  D.repair(env(), 'cleanRecovery');
  assert(fs.existsSync(path.join(dir, 'sub.tmp', 'inner.txt')), 'directories are left alone');
}

function testSymlinkSafety() {
  var outside = write('outside/precious.tmp', 'do not delete', 60);
  var link = path.join(root, 'profile', 'recovery', 'link.tmp');
  try { fs.symlinkSync(outside, link); } catch (e) { console.log('  (symlink test skipped: ' + e.code + ')'); return; }
  var old = new Date(NOW - 60 * DAY);
  try { fs.lutimesSync(link, old, old); } catch (e) { /* older Node */ }
  D.repair(env(), 'cleanRecovery');
  assert(fs.existsSync(outside), 'a link is never followed out of the recovery folder');
  fs.unlinkSync(link);
}

function testResetSettings() {
  var f = path.join(root, 'profile', 'settings.json');
  fs.writeFileSync(f, '{broken');
  var dry = D.repair(env(), 'resetSettings', { dryRun: true });
  assert(dry.ok && dry.dryRun && /settings\.json\.bak-/.test(dry.backup));
  assert(fs.existsSync(f), 'dry run keeps the file');
  var res = D.repair(env(), 'resetSettings');
  assert(res.ok && res.backup);
  assert(!fs.existsSync(f), 'settings are reset');
  var bak = path.join(root, 'profile', res.backup);
  assert.strictEqual(fs.readFileSync(bak, 'utf8'), '{broken', 'the old file is backed up first');
  /* Nothing to reset is fine. */
  assert(D.repair(env(), 'resetSettings').ok);
  /* It refuses to "reset" anything that is not settings.json. */
  var other = write('profile/other.json', '{}');
  var refused = D.repair(env({ settingsFile: other }), 'resetSettings');
  assert(!refused.ok && /Refused/.test(refused.error));
  assert(fs.existsSync(other));
  assert(!D.repair(env(), 'deleteEverything').ok, 'unknown repairs are refused');
}

function testIsInside() {
  var e = env();
  assert(D.isInside(e, '/a/b', '/a/b/c.tmp'));
  assert(!D.isInside(e, '/a/b', '/a/b'), 'the folder itself is not inside itself');
  assert(!D.isInside(e, '/a/b', '/a/b/../c.tmp'));
  assert(!D.isInside(e, '/a/b', '/a/bc/x.tmp'), 'a sibling with the same prefix is outside');
  assert(!D.isInside(e, '/a/b', '/etc/passwd'));
}

function testBoardsAndOthers() {
  var boards = path.join(root, 'boards');
  var board = write('boards/My board.kanvaz', '{"cards":[]}');
  assert.strictEqual(byId(D.runChecks(env()), 'boards').status, 'ok');
  assert(fs.existsSync(board), 'the probe never touches boards');
  assert.deepStrictEqual(fs.readdirSync(boards), ['My board.kanvaz'], 'the probe file is removed');
  assert.strictEqual(byId(D.runChecks(env({ boardsDir: path.join(root, 'gone') })), 'boards').status, 'warn');
  assert.strictEqual(byId(D.runChecks(env({ openWithRegistered: function() { return 0; }, platform: 'win32' })), 'openwith').status, 'warn');
  assert.strictEqual(byId(D.runChecks(env({ platform: 'linux' })), 'openwith').status, 'skip');
  assert.strictEqual(byId(D.runChecks(env({ gpuStatus: 'software' })), 'graphics').status, 'warn');
  assert.strictEqual(byId(D.runChecks(env({ freeBytes: 10 * 1024 * 1024 })), 'disk').status, 'warn');
  /* A check that throws is reported, never thrown. */
  var boom = D.runChecks(env({ openWithRegistered: function() { throw new Error('registry locked'); }, platform: 'win32' }));
  assert.strictEqual(byId(boom, 'openwith').status, 'skip');
  var broken = D.runChecks({ fs: null, path: path });
  assert(broken.every(function(x) { return x.status; }), 'a broken env still returns results');
}

function testCrashGuard() {
  var T = 1000000000000;
  var s = D.guardInitial();
  s = D.recordStart(s, T);               /* first ever start */
  assert.strictEqual(s.crashes.length, 0);
  assert(!D.shouldEnterSafeMode(s, T));
  s = D.recordStart(s, T + 60000);       /* last run never exited cleanly: crash 1 */
  s = D.recordStart(s, T + 120000);      /* crash 2 */
  assert(!D.shouldEnterSafeMode(s, T + 120000), 'two crashes are not a loop');
  s = D.recordStart(s, T + 180000);      /* crash 3 */
  assert.strictEqual(s.crashes.length, 3);
  assert(D.shouldEnterSafeMode(s, T + 180000), 'three crashes in ten minutes is a loop');
  assert(!D.shouldEnterSafeMode(s, T + 180000 + 11 * 60000), 'the window expires');
  /* A clean exit resets the flag but the history decides, and old crashes age out. */
  var ok = D.recordCleanExit(s);
  assert.strictEqual(ok.clean, true);
  var next = D.recordStart(ok, T + 190000);
  assert.strictEqual(next.crashes.length, 3, 'a clean exit adds no crash');
  var later = D.recordStart(D.recordCleanExit(D.recordStart(D.guardInitial(), T)), T + 3 * 60 * 60 * 1000);
  assert.strictEqual(later.crashes.length, 0);
  var aged = D.recordStart({ clean: false, crashes: [T] }, T + 2 * 60 * 60 * 1000);
  assert.strictEqual(aged.crashes.length, 1, 'crashes older than an hour are dropped, the new one counts');
  assert(D.recordStart(null, T).clean === false, 'null state is handled');
}

function testFlags() {
  assert.deepStrictEqual(D.parseLaunchFlags([]), { safeMode: false, doctor: false });
  assert.deepStrictEqual(D.parseLaunchFlags(['--safe-mode']), { safeMode: true, doctor: false });
  assert.deepStrictEqual(D.parseLaunchFlags(['--doctor']), { safeMode: true, doctor: true }, 'the Doctor implies safe mode');
  assert.deepStrictEqual(D.parseLaunchFlags(['x.kanvaz', '--other']), { safeMode: false, doctor: false });
  assert.deepStrictEqual(D.parseLaunchFlags(null), { safeMode: false, doctor: false });
  var p = D.safeModeProfile();
  assert(p.plugins === false && p.gpuAcceleration === false && p.autoUpdateCheck === false);
}

function testReport() {
  var results = [
    { id: 'install', title: 'Install files', status: 'ok', detail: 'All 2 files present' },
    { id: 'recovery', title: 'Autosave and recovery', status: 'warn', detail: '2 old temp files' },
    { id: 'settings', title: 'Settings file', status: 'fail', detail: 'C:\\Users\\Atharva\\AppData\\Roaming\\Kanvaz\\settings.json is damaged' }
  ];
  var text = D.buildReport(results, { version: '9.9.0', platform: 'win32', osRelease: '10.0.26200', electron: '45.5.0', homeDir: 'C:\\Users\\Atharva', userName: 'Atharva' });
  assert(/^Kanvaz 9\.9\.0 on win32 10\.0\.26200/.test(text));
  assert(/1 failed, 1 warning, 1 passed/.test(text));
  assert(!/Atharva/.test(text), 'no user name in a report');
  assert(/\[FAIL\] Settings file/.test(text) && /\[WARN\]/.test(text) && /\[OK\]/.test(text));
  assert.strictEqual(D.redact('/home/rag/boards/x.kanvaz'), '~/boards/x.kanvaz');
  assert.strictEqual(D.redact('D:\\Users\\Someone\\a.txt'), '~\\a.txt');
  assert.strictEqual(D.redact('C:\\Program Files\\Kanvaz'), 'C:\\Program Files\\Kanvaz', 'program paths are kept');
  assert.strictEqual(D.redact(null), '');
  var url = D.issueUrl('https://github.com/p4inz-code/kanvaz/', 'Kanvaz 9.9.0 problem', text);
  assert(/^https:\/\/github\.com\/p4inz-code\/kanvaz\/issues\/new\?title=/.test(url));
  assert(url.length <= 7500);
  var huge = D.issueUrl('https://github.com/p4inz-code/kanvaz', 't', new Array(20000).join('line of report\n'));
  assert(huge.length <= 7500, 'a huge report is cut to a safe URL length: ' + huge.length);
  assert(/report%20cut%20short/.test(huge));
  var mail = D.mailtoUrl('atharva.patil.cg@gmail.com', 'Kanvaz 9.9.0 problem', text);
  assert(/^mailto:atharva\.patil\.cg@gmail\.com\?subject=/.test(mail));
  assert(D.mailtoUrl('a@b.c', 's', new Array(9000).join('x')).length < 2100, 'mailto stays short enough for mail apps');
  assert.strictEqual(D.fmtBytes(512), '512 B');
  assert.strictEqual(D.fmtBytes(14 * 1024 * 1024), '14 MB');
}

try {
  testHealthy();
  testInstallProblems();
  testSettings();
  testRecovery();
  testSymlinkSafety();
  testResetSettings();
  testIsInside();
  testBoardsAndOthers();
  testCrashGuard();
  testFlags();
  testReport();
  console.log('doctor-engine-test: all passed');
} finally {
  cleanup();
}
