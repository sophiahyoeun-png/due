// Invite links look like https://…/due/?join=ABC123.
// The code is kept for this browser tab so it survives sign up, then fills the "Join" box.
const KEY = 'due.join';
const clean = (c: string) => c.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

export function captureInvite() {
  const url = new URL(window.location.href);
  const c = url.searchParams.get('join');
  if (!c) return;
  if (clean(c).length === 6) sessionStorage.setItem(KEY, clean(c));
  url.searchParams.delete('join');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}

export const pendingInvite = () => sessionStorage.getItem(KEY) ?? '';
export const clearInvite = () => sessionStorage.removeItem(KEY);

export function inviteLink(code: string) {
  return `${window.location.origin}${import.meta.env.BASE_URL}?join=${code}`;
}
