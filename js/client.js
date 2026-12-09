// Conectare telefon (echipă sau moderator) la ecranul TV
window.FeudClient = function ({ channel, role, t, onState, onNope }) {
  const id = FeudNet.id();
  let lastState = 0, ch;
  const dot = () => document.getElementById('conn');
  const markConn = () => { const ok = ch && ch.ready && Date.now() - lastState < 12000; dot() && dot().classList.toggle('ok', ok); };
  ch = FeudNet.open(channel, ['state', 'nope'], ready => { if (ready) ch.send('hello', { id, role, t }); markConn(); });
  ch.on('state', ({ s, ev }) => { lastState = Date.now(); markConn(); onState(s, ev); });
  ch.on('nope', p => onNope && onNope(p));
  setInterval(() => { if (ch.ready) ch.send('ping', { id, role, t }); markConn(); if (Date.now() - lastState > 9000 && ch.ready) ch.send('hello', { id, role, t }); }, 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ch.ready) ch.send('hello', { id, role, t }); });
  return { send: (e, p) => ch.send(e, { ...p, id, role, t }) };
};
