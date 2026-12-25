// Server-driven dialogs. The server describes a dialog as a list of rows, the
// client draws it (public/js/dialog.js) and sends back which button was
// pressed plus the field values. Each socket has at most one open dialog, and
// every dialog gets a fresh id, so an answer to an outdated one is ignored.
//
// Rows: { t:'heading'|'text'|'note', text }, { t:'space' },
//   { t:'input'|'area', name, label, value, max, ph, look:'sign' }, { t:'number', name, label, value, min, max },
//   { t:'check', name, label, value }, { t:'choice', name, label, value, options:[[value,label]] },
//   { t:'item', id, text, sub, btn:[action,label], off }, { t:'grid', cells:[{ id, n, action, sub }], empty },
//   { t:'picker', action, filter }, { t:'buttons', items:[[action,label,style]] },
//   { t:'player', name, sub, on, btns:[[action,label,style]] }, { t:'bar', label, value, max, sub },
//   { t:'cols', cols:[{ title, ok, rows }] }
let nextId = 1;

// memo(ws): what is remembered about a player, see index.js.
const PAUSE = 10000; // dialogs opened within this time of each other count as one
export function makeDialogs(send, memo = (ws) => ws, now = Date.now) {
  function open(ws, spec, onAnswer) {
    const id = nextId++, m = memo(ws);
    if (!ws.dialog && now() - (m.readUntil || 0) > PAUSE) m.readSince = now();
    ws.dialog = { id, at: m.readSince, onAnswer, onClose: spec.onClose || null };
    const { onClose, ...view } = spec;
    send(ws, { t: 'dialog', id, ...view });
  }
  function close(ws) {
    if (!ws.dialog) return;
    ws.dialog = null; memo(ws).readUntil = now();
    send(ws, { t: 'dialog_close' });
  }
  function answer(ws, m) {
    const d = ws.dialog;
    if (!d || d.id !== m.id) return;
    ws.dialog = null; memo(ws).readUntil = now();
    const button = typeof m.button === 'string' ? m.button.slice(0, 80) : '';
    if (!button || button === 'cancel') { if (d.onClose) d.onClose(); return; }
    const raw = m.fields && typeof m.fields === 'object' ? m.fields : {};
    d.onAnswer(button, {
      str: (k, max = 100) => String(raw[k] ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, max).trim(),
      int: (k, lo, hi) => { const n = Math.floor(Number(raw[k])); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; },
      bool: (k) => raw[k] === true,
    });
  }
  const notice = (ws, title, text) => open(ws, { title, rows: [{ t: 'text', text }], cancel: 'OK' }, () => {});
  return { open, close, answer, notice };
}
