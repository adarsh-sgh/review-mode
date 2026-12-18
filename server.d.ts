/** A Neon client: `neon(DATABASE_URL)` from @neondatabase/serverless */
export type Sql = {
  (strings: TemplateStringsArray, ...values: any[]): Promise<any>;
  query(text: string, params?: any[]): Promise<any>;
};
/** `open: true` skips the key check, for trusted networks; without key or open it answers 503 */
export function feedbackHandler(o: { sql?: Sql; key?: string; open?: boolean; site: string }): (request: Request) => Promise<Response>;
export function feedbackCli(sql: Sql, args: string[]): Promise<string>;
