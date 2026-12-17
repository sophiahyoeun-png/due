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

export function signupProblem(name: string, username: string, email: string, password: string, agreed: boolean): string | null {
  return nameProblem(name) ?? usernameProblem(username) ?? emailProblem(email) ?? passwordProblem(password, email)
    ?? (agreed ? null : 'Please agree to the Terms and Privacy Policy.');
}

// Common email providers, used to catch typos like "gmial.com".
const COMMON = [
  'gmail.com', 'naver.com', 'daum.net', 'hanmail.net', 'kakao.com', 'nate.com', 'outlook.com', 'hotmail.com',
  'live.com', 'yahoo.com', 'icloud.com', 'me.com', 'proton.me', 'protonmail.com',
];

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** "jo@gmial.com" → "jo@gmail.com". Null when it looks fine or is not close to a common provider. */
export function emailSuggestion(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  const at = email.lastIndexOf('@');
  if (at < 1) return null;
  const domain = email.slice(at + 1);
  if (!domain.includes('.') || COMMON.includes(domain)) return null;
  let best: string | null = null;
  let bestD = 3;
  for (const c of COMMON) {
    const dd = distance(domain, c);
    if (dd < bestD) { best = c; bestD = dd; }
  }
  return best && bestD <= 2 ? email.slice(0, at + 1) + best : null;
}

/** Answer from a DNS-over-HTTPS JSON lookup (Status 0 = found, 3 = no such domain). */
export type DnsAnswer = { Status: number; Answer?: { type: number; data: string }[] };

/**
 * Can this domain receive email? 'no' only when DNS says so for sure:
 * the domain does not exist, it says "no mail here" (null MX), or it has neither mail (MX) nor address (A) records.
 */
export function mailVerdict(mx: DnsAnswer, a?: DnsAnswer): 'yes' | 'no' | 'unknown' {
  if (mx.Status === 3) return 'no';
  if (mx.Status !== 0) return 'unknown';
  const mxs = (mx.Answer ?? []).filter((r) => r.type === 15);
  if (mxs.length) return mxs.every((r) => /^0\s+\.?$/.test(r.data.trim())) ? 'no' : 'yes';
  if (!a) return 'unknown';
  if (a.Status === 3) return 'no';
  if (a.Status !== 0) return 'unknown';
  return (a.Answer ?? []).some((r) => r.type === 1 || r.type === 28) ? 'yes' : 'no';
}

// Usernames: unique across Due, so two "Jiwon"s can be told apart. Stored lowercase.
const RESERVED = ['admin', 'due', 'support', 'help', 'official', 'system', 'root', 'me', 'you', 'null', 'undefined'];

export const normUsername = (raw: string) => raw.trim().replace(/^@/, '').toLowerCase();

export function usernameProblem(raw: string): string | null {
  const u = normUsername(raw);
  if (u.length < 3) return 'Username needs at least 3 characters.';
  if (u.length > 20) return 'Username is too long (20 max).';
  if (!/^[a-z0-9._]+$/.test(u)) return 'Use only letters, numbers, . and _ in your username.';
  if (/^[._]|[._]$/.test(u) || u.includes('..')) return "Username can't start or end with . or _, or have two dots in a row.";
  if (RESERVED.includes(u)) return 'That username is taken.';
  return null;
}
