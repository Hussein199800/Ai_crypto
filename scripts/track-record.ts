/**
 * سجل أداء المحرك: يعيد تشغيل محرك التقارير كما هو على بداية كل أسبوع سابق، بالشموع التي كانت مكتملة
 * في ذلك الوقت فقط، ثم يقيس ما حدث للسعر بعد 7 و30 يومًا. الناتج: src/data/track-record.json
 *
 *   npm run track-record
 */
import { fork } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ASSETS } from "@/config/assets";
import { runAnalysis } from "@/lib/analysis/engine";
import { TIMEFRAME_MS, alignTime } from "@/lib/timeframes";
import { windowStats, type Sample, type TrackRecord } from "@/lib/track-record/stats";
import type { FearGreedData, OHLCV, OHLCVSeries, Timeframe } from "@/types/market";

const API = "https://data-api.binance.vision/api/v3/klines";
const WEEK = TIMEFRAME_MS["1w"];
const DAY = TIMEFRAME_MS["1d"];
const START = Date.UTC(2022, 0, 3);
/** إطار 15 دقيقة غير مشمول: وزنه 5% في الأفق المتوسط */
const FRAMES: Timeframe[] = ["1h", "4h", "1d", "1w"];
const HISTORY = 499;
const WORKERS = 4;
const self = path.resolve("scripts/track-record.ts");

async function getJson<T>(url: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (res.ok) return (await res.json()) as T;
      if (attempt >= 5) throw new Error(`${res.status} ${url}`);
    } catch (e) {
      if (attempt >= 5) throw e;
    }
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
}

async function klines(pair: string, tf: Timeframe, end: number): Promise<OHLCV[]> {
  const size = TIMEFRAME_MS[tf];
  const span = size * 1000;
  const from = tf === "1w" ? 0 : START - HISTORY * size;
  const starts: number[] = [];
  if (tf === "1w") starts.push(Date.UTC(2017, 0, 2));
  else for (let t = from; t < end; t += span) starts.push(t);
  const pages: OHLCV[][] = new Array(starts.length);
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let i = next++; i < starts.length; i = next++) {
      const bounds = tf === "1w" ? "" : `&endTime=${starts[i] + span - 1}`;
      const rows = await getJson<(string | number)[][]>(`${API}?symbol=${pair}&interval=${tf}&limit=1000&startTime=${starts[i]}${bounds}`);
      pages[i] = rows.map((k) => ({ time: Number(k[0]), open: Number(k[1]), high: Number(k[2]), low: Number(k[3]), close: Number(k[4]), volume: Number(k[7]), takerBuyVolume: Number(k[10]) }));
    }
  }));
  return pages.flat();
}

/** آخر الشموع التي أُغلقت قبل الوقت المعطى */
function before(candles: OHLCV[], tf: Timeframe, now: number): OHLCV[] {
  let lo = 0;
  let hi = candles.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid].time + TIMEFRAME_MS[tf] <= now) lo = mid + 1;
    else hi = mid;
  }
  return candles.slice(Math.max(0, lo - HISTORY), lo);
}

