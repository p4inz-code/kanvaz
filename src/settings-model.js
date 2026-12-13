/* settings-model.js (9.9.2) — what the Settings window shows, as plain data, plus the search over it.
   Pure, so test/settings-model-test.js loads it in Node. The window (settings-window.js) draws it. Dual export at the
   bottom.

   Shape: groups (the rail) hold sections (a quiet heading), sections hold rows. A row has a key into the settings
   object, a label, a sentence of help, a control type and, where it helps the search, extra words in `keys`. */

var KanvazSettingsModel = (function() {

  var ACCENTS = ['#9d7fff', '#4aa3ff', '#5ed3a0', '#e0a82e', '#f0505a', '#ff7ab6', '#3ad0d0', '#ff8a5b'];

  function build(ctx) {
    ctx = ctx || {};
    var mac = !!ctx.mac, themes = ctx.themes || [['dark', 'Dark'], ['light', 'Light']];
    return [
      { id: 'appearance', name: 'Appearance', blurb: 'How Kanvaz looks. Every change shows at once.', sections: [
        { name: 'Preview', rows: [ { type: 'preview', label: 'Live preview', keys: 'sample demo' } ] },
        { name: 'Theme and colour', rows: [
          { key: 'theme', label: 'Theme', help: 'Dark, light or a plugin theme', type: themes.length > 3 ? 'select' : 'seg', options: themes, keys: 'dark light mode colour scheme' },
          { key: 'highContrast', label: 'High contrast', help: 'Stronger text, bold borders and thick focus rings across the whole app. Overrides the theme colours and your accent', type: 'switch', keys: 'accessibility contrast vision bold outline readable' },
          { key: 'accentColor', label: 'Accent colour', help: 'Selection, buttons and highlights. Auto follows the theme', type: 'accent', swatches: ACCENTS, keys: 'color purple blue highlight' }
        ] },
        { name: 'Size and density', rows: [
          { key: 'textSize', label: 'Text size', help: 'Scales the whole interface. The board and its cards are not changed', type: 'slider', min: 80, max: 200, step: 5, unit: '%', marks: [80, 100, 150, 200], keys: 'zoom scale bigger smaller font size accessibility large 200 percent 80 150' },
          { key: 'density', label: 'Density', help: 'How much room controls get', type: 'seg', options: [['compact', 'Compact'], ['comfortable', 'Comfortable'], ['large', 'Large, for touch and pen']], keys: 'spacing padding compact tight touch tablet pen finger big targets' }
        ] },
        { name: 'Fonts', rows: [
          { key: 'uiFont', label: 'Interface font', help: 'Menus, panels, buttons and this window', type: 'font', keys: 'typeface family text' },
          { key: 'cardFont', label: 'Card text font', help: 'Text inside note and text cards', type: 'font', keys: 'typeface family notes' },
          { key: 'monoFont', label: 'Number and code font', help: 'Readouts, sizes, key caps and paths', type: 'font', mono: true, keys: 'monospace typeface family numbers' },
          { key: 'customFonts', label: 'Your fonts', help: 'Import a .ttf, .otf, .woff or .woff2 file. It is copied into your profile and then offered in the lists above', type: 'fonts', keys: 'import add upload custom own font file' }
        ] },
        { name: 'Panel background', rows: [
          { key: 'panelBg.mode', label: 'Background', help: 'A picture, GIF or video behind the panels. The canvas and cards are never tinted', type: 'seg', options: [['none', 'None'], ['image', 'Picture or GIF'], ['video', 'Video']], keys: 'wallpaper image gif video ui panels' },
          { key: 'panelBg.file', label: 'File', help: 'Pictures up to 15 MB, videos up to 60 MB. A copy is kept in your profile', type: 'bgfile', showIf: 'panelBg.mode', keys: 'choose browse picture' },
          { key: 'panelBg.fit', label: 'Fit', type: 'seg', options: [['cover', 'Fill'], ['contain', 'Fit'], ['tile', 'Tile']], showIf: 'panelBg.mode', keys: 'cover contain tile size' },
          { key: 'panelBg.dim', label: 'Dim', help: 'Darkens the picture', type: 'slider', min: 0, max: 80, step: 5, unit: '%', showIf: 'panelBg.mode', keys: 'darken brightness' },
          { key: 'panelBg.blur', label: 'Blur', type: 'slider', min: 0, max: 20, step: 1, unit: ' px', showIf: 'panelBg.mode', keys: 'soften' },
          { key: 'panelBg.tint', label: 'Panel tint', help: 'How much of the panel colour sits over the picture. Kanvaz raises it by itself if text would be hard to read', type: 'slider', min: 0, max: 100, step: 5, unit: '%', showIf: 'panelBg.mode', keys: 'readability contrast overlay' },
          { key: 'panelBg.still', label: 'Still picture only', help: 'A GIF or video shows one frame. Always still when Animations are off', type: 'switch', showIf: 'panelBg.mode', keys: 'static pause gif video' },
          { type: 'readability', label: 'Readability', showIf: 'panelBg.mode', keys: 'contrast' }
        ] },
        { name: 'Cards', rows: [
          { key: 'cardCorners', label: 'Corner shape', help: 'The top-left corner stays square on cards', type: 'seg', options: [['soft', 'Soft'], ['round', 'Round'], ['square', 'Square']], keys: 'radius rounded' },
          { key: 'cardShadows', label: 'Card shadows', type: 'switch', keys: 'depth' },
          { key: 'imageBorder', label: 'Picture card border', help: 'The line around pictures and GIFs', type: 'seg', options: [['hairline', 'Hairline'], ['none', 'None'], ['accent', 'Accent']], keys: 'outline frame' },
          { key: 'hideImageChrome', label: 'Hide the title and border on picture cards', help: 'For boards that are a wall of pictures', type: 'switch', keys: 'chrome clean' }
        ] },
        { name: 'Task corner', rows: [
          { key: 'taskWidget.show', label: 'Show tasks on the board', help: 'Pins your to-do list to a corner so it is always in view', type: 'switch', keys: 'todo list tasks corner widget pin' },
          { key: 'taskWidget.corner', label: 'Corner', type: 'seg', options: [['tl', 'Top left'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['br', 'Bottom right']], showIf: 'taskWidget.show', keys: 'position place where' },
          { key: 'taskWidget.size', label: 'Size', type: 'seg', options: [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']], showIf: 'taskWidget.show', keys: 'bigger smaller text' },
          { key: 'taskWidget.which', label: 'Shows', type: 'seg', options: [['open', 'Open tasks'], ['all', 'All tasks']], showIf: 'taskWidget.show', keys: 'done finished hide' },
          { key: 'taskWidget.max', label: 'How many', help: 'The most tasks shown at once', type: 'slider', min: 3, max: 8, step: 1, unit: '', showIf: 'taskWidget.show', keys: 'count limit rows' },
          { type: 'taskpreview', label: 'Preview', showIf: 'taskWidget.show', keys: 'sample' }
        ] },
        { name: 'Motion and detail', rows: [
          { key: 'animationsOn', label: 'Animations', help: 'Off also stills a moving background', type: 'switch', keys: 'motion reduce transitions' },
          { key: 'showMinimap', label: 'Minimap', type: 'switch', keys: 'overview map corner' },
          { key: 'previewQuality', label: 'Preview quality', help: 'For 3D models, PDFs and Adobe files. High uses more memory', type: 'seg', options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], keys: 'resolution dpi' }
        ] }
      ] },
      { id: 'canvas', name: 'Canvas and input', blurb: 'The grid, moving around and snapping.', sections: [
        { name: 'Grid', rows: [
          { key: 'dotGridVisible', label: 'Grid lines', type: 'switch', keys: 'dots show hide' },
          { key: 'gridStyle', label: 'Grid style', type: 'select', options: [['reference', 'Reference'], ['3d', '3D, origin axes'], ['gamedev', 'Game dev, tile grid'], ['ruled', 'Ruled lines']], keys: 'lines tiles axes' },
          { key: 'gridColor', label: 'Grid colour', help: 'Auto follows the theme', type: 'color' },
          { key: 'canvasBgColor', label: 'Canvas colour', help: 'The board behind the cards. Auto follows the theme', type: 'color', keys: 'background' }
        ] },
        { name: 'Moving around', rows: [
          { key: 'leftDragPan', label: 'Left-drag on empty canvas pans', type: 'switch', keys: 'mouse hand' },
          { key: 'scrollGesture', label: 'Scroll gesture', type: 'seg', options: [['auto', 'Trackpad pans'], ['zoom', 'Always zoom']], keys: 'wheel trackpad mouse' },
          { key: 'ctrlDragZoom', label: 'Left-drag zooms', help: 'For tablets with no wheel', type: 'switch', keys: 'pen tablet' },
          { key: 'mousePan', label: 'Hold to pan with a left-drag', help: 'Works over cards too. Middle-drag always pans', type: 'select', options: [['alt', 'Alt'], ['ctrl', 'Ctrl'], ['shift', 'Shift'], ['ctrl+alt', 'Ctrl and Alt'], ['ctrl+shift', 'Ctrl and Shift'], ['alt+shift', 'Alt and Shift'], ['off', 'Off']], keys: 'alt mouse rebind shortcut' },
          { key: 'mouseZoom', label: 'Hold to zoom with a left-drag', help: 'Only when the switch above is on', type: 'select', options: [['alt', 'Alt'], ['ctrl', 'Ctrl'], ['shift', 'Shift'], ['ctrl+alt', 'Ctrl and Alt'], ['ctrl+shift', 'Ctrl and Shift'], ['alt+shift', 'Alt and Shift'], ['off', 'Off']], keys: 'ctrl mouse rebind shortcut' },
          { key: 'mouseSelect', label: 'Hold to box-select with a left-drag', type: 'select', options: [['alt', 'Alt'], ['ctrl', 'Ctrl'], ['shift', 'Shift'], ['ctrl+alt', 'Ctrl and Alt'], ['ctrl+shift', 'Ctrl and Shift'], ['alt+shift', 'Alt and Shift'], ['off', 'Off']], keys: 'ctrl marquee rubber band rebind shortcut' },
          { key: 'dragZoomSpeed', label: 'Drag-zoom speed', help: 'Ctrl and middle-drag', type: 'slider', min: 1, max: 8, step: 0.5, unit: '' },
          { key: 'wheelZoomSpeed', label: 'Ctrl and scroll zoom speed', type: 'slider', min: 1, max: 8, step: 0.5, unit: '' }
        ] },
        { name: 'Snapping and creating', rows: [
          { key: 'gridSnapEnabled', label: 'Snap to the grid', help: 'When you move or resize a card', type: 'switch', keys: 'align magnet' },
          { key: 'gridSnapIncrement', label: 'Snap step', type: 'seg', options: [['minor', '24 px'], ['major', '120 px']] },
          { key: 'doubleClickCreatesNote', label: 'Double-click the canvas to make a note', type: 'switch', keys: 'new note create' }
        ] }
      ] },
      { id: 'pen', name: 'Pen and touch', blurb: 'For drawing tablets and touch screens. One switch turns the set on.', sections: [
        { name: 'Pen tablet mode', rows: [
          { key: 'penTabletMode', label: 'Pen tablet mode', help: 'Large controls, touch gestures and pen pressure together', type: 'switch', keys: 'tablet wacom touch screen stylus drawing' },
          { key: 'penSuggest', label: 'Suggest pen tablet mode', help: 'Offers the mode when Kanvaz sees a pen or a touch screen in use', type: 'switch', keys: 'tablet detect ask suggestion' }
        ] },
        { name: 'Gestures on the board', rows: [
          { key: 'touchGestures', label: 'Touch gestures', help: 'Two fingers move the board. Master switch for the rows below', type: 'switch', keys: 'finger multitouch' },
          { key: 'pinchZoom', label: 'Pinch to zoom', type: 'switch', keys: 'two fingers zoom' },
          { key: 'twoFingerTapUndo', label: 'Two-finger tap undoes', help: 'A three-finger tap redoes', type: 'switch', keys: 'undo redo tap' },
          { key: 'longPressMenu', label: 'Press and hold opens the right-click menu', help: 'How long to hold', type: 'seg', options: [['short', 'Short'], ['normal', 'Normal'], ['long', 'Long']], keys: 'context menu long press' }
        ] },
        { name: 'Pen', rows: [
          { key: 'penPressure', label: 'Pressure changes thickness', help: 'Pen and highlighter strokes', type: 'switch', keys: 'stylus pressure sensitivity brush' },
          { key: 'pressureCurve', label: 'Pressure curve', help: 'Soft needs less pressure for a thick line', type: 'seg', options: [['soft', 'Soft'], ['even', 'Even'], ['firm', 'Firm']], keys: 'sensitivity' },
          { key: 'penSideButton', label: 'Side button', help: 'What the pen side button does', type: 'seg', options: [['rightclick', 'Right-click'], ['pan', 'Pan'], ['eraser', 'Eraser']], keys: 'barrel button stylus' },
          { key: 'eraserEnd', label: 'Eraser end', help: 'Flip the pen to erase strokes', type: 'switch', keys: 'flip erase' }
        ] }
      ] },
      { id: 'menu', name: 'Right-click menu', blurb: 'A wheel of eight actions around the pointer, kept for each kind of card. Shift plus right-click always opens the plain list.', sections: [
        { name: 'Menu', rows: [
          { key: 'contextStyle', label: 'Right-click menu', help: 'The wheel, or the plain list', type: 'seg', options: [['radial', 'Wheel'], ['list', 'List']], keys: 'context radial pie wheel marking menu' },
          { key: 'radialDesign', label: 'Wheel design', type: 'seg', options: [['pie', 'Pie'], ['rings', 'Two rings'], ['dial', 'Tick dial'], ['card', 'Card centre']], keys: 'radial style look', showIf: 'contextStyle' },
          { key: 'radialSize', label: 'Wheel size', help: 'The wheel always stays inside the window', type: 'slider', min: 60, max: 180, step: 5, unit: '%', marks: [60, 100, 180], keys: 'bigger smaller touch' },
          { key: 'contextMenuSize', label: 'List menu size', help: 'For the plain list, and the Shift plus right-click list', type: 'slider', min: 80, max: 180, step: 5, unit: '%', marks: [80, 100, 180], keys: 'bigger smaller touch text' },
          { key: 'radialFlick', label: 'Flick to pick', help: 'Let go of the button on a slot to pick it. Off keeps the wheel open until you click', type: 'switch', keys: 'release hold tap' }
        ] },
        { name: 'Which button opens which wheel', rows: [
          { key: 'radialOpeners.Actions', label: 'Actions wheel opens with', help: 'The first wheel, for the card under the pointer', type: 'seg', options: [['Right', 'Right button'], ['Middle', 'Middle button'], ['Off', 'Off']], keys: 'opener button trigger' },
          { key: 'radialOpeners.Arrange', label: 'Arrange wheel opens with', help: 'Middle button takes over middle-drag panning while it is set', type: 'seg', options: [['Right', 'Right button'], ['Middle', 'Middle button'], ['Off', 'Off']], keys: 'opener button trigger order' },
          { key: 'radialOpeners.Style', label: 'Style wheel opens with', type: 'seg', options: [['Right', 'Right button'], ['Middle', 'Middle button'], ['Off', 'Off']], keys: 'opener button trigger' }
        ] },
        { name: 'Slots', rows: [
          { type: 'wheeleditor', label: 'Wheel slots', keys: 'drag drop customise actions arrange style card picture note frame board' }
        ] }
      ] },
      { id: 'cards', name: 'Cards and tools', blurb: 'What happens to cards, and the toolbar.', sections: [
        { name: 'Pictures', rows: [
          { key: 'cropMode', label: 'When you crop a picture', type: 'seg', options: [['shrink', 'Card shrinks'], ['keep', 'Card keeps size']], keys: 'crop size' }
        ] },
        { name: 'Island', rows: [
          { key: 'islandPos', label: 'Island position', help: 'Or drag the grip at the left end of the island to put it anywhere', type: 'select', options: [['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right'], ['free', 'Where I dragged it']], keys: 'toolbar move place dock drag customise layout' },
          { type: 'button', label: 'Put the island back', help: 'Returns it to the top centre', button: 'Reset', action: 'islandReset', keys: 'toolbar move reset position' },
          { type: 'button', label: 'Island tools', help: 'Hide tools and add your own', button: 'Edit', action: 'island', keys: 'toolbar customise tools' }
        ] }
      ] },
      { id: 'window', name: 'Window and install', blurb: 'The window, updates, and the tools for repairing or removing Kanvaz.', sections: [
        { name: 'Window', rows: [
          { key: '_titleBar', label: 'Title bar', help: mac ? 'Auto-hide shows the bar when the mouse reaches the top edge. Remove is not available on macOS.' : 'Auto-hide shows the bar when the mouse reaches the top edge. Remove puts its buttons at the foot of the side rail.', type: 'seg', options: mac ? [['show', 'Show'], ['autohide', 'Auto-hide']] : [['show', 'Show'], ['autohide', 'Auto-hide'], ['remove', 'Remove']], keys: 'titlebar hide chrome toolbar' },
          { key: 'alwaysOnTop', label: 'Always on top', help: 'Stays over ZBrush, Blender and Photoshop', type: 'switch', keys: 'float pin window' }
        ] },
        { name: 'Install and repair', rows: [
          { type: 'installinfo', label: 'This install', keys: 'version path folder location portable' },
          { type: 'button', label: 'Repair', help: 'Checks this install and fixes missing or damaged files', button: 'Open the Doctor', action: 'repair', keys: 'fix doctor reinstall broken check' },
          { type: 'button', label: 'Open the install folder', help: 'Shows where Kanvaz is installed', button: 'Show', action: 'openInstall', keys: 'location files exe' },
          { type: 'button', label: 'Open settings and logs', help: 'Your profiles, settings and crash logs', button: 'Show', action: 'openData', keys: 'data folder appdata profile logs crash' },
          { type: 'button', label: 'Reinstall or switch version', help: 'Opens the latest release so you can run the setup again', button: 'Open releases', action: 'reinstall', keys: 'download setup installer update latest portable' },
          { type: 'button', label: 'Uninstall Kanvaz', help: 'Closes Kanvaz and starts the uninstaller. Your boards are plain files and stay where you saved them', button: 'Uninstall', action: 'uninstall', danger: true, keys: 'remove delete' }
        ] }
      ] },
      { id: 'files', name: 'Files and startup', blurb: 'Saving, opening and what happens at launch.', sections: [
        { name: 'Startup', rows: [
          { key: 'openOnStartup', label: 'Show Home on startup', help: 'Off opens the board you used last', type: 'switch', keys: 'launch start home screen' }
        ] },
        { name: 'Saving and creating', rows: [
          { key: 'autosaveInterval', label: 'Autosave every', help: 'Seconds, 10 to 300', type: 'number', min: 10, max: 300, keys: 'backup recovery' },
          { key: 'confirmDelete', label: 'Ask before deleting', type: 'switch', keys: 'warning confirm' },
          { key: 'defaultCardW', label: 'New card width', help: 'Pixels', type: 'number', min: 80, max: 1200, keys: 'size default' }
        ] },
        { name: 'Search', rows: [
          { key: 'smartSearchEnabled', label: 'Smart Search', help: 'On-device language matching. Off by default because it loads a 4 MB model', type: 'switch', keys: 'nlp ai fuzzy' }
        ] }
      ] },
      { id: 'keys', name: 'Keys', blurb: 'Every key can be changed.', legacy: 'keys', sections: [] },
      { id: 'plugins', name: 'Plugins and Blender', blurb: 'Add-ons and the Blender link.', legacy: 'plugins', sections: [] },
      { id: 'advanced', name: 'Advanced and reset', blurb: 'Diagnostics, developer tools and a full reset.', legacy: 'advanced', sections: [] }
    ];
  }

  /* All rows, flat, with where they live. */
  function flat(groups) {
    var out = [];
    for (var g = 0; g < groups.length; g++) {
      for (var s = 0; s < groups[g].sections.length; s++) {
        for (var r = 0; r < groups[g].sections[s].rows.length; r++) {
          out.push({ group: groups[g], section: groups[g].sections[s], row: groups[g].sections[s].rows[r] });
        }
      }
    }
    return out;
  }

  /* Search: every word you type has to appear somewhere in the row's name, help, extra words, section or group.
     Case does not matter. Word order does not matter. "font size" finds Text size and every font row. */
  function tokens(q) {
    return String(q || '').toLowerCase().replace(/[^a-z0-9%.\s-]/g, ' ').split(/\s+/).filter(function(w) { return w; });
  }
  function haystack(item) {
    var r = item.row;
    return [r.label, r.help || '', r.keys || '', item.section.name, item.group.name].join(' ').toLowerCase();
  }
  function search(groups, q) {
    var tk = tokens(q), hits = [], all = flat(groups);
    if (!tk.length) return hits;
    for (var i = 0; i < all.length; i++) {
      var hay = haystack(all[i]), ok = true, score = 0;
      for (var t = 0; t < tk.length; t++) {
        var at = hay.indexOf(tk[t]);
        if (at === -1) { ok = false; break; }
        if (all[i].row.label.toLowerCase().indexOf(tk[t]) !== -1) score += 3;
        else if ((all[i].row.keys || '').toLowerCase().indexOf(tk[t]) !== -1) score += 2;
        else score += 1;
      }
      if (ok) hits.push({ item: all[i], score: score });
    }
    hits.sort(function(a, b) { return b.score - a.score; });
    return hits.map(function(h) { return h.item; });
  }

  function getPath(obj, path) {
    var parts = String(path).split('.'), cur = obj;
    for (var i = 0; i < parts.length; i++) { if (cur == null) return undefined; cur = cur[parts[i]]; }
    return cur;
  }

  var api = { build: build, flat: flat, search: search, tokens: tokens, getPath: getPath, ACCENTS: ACCENTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();
