/* Runs the live test suites (docs/handoff-assets/cdp/*-live-test.js), each on its own fresh profile, one after another.
     node tools/run-live-suites.js                 every suite named in SUITES below
     node tools/run-live-suites.js radial settings only those
   Each suite gets a new --user-data-dir in the system temp folder and its own debugging port. The app is started and stopped by its
   own process id, and the profile folder is deleted when the suite ends (rule 14). Windows open while it runs, so do not start it
   while someone is using the PC, so it will not start unless you add --go (the owner says when). It is kept gentle: the app and the test
   run at low priority, one suite at a time, with a pause between suites, and it needs 2 GB free in the temp folder. Exit code is 0 only
   when every suite passed. */
var cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
var ROOT = path.join(__dirname, '..'), CDP = path.join(ROOT, 'docs', 'handoff-assets', 'cdp');
var SUITES = ['fixes-9915', 'multi-drop', 'templates-page', 'boards-page', 'recovery-page', 'export-wheel', 'export-options', 'bindings-arrows', 'radial', 'rich-text', 'text-tool', 'batch-9913', 'crosscheck-9913',
  'pan-scale-a11y', 'pen-touch', 'settings', 'templates', 'home', 'profiles', 'layers', 'panels'];
var args = process.argv.slice(2), go = args.indexOf('--go') !== -1;
args = args.filter(function(a) { return a !== '--go'; });
var wanted = args.length ? args : SUITES;
if (!go) { console.log('Not started. Live tests open real windows. Run again with --go when the PC is free:  npm run live -- --go [suite names]'); process.exit(2); }
var electron = require('electron');   /* the path to the electron binary */

/* Low priority for a process we started, so the PC stays smooth for whoever is using it. */
function gentle(pid) { try { os.setPriority(pid, os.constants.priority.PRIORITY_LOW); } catch (e) { /* not allowed here: carry on at normal priority */ } }
function freeEnough() {
  try { var st = fs.statfsSync(os.tmpdir()); return st.bavail * st.bsize > 2 * 1024 * 1024 * 1024; } catch (e) { return true; }
}
function sleep(ms) { return new Promise(function(r) { setTimeout(r, ms); }); }
function runNode(args, env) {
  return new Promise(function(resolve) {
    var out = '', c = cp.spawn(process.execPath, args, { cwd: CDP, env: Object.assign({}, process.env, env) });
    gentle(c.pid);
    var timer = setTimeout(function() { out += '\nTIMEOUT'; c.kill(); }, 250000);
    c.stdout.on('data', function(d) { out += d; }); c.stderr.on('data', function(d) { out += d; });
    c.on('close', function() { clearTimeout(timer); resolve(out); });
  });
}
function killTree(pid) { try { if (process.platform === 'win32') cp.execSync('taskkill /PID ' + pid + ' /T /F', { stdio: 'ignore' }); else process.kill(pid, 'SIGKILL'); } catch (e) { /* already gone */ } }

(async function() {
  var failed = 0;
  gentle(process.pid);
  if (!freeEnough()) { console.log('Less than 2 GB free in the temp folder. Not started.'); process.exit(3); }
  for (var i = 0; i < wanted.length; i++) {
    var name = wanted[i], file = name + '-live-test.js';
    if (!fs.existsSync(path.join(CDP, file))) { console.log('== ' + name + '\n  SKIP (no ' + file + ')'); continue; }
    var port = 9300 + i, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kzlive-'));
    var app = cp.spawn(electron, ['.', '--user-data-dir=' + dir, '--remote-debugging-port=' + port], { cwd: ROOT, stdio: 'ignore' });
    gentle(app.pid);
    await sleep(13000);
    var out = await runNode(['run.js', file], { CDP_PORT: String(port), CDP_TIMEOUT: '240000' });
    killTree(app.pid); await sleep(4000);   /* a pause so the PC settles between suites */
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* a lock may linger; the next run cleans kzlive-* it made */ }
    var lines = out.split('\n').filter(function(l) { return /FAIL|^pass |PASS:|TIMEOUT|SCRIPT ERROR/.test(l); });
    var bad = /FAIL|TIMEOUT|SCRIPT ERROR/.test(out) || !lines.length || /fail [1-9]|, [1-9]\d* failed/.test(out);
    if (bad) failed++;
    console.log('== ' + name + (bad ? '  FAILED' : '  ok') + '\n  ' + (lines.join('\n  ') || '(no result line)'));
  }
  console.log(failed ? '\n' + failed + ' suite(s) failed' : '\nAll suites passed');
  process.exit(failed ? 1 : 0);
})();
