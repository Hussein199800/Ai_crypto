import { mkdir, writeFile } from "node:fs/promises";
import { macro } from "../src/lib/market-intelligence/context";
import { etfs, liquidations } from "../src/lib/market-intelligence/derivatives";
import { publishedNews } from "../src/lib/market-intelligence/publications";

async function collect() {
  const [sections, news] = await Promise.all([Promise.all([macro(), etfs(), liquidations()]), publishedNews()]);
  await mkdir("public/data", { recursive: true });
  await writeFile("public/data/readings.json", JSON.stringify({ generated: Date.now(), sections, news }));
  for (const s of sections) console.log(s.key, s.metrics.filter(m => m.value !== null).length, "/", s.metrics.length);
  console.log("news", news.items.length);
}
void collect().catch(error => { console.error(error); process.exitCode = 1; });
