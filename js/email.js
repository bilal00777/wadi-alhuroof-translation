import * as backend from './firebase.js';
import { WORKER_URL } from './email-config.js';
import { PRESETS, buildEmail, buildText, fill } from './email-template.js';

const $ = (s) => document.querySelector(s);
const EMAIL = /[^\s,;<>"']+@[^\s,;<>"']+\.[^\s,;<>"']+/;
const FIELDS = ['name', 'lang', 'subject', 'heading', 'message', 'button'];
const logoUrl = location.protocol === 'https:' ? new URL('assets/logo.png', location.href).href : '';

let user = null, clients = [], log = [], optouts = [], unsubs = [];
let currentId = null, sending = false, stopAsked = false, gateMessage = '';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* One contact per line, in any order: "Ahmed, ahmed@abc.com". Header rows are skipped. */
export function parseContacts(text) {
  const seen = new Set();
  const out = [];
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(EMAIL);
    if (!m) continue;
    const email = m[0].toLowerCase();
    if (seen.has(email)) continue;
    seen.add(email);
    const name = line.replace(m[0], '').split(/[,;\t]/).map((s) => s.replace(/["<>]/g, '').trim()).filter(Boolean)[0] || '';
    out.push({ name, email });
  }
  return out;
}

function form() {
  const c = { id: currentId };
  FIELDS.forEach((f) => { c[f] = $(`#${f}`).value.trim(); });
  c.contacts = parseContacts($('#contacts').value);
  return c;
}

function fillForm(c) {
  currentId = c.id;
  FIELDS.forEach((f) => { $(`#${f}`).value = c[f] || ''; });
  $('#lang').value = c.lang || 'en';
  $('#contacts').value = (c.contacts || []).map((x) => (x.name ? `${x.name}, ${x.email}` : x.email)).join('\n');
  refresh();
}

function newClient() {
  const { label, ...preset } = PRESETS.legal;
  fillForm({ id: uid(), name: '', contacts: [], ...preset });
}

/* A contact gets each subject once per client, so pressing Send twice is safe. */
const logId = (c, email) => encodeURIComponent(`${c.id}|${email}|${c.subject}`).replace(/\./g, '%2E').slice(0, 1400);

function audience(c) {
  const blocked = new Set(optouts.map((o) => o.id));
  const done = new Set(log.filter((l) => l.status !== 'failed').map((l) => l.id));
  const unsubscribed = c.contacts.filter((x) => blocked.has(x.email));
  const already = c.contacts.filter((x) => !blocked.has(x.email) && done.has(logId(c, x.email)));
  const ready = c.contacts.filter((x) => !blocked.has(x.email) && !done.has(logId(c, x.email)));
  return { ready, already, unsubscribed };
}

function refresh() {
  const c = form();
  const sample = c.contacts[0] || { name: '', email: 'client@example.com' };
  $('#previewSubject').textContent = fill(c.subject, sample, c);
  $('#preview').srcdoc = buildEmail(c, sample, logoUrl || 'assets/logo.png');
  const a = audience(c);
  $('#counts').textContent = `${a.ready.length} to send · ${a.already.length} already sent · ${a.unsubscribed.length} unsubscribed`;
  if (!sending) $('#btnSend').disabled = !a.ready.length;
}

function renderClients() {
  $('#clientList').innerHTML = clients.length
    ? [...clients].sort((a, b) => a.name.localeCompare(b.name)).map((c) => `
      <li data-id="${esc(c.id)}" class="${c.id === currentId ? 'current' : ''}">
        <div class="info" data-load tabindex="0" role="button"><b>${esc(c.name)}</b><small>${c.contacts.length} contacts · ${esc(c.subject)}</small></div>
        <button type="button" class="del" data-del aria-label="Delete">&times;</button>
      </li>`).join('')
    : '<li class="empty">No clients saved yet.</li>';
}

function renderLog() {
  const rows = log.filter((l) => l.clientId === currentId).sort((a, b) => b.at - a.at).slice(0, 100);
  $('#sentLog').innerHTML = rows.length
    ? rows.map((l) => `<li><div class="info"><b>${esc(l.email)}</b><small>${esc(l.subject)} · ${new Date(l.at).toLocaleString('en-GB')}${l.error ? ' · ' + esc(l.error) : ''}</small></div><span class="badge ${l.status}">${l.status}</span></li>`).join('')
    : '<li class="empty">Nothing sent for this client yet.</li>';
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

function errorText(e) {
  const code = (e && (e.code || e.message)) || '';
  if (/permission-denied/.test(code)) return 'Access denied. Publish the new Firestore rules (see EMAIL-SETUP.md).';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code)) return 'Wrong email or password.';
  return (e && e.message) || 'Something went wrong.';
}

async function save(quiet) {
  const c = form();
  if (!c.name) { toast('Enter the client company name.'); $('#name').focus(); return false; }
  try {
    await backend.setItem('mkt_clients', c.id, c);
    if (!quiet) toast('Client saved.');
    return true;
  } catch (e) { toast(errorText(e)); return false; }
}

/* Returns { status: 'sent' | 'failed' | 'unconfirmed', error } */
async function post(client, contact, subjectPrefix = '') {
  if (WORKER_URL.includes('YOUR-WORKER')) return { status: 'failed', error: 'Add your Worker address in js/email-config.js' };
  let res;
  try {
    const token = await backend.getIdToken();
    res = await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        to: contact.email,
        subject: subjectPrefix + fill(client.subject, contact, client),
        html: buildEmail(client, contact, logoUrl),
        text: buildText(client, contact)
      })
    });
  } catch (e) { return { status: 'unconfirmed', error: 'No reply. Check Gmail Sent.' }; }
  const data = await res.json().catch(() => null);
  if (!data) return { status: 'unconfirmed', error: 'Unclear reply. Check Gmail Sent.' };
  return data.ok ? { status: 'sent', error: '' } : { status: 'failed', error: data.error || `Error ${res.status}` };
}

