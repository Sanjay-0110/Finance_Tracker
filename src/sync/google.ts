import { SyncError } from './sheets';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const KEY = 'google-token';
export const clientId: string = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();

interface TokenReply { access_token?: string; expires_in?: number | string; scope?: string; error?: string }
interface TokenClient { requestAccessToken(): void }
declare global {
  interface Window {
    google?: { accounts: { oauth2: { initTokenClient(o: { client_id: string; scope: string; prompt: string; callback: (r: TokenReply) => void; error_callback: (e: { type: string }) => void }): TokenClient } } };
  }
}

/** The token lasts about an hour. It is kept for this tab only and is forgotten when the tab closes. */
export function currentToken(): string | null {
  try {
    const t = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return t && t.expires > Date.now() + 60_000 ? t.token : null;
  } catch {
    return null;
  }
}
export const forgetToken = () => sessionStorage.removeItem(KEY);

let loading: Promise<void> | null = null;
/** Loaded ahead of the tap, because browsers only allow the sign-in window straight after one. */
export function loadGoogle(): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new SyncError('Could not reach Google. Check your internet connection and try again.'));
    };
    document.head.append(s);
  });
  return loading;
}

export async function signIn(): Promise<string> {
  await loadGoogle();
  return new Promise((resolve, reject) => {
    window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      prompt: '', // Ask for permission the first time only.
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new SyncError('Google sign-in was not completed.'));
        if (!r.scope?.split(' ').includes(SCOPE)) return reject(new SyncError('Please tick the Google Drive box when signing in, so the app can save its Sheet.'));
        sessionStorage.setItem(KEY, JSON.stringify({ token: r.access_token, expires: Date.now() + Number(r.expires_in) * 1000 }));
        resolve(r.access_token);
      },
      error_callback: (e) => reject(new SyncError(e.type === 'popup_failed_to_open' ? 'Your browser blocked the Google window. Allow pop-ups for this site and try again.' : 'The Google window was closed before finishing.')),
    }).requestAccessToken();
  });
}
