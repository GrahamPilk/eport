// The project form. Every request is saved to a private file first, then emailed,
// so a mail outage can't lose one. Unsent requests are retried until they go out.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { FIELDS } from '../src/intake-fields.mjs';

export const MAX_BODY = 20_000; // bytes

const oneLine = (s) => s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim();
const multiLine = (s) => s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').trim();
const isEmail = (s) => /^[^\s@<>",;:\\()[\]]+@[^\s@<>",;:\\()[\]]+\.[^\s@<>",;:\\()[\].]{2,}$/.test(s);
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** @param {URLSearchParams} form */
export function checkIntake(form) {
  if (form.get('leave_empty')) return { spam: true }; // real visitors never see this input
  const data = {};
  for (const f of FIELDS) {
    const raw = form.get(f.name) ?? '';
    const v = f.type === 'textarea' ? multiLine(raw) : oneLine(raw);
    if (!v) {
      if (f.required) return { error: `Please fill in "${f.label}".` };
      continue;
    }
    if (f.max && v.length > f.max) return { error: `"${f.label}" is too long (${f.max} characters at most).` };
    if (f.type === 'choice' && !f.options.includes(v)) return { error: `Please pick an answer for "${f.label}".` };
    if (f.type === 'email' && !isEmail(v)) return { error: 'That email address looks wrong.' };
    data[f.name] = v;
  }
  const card = form.get('card') ?? '';
  if (/^[\w-]{1,12}$/.test(card)) data.card = card;
  return { data };
}

export function toEmail(data) {
  const lines = FIELDS.filter((f) => data[f.name]).map((f) => `${f.label}\n${data[f.name]}`);
  if (data.card) lines.push(`NFC card\n${data.card}`);
  return {
    subject: `Project request: ${data.business}`,
    replyTo: data.email,
    text: lines.join('\n\n') + '\n\n--\nSent from the form on grahampilkington.com. Reply to answer them directly.\n',
  };
}

/** Sends through Cloudflare's Email Service. Free to an address you verified in Email Routing. */
export function cloudflareSender({ account, token, to, from = 'website@form.grahampilkington.com', fetchFn = fetch }) {
  if (!account || !token || !to) return null;
  return async (mail) => {
    const r = await fetchFn(`https://api.cloudflare.com/client/v4/accounts/${account}/email/sending/send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: { address: from, name: 'grahampilkington.com' }, to, reply_to: mail.replyTo, subject: mail.subject, text: mail.text }),
      signal: AbortSignal.timeout(15_000),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok || !out.success || out.result?.permanent_bounces?.length) {
      throw new Error(`HTTP ${r.status} ${(out.errors || []).map((e) => `${e.code} ${e.message}`).join('; ') || 'not accepted'}`);
    }
  };
}

export function createIntake({ dir, send, log = () => {}, perIp = 5, overall = 60, now = Date.now }) {
  const hits = new Map(); // ip → times in the last 10 minutes
  const done = new Set(); // emailed this run, even if the file couldn't be marked
  let all = [], busy = null;

  function limited(ip) {
    const t = now(), fresh = (a) => a.filter((x) => t - x < 600_000);
    all = fresh(all);
    for (const [k, v] of hits) { const f = fresh(v); if (f.length) hits.set(k, f); else hits.delete(k); }
    const mine = hits.get(ip) || [];
    if (mine.length >= perIp || all.length >= overall) return true;
    mine.push(t); all.push(t); hits.set(ip, mine);
    return false;
  }

  async function save(data) {
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    const file = path.join(dir, `${new Date(now()).toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(4).toString('hex')}.json`);
    await write(file, { at: new Date(now()).toISOString(), sent: null, data });
  }
  async function write(file, rec) { // whole file or nothing, readable only by the site user
    await fs.writeFile(`${file}.tmp`, JSON.stringify(rec, null, 2) + '\n', { mode: 0o600 });
    await fs.rename(`${file}.tmp`, file);
  }
  async function unsent() {
    const names = (await fs.readdir(dir).catch(() => [])).filter((n) => n.endsWith('.json')).sort();
    const out = [];
    for (const n of names) {
      const file = path.join(dir, n);
      try { const rec = JSON.parse(await fs.readFile(file, 'utf8')); if (!rec.sent && !done.has(file)) out.push({ file, rec }); }
      catch { log(`intake: can't read ${n}`); }
    }
    return out;
  }

  /** Email everything still waiting, oldest first. One run at a time. */
  function flush() {
    if (busy) return busy.then(() => flush());
    busy = (async () => {
      if (!send) return;
      for (const { file, rec } of await unsent()) {
        try { await send(toEmail(rec.data)); }
        catch (e) { log(`intake: email failed, will retry: ${e.message}`); return; } // never log the answers
        done.add(file);
        await write(file, { ...rec, sent: new Date(now()).toISOString() });
      }
    })().catch((e) => log(`intake: ${e.message}`)).finally(() => { busy = null; });
    return busy;
  }

  // The page's script asks for JSON. A browser without JavaScript gets a page.
  function answer(req, res, status, body) {
    const head = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    if (String(req.headers.accept || '').includes('application/json')) {
      res.writeHead(status, { ...head, 'content-type': 'application/json' });
      return res.end(JSON.stringify(body));
    }
    if (body.ok) { res.writeHead(303, { ...head, location: '/start/thanks' }); return res.end(); }
    res.writeHead(status, { ...head, 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Not sent</title><body style="font:18px/1.5 system-ui;margin:32px;max-width:36em"><h1>Not sent</h1><p>${esc(body.error)}</p><p>Go back to keep your answers and try again.</p>`);
  }

  async function handle(req, res, ip, readBody) {
    if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); return res.end(); }
    const origin = req.headers.origin;
    if (origin) {
      let host = ''; try { host = new URL(origin).host; } catch {}
      if (host !== req.headers.host) return answer(req, res, 403, { error: 'Please send the form from grahampilkington.com.' });
    }
    if (!String(req.headers['content-type'] || '').startsWith('application/x-www-form-urlencoded')) return answer(req, res, 415, { error: "That didn't send." });
    if (Number(req.headers['content-length'] || 0) > MAX_BODY) return answer(req, res, 413, { error: 'That message is too long.' });
    const { spam, error, data } = checkIntake(new URLSearchParams((await readBody(req, MAX_BODY)).toString('utf8')));
    if (spam) return answer(req, res, 200, { ok: true }); // don't tell bots they were caught
    if (error) return answer(req, res, 400, { error });
    if (limited(ip)) return answer(req, res, 429, { error: 'Too many tries. Please wait ten minutes.' });

    try { await save(data); }
    catch (e) { // disk trouble: the email is the only copy, so wait for it
      log(`intake: could not save a request: ${e.message}`);
      try { if (!send) throw new Error('email is not set up'); await send(toEmail(data)); }
      catch (e2) { log(`intake: email failed too: ${e2.message}`); return answer(req, res, 502, { error: "That didn't send." }); }
      return answer(req, res, 200, { ok: true });
    }
    answer(req, res, 200, { ok: true });
    flush();
  }

  return { handle, flush, status: async () => (!send ? 'email not set up' : (await unsent()).length ? 'waiting to email' : 'ok') };
}