async function sendTest() {
  const c = form();
  if (!c.subject || !c.message) return toast('Enter a subject and message first.');
  $('#btnTest').disabled = true;
  const r = await post(c, { name: c.contacts[0]?.name || '', email: user.email }, '[TEST] ');
  toast(r.status === 'sent' ? `Test sent to ${user.email}.` : r.error);
  $('#btnTest').disabled = false;
}

async function sendAll() {
  const c = form();
  if (!c.subject || !c.heading || !c.message) return toast('Enter the subject, heading and message.');
  const { ready } = audience(c);
  if (!ready.length || !confirm(`Send "${c.subject}" to ${ready.length} contact(s) of ${c.name}?`)) return;
  if (!(await save(true))) return;

  sending = true; stopAsked = false;
  $('#editor').disabled = true;
  $('#btnSend').disabled = true;
  $('#btnStop').hidden = false;
  let sent = 0, fails = 0, lastError = '';
  try {
    for (const [i, contact] of ready.entries()) {
      if (stopAsked) break;
      $('#progress').textContent = `Sending ${i + 1} of ${ready.length}…`;
      const id = logId(c, contact.email);
      const entry = { clientId: c.id, email: contact.email, subject: c.subject, by: user.email, at: Date.now() };
      // Recorded first: if the page closes mid-send, this contact is not emailed twice.
      await backend.setItem('mkt_log', id, { ...entry, status: 'unconfirmed', error: '' });
      const r = await post(c, contact);
      await backend.setItem('mkt_log', id, { ...entry, ...r });
      if (r.status === 'sent') { sent++; fails = 0; } else { fails++; lastError = r.error; }
      if (fails >= 3) break;
      await new Promise((ok) => setTimeout(ok, 1500));
    }
    $('#progress').textContent = `Finished: ${sent} of ${ready.length} sent.${lastError ? ' Last problem: ' + lastError : ''}`;
  } catch (e) {
    $('#progress').textContent = `Stopped: ${errorText(e)}`;
  } finally {
    sending = false;
    $('#editor').disabled = false;
    $('#btnStop').hidden = true;
    refresh();
  }
}

