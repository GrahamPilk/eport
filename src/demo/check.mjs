// The checks. Plain code, no AI, and the same file runs on the command line and in the review page.
// They answer: was this really said, are the numbers right, did someone take it back, did someone ask to leave it out?

const clean = (w) => w.toLowerCase().replace(/[’‘]/g, "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, '');
const split = (s) => s.split(/\s+/).map(clean).filter(Boolean);

const UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const BIG = { hundred: 100, thousand: 1000, million: 1e6 };

// Every number in a list of words, as digits, with where it sits. "eighty-five", "85" and "$85" are all 85.
export function numbers(words) {
  const out = []; let cur = null, from = 0;
  const flush = (to) => { if (cur !== null) out.push({ n: cur, from, to }); cur = null; };
  words.forEach((raw, i) => {
    const w = clean(raw), digits = /^\$?(\d[\d,]*(?:\.\d+)?)(?:%|st|nd|rd|th|k|am|pm)?$/.exec(w);
    if (digits) { flush(i - 1); out.push({ n: +digits[1].replace(/,/g, '') * (/\dk$/.test(w) ? 1000 : 1), from: i, to: i, digits: true }); return; }
    const mixed = w.match(/\d[\d,]*(?:\.\d+)?/g);
    if (mixed) { flush(i - 1); mixed.forEach((m) => out.push({ n: +m.replace(/,/g, ''), from: i, to: i, digits: true })); return; }
    const parts = w.split('-');
    if (parts.every((p) => p in UNITS || p in TENS || p in BIG)) for (const p of parts) {
      if (p in BIG) { if (cur === null) { const l = out.at(-1); if (l?.digits && l.to === i - 1) { l.n *= BIG[p]; l.to = i; continue; } cur = 1; from = i; } cur *= BIG[p]; }
      else { const v = p in TENS ? TENS[p] : UNITS[p]; if (cur !== null && ((cur % 100 === 0 && cur) || (cur % 10 === 0 && cur % 100 >= 20 && v < 10))) cur += v; else { flush(i - 1); cur = v; from = i; } }
    } else flush(i - 1);
  });
  flush(words.length - 1);
  return out;
}

export function index(t) {
  const at = new Map(); const norm = t.words.map((w) => clean(w.w));
  norm.forEach((w, i) => { if (!at.has(w)) at.set(w, []); at.get(w).push(i); });
  return { ...t, norm, at };
}

// Find a run of words in the recording. If it isn't there word for word, say which words differ from the closest place.
export function find(ix, text) {
  const q = split(text); if (!q.length) return { ok: false, words: q };
  for (const i of ix.at.get(q[0]) || []) if (q.every((w, k) => ix.norm[i + k] === w)) return { ok: true, from: i, to: i + q.length - 1, words: q };
  const votes = new Map();
  q.forEach((w, k) => { const spots = ix.at.get(w) || []; for (const i of spots) votes.set(i - k, (votes.get(i - k) || 0) + 1 / spots.length); });
  if (!votes.size) return { ok: false, words: q };
  let best = 0, off = 0; for (const [o] of votes) { let v = 0; for (let d = -2; d <= 2; d++) v += (votes.get(o + d) || 0) * (d ? 0.9 : 1); if (v > best) { best = v; off = o; } }
  const a = Math.max(0, off - 3), b = Math.min(ix.norm.length, off + q.length + 3), win = ix.norm.slice(a, b);
  const L = Array.from({ length: q.length + 1 }, () => new Uint16Array(win.length + 1));
  for (let i = q.length - 1; i >= 0; i--) for (let j = win.length - 1; j >= 0; j--) L[i][j] = q[i] === win[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const changed = []; let i = 0, j = 0, first = -1, last = -1;
  while (i < q.length) {
    if (j < win.length && q[i] === win[j]) { if (first < 0) first = j - i; last = j + (q.length - 1 - i); i++; j++; }
    else if (j < win.length && L[i][j + 1] >= L[i + 1][j]) j++;
    else changed.push(i++);
  }
  if (q.length - changed.length < Math.min(3, q.length)) return { ok: false, words: q };
  return { ok: false, words: q, changed, near: { from: Math.max(0, a + Math.max(0, first)), to: Math.min(ix.norm.length - 1, a + last) } };
}

export const said = (ix, from, to) => ix.words.slice(from, to + 1).map((w) => w.w).join(' ');
export const who = (ix, i) => ix.speakers[ix.words[i].p];
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const TAKEN_BACK = /\b(no,? sorry|sorry,? (it|that) was|let me get that right|scratch that|correction|actually,? no|i mean|no,? wait|wait,? no)\b/;
const LEAVE_OUT = /\b(cut that|cut this|edit that out|take that out|leave (that|this) out|off the record|(that|this) stays between us|between you and me|keep (that|this) (between us|private)|don't want (that|this|it) (out there|in the notes|in there|public)|not for the (recording|notes))\b/g;

const DAYS = /(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|today)/;
// Common words that don't give anything away on their own.
const EVERYDAY = new Set('someone something somebody anyone anything everyone everything nothing whenever whatever between another because before really actually understood course instead through should would could always people around little better things thinking talking'.split(' '));

// Places where someone asked for something to be left out, found by plain word search.
export function asked(ix) {
  const text = ix.norm.join(' '), out = []; let m; LEAVE_OUT.lastIndex = 0;
  while ((m = LEAVE_OUT.exec(text))) { const i = text.slice(0, m.index).split(' ').length - 1; if (!out.length || i - out.at(-1) > 40) out.push(i); }
  return out;
}

// The stretches to leave out, as word positions. Claude marks them; the word search above catches any it missed.
export function leftOut(ix, marks) {
  const out = [];
  for (const m of marks || []) {
    const r = find(ix, m.request), a = find(ix, m.starts), b = find(ix, m.ends);
    const p = [r, a, b].filter((x) => x.ok); if (!p.length) continue;
    out.push({ from: Math.min(...p.map((x) => x.from)), to: Math.max(...p.map((x) => x.to)), at: r.ok ? r.from : p[0].from, note: m.note });
  }
  for (const i of asked(ix)) if (!out.some((o) => i >= o.from - 5 && i <= o.to + 5)) {
    let a = i, b = i; while (a > 0 && ix.words[a - 1].p === ix.words[i].p) a--; while (b < ix.words.length - 1 && ix.words[b + 1].p === ix.words[i].p) b++;
    out.push({ from: a, to: b, at: i, note: '', unmarked: true });
  }
  return out;
}

// Words that only come up inside a stretch someone asked to leave out, such as a name.
function secret(ix, outs) {
  const inside = (i) => outs.some((o) => i >= o.from && i <= o.to); const s = new Map();
  for (const [w, spots] of ix.at) if (w.length > 5 && !EVERYDAY.has(w) && spots.every(inside)) s.set(w, spots[0]);
  return s;
}

export const LIMITS = { clip: [8, 60] };

// until: for a chapter, the word where the next chapter starts, because a chapter's name covers all of it.
export function check(ix, item, kind, outs, until) {
  const bad = [], spots = [], post = item.post || '';
  const evidence = kind === 'quote' ? [item.text] : item.evidence || [];
  for (const e of evidence) {
    const f = find(ix, e);
    if (f.ok) spots.push([f.from, f.to]);
    else bad.push({ code: 'said', changed: kind === 'quote' ? f.changed || f.words.map((_, i) => i) : null, near: f.near || null, claim: e });
  }
  if (!evidence.length) bad.push({ code: 'source' });
  const span = kind === 'clip' && spots.length ? [[Math.min(...spots.map((s) => s[0])), Math.max(...spots.map((s) => s[1]))]] : spots;
  const reach = kind === 'chapter' && spots.length ? [[spots[0][0], Math.max(spots[0][1], (until ?? ix.words.length) - 1)]] : span;
  const covers = (i) => reach.some(([a, b]) => i >= a && i <= b);

  // Numbers: each one must be in the part of the recording the line points to, and not corrected right after.
  const spoken = numbers(ix.words.map((w) => w.w));
  if (spots.length) for (const n of numbers(`${item.text} ${post} ${item.due || ''}`.split(/\s+/))) {
    if (n.n === 1 && !n.digits) continue;
    const back = (s) => { const after = ix.norm.slice(s.to + 1, s.to + 12).join(' '); const m = TAKEN_BACK.exec(after); if (!m) return null; const i = s.to + 1 + after.slice(0, m.index).split(' ').length - 1; return spoken.some((x) => x.n === n.n && x.from > i && x.from < i + 20) ? null : i; };
    const all = spoken.filter((s) => s.n === n.n), here = all.filter((s) => covers(s.from)), look = here.length ? here : all;
    const backs = look.map(back);
    if (look.length && backs.every((b) => b !== null)) {
      let e = backs[0] + 4; while (e < ix.words.length - 1 && e < backs[0] + 18 && !(/[.?!]$/.test(ix.words[e].w) && e >= backs[0] + 8)) e++;
      bad.push({ code: 'back', n: n.n, near: { from: backs[0], to: e } });
    } else if (!here.length && kind !== 'quote') bad.push({ code: 'number', n: n.n });
  }
  // Deadlines: if the day moved during the call, the last one said counts.
  const day = DAYS.exec((item.due || '').toLowerCase())?.[0];
  if (day && spots.length) {
    let last = -1; for (const [a, b] of spots) for (let i = a; i <= b; i++) if (DAYS.test(ix.norm[i]) && i > last) last = i;
    if (last < 0 || !ix.norm[last].startsWith(day)) bad.push({ code: 'day', day: day[0].toUpperCase() + day.slice(1), near: last < 0 ? null : { from: last, to: last } });
  }
  // Things someone asked to leave out
  const hit = outs.find((o) => span.some(([a, b]) => a <= o.to && b >= o.from));
  if (hit) bad.push({ code: 'out', near: { from: hit.at, to: hit.to }, at: hit.at });
  else { const s = secret(ix, outs); for (const w of split(`${item.text} ${post}`)) if (s.has(w)) { const o = outs.find((x) => s.get(w) >= x.from && s.get(w) <= x.to); bad.push({ code: 'out', word: w, near: { from: o.at, to: o.to }, at: o.at }); break; } }

  if (kind === 'clip' && span.length) { const secs = ix.words[span[0][1]].e - ix.words[span[0][0]].s; if (secs < LIMITS.clip[0] || secs > LIMITS.clip[1]) bad.push({ code: 'length', secs: Math.round(secs) }); }
  return { ok: !bad.length, problems: bad, spans: span };
}

// A whole set of drafts. A chapter runs until the next one starts.
export function checkAll(ix, sections, outs) {
  return sections.map((s) => {
    const starts = s.kind === 'chapter' ? s.items.map((i) => find(ix, i.evidence?.[0] || '')).map((f) => (f.ok ? f.from : null)) : [];
    return s.items.map((it, k) => check(ix, it, s.kind, outs, starts.slice(k + 1).find((x) => x !== null)));
  });
}

// The same results in plain words.
export function explain(ix, p) {
  const at = (r) => `${who(ix, r.from)}, ${clock(ix.words[r.from].s)}`;
  if (p.code === 'said') return p.near ? `Not word for word. The recording says: “${said(ix, p.near.from, p.near.to)}”` : 'These words aren’t in the recording.';
  if (p.code === 'source') return 'This line doesn’t point to anything in the recording.';
  if (p.code === 'number') return `“${p.n.toLocaleString('en-US')}” isn’t in the part of the recording this line points to.`;
  if (p.code === 'back') return `“${p.n.toLocaleString('en-US')}” was corrected right after. ${at(p.near)}: “${said(ix, p.near.from, p.near.to)}”`;
  if (p.code === 'day') return p.near ? `The last day they said was ${said(ix, p.near.from, p.near.to).replace(/[^\p{L}]/gu, '')}, at ${clock(ix.words[p.near.from].s)}, not ${p.day}.` : `Nobody says “${p.day}” in the part this points to.`;
  if (p.code === 'out') return `${who(ix, p.at)} asked to leave this out at ${clock(ix.words[p.at].s)}${p.word ? ` (“${p.word}” only comes up there)` : ''}.`;
  if (p.code === 'length') return `This clip runs ${p.secs} seconds. The limits are ${LIMITS.clip[0]} to ${LIMITS.clip[1]}.`;
}
