export type ReviewOptions = {
  /** localStorage prefix for the key and reviewer name; default 'rv' */
  prefix?: string;
  /** feedback API; default '/api/feedback/' */
  endpoint?: string;
  /** e.g. 'c', 'Shift+C', 'Mod+K': this key toggles review mode, no ?review=<key> needed (pair with an open feedbackHandler) */
  shortcut?: string;
};
export function boot(opts?: ReviewOptions): void;
