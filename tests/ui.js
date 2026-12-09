#!/usr/bin/env node
/* Klicktest för React/Vite-gränssnittet i dist/. Startar Chrome utan fönster och testar alla huvudflöden.
   Kör:  npm run build && npm run test:ui
   Avslutas med felkod 1 om något steg misslyckas eller om sidan skriver fel i konsolen. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, '..', 'dist');
if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('Hittar inte dist/index.html. Kör "npm run build" först.');
  process.exit(2);
}

const CHROME =
  process.env.CHROME ||
  [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((f) => fs.existsSync(f));
if (!CHROME) {
  console.error('Hittar inte Chrome. Ange sökvägen med CHROME=...');
  process.exit(2);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const reqPath = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const f = path.join(DIST, reqPath);
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404);
    res.end();
    return;
  }
  const ext = path.extname(f);
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
let msgId = 0;
const pending = new Map();
const errors = [];

function send(method, params = {}) {
  const id = ++msgId;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { res, rej }));
}

async function js(expr) {
  const r = await send('Runtime.evaluate', {
    expression: expr,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) {
    throw new Error(
      'JS-fel: ' +
        ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) ||
          r.exceptionDetails.text),
    );
  }
  return r.result.value;
}

async function waitFor(expr, ms, what) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await js(expr)) return;
    await sleep(200);
  }
  throw new Error('Väntade för länge på: ' + what);
}

const idle =
  'document.getElementById("progress")?.hidden && !document.getElementById("status")?.classList.contains("busy") && !!document.querySelector(".wt .cell.sh")';

const setInput = (sel, val) =>
  js(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    el.focus();
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(val)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    el.blur();
  })()`);

let failed = 0;
async function step(name, fn) {
  try {
    await fn();
    console.log('✓ ' + name);
  } catch (e) {
    failed++;
    console.log('✗ ' + name + '\n    ' + e.message);
  }
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'schema-ui-'));
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--window-size=1280,900',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const cleanup = async () => {
    const gone = new Promise((r) => chrome.once('exit', r));
    try {
      chrome.kill();
    } catch {
      // ignore
    }
    await Promise.race([gone, sleep(3000)]);
    server.close();
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // ignore
    }
  };

  try {
    let dbg = null;
    for (let i = 0; i < 100 && !dbg; i++) {
      await sleep(100);
      try {
        dbg = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n');
      } catch {
        // wait
      }
    }
    if (!dbg) throw new Error('Chrome startade inte');
    const list = await (await fetch(`http://127.0.0.1:${dbg[0]}/json/list`)).json();
    const page = list.find((t) => t.type === 'page');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.onopen = res;
      ws.onerror = rej;
    });
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        m.error ? p.rej(new Error(m.error.message)) : p.res(m.result);
        return;
      }
      if (m.method === 'Runtime.exceptionThrown') {
        errors.push(
          m.params.exceptionDetails.exception
            ? m.params.exceptionDetails.exception.description
            : m.params.exceptionDetails.text,
        );
      }
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        errors.push(m.params.args.map((a) => a.value || a.description).join(' '));
      }
    };

    await send('Runtime.enable');
    await send('Page.enable');
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });

    await step('Första gången visas välkomstsidan', async () => {
      await waitFor('!!document.getElementById("tab-welcome")', 10000, 'appen laddas');
      const t = await js('document.getElementById("tab-welcome").innerText');
      expect(/Välkommen/.test(t) && /demodata/.test(t), 'välkomstsidan visas inte');
    });

    await step('Prova med demodata lägger ett första schema', async () => {
      await js('document.getElementById("wDemo").click()');
      await waitFor('!!document.getElementById("btnStop") || (' + idle + ')', 5000, 'sökning startar');
      await waitFor(idle, 60000, 'första schemat');
      const t = await js('document.getElementById("status").innerText');
      expect(/Schemat är klart|behöver åtgärdas/.test(t), 'oväntad status: ' + t);
      expect(t.includes('Vikarie på 4 veckor'), 'vikarietimmar visas inte i statusrutan');
    });

    await step('Schemat visas per grupp', async () => {
      const r = await js(
        '({ g: document.querySelectorAll(".wt .gh").length, c: document.querySelectorAll(".wt .cell.sh .tl i").length })',
      );
      expect(r.g >= 4 && r.c > 50, `grupper ${r.g}, pass ${r.c}`);
    });

    await step('Klick på ett pass öppnar dagmenyn, och ett nytt pass sparas och anpassas', async () => {
      await js('document.querySelector(".wt .cell.sh").click()');
      await waitFor('!!document.getElementById("pop")', 3000, 'dagmenyn');
      expect(
        await js('document.getElementById("pop").innerText.includes("Grupp")'),
        'dagmenyn saknar Grupp',
      );
      await js(`(() => {
        const e = document.getElementById("popEn");
        const nextIdx = e.selectedIndex > 0 ? e.selectedIndex - 1 : e.selectedIndex + 1;
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
        setter.call(e, e.options[nextIdx].value);
        e.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await sleep(50);
      await js('document.querySelector("#pop [data-act=set]").click()');
      await waitFor(idle, 15000, 'anpassningen');
      expect(
        /Ändringen är sparad/.test(await js('document.getElementById("toast")?.innerText || ""')),
        'ingen bekräftelse',
      );
    });

    await step('Ångra återställer ändringen', async () => {
      await js('document.getElementById("btnUndo").click()');
      await waitFor(
        '/Ångrat/.test(document.getElementById("toast")?.innerText || "")',
        3000,
        'ångra-toast',
      );
    });

    await step('Klick på ett namn öppnar personens sida', async () => {
      await js('document.querySelector(".wt .who").click()');
      await waitFor('!!document.getElementById("sheet")', 3000, 'personpanelen');
      const t = await js('document.getElementById("sheet").innerText');
      expect(
        t.includes('Hela perioden') && t.includes('Begränsningar') && t.includes('Hemgrupp'),
        'personens sida saknar innehåll',
      );
      expect(
        t.includes('Jämfört med andra') && t.includes('100 % i Omvårdnad'),
        'jämförelse mot avdelning/tjänstgöring saknas',
      );
      expect(
        t.indexOf('Hela perioden') < t.indexOf('Ändra uppgifter och begränsningar'),
        'schemat ska komma före ändringarna',
      );
      expect(await js('!!document.querySelector("#shZone #pf-pct")'), 'ändringar saknas i zonen');
    });

    await step('Klick på bemanningsraden visar dagen för gruppen och alla grupper', async () => {
      await js('document.getElementById("shClose").click()');
      await sleep(100);
      await js('document.querySelector(".covb").click()');
      await waitFor('!!document.querySelector("#sheet .cchart")', 3000, 'dagvyn');
      const t = await js('document.getElementById("sheet").innerText');
      expect(/kurvan täcks|vikarie/.test(t) && /Lediga i/.test(t), 'dagvyn saknar innehåll');
      expect(
        await js(
          'document.querySelectorAll("#sheet .gbar").length > 0 && document.querySelectorAll("#sheet .gbar").length === document.querySelectorAll("#sheet .grow").length',
        ),
        'dagvyn saknar tidsdiagrammet',
      );
      await js('document.querySelector("[data-dscope=\'-1\']").click()');
      await waitFor('document.querySelectorAll("#sheet .dgroup").length >= 4', 3000, 'alla grupper');
      await js('document.querySelector("[data-dstep=\'1\']").click()');
      await sleep(100);
      await js('document.querySelector("#sheet .dname").click()');
      await waitFor('!!document.getElementById("shZone")', 3000, 'person från dagvy');
      await js('document.getElementById("shClose").click()');
    });

    await step('Ändrad tjänstgöringsgrad visar Uppdatera schemat, som lägger om', async () => {
      await js('document.querySelector(".wt .who").click()');
      await waitFor('!!document.getElementById("pf-pct")', 3000, 'pf-pct');
      await js(`(() => {
        const s = document.getElementById("pf-pct");
        const nv = String(+s.value >= 60 ? +s.value - 10 : +s.value + 10);
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
        setter.call(s, nv);
        s.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await waitFor('!!document.getElementById("bnUpdate")', 3000, 'knappen Uppdatera schemat');
      await js('document.getElementById("shClose").click()');
      await sleep(100);
      await js('document.getElementById("bnUpdate").click()');
      await waitFor(idle, 20000, 'uppdateringen');
      expect(await js('!document.getElementById("bnUpdate")'), 'schemat är fortfarande inaktuellt');
    });

    await step('Hela perioden och Rättvisa visar fördelning och balans', async () => {
      await js('document.querySelector("#modeSeg [data-mode=period]").click()');
      await waitFor('document.querySelectorAll(".prow").length > 10', 3000, 'periodvy');
      expect(
        await js('document.querySelectorAll(".c.free.lo").length > 0'),
        'saknar långledighet i periodvy',
      );
      await js('document.querySelector("#modeSeg [data-mode=rattvisa]").click()');
      await waitFor('!!document.getElementById("fairMeCard")', 3000, 'rättvisevy');
      const ft = await js('document.getElementById("schemaView").innerText');
      expect(
        ft.includes('Jämför dig själv med dina kollegor') &&
          ft.includes('Det viktigaste i schemat') &&
          ft.includes('Alla kollegor'),
        'rättvisevyn saknar innehåll',
      );
      await setInput('#fairMe', '0');
      await waitFor('document.querySelectorAll(".fme-tile").length === 6', 3000, '6 rättvisekort');
      await js('document.querySelector("[data-fsort=burden]").click()');
      await js('document.querySelector("#modeSeg [data-mode=vecka]").click()');
    });

    await step('Inställningar: bemanningskurvan visas, tid läggs till och ångras', async () => {
      await js('document.querySelector("#mainNav [data-tab=regler]").click()');
      await waitFor('!!document.querySelector("#tab-regler .cvchart svg")', 3000, 'bemanningskurva');
      const n = await js('document.querySelectorAll("[data-cvi]").length');
      await js('document.getElementById("cvAdd").click()');
      await waitFor(`document.querySelectorAll("[data-cvi]").length > ${n}`, 3000, 'ny kurvtid');
      await js('document.getElementById("btnUndo").click()');
      await waitFor(`document.querySelectorAll("[data-cvi]").length === ${n}`, 3000, 'ångra kurvtid');
      await js('document.querySelector("[data-cvw=weekend]").click()');
      expect(
        await js('document.querySelector("[data-cvw=weekend]").getAttribute("aria-current") === "true"'),
        'helgkurvan visas inte',
      );
      await js('document.querySelector("#mainNav [data-tab=schema]").click()');
    });

    await step('Klistra in från Excel är borttagen och Ladda ner PDF har avdelning + grupp', async () => {
      expect(
        await js('!document.querySelector("[data-paste]")'),
        'knappen Klistra in från Excel finns kvar',
      );
      await js('document.getElementById("btnPdf").click()');
      await waitFor('!!document.getElementById("prUnit")', 3000, 'PDF-panelen');
      const pt = await js('document.getElementById("sheet").innerText');
      expect(pt.includes('Ladda ner PDF') && pt.includes('A4 liggande'), 'PDF-panelen saknar text');
      expect(
        await js('document.querySelectorAll("#prUnit option").length >= 2'),
        'avdelningar saknas i PDF-valet',
      );
      expect(
        await js('document.querySelectorAll("#prGroup option").length >= 3'),
        'grupper saknas i PDF-valet',
      );
      await js('document.getElementById("shClose").click()');
    });

    await step('Verksamhetens namn och arbetsdag kan ändras', async () => {
      await js('document.querySelector("#mainNav [data-tab=regler]").click()');
      await waitFor('!!document.getElementById("st-org")', 3000, 'inställningar');
      await setInput('#st-org', 'Testgården');
      await waitFor(
        'document.getElementById("orgName").textContent === "Testgården"',
        3000,
        'orgName uppdaterad',
      );
      await setInput('#st-d1', '22:00');
      await setInput('#st-d0', '04:00');
      expect(
        await js('document.getElementById("st-d0").value === "06:45"'),
        'arbetsdagen fick börja före 05',
      );
    });

    await step('Radera allt visar välkomstsidan och guiden skapar ny verksamhet', async () => {
      await js('document.getElementById("rsAll").click()');
      await sleep(50);
      await js('document.getElementById("rsAll").click()');
      await waitFor('!!document.getElementById("wGuide")', 3000, 'välkomstsida');
      await js('document.getElementById("wGuide").click()');
      await waitFor('!!document.getElementById("gName")', 3000, 'guiden');
      await setInput('#gName', 'Solgården');
      await setInput('[data-gu="0"][data-f="name"]', 'Huset');
      await setInput('[data-gu="0"][data-f="groups"]', 'Norr, Söder');
      await setInput('#gStaff', 'Anna Larsson\t100\tNorr\nBo Ek\t75\tSöder\nCia Al\t80%');
      await waitFor(
        '/3 personer: Norr 2, Söder 1/.test(document.getElementById("gStaffInfo").textContent)',
        3000,
        'förhandsvisning personal',
      );
      await js('document.getElementById("gCreate").click()');
      await waitFor(idle, 60000, 'schemat för ny verksamhet');
      expect(
        await js('document.getElementById("orgName").textContent === "Solgården"'),
        'verksamheten lades inte upp',
      );
    });

    await step('Inga fel i konsolen', async () => {
      expect(!errors.length, errors.slice(0, 3).join(' | '));
    });
  } catch (e) {
    failed++;
    console.log('✗ ' + e.message);
  } finally {
    await cleanup();
  }
  console.log(failed ? `\n✗ ${failed} steg misslyckades` : '\n✓ Gränssnittet fungerar');
  process.exit(failed ? 1 : 0);
})();
