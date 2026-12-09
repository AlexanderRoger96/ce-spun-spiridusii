// Utilitare comune
window.FEUD = (() => {
  const qs = new URLSearchParams(location.search);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const multLabel = m => m === 2 ? 'PUNCTE DUBLE' : m === 3 ? 'PUNCTE TRIPLE' : '';
  const OTHER = { A: 'B', B: 'A' };
  const vibrate = p => { try { navigator.vibrate && navigator.vibrate(p); } catch { } };
  const base = () => location.origin + location.pathname.replace(/[^/]*$/, '');
  return { qs, esc, multLabel, OTHER, vibrate, base };
})();
