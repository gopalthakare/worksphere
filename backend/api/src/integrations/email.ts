
import { env } from '../config/env';

type EmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

type EmailConfig = {
  apiKey: string;
  from: string;
  fetcher?: typeof fetch;
};

export async function sendEmailWithConfig(
  input: EmailInput,
  config: EmailConfig,
): Promise<'sent' | 'not_configured' | 'failed'> {
  if (!config.apiKey || !config.from) {
    return 'not_configured';
  }

  const fetcher = config.fetcher ?? fetch;

  try {
    const response = await fetcher('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      console.error('email_provider_rejected', {
        status: response.status,
      });
      return 'failed';
    }

    return 'sent';
  } catch {
    console.error('email_provider_request_failed');
    return 'failed';
  }
}

export async function sendEmail(
  input: EmailInput,
): Promise<'sent' | 'not_configured' | 'failed'> {
  return sendEmailWithConfig(input, {
    apiKey: env.RESEND_API_KEY,
    from: env.EMAIL_FROM,
  });
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]!,
  );
}

export function invitationEmail(input: {
  name: string;
  email: string;
  role: string;
  url: string;
  expiresAt: Date;
}) {
  const url = escapeHtml(input.url);
  const name = escapeHtml(input.name);
  const role = escapeHtml(input.role.replace('_', ' '));
  const date = input.expiresAt.toUTCString();

  return {
    subject: `You're invited to join ${input.name} on WorkSphere`,
    html: `<p>Hello,</p><p>You have been invited to join <strong>${name}</strong> as a ${role}.</p><p><a href="${url}">Accept invitation</a></p><p>This link expires ${escapeHtml(date)} and can only be used once.</p>`,
    text: `You have been invited to join ${input.name} as a ${input.role.replace('_', ' ')}. Accept: ${input.url}\nThis link expires ${date}.`,
  };
}

export function passwordResetEmail(url: string) {
  const safeUrl = escapeHtml(url);

  return {
    subject: 'Reset your WorkSphere password',
    html: `<p>We received a request to reset your WorkSphere password.</p><p><a href="${safeUrl}">Choose a new password</a></p><p>This link expires in 30 minutes. If you did not request this, you can ignore this email.</p>`,
    text: `Reset your WorkSphere password: ${url}\nThis link expires in 30 minutes. If you did not request this, ignore this email.`,
  };
}
