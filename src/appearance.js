/* appearance.js (9.9.2) — turns the personalisation settings into what you see, live.
   Accent colour, density, text size, fonts (system or imported), and a picture, GIF or video behind the panels.
   Everything here reads the settings object and re-applies on every change, so a slider moves the app while it
   is being dragged. The canvas and the cards are never tinted by any of it. */

var KanvazAppearance = (function() {

  var root = document.documentElement;
  var loadedFonts = {};         /* family -> true, for fonts added with the FontFace API */
  var wallUrl = '';             /* the current blob: URL of the background, revoked when it changes */
  var wallKey = '';             /* file + mode the wall was built for */
  var readability = { raised: false, tint: 0, note: '' };
  var DEFAULT_ACCENT_NOTE = 'Follows the theme';

  /* ---------- small colour helpers ---------- */
  function hexToRgb(h) {
    var m = /^#?([0-9a-f]{6})$/i.exec(h || '');
    if (!m) return null;
    var n = parseInt(m[1], 16);
    return { r: n >> 16, g: (n >> 8) & 255, b: n & 255 };
  }
  function lin(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function lum(c) { return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b); }
  function contrast(a, b) { var x = lum(a), y = lum(b), hi = Math.max(x, y), lo = Math.min(x, y); return (hi + 0.05) / (lo + 0.05); }
  function mix(a, b, t) { return { r: a.r * (1 - t) + b.r * t, g: a.g * (1 - t) + b.g * t, b: a.b * (1 - t) + b.b * t }; }
  function shade(c, f) { return { r: Math.round(c.r * f), g: Math.round(c.g * f), b: Math.round(c.b * f) }; }
  function cssVar(name) { return getComputedStyle(root).getPropertyValue(name).trim(); }

  /* ---------- accent ---------- */
  function applyAccent(s) {
    var c = s.highContrast ? null : hexToRgb(s.accentColor);   /* high contrast brings its own accent */
    var names = ['--color-accent', '--color-accent-rgb', '--color-accent-dim', '--color-accent-bg'];
    if (!c) { for (var i = 0; i < names.length; i++) root.style.removeProperty(names[i]); return; }
    root.style.setProperty('--color-accent', '#' + [c.r, c.g, c.b].map(function(v) { return ('0' + v.toString(16)).slice(-2); }).join(''));
    root.style.setProperty('--color-accent-rgb', c.r + ', ' + c.g + ', ' + c.b);
    var d = shade(c, 0.82);
    root.style.setProperty('--color-accent-dim', 'rgb(' + d.r + ', ' + d.g + ', ' + d.b + ')');
    root.style.setProperty('--color-accent-bg', 'rgba(' + c.r + ', ' + c.g + ', ' + c.b + ', 0.14)');
  }

  /* ---------- density and text size ---------- */
  function applyContrast(s) { if (s.highContrast) root.setAttribute('data-contrast', 'high'); else root.removeAttribute('data-contrast'); }
  function applyDensity(s) { document.body.setAttribute('data-density', s.density === 'compact' ? 'compact' : (s.density === 'large' ? 'large' : 'comfortable')); }

  function clampSize(v) { v = Number(v); if (!isFinite(v)) v = 100; return Math.max(80, Math.min(200, Math.round(v / 5) * 5)); }
  function applyTextSize(s) {
    var pct = clampSize(s.textSize);
    root.style.setProperty('--ui-scale', String(pct / 100));
    document.body.setAttribute('data-ui-scaled', pct === 100 ? 'no' : 'yes');
    /* The title bar height is a variable, so it scales with the text. Everything else scales with CSS zoom on
       its container (see main.css, "Text size"). */
    if (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.drawGrid) setTimeout(KanvazCanvas.drawGrid, 30);
  }

  /* ---------- fonts ---------- */
  function quote(f) { return '"' + String(f).replace(/["\\]/g, '') + '"'; }
  function stack(family, fallback) { return family ? quote(family) + ', ' + fallback : ''; }

  function applyFonts(s) {
    var ui = s.uiFont, card = s.cardFont, mono = s.monoFont;
    if (ui) root.style.setProperty('--font-ui', stack(ui, "system-ui, 'Segoe UI', Arial, sans-serif")); else root.style.removeProperty('--font-ui');
    if (mono) root.style.setProperty('--font-mono', stack(mono, "Consolas, 'Courier New', monospace")); else root.style.removeProperty('--font-mono');
    if (card) root.style.setProperty('--font-card', stack(card, 'var(--font-ui)')); else root.style.removeProperty('--font-card');
    loadImportedFonts(s.customFonts);
  }

  function loadImportedFonts(list) {
    if (!Array.isArray(list) || typeof FontFace === 'undefined' || typeof KanvazBridge === 'undefined' || !KanvazBridge.appearanceRead) return;
    for (var li = 0; li < list.length; li++) (function(f) {
      if (!f || !f.family || !f.file || loadedFonts[f.file]) return;
      loadedFonts[f.file] = 'loading';
      KanvazBridge.appearanceRead('font', f.file).then(function(r) {
        if (!r || !r.ok) { delete loadedFonts[f.file]; return; }
        var face = new FontFace(f.family, r.bytes.buffer ? r.bytes.buffer.slice(r.bytes.byteOffset, r.bytes.byteOffset + r.bytes.byteLength) : r.bytes);
        return face.load().then(function(l) { document.fonts.add(l); loadedFonts[f.file] = true; fire(); });
      }).catch(function() { delete loadedFonts[f.file]; });
    })(list[li]);
  }

  /* Every installed font the person can pick. queryLocalFonts needs a permission the app may refuse, so there is a
     plain list to fall back on. */
  var FALLBACK_FONTS = ['Segoe UI', 'Segoe UI Variable', 'Arial', 'Helvetica Neue', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Cambria', 'Calibri', 'Candara', 'Consolas', 'Cascadia Mono', 'Courier New', 'Lucida Console', 'Palatino Linotype', 'Inter', 'Roboto', 'Open Sans', 'SF Pro Text', 'Menlo', 'Monaco', 'Ubuntu', 'Noto Sans', 'DejaVu Sans'];
  var fontListPromise = null;
  function listFonts() {
    if (fontListPromise) return fontListPromise;
    fontListPromise = (function() {
      if (typeof window.queryLocalFonts === 'function') {
        return window.queryLocalFonts().then(function(all) {
          var seen = {}, out = [];
          for (var fi = 0; fi < all.length; fi++) { if (!seen[all[fi].family]) { seen[all[fi].family] = 1; out.push(all[fi].family); } }
          out.sort(function(a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : 1; });
          return out.length ? out : checkList();
        }).catch(function() { return checkList(); });
      }
      return Promise.resolve(checkList());
    })();
    return fontListPromise;
  }
  function checkList() {
    var out = [];
    for (var ci = 0; ci < FALLBACK_FONTS.length; ci++) { try { if (document.fonts.check('12px ' + quote(FALLBACK_FONTS[ci]))) out.push(FALLBACK_FONTS[ci]); } catch (e) { out.push(FALLBACK_FONTS[ci]); } }
    return out.length ? out : FALLBACK_FONTS.slice();
  }

  /* ---------- panel background ---------- */
  function bg(s) {
    var b = s.panelBg || {};
    return {
      mode: (b.mode === 'image' || b.mode === 'video') ? b.mode : 'none', file: b.file || '', ext: b.ext || '',
      fit: ['cover', 'contain', 'tile'].indexOf(b.fit) !== -1 ? b.fit : 'cover',
      posX: isFinite(b.posX) ? b.posX : 50, posY: isFinite(b.posY) ? b.posY : 50,
      dim: isFinite(b.dim) ? Math.max(0, Math.min(80, b.dim)) : 30,
      blur: isFinite(b.blur) ? Math.max(0, Math.min(20, b.blur)) : 0,
      tint: isFinite(b.tint) ? Math.max(0, Math.min(100, b.tint)) : 60,
      still: !!b.still
    };
  }

  function wallEl() {
    var w = document.getElementById('kz-wall');
    if (!w) {
      w = document.createElement('div'); w.id = 'kz-wall'; w.setAttribute('aria-hidden', 'true');
      w.innerHTML = '<div class="kz-wall-media"></div><div class="kz-wall-scrim"></div>';
      document.body.insertBefore(w, document.body.firstChild);
    }
    return w;
  }

  function clearWall() {
    var w = document.getElementById('kz-wall');
    if (w) w.parentNode.removeChild(w);
    if (wallUrl) { try { URL.revokeObjectURL(wallUrl); } catch (e) {} wallUrl = ''; }
    wallKey = '';
    document.body.classList.remove('has-wall');
    readability = { raised: false, tint: 0, note: '' };
  }

  /* The picture is sampled on a tiny canvas. The brightest few percent of pixels decide how much of the panel
     colour has to sit over it for the text to stay readable (4.5 to 1). */
  function measure(imgEl) {
    try {
      var cv = document.createElement('canvas'); cv.width = 48; cv.height = 48;
      var cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(imgEl, 0, 0, 48, 48);
      var d = cx.getImageData(0, 0, 48, 48).data, ls = [];
      for (var i = 0; i < d.length; i += 4) ls.push({ r: d[i], g: d[i + 1], b: d[i + 2] });
      ls.sort(function(a, b) { return lum(a) - lum(b); });
      return { dark: ls[Math.floor(ls.length * 0.05)], bright: ls[Math.floor(ls.length * 0.95)] };
    } catch (e) { return null; }
  }

  function panelRgb() { var c = hexToRgb(cssVar('--color-chrome')) || hexToRgb(cssVar('--color-surface')) || { r: 26, g: 26, b: 34 }; return c; }
  function textRgb() { return hexToRgb(cssVar('--color-text-2')) || hexToRgb(cssVar('--color-text')) || { r: 220, g: 220, b: 232 }; }

  function neededTint(sample, dimFrac) {
    var panel = panelRgb(), text = textRgb(), worst = sample ? [sample.bright, sample.dark] : [{ r: 128, g: 128, b: 128 }];
    for (var t = 0; t <= 100; t += 2) {
      var ok = true;
      for (var k = 0; k < worst.length; k++) {
        var px = mix(worst[k], { r: 0, g: 0, b: 0 }, dimFrac);
        var blended = mix(px, panel, t / 100);
        if (contrast(text, blended) < 4.5) { ok = false; break; }
      }
      if (ok) return t;
    }
    return 100;
  }

  function applyWall(s) {
    var b = bg(s);
    if (b.mode === 'none' || !b.file) { clearWall(); fire(); return; }
    var key = [b.mode, b.file, b.still ? 's' : 'a', s.animationsOn === false ? 'n' : 'y'].join('|');
    var w = wallEl(), media = w.firstChild, scrim = w.lastChild;
    document.body.classList.add('has-wall');
    var vis = function() {
      media.style.filter = b.blur ? 'blur(' + b.blur + 'px)' : '';
      media.style.transform = b.blur ? 'scale(1.06)' : '';
      scrim.style.opacity = String(b.dim / 100);
      var tile = b.fit === 'tile';
      var el = media.firstChild;
      if (el && el.tagName === 'IMG') { el.style.objectFit = tile ? 'none' : b.fit; el.style.objectPosition = b.posX + '% ' + b.posY + '%'; }
      if (el && el.tagName === 'VIDEO') { el.style.objectFit = tile ? 'cover' : b.fit; el.style.objectPosition = b.posX + '% ' + b.posY + '%'; }
      media.style.backgroundImage = tile && el && el.tagName === 'IMG' ? 'url("' + el.src + '")' : '';
      media.style.backgroundSize = tile ? 'auto' : '';
      media.style.backgroundRepeat = tile ? 'repeat' : '';
      if (tile && el) el.style.visibility = 'hidden'; else if (el) el.style.visibility = '';
      /* Panel tint: at least what the readability check asks for. */
      var tintPct = Math.max(b.tint, readability.tint || 0);
      readability.raised = (readability.tint || 0) > b.tint;
      root.style.setProperty('--wall-tint', String(tintPct / 100));
      var pr = panelRgb();
      root.style.setProperty('--wall-rgb', pr.r + ', ' + pr.g + ', ' + pr.b);
    };
    if (key === wallKey) { vis(); fire(); return; }
    wallKey = key;
    KanvazBridge.appearanceRead(b.mode === 'video' ? 'video' : 'image', b.file).then(function(r) {
      if (key !== wallKey) return;
      if (!r || !r.ok) { clearWall(); fire({ error: 'The background file is missing. Choose it again.' }); return; }
      var u8 = r.bytes instanceof Uint8Array ? r.bytes : new Uint8Array(r.bytes);
      var mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm' }[b.ext] || 'application/octet-stream';
      if (wallUrl) { try { URL.revokeObjectURL(wallUrl); } catch (e) {} }
      wallUrl = URL.createObjectURL(new Blob([u8], { type: mime }));
      media.innerHTML = '';
      var frozen = b.still || s.animationsOn === false;
      if (b.mode === 'video') {
        var v = document.createElement('video');
        v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = !frozen; v.src = wallUrl;
        if (frozen) { v.addEventListener('loadeddata', function() { v.pause(); try { v.currentTime = 0; } catch (e) {} }); }
        media.appendChild(v);
        v.addEventListener('loadeddata', function() {
          var sm = measure(v);
          readability.tint = neededTint(sm, bg(s).dim / 100); vis(); fire();
        });
      } else {
        var im = new Image();
        im.onload = function() {
          var shown = im;
          /* "Still": a GIF shows its first frame only. */
          if (frozen && b.ext === 'gif') {
            var c1 = document.createElement('canvas'); c1.width = im.naturalWidth; c1.height = im.naturalHeight;
            c1.getContext('2d').drawImage(im, 0, 0);
            shown = new Image(); shown.src = c1.toDataURL('image/png');
          }
          shown.draggable = false;
          media.appendChild(shown);
          var sm = measure(im);
          readability.tint = neededTint(sm, bg(s).dim / 100); vis(); fire();
        };
        im.onerror = function() { clearWall(); fire({ error: 'That background could not be shown.' }); };
        im.src = wallUrl;
      }
    }).catch(function() { clearWall(); fire({ error: 'The background could not be read.' }); });
  }

  document.addEventListener('visibilitychange', function() {
    var v = document.querySelector('#kz-wall video');
    if (!v) return;
    if (document.hidden) v.pause(); else if (!(window.__kzStill)) { try { v.play(); } catch (e) {} }
  });

  /* ---------- the one entry point ---------- */
  var listeners = [];
  function fire(info) { for (var i = 0; i < listeners.length; i++) { try { listeners[i](info || {}); } catch (e) {} } }
  function onChange(fn) { listeners.push(fn); }

  /* Reduce motion (p4inz rule 16): the Animations switch and the system setting both stop everything. */
  var lastSettings = null, mq = null;
  function systemReduced() { try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function reducedMotion() { return systemReduced() || !!(lastSettings && lastSettings.animationsOn === false); }
  function applyMotion() {
    if (reducedMotion()) root.setAttribute('data-motion', 'off'); else root.removeAttribute('data-motion');
    if (reducedMotion()) { try { var an = document.getAnimations ? document.getAnimations() : []; for (var i = 0; i < an.length; i++) { try { an[i].finish(); } catch (x) { /* ignore */ } } } catch (e) { /* ignore */ } }
  }
  function scrollBehavior() { return reducedMotion() ? 'auto' : 'smooth'; }
  if (typeof window !== 'undefined' && window.matchMedia) {
    try { mq = window.matchMedia('(prefers-reduced-motion: reduce)'); if (mq.addEventListener) mq.addEventListener('change', applyMotion); } catch (e) { /* ignore */ }
  }

  function apply(s) {
    if (!s || !document.body) return;
    lastSettings = s; applyMotion();
    applyContrast(s); applyAccent(s); applyDensity(s); applyTextSize(s); applyFonts(s); applyWall(s);
  }

  return {
    apply: apply, onChange: onChange, reducedMotion: reducedMotion, scrollBehavior: scrollBehavior, listFonts: listFonts, clampSize: clampSize,
    getReadability: function() { return readability; },
    contrast: contrast, hexToRgb: hexToRgb, neededTint: neededTint, DEFAULT_ACCENT_NOTE: DEFAULT_ACCENT_NOTE
  };
})();
