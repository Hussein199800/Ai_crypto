import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(process.env.VISUAL_SITE || "out");
const directory = process.env.VISUAL_OUTPUT || "/tmp/cryptoscope-visual";
await mkdir(directory, { recursive: true });
const types = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".woff2":"font/woff2", ".webp":"image/webp", ".txt":"text/plain", ".json":"application/json", ".svg":"image/svg+xml", ".png":"image/png", ".webmanifest":"application/manifest+json" };
const server = createServer(async (req,res) => {
  try {
    let file = path.resolve(root, "." + decodeURIComponent(new URL(req.url,"http://localhost").pathname));
    if (!file.startsWith(root + path.sep) && file !== root) throw new Error("Invalid path");
    if ((await stat(file)).isDirectory()) file = path.join(file,"index.html");
    res.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
    res.end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath:process.env.MARKET_CHROMIUM_PATH || "/usr/bin/chromium" });
const issues = [];
// VISUAL_THEMES=light أو dark لتشغيل الوضعين في عمليتين متوازيتين
const themes = (process.env.VISUAL_THEMES || "light,dark").split(",");
const pages = ["","intelligence","reports","reports/BTC","reports/BTC/print","charts","tools","watchlist","portfolio","alerts","track-record","data","login","register","forgot-password","reset-password","verify-email","about","404"];
const sizes = [[320,640],[390,844],[844,390],[768,1024],[1024,768],[1440,900]];
async function inspect(theme, viewport) {
  const [width,height] = viewport;
  const context = await browser.newContext({viewport:{width,height},colorScheme:theme});
  let page;
  const errors = [];

  await context.addInitScript(value=>localStorage.setItem("theme",value),theme);
  const headers = {"Access-Control-Allow-Origin":"*"};
    await context.route("https://**/*", async r => {
      const url = new URL(r.request().url());
      if (url.hostname.endsWith("stlouisfed.org")) {
        const id = url.searchParams.get("id");
        const today = new Date();
        const yesterday = new Date(today.getTime() - 86400000);
        const reading = id === "SP500" ? 6450 : id === "VIXCLS" ? 17 : 4;
        return r.fulfill({ contentType:"text/csv", headers,
          body:`observation_date,${id}\n${yesterday.toISOString().slice(0,10)},${reading - 1}\n${today.toISOString().slice(0,10)},${reading}\n` });
      }
      if (url.pathname.endsWith("/global")) {
        return r.fulfill({ headers, json:{data:{
          total_market_cap:{usd:1800000000000},total_volume:{usd:8800000001},market_cap_change_percentage_24h_usd:2,active_cryptocurrencies:200,
          market_cap_percentage:{btc:60,eth:15,usdt:8}, updated_at:Math.floor(Date.now()/1000)
        }}});
      }
      if (url.pathname.endsWith("/klines")) {
        const windows = { "15m":900000, "1h":3600000, "4h":14400000, "1d":86400000, "1w":604800000 };
        const step = windows[url.searchParams.get("interval")] ?? 86400000;
        const end = Math.floor(Date.now()/step)*step;
        return r.fulfill({headers,json:Array.from({length:220},(_,i)=>{
          const time = end-(220-i)*step;
          const price = (url.searchParams.get("symbol")?.startsWith("ETH") ? 2150 : 64500) + i*3 + Math.sin(i*.32)*40;
          return [time,price-5,price+15,price-13,price,3,time+step-1,price*3,10,1.3,price*1.3,0];
        })});
      }
      if (url.pathname.endsWith("/coins/markets")) return r.fulfill({headers,json:[["bitcoin","btc",60,65000],["ethereum","eth",15,2200],["tether","usdt",8,1]].map(([id,symbol,pct,price],i)=>({id,symbol,name:id,current_price:price,market_cap:1800000000000*pct/100,market_cap_rank:i+1,price_change_percentage_24h:2,total_volume:1000000000,last_updated:new Date().toISOString()}))});
      if (url.hostname==="api.alternative.me") return r.fulfill({headers,json:{data:[{value:"45",value_classification:"Fear",timestamp:String(Math.floor(Date.now()/1000))}]}});
      return r.fulfill({headers,json:[]});
    });
  try {
    for (const route of pages) {
      await page?.close();
      page = await context.newPage();
      errors.length = 0;
      page.on("pageerror", e=>errors.push(e.message));
      page.on("console", m=>{if(m.type()==="error") errors.push(m.text())});
      await page.goto(base+"/"+(route?route+"/":""));
      await page.locator("html[dir=rtl]").waitFor({state:"attached"});
      if (!route) await page.getByText("بقية السوق",{exact:true}).waitFor();
      if (route === "charts") await page.locator("canvas").first().waitFor();
      await page.evaluate(()=>document.fonts.ready);
      const audit = await page.evaluate(()=>{
        const small = Array.from(document.querySelectorAll("a[href],button,input,select,textarea,[role=button]")).filter(e=>{
          const r=e.getBoundingClientRect();
          return r.width && r.height && !e.closest("p") && !e.classList.contains("sr-only") && (r.width<43.99 || r.height<43.99);
        }).map(e=>(e.getAttribute("aria-label")||e.innerText||e.tagName).trim().slice(0,65));
        return { overflow:document.documentElement.scrollWidth>innerWidth, small };
      });
      if (audit.overflow || audit.small.length || errors.length) issues.push({route,width,theme,...audit,errors:[...errors]});
      await page.screenshot({path:path.join(directory,`${route.replaceAll("/","-")||"home"}-${width}-${theme}.png`),fullPage:true,animations:"disabled"});
    }
    if (width===390) {
      await page.goto(base+"/intelligence/");
      const scope=page.getByRole("button",{name:"تحليل السيولة",exact:true});
      await scope.click();
      await page.setViewportSize({width:844,height:390});
      assert.equal(await scope.getAttribute("aria-pressed"),"true");
      await page.goto(base+"/charts/");
      const period = page.getByRole("button",{name:"4 ساعات",exact:true});
      await period.click();
      await page.setViewportSize({width:390,height:844});
      assert.equal(await period.getAttribute("aria-pressed"),"true");
      await page.goto(base+"/reports/");
      const search=page.locator('input:not([type=hidden])').first();
      if(await search.isVisible()){
        await search.pressSequentially("BTC",{delay:30});
        await page.setViewportSize({width:390,height:844});
        assert.equal(await search.inputValue(),"BTC");
        assert(await search.evaluate(e=>document.activeElement===e));
        const filter=page.getByLabel("التوصية",{exact:true});
        await page.waitForURL(url=>url.searchParams.get("q")==="BTC");
        const [selected]=await filter.selectOption({index:1});
        await page.waitForURL(url=>url.searchParams.get("recommendation")===selected);
        await page.setViewportSize({width:844,height:390});
        assert.equal(await filter.inputValue(),selected);
      }
      await page.setViewportSize({width:390,height:844});
      await page.goto(base+"/tools/");
      await page.getByRole("combobox",{name:/^تصنيف الأدوات/}).selectOption("risk");
      const field=page.getByLabel("رأس المال");
      await field.pressSequentially("1250",{delay:30});
      assert(await field.evaluate(e=>document.activeElement===e));
      await page.setViewportSize({width:844,height:390});
      assert.equal(await field.inputValue(),"1250");
    }
  } finally { await context.close(); }
}
try {
  for(const theme of themes) {
    for(let start=0;start<sizes.length;start+=3) await Promise.all(sizes.slice(start,start+3).map(size=>inspect(theme,size)));
  }
  await writeFile(path.join(directory,"audit.json"),JSON.stringify(issues,null,2));
  console.log("Screens audited:",pages.length*sizes.length*themes.length,"Issues:",issues.length);
  if(issues.length) process.exitCode=1;
} finally { await browser.close(); server.close(); }
