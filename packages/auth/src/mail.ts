import nodemailer from 'nodemailer';

export async function sendLocalMail({
  to,
  subject,
  text,
}: {
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  const sender = process.env.MAIL_SENDER ?? 'no-reply@medcore.local';
  const smtpUrl = process.env.SMTP_URL;

  if (smtpUrl) {
    const transporter = nodemailer.createTransport(smtpUrl);
    await transporter.sendMail({ from: sender, to, subject, text });
    return;
  }

  const inboxUrl = process.env.MAIL_INBOX_URL;

  if (!inboxUrl) {
    throw new Error(
      'MAIL_INBOX_URL is not set; start the local inbox with `docker compose up -d mail`',
    );
  }

  const response = await fetch(new URL('/api/v1/send', inboxUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      From: { Name: 'MedCore', Email: sender },
      To: [{ Email: to }],
      Subject: subject,
      Text: text,
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Local inbox delivery failed for ${to} (HTTP ${response.status})`,
    );
  }
}
