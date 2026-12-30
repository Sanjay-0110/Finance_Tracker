import type { Account } from './types';

/** Why a nickname cannot be used, or an empty string when it can. */
export function nicknameProblem(name: string, accounts: Account[], id?: string): string {
  const label = name.trim();
  if (!label) return 'Give the account a nickname.';
  if (/\d{6,}/.test(label.replace(/[\s-]/g, ''))) return 'That looks like a card or account number. Use a nickname instead.';
  if (accounts.some((a) => a.id !== id && a.name.toLowerCase() === label.toLowerCase())) return 'You already have an account with that name.';
  return '';
}
