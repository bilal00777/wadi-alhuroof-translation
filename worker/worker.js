/* Cloudflare Worker: checks the signed-in team member, then passes the email to Apps Script.
   Settings (Worker -> Settings -> Variables and Secrets):
     ALLOWED_ORIGIN   https://YOUR-USERNAME.github.io   (no slash or folder at the end)
     ALLOWED_EMAILS   you@example.com,colleague@example.com
     FIREBASE_API_KEY apiKey from js/firebase-config.js
     SCRIPT_URL       Apps Script web app URL (ends in /exec)      -> Secret
     SCRIPT_SECRET    same value as SECRET in Apps Script          -> Secret   */
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim());
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Vary': 'Origin'
    };
    const reply = (status, data) => new Response(JSON.stringify(data), {
      status, headers: { ...cors, 'Content-Type': 'application/json' }
    });

    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'POST') return reply(405, { ok: false, error: 'Use POST' });

    const idToken = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (!idToken) return reply(401, { ok: false, error: 'Please sign in' });
    const check = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${env.FIREBASE_API_KEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken })
    });
    const account = check.ok ? (await check.json()).users?.[0] : null;
    if (!account) return reply(401, { ok: false, error: 'Sign-in not accepted' });
    const team = String(env.ALLOWED_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
    if (!team.includes(String(account.email || '').toLowerCase())) {
      return reply(403, { ok: false, error: 'Your email is not allowed to send' });
    }

    let body;
    try { body = await request.json(); } catch { return reply(400, { ok: false, error: 'Bad request' }); }
    const { to, subject, html, text } = body || {};
    if (!/^[^\s,;@]+@[^\s,;@]+\.[^\s,;@]+$/.test(to || '') || !subject || !html) {
      return reply(400, { ok: false, error: 'Missing or invalid email details' });
    }

    const res = await fetch(env.SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify({ to, subject, html, text, secret: env.SCRIPT_SECRET })
    });
    const out = await res.text();
    try { return reply(200, JSON.parse(out)); }
    catch { return reply(502, { ok: false, error: 'Apps Script did not answer correctly. Check SCRIPT_URL and access.' }); }
  }
};
