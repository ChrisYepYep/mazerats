/* One call to the picture store may not hang (26 Dec 2026): netlify/functions/_blobs.js.
   Run: node tools/test-blobs-timeout.js */
const assert = require("assert"), os = require("os"), fs = require("fs"), path = require("path");
delete process.env.NETLIFY_BLOBS_SITE_ID; delete process.env.NETLIFY_BLOBS_TOKEN;
const { openStore, timed } = require("../netlify/functions/_blobs.js");
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
    const real = globalThis.fetch;
    const short = { get: 150, getWithMetadata: 150, set: 150, delete: 150, list: 150 };
    const opts = { name: "t", siteID: "s", token: "t", edgeURL: "http://127.0.0.1:9" };

    // Nobody answers: it fails in time, says which call, and the request is stopped.
    let asked = 0, stopped = 0;
    globalThis.fetch = (u, o) => new Promise((ok, no) => { asked++; o.signal.addEventListener("abort", () => { stopped++; no(o.signal.reason); }); });
    const store = timed(openStore(opts), short);
    for (const [name, args] of [["get", ["k"]], ["getWithMetadata", ["k", { type: "arrayBuffer" }]], ["set", ["k", "v"]], ["delete", ["k"]], ["list", []]]) {
        const t = Date.now();
        await assert.rejects(store[name](...args), e => e.blobsTimedOut === true && e.message.includes(name));
        assert(Date.now() - t < 1000, name + " took too long");
    }
    assert.strictEqual(asked, 5); assert.strictEqual(stopped, 5);

    // A write given up on is never sent again by the client's own retries (5s apart).
    let sent = 0;
    globalThis.fetch = async (u, o) => { if (o.signal.aborted) throw o.signal.reason; sent++; return new Response("", { status: 503 }); };
    await assert.rejects(store.set("k", "v"), e => e.blobsTimedOut === true);
    assert.strictEqual(sent, 1);
    await sleep(5600);
    assert.strictEqual(sent, 1, "a write was sent after it had been given up on");

    // Two calls at once keep their own limits.
    globalThis.fetch = (u, o) => (String(u).endsWith("/slow") ? new Promise((ok, no) => o.signal.addEventListener("abort", () => no(o.signal.reason))) : Promise.resolve(new Response("here")));
    const [slow, quick] = await Promise.allSettled([store.get("slow"), store.get("quick")]);
    assert.strictEqual(slow.status, "rejected"); assert.strictEqual(quick.value, "here");
    globalThis.fetch = real;

    // Against the client's own test server: everything still works, bytes, metadata and missing keys.
    const { BlobsServer } = require("@netlify/blobs/server");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mr-blobs-"));
    const server = new BlobsServer({ directory: dir, token: "t" });
    const { port } = await server.start();
    try {
        const s = timed(openStore({ ...opts, edgeURL: `http://127.0.0.1:${port}` }));
        const bytes = new Uint8Array(3e6).map((_, i) => i % 251);
        await s.set("a/pic", bytes.buffer, { metadata: { contentType: "image/png" } });
        const got = await s.getWithMetadata("a/pic", { type: "arrayBuffer" });
        assert(Buffer.from(got.data).equals(Buffer.from(bytes))); assert.strictEqual(got.metadata.contentType, "image/png");
        await s.setJSON("a/j", { n: 1 }); assert.deepStrictEqual(await s.get("a/j", { type: "json" }), { n: 1 });
        assert.deepStrictEqual((await s.list({ prefix: "a/" })).blobs.map(b => b.key).sort(), ["a/j", "a/pic"]);
        let pages = 0; for await (const p of s.list({ paginate: true })) { pages++; assert(p.blobs); } assert(pages > 0);
        await s.delete("a/j"); assert.strictEqual(await s.get("a/j"), null);
    } finally { await server.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
    console.log("blobs timeout OK");
})().catch(e => { console.error(e); process.exit(1); });