function onSignedIn(u) {
  user = u;
  document.body.classList.remove('locked');
  $('#userEmail').textContent = u.email;
  $('#loginPassword').value = '';
  const fail = (e) => toast(errorText(e));
  unsubs = [
    backend.watchCollection('mkt_clients', (l) => { clients = l; renderClients(); }, fail),
    backend.watchCollection('mkt_log', (l) => { log = l; renderLog(); refresh(); }, fail),
    backend.watchCollection('mkt_optout', (l) => {
      optouts = l;
      $('#optCount').textContent = `${l.length} address(es) will never be emailed.`;
      refresh();
    }, fail)
  ];
  newClient();
}

function onSignedOut() {
  unsubs.forEach((f) => f());
  unsubs = []; user = null; clients = []; log = []; optouts = []; stopAsked = true;
  document.body.classList.add('locked');
  newClient(); renderClients(); renderLog();
  $('#gateLoading').hidden = true;
  $('#loginForm').hidden = false;
  $('#loginError').textContent = gateMessage;
}

function init() {
  $('#preset').innerHTML = '<option value="">Choose a starting text…</option>' +
    Object.entries(PRESETS).map(([k, p]) => `<option value="${k}">${p.label}</option>`).join('');
  newClient(); renderClients(); renderLog();

  $('#editor').addEventListener('input', (e) => { if (e.target.id !== 'preset') refresh(); });
  $('#preset').addEventListener('change', (e) => {
    const p = PRESETS[e.target.value];
    if (!p) return;
    const { label, ...text } = p;
    fillForm({ ...form(), ...text });
    e.target.value = '';
  });
  $('#file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const found = parseContacts(await file.text());
    if (!found.length) toast('No email addresses found. Save Excel files as CSV first.');
    else {
      $('#contacts').value = found.map((x) => (x.name ? `${x.name}, ${x.email}` : x.email)).join('\n');
      refresh();
      toast(`${found.length} contacts imported.`);
    }
    e.target.value = '';
  });
  $('#btnNew').addEventListener('click', () => { if (!sending) { newClient(); renderClients(); renderLog(); } });
  $('#btnSave').addEventListener('click', () => { if (!sending) save(); });
  $('#btnTest').addEventListener('click', sendTest);
  $('#btnSend').addEventListener('click', sendAll);
  $('#btnStop').addEventListener('click', () => { stopAsked = true; $('#progress').textContent = 'Stopping…'; });
  $('#clientList').addEventListener('click', async (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li || sending) return;
    const c = clients.find((x) => x.id === li.dataset.id);
    if (e.target.closest('[data-del]')) {
      if (confirm(`Delete ${c.name} and its email list?`)) await backend.removeItem('mkt_clients', c.id).catch((x) => toast(errorText(x)));
    } else { fillForm(c); renderClients(); renderLog(); }
  });
  $('#btnOptout').addEventListener('click', async () => {
    const list = parseContacts($('#optout').value);
    if (!list.length) return toast('Enter an email address.');
    try {
      for (const x of list) await backend.setItem('mkt_optout', x.email, { at: Date.now(), by: user.email });
      $('#optout').value = '';
      toast('Added to the unsubscribed list.');
    } catch (e) { toast(errorText(e)); }
  });
  window.addEventListener('beforeunload', (e) => { if (sending) e.preventDefault(); });

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#loginError').textContent = '';
    try { await backend.signIn($('#loginEmail').value, $('#loginPassword').value); }
    catch (err) { $('#loginError').textContent = errorText(err); }
  });
  $('#btnSignOut').addEventListener('click', () => backend.logOut());

  if (!backend.configured) { $('#gateLoading').textContent = 'Add your Firebase settings in js/firebase-config.js.'; return; }
  backend.onUser((u) => (u ? onSignedIn(u) : onSignedOut()));
}

init();
