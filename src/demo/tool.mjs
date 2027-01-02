// The review tool. Shows the drafts, plays the moment behind each one, and runs the checks again on every keystroke.
import { index, checkAll, leftOut, explain, clock, who, said, find } from './check.mjs';

const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (v != null && v !== false) k in n && !k.includes('-') ? (n[k] = v) : n.setAttribute(k, v); n.append(...kids.filter((x) => x != null && x !== false)); return n; };
const icon = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
const PLAY = 'M4 2h3v2h3v2h3v2h3v4h-3v2h-3v2H7v2H4z', PAUSE = 'M4 2h4v16H4zM12 2h4v16h-4z', TICK = 'M3 10l5 5L17 5', CROSS = 'M4 4l12 12M16 4L4 16';
const low = (w) => w.toLowerCase().replace(/[’]/g, "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

// Plays the recording. A short one is unpacked into memory first, so a jump always lands and the time shown is the time you hear.
// Browsers can ignore or lose a jump in a streamed file, so streaming is only for long recordings, which would fill the memory, and for when unpacking fails.
const SHORT = 10 * 60;
function sound(src, secs, change) {
  let at = 0, until = null, on = false, turn = 0, buf = null, ctx = null, node = null, t0 = 0, stream = null, landed = false, timer = 0;
  const now = () => (on && node ? Math.min(until ?? secs, at + ctx.currentTime - t0) : on && landed ? stream.currentTime : at);
  const halt = () => { at = now(); turn++; on = landed = false; clearInterval(timer); if (node) { node.onended = null; node.stop(); node.disconnect(); node = null; } stream?.pause(); };
  const pause = () => { halt(); change(); };
  const streaming = () => { if (stream) return; stream = new Audio(src); stream.preload = 'auto'; stream.onended = () => landed && pause(); stream.onpause = () => on && landed && pause(); };
  const unpack = async () => {
    const bytes = src.startsWith('data:') ? Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer : await fetch(src).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`The sound answered ${r.status}`))));
    buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes);
  };
  const ready = secs > SHORT ? Promise.resolve(streaming()) : unpack().catch(streaming);
  const begin = () => {
    if (buf && ctx) { node = ctx.createBufferSource(); node.buffer = buf; node.connect(ctx.destination); node.onended = pause; t0 = ctx.currentTime; if (until === null) node.start(0, at); else node.start(0, at, until - at); return change(); }
    // Keep it muted until the jump has landed, so nobody hears the wrong part. After 15 seconds, play on and show the time it is really at.
    const mine = turn, since = Date.now(); stream.muted = true; stream.play().catch(() => mine === turn && pause());
    timer = setInterval(() => {
      if (landed) { if (until !== null && now() >= until) pause(); return; }
      if (!stream.readyState || stream.seeking) return;
      if (Math.abs(stream.currentTime - at) < 1 || Date.now() - since > 15000) { landed = true; stream.muted = false; change(); } else stream.currentTime = at;
    }, 50);
  };
  const play = (from = at > secs - 0.3 ? 0 : at, to = null) => {
    halt(); at = from; until = to; on = true; const mine = turn;
    // Phones only allow sound that starts in the tap itself, and "playback" keeps it audible with the ringer off, like any other player.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; ctx ??= new AudioContext(); ctx.resume().catch(() => {}); } catch { streaming(); }
    change(); ready.then(() => mine === turn && begin());
  };
  const seek = (t) => { const go = on; halt(); at = Math.max(0, Math.min(secs, t)); if (go) play(at); else change(); };
  return { now, play, pause, seek, get on() { return on; }, get waiting() { return on && !node && !landed; }, close() { halt(); ctx?.close(); } };
}