async function work(symbols: string[], end: number, out: string) {
  const daily = async (symbol: string) => klines(ASSETS.find((a) => a.symbol === symbol)!.binanceSymbol!, "1d", end);
  const [btc, eth, ethBtc, mood] = await Promise.all([
    daily("BTC"), daily("ETH"), daily("ETHBTC"),
    getJson<{ data: { value: string; value_classification: string; timestamp: string }[] }>("https://api.alternative.me/fng/?limit=0"),
  ]);
  const moods = new Map(mood.data.map((m) => [Number(m.timestamp) * 1000, m]));
  const samples: Sample[] = [];
  for (const symbol of symbols) {
    const cfg = ASSETS.find((a) => a.symbol === symbol)!;
    const history = new Map(await Promise.all(FRAMES.map(async (tf) => [tf, await klines(cfg.binanceSymbol!, tf, end)] as const)));
    const closes = new Map(history.get("1d")!.map((c) => [c.time + DAY, c.close]));
    for (let now = START; now <= end - 7 * DAY; now += WEEK) {
      const days = before(history.get("1d")!, "1d", now);
      const price = closes.get(now);
      // يلزم 200 شمعة يومية حتى تتوفر المتوسطات الطويلة كما في التقرير المعتاد
      if (days.length < 200 || !price) continue;
      const meta = { source: "Binance", fetchedAt: new Date(now).toISOString(), isStale: false, isMock: false };
      const series: Partial<Record<Timeframe, OHLCVSeries>> = {};
      for (const tf of FRAMES) series[tf] = { symbol, timeframe: tf, candles: before(history.get(tf)!, tf, now), meta };
      const change = (n: number) => (price / days[days.length - 1 - n].close - 1) * 100;
      const m = moods.get(now);
      const fearGreed: FearGreedData | null = m
        ? { value: Number(m.value), classification: m.value_classification, classificationAr: "", timestamp: new Date(now).toISOString(), history: [], meta }
        : null;
      const { report } = runAnalysis({
        symbol, horizon: "MEDIUM", now, series, fearGreed, global: null, dominance: null, news: null,
        btcDaily: before(btc, "1d", now), ethDaily: before(eth, "1d", now), ethBtcDaily: before(ethBtc, "1d", now),
        overview: {
          symbol, name: cfg.name, kind: cfg.kind, price, change1h: null, change24h: change(1), change7d: change(7), change30d: change(30),
          marketCap: null, volume24h: days.at(-1)!.volume, high24h: days.at(-1)!.high, low24h: days.at(-1)!.low,
          ath: null, athDate: null, atl: null, atlDate: null, circulatingSupply: null, maxSupply: null, rank: null, meta,
        },
      });
      const after = (n: number) => {
        const later = closes.get(now + n * DAY);
        return later ? (later / price - 1) * 100 : null;
      };
      samples.push({ time: now, symbol, score: report.scoring.adjustedScore, recommendation: report.scoring.recommendation, r7: after(7), r30: after(30) });
    }
    console.log(symbol, "✓");
  }
  writeFileSync(out, JSON.stringify(samples));
}

async function main() {
  const end = alignTime(Date.now(), "1d");
  const symbols = ASSETS.filter((a) => a.kind === "CRYPTO" && a.binanceSymbol).map((a) => a.symbol);
  const dir = mkdtempSync(path.join(tmpdir(), "track-record-"));
  try {
    const parts = await Promise.all(Array.from({ length: WORKERS }, (_, i) => new Promise<Sample[]>((resolve, reject) => {
      const out = path.join(dir, `${i}.json`);
      const child = fork(self, ["--worker", symbols.filter((_, j) => j % WORKERS === i).join(","), String(end), out], { execArgv: process.execArgv });
      child.on("exit", (code) => (code === 0 ? resolve(JSON.parse(readFileSync(out, "utf8"))) : reject(new Error(`worker ${i}: ${code}`))));
    })));
    const samples = parts.flat().sort((a, b) => a.time - b.time || a.symbol.localeCompare(b.symbol));
    if (process.env.TRACK_RECORD_SAMPLES) writeFileSync(process.env.TRACK_RECORD_SAMPLES, JSON.stringify(samples));
    const record: TrackRecord = {
      generatedAt: new Date().toISOString(),
      from: new Date(samples[0].time).toISOString(),
      to: new Date(samples.at(-1)!.time).toISOString(),
      symbols: [...new Set(samples.map((s) => s.symbol))],
      samples: samples.length,
      windows: { r7: windowStats(samples, "r7"), r30: windowStats(samples, "r30") },
    };
    writeFileSync(path.resolve("src/data/track-record.json"), `${JSON.stringify(record, null, 2)}\n`);
    console.log(record.samples, "حالة");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const [flag, list, end, out] = process.argv.slice(2);
void (flag === "--worker" ? work(list.split(","), Number(end), out) : main()).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
