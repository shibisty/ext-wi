/** Plural forms keyed by Intl.PluralRules categories. `other` is always required. */
export interface Plural {
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
}

export type Msg = string | Plural;
export type Dict = Record<string, Msg>;

