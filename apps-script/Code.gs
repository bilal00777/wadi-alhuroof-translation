/* Google Apps Script: sends one email from the account that deploys it.
   Project Settings -> Script properties: add SECRET. */
function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
    if (!secret || d.secret !== secret) return reply({ ok: false, error: 'Wrong script secret' });
    if (MailApp.getRemainingDailyQuota() < 1) return reply({ ok: false, error: 'Daily Gmail limit reached' });

    MailApp.sendEmail({
      to: d.to,
      subject: d.subject,
      body: d.text || '',
      htmlBody: d.html,
      name: 'Wadi Alhuroof Translation Services',
      replyTo: 'info@wadialhuroof.com'
    });
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err.message || err) });
  }
}

/* Run this once from the editor to give the script permission to send. */
function authorise() {
  Logger.log('Emails left today: ' + MailApp.getRemainingDailyQuota());
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
