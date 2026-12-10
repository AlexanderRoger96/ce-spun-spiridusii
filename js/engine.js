// Motorul jocului: rulează pe ecranul TV (sursa de adevăr). Fără rețea, fără DOM.
(function (root) {
  const ROUND_MULT = [1, 1, 1, 1, 2, 2, 3]; // 7 runde: 5-6 duble, 7 triplă
  const MAX_STRIKES = 3;
  const OTHER = { A: 'B', B: 'A' };
  const FM_Q = 5, FM_TARGET = 200, FM_TIME = [20000, 25000];
  const SFX_NAMES = ['applause', 'drumroll', 'suspense', 'aww', 'ding', 'wrong', 'fanfare'];
  const clone = o => JSON.parse(JSON.stringify(o));

  function freshTeams() {
    return { A: { name: 'Echipa Roșie', score: 0, players: [] }, B: { name: 'Echipa Verde', score: 0, players: [] } };
  }
  function freshState(teams) {
    return {
      phase: 'lobby', // lobby | teamIntro | intro | faceoff | choice | play | steal | roundEnd | gameOver | fmIntro | fm
      roundIdx: -1,
      questionIds: [],
      teams: teams || freshTeams(),
      revealed: [],
      questionShown: false,
      strikes: 0,
      bank: 0,
      buzz: { open: false, winner: null },
      faceoff: { first: null, turn: null, A: null, B: null },
      faceoffWinner: null,
      control: null,
      steal: { team: null, result: null },
      roundWinner: null,
      award: 0,
      fm: null,
    };
  }

  class Engine {
    constructor(questions, saved) {
      this.Q = questions;
      this.QMAP = new Map(questions.map(q => [q.id, q]));
      this.state = (saved && saved.state) || freshState();
      for (const t of ['A', 'B']) if (!Array.isArray(this.state.teams[t].players)) this.state.teams[t].players = [];
      if (this.state.questionShown === undefined) this.state.questionShown = this.state.phase !== 'intro';
      this.used = new Set((saved && saved.used) || []);
      this.history = [];
    }
    serialize() { return { state: this.state, used: [...this.used] }; }
    get q() { return this.QMAP.get(this.state.questionIds[this.state.roundIdx]); }
    get mult() { return ROUND_MULT[this.state.roundIdx] || 1; }

    pick(n, exclude = []) {
      let pool = this.Q.filter(q => !this.used.has(q.id) && !exclude.includes(q.id));
      if (pool.length < n) { this.used = new Set(); pool = this.Q.filter(q => !exclude.includes(q.id)); }
      pool = [...pool]; const out = [];
      while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0].id);
      return out;
    }
    resetRound() {
      Object.assign(this.state, {
        revealed: this.q.answers.map(() => null), strikes: 0, bank: 0, questionShown: false,
        buzz: { open: false, winner: null }, faceoff: { first: null, turn: null, A: null, B: null },
        faceoffWinner: null, control: null, steal: { team: null, result: null }, roundWinner: null, award: 0,
      });
    }
    award(team) {
      const s = this.state;
      s.teams[team].score += s.bank; s.award = s.bank; s.roundWinner = team; s.phase = 'roundEnd';
      return { type: 'award', team, amount: s.bank };
    }
    // Cine vine la pupitru în runda curentă (rotație prin lista de jucători)
    podium() {
      const s = this.state, out = {};
      for (const t of ['A', 'B']) { const p = s.teams[t].players; out[t] = p.length && s.roundIdx >= 0 ? p[s.roundIdx % p.length] : null; }
      return out;
    }

    // ---- Banii rapizi ----
    fmQ(i) { return this.QMAP.get(this.state.fm.qids[i]); }
    fmPoints(player, i) { const a = this.state.fm.answers[player][i]; return a == null || a < 0 ? 0 : this.fmQ(i).answers[a].points; }
    fmTotal(onlyRevealed = true) {
      const f = this.state.fm; let t = 0;
      for (const p of [0, 1]) for (let i = 0; i < FM_Q; i++) if (!onlyRevealed || i < f.revealed[p]) t += this.fmPoints(p, i);
      return t;
    }
    fmRemaining(now = Date.now()) {
      const tm = this.state.fm.timer;
      return tm.running ? Math.max(0, tm.remaining - (now - tm.startedAt)) : tm.remaining;
    }
    fmNextOpen(from) { // următoarea întrebare fără răspuns, circular
      const a = this.state.fm.answers[this.state.fm.player];
      for (let k = 1; k <= FM_Q; k++) { const i = (from + k) % FM_Q; if (a[i] === null) return i; }
      return -1;
    }
    fmStopTimer() { const tm = this.state.fm.timer; tm.remaining = this.fmRemaining(); tm.running = false; }
    fmEndRun() { this.fmStopTimer(); this.state.fm.stage = 'reveal'; }

    // Vedere publică (TV/echipe) sau de moderator (cu toate răspunsurile)
    view(isHost, presence) {
      const s = this.state, q = s.roundIdx >= 0 && s.questionIds.length ? this.q : null;
      const v = { ...clone(s), multiplier: this.mult, totalRounds: ROUND_MULT.length, roundMults: ROUND_MULT, presence: presence || {}, question: null, podium: this.podium() };
      delete v.questionIds;
      if (q) v.question = {
        id: q.id,
        text: (isHost || s.questionShown || s.phase !== 'intro') ? q.question : null,
        count: q.answers.length,
        answers: q.answers.map((a, i) => (isHost || s.revealed[i]) ? { text: a.text, points: a.points } : null),
      };
      if (s.fm) {
        const f = s.fm, hideP1 = f.player === 1 && ['ready', 'run'].includes(f.stage);
        v.fm = {
          team: f.team, players: f.players, player: f.player, stage: f.stage, cur: f.cur, revealed: f.revealed,
          target: FM_TARGET, total: this.fmTotal(true), remaining: this.fmRemaining(), running: f.timer.running,
          questions: f.qids.map((id, i) => {
            const qq = this.QMAP.get(id);
            const cell = p => {
              const a = f.answers[p][i];
              const shown = isHost || (i < f.revealed[p] && !(p === 0 && hideP1 && !isHost));
              if (!shown) return { filled: a !== null };
              if (a === null) return { filled: false, text: '—', points: 0, shown: true };
              return { filled: true, shown: true, text: a < 0 ? (f.texts[p][i] || 'Nu e pe listă') : qq.answers[a].text, points: a < 0 ? 0 : qq.answers[a].points, idx: a };
            };
            return {
              text: (isHost || f.stage !== 'ready' || i <= f.cur) ? qq.question : null,
              answers: isHost ? qq.answers : null,
              cells: [cell(0), cell(1)],
            };
          }),
        };
      }
      if (isHost) { v.unusedCount = this.Q.filter(x => !this.used.has(x.id)).length; v.totalQuestions = this.Q.length; v.canUndo = this.history.length > 0; }
      return v;
    }

    // Aplică o acțiune; întoarce evenimentul (pentru animații) sau null
    apply(name, args = {}) {
      if (name === 'undo') {
        if (!this.history.length) return null;
        this.state = this.history.pop(); return { type: 'undo' };
      }
      const fn = this.actions[name]; if (!fn) return null;
      const snap = clone(this.state);
      const ev = fn.call(this, args);
      if (!ev) return null;
      if (!ev.silent && !ev.noUndo) { this.history.push(snap); if (this.history.length > 80) this.history.shift(); }
      return ev;
    }
    buzz(team) {
      const s = this.state;
      if (s.phase !== 'faceoff' || !s.buzz.open || s.buzz.winner || !OTHER[team]) return null;
      this.history.push(clone(s));
      s.buzz = { open: false, winner: team };
      s.faceoff = { first: team, turn: team, A: null, B: null };
      return { type: 'buzz', team };
    }
    // Apelat periodic de TV: oprește cronometrul finalei când expiră
    tick() {
      const f = this.state.fm;
      if (this.state.phase !== 'fm' || !f || f.stage !== 'run' || !f.timer.running) return null;
      if (this.fmRemaining() > 0) return null;
      this.fmEndRun(); f.timer.remaining = 0;
      return { type: 'fmTimeUp', noUndo: true };
    }
    resolveFaceoff(idx, ev) {
      const s = this.state, f = s.faceoff, t = f.turn;
      if (t === f.first) {
        if (idx === 0) { s.faceoffWinner = t; s.phase = 'choice'; ev.then = { type: 'faceoffWon', team: t }; return; }
        f.turn = OTHER[t]; ev.nextTurn = f.turn; return;
      }
      const rank = x => (x === -1 || x === null) ? 99 : x;
      const a = rank(f[f.first]), b = rank(f[t]);
      if (a === 99 && b === 99) { f.turn = null; ev.bothMissed = true; return; }
      const w = a < b ? f.first : t;
      s.faceoffWinner = w; s.phase = 'choice'; ev.then = { type: 'faceoffWon', team: w };
    }
  }

  const cleanNames = list => (Array.isArray(list) ? list : String(list || '').split(/[\n,]/))
    .map(x => String(x).trim().slice(0, 20)).filter(Boolean).slice(0, 8);

  Engine.prototype.actions = {
    setTeamName({ team, name }) {
      if (!this.state.teams[team]) return;
      this.state.teams[team].name = String(name || '').trim().slice(0, 24) || this.state.teams[team].name;
      return { type: 'names', silent: true };
    },
    setPlayers({ team, players }) {
      if (!this.state.teams[team]) return;
      this.state.teams[team].players = cleanNames(players);
      return { type: 'players', silent: true };
    },
    adjustScore({ team, delta }) {
      if (!this.state.teams[team]) return;
      this.state.teams[team].score = Math.max(0, this.state.teams[team].score + Number(delta || 0));
      return { type: 'score', team };
    },
    startGame() {
      const teams = this.state.teams; teams.A.score = 0; teams.B.score = 0;
      this.state = freshState(teams);
      this.state.questionIds = this.pick(ROUND_MULT.length);
      this.state.phase = 'teamIntro';
      return { type: 'teamIntro' };
    },
    beginRounds() {
      if (this.state.phase !== 'teamIntro') return;
      this.state.roundIdx = 0; this.state.phase = 'intro'; this.resetRound();
      return { type: 'intro', round: 0 };
    },
    swapQuestion() {
      const s = this.state; if (s.phase !== 'intro') return;
      const [id] = this.pick(1, s.questionIds); if (!id) return;
      s.questionIds[s.roundIdx] = id; this.resetRound();
      return { type: 'swap', silent: true };
    },
    showQuestion() {
      const s = this.state; if (s.phase !== 'intro' || s.questionShown) return;
      s.questionShown = true;
      return { type: 'showQuestion' };
    },
    openBuzzers() {
      const s = this.state; if (!['intro', 'faceoff'].includes(s.phase)) return;
      if (s.phase === 'intro') this.used.add(this.q.id);
      s.phase = 'faceoff'; s.questionShown = true; s.buzz = { open: true, winner: null }; s.faceoff = { first: null, turn: null, A: null, B: null };
      return { type: 'buzzOpen' };
    },
    manualBuzz({ team }) {
      const s = this.state; if (s.phase !== 'faceoff' || !OTHER[team]) return;
      s.buzz = { open: false, winner: team }; s.faceoff = { first: team, turn: team, A: null, B: null };
      return { type: 'buzz', team };
    },
    giveControl({ team }) {
      const s = this.state; if (!['faceoff', 'choice'].includes(s.phase) || !OTHER[team]) return;
      s.buzz.open = false; s.faceoffWinner = team; s.phase = 'choice';
      return { type: 'faceoffWon', team };
    },
    choose({ play }) {
      const s = this.state; if (s.phase !== 'choice') return;
      s.control = play ? s.faceoffWinner : OTHER[s.faceoffWinner]; s.strikes = 0; s.phase = 'play';
      if (s.revealed.every(Boolean)) return this.award(s.control);
      return { type: 'control', team: s.control, play: !!play };
    },
    reveal({ idx }) {
      const s = this.state, q = this.q;
      if (!q || idx < 0 || idx >= q.answers.length || s.revealed[idx]) return;
      const pts = q.answers[idx].points * this.mult;
      if (s.phase === 'faceoff') {
        const t = s.faceoff.turn; if (!t) return;
        s.revealed[idx] = t; s.bank += pts; s.faceoff[t] = idx;
        const ev = { type: 'reveal', idx, points: pts }; this.resolveFaceoff(idx, ev); return ev;
      }
      if (s.phase === 'play') {
        s.revealed[idx] = s.control; s.bank += pts;
        if (s.revealed.every(Boolean)) return { type: 'reveal', idx, points: pts, then: this.award(s.control) };
        return { type: 'reveal', idx, points: pts };
      }
      if (s.phase === 'steal') {
        s.revealed[idx] = s.steal.team; s.bank += pts; s.steal.result = 'ok';
        return { type: 'reveal', idx, points: pts, then: { ...this.award(s.steal.team), steal: 'ok' } };
      }
      if (s.phase === 'roundEnd' || s.phase === 'gameOver') { s.revealed[idx] = 'late'; return { type: 'reveal', idx, points: 0, late: true }; }
    },
    strike() {
      const s = this.state;
      if (s.phase === 'faceoff') {
        const t = s.faceoff.turn; if (!t || s.faceoff[t] !== null) return;
        s.faceoff[t] = -1; const ev = { type: 'strike', count: 1, faceoff: true, team: t }; this.resolveFaceoff(-1, ev); return ev;
      }
      if (s.phase === 'play') {
        s.strikes = Math.min(MAX_STRIKES, s.strikes + 1);
        const ev = { type: 'strike', count: s.strikes, team: s.control };
        if (s.strikes >= MAX_STRIKES) { s.phase = 'steal'; s.steal = { team: OTHER[s.control], result: null }; ev.then = { type: 'steal', team: s.steal.team }; }
        return ev;
      }
      if (s.phase === 'steal') {
        s.steal.result = 'fail';
        return { type: 'strike', count: 1, steal: true, team: s.steal.team, then: { ...this.award(s.control), steal: 'fail' } };
      }
    },
    revealAll() {
      const s = this.state; if (!['roundEnd', 'gameOver'].includes(s.phase)) return;
      const idxs = s.revealed.map((r, i) => r ? -1 : i).filter(i => i >= 0);
      if (!idxs.length) return;
      idxs.forEach(i => s.revealed[i] = 'late');
      return { type: 'revealMany', idxs };
    },
    nextRound() {
      const s = this.state; if (s.phase !== 'roundEnd') return;
      if (s.roundIdx >= ROUND_MULT.length - 1) {
        s.phase = 'gameOver'; const { A, B } = s.teams;
        return { type: 'gameOver', winner: A.score === B.score ? null : (A.score > B.score ? 'A' : 'B') };
      }
      s.roundIdx++; s.phase = 'intro'; this.resetRound();
      return { type: 'intro', round: s.roundIdx };
    },
    newGame() {
      const teams = this.state.teams; teams.A.score = 0; teams.B.score = 0;
      this.state = freshState(teams); this.history = [];
      return { type: 'lobby' };
    },
    resetUsed() { this.used = new Set(); return { type: 'usedReset', silent: true }; },

    // ---- Regizor: sunete la comandă ----
    sfx({ name }) { if (!SFX_NAMES.includes(name)) return; return { type: 'sfx', name, noUndo: true }; },

    // ---- Banii rapizi ----
    fmSetup({ team }) {
      const s = this.state; if (!['gameOver', 'fmIntro'].includes(s.phase)) return;
      const { A, B } = s.teams;
      const t = OTHER[team] ? team : (A.score >= B.score ? 'A' : 'B');
      const pl = s.teams[t].players;
      const exclude = [...s.questionIds];
      s.fm = {
        team: t,
        players: [pl[0] || 'Jucătorul 1', pl[1] || pl[0] || 'Jucătorul 2'],
        qids: s.fm && s.fm.team ? s.fm.qids : this.pick(FM_Q, exclude),
        answers: [Array(FM_Q).fill(null), Array(FM_Q).fill(null)], texts: [Array(FM_Q).fill(''), Array(FM_Q).fill('')],
        player: 0, cur: 0, stage: 'ready', revealed: [0, 0], timer: { running: false, remaining: FM_TIME[0], startedAt: 0 },
      };
      const first = s.phase !== 'fmIntro';
      s.phase = 'fmIntro';
      return { type: 'fmIntro', silent: !first };
    },
    fmSetPlayers({ p1, p2 }) {
      const f = this.state.fm; if (this.state.phase !== 'fmIntro' || !f) return;
      if (p1) f.players[0] = String(p1).trim().slice(0, 20); if (p2) f.players[1] = String(p2).trim().slice(0, 20);
      return { type: 'fmPlayers', silent: true };
    },
    fmSwap({ i }) {
      const f = this.state.fm; if (this.state.phase !== 'fmIntro' || !f || !(i >= 0 && i < FM_Q)) return;
      const [id] = this.pick(1, [...this.state.questionIds, ...f.qids]); if (!id) return;
      f.qids[i] = id;
      return { type: 'fmSwap', silent: true };
    },
    fmStart() {
      const s = this.state; if (s.phase !== 'fmIntro' || !s.fm) return;
      s.fm.qids.forEach(id => this.used.add(id));
      s.phase = 'fm'; s.fm.player = 0; s.fm.stage = 'ready'; s.fm.cur = 0; s.fm.timer = { running: false, remaining: FM_TIME[0], startedAt: 0 };
      return { type: 'fmStart' };
    },
    fmTimer({ run }) {
      const f = this.state.fm; if (this.state.phase !== 'fm' || !f) return;
      if (run) {
        if (!['ready', 'run'].includes(f.stage) || f.timer.running || f.timer.remaining <= 0) return;
        f.stage = 'run'; f.timer.running = true; f.timer.startedAt = Date.now();
        return { type: 'fmTimerStart', noUndo: true };
      }
      if (!f.timer.running) return;
      this.fmStopTimer();
      return { type: 'fmTimerStop', noUndo: true };
    },
    fmAnswer({ idx, text }) {
      const f = this.state.fm; if (this.state.phase !== 'fm' || !f || !['ready', 'run'].includes(f.stage)) return;
      const q = this.fmQ(f.cur); idx = Number(idx);
      if (!(idx === -1 || (idx >= 0 && idx < q.answers.length))) return;
      if (f.player === 1 && idx >= 0 && f.answers[0][f.cur] === idx) return { type: 'fmDup', noUndo: true };
      f.answers[f.player][f.cur] = idx;
      if (idx < 0) f.texts[f.player][f.cur] = String(text || '').trim().slice(0, 24);
      const nx = this.fmNextOpen(f.cur);
      if (nx < 0) { this.fmEndRun(); return { type: 'fmRunDone' }; }
      f.cur = nx;
      return { type: 'fmAnswered' };
    },
    fmPass() {
      const f = this.state.fm; if (this.state.phase !== 'fm' || !f || !['ready', 'run'].includes(f.stage)) return;
      const nx = this.fmNextOpen(f.cur); if (nx < 0 || nx === f.cur) return;
      f.cur = nx;
      return { type: 'fmPass' };
    },
    fmFinishRun() {
      const f = this.state.fm; if (this.state.phase !== 'fm' || !f || !['ready', 'run'].includes(f.stage)) return;
      this.fmEndRun();
      return { type: 'fmRunDone' };
    },
    fmRevealNext() {
      const f = this.state.fm; if (this.state.phase !== 'fm' || !f || f.stage !== 'reveal') return;
      const p = f.player, i = f.revealed[p]; if (i >= FM_Q) return;
      f.revealed[p]++;
      const ev = { type: 'fmReveal', player: p, i, points: this.fmPoints(p, i), answered: f.answers[p][i] !== null };
      if (p === 1 && f.revealed[1] >= FM_Q) { f.stage = 'done'; ev.then = { type: 'fmResult', total: this.fmTotal(true), win: this.fmTotal(true) >= FM_TARGET }; }
      if (p === 1 && f.revealed[1] < FM_Q && this.fmTotal(true) >= FM_TARGET && !f.wonEarly) { f.wonEarly = true; ev.reached = true; }
      return ev;
    },
    fmNextPlayer() {
      const f = this.state.fm; if (this.state.phase !== 'fm' || !f || f.player !== 0 || f.stage !== 'reveal' || f.revealed[0] < FM_Q) return;
      f.player = 1; f.stage = 'ready'; f.cur = 0; f.timer = { running: false, remaining: FM_TIME[1], startedAt: 0 };
      return { type: 'fmPlayer2' };
    },
  };

  Engine.FM_TARGET = FM_TARGET;
  root.FeudEngine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
