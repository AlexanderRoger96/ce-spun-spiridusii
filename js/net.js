// Transport în timp real: Supabase Realtime Broadcast (online) sau BroadcastChannel (test local, același browser)
window.FeudNet = (() => {
  const cfg = window.CSR_CONFIG || {};
  const online = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  let client = null;

  function getClient() {
    if (!client) client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      realtime: { params: { eventsPerSecond: 40 } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return client;
  }

  // Deschide un canal; events = lista de evenimente ascultate
  function open(name, events, onStatus = () => {}) {
    const handlers = {};
    const api = { on: (e, f) => (handlers[e] = f), send: () => {}, ready: false };
    if (online) {
      const ch = getClient().channel(name, { config: { broadcast: { self: false, ack: false } } });
      events.forEach(e => ch.on('broadcast', { event: e }, msg => handlers[e] && handlers[e](msg.payload)));
      ch.subscribe(status => {
        api.ready = status === 'SUBSCRIBED';
        onStatus(api.ready, status);
      });
      api.send = (event, payload) => ch.send({ type: 'broadcast', event, payload }).catch(() => {});
    } else {
      const bc = new BroadcastChannel(name);
      bc.onmessage = e => { const { event, payload } = e.data || {}; if (events.includes(event) && handlers[event]) handlers[event](payload); };
      api.send = (event, payload) => bc.postMessage({ event, payload });
      setTimeout(() => { api.ready = true; onStatus(true, 'LOCAL'); }, 0);
    }
    return api;
  }

  const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const code = () => Array.from({ length: 4 }, () => ALPH[Math.floor(Math.random() * ALPH.length)]).join('');
  const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => b.toString(16).padStart(2, '0')).join('');
  const id = () => Math.random().toString(36).slice(2, 10);
  const pubName = c => `csr-${c}`;
  const hostName = (c, k) => `csr-${c}-${k}`;

  return { online, open, code, secret, id, pubName, hostName };
})();
