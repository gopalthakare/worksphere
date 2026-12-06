import { env } from '../config/env';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

export async function sendEmail(input: { to: string; subject: string; html: string; text: string }): Promise<'sent' | 'not_configured' | 'failed'> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return 'not_configured';
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [input.to], subject: input.subject, html: input.html, text: input.text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      // Keep provider diagnostics in server logs without exposing credentials or
      // raw provider responses to the browser.
      const responseText = await response.text().catch(() => '');
      let providerMessage = responseText.slice(0, 500);
      try {
        const parsed = JSON.parse(responseText) as { message?: string; error?: string };
        providerMessage = parsed.message ?? parsed.error ?? providerMessage;
      } catch {
        // Preserve the bounded plain-text response for diagnostics.
      }
      console.error('email_provider_rejected', {
        status: response.status,
        message: providerMessage || 'Provider returned an empty error response',
      });
      return 'failed';
    }
    return 'sent';
  } catch (error) {
    console.error('email_provider_request_failed', {
      message: error instanceof Error ? error.message : 'Unknown email provider request failure',
    });
    return 'failed';
  }
}

export function invitationEmail(input: { name: string; email: string; role: string; url: string; expiresAt: Date }) {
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