export function tool(root, set, { sneak, store } = {}) {
  const ix = index(set.transcript), outs = leftOut(ix, set.drafts.leave_out), W = ix.words;
  const secs = set.drafts.sections.map((s) => ({ ...s, items: s.items.map((i) => ({ ...i, was: { text: i.text, post: i.post, due: i.due }, yes: false })) }));
  const all = secs.flatMap((s) => s.items);
  if (store) try { const old = JSON.parse(localStorage.getItem(store) || '[]'); old.forEach((o, i) => all[i] && Object.assign(all[i], o)); } catch {}
  const save = () => { if (store) try { localStorage.setItem(store, JSON.stringify(all.map(({ text, post, due, yes }) => ({ text, post, due, yes })))); } catch {} };

  // Player
  const end = set.transcript.seconds; let mark = [], grab = null;
  const pi = icon(PLAY), play = el('button', { className: 'play', type: 'button', 'aria-label': 'Play the recording' }, pi);
  const time = el('div', { className: 'time' }), cv = el('canvas', { role: 'slider', tabIndex: 0, 'aria-label': 'Place in the recording', 'aria-valuemin': 0, 'aria-valuemax': Math.round(end) });
  const words = el('div', { className: 'words', tabIndex: 0, role: 'region', 'aria-label': 'Transcript' });
  const spans = W.map((w, i) => { const s = el('span', { className: 'w' }, w.w); s.onclick = () => hear(i, null); return s; });
  const isOut = (i) => outs.find((o) => i >= o.from && i <= o.to);
  let box = null, p = null, lastP = null, lastO = null;
  W.forEach((w, i) => {
    const o = isOut(i);
    if (o && o !== lastO) {
      const body = el('div', { className: 'body', hidden: true }), hide = el('div', { className: 'hide' });
      const b = el('button', { type: 'button' }, 'Show'); b.onclick = () => { body.hidden = !body.hidden; hide.hidden = !body.hidden; b.textContent = body.hidden ? 'Show' : 'Hide'; };
      words.append(el('div', { className: 'cut' }, hide, el('div', { className: 'say' }, el('span', {}, `Left out. ${who(ix, o.at)} asked at ${clock(W[o.at].s)}.`), b), body)); box = body; lastP = null;
    } else if (!o && lastO) { box = null; lastP = null; }
    lastO = o; const at = box || words;
    if (w.p !== lastP) { at.append(el('h4', {}, ix.speakers[w.p])); p = el('p'); at.append(p); lastP = w.p; }
    p.append(spans[i], ' ');
  });
  let on = -1;
  const draw = () => {
    const d = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (!w) return; cv.width = w * d; cv.height = h * d;
    const c = cv.getContext('2d'), ink = getComputedStyle(root).color; c.scale(d, d); c.fillStyle = ink;
    const n = Math.floor(w / 4), dur = end, t = snd.now();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * dur, pk = Math.max(...set.peaks.slice(Math.floor((i / n) * set.peaks.length), Math.max(Math.floor(((i + 1) / n) * set.peaks.length), Math.floor((i / n) * set.peaks.length) + 1)));
      const bh = Math.max(2, Math.round((pk * (h - 10)) / 2) * 2), y = Math.round((h - 6 - bh) / 2), cut = outs.some((o) => a >= W[o.from].s && a <= W[o.to].e);
      if (cut) { for (let k = 0; k < h - 6; k += 4) c.fillRect(i * 4 + ((k / 4) % 2) * 2, k, 2, 2); continue; }
      if (a <= t) c.fillRect(i * 4, y, 3, bh); else for (let k = 0; k < bh; k += 2) c.fillRect(i * 4 + ((k / 2) % 2 ? 1 : 0), y + k, 2, 1);
      if (mark.some(([x, z]) => a >= W[x].s - 0.4 && a <= W[z].e)) c.fillRect(i * 4, h - 4, 4, 4);
    }
    const x = Math.max(0, Math.min(w - 4, Math.round((t / dur) * w) - 2)); c.clearRect(x - 3, 0, 10, h - 6); c.fillRect(x, 0, 4, h - 6);
  };
  let frame = 0;
  const tick = () => {
    cancelAnimationFrame(frame); const t = snd.now();
    let a = 0, b = W.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (W[m].s <= t + 0.05) a = m; else b = m - 1; }
    if (a !== on) { spans[on]?.classList.remove('on'); on = a; spans[a].classList.add('on'); if (snd.on || grab) show(spans[a]); }
    const of = `${clock(t)} of ${clock(end)}`; time.textContent = snd.waiting ? `${of}, loading the sound` : `${of}${set.note ? `, ${set.note}` : ''}`;
    if (cv.getAttribute('aria-valuetext') !== of) { cv.setAttribute('aria-valuenow', Math.round(t)); cv.setAttribute('aria-valuetext', of); }
    draw(); if (snd.on) frame = requestAnimationFrame(tick);
  };
  const show = (n) => { const r = n.getBoundingClientRect(), b = words.getBoundingClientRect(); if (r.height && (r.top < b.top + 40 || r.bottom > b.bottom - 60)) words.scrollTop += r.top - b.top - b.height / 3; };
  const snd = sound(set.audio, end, () => { pi.firstChild.setAttribute('d', snd.on ? PAUSE : PLAY); play.setAttribute('aria-label', snd.on ? 'Pause' : 'Play the recording'); tick(); });
  play.onclick = () => (snd.on ? snd.pause() : snd.play());
  const hear = (from, to) => snd.play(Math.max(0, W[from].s - 0.12), to == null ? null : W[to].e + 0.25);
  // Drag the sound bar: it goes quiet and follows the pointer, then carries on from there if it was playing. Scrolling the page past it on a phone puts it back.
  const spot = (e) => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(end - 0.5, ((e.clientX - r.left) / r.width) * end)); };
  const drop = (t) => { const g = grab; grab = null; snd.seek(t ?? g.from); if (g.on) snd.play(); };
  cv.onpointerdown = (e) => { if (e.button || grab) return; grab = { on: snd.on, from: snd.now(), id: e.pointerId }; cv.setPointerCapture(e.pointerId); if (snd.on) snd.pause(); snd.seek(spot(e)); };
  cv.onpointermove = (e) => { if (grab?.id === e.pointerId) snd.seek(spot(e)); };
  cv.onpointerup = (e) => { if (grab?.id === e.pointerId) drop(spot(e)); };
  cv.onpointercancel = (e) => { if (grab?.id === e.pointerId) drop(); };
  cv.onkeydown = (e) => { const t = { ArrowLeft: snd.now() - 5, ArrowDown: snd.now() - 5, ArrowRight: snd.now() + 5, ArrowUp: snd.now() + 5, Home: 0, End: end - 0.5 }[e.key]; if (t === undefined) return; e.preventDefault(); snd.seek(Math.min(end - 0.5, t)); };
  const light = (sp) => { mark = sp; spans.forEach((s, i) => s.classList.toggle('src', sp.some(([a, b]) => i >= a && i <= b))); if (sp.length && !snd.on) show(spans[sp[0][0]]); draw(); };

  // Drafts
  const count = el('p', { role: 'status' }), copy = el('button', { type: 'button', className: 'btn' }, 'Copy', el('span', { className: 'wide' }, '\u00a0approved')), yesAll = el('button', { type: 'button', className: 'btn ghost' }, 'Approve all');
  const right = el('div', { className: 'right' });
  const rows = [];
  const editor = (it, key, cls, label) => {
    const n = el('div', { className: `edit ${cls}`, role: 'textbox', 'aria-label': label, 'aria-multiline': 'true', spellcheck: false, tabIndex: 0 }); n.contentEditable = 'plaintext-only'; if (n.contentEditable !== 'plaintext-only') n.contentEditable = 'true';
    n.textContent = it[key]; n.oninput = () => { it[key] = n.textContent.replace(/\s+/g, ' ').trim(); it.yes = false; recheck(); save(); };
    n.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); n.blur(); } if (e.key === 'Escape') n.blur(); }; n.onpaste = (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' ')); };
    return n;
  };
  secs.forEach((s, si) => {
    const h = el('section', { className: 'sec' }, el('h3', {}, s.heading));
    s.items.forEach((it, k) => {
      const t = editor(it, 'text', 't', `${s.heading}, draft ${k + 1}`), po = it.post ? editor(it, 'post', 'p', `${s.heading}, post ${k + 1}`) : null;
      const box = el('button', { className: 'tick', type: 'button', role: 'checkbox' }, icon(TICK)), meta = el('div', { className: 'meta' }), why = el('div', { className: 'why', hidden: true, role: 'status' });
      const row = el('div', { className: `item ${s.kind}` }, box, el('div', {}, el('div', { className: 'main' }, t, po, meta), why));
      box.onclick = () => { if (!rows.find((r) => r.it === it).res.ok) return; it.yes = !it.yes; paint(); save(); };
      row.onmouseenter = () => { const r = rows.find((x) => x.it === it); if (!snd.on) light(r.res.spans); };
      rows.push({ it, s, si, k, t, po, box, meta, why, row, res: null, sig: '' }); h.append(row);
    });
    right.append(h);
  });
  const undo = (r) => { Object.assign(r.it, r.it.was); r.t.textContent = r.it.text; if (r.po) r.po.textContent = r.it.post; recheck(); save(); sync(); };
  const compare = (p, claim) => { const have = new Set(claim.split(/\s+/).map(low)); const n = el('p', {}, 'The recording says: “'); said(ix, p.near.from, p.near.to).split(' ').forEach((w, i) => { n.append(i ? ' ' : '', have.has(low(w)) ? w : el('mark', {}, w)); }); n.append('”'); return n; };
  function paint() {
    for (const r of rows) {
      const { it, res } = r, held = !res.ok; if (held) it.yes = false;
      r.row.classList.toggle('held', held); r.box.setAttribute('aria-checked', String(it.yes)); r.box.setAttribute('aria-label', held ? 'Held back' : 'Approve this draft'); r.box.disabled = held; r.box.firstChild.firstChild.setAttribute('d', held ? CROSS : TICK);
      const sig = JSON.stringify([res, it.owner, it.due]); if (sig === r.sig) continue; r.sig = sig;
      r.meta.replaceChildren(); r.why.hidden = !held;
      if (r.s.kind === 'task') r.meta.append(el('span', { className: 'tag' }, it.owner || 'No name given'), el('span', { className: 'tag' }, it.due || 'No date said'));
      const merged = []; [...res.spans].sort((a, b) => a[0] - b[0]).forEach(([a, b]) => { const l = merged.at(-1); if (l && W[a].s - W[l[1]].e < 1.5) l[1] = Math.max(l[1], b); else merged.push([a, b]); });
      (r.s.kind === 'chapter' ? merged.slice(0, 1) : merged).forEach(([a, b]) => {
        const label = r.s.kind === 'clip' ? `${clock(W[a].s)} to ${clock(W[b].e)}, ${Math.round(W[b].e - W[a].s)} seconds` : clock(W[a].s);
        const x = el('button', { type: 'button', className: 'at', 'aria-label': `Hear ${label}` }, icon(PLAY), label); x.onclick = () => { light(res.spans); hear(a, b); }; r.meta.append(x);
      });
      if (held) {
        const edited = it.text !== it.was.text || it.post !== it.was.post || it.due !== it.was.due;
        r.why.replaceChildren(el('b', {}, 'Held back'), ...res.problems.map((p) => (p.code === 'said' && p.near ? compare(p, p.claim) : el('p', {}, explain(ix, p)))));
        const near = res.problems.find((p) => p.near && p.code !== 'out')?.near; if (near) { const b = el('button', { type: 'button' }, `Hear it at ${clock(W[near.from].s)}`); b.onclick = () => { light([[near.from, near.to]]); hear(near.from, near.to); }; r.why.append(b, ' '); }
        if (edited) { const b = el('button', { type: 'button' }, 'Undo'); b.onclick = () => undo(r); r.why.append(b); }
      }
    }
    const yes = rows.filter((r) => r.it.yes).length, held = rows.filter((r) => !r.res.ok).length;
    count.textContent = `${yes} of ${rows.length} approved${held ? `, ${held} held back` : ''}`; copy.disabled = !yes; yesAll.disabled = rows.every((r) => r.it.yes || !r.res.ok);
  }
  function recheck() { const res = checkAll(ix, secs, outs); for (const r of rows) r.res = res[r.si][r.k]; paint(); }
  yesAll.onclick = () => { rows.forEach((r) => { if (r.res.ok) r.it.yes = true; }); paint(); save(); };
  const text = () => secs.map((s) => { const l = rows.filter((r) => r.s === s && r.it.yes).map(({ it, res }) => { const a = res.spans[0]?.[0], b = res.spans[0]?.[1];
    if (s.kind === 'clip') return `${it.text} (${clock(W[a].s)} to ${clock(W[b].e)})\n${it.post}`; if (s.kind === 'chapter') return `${clock(W[a].s)} ${it.text}`; if (s.kind === 'quote') return `“${it.text}”`;
    if (s.kind === 'task') return `${it.owner}: ${it.text}${it.due ? ` (${it.due})` : ''}`; return it.text; }); return l.length ? `${s.heading}\n${l.join('\n')}` : ''; }).filter(Boolean).join('\n\n');
  copy.onclick = async () => { const n = rows.filter((r) => r.it.yes).length; let ok = false; try { await navigator.clipboard.writeText(text()); ok = true; } catch { const a = el('textarea', { value: text() }); a.style.position = 'fixed'; a.style.opacity = 0; root.append(a); a.select(); try { ok = document.execCommand('copy'); } catch {} a.remove(); } copy.textContent = ok ? `Copied ${n}` : 'Copy was blocked'; setTimeout(() => copy.replaceChildren('Copy', el('span', { className: 'wide' }, '\u00a0approved')), 1800); };

  // Demo only: buttons that plant a mistake
  const btns = []; const sync = () => btns.forEach(([b, r, m]) => b.setAttribute('aria-pressed', String(Object.entries(m.set).every(([k, v]) => r.it[k] === v))));
  let strip = null;
  if (sneak) {
    strip = el('div', { className: 'sneak' }, el('b', {}, 'Try to sneak a mistake past it'), el('div', {}, ...sneak.map((m) => {
      const r = rows.find((x) => x.s.id === m.section && x.k === m.item), b = el('button', { type: 'button', 'aria-pressed': 'false' }, m.label);
      b.onclick = () => { if (b.getAttribute('aria-pressed') === 'true') return undo(r); Object.assign(r.it, r.it.was, m.set); r.t.textContent = r.it.text; recheck(); sync(); r.row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); r.row.classList.remove('flash'); void r.row.offsetWidth; r.row.classList.add('flash'); const bad = r.res.problems[0]?.near; if (bad && r.res.problems[0].code !== 'out') light([[bad.from, bad.to]]); };
      btns.push([b, r, m]); return b;
    })), el('p', {}, 'It checks quotes, numbers, due dates and parts someone asked to cut. It won’t catch a wrong name or a changed meaning, so a person still approves every line.'));
  }
  right.addEventListener('input', sync);
  const tog = el('button', { type: 'button', className: 'toggle', 'aria-expanded': 'false' }, 'Transcript', el('span', {}, 'Show')); tog.onclick = () => { const o = words.classList.toggle('open'); tog.setAttribute('aria-expanded', String(o)); tog.lastChild.textContent = o ? 'Hide' : 'Show'; };
  const player = el('div', { className: 'player' }, el('div', { className: 'row' }, play, el('div', {}, el('div', { className: 'name' }, set.name), time)), cv);
  if (strip) right.prepend(strip);
  right.append(el('div', { className: 'bar' }, count, el('div', {}, yesAll, copy)));
  root.replaceChildren(el('div', { className: 'tool' }, el('div', { className: 'left' }, el('div', { className: 'stick' }, player, tog, words)), right));
  recheck(); tick(); spans[0].classList.remove('on'); on = -1;
  const ro = new ResizeObserver(draw); ro.observe(cv); const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener('change', draw); const mo = new MutationObserver(draw); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return { stop() { snd.close(); cancelAnimationFrame(frame); ro.disconnect(); mo.disconnect(); mq.removeEventListener('change', draw); }, rows, text, sound: snd };
}
