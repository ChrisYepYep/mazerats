/* A NEW RECORD IS MADE ONCE (26 Dec 2026, the second scan). When a save landed
   but its answer was lost, the Warren said it hadn't worked, and pressing Save
   again made a second maze, or told every visitor twice.

   Each form that makes something new puts `_once`, a random key, in its POST
   and keeps the SAME key until that save is answered (AdminOnce, js/admin.js).
   The first use claims the key and keeps the answer; a repeat:
     - with the same thing in it is given that answer, and nothing runs;
     - with something different in it: 422 { once: "done" }, the first is made;
     - after a first that failed or was cut off part way, so nobody knows:
       422 { once: "unsure" }, and the key is let go;
     - while the first is still running: 425 { once: "running" }.

   Only for a live account the route lets write (`roles`: an owner or admin,
   and the atlas's own role for wizard.js): anybody else goes straight to the
   handler, which refuses them, so a stranger can't fill the collection. Without a key
   everything is as it was. Rows go after a day. */
const crypto = require("crypto");
const { getDb, ensureTtlIndex } = require("./_db");
const { SECURITY_HEADERS } = require("./_headers");
const { liveSessionRole, usernameFromToken, AUTH_UNAVAILABLE } = require("./_auth");

const COLLECTION = "once_keys";
const KEY = /^[A-Za-z0-9-]{16,64}$/;
const KEEP_S = 24 * 60 * 60;
const DEAD_MS = 60 * 1000;      // longer than any function may run: one still "running" was cut off

const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const refuse = (statusCode, once, error) => ({
    statusCode, headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" }, body: JSON.stringify({ once, error })
});
const RUNNING = () => refuse(425, "running", "That's still being saved. Give it a moment, then press again: it won't be made twice.");
const DONE = () => refuse(422, "done", "The one before this did go through, so this wasn't saved as well. Look in the list: change that one there, or press again if this is meant to be another.");
const UNSURE = () => refuse(422, "unsure", "The one before this may have gone through. Look in the list first, and press again only if it isn't there.");

let indexed = null;

function once(name, handler, roles = ["owner", "admin"]) {
    return async function (event, context, ...rest) {
        const plain = () => handler(event, context, ...rest);
        const method = String((event && event.httpMethod) || "").toUpperCase();
        if (method !== "POST" || typeof event.body !== "string" || !event.body.includes('"_once"')) return plain();
        let key, body;
        try {
            const sent = JSON.parse(event.body);
            key = sent._once;
            delete sent._once;
            body = JSON.stringify(sent);
        } catch (e) { return plain(); }
        // The key is this file's own: the handler, and so the stored record, never sees it.
        const run = () => handler({ ...event, body }, context, ...rest);
        if (typeof key !== "string" || !KEY.test(key)) return run();

        const digest = sha(body);
        let rows, row;
        try {
            const role = await liveSessionRole(event);
            if (!roles.includes(role)) return run();
            const _id = sha(`${name}|${usernameFromToken(event)}|${key}`);
            const db = await getDb();
            rows = db.collection(COLLECTION);
            if (!indexed) indexed = ensureTtlIndex(db, rows, "at", KEEP_S).catch(() => { indexed = null; });
            row = { _id, state: "running", digest, at: new Date() };
            const claimed = await rows.insertOne({ ...row }).then(() => true, e => { if (e && e.code === 11000) return false; throw e; });
            if (!claimed) {
                const was = await rows.findOne({ _id });
                if (!was) return RUNNING();
                if (was.state === "done") {
                    return was.digest === digest ? { statusCode: was.status, headers: was.headers, body: was.answer } : DONE();
                }
                if (was.state === "running" && Date.now() - new Date(was.at).getTime() < DEAD_MS) return RUNNING();
                await rows.deleteOne({ _id, state: was.state, at: was.at });
                return UNSURE();
            }
        } catch (e) {
            // Whether it was made before can't be asked, so nothing is made now.
            console.error(`${name}: could not check a save's key`, e);
            return AUTH_UNAVAILABLE;
        }

        const settle = set => rows.updateOne({ _id: row._id }, { $set: set }).catch(e => console.error(`${name}: could not keep a save's answer`, e));
        let res;
        try {
            res = await run();
        } catch (e) {
            await settle({ state: "failed" });
            throw e;
        }
        const status = (res && res.statusCode) || 500;
        if (status >= 500) await settle({ state: "failed" });
        // Refused, so nothing was made: the key is free for the corrected one.
        else if (status >= 400) await rows.deleteOne({ _id: row._id }).catch(() => {});
        else await settle({ state: "done", status, headers: res.headers || {}, answer: res.body === undefined ? "" : res.body });
        return res;
    };
}

module.exports = { once, COLLECTION, DEAD_MS };
