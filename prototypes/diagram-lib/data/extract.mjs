// Estrattore minimo PER I SOLI PROTOTIPI delle librerie dei diagrammi.
// Non è il parser dell'applicazione: copre solo quanto serve a produrre un grafo realistico dai documenti di spec/.
// Uso: node extract.mjs <cartella spec> [--synthetic N]  ->  scrive graph.json (e graph-large.json con --synthetic)
import fs from 'node:fs';
import path from 'node:path';

const specDir = path.resolve(process.argv[2] ?? '../../../spec');
const outDir = path.dirname(new URL(import.meta.url).pathname);

const stripCode = (lines) => {
  let inFence = false;
  return lines.map((l) => {
    if (l.startsWith('```')) { inFence = !inFence; return ''; }
    return inFence ? '' : l.replace(/`[^`]*`/g, '');
  });
};

const attrRe = /^- \*\*([^*]+):\*\*\s*(.*)$/;
const pad = (n) => String(Number(n)).padStart(3, '0');
const adrId = (n) => `ADR-${pad(n)}`;

function findRefs(text, ctxAdr) {
  const refs = [];
  const t = text
    .replace(/\[[^\]]*\]\(([^)]*)\)/g, (_, dest) => {
      const f = path.basename(dest.split('#')[0]);
      const anchor = (dest.split('#')[1] ?? '').toLowerCase();
      if (/^requirements\.md$/.test(f) && anchor.startsWith('req-')) refs.push(`Req-${anchor.slice(4)}`);
      const m = f.match(/^(?:ADR-)?(\d+)-/i);
      if (m) refs.push(anchor.match(/^d\d+$/) ? `${adrId(m[1])}/D${anchor.slice(1)}` : adrId(m[1]));
      return ' ';
    });
  for (const m of t.matchAll(/\bADR[- ](\d+)(?:[ /](D\d+))?\b/g)) refs.push(m[2] ? `${adrId(m[1])}/${m[2]}` : adrId(m[1]));
  const t2 = t.replace(/\bADR[- ]\d+(?:[ /]D\d+)?\b/g, ' ');
  for (const m of t2.matchAll(/\b(?:Req-|Requisito |Requirement )(\d+(?:\.\d+)*)\b/gi)) refs.push(`Req-${m[1]}`);
  if (ctxAdr) for (const m of t2.matchAll(/(?<![\w/])(D\d+)\b/g)) refs.push(`${ctxAdr}/${m[1]}`);
  return refs;
}

const elements = new Map(); // id -> {id, kind, title, attrs, decisions?, parent?}
const rawRels = []; // {from, to, type}

// --- requisiti
{
  const lines = stripCode(fs.readFileSync(path.join(specDir, 'requirements.md'), 'utf8').split('\n'));
  let cur = null, inAttrs = false;
  for (const l of lines) {
    const h = l.match(/^## (?:Requisito|Requirement) (\d+(?:\.\d+)*)\s*[-–—.:]\s*(.*?)\s*\.?\s*$/);
    if (h) {
      cur = { id: `Req-${h[1]}`, kind: 'requirement', number: h[1], title: h[2], attrs: {} };
      elements.set(cur.id, cur); inAttrs = true; continue;
    }
    if (!cur) continue;
    const a = inAttrs && l.match(attrRe);
    if (a) {
      cur.attrs[a[1]] = a[2];
      const refs = findRefs(a[2], null);
      for (const r of refs) rawRels.push({ from: cur.id, to: r, type: a[1].toLowerCase() });
      continue;
    }
    if (l.trim() !== '') inAttrs = false;
    for (const r of findRefs(l, null)) rawRels.push({ from: cur.id, to: r, type: 'citazione' });
  }
  for (const e of elements.values()) {
    const parts = e.number.split('.');
    for (let k = parts.length - 1; k > 0; k--) {
      const pid = `Req-${parts.slice(0, k).join('.')}`;
      if (elements.has(pid)) { e.parent = pid; break; }
    }
  }
}

// --- ADR
const adrDir = path.join(specDir, 'adr');
for (const f of fs.readdirSync(adrDir).filter((f) => /^(?:ADR-)?\d+-.*\.md$/i.test(f)).sort()) {
  const num = f.match(/^(?:ADR-)?(\d+)/i)[1];
  const id = adrId(num);
  const lines = stripCode(fs.readFileSync(path.join(adrDir, f), 'utf8').split('\n'));
  const title = lines[0].replace(/^# (?:ADR[- ]?\d+\s*[-–—.:]\s*)?/, '');
  const adr = { id, kind: 'adr', number: num, title, attrs: {}, decisions: [] };
  elements.set(id, adr);
  let inAttrs = true, owner = id, section = '';
  for (const l of lines.slice(1)) {
    const a = inAttrs && l.match(attrRe);
    if (a) {
      adr.attrs[a[1]] = a[2];
      for (const r of findRefs(a[2], id)) rawRels.push({ from: id, to: r, type: a[1].toLowerCase() });
      continue;
    }
    if (l.trim() !== '' && !l.startsWith('- **')) inAttrs = false;
    const h2 = l.match(/^## (.*)/);
    if (h2) { section = h2[1]; owner = id; }
    const d = l.match(/^#{2,3} D(\d+)\s*[-–—.:]\s*(.*)$/);
    if (d) {
      const did = `${id}/D${d[1]}`;
      adr.decisions.push({ id: did, n: Number(d[1]), title: d[2] });
      owner = did; continue;
    }
    if (/^### /.test(l) && !d) owner = /^Decision/i.test(section) ? owner : id;
    for (const r of findRefs(l, id)) rawRels.push({ from: owner, to: r, type: 'citazione' });
  }
  if (adr.decisions.length === 0) adr.decisions.push({ id: `${id}/D1`, n: 1, title: '(decisione unica)' });
}

// --- risoluzione: scarta autoriferimenti e riferimenti irrisolti; la relazione tipizzata nasconde la citazione
const exists = (x) => elements.has(x) || [...elements.values()].some((e) => e.decisions?.some((d) => d.id === x));
const unresolved = [];
const relMap = new Map();
for (const r of rawRels) {
  if (r.from === r.to) continue;
  if (!exists(r.to)) { unresolved.push(r); continue; }
  const pair = `${r.from}|${r.to}`;
  const prev = relMap.get(pair);
  if (!prev || (prev.type === 'citazione' && r.type !== 'citazione')) relMap.set(pair, r);
}
const relations = [...relMap.values()].map((r) => ({ key: `${r.from}>${r.type}>${r.to}`, ...r }));
const containment = [...elements.values()].filter((e) => e.parent)
  .map((e) => ({ key: `${e.parent}>contenimento>${e.id}`, from: e.parent, to: e.id, type: 'contenimento' }));

const graph = {
  source: path.relative(process.cwd(), specDir),
  elements: [...elements.values()],
  relations: [...relations, ...containment],
  unresolved,
};
fs.writeFileSync(path.join(outDir, 'graph.json'), JSON.stringify(graph, null, 2));
console.log(`graph.json: ${graph.elements.length} elementi, ${graph.relations.length} relazioni, ${unresolved.length} irrisolti`);

// --- grafo sintetico per la prova di carico (Requisito 16): 300 requisiti, 50 ADR
const synIdx = process.argv.indexOf('--synthetic');
if (synIdx > 0) {
  const R = 300, A = 50, els = [], rels = [];
  let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 1; i <= R; i++) {
    const number = i <= 60 ? String(i) : `${1 + ((i - 61) % 60)}.${1 + Math.floor((i - 61) / 60)}`;
    els.push({ id: `Req-${number}`, kind: 'requirement', number, title: `Requisito sintetico ${number}`, attrs: { 'Priorità': ['alta', 'media', 'bassa'][i % 3], 'Stato': ['✅ accettato', '🟡 proposto'][i % 2] } });
  }
  for (const e of els) if (e.number.includes('.')) {
    const pid = `Req-${e.number.split('.')[0]}`;
    rels.push({ key: `${pid}>contenimento>${e.id}`, from: pid, to: e.id, type: 'contenimento' });
  }
  for (let a = 1; a <= A; a++) {
    const id = adrId(a), nd = 1 + Math.floor(rnd() * 8);
    const decisions = Array.from({ length: nd }, (_, k) => ({ id: `${id}/D${k + 1}`, n: k + 1, title: `Decisione ${k + 1} dell'ADR ${a}` }));
    els.push({ id, kind: 'adr', number: pad(a), title: `ADR sintetico ${a}`, attrs: { 'Stato': '✅ accettato' }, decisions });
    for (let k = 0; k < 4; k++) {
      const req = els[Math.floor(rnd() * R)].id;
      const from = rnd() < 0.5 ? id : decisions[Math.floor(rnd() * nd)].id;
      rels.push({ key: `${from}>correlato>${req}`, from, to: req, type: 'correlato' });
    }
    if (a > 1 && rnd() < 0.6) {
      const other = adrId(1 + Math.floor(rnd() * (a - 1)));
      rels.push({ key: `${id}>presuppone>${other}`, from: id, to: other, type: 'presuppone' });
    }
  }
  const uniq = [...new Map(rels.map((r) => [r.key, r])).values()];
  fs.writeFileSync(path.join(outDir, 'graph-large.json'), JSON.stringify({ source: 'synthetic', elements: els, relations: uniq, unresolved: [] }));
  console.log(`graph-large.json: ${els.length} elementi, ${uniq.length} relazioni`);
}
