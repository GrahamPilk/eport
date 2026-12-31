import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkIntake, toEmail, cloudflareSender, createIntake } from './intake.mjs';

const good = { name: 'Test Person', email: 'test@example.com', business: 'Example Co', goal: 'Sort my inbox', budget: 'Not sure yet', deadline: 'Within 30 days' };
const form = (o) => new URLSearchParams({ ...good, ...o });
const readBody = async (req) => { const c = []; for await (const x of req) c.push(x); return Buffer.concat(c); };

async function site(t, over = {}) {
  const dir = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'intake-')), 'box'), sent = [], logs = [];
  const box = createIntake({ dir, send: async (m) => { sent.push(m); }, log: (m) => logs.push(m), ...over });
  const srv = http.createServer((q, r) => box.handle(q, r, q.headers['x-ip'] || '1.1.1.1', readBody));
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  t.after(async () => { srv.close(); srv.closeAllConnections(); await box.flush(); await fs.rm(path.dirname(dir), { recursive: true, force: true }); });
  const url = `http://127.0.0.1:${srv.address().port}`;
  const post = (body, headers = {}) => fetch(url, { method: 'POST', redirect: 'manual', body: body.toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', Origin: url, ...headers } });
  const files = async () => { const n = await fs.readdir(dir).catch(() => []); return Promise.all(n.map(async (f) => ({ f, mode: (await fs.stat(path.join(dir, f))).mode & 0o777, ...JSON.parse(await fs.readFile(path.join(dir, f), 'utf8')) }))); };
  return { box, sent, logs, dir, url, post, files };
}

test('keeps optional questions optional and names a missing required one', () => {
  const { data } = checkIntake(form({}));
  assert.equal(data.business, 'Example Co'); assert.equal('website' in data, false); assert.equal('hours' in data, false);
  for (const k of Object.keys(good)) assert.match(checkIntake(form({ [k]: '  ' })).error, /Please fill in/);
});
test('rejects bad emails, made-up choices and long answers', () => {
  for (const email of ['nope', 'a@b', 'a b@c.com', 'a@b.com, c@d.com', '<a@b.com>']) assert.ok(checkIntake(form({ email })).error, email);
  for (const k of ['budget', 'deadline', 'hours', 'decider', 'talk']) assert.ok(checkIntake(form({ [k]: 'A million' })).error, k);
  assert.match(checkIntake(form({ goal: 'x'.repeat(3001) })).error, /too long/);
});
test('line breaks cannot get into the subject or reply address', () => {
  assert.doesNotMatch(toEmail(checkIntake(form({ business: 'Acme\r\nBcc: x@y.com' })).data).subject, /[\r\n]/);
  assert.ok(checkIntake(form({ email: 'a@b.com\r\nBcc: x@y.com' })).error);
});
test('only keeps card ids that look like card ids', () => {
  assert.equal(checkIntake(form({ card: '07' })).data.card, '07');
  assert.equal(checkIntake(form({ card: '<script>' })).data.card, undefined);
});
test('saves a private copy and sends one email', async (t) => {
  const s = await site(t), r = await s.post(form({ card: '01', hours: '5 to 10 hours' }));
  assert.equal(r.status, 200); await s.box.flush();
  assert.equal(s.sent.length, 1); assert.equal(s.sent[0].replyTo, 'test@example.com');
  assert.match(s.sent[0].text, /Sort my inbox/); assert.match(s.sent[0].text, /5 to 10 hours/); assert.match(s.sent[0].text, /NFC card\n01/);
  const [f] = await s.files(); assert.equal(f.mode, 0o600); assert.ok(f.sent); assert.equal(await s.box.status(), 'ok');
});
test('an email outage loses nothing: it is kept, retried, and sent once', async (t) => {
  let down = true; const sent = [];
  const s = await site(t, { send: async (m) => { if (down) throw new Error('down'); sent.push(m); } });
  assert.equal((await s.post(form({}))).status, 200); await s.box.flush();
  assert.equal(await s.box.status(), 'waiting to email'); assert.ok(s.logs.length); assert.ok(!s.logs.join().includes('Sort my inbox'));
  down = false; await s.box.flush(); await s.box.flush();
  assert.equal(sent.length, 1); assert.equal(await s.box.status(), 'ok');
});
test('if the disk fails, it only says "sent" when the email really went', async (t) => {
  const bad = path.join(os.tmpdir(), `intake-file-${process.pid}`); await fs.writeFile(bad, 'x'); t.after(() => fs.rm(bad));
  let s = await site(t, { dir: path.join(bad, 'nope') }); assert.equal((await s.post(form({}))).status, 200); assert.equal(s.sent.length, 1);
  s = await site(t, { dir: path.join(bad, 'nope'), send: async () => { throw new Error('down'); } });
  const r = await s.post(form({})); assert.equal(r.status, 502); assert.equal((await r.json()).ok, undefined);
});
test('bots, other sites, floods and huge bodies save nothing', async (t) => {
  const s = await site(t);
  assert.equal((await s.post(form({ leave_empty: 'x' }))).status, 200);
  assert.equal((await s.post(form({}), { Origin: 'https://evil.test' })).status, 403);
  assert.equal((await s.post(form({}), { Origin: 'null' })).status, 403);
  assert.equal((await s.post(form({ goal: 'x'.repeat(30000) }))).status, 413);
  assert.equal((await fetch(s.url)).status, 405);
  assert.equal((await s.files()).length, 0);
  for (let i = 0; i < 5; i++) assert.equal((await s.post(form({}))).status, 200);
  assert.equal((await s.post(form({}))).status, 429);
  assert.equal((await s.post(form({}), { 'x-ip': '2.2.2.2' })).status, 200);
});
test('works without JavaScript', async (t) => {
  const s = await site(t), ok = await s.post(form({}), { Accept: 'text/html' });
  assert.equal(ok.status, 303); assert.equal(ok.headers.get('Location'), '/start/thanks');
  const bad = await s.post(form({ name: '' }), { Accept: 'text/html' });
  assert.equal(bad.status, 400); assert.match(await bad.text(), /Your name/);
});
test('talks to Cloudflare the way its docs say, and treats a refusal as a failure', async () => {
  assert.equal(cloudflareSender({ account: '', token: '', to: '' }), null);
  let call; const mk = (reply, status = 200) => cloudflareSender({ account: 'acc', token: 'tok', to: 'inbox@example.com', fetchFn: async (u, o) => { call = { u, o }; return Response.json(reply, { status }); } });
  await mk({ success: true, result: { permanent_bounces: [] } })(toEmail(checkIntake(form({})).data));
  assert.equal(call.u, 'https://api.cloudflare.com/client/v4/accounts/acc/email/sending/send'); assert.equal(call.o.headers.Authorization, 'Bearer tok');
  const b = JSON.parse(call.o.body); assert.equal(b.to, 'inbox@example.com'); assert.equal(b.reply_to, 'test@example.com'); assert.equal(b.from.address, 'website@form.grahampilkington.com');
  await assert.rejects(mk({ success: false, errors: [{ code: 1, message: 'no' }] }, 403)({}), /403/);
  await assert.rejects(mk({ success: true, result: { permanent_bounces: ['inbox@example.com'] } })({}));
});
