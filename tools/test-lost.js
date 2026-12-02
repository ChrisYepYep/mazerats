/* js/lost.js, the 404 page's near-miss check for the atlas and its robot-probe
   filter, run against a stub page.

     node tools/test-lost.js
*/
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "lost.js"), "utf8");

function run(pathname) {
    const sent = [], went = [];
    const window = { MazeErrors: { notFound: p => sent.push(p), leaving: () => {} } };
    const location = { pathname, replace: to => went.push(to) };
    vm.runInNewContext(src, { window, location, decodeURIComponent });
    return { sent, went, api: window.__mrLost };
}

let failures = 0;
const check = (label, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) failures++;
    console.log(`${ok ? "  ok  " : " FAIL "} ${label}${ok ? "" : `  (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}`);
};

for (const p of ["/hogwarts", "/Hogwarts", "/HOGWARTS/", "/hogwrts", "/hogwartz", "/Hog-Warts", "/atlas", "/Atlas",
    "/sorcerer", "/sorcerers-atlas", "/The-Sorcerers-Atlas", "/wizrd", "/wizzard", "/Wizard", "/wizards", "/wizard-map", "/hogwarts.html"])
    check(`${p} goes to the atlas`, run(p).went, ["/wizard"]);

for (const p of ["/witch", "/maze/abc", "/hogwarts/library", "/home2", "/guides", "/map", "/zzz", "/wiz"])
    check(`${p} is a 404, reported`, [run(p).went, run(p).sent], [[], [p]]);

for (const p of ["/wp-login.php", "/.env", "/wp-admin/", "/phpmyadmin", "/.git/config", "/admin", "/backup.zip"])
    check(`${p} is a probe, not reported`, [run(p).went, run(p).sent], [[], []]);

console.log(failures ? `\n${failures} FAILED\n` : "\nall passed\n");
process.exit(failures ? 1 : 0);
