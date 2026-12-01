// #2839: hand the email from "already registered" on signup to the sign-in page without putting it in the URL
// (history, server logs, analytics). sessionStorage, read once.
const KEY = 'bt-console-signin-email';

export function stashSignInEmail(email: string): void {
  try { window.sessionStorage.setItem(KEY, email); } catch { /* storage blocked: the user retypes it */ }
}

export function takeSignInEmail(): string | null {
  try {
    const v = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return v;
  } catch { return null; }
}
