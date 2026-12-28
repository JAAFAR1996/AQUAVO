import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

let pool: Pool | null = null;

/**
 * One connection pool per page function.
 *
 * `product-ssr` and `blog-ssr` check that the page exists and then hand over to `ssr-meta`. Each file
 * kept a pool of its own, so one product page opened two connections one after the other before the
 * visitor received a single byte.
 */
export function getPagePool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  pool ??= new Pool({ connectionString: process.env.DATABASE_URL });
  return pool;
}
