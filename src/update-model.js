/* update-model.js — the update manifest and the update state machine (Part 1).

   Pure and dependency free, so test/update-model-test.js loads it directly. It
   does not talk to the network, electron-updater or the screen. main.js will own
   the real calls and feed events in; the renderer will draw whatever state this
   says. src/auto-update-support.js keeps the platform rules and the error
   wording, and is not repeated here.

   The manifest is a static update.json on the guide site (decided 2026-12-03):

     { "schema": 1, "channel": "stable", "latest": "9.9.0",
       "released": "2026-12-20",
       "notesUrl": "https://github.com/p4inz-code/kanvaz/releases/tag/v9.9.0",
       "minimum": "9.0.0",
       "message": "Setup, Doctor and a lot of polish.",
       "platforms": { "win32": { "url": "https://github.com/...", "sha256": "<64 hex>" } } }

   Nothing here is trusted: every field is checked, unknown keys are dropped, and
   a manifest that fails any check is refused whole instead of repaired. */

var KanvazUpdateModel = (function() {

  var ALLOWED_HOSTS = ['github.com', 'p4inz-code.github.io', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'];
  var PLATFORMS = ['win32', 'darwin', 'linux'];
  var CHANNELS = ['stable', 'beta'];
  var MAX_TEXT = 280;

  /* ── Versions ── */

  var SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

  function parseVersion(v) {
    if (typeof v !== 'string') return null;
    var m = SEMVER.exec(v.replace(/^v/, ''));
    if (!m) return null;
    return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.') : [] };
  }

  function cmpIdent(a, b) {
    var an = /^\d+$/.test(a), bn = /^\d+$/.test(b);
    if (an && bn) return (+a) - (+b);
    if (an) return -1;
    if (bn) return 1;
    return a < b ? -1 : (a > b ? 1 : 0);
  }

  /* -1, 0 or 1, or null when either side is not a version. A release outranks
     its own pre-releases, as semver says. */
  function compareVersions(a, b) {
    var x = parseVersion(a), y = parseVersion(b);
    if (!x || !y) return null;
    var keys = ['major', 'minor', 'patch'];
    for (var i = 0; i < 3; i++) {
      if (x[keys[i]] !== y[keys[i]]) return x[keys[i]] < y[keys[i]] ? -1 : 1;
    }
    if (!x.pre.length && !y.pre.length) return 0;
    if (!x.pre.length) return 1;
    if (!y.pre.length) return -1;
    for (var j = 0; j < Math.max(x.pre.length, y.pre.length); j++) {
      if (x.pre[j] === undefined) return -1;
      if (y.pre[j] === undefined) return 1;
      var c = cmpIdent(x.pre[j], y.pre[j]);
      if (c) return c < 0 ? -1 : 1;
    }
    return 0;
  }

  /* ── The manifest ── */

  function isHttpsAllowed(u) {
    if (typeof u !== 'string' || u.length > 2048) return false;
    var m = /^https:\/\/([^\/:?#@\s]+)(?::443)?(?:[\/?#]|$)/i.exec(u);
    if (!m) return false;
    if (/[\s\u0000-\u001f]/.test(u)) return false;
    var host = m[1].toLowerCase();
    for (var i = 0; i < ALLOWED_HOSTS.length; i++) {
      if (host === ALLOWED_HOSTS[i]) return true;
    }
    return false;
  }

  function cleanText(t) {
    if (typeof t !== 'string') return null;
    /* Plain text only: no markup, no control characters. */
    if (/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(t)) return null;
    t = t.replace(/\s+/g, ' ').trim();
    return t.length <= MAX_TEXT ? t : null;
  }

  /* Returns { ok, manifest, errors }. On any error, manifest is null. */
  function parseManifest(input) {
    var errors = [], raw = input;
    if (typeof input === 'string') {
      if (input.length > 65536) return { ok: false, manifest: null, errors: ['manifest is too large'] };
      try { raw = JSON.parse(input); } catch (e) { return { ok: false, manifest: null, errors: ['manifest is not valid JSON'] }; }
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, manifest: null, errors: ['manifest is not an object'] };

    var m = {};
    if (raw.schema !== 1) errors.push('unsupported schema');
    m.schema = 1;

    var channel = raw.channel === undefined ? 'stable' : raw.channel;
    if (CHANNELS.indexOf(channel) === -1) errors.push('unknown channel');
    m.channel = channel;

    if (!parseVersion(raw.latest)) errors.push('latest is not a version');
    m.latest = typeof raw.latest === 'string' ? raw.latest.replace(/^v/, '') : '';

    if (raw.minimum !== undefined) {
      if (!parseVersion(raw.minimum)) errors.push('minimum is not a version');
      else if (parseVersion(raw.latest) && compareVersions(raw.minimum, raw.latest) > 0) errors.push('minimum is newer than latest');
      m.minimum = String(raw.minimum).replace(/^v/, '');
    } else m.minimum = null;

    if (raw.released !== undefined) {
      if (typeof raw.released !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.released) || isNaN(Date.parse(raw.released))) errors.push('released is not a date');
      m.released = raw.released;
    } else m.released = null;

    if (raw.notesUrl !== undefined) {
      if (!isHttpsAllowed(raw.notesUrl)) errors.push('notesUrl is not an allowed https link');
      m.notesUrl = raw.notesUrl;
    } else m.notesUrl = null;

    if (raw.message !== undefined) {
      var msg = cleanText(raw.message);
      if (msg === null) errors.push('message is not short plain text');
      m.message = msg;
    } else m.message = null;

    m.platforms = {};
    if (raw.platforms !== undefined) {
      if (!raw.platforms || typeof raw.platforms !== 'object' || Array.isArray(raw.platforms)) errors.push('platforms is not an object');
      else {
        for (var p in raw.platforms) {
          if (!Object.prototype.hasOwnProperty.call(raw.platforms, p)) continue;
          if (PLATFORMS.indexOf(p) === -1) { errors.push('unknown platform ' + p); continue; }
          var e = raw.platforms[p];
          if (!e || typeof e !== 'object') { errors.push(p + ' entry is not an object'); continue; }
          if (!isHttpsAllowed(e.url)) errors.push(p + ' url is not an allowed https link');
          if (e.sha256 !== undefined && (typeof e.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(e.sha256))) errors.push(p + ' sha256 is not 64 hex characters');
          m.platforms[p] = { url: e.url, sha256: e.sha256 ? e.sha256.toLowerCase() : null };
        }
      }
    }

    if (errors.length) return { ok: false, manifest: null, errors: errors };
    return { ok: true, manifest: m, errors: [] };
  }

  /* What should the app do? Never the network, never the screen: just the answer.
     opts: { platform, channel, skippedVersion }
     action: 'none' | 'offer' | 'required'. 'required' means the running version
     is older than the manifest's minimum, so the offer cannot be skipped. */
  function decide(current, manifest, opts) {
    opts = opts || {};
    if (!manifest) return { action: 'none', reason: 'no-manifest' };
    if (!parseVersion(current)) return { action: 'none', reason: 'bad-current-version' };
    var channel = opts.channel || 'stable';
    if (manifest.channel !== channel) return { action: 'none', reason: 'other-channel' };
    var cmp = compareVersions(current, manifest.latest);
    if (cmp === null) return { action: 'none', reason: 'bad-version' };
    if (cmp >= 0) return { action: 'none', reason: 'up-to-date' };
    if (opts.platform && manifest.platforms && Object.keys(manifest.platforms).length && !manifest.platforms[opts.platform]) {
      return { action: 'none', reason: 'no-build-for-platform', version: manifest.latest };
    }
    if (manifest.minimum && compareVersions(current, manifest.minimum) < 0) {
      return { action: 'required', reason: 'below-minimum', version: manifest.latest };
    }
    if (opts.skippedVersion && compareVersions(opts.skippedVersion, manifest.latest) === 0) {
      return { action: 'none', reason: 'skipped', version: manifest.latest };
    }
    return { action: 'offer', reason: 'newer', version: manifest.latest };
  }

  /* ── The state machine ──

     idle -> checking -> upToDate | available | error
     available -> downloading -> ready -> snapshotting -> installing
     Any failure lands in error and keeps what the person had. The install step
     is blocked until a snapshot of the profile exists: an update never starts
     without one. Events that make no sense in the current state are ignored and
     reported through the `ignored` field, so a duplicate click or a late timer
     cannot corrupt the flow. */

  var FLOW = {
    idle:         { check: 'checking' },
    checking:     { none: 'upToDate', found: 'available', fail: 'error' },
    upToDate:     { check: 'checking' },
    available:    { download: 'downloading', dismiss: 'idle', check: 'checking' },
    downloading:  { progress: 'downloading', downloaded: 'ready', fail: 'error', cancel: 'available' },
    ready:        { install: 'snapshotting', dismiss: 'ready' },
    snapshotting: { snapshotDone: 'installing', snapshotFail: 'ready' },
    installing:   { fail: 'error' },
    error:        { retry: 'idle', check: 'checking', dismiss: 'idle' }
  };

  function initial() {
    return { status: 'idle', version: null, percent: 0, error: null, ignored: null };
  }

  function clampPct(n) {
    n = +n;
    if (!isFinite(n)) return 0;
    return n < 0 ? 0 : (n > 100 ? 100 : Math.round(n));
  }

  /* reduce(state, event) -> a new state. event: { type, version?, percent?, message? } */
  function reduce(state, event) {
    state = state || initial();
    var type = event && event.type;
    var table = FLOW[state.status];
    var to = table && table[type];
    var next = { status: state.status, version: state.version, percent: state.percent, error: state.error, ignored: null };
    if (!to) { next.ignored = type || 'unknown'; return next; }

    next.status = to;
    switch (type) {
      case 'check':
        next.error = null; next.percent = 0; break;
      case 'found':
        next.version = typeof event.version === 'string' ? event.version : null;
        next.percent = 0; next.error = null; break;
      case 'download':
        next.percent = 0; break;
      case 'progress':
        /* Progress never goes backwards. */
        next.percent = Math.max(state.percent, clampPct(event.percent)); break;
      case 'downloaded':
        next.percent = 100; break;
      case 'cancel':
        next.percent = 0; break;
      case 'snapshotFail':
        next.error = typeof event.message === 'string' ? event.message : 'Could not save a snapshot, so the update was not started';
        break;
      case 'fail':
        next.error = typeof event.message === 'string' ? event.message : 'Update failed'; break;
      case 'retry':
      case 'dismiss':
        if (state.status === 'error') { next.error = null; next.percent = 0; }
        break;
    }
    return next;
  }

  /* What the update pill, dialog and Settings should say, as plain data. */
  function view(state) {
    var s = state || initial();
    switch (s.status) {
      case 'checking':     return { label: 'Checking for updates', busy: true,  action: null };
      case 'upToDate':     return { label: 'Kanvaz is up to date', busy: false, action: 'check' };
      case 'available':    return { label: 'Kanvaz ' + s.version + ' is available', busy: false, action: 'download' };
      case 'downloading':  return { label: 'Downloading ' + s.version + ', ' + s.percent + '%', busy: true, action: 'cancel' };
      case 'ready':        return { label: 'Kanvaz ' + s.version + ' is ready to install', busy: false, action: 'install' };
      case 'snapshotting': return { label: 'Saving a safety copy of your settings', busy: true, action: null };
      case 'installing':   return { label: 'Installing Kanvaz ' + s.version, busy: true, action: null };
      case 'error':        return { label: s.error || 'Update failed', busy: false, action: 'retry' };
      default:             return { label: '', busy: false, action: 'check' };
    }
  }

  return {
    ALLOWED_HOSTS: ALLOWED_HOSTS,
    parseVersion: parseVersion,
    compareVersions: compareVersions,
    isHttpsAllowed: isHttpsAllowed,
    parseManifest: parseManifest,
    decide: decide,
    initial: initial,
    reduce: reduce,
    view: view
  };

})();

if (typeof module !== 'undefined' && module.exports) module.exports = KanvazUpdateModel;
