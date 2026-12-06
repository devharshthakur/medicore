// Local-only inbox delivery for invented data: a Mailpit container captures
// every message through its HTTP API and never relays externally. Production
// email delivery remains a deployment blocker.

const inboxUrl = process.env.MAIL_INBOX_URL;
const sender = process.env.MAIL_SENDER ?? 'no-reply@medcore.local';

export async function sendLocalMail({ to, subject, text }: { to: string; subject: string; text: string }): Promise<void> {
  if (!inboxUrl) {
    throw new Error('MAIL_INBOX_URL is not set; start the local inbox with `docker compose up -d mail`');
  }

  const response = await fetch(new URL('/api/v1/send', inboxUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ From: { Name: 'MedCore', Email: sender }, To: [{ Email: to }], Subject: subject, Text: text }),
  });

  if (!response.ok) {
    // The body never contains the message itself, so no code or link leaks.
    throw new Error(`Local inbox delivery failed for ${to} (HTTP ${response.status})`);
  }
}
