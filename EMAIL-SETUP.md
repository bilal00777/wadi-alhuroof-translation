# Email marketing setup

How it works: `email.html` -> Cloudflare Worker -> Google Apps Script -> Gmail -> client

No Gmail app password and no paid Google API key are needed.
Do the steps in order.

## The values you need
| Value | Where you get it | Where it goes |
|---|---|---|
| SECRET | You make it up (30+ random letters and numbers) | Apps Script property `SECRET` and Worker secret `SCRIPT_SECRET` |
| Web app URL | Apps Script, after Deploy (ends in `/exec`) | Worker secret `SCRIPT_URL` |
| Firebase apiKey | `js/firebase-config.js` (already there) | Worker variable `FIREBASE_API_KEY` |
| Worker URL | Cloudflare, after creating the Worker | `js/email-config.js` |

## 1. Google Apps Script
1. Sign in to the Google account that should SEND the emails (for example info@wadialhuroof.com).
2. Open https://script.google.com and click **New project**.
3. Delete the sample code, paste all of `apps-script/Code.gs`, and save.
4. **Project Settings (gear) -> Script properties -> Add**: name `SECRET`, value = your secret.
5. Back in the editor, choose the function **authorise**, click **Run**, and allow the permission.
6. **Deploy -> New deployment -> type: Web app**. Execute as: **Me**. Who has access: **Anyone**.
7. Copy the **Web app URL**.

After any change to the code: **Deploy -> Manage deployments -> Edit -> New version -> Deploy**.

## 2. Cloudflare Worker
1. Sign in at https://dash.cloudflare.com (a free account is enough to start).
2. **Workers & Pages -> Create -> Worker**. Name it `wadi-email`, then **Deploy**.
3. **Edit code**, delete everything, paste all of `worker/worker.js`, then **Deploy**.
4. Open the Worker's **Settings -> Variables and Secrets** and add:

| Name | Type | Value |
|---|---|---|
| `ALLOWED_ORIGIN` | Text | `https://bilal00777.github.io` (no slash or folder at the end) |
| `ALLOWED_EMAILS` | Text | the sign-in emails allowed to send, separated by commas |
| `FIREBASE_API_KEY` | Text | `apiKey` from `js/firebase-config.js` |
| `SCRIPT_URL` | Secret | the Web app URL from step 1 |
| `SCRIPT_SECRET` | Secret | the same value as `SECRET` |

5. Deploy, then copy the Worker URL (`https://wadi-email.something.workers.dev`).

## 3. Your project
1. Put the Worker URL in `js/email-config.js`.
2. Copy the new and changed files into your project folder:
   - New: `email.html`, `css/email.css`, `js/email.js`, `js/email-config.js`, `js/email-template.js`,
     `worker/worker.js`, `apps-script/Code.gs`, `EMAIL-SETUP.md`
   - Changed: `js/firebase.js`, `index.html`, `firestore.rules`

## 4. Firebase rules (required, or nothing will save)
In **Firebase -> Firestore Database -> Rules**, add these inside the same block as `documents`.
Keep your own team emails; do not paste the example emails from the file over them.

    match /mkt_clients/{docId} { allow read, write: if isTeam(); }
    match /mkt_log/{docId}     { allow read, write: if isTeam(); }
    match /mkt_optout/{docId}  { allow read, write: if isTeam(); }

Click **Publish**.

## 5. Upload and test
    git add .
    git commit -m "Add email marketing page"
    git push

Open your GitHub Pages address followed by `/email.html`, sign in,
enter a company name, and click **Send test to me**. Check the inbox and spam folder.

To test on your computer instead: run `python -m http.server 8000`, add `http://localhost:8000`
to `ALLOWED_ORIGIN` (separate with a comma). The logo shows in sent emails only from the GitHub Pages address.

## Daily use
1. **+ New client**, enter the company name.
2. Paste the email list (`name, email` per line) or import a CSV file. In Excel use Save As -> CSV UTF-8.
3. Pick a template or write your own topic, then **Save client**.
4. **Send test to me**, then **Send to list**. Keep the page open until it finishes.

- A contact is not sent the same subject twice. To send a new campaign, change the subject.
- **unconfirmed** means no clear reply came back. Check Gmail Sent before doing anything.
- When someone unsubscribes (by email), add the address under **Unsubscribed**.

## Limits
Apps Script allows about 100 recipients a day on @gmail.com and 1,500 on Google Workspace.
Email only businesses you have a proper reason to contact.
