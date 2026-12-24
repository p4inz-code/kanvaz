/* sidepanel.js — left side panel orchestrator (v7.x redesign)
 *
 * Replaces the old top board-tab strip and the floating Settings
 * popover with one unified panel: an always-visible icon rail
 * (Boards / Properties / Settings) plus a content pane that opens and
 * closes with the S key (or clicking a rail icon). See
 * docs/SIDE_PANEL_PLAN.md for the full architecture writeup.
 *
 * This module owns only the SHELL (rail active-state, open/closed
 * state, persistence, section dispatch) — each section's actual
 * content is rendered by the module that already owns that data:
 * boards.js (Boards), properties.js (Properties), ui.js (Settings).
 */

var KanvazSidePanel = (function() {

  var SECTIONS = ['boards', 'properties', 'layers', 'tasks', 'settings'];

  var railEl     = null;
  var contentEl  = null;
  var isOpenFlag = false;
  var currentSection = 'boards';
  /* Bug fix: refreshPersistedState() (below) fires asynchronously once
     settings.json's real contents finish loading over IPC, a real
     round trip, not instant — and until this session, it unconditionally
     overwrote isOpenFlag/currentSection with whatever was on disk from
     the LAST session, even if the user (or code — e.g. Properties.open())
     had already opened a DIFFERENT section in the meantime. That
     produced a genuine double-render race: showSection('properties')
     runs and renders once, then this async callback stomps back over
     it, re-rendering a SECOND time from what could be stale disk state
     — two renderInto() calls for one open() call, live-observed via
     instrumented tracing while investigating "properties panel content
     doesn't match what I just did." Once the user (or app code) has
     driven the panel at all, the disk-persisted snapshot is stale by
     definition and must never overwrite live state again. */
  var userInteracted = false;

  /* ── Persistence ── (same settings.json path every other preference
     in this app uses, see ui.js's SETTINGS_DEFAULTS comment on why
     this isn't localStorage) */

  function loadPersistedState() {
    if (typeof KanvazUI_Extended === 'undefined') return;
    var s = KanvazUI_Extended.getSettings();
    if (!s) return;
    /* Direct feedback: "why is there no need to open it on launch" — the
       panel used to restore whatever open/closed state the LAST session
       ended in, so if you quit with it open (which most work sessions
       do, since you're usually looking at Properties/Tasks/etc. right
       up until you close the app), every next launch opened straight
       into it. Boot always starts closed now, on purpose — only
       currentSection is still restored, so if/when the user does open
       it, it's showing whichever section they were last in, just not
       auto-opened. */
    if (SECTIONS.indexOf(s.sidePanelSection) !== -1) currentSection = s.sidePanelSection;
  }

  /* Called from ui.js's applySettings() once the REAL settings.json
     contents have loaded (init() below runs before that async read
     resolves, so its own loadPersistedState() call only ever sees
     defaults) — re-syncs the rail/content DOM to whatever was actually
     persisted last session, without re-running the one-time rail
     button wiring in init(). A no-op past the very first settings load
     since isOpenFlag/currentSection won't have drifted from what's on
     disk in between (nothing else writes settings.json's copy of these
     two keys except this module itself). */
  function refreshPersistedState() {
    if (!railEl || !contentEl) return; /* init() hasn't run yet */
    /* See userInteracted's own comment above — once anything has driven
       the panel live, applying a stale disk snapshot on top of it is
       always wrong, never a legitimate sync. */
    if (userInteracted) return;
    loadPersistedState();
    updateRailActiveState();
    updateContentVisibility();
    if (isOpenFlag) renderCurrentSection();
  }

  function persistState() {
    if (typeof KanvazUI_Extended === 'undefined') return;
    var s = KanvazUI_Extended.getSettings();
    if (!s) return;
    s.sidePanelOpen = isOpenFlag;
    s.sidePanelSection = currentSection;
    /* Perf fix — debounced, apply-free write (see schedulePersist's own
       comment in ui.js): opening/closing the panel used to trigger a
       full settings.json write + a whole unrelated re-apply pass on
       every single toggle, which is what read as "a lil lag." */
    if (KanvazUI_Extended.schedulePersist) KanvazUI_Extended.schedulePersist();
    else if (KanvazUI_Extended.saveSettings) KanvazUI_Extended.saveSettings();
  }

  /* ── Rendering ── */

  function updateRailActiveState() {
    if (!railEl) return;
    var btns = railEl.querySelectorAll('.rail-btn[data-section]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', btns[i].dataset.section === currentSection && isOpenFlag);
    }
  }

  /* The vertical tab strip (Card, Layers, Tasks) lives beside the panel, not inside it, so it survives every re-render of the
     panel. It shows for those three sections only. */
  var tabsEl = null;
  var TAB_DEFS = [
    ['Card', 'properties', '<rect x="4" y="3" width="16" height="18"/><path d="M8 8h8M8 12h8M8 16h5"/>'],
    ['Layers', 'layers', '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'],
    ['Tasks', 'tasks', '<path d="M9 11l3 3 8-8"/><path d="M20 12v7H4V5h11"/>']
  ];
  function buildTabs() {
    if (tabsEl || !contentEl || !contentEl.parentNode) return;
    tabsEl = document.createElement('div'); tabsEl.id = 'bp-tabs'; tabsEl.className = 'bp-tabs'; tabsEl.setAttribute('role', 'tablist'); tabsEl.setAttribute('aria-label', 'Panels');
    for (var d = 0; d < TAB_DEFS.length; d++) (function(def) {
      var tb = document.createElement('button'); tb.type = 'button'; tb.className = 'bp-tab'; tb.setAttribute('data-sec', def[1]); tb.setAttribute('role', 'tab'); tb.setAttribute('aria-label', def[0]); tb.title = def[0];
      tb.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + def[2] + '</svg>';
      tb.onclick = function() { if (currentSection !== def[1]) showSection(def[1]); };
      tabsEl.appendChild(tb);
    })(TAB_DEFS[d]);
    contentEl.parentNode.insertBefore(tabsEl, contentEl);
  }
  function syncTabs() {
    buildTabs();
    if (!tabsEl) return;
    var show = isOpenFlag && (currentSection === 'properties' || currentSection === 'layers' || currentSection === 'tasks');
    tabsEl.style.display = show ? '' : 'none';
    var tbs = tabsEl.querySelectorAll('.bp-tab');
    for (var t = 0; t < tbs.length; t++) { var on = tbs[t].getAttribute('data-sec') === currentSection; tbs[t].classList.toggle('on', on); tbs[t].setAttribute('aria-selected', on ? 'true' : 'false'); }
  }

  function updateContentVisibility() {
    if (!contentEl) return;
    contentEl.classList.toggle('collapsed', !isOpenFlag);
    syncTabs();
  }

  /* Tears down whatever the PREVIOUS section left behind that needs
     explicit cleanup before a new one renders into the same container
    , right now just Settings' plugin-list identity guard (see ui.js's
     closeSettingsSection() for why this matters for an in-flight scan). */
  function teardownSection(name) {
    if (name === 'settings' && typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.closeSettingsSection) {
      KanvazUI_Extended.closeSettingsSection();
    }
  }

  function renderCurrentSection() {
    if (!contentEl) return;
    if (currentSection === 'boards') {
      if (typeof KanvazBoards !== 'undefined') KanvazBoards.renderBoardsList(contentEl);
    } else if (currentSection === 'properties') {
      if (typeof KanvazProperties !== 'undefined') KanvazProperties.renderInto(contentEl);
    } else if (currentSection === 'layers') {
      if (typeof KanvazCards !== 'undefined') KanvazCards.renderLayersInto(contentEl);
    } else if (currentSection === 'tasks') {
      if (typeof KanvazTaskTracker !== 'undefined') KanvazTaskTracker.renderInto(contentEl);
    } else if (currentSection === 'settings') {
      if (typeof KanvazUI_Extended !== 'undefined') KanvazUI_Extended.renderSettingsInto(contentEl);
    }
  }

  /* ── Public API ── */

  function showSection(name) {
    if (SECTIONS.indexOf(name) === -1) return;
    /* 9.9.2: Settings is its own window now, not a tab in this panel. */
    if (name === 'settings' && typeof KanvazSettingsWindow !== 'undefined') { KanvazSettingsWindow.open(); return; }
    userInteracted = true;
    var wasOpen = isOpenFlag;
    var prevSection = currentSection;
    isOpenFlag = true;
    currentSection = name;
    if (wasOpen && prevSection !== name) teardownSection(prevSection);
    updateRailActiveState();
    updateContentVisibility();
    renderCurrentSection();
    persistState();
  }

  function close() {
    if (!isOpenFlag) return;
    userInteracted = true;
    teardownSection(currentSection);
    isOpenFlag = false;
    updateRailActiveState();
    updateContentVisibility();
    persistState();
  }

  /* Dedicated toggle semantics for a specific section (what the S key
     and the "Open Settings" command use): closed -> open to that
     section; open on a different section -> switch to it (doesn't
     close); open on THAT section already -> close. Matches how a
     dedicated "Settings" shortcut should behave once Settings is one
     section among several in a shared panel, not a standalone popover
     anymore — pressing S is never a no-op and never surprises you by
     closing a panel you were using for something else. */
  function toggle(section) {
    section = section || currentSection;
    if (section === 'settings' && typeof KanvazSettingsWindow !== 'undefined') { KanvazSettingsWindow.toggle(); return; }
    if (!isOpenFlag) {
      showSection(section);
    } else if (currentSection === section) {
      close();
    } else {
      showSection(section);
    }
  }

  function isSectionOpen(name) {
    return isOpenFlag && currentSection === name;
  }

  /* PageUp/PageDown (shortcuts.js) — steps through SECTIONS in its
     declared order, wrapping around. direction -1 is "up" (toward
     'boards', the top rail icon, e.g. from 'settings' to 'layers'),
     +1 is "down". Only meaningful while the panel is already open (the
     shortcut itself no-ops otherwise, since there's no "current" tab to
     step from without one first being shown). */
  function cycleSection(direction) {
    if (!isOpenFlag) return;
    var idx = SECTIONS.indexOf(currentSection);
    if (idx === -1) idx = 0;
    idx = (idx + direction + SECTIONS.length) % SECTIONS.length;
    showSection(SECTIONS[idx]);
  }

  function isOpen() { return isOpenFlag; }

  /* Direct feedback: "make icon or profile button show up here [board
     view titlebar]... similar to online apps", #btn-account already
     opens the real profile menu, it just LOOKED like a generic
     three-dot overflow button instead of an actual avatar, unlike the
     Home Screen's own account button (boards.js) which already shows
     the active profile's real photo or initial. Same data, same
     visual language, just filled into this persistent titlebar button
     instead of one rebuilt fresh on every Home Screen render. Called
     once at init (below) and again after anything that can change the
     active profile's name/photo while staying on it (showManageProfilesDialog's
     own rebuild()) — a profile SWITCH goes through relaunchApp(), which
     re-runs this whole init from scratch, so that path needs no
     separate handling here. */
  function syncAccountButtonAvatar(profile) {
    var btn = document.getElementById('btn-account');
    if (!btn) return;
    btn.innerHTML = '';
    var initial = (profile && profile.name) ? profile.name.trim().charAt(0).toUpperCase() : 'K';
    if (profile && profile.avatarDataUrl) {
      var img = document.createElement('img');
      img.src = profile.avatarDataUrl;
      img.alt = '';
      btn.appendChild(img);
    } else {
      btn.textContent = initial;
    }
    btn.title = (profile && profile.name) ? profile.name + ': About, Shortcuts, Profile' : 'About, Shortcuts, Profile';
  }

  /* ── Account corner menu (About/Shortcuts/Profile) ──
     Plain dismiss-on-outside-click popover, same convention every
     other small menu in this app uses. Profile item is a stub until
     the Profiles system (Phase 2) lands — see docs/PROFILES_SYSTEM_PLAN.md. */
  function initAccountMenu() {
    var btn = document.getElementById('btn-account');
    var menu = document.getElementById('account-menu');
    if (!btn || !menu) return;

    /* Real avatar from first paint, not just after the first time the
       menu is opened (the refresh point below, for edits made while
       already running) — without this the button would sit on the
       plain "K" HTML fallback until clicked once. */
    if (typeof KanvazBridge !== 'undefined' && KanvazBridge.getActiveProfile) {
      KanvazBridge.getActiveProfile().then(syncAccountButtonAvatar).catch(function() {});
    }

    function positionMenu() {
      var rect = btn.getBoundingClientRect();
      menu.style.left = Math.max(8, rect.right - 170) + 'px';
      menu.style.top  = (rect.bottom + 6) + 'px';
    }

    function openMenu() {
      positionMenu();
      menu.hidden = false;
      setTimeout(function() {
        document.addEventListener('mousedown', dismissOnOutsideClick);
      }, 0);
    }

    function closeMenu() {
      menu.hidden = true;
      document.removeEventListener('mousedown', dismissOnOutsideClick);
    }

    function dismissOnOutsideClick(e) {
      if (!menu.contains(e.target) && e.target !== btn) closeMenu();
    }

    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      if (menu.hidden) openMenu(); else closeMenu();
    });

    var aboutItem = document.getElementById('account-menu-about');
    if (aboutItem) {
      aboutItem.addEventListener('click', function() {
        closeMenu();
        if (typeof KanvazUI_Extended !== 'undefined') KanvazUI_Extended.showAbout();
      });
    }

    var shortcutsItem = document.getElementById('account-menu-shortcuts');
    if (shortcutsItem) {
      shortcutsItem.addEventListener('click', function() {
        closeMenu();
        if (typeof KanvazUI_Extended !== 'undefined') KanvazUI_Extended.showShortcuts();
      });
    }

    /* Direct feedback: "how will user go back to home screen add a
       option too", the Home Screen only ever showed automatically on
       launch before this; manual=true bypasses the hasStartupFile/
       openOnStartup gates that only make sense for the automatic
       on-launch case. */
    var homeItem = document.getElementById('account-menu-home');
    if (homeItem) {
      homeItem.addEventListener('click', function() {
        closeMenu();
        if (typeof KanvazBoards !== 'undefined' && KanvazBoards.toggleHomeScreen) KanvazBoards.toggleHomeScreen();
      });
    }

    /* Phase 2 — offline profiles (docs/PROFILES_SYSTEM_PLAN.md). Label
       refreshes every time the menu opens rather than once at init(),
       since the active profile can change without a page reload (a
       rename doesn't relaunch, only a switch does). */
    var profileLabel = document.getElementById('account-menu-profile-label');
    if (profileLabel && typeof KanvazBridge !== 'undefined' && KanvazBridge.getActiveProfile) {
      /* Reassigning the openMenu binding here is enough — the click
         handler above closes over the variable, not its value at
         registration time, so it always calls whichever function
         openMenu currently refers to. */
      var origOpenMenu = openMenu;
      openMenu = function() {
        origOpenMenu();
        KanvazBridge.getActiveProfile().then(function(p) {
          profileLabel.textContent = p && p.name ? p.name : 'Profile';
          /* Same self-healing refresh as the label above, and for the
             identical reason: a rename or new avatar photo doesn't
             relaunch the app, so this is the natural place to pick up
             either without a dedicated event for it. */
          syncAccountButtonAvatar(p);
        }).catch(function() { /* leave the last-known avatar/label showing */ });
      };
    }

    var profilesItem = document.getElementById('account-menu-profiles');
    if (profilesItem) {
      profilesItem.addEventListener('click', function() {
        closeMenu();
        showManageProfilesDialog();
      });
    }
  }

  /* ── Manage Profiles dialog ──
     Plain centered overlay, same visual convention as boards.js's
     showStartupScreen() (fixed inset, blurred backdrop, one card).
     Rebuilds its own list on every mutation (create/rename/delete)
     instead of trying to patch individual rows — this dialog is only
     ever open for a few seconds at a time, so simplicity wins over
     incremental DOM diffing here. */
  /* A small PIN box in our own style. cb(pin, fail, done) runs with the digits. */
  function askPin(title, hint, cb, opts) {
    var old = document.getElementById('pin-box'); if (old && old.parentNode) old.parentNode.removeChild(old);
    var ov = document.createElement('div'); ov.id = 'pin-box'; ov.className = 'pin-overlay';
    var box = document.createElement('div'); box.className = 'pin-box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title);
    var h = document.createElement('h3'); h.textContent = title; box.appendChild(h);
    if (hint) { var p = document.createElement('p'); p.textContent = hint; box.appendChild(p); }
    var inp = document.createElement('input'); inp.type = 'password'; inp.inputMode = 'numeric'; inp.maxLength = 8; inp.autocomplete = 'off'; inp.setAttribute('aria-label', 'PIN'); inp.className = 'pin-input';
    box.appendChild(inp);
    var err = document.createElement('div'); err.className = 'pin-err'; err.setAttribute('role', 'alert'); box.appendChild(err);
    var row = document.createElement('div'); row.className = 'pin-row';
    var ok = document.createElement('button'); ok.type = 'button'; ok.className = 'profiles-dialog-btn primary'; ok.textContent = (opts && opts.ok) || 'Unlock';
    row.appendChild(ok);
    if (!opts || !opts.noCancel) {
      var cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'profiles-dialog-btn'; cancel.textContent = 'Cancel';
      cancel.onclick = function() { if (ov.parentNode) ov.parentNode.removeChild(ov); };
      row.appendChild(cancel);
    }
    box.appendChild(row); ov.appendChild(box); document.body.appendChild(ov);
    function go() {
      var v = inp.value.replace(/\D/g, '');
      if (v.length < 4) { err.textContent = 'A PIN is 4 to 8 digits.'; return; }
      err.textContent = '';
      cb(v, function(msg) { err.textContent = msg || ''; inp.value = ''; inp.focus(); }, function() { if (ov.parentNode) ov.parentNode.removeChild(ov); });
    }
    ok.onclick = go;
    inp.addEventListener('keydown', function(e) { if (e.key === 'Enter') go(); else if (e.key === 'Escape' && (!opts || !opts.noCancel)) { if (ov.parentNode) ov.parentNode.removeChild(ov); } });
    setTimeout(function() { inp.focus(); }, 0);
  }

  /* When the active profile has a PIN and was not unlocked in this run, the boards stay behind a lock screen. */
  function checkProfileLock() {
    if (typeof KanvazBridge === 'undefined' || !KanvazBridge.profileLockStatus) return;
    KanvazBridge.profileLockStatus().then(function(st) {
      if (!st || !st.locked) return;
      askPin('Unlock ' + (st.name || 'this profile'), 'This profile has a PIN. It keeps a shared screen private. It does not protect the files on this computer.', function(pin, fail, done) {
        KanvazBridge.unlockProfile(pin).then(function(r) { if (r && r.ok) done(); else fail((r && r.error) || 'That PIN is not right.'); });
      }, { noCancel: true });
      var ov = document.getElementById('pin-box'); if (ov) ov.classList.add('lock');
    }).catch(function() {});
  }

  function showManageProfilesDialog() {
    if (typeof KanvazBridge === 'undefined' || !KanvazBridge.listProfiles) return;

    var existing = document.getElementById('profiles-dialog');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    var overlay = document.createElement('div');
    overlay.id = 'profiles-dialog';
    overlay.className = 'profiles-dialog-overlay';

    var panel = document.createElement('div');
    panel.className = 'profiles-dialog-panel';

    var title = document.createElement('div');
    title.className = 'profiles-dialog-title';
    title.textContent = 'Manage Profiles';
    panel.appendChild(title);

    var note = document.createElement('div');
    note.className = 'profiles-dialog-note';
    note.textContent = 'Offline, on this device only, no login, not a security boundary between people sharing this computer.';
    panel.appendChild(note);

    var list = document.createElement('div');
    list.className = 'profiles-dialog-list';
    panel.appendChild(list);

    function rebuild() {
      Promise.all([KanvazBridge.listProfiles(), KanvazBridge.getActiveProfile()]).then(function(r) {
        renderList(r[0] || [], r[1] || null);
      });
    }

    function switchTo(id, name) {
      if (typeof KanvazBoards !== 'undefined' && KanvazBoards.confirmDiscardIfDirty) {
        KanvazBoards.confirmDiscardIfDirty(function() { doSwitch(id, undefined, name); });
      } else {
        doSwitch(id, undefined, name);
      }
    }

    function doSwitch(id, pin, name) {
      KanvazBridge.switchProfile(id, pin).then(function(res) {
        if (res && res.ok) {
          /* No restart: the window reloads with the new profile's settings, boards list, plugins and look. */
          if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Switching profile. Plugins reload.');
          setTimeout(function() { KanvazBridge.reloadForProfile(); }, 250);
        } else if (res && res.needsPin) {
          askPin('PIN for ' + (name || 'this profile'), '', function(p, fail, done) {
            KanvazBridge.switchProfile(id, p).then(function(r2) {
              if (r2 && r2.ok) { done(); if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Switching profile. Plugins reload.'); setTimeout(function() { KanvazBridge.reloadForProfile(); }, 250); }
              else fail((r2 && r2.error) || 'That PIN is not right.');
            });
          }, { ok: 'Switch' });
        } else if (typeof KanvazUI !== 'undefined') {
          KanvazUI.toast((res && res.error) || 'Could not switch profile', 'error');
        }
      });
    }

    /* Downscales a picked image to a small square avatar entirely in
       the renderer (an <img> + <canvas>) before it ever reaches the IPC
       call, keeps manifest.json's inline avatarDataUrl small regardless
       of how large the source photo was, with no new main-process image
       processing or dependency. */
    function pickAndSetAvatar(profileId, onDone) {
      KanvazBridge.openMediaDialog().then(function(filePath) {
        if (!filePath) { onDone(); return; }
        KanvazBridge.loadMedia(filePath).then(function(res) {
          if (!res || !res.ok || !res.dataUrl || res.dataUrl.indexOf('image/') === -1) {
            if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Could not load that image', 'error');
            onDone();
            return;
          }
          var img = new Image();
          img.onload = function() {
            var SIZE = 96;
            var canvas = document.createElement('canvas');
            canvas.width = SIZE;
            canvas.height = SIZE;
            var ctx = canvas.getContext('2d');
            var side = Math.min(img.width, img.height);
            var sx = (img.width - side) / 2;
            var sy = (img.height - side) / 2;
            ctx.drawImage(img, sx, sy, side, side, 0, 0, SIZE, SIZE);
            var small = canvas.toDataURL('image/png');
            /* Bug fix: "tried to save profile pic, didn't save even after
               pressing save", this call had no .catch() and never
               checked res.ok, so an IPC rejection or a {ok:false} from
               the main-process write (e.g. manifest.json locked/
               unwritable) failed completely silently: onDone() still
               ran, the edit form still closed via rebuild(), and nothing
               told the user it hadn't actually persisted. Also nothing
               confirmed SUCCESS either, so a working save and a silently
               failed one looked identical. */
            KanvazBridge.setProfileAvatar(profileId, small).then(function(res2) {
              if (!res2 || !res2.ok) {
                if (typeof KanvazUI !== 'undefined') KanvazUI.toast((res2 && res2.error) || 'Could not save profile picture', 'error');
              } else if (typeof KanvazUI !== 'undefined') {
                KanvazUI.toast('Profile picture saved');
              }
              onDone();
            }).catch(function(e) {
              if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Could not save profile picture: ' + e.message, 'error');
              onDone();
            });
          };
          img.onerror = function() {
            if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Could not load that image', 'error');
            onDone();
          };
          img.src = res.dataUrl;
        }).catch(function(e) {
          if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Could not load that image: ' + e.message, 'error');
          onDone();
        });
      }).catch(function(e) {
        if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Could not open file picker: ' + e.message, 'error');
        onDone();
      });
    }

    function buildAvatarEl(p) {
      var av = document.createElement('div');
      av.className = 'profiles-dialog-avatar';
      if (p.avatarDataUrl) {
        var img = document.createElement('img');
        img.src = p.avatarDataUrl;
        av.appendChild(img);
      } else {
        av.textContent = (p.name || '?').trim().charAt(0).toUpperCase();
        if (p.colour) { av.style.background = p.colour; av.style.color = '#0e0e10'; }
      }
      return av;
    }

    function renderList(profiles, active) {
      list.innerHTML = '';
      for (var i = 0; i < profiles.length; i++) {
        (function(p) {
          var isActive = active && active.id === p.id;
          var row = document.createElement('div');
          row.className = 'profiles-dialog-row' + (isActive ? ' active' : '');

          var main = document.createElement('div');
          main.className = 'profiles-dialog-row-main';
          main.appendChild(buildAvatarEl(p));

          var textCol = document.createElement('div');
          textCol.className = 'profiles-dialog-text-col';
          var nameEl = document.createElement('div');
          nameEl.className = 'profiles-dialog-name';
          nameEl.textContent = p.name + (isActive ? ' (current)' : '');
          if (p.guest) {
            var badge = document.createElement('span');
            badge.className = 'profiles-dialog-badge';
            badge.textContent = 'Guest';
            nameEl.appendChild(badge);
          }
          if (p.hasPin) {
            var lockBadge = document.createElement('span');
            lockBadge.className = 'profiles-dialog-badge';
            lockBadge.textContent = 'PIN';
            nameEl.appendChild(lockBadge);
          }
          textCol.appendChild(nameEl);
          if (p.description) {
            var descEl = document.createElement('div');
            descEl.className = 'profiles-dialog-desc';
            descEl.textContent = p.description;
            textCol.appendChild(descEl);
          }
          main.appendChild(textCol);
          row.appendChild(main);

          var actions = document.createElement('div');
          actions.className = 'profiles-dialog-actions';

          if (!isActive) {
            var switchBtn = document.createElement('button');
            switchBtn.className = 'profiles-dialog-btn';
            switchBtn.textContent = 'Switch';
            switchBtn.onclick = function() { switchTo(p.id, p.name); };
            actions.appendChild(switchBtn);
          }

          var editBtn = document.createElement('button');
          editBtn.className = 'profiles-dialog-btn';
          editBtn.textContent = 'Edit';
          editBtn.onclick = function() { renderEditForm(p); };
          actions.appendChild(editBtn);

          var exportBtn = document.createElement('button');
          exportBtn.className = 'profiles-dialog-btn';
          exportBtn.textContent = 'Export';
          exportBtn.title = 'Save this profile as a portable .kanvazprofile file';
          exportBtn.onclick = function() {
            exportBtn.disabled = true;
            KanvazBridge.exportProfile(p.id).then(function(res) {
              exportBtn.disabled = false;
              if (!res || res.cancelled) return;
              if (!res.ok) {
                if (typeof KanvazUI !== 'undefined') KanvazUI.toast(res.error || 'Could not export profile', 'error');
                return;
              }
              if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Exported "' + p.name + '"');
            }).catch(function(e) {
              exportBtn.disabled = false;
              if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Could not export profile: ' + e.message, 'error');
            });
          };
          actions.appendChild(exportBtn);

          if (!isActive && profiles.length > 1) {
            var deleteBtn = document.createElement('button');
            deleteBtn.className = 'profiles-dialog-btn danger';
            deleteBtn.textContent = 'Delete';
            deleteBtn.onclick = function() {
              if (typeof KanvazUI !== 'undefined' && KanvazUI.showDialog) {
                KanvazUI.showDialog(
                  'Delete profile',
                  'Delete "' + p.name + '"? Its settings, recent-boards list, and recovery cache are removed, this does not touch any .kanvaz board file.',
                  [
                    { label: 'Delete', cls: 'danger', action: function() {
                      KanvazBridge.deleteProfile(p.id).then(function(res) {
                        if (!res || !res.ok) {
                          KanvazUI.toast((res && res.error) || 'Could not delete', 'error');
                          return;
                        }
                        rebuild();
                      });
                    } },
                    /* Missed in the v8.6.0 dialog-safety sweep (that pass
                       only grepped boards.js/cards.js/map-view.js/ui.js) —
                       Cancel marked primary so Enter defaults to the safe
                       choice here too, not "Delete." */
                    { label: 'Cancel', cls: 'primary', action: function() {} }
                  ]
                );
              }
            };
            actions.appendChild(deleteBtn);
          }

          row.appendChild(actions);
          list.appendChild(row);

          /* Inline edit form — replaces this row's action buttons with
             name/description fields + a photo picker, swapped back to
             the plain row on Save/Cancel via rebuild(). Kept as a
             sibling row rather than a separate dialog so it stays
             inside the same overlay/scroll context. */
          function renderEditForm() {
            var formRow = document.createElement('div');
            formRow.className = 'profiles-dialog-row profiles-dialog-edit-row';

            var nameInput = document.createElement('input');
            nameInput.type = 'text';
            nameInput.className = 'profiles-dialog-input';
            nameInput.value = p.name;
            nameInput.placeholder = 'Name';

            var descInput = document.createElement('input');
            descInput.type = 'text';
            descInput.className = 'profiles-dialog-input';
            descInput.value = p.description || '';
            descInput.placeholder = 'Description (optional)';

            var photoBtn = document.createElement('button');
            photoBtn.className = 'profiles-dialog-btn';
            photoBtn.textContent = 'Change Photo…';
            photoBtn.onclick = function() {
              photoBtn.disabled = true;
              pickAndSetAvatar(p.id, function() {
                photoBtn.disabled = false;
                rebuild();
              });
            };

            var saveBtn = document.createElement('button');
            saveBtn.className = 'profiles-dialog-btn primary';
            saveBtn.textContent = 'Save';
            saveBtn.onclick = function() {
              KanvazBridge.updateProfile(p.id, { name: nameInput.value, description: descInput.value }).then(function(res) {
                if (!res || !res.ok) {
                  if (typeof KanvazUI !== 'undefined') KanvazUI.toast((res && res.error) || 'Could not save', 'error');
                  return;
                }
                rebuild();
              });
            };

            var cancelBtn = document.createElement('button');
            cancelBtn.className = 'profiles-dialog-btn';
            cancelBtn.textContent = 'Cancel';
            cancelBtn.onclick = function() { rebuild(); };

            formRow.appendChild(nameInput);
            formRow.appendChild(descInput);
            /* Colour of the initial when there is no photo. */
            var colRow = document.createElement('div'); colRow.className = 'profiles-colours'; colRow.setAttribute('role', 'group'); colRow.setAttribute('aria-label', 'Profile colour');
            var palette = ['#9d7fff', '#4aa3ff', '#5ed3a0', '#e0a82e', '#f0505a', '#ff7ab6', '#3ad0d0', '#ff8a5b'];
            for (var pc = 0; pc < palette.length; pc++) (function(hex) {
              var sw = document.createElement('button'); sw.type = 'button'; sw.className = 'profiles-colour' + (p.colour === hex ? ' on' : ''); sw.style.background = hex; sw.setAttribute('aria-label', 'Colour ' + hex); sw.setAttribute('aria-pressed', String(p.colour === hex));
              sw.onclick = function() { KanvazBridge.updateProfile(p.id, { colour: hex }).then(function() { rebuild(); }); };
              colRow.appendChild(sw);
            })(palette[pc]);
            formRow.appendChild(colRow);
            /* Optional PIN. Off by default. */
            var pinRow = document.createElement('div'); pinRow.className = 'profiles-pin';
            var pinTxt = document.createElement('span'); pinTxt.textContent = p.hasPin ? 'PIN lock is on.' : 'PIN lock is off. A PIN keeps a shared screen private. It does not protect the files on this computer.';
            var pinBtn = document.createElement('button'); pinBtn.type = 'button'; pinBtn.className = 'profiles-dialog-btn'; pinBtn.textContent = p.hasPin ? 'Remove PIN' : 'Set a PIN';
            pinBtn.onclick = function() {
              if (p.hasPin) {
                askPin('Remove the PIN', 'Enter the current PIN.', function(pin, fail, done) { KanvazBridge.setProfilePin(p.id, null, pin).then(function(r) { if (r && r.ok) { done(); rebuild(); } else fail((r && r.error) || 'That PIN is not right.'); }); }, { ok: 'Remove' });
              } else {
                askPin('Set a PIN', 'Choose 4 to 8 digits.', function(pin, fail, done) { KanvazBridge.setProfilePin(p.id, pin).then(function(r) { if (r && r.ok) { done(); rebuild(); } else fail((r && r.error) || 'Could not set the PIN.'); }); }, { ok: 'Set PIN' });
              }
            };
            pinRow.appendChild(pinTxt); pinRow.appendChild(pinBtn);
            formRow.appendChild(pinRow);
            var formActions = document.createElement('div');
            formActions.className = 'profiles-dialog-actions';
            formActions.appendChild(photoBtn);
            formActions.appendChild(saveBtn);
            formActions.appendChild(cancelBtn);
            formRow.appendChild(formActions);

            row.parentNode.replaceChild(formRow, row);
          }
        })(profiles[i]);
      }
    }

    var createRow = document.createElement('div');
    createRow.className = 'profiles-dialog-create';
    var createInput = document.createElement('input');
    createInput.type = 'text';
    createInput.placeholder = 'New profile name';
    createInput.className = 'profiles-dialog-input';
    var createBtn = document.createElement('button');
    createBtn.className = 'profiles-dialog-btn primary';
    createBtn.textContent = '+ New Profile';
    createBtn.onclick = function() {
      var name = createInput.value.trim();
      if (!name) return;
      KanvazBridge.createProfile(name).then(function() {
        createInput.value = '';
        rebuild();
      });
    };
    createInput.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') createBtn.click();
      e.stopPropagation();
    });
    createRow.appendChild(createInput);
    createRow.appendChild(createBtn);
    panel.appendChild(createRow);

    /* Quick "Add Guest Profile" — a profile named "Guest" (de-duplicated
       if one already exists) tagged guest:true purely for the badge
       shown above; it persists like any other profile (see the
       createProfileEntry comment on why this isn't an ephemeral/
       auto-wipe mode). Skips the name-typing step for the common
       "someone else wants to use Kanvaz for five minutes" case. */
    var guestBtn = document.createElement('button');
    guestBtn.className = 'profiles-dialog-btn';
    guestBtn.style.cssText = 'width:100%;margin-bottom:12px;';
    guestBtn.textContent = '+ Add Guest Profile';
    guestBtn.onclick = function() {
      KanvazBridge.listProfiles().then(function(profiles) {
        var n = 1;
        var base = 'Guest';
        var taken = {};
        var pl = profiles || [];
        for (var j = 0; j < pl.length; j++) { taken[pl[j].name] = true; }
        var name = base;
        while (taken[name]) { n++; name = base + ' ' + n; }
        KanvazBridge.createProfile(name, { guest: true }).then(function() { rebuild(); });
      });
    };
    panel.insertBefore(guestBtn, createRow);

    /* Import Profile — the offline answer to "sync" (docs/
       PROFILES_SYSTEM_PLAN.md): a .kanvazprofile file exported from any
       Kanvaz install (this one or another machine) becomes a brand new
       local profile here, never overwriting an existing one. */
    var importBtn = document.createElement('button');
    importBtn.className = 'profiles-dialog-btn';
    importBtn.style.cssText = 'width:100%;margin-bottom:12px;';
    importBtn.textContent = 'Import Profile…';
    importBtn.onclick = function() {
      importBtn.disabled = true;
      KanvazBridge.importProfile().then(function(res) {
        importBtn.disabled = false;
        if (!res) return;
        if (res.cancelled) return;
        if (!res.ok) {
          if (typeof KanvazUI !== 'undefined') KanvazUI.toast(res.error || 'Could not import profile', 'error');
          return;
        }
        if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Imported "' + res.name + '" as a new profile');
        rebuild();
      }).catch(function(e) {
        importBtn.disabled = false;
        if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Could not import profile: ' + e.message, 'error');
      });
    };
    panel.insertBefore(importBtn, createRow);

    var closeBtn = document.createElement('button');
    closeBtn.className = 'profiles-dialog-close';
    closeBtn.textContent = 'Close';
    closeBtn.onclick = function() { overlay.parentNode.removeChild(overlay); };
    panel.appendChild(closeBtn);

    overlay.appendChild(panel);
    overlay.addEventListener('mousedown', function(e) {
      if (e.target === overlay) overlay.parentNode.removeChild(overlay);
    });
    document.body.appendChild(overlay);

    rebuild();
  }

  /* ── Init ── */

  function init() {
    railEl    = document.getElementById('side-panel-rail');
    contentEl = document.getElementById('side-panel-content');
    if (!railEl || !contentEl) return;

    loadPersistedState();
    setTimeout(checkProfileLock, 0);

    var btns = railEl.querySelectorAll('.rail-btn[data-section]');
    for (var i = 0; i < btns.length; i++) {
      (function(btn) {
        btn.addEventListener('click', function() {
          var section = btn.dataset.section;
          /* Clicking the rail icon for the section that's ALREADY open
             closes the panel (same toggle feel as pressing S again);
             clicking a different section's icon switches to it without
             closing, matches how VS Code's own activity bar behaves. */
          if (isOpenFlag && currentSection === section) {
            close();
          } else {
            showSection(section);
          }
        });
      })(btns[i]);
    }

    /* Export is an action, not a panel section, so it has no data-section (issue 78). */
    var exportBtn = document.getElementById('rail-export');
    if (exportBtn) exportBtn.addEventListener('click', function() { KanvazExportWindow.open(); });

    updateRailActiveState();
    updateContentVisibility();
    if (isOpenFlag) renderCurrentSection();

    initAccountMenu();
  }

  return {
    init:                 init,
    showSection:          showSection,
    close:                close,
    toggle:               toggle,
    isOpen:               isOpen,
    isSectionOpen:        isSectionOpen,
    cycleSection:         cycleSection,
    refreshPersistedState: refreshPersistedState,
    /* Exported so the Start Screen (boards.js) can open the exact same
       Manage Profiles dialog the account menu uses, rather than a
       second copy of the same switch/edit/delete UI. */
    showManageProfilesDialog: showManageProfilesDialog
  };

})();

if (typeof window !== 'undefined') { window.KanvazSidePanel = KanvazSidePanel; }
