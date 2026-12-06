/* preload.js — secure context bridge */

var contextBridge = require('electron').contextBridge;
var ipcRenderer = require('electron').ipcRenderer;
/* Electron 32 removed File.path; webUtils.getPathForFile (Electron 29+) is the
   replacement. On the current Electron 22 webUtils does not exist, so this
   falls back to File.path and the same code works on both sides of the
   upgrade. */
var webUtils = require('electron').webUtils;

/* Redesign v1 Phase 2: main.js passes this at window-creation time (see
   createWindow's additionalArguments) so the renderer can decide,
   synchronously at boot, whether this launch is going straight to a
   specific .kanvaz file — a plain boolean snapshot, not a live IPC call,
   since it's fixed for the lifetime of this window. */
var hasStartupFileArg = process.argv.indexOf('--kanvaz-has-startup-file=1') !== -1;

contextBridge.exposeInMainWorld('KanvazBridge', {

  /* Launch info */
  hasStartupFile:  function() { return hasStartupFileArg; },

  /* Window controls */
  minimize:        function() { ipcRenderer.send('window-minimize'); },
  maximize:        function() { ipcRenderer.send('window-maximize'); },
  close:           function() { ipcRenderer.send('window-close'); },
  forceClose:      function() { ipcRenderer.send('force-close'); },
  isMaximized:     function() { return ipcRenderer.invoke('window-is-maximized'); },
  setAlwaysOnTop:  function(flag) { ipcRenderer.send('window-set-always-on-top', flag); },
  isAlwaysOnTop:   function() { return ipcRenderer.invoke('window-is-always-on-top'); },
  setWindowTitle:  function(title) { ipcRenderer.send('set-window-title', title); },
  setMoodLockWindow: function(active) { ipcRenderer.send('window-moodlock-window', !!active); },
  setMoodLockSize: function(active) { ipcRenderer.send('window-set-moodlock-size', active); },
  dragWindowBy: function(dx, dy) { ipcRenderer.send('window-drag-by', { dx: dx, dy: dy }); },

  /* File dialogs */
  openFileDialog:  function() { return ipcRenderer.invoke('dialog-open-file'); },
  saveFileDialog:  function(name) { return ipcRenderer.invoke('dialog-save-file', name); },
  openMediaDialog: function() { return ipcRenderer.invoke('dialog-open-media'); },
  importMediaDialog: function() { return ipcRenderer.invoke('dialog-import-media'); },
  openRefFileDialog: function(ext) { return ipcRenderer.invoke('dialog-open-ref-file', ext); },
  readPdfBytes: function(filePath) { return ipcRenderer.invoke('pdf-read-bytes', filePath); },
  readTextPreview: function(filePath) { return ipcRenderer.invoke('text-read-preview', filePath); },
  adobePreview:   function(filePath, quality) { return ipcRenderer.invoke('adobe-preview', filePath, quality); },
  hdrPreview:     function(filePath, quality) { return ipcRenderer.invoke('hdr-preview', filePath, quality); },
  paintPreview:   function(filePath) { return ipcRenderer.invoke('paint-preview', filePath); },
  blenderStatus:  function() { return ipcRenderer.invoke('blender-status'); },
  blenderChoose:  function() { return ipcRenderer.invoke('blender-choose'); },
  blenderClear:   function() { return ipcRenderer.invoke('blender-clear'); },
  getPathForFile:  function(file) {
    try {
      if (webUtils && typeof webUtils.getPathForFile === 'function') return webUtils.getPathForFile(file) || '';
    } catch (e) { /* not a real File object */ }
    return (file && typeof file.path === 'string') ? file.path : '';
  },

  /* File I/O */
  readFile:        function(p) { return ipcRenderer.invoke('file-read', p); },
  writeFile:       function(p, d, opts) { return ipcRenderer.invoke('file-write', p, d, opts); },

  /* Media */
  loadMedia:       function(p) { return ipcRenderer.invoke('media-load', p); },
  loadModel:       function(p) { return ipcRenderer.invoke('model-load', p); },
  convertExternalModel: function(p) { return ipcRenderer.invoke('model-convert-external', p); },

  /* Recent files */
  getRecent:       function() { return ipcRenderer.invoke('recent-get'); },
  addRecent:       function(p) { return ipcRenderer.invoke('recent-add', p); },
  saveThumbnail:   function(p, dataUrl) { return ipcRenderer.invoke('board-thumbnail-save', p, dataUrl); },
  removeRecent:    function(p) { return ipcRenderer.invoke('recent-remove', p); },

  /* Recovery */
  writeRecovery:   function(d) { return ipcRenderer.invoke('recovery-write', d); },
  readRecovery:    function() { return ipcRenderer.invoke('recovery-read'); },
  clearRecovery:   function() { return ipcRenderer.invoke('recovery-clear'); },

  /* Profiles (offline, no login — docs/PROFILES_SYSTEM_PLAN.md) */
  listProfiles:    function() { return ipcRenderer.invoke('profiles-list'); },
  getActiveProfile: function() { return ipcRenderer.invoke('profiles-get-active'); },
  createProfile:   function(name, opts) { return ipcRenderer.invoke('profiles-create', name, opts); },
  switchProfile:   function(id, pin) { return ipcRenderer.invoke('profiles-switch', id, pin); },
  renameProfile:   function(id, name) { return ipcRenderer.invoke('profiles-rename', id, name); },
  updateProfile:   function(id, fields) { return ipcRenderer.invoke('profiles-update', id, fields); },
  setProfileAvatar: function(id, dataUrl) { return ipcRenderer.invoke('profiles-set-avatar', id, dataUrl); },
  deleteProfile:   function(id) { return ipcRenderer.invoke('profiles-delete', id); },
  exportProfile:   function(id) { return ipcRenderer.invoke('profiles-export', id); },
  importProfile:   function() { return ipcRenderer.invoke('profiles-import'); },

  /* Shell */
  openExternal:    function(url) { ipcRenderer.send('shell-open-external', url); },

  /* 9.9.2: fonts and backgrounds the person picks, and the install tools */
  appearancePick:   function(kind) { return ipcRenderer.invoke('appearance-pick-file', kind); },
  appearanceRead:   function(kind, file) { return ipcRenderer.invoke('appearance-read-file', kind, file); },
  appearanceRemove: function(kind, file) { return ipcRenderer.invoke('appearance-remove-file', kind, file); },
  installInfo:      function() { return ipcRenderer.invoke('install-info'); },
  installOpen:      function(what) { return ipcRenderer.invoke('install-open', what); },
  installUninstall: function() { return ipcRenderer.invoke('install-uninstall'); },
  resolveDroppedPaths: function(paths) { return ipcRenderer.invoke('resolve-dropped-paths', paths); },
  fetchUrlPreview: function(url) { return ipcRenderer.invoke('fetch-url-preview', url); },
  listTemplates:   function() { return ipcRenderer.invoke('templates-list'); },
  loadTemplate:    function(id) { return ipcRenderer.invoke('template-load', id); },
  saveTemplate:    function(name, description, cards, connections) { return ipcRenderer.invoke('template-save', name, description, cards, connections); },
  deleteTemplate:  function(id) { return ipcRenderer.invoke('template-delete', id); },
  setSmartSearchEnabled: function(enabled) { return ipcRenderer.invoke('smart-search-set-enabled', enabled); },
  smartSearchIndex: function(cards) { return ipcRenderer.invoke('smart-search-index', cards); },
  smartSearchQuery: function(query) { return ipcRenderer.invoke('smart-search-query', query); },
  openPath:        function(p) { return ipcRenderer.invoke('shell-open-path', p); },
  revealInFolder:  function(p) { return ipcRenderer.invoke('shell-reveal-in-folder', p); },

  /* PureRef import */
  openPurDialog:   function() { return ipcRenderer.invoke('dialog-open-pur'); },
  importPur:       function(p) { return ipcRenderer.invoke('pur-import', p); },
  importPurBuffer: function(bytes) { return ipcRenderer.invoke('pur-import-buffer', bytes); },

  /* Plugins — reviewAndEnablePlugin takes only a folder name; the main
     process re-reads that plugin's manifest itself and gates approval
     behind a native OS dialog, rather than trusting a renderer-supplied
     permission list (see the security note in main.js). */
  scanPlugins:          function() { return ipcRenderer.invoke('plugins-scan'); },
  openPluginsFolder:    function() { return ipcRenderer.invoke('plugins-open-folder'); },
  reviewAndEnablePlugin: function(folder) { return ipcRenderer.invoke('plugins-review-and-enable', folder); },
  setPluginEnabled:     function(id, enabled) { return ipcRenderer.invoke('plugins-set-enabled', id, enabled); },
  removePlugin:         function(folder, id) { return ipcRenderer.invoke('plugins-remove', folder, id); },
  getPluginStorage:     function(id) { return ipcRenderer.invoke('plugins-storage-get', id); },
  setPluginStorage:     function(id, data) { return ipcRenderer.invoke('plugins-storage-set', id, data); },
  loadUnpackedPlugin:   function() { return ipcRenderer.invoke('plugins-load-unpacked'); },
  fetchOfficialCatalog: function() { return ipcRenderer.invoke('catalog-fetch'); },
  fetchTemplatesCatalog: function() { return ipcRenderer.invoke('templates-catalog-fetch'); },
  fetchTemplateContent: function(contentUrl) { return ipcRenderer.invoke('templates-catalog-fetch-item', contentUrl); },
  exportTemplateFile:   function(payload) { return ipcRenderer.invoke('templates-export-file', payload); },
  exportAIData:         function(payload) { return ipcRenderer.invoke('ai-export-save-file', payload); },
  doctorRun:            function() { return ipcRenderer.invoke('doctor-run'); },
  doctorRepair:         function(fixId) { return ipcRenderer.invoke('doctor-repair', fixId); },
  exportImageSave:      function(defaultName, dataUrl, format) { return ipcRenderer.invoke('export-image-save', defaultName, dataUrl, format); },
  exportImagesBatch:    function(files, format) { return ipcRenderer.invoke('export-images-batch', files, format); },
  getRecentChangelog:   function(count) { return ipcRenderer.invoke('changelog-recent', count); },
  importTemplateFile:   function() { return ipcRenderer.invoke('templates-import-file'); },
  installFromCatalog:   function(entry) { return ipcRenderer.invoke('plugins-install-from-catalog', entry); },

  /* MCP Bridge (4.4.0) — startMcpBridge/stopMcpBridge re-verify main-
     process-side that the calling context actually has an approved,
     enabled plugin declaring the 'server' permission before opening
     anything (see main.js) — these two methods alone grant nothing.
     mcpInvokeResult is the renderer's reply half of the main→renderer
     round trip that 'mcp-invoke' (added to the on()/off() allowlist
     below) is the push half of; see plugin-api.js's mcpBridge.onInvoke(). */
  /* Kanvaz Link (Blender add-on connector). The renderer says when it is ready
     to receive, reports the outcome of each delivery, and drives the
     Settings section. Deliveries themselves arrive on the 'link-deliver'
     event (see on() below). */
  linkRendererReady: function() { ipcRenderer.send('link-renderer-ready'); },
  linkResult:        function(r) { ipcRenderer.send('link-result', r); },
  linkGetStatus:     function() { return ipcRenderer.invoke('link-get-status'); },
  linkSetEnabled:    function(on) { return ipcRenderer.invoke('link-set-enabled', !!on); },
  linkForgetConsent: function(name) { return ipcRenderer.invoke('link-forget-consent', typeof name === 'string' ? name : null); },
  startMcpBridge:  function() { return ipcRenderer.invoke('mcp-bridge-start'); },
  stopMcpBridge:   function() { return ipcRenderer.invoke('mcp-bridge-stop'); },
  mcpInvokeResult: function(payload) { ipcRenderer.send('mcp-invoke-result', payload); },

  /* Settings */
  readSettings:    function() { return ipcRenderer.invoke('settings-read'); },
  writeSettings:   function(d) { return ipcRenderer.invoke('settings-write', d); },
  resetAppData:    function(clearCaches) { return ipcRenderer.invoke('reset-app-data', !!clearCaches); },
  relaunchApp:     function() { ipcRenderer.send('app-relaunch'); },
  reloadForProfile: function() { return ipcRenderer.invoke('profiles-reload'); },
  setProfilePin:   function(id, pin, current) { return ipcRenderer.invoke('profiles-set-pin', id, pin, current); },
  profileLockStatus: function() { return ipcRenderer.invoke('profiles-lock-status'); },
  unlockProfile:   function(pin) { return ipcRenderer.invoke('profiles-unlock', pin); },
  firstRunCheck:   function() { return ipcRenderer.invoke('first-run-check'); },

  /* Auto-updater */
  checkForUpdates: function() { ipcRenderer.send('check-for-updates'); },
  downloadUpdate:  function() { ipcRenderer.send('download-update'); },
  installUpdate:   function() { ipcRenderer.send('install-update'); },
  cancelUpdateDownload: function() { ipcRenderer.send('cancel-update-download'); },

  /* Main → Renderer events */
  on: function(channel, fn) {
    var allowed = ['recovery-available', 'window-maximized-changed', 'check-unsaved-before-close', 'open-file-from-argv', 'checking-for-update', 'update-available', 'update-not-available', 'update-cancelled', 'update-installing', 'update-unsupported', 'update-download-progress', 'update-downloaded', 'update-error', 'mcp-invoke', 'smart-search-crashed', 'link-deliver', 'open-media-from-argv'];
    if (allowed.indexOf(channel) !== -1) {
      ipcRenderer.on(channel, function(event, data) { fn(data); });
    }
  },

  off: function(channel) {
    /* Same allowlist as on() above — keeps this from ever being usable
       to strip listeners off a channel it was never allowed to
       subscribe to in the first place. Not currently exploited anywhere
       (nothing in the renderer calls off() with an arbitrary channel),
       just closing the gap between the two. */
    var allowed = ['recovery-available', 'window-maximized-changed', 'check-unsaved-before-close', 'open-file-from-argv', 'checking-for-update', 'update-available', 'update-not-available', 'update-cancelled', 'update-installing', 'update-unsupported', 'update-download-progress', 'update-downloaded', 'update-error', 'mcp-invoke', 'smart-search-crashed', 'link-deliver', 'open-media-from-argv'];
    if (allowed.indexOf(channel) !== -1) {
      ipcRenderer.removeAllListeners(channel);
    }
  }

});
