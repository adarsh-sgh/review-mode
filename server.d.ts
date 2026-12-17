/** A Neon client: `neon(DATABASE_URL)` from @neondatabase/serverless */
export type Sql = {
  (strings: TemplateStringsArray, ...values: any[]): Promise<any>;
  query(text: string, params?: any[]): Promise<any>;
};
export function feedbackHandler(o: { sql?: Sql; key?: string; site: string }): (request: Request) => Promise<Response>;
export function feedbackCli(sql: Sql, args: string[]): Promise<string>;
