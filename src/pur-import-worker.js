/* pur-import-worker.js: runs the PureRef reader off the main thread.

   The reader is pure Buffer and CPU work with no Electron parts, so it runs in a worker thread. Without this, parsing ran inside
   the main process, which also drives the window, so a big board made the whole app say "Not Responding".

   It never gives up while a picture is in the file. The strict reader runs first (positions and sizes from the board's own layout).
   If it throws, or finds nothing, the salvage reader lifts every whole picture out in file order into a grid. Only a file with no
   picture at all, or a file that is not a PureRef file, ends as an error, and that error carries a private file report. */

var parentPort = require('worker_threads').parentPort;
var purImport = require('./pur-import');

function pack(parsed, extra) {
  return {
    ok: true, images: parsed.images, count: parsed.count, laidOutAsGrid: !!parsed.laidOutAsGrid, skippedGaps: parsed.skippedGaps || 0,
    singleFallback: !!parsed.singleFallback, salvaged: !!parsed.salvaged, fromDatabase: !!parsed.fromDatabase, diagnostics: parsed.diagnostics || ''
  };
}

parentPort.once('message', function(data) {
  var buffer = null;
  try {
    /* postMessage turns a Node Buffer into a plain Uint8Array, and the reader needs real Buffer methods, so it is wrapped again
       (same memory, no copy). */
    buffer = Buffer.isBuffer(data) ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    var parsed = null, firstError = null;
    try { parsed = purImport.parsePurFile(buffer); } catch (e) { firstError = e; }
    if (!parsed || !parsed.count) {
      var salvaged = null;
      try { salvaged = purImport.salvagePurFile(buffer); } catch (e2) { salvaged = null; }
      if (salvaged && salvaged.count) parsed = salvaged;
      else if (!parsed && firstError) throw firstError;
    }
    parentPort.postMessage(pack(parsed));
  } catch (e) {
    var report = '';
    try { report = purImport.describePur(buffer || Buffer.alloc(0), [], []); } catch (e3) { report = ''; }
    parentPort.postMessage({ ok: false, error: String(e && e.message || 'unknown error'), diagnostics: report });
  }
});
