/* doctor-engine.js — the Kanvaz Doctor: checks, repairs, crash-loop guard, launch
   flags and the support report (Part 1).

   No window and no Electron here. main.js builds an `env` object (real fs, real
   paths, the app version, a few probes) and calls runChecks / repair; the Doctor
   window will only draw what comes back. test/doctor-engine-test.js drives it
   against a temp folder.

   Rules this file enforces, because the Doctor touches people's files:
   - It reads freely and changes only what a named repair says it will change.
   - A repair never leaves the folder it was given, never follows a link out of
     it, never touches boards, and never deletes autosave.kanvaz.tmp, which can
     hold unsaved work. Settings are backed up before they are reset.
   - Nothing is sent anywhere. The report is text the person copies themselves.
   - Personal paths are redacted out of every report. */

var KanvazDoctorEngine = (function() {

  var STALE_DAYS = 14;
  var MIN_FREE_BYTES = 200 * 1024 * 1024;
  var MAX_SETTINGS_BYTES = 2 * 1024 * 1024;
  var DAY_MS = 24 * 60 * 60 * 1000;

  function pathMod(env) { return env.path || require('path'); }

  /* ── Small helpers ── */

  function result(id, title, status, detail, fix) {
    return { id: id, title: title, status: status, detail: detail || '', fix: fix || null };
  }

  function fmtBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 1 : 0) + ' MB';
    return (n / (1024 * 1024 * 1024)).toFixed(1) + ' GB';
  }

  /* Is `child` inside `dir` (and not equal to it)? Compared after resolving, so
     "..", mixed slashes and case on Windows cannot slip a path out. */
  function isInside(env, dir, child) {
    var path = pathMod(env);
    var a = path.resolve(dir), b = path.resolve(child);
    if (env.platform === 'win32') { a = a.toLowerCase(); b = b.toLowerCase(); }
    var rel = path.relative(a, b);
    return !!rel && rel.indexOf('..') !== 0 && !path.isAbsolute(rel);
  }

  function safe(fn, fallback) { try { return fn(); } catch (e) { return fallback; } }

  /* Files in the recovery folder the Doctor may call stale: flat regular files
     named *.tmp, older than STALE_DAYS, and never autosave.kanvaz.tmp. */
  function listStaleTemp(env) {
    var fs = env.fs, path = pathMod(env), dir = env.recoveryDir, out = [];
    if (!dir || !fs.existsSync(dir)) return out;
    var names = safe(function() { return fs.readdirSync(dir); }, []);
    var cutoff = (env.now || Date.now()) - STALE_DAYS * DAY_MS;
    for (var i = 0; i < names.length; i++) {
      var name = names[i];
      if (name === 'autosave.kanvaz.tmp') continue;
      if (!/\.tmp$/i.test(name)) continue;
      var full = path.join(dir, name);
      var st = safe(function() { return fs.lstatSync(full); }, null);
      if (!st || !st.isFile() || st.isSymbolicLink()) continue;
      if (st.mtimeMs > cutoff) continue;
      out.push({ path: full, name: name, size: st.size });
    }
    return out;
  }

  /* ── Checks ── */

  function checkInstall(env) {
    var fs = env.fs, path = pathMod(env), dir = env.installDir, list = env.expectedFiles || [];
    if (!dir || !list.length) return result('install', 'Install files', 'skip', 'Not an installed copy, so there is nothing to compare.');
    var missing = [];
    for (var i = 0; i < list.length; i++) {
      var st = safe(function() { return fs.statSync(path.join(dir, list[i])); }, null);
      if (!st || !st.isFile() || st.size === 0) missing.push(list[i]);
    }
    if (!missing.length) return result('install', 'Install files', 'ok', 'All ' + list.length + ' files present');
    return result('install', 'Install files', 'fail',
      missing.length + ' of ' + list.length + ' files are missing or empty: ' + missing.slice(0, 3).join(', ') + (missing.length > 3 ? ', and more' : '') + '. Reinstall Kanvaz to fix this.');
  }

  function checkSettings(env) {
    var fs = env.fs, file = env.settingsFile;
    if (!file || !fs.existsSync(file)) return result('settings', 'Settings file', 'ok', 'No settings file yet, so defaults are in use');
    var st = safe(function() { return fs.statSync(file); }, null);
    if (!st || !st.isFile()) return result('settings', 'Settings file', 'fail', 'The settings path is not a file', 'resetSettings');
    if (st.size > MAX_SETTINGS_BYTES) return result('settings', 'Settings file', 'warn', 'Unusually large (' + fmtBytes(st.size) + ')', 'resetSettings');
    var text = safe(function() { return fs.readFileSync(file, 'utf8'); }, null);
    if (text === null) return result('settings', 'Settings file', 'fail', 'Cannot be read', 'resetSettings');
    var parsed = safe(function() { return JSON.parse(text); }, undefined);
    if (parsed === undefined || !parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return result('settings', 'Settings file', 'fail', 'Is damaged. A copy is saved before it is reset.', 'resetSettings');
    }
    return result('settings', 'Settings file', 'ok', 'Readable, no errors');
  }

  function checkBoardsFolder(env) {
    var fs = env.fs, path = pathMod(env), dir = env.boardsDir;
    if (!dir) return result('boards', 'Boards folder', 'skip', 'No default boards folder is set');
    if (!fs.existsSync(dir)) return result('boards', 'Boards folder', 'warn', 'The folder does not exist yet');
    var probe = path.join(dir, '.kanvaz-doctor-probe-' + (env.now || Date.now()) + '.tmp');
    try { fs.writeFileSync(probe, 'x'); fs.unlinkSync(probe); }
    catch (e) { safe(function() { fs.unlinkSync(probe); }); return result('boards', 'Boards folder', 'fail', 'Found, but Kanvaz cannot write to it. Check its permissions.'); }
    return result('boards', 'Boards folder', 'ok', 'Found and writable');
  }

  function checkRecovery(env) {
    var fs = env.fs, path = pathMod(env), dir = env.recoveryDir;
    if (!dir || !fs.existsSync(dir)) return result('recovery', 'Autosave and recovery', 'ok', 'Nothing waiting');
    var auto = path.join(dir, 'autosave.kanvaz.tmp');
    var hasAuto = fs.existsSync(auto);
    var stale = listStaleTemp(env), bytes = 0;
    for (var i = 0; i < stale.length; i++) bytes += stale[i].size;
    if (stale.length) {
      return result('recovery', 'Autosave and recovery', 'warn',
        stale.length + ' old temp ' + (stale.length === 1 ? 'file' : 'files') + ', ' + fmtBytes(bytes) + (hasAuto ? '. Your autosave is kept.' : ''), 'cleanRecovery');
    }
    return result('recovery', 'Autosave and recovery', 'ok', hasAuto ? 'An autosave is waiting. Kanvaz offers it on start.' : 'Nothing waiting');
  }

  function checkOpenWith(env) {
    if (env.platform !== 'win32') return result('openwith', '"Open with" entries', 'skip', 'Windows only');
    if (typeof env.openWithRegistered !== 'function') return result('openwith', '"Open with" entries', 'skip', 'Could not be checked');
    var n = safe(function() { return env.openWithRegistered(); }, null);
    if (n === null) return result('openwith', '"Open with" entries', 'skip', 'Could not be checked');
    if (n === 0) return result('openwith', '"Open with" entries', 'warn', 'None registered. Run setup again to add them.');
    return result('openwith', '"Open with" entries', 'ok', n + ' kinds of file registered (images, video, 3D and so on)');
  }

  function checkGraphics(env) {
    var g = env.gpuStatus;
    if (!g) return result('graphics', 'Graphics', 'skip', 'Not reported');
    if (g === 'enabled' || g === 'hardware') return result('graphics', 'Graphics', 'ok', 'Hardware acceleration is on');
    return result('graphics', 'Graphics', 'warn', 'Hardware acceleration is off, so big boards may feel slow. Updating the graphics driver usually fixes this.');
  }

  function checkDisk(env) {
    if (typeof env.freeBytes !== 'number') return result('disk', 'Free disk space', 'skip', 'Not reported');
    if (env.freeBytes < MIN_FREE_BYTES) return result('disk', 'Free disk space', 'warn', 'Only ' + fmtBytes(env.freeBytes) + ' free. Saving and updating need room.');
    return result('disk', 'Free disk space', 'ok', fmtBytes(env.freeBytes) + ' free');
  }

  /* Runs every check. Never throws: a check that blows up reports as a fail. */
  function runChecks(env) {
    var checks = [checkInstall, checkSettings, checkBoardsFolder, checkRecovery, checkOpenWith, checkGraphics, checkDisk];
    var out = [];
    for (var i = 0; i < checks.length; i++) {
      try { out.push(checks[i](env)); }
      catch (e) { out.push(result('check' + i, 'A check', 'fail', 'Could not run: ' + (e && e.message ? e.message : 'unknown error'))); }
    }
    return out;
  }

  function summary(results) {
    var s = { ok: 0, warn: 0, fail: 0, skip: 0 };
    for (var i = 0; i < results.length; i++) s[results[i].status] = (s[results[i].status] || 0) + 1;
    return s;
  }

  /* ── Repairs ── */

  /* dryRun lists what would change and changes nothing. */
  function repair(env, fixId, opts) {
    opts = opts || {};
    var fs = env.fs, path = pathMod(env);

    if (fixId === 'cleanRecovery') {
      var stale = listStaleTemp(env), removed = [], freed = 0, skipped = [];
      for (var i = 0; i < stale.length; i++) {
        var f = stale[i];
        if (!isInside(env, env.recoveryDir, f.path)) { skipped.push(f.name); continue; }
        if (opts.dryRun) { removed.push(f.name); freed += f.size; continue; }
        try { fs.unlinkSync(f.path); removed.push(f.name); freed += f.size; }
        catch (e) { skipped.push(f.name); }
      }
      return { ok: true, fix: fixId, dryRun: !!opts.dryRun, removed: removed, skipped: skipped, freedBytes: freed };
    }

    if (fixId === 'resetSettings') {
      var file = env.settingsFile;
      if (!file || !fs.existsSync(file)) return { ok: true, fix: fixId, dryRun: !!opts.dryRun, backup: null, note: 'No settings file to reset' };
      var base = path.basename(file);
      if (base !== 'settings.json') return { ok: false, fix: fixId, error: 'Refused: not a settings.json file' };
      var backup = file + '.bak-' + (env.now || Date.now());
      if (opts.dryRun) return { ok: true, fix: fixId, dryRun: true, backup: path.basename(backup) };
      try {
        fs.copyFileSync(file, backup);
        fs.unlinkSync(file);
      } catch (e) {
        return { ok: false, fix: fixId, error: 'Could not reset settings: ' + (e && e.message ? e.message : 'unknown error') };
      }
      return { ok: true, fix: fixId, dryRun: false, backup: path.basename(backup) };
    }

    return { ok: false, fix: fixId, error: 'Unknown repair' };
  }

  /* ── Crash-loop guard and safe mode ── */

  /* state: { clean: boolean, crashes: [timestamps] }. Call recordStart on every
     launch and recordCleanExit on every normal quit. A start that finds the
     previous run did not exit cleanly counts as a crash. */
  function guardInitial() { return { clean: true, crashes: [] }; }

  function recordStart(state, now) {
    state = state || guardInitial();
    var crashes = (state.crashes || []).filter(function(t) { return now - t < 60 * 60 * 1000; });
    if (state.clean === false) crashes.push(now);
    return { clean: false, crashes: crashes.slice(-10) };
  }

  function recordCleanExit(state) {
    return { clean: true, crashes: ((state && state.crashes) || []).slice() };
  }

  /* Three crashes inside ten minutes means safe mode. */
  function shouldEnterSafeMode(state, now, opts) {
    opts = opts || {};
    var limit = opts.limit || 3, windowMs = opts.windowMs || 10 * 60 * 1000;
    var recent = ((state && state.crashes) || []).filter(function(t) { return now - t <= windowMs; });
    return recent.length >= limit;
  }

  function parseLaunchFlags(argv) {
    var flags = { safeMode: false, doctor: false };
    argv = argv || [];
    for (var i = 0; i < argv.length; i++) {
      if (argv[i] === '--safe-mode') flags.safeMode = true;
      else if (argv[i] === '--doctor') flags.doctor = true;
    }
    /* The Doctor always runs in safe mode: it must open even when plugins break. */
    if (flags.doctor) flags.safeMode = true;
    return flags;
  }

  /* What safe mode switches off. main.js applies these; it never deletes anything. */
  function safeModeProfile() {
    return { plugins: false, autoUpdateCheck: false, gpuAcceleration: false, restoreLastBoard: false, panelBackgrounds: false };
  }

  /* ── The support report ── */

  /* Removes home folders and user names from any text. */
  function redact(text, homeDir, userName) {
    var out = String(text == null ? '' : text);
    if (homeDir) {
      var esc = homeDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp(esc.replace(/\\\\/g, '[\\\\/]').replace(/\//g, '[\\\\/]'), 'gi'), '~');
    }
    out = out.replace(/([A-Za-z]:)?[\\\/]Users[\\\/][^\\\/\s"']+/gi, '~');
    out = out.replace(/\/home\/[^\/\s"']+/g, '~');
    if (userName && userName.length > 2) {
      out = out.replace(new RegExp(userName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), 'user');
    }
    return out;
  }

  function buildReport(results, meta) {
    meta = meta || {};
    var lines = [];
    lines.push('Kanvaz ' + (meta.version || 'unknown') + ' on ' + (meta.platform || 'unknown') + (meta.osRelease ? ' ' + meta.osRelease : ''));
    if (meta.electron) lines.push('Electron ' + meta.electron);
    lines.push('Doctor result: ' + (function() {
      var s = summary(results);
      return s.fail + ' failed, ' + s.warn + ' warning' + (s.warn === 1 ? '' : 's') + ', ' + s.ok + ' passed';
    })());
    lines.push('');
    for (var i = 0; i < results.length; i++) {
      var r = results[i];
      lines.push('[' + r.status.toUpperCase() + '] ' + r.title + (r.detail ? ': ' + r.detail : ''));
    }
    return redact(lines.join('\n'), meta.homeDir, meta.userName);
  }

  /* A prefilled new-issue link. The body is cut short so the URL stays under what
     browsers and GitHub accept. Opening it sends nothing: the person still reviews
     and presses Submit on GitHub. */
  function issueUrl(repoUrl, title, report) {
    var body = '**What happened?**\n(write here)\n\n**Doctor report**\n```\n' + report + '\n```\n';
    var base = repoUrl.replace(/\/+$/, '') + '/issues/new?title=' + encodeURIComponent(title) + '&body=';
    var room = 7000 - base.length;
    var enc = encodeURIComponent(body);
    if (enc.length > room) {
      var cut = body;
      while (cut.length > 200 && encodeURIComponent(cut + '\n(report cut short)').length > room) cut = cut.slice(0, Math.floor(cut.length * 0.9));
      enc = encodeURIComponent(cut + '\n(report cut short)');
    }
    return base + enc;
  }

  function mailtoUrl(address, subject, report) {
    var body = 'What happened?\n(write here)\n\nFilled in for you, nothing is sent until you press send:\n' + report;
    var enc = encodeURIComponent(body);
    if (enc.length > 1800) {
      var cut = body;
      while (cut.length > 200 && encodeURIComponent(cut + '\n(cut short)').length > 1800) cut = cut.slice(0, Math.floor(cut.length * 0.9));
      enc = encodeURIComponent(cut + '\n(cut short)');
    }
    return 'mailto:' + address + '?subject=' + encodeURIComponent(subject) + '&body=' + enc;
  }

  return {
    STALE_DAYS: STALE_DAYS,
    runChecks: runChecks,
    summary: summary,
    repair: repair,
    listStaleTemp: listStaleTemp,
    isInside: isInside,
    guardInitial: guardInitial,
    recordStart: recordStart,
    recordCleanExit: recordCleanExit,
    shouldEnterSafeMode: shouldEnterSafeMode,
    parseLaunchFlags: parseLaunchFlags,
    safeModeProfile: safeModeProfile,
    redact: redact,
    buildReport: buildReport,
    issueUrl: issueUrl,
    mailtoUrl: mailtoUrl,
    fmtBytes: fmtBytes
  };

})();

if (typeof module !== 'undefined' && module.exports) module.exports = KanvazDoctorEngine;
