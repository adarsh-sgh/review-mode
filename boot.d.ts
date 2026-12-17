export type ReviewOptions = {
  /** localStorage prefix for the key and reviewer name; default 'rv' */
  prefix?: string;
  /** feedback API; default '/api/feedback/' */
  endpoint?: string;
};
export function boot(opts?: ReviewOptions): void;
