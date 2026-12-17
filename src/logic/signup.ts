// Sign-up checks (pure, tested). The real proof that an email exists is the confirmation link.

export const TERMS_VERSION = '2026-12-17';

// Throwaway inboxes that delete themselves; people could dodge penalties with them.
const THROWAWAY = [
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'sharklasers.com', '10minutemail.com', 'tempmail.com',
  'temp-mail.org', 'yopmail.com', 'trashmail.com', 'getnada.com', 'dispostable.com', 'maildrop.cc', 'throwawaymail.com',
  'fakeinbox.com', 'mintemail.com', 'mohmal.com', 'emailondeck.com', 'tempmailo.com', 'tempail.com', 'moakt.com',
];

export function emailProblem(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) return 'That email does not look right.';
  const domain = email.split('@')[1];
  if (THROWAWAY.some((d) => domain === d || domain.endsWith('.' + d))) return 'Please use your real email, not a temporary one.';
  return null;
}

export function passwordProblem(pw: string, email = ''): string | null {
  if (pw.length < 8) return 'Password needs at least 8 characters.';
  if (pw.length > 128) return 'Password is too long.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Password needs at least one letter and one number.';
  const local = email.trim().toLowerCase().split('@')[0];
  if (local.length >= 4 && pw.toLowerCase().includes(local)) return 'Password should not contain your email.';
  if (/^(.)\1+$/.test(pw) || ['password1', '12345678a', 'qwerty123', 'abcd1234', 'a1234567'].includes(pw.toLowerCase())) {
    return 'That password is too easy to guess.';
  }
  return null;
}

export function nameProblem(raw: string): string | null {
  const name = raw.trim();
  if (name.length < 1) return 'Type your name.';
  if (name.length > 40) return 'Name is too long (40 characters max).';
  return null;
}

export function signupProblem(name: string, email: string, password: string, agreed: boolean): string | null {
  return nameProblem(name) ?? emailProblem(email) ?? passwordProblem(password, email)
    ?? (agreed ? null : 'Please agree to the Terms and Privacy Policy.');
}
