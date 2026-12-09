/**
 * Local manufacturer news sync: RSS/HTML → draft items in data/news.json.
 *
 * Usage: npm run news:sync
 */
import { syncAllSources } from "../lib/news/sync";

async function main() {
  const result = await syncAllSources({ onlyEnabled: true });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
