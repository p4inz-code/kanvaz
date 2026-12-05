/* Stand-in for the Electron preload's window.KanvazBridge, for the card-audit
   harness only. Every method the app might call resolves to a harmless "ok"
   value; a few that the UI reads shape-sensitively are given real defaults.
   Nothing here touches disk or network. */
(function() {
  var defaults = {
    getRecent: function() { return Promise.resolve([]); },
    listProfiles: function() { return Promise.resolve({ ok: true, profiles: [{ id: 'default', name: 'Audit', avatar: null }], activeId: 'default' }); },
    getActiveProfile: function() { return Promise.resolve({ id: 'default', name: 'Audit', avatar: null }); },
    readSettings: function() { return Promise.resolve({ ok: true, data: JSON.stringify({ welcomeSeen: true }) }); },
    firstRunCheck: function() { return Promise.resolve({ ok: true, firstRun: false }); },
    scanPlugins: function() { return Promise.resolve({ ok: true, plugins: [] }); },
    listTemplates: function() { return Promise.resolve({ ok: true, templates: [] }); },
    readRecovery: function() { return Promise.resolve({ ok: false }); },
    getPathForFile: function() { return ''; },
    on: function() {}, off: function() {},
    isMaximized: function() { return Promise.resolve(false); },
    /* The Doctor window, with sample output of the same shape the real engine returns, so the window
       can be looked at in the browser preview. The real checks run in the main process. */
    doctorRun: function() {
      return Promise.resolve({
        results: [
          { id: 'install', title: 'Install files', status: 'skip', detail: 'Not an installed copy, so there is nothing to compare.', fix: null },
          { id: 'settings', title: 'Settings file', status: 'fail', detail: 'Is damaged. A copy is saved before it is reset.', fix: 'resetSettings' },
          { id: 'recovery', title: 'Autosave and recovery', status: 'warn', detail: '1 old temp file, 5 KB', fix: 'cleanRecovery' },
          { id: 'disk', title: 'Free disk space', status: 'ok', detail: '4.7 GB free', fix: null }
        ],
        summary: { ok: 1, warn: 1, fail: 1, skip: 1 },
        report: 'preview report',
        issueUrl: 'https://github.com/p4inz-code/kanvaz/issues/new'
      });
    },
    doctorRepair: function(fix) { return Promise.resolve({ ok: true, fix: fix, removed: ['old.tmp'], freedBytes: 5000, backup: 'settings.json.bak' }); },
    getRecentChangelog: function() { return Promise.resolve({ ok: true, entries: [] }); }
  };
  var target = {};
  window.KanvazBridge = new Proxy(target, {
    get: function(t, k) {
      if (k in defaults) return defaults[k];
      if (typeof k !== 'string') return undefined;
      return function() { return Promise.resolve({ ok: true, data: null }); };
    }
  });
  window.__AUDIT_HARNESS__ = true;
})();
