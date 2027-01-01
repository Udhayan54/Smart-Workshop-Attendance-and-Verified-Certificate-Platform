import nodemailer, { SendMailOptions as NodemailerSendMailOptions, Transporter } from 'nodemailer';
import { env } from '../../config/env';
import { logger } from '../../config/logger';

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!env.SMTP_HOST) {
    return null;
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth:
        env.SMTP_USER && env.SMTP_PASS
          ? {
              user: env.SMTP_USER,
              pass: env.SMTP_PASS,
            }
          : undefined,
    });
  }

  return transporter;
}

export interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: NodemailerSendMailOptions['attachments'];
}

export async function sendMail(options: SendMailOptions): Promise<boolean> {
  if (process.env.NODE_ENV === 'test' || env.NODE_ENV === 'test') {
    return false;
  }

  const smtp = getTransporter();
  if (!smtp) {
    // Never log email body or reset tokens.
    logger.warn(
      { subject: options.subject },
      'SMTP is not configured; email delivery skipped'
    );
    return false;
  }

  await smtp.sendMail({
    from: env.EMAIL_FROM,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
    attachments: options.attachments,
  });

  logger.info({ subject: options.subject }, 'Email sent via SMTP');
  return true;
}
