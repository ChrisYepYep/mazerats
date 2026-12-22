/* Background check-ins in js/error-report.js (22 Dec 2026): a hidden tab's dropped requests are never filed, two at one
   moment are not a run, and a real outage still is. Nothing leaves this machine: fetch is a stand-in.
   node tools/test-error-background.js [another copy of error-report.js] */
const fs = require("fs"), path = require("path"), vm = require("vm");
const src = fs.readFileSync(process.argv[2] || path.join(__dirname, "../js/error-report.js"), "utf8");
const settle = () => new Promise(r => setImmediate(r));

async function run(steps) {
    let now = 1e12, timers = [], n = 0, answer = "drop";
    const sent = [], on = {};
    class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
    const listen = { addEventListener: (t, f) => { (on[t] = on[t] || []).push(f); }, removeEventListener() {} };
    const store = { getItem: () => null, setItem() {}, removeItem() {} };
    const document = { ...listen, visibilityState: "visible", title: "t", body: { className: "" }, documentElement: { className: "", getAttribute: () => null }, querySelectorAll: () => [], querySelector: () => null, hasFocus: () => true, cookie: "" };
    const win = {
        ...listen, document, Date: FakeDate, URL, console: { error() {} }, performance: { now: () => now - 1e12 },
        navigator: { userAgent: "Mozilla/5.0 (Linux; Android 10) Chrome/159 Mobile", onLine: true, maxTouchPoints: 5 },
        location: { href: "https://mazerats.net/home", origin: "https://mazerats.net", pathname: "/home", search: "", hash: "", hostname: "mazerats.net", host: "mazerats.net", protocol: "https:" },
        localStorage: store, sessionStorage: store, history: {}, matchMedia: () => ({ matches: false }), innerWidth: 360, innerHeight: 642, screen: { width: 360, height: 840 },
        setTimeout: (f, ms) => { timers.push({ id: ++n, at: now + (ms || 0), f }); return n; }, clearTimeout: id => { timers = timers.filter(t => t.id !== id); },
        fetch: (url, o) => {
            if (/site-errors/.test(url)) { sent.push(...JSON.parse(o.body).reports); return Promise.resolve({ status: 200 }); }
            return answer === "drop" ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve({ status: answer });
        }
    };
    win.window = win; win.self = win;
    vm.runInNewContext(src, win);
    const wait = async ms => {
        const end = now + ms;
        for (;;) {
            await settle();
            const t = timers.filter(x => x.at <= end).sort((a, b) => a.at - b.at)[0];
            if (!t) break;
            timers = timers.filter(x => x !== t); now = Math.max(now, t.at); t.f();
        }
        now = end; await settle();
    };
    const ping = (bg = true) => { win.fetch("/.netlify/functions/presence", { method: "POST", headers: bg ? { "X-Background": "1" } : {} }).catch(() => {}); };
    await steps({ ping, wait, see: v => { document.visibilityState = v; }, answer: a => { answer = a; } });
    await wait(20000);
    return sent.map(r => r.message);
}

(async () => {
    const cases = [
        ["the phone: hidden, two at once then another", [], async t => { t.see("hidden"); t.ping(); t.ping(); await t.wait(30000); t.ping(); }],
        ["in view, three in one instant", [], async t => { t.ping(); t.ping(); t.ping(); }],
        ["in view, a real outage: three a minute apart", ["Network failure on presence"], async t => { for (let i = 0; i < 3; i++) { t.ping(); await t.wait(60000); } }],
        ["in view, one success between failures", [], async t => { t.ping(); await t.wait(60000); t.ping(); await t.wait(60000); t.answer(200); t.ping(); await t.wait(60000); t.answer("drop"); t.ping(); }],
        ["hidden, the server answering 500 three times", ["HTTP 500 from presence"], async t => { t.see("hidden"); t.answer(500); for (let i = 0; i < 3; i++) { t.ping(); await t.wait(60000); } }],
        ["an ordinary call failing once is still filed", ["Network failure on presence"], async t => { t.ping(false); }]
    ];
    let bad = 0;
    for (const [name, want, steps] of cases) {
        const got = await run(steps), ok = JSON.stringify(got) === JSON.stringify(want);
        if (!ok) bad++;
        console.log((ok ? "ok    " : "WRONG ") + name + (ok ? "" : "  got " + JSON.stringify(got)));
    }
    process.exitCode = bad ? 1 : 0;
})();
