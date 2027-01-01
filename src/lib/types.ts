export type Currency = 'GBP' | 'INR';
export type Kind = 'expense' | 'income' | 'transfer';
export type Mode = 'both' | Currency;

/** Every synced record. The newest updatedAt wins, and deletes are kept as markers so they sync too. */
export interface Rec {
  id: string;
  updatedAt: number;
  deleted: boolean;
}

/** Amounts are whole pence or paise. */
export interface MoneyFields {
  kind: Kind;
  amount: number;
  currency: Currency;
  category: string;
  accountId: string;
  note: string;
  toAccountId: string;
  toAmount: number;
}

export interface Entry extends Rec, MoneyFields {
  date: string;
  repeatId: string;
}

export interface Repeat extends Rec, MoneyFields {
  start: string;
  day: number;
}

export interface Account extends Rec {
  name: string;
  currency: Currency;
  debitCard: boolean;
  order: number;
}

export interface Category extends Rec {
  name: string;
  kind: 'expense' | 'income';
  order: number;
}

export interface Budget extends Rec {
  currency: Currency;
  category: string;
  limit: number;
}

export interface Setting extends Rec {
  value: string;
}

export interface Settings {
  transfers: boolean;
  rate: number;
  monthStart: number;
  /** Accounts you chose to count, or not, in "Left to spend". */
  counted: Record<string, boolean>;
}

/** Money lent to someone. It is neither spending nor income, but it has left your account. */
export interface Loan extends Rec {
  person: string;
  date: string;
  amount: number;
  currency: Currency;
  accountId: string;
  note: string;
}

/** Money received back against one loan, always in that loan's currency. */
export interface Payback extends Rec {
  loanId: string;
  date: string;
  amount: number;
  accountId: string;
}

/** How a card looks. The id is the account's id. */
export interface CardLook extends Rec {
  colour: string;
}

/** Where an account's balance starts from. The id is the account's id. */
export interface Balance extends Rec {
  date: string;
  /** What was in the account before anything dated on or after that day. Can be below zero. */
  amount: number;
}
