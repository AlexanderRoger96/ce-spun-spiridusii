// Folosire: npm run import -- "cale/catre/baza.xlsx"
// Coloane așteptate: ID întrebare | Întrebare | Poziție | Răspuns | Punctaj
const readXlsxFile = require('read-excel-file/node');
const fs = require('fs');
const path = require('path');
(async () => {
  const file = process.argv[2];
  if (!file) { console.log('Folosire: npm run import -- "baza.xlsx"'); process.exit(1); }
  const res = await readXlsxFile(file);
  const rows = Array.isArray(res) && res[0] && res[0].data ? res[0].data : res;
  const Q = new Map(); const warn = [];
  rows.forEach((r, i) => {
    const n = i + 1;
    if (n === 1) return;
    const [id, q, , a, p] = r;
    if (id == null && q == null) return;
    if (id == null || !q || a == null || p == null || isNaN(+p)) { warn.push(`Rândul ${n}: celulă goală sau punctaj invalid`); return; }
    if (!Q.has(id)) Q.set(id, { id, question: String(q).trim(), answers: [] });
    Q.get(id).answers.push({ text: String(a).trim(), points: Math.round(+p) });
  });
  const out = [];
  for (const d of Q.values()) {
    const sorted = [...d.answers].sort((x, y) => y.points - x.points);
    if (sorted.some((x, i) => x !== d.answers[i])) warn.push(`#${d.id}: răspunsuri nesortate după punctaj — reordonate`);
    if (d.answers.length > 8) warn.push(`#${d.id}: ${d.answers.length} răspunsuri (max 8) — păstrez primele 8`);
    if (d.answers.length < 3) warn.push(`#${d.id}: doar ${d.answers.length} răspunsuri`);
    const names = sorted.map(x => x.text.toLowerCase()); if (new Set(names).size !== names.length) warn.push(`#${d.id}: răspunsuri duplicate`);
    d.answers = sorted.slice(0, 8); out.push(d);
  }
  fs.writeFileSync(path.join(__dirname, '../data/questions.json'), JSON.stringify(out, null, 1));
  console.log(`✔ ${out.length} întrebări salvate în data/questions.json`);
  warn.forEach(w => console.log('  ⚠ ' + w));
})();
