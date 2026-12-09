// Motorul jocului: rulează pe ecranul TV (sursa de adevăr). Fără rețea, fără DOM.
(function (root) {
  const ROUND_MULT = [1, 1, 1, 1, 2, 2, 3]; // 7 runde: 5-6 duble, 7 triplă
  const MAX_STRIKES = 3;
  const OTHER = { A: 'B', B: 'A' };
  const clone = o => JSON.parse(JSON.stringify(o));

  function freshState(teams) {
    return {
      phase: 'lobby', // lobby | intro | faceoff | choice | play | steal | roundEnd | gameOver
      roundIdx: -1,
      questionIds: [],
      teams: teams || { A: { name: 'Echipa Roșie', score: 0 }, B: { name: 'Echipa Verde', score: 0 } },
      revealed: [],
      strikes: 0,
      bank: 0,
      buzz: { open: false, winner: null },
      faceoff: { first: null, turn: null, A: null, B: null },
      faceoffWinner: null,
      control: null,
      steal: { team: null, result: null },
      roundWinner: null,
      award: 0,
    };
  }

  class Engine {
    constructor(questions, saved) {
      this.Q = questions;
      this.QMAP = new Map(questions.map(q => [q.id, q]));
      this.state = (saved && saved.state) || freshState();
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
        revealed: this.q.answers.map(() => null), strikes: 0, bank: 0,
        buzz: { open: false, winner: null }, faceoff: { first: null, turn: null, A: null, B: null },
        faceoffWinner: null, control: null, steal: { team: null, result: null }, roundWinner: null, award: 0,
      });
    }
    award(team) {
      const s = this.state;
      s.teams[team].score += s.bank; s.award = s.bank; s.roundWinner = team; s.phase = 'roundEnd';
      return { type: 'award', team, amount: s.bank };
    }

    // Vedere publică (TV/echipe) sau de moderator (cu toate răspunsurile)
    view(isHost, presence) {
      const s = this.state, q = s.roundIdx >= 0 ? this.q : null;
      const v = { ...clone(s), multiplier: this.mult, totalRounds: ROUND_MULT.length, roundMults: ROUND_MULT, presence: presence || {}, question: null };
      delete v.questionIds;
      if (q) v.question = {
        id: q.id,
        text: (isHost || s.phase !== 'intro') ? q.question : null,
        count: q.answers.length,
        answers: q.answers.map((a, i) => (isHost || s.revealed[i]) ? { text: a.text, points: a.points } : null),
      };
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
      if (!ev.silent) { this.history.push(snap); if (this.history.length > 60) this.history.shift(); }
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

  Engine.prototype.actions = {
    setTeamName({ team, name }) {
      if (!this.state.teams[team]) return;
      this.state.teams[team].name = String(name || '').trim().slice(0, 24) || this.state.teams[team].name;
      return { type: 'names', silent: true };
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
      this.state.roundIdx = 0; this.state.phase = 'intro'; this.resetRound();
      return { type: 'intro', round: 0 };
    },
    swapQuestion() {
      const s = this.state; if (s.phase !== 'intro') return;
      const [id] = this.pick(1, s.questionIds); if (!id) return;
      s.questionIds[s.roundIdx] = id; this.resetRound();
      return { type: 'swap', silent: true };
    },
    openBuzzers() {
      const s = this.state; if (!['intro', 'faceoff'].includes(s.phase)) return;
      if (s.phase === 'intro') this.used.add(this.q.id);
      s.phase = 'faceoff'; s.buzz = { open: true, winner: null }; s.faceoff = { first: null, turn: null, A: null, B: null };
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
  };

  root.FeudEngine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
