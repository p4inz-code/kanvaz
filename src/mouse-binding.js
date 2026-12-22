/* mouse-binding.js (issue 66): a mouse gesture is a modifier set, one mouse button and, if wanted, a held key.
   The saved text stays compatible with the old Settings values: 'alt', 'ctrl', 'shift', 'ctrl+alt', 'off' all still work
   and mean "that modifier plus the left button". New parts join with +:
     left | middle | right | back | forward     the button (left when none is named)
     k:KeyQ                                       a key held down (the event's `code`)
   Examples: 'alt', 'ctrl+shift+middle', 'k:Space+left', 'k:KeyQ+alt+right'. 'off' turns the gesture off.
   Pure: no document, no window, so it is tested in Node. ES5. */

var KanvazMouseBinding = (function() {

  var BUTTONS = ['left', 'middle', 'right', 'back', 'forward'];   /* index = MouseEvent.button */
  var MODS = ['ctrl', 'alt', 'shift'];

  /* text -> { off, mods:{ctrl,alt,shift}, button:0-4, keys:[codes] } or null when it is not a valid binding */
  function parse(text) {
    if (text === 'off') return { off: true, mods: { ctrl: false, alt: false, shift: false }, button: 0, keys: [] };
    if (typeof text !== 'string' || !text) return null;
    var out = { off: false, mods: { ctrl: false, alt: false, shift: false }, button: 0, keys: [] }, parts = text.split('+');
    var gotButton = false;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p === 'meta' || p === 'cmd') p = 'ctrl';   /* Cmd counts as Ctrl, as it always did */
      if (MODS.indexOf(p) !== -1) { if (out.mods[p]) return null; out.mods[p] = true; continue; }
      var b = BUTTONS.indexOf(p);
      if (b !== -1) { if (gotButton) return null; gotButton = true; out.button = b; continue; }
      if (/^k:[A-Za-z0-9]{1,24}$/.test(p)) { var code = p.slice(2); if (out.keys.indexOf(code) !== -1 || out.keys.length >= 2) return null; out.keys.push(code); continue; }
      return null;
    }
    return out;
  }

  /* Back to canonical text: key parts, then modifiers (ctrl, alt, shift), then a button other than left. */
  function stringify(b) {
    if (!b) return '';
    if (b.off) return 'off';
    var parts = [], i;
    for (i = 0; i < b.keys.length; i++) parts.push('k:' + b.keys[i]);
    for (i = 0; i < MODS.length; i++) if (b.mods[MODS[i]]) parts.push(MODS[i]);
    if (b.button !== 0) parts.push(BUTTONS[b.button]);
    if (!parts.length) parts.push('left');
    return parts.join('+');
  }
  function canonical(text) { var b = parse(text); return b ? stringify(b) : ''; }

  /* Does this mouse event, with these keys held, match the binding? Modifiers must match exactly (Ctrl+Alt is not Alt). */
  function matches(binding, e, keysDown) {
    var b = typeof binding === 'string' ? parse(binding) : binding;
    if (!b || b.off) return false;
    if (e.button !== b.button) return false;
    if (!!e.altKey !== b.mods.alt) return false;
    if (!!(e.ctrlKey || e.metaKey) !== b.mods.ctrl) return false;
    if (!!e.shiftKey !== b.mods.shift) return false;
    for (var i = 0; i < b.keys.length; i++) if (!keysDown || !keysDown[b.keys[i]]) return false;
    return true;
  }

  function keyName(code) {
    var m = /^Key([A-Z])$/.exec(code); if (m) return m[1];
    m = /^Digit([0-9])$/.exec(code); if (m) return m[1];
    if (code === 'Space') return 'Space';
    return code.replace(/^(Arrow|Numpad)/, '$1 ').replace(/([a-z])([A-Z])/g, '$1 $2');
  }
  var BUTTON_WORD = ['Left', 'Middle', 'Right', 'Back', 'Forward'];
  /* The words a person reads: 'Ctrl + Shift + Middle'. */
  function describe(text) {
    var b = typeof text === 'string' ? parse(text) : text;
    if (!b) return '';
    if (b.off) return 'Off';
    var out = [], i;
    for (i = 0; i < b.keys.length; i++) out.push(keyName(b.keys[i]));
    if (b.mods.ctrl) out.push('Ctrl'); if (b.mods.alt) out.push('Alt'); if (b.mods.shift) out.push('Shift');
    out.push(BUTTON_WORD[b.button]);
    return out.join(' + ');
  }

  /* What the person just did while the capture box listened: a mouse press (with the keys held) or a key press alone. */
  function fromMouseEvent(e, keysDown) {
    var b = { off: false, mods: { ctrl: !!(e.ctrlKey || e.metaKey), alt: !!e.altKey, shift: !!e.shiftKey }, button: e.button, keys: [] };
    if (b.button < 0 || b.button > 4) return null;
    if (keysDown) for (var c in keysDown) if (keysDown[c] && !/^(Control|Alt|Shift|Meta)(Left|Right)$/.test(c) && b.keys.length < 2) b.keys.push(c);
    return stringify(b);
  }
  /* A key pressed alone (no mouse): bound as "held key + left button". Modifier keys alone are ignored by the caller. */
  function fromKeyEvent(e) {
    if (!e.code || /^(Control|Alt|Shift|Meta)(Left|Right)$/.test(e.code)) return null;
    var b = { off: false, mods: { ctrl: !!(e.ctrlKey || e.metaKey), alt: !!e.altKey, shift: !!e.shiftKey }, button: 0, keys: [e.code] };
    return stringify(b);
  }

  /* Two bindings that would both fire on one press: same canonical text. `others` is { action: text }. Returns the action names. */
  function clashes(text, others, except) {
    var c = canonical(text), hits = [];
    if (!c || c === 'off') return hits;
    for (var k in others) if (k !== except && canonical(others[k]) === c) hits.push(k);
    return hits;
  }

  return { parse: parse, stringify: stringify, canonical: canonical, matches: matches, describe: describe, fromMouseEvent: fromMouseEvent, fromKeyEvent: fromKeyEvent, clashes: clashes };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = KanvazMouseBinding;
