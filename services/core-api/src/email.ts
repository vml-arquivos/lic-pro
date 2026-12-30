import nodemailer from 'nodemailer';
import type { RuntimeConfig } from './config.js';

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

function smtpTransport(config: RuntimeConfig, verifying = false) {
  if (!config.smtpHost || !config.emailFrom) {
    throw new Error('SMTP_HOST e SMTP_FROM são obrigatórios para envio de e-mail');
  }
  return nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpPort === 465,
    ...(verifying
      ? { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 }
      : {}),
    auth:
      config.smtpUser && config.smtpPassword
        ? { user: config.smtpUser, pass: config.smtpPassword }
        : undefined,
  });
}

/** Negocia a conexão SMTP, e autentica se configurado. Não envia mensagem. */
export async function verifySmtp(config: RuntimeConfig): Promise<void> {
  const transporter = smtpTransport(config, true);
  try {
    await transporter.verify();
  } finally {
    transporter.close();
  }
}

export async function sendEmail(config: RuntimeConfig, message: EmailMessage): Promise<void> {
  if (config.emailProvider === 'fake' || config.emailProvider === 'disabled') return;
  const transporter = smtpTransport(config);
  await transporter.sendMail({
    from: config.emailFrom!,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
}
