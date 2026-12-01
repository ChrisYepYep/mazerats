/* The owner, left out of the site's own tracking (30 Nov 2026, the owner's:
   "Can we make it so my IP and anything from my ChrisYepYep accounts doesn't
   get tracked in activity and hallway activity etc?").

   REWORKED 1 DEC 2026 (the overnight bug scan, two scans independently). The
   first version matched any player NAMED ChrisYepYep (nickname, Discord
   display name, Habbo name), and any one can be set by anybody, so anyone
   could opt themselves out; and it remembered his network even when that was
   a single IPv4 address, which on mobile data or public Wi-Fi is shared by
   many strangers, who then vanished from the figures for months. Now nothing
   is matched by a name, and no address that may be shared is remembered.

   WHO IS LEFT OUT

   - His accounts, by id, learned rather than guessed by name: whenever he
     (the ChrisYepYep Warren account, not any owner) signs in to the Warren,
     or the Warren checks his session (auth.js), a player signed in on the
     same browser (the mr_player cookie) is remembered as his. Nobody is
     remembered for merely using his network: family play as themselves.
   - His IPv6 networks: the /64 a real Warren SIGN-IN came from (not every
     session check, so a café with the Warren already open is not added),
     remembered as a keyed hash (never the address) for NET_KEEP_DAYS from
     the last time. An IPv6 /64 is one household's or one phone's; an IPv4
     address may be a whole carrier's, so it is never remembered. Behind IPv4
     only, his Warren-signed browsers still send no Activity at all
     (js/track.js), and his accounts are still known by id.

   WHAT IT LEAVES OUT (the callers): the Activity record (track.js), the live
   Users count (presence.js), the Hallway's search log (hallway-lost.js) and
   the Warren's Hallway figures (_hallway-stats.js, _hallway-log-stats.js).
   His game itself is untouched: Lost Property still keeps his finds, points
   and hunts, and the leaderboards are their own business.

   One collection, `not_tracked`: { _id: "net6:<hash>" | "id:<player or
   visitor id>", at }. A TTL on `at` forgets each NET_KEEP_DAYS after it was
   last renewed. Rows of the first version ("net:", which may be IPv4) are
   not read, and age out. Reads are memoised a minute per warm instance.
   Every call fails open to "tracked": a lookup that cannot be made never
   loses a real visitor's figures. */
const crypto = require("crypto");
const { clientNet } = require("./_net");

const COLLECTION = "not_tracked";
const NET_KEEP_DAYS = 180;
const MEMO_MS = 60 * 1000;

let indexed = false;
function col(db) {
    const c = db.collection(COLLECTION);
    if (!indexed) {
        indexed = true;
        c.createIndex({ at: 1 }, { expireAfterSeconds: NET_KEEP_DAYS * 86400 }).catch(e => { indexed = false; console.error("not-tracked: index", e); });
    }
    return c;
}

/* The network as a code, keyed, so the stored value names no address. Only
   an IPv6 /64 (clientNet gives "x:x:x:x::/64"); null for IPv4, which may be
   shared by strangers. */
function netKey(event) {
    const net = clientNet(event);
    if (!net || !net.includes(":") || !process.env.SESSION_SECRET) return null;
    return crypto.createHmac("sha256", process.env.SESSION_SECRET).update("not-tracked|" + net).digest("base64").replace(/[+/=]/g, "").slice(0, 24);
}

function playerOf(event) {
    try { return require("./_player").playerFrom(event); } catch (e) { return null; }
}

let memo = { at: 0, nets: new Set(), ids: new Set() };
let loading = null;
async function lists(db) {
    if (Date.now() - memo.at < MEMO_MS) return memo;
    if (!loading) {
        loading = (async () => {
            try {
                const rows = await col(db).find({}, { projection: { _id: 1 } }).limit(5000).toArray();
                const nets = new Set(), ids = new Set();
                for (const r of rows) {
                    const k = String(r._id);
                    if (k.startsWith("net6:")) nets.add(k.slice(5));
                    else if (k.startsWith("id:")) ids.add(k.slice(3));
                }
                memo = { at: Date.now(), nets, ids };
            } catch (e) {
                console.error("not-tracked: read", e);
            } finally {
                loading = null;
            }
            return memo;
        })();
    }
    return loading;
}

/* The owner's request (auth.js, on a good owner sign-in or session check):
   its IPv6 network, and the player signed in on the same browser. Renewed at
   most once an hour per network per instance. */
const renewed = new Map(), idRenewed = new Map();
async function rememberOwnerNetwork(db, event, { network = true } = {}) {
    const me = playerOf(event);
    if (me && me.id) await rememberId(db, String(me.id));
    if (!network) return;
    const key = netKey(event);
    if (!key) return;
    if (Date.now() - (renewed.get(key) || 0) < 3600e3) return;
    renewed.set(key, Date.now());
    if (renewed.size > 200) renewed.clear();
    try {
        await col(db).updateOne({ _id: "net6:" + key }, { $set: { at: new Date() } }, { upsert: true });
        memo.nets.add(key);
    } catch (e) { console.error("not-tracked: remember network", e); }
}

/* Whether this request, or the player or Visitor id given, is the owner's.
   `playerId` may be a player id or "visitor:<v>". A player signed in on one
   of his networks is remembered as his from then on. */
async function isNotTracked(db, event, playerId) {
    try {
        const { nets, ids } = await lists(db);
        if (playerId != null && ids.has(String(playerId))) return true;
        if (event) {
            const me = playerOf(event);
            if (me && ids.has(String(me.id))) return true;
            const key = netKey(event);
            // Left out for being here, but not remembered as his: family on his network play as themselves elsewhere (1 Dec 2026).
            if (key && nets.has(key)) return true;
        }
    } catch (e) { /* tracked, as ever */ }
    return false;
}

/* Remembers a player or Visitor id as his, so rows already written under it
   are left out of the Warren's figures too. */
async function rememberId(db, id) {
    if (id == null || id === "") return;
    const key = "id:" + String(id).slice(0, 120);
    /* Renewed once a day while in use (1 Dec 2026, the bug scan): known ids were never written again, so one still in use aged out
       after NET_KEEP_DAYS and its rows came back into the figures. */
    if (memo.ids.has(String(id)) && Date.now() - (idRenewed.get(key) || 0) < 864e5) return;
    idRenewed.set(key, Date.now());
    if (idRenewed.size > 500) idRenewed.clear();
    try {
        await col(db).updateOne({ _id: key }, { $set: { at: new Date() } }, { upsert: true });
        memo.ids.add(String(id));
    } catch (e) { console.error("not-tracked: remember id", e); }
}

// Every id the Warren's figures leave out.
async function notTrackedIds(db) {
    try { return (await lists(db)).ids; } catch (e) { return new Set(); }
}

// For the tests.
function _reset() { memo = { at: 0, nets: new Set(), ids: new Set() }; renewed.clear(); idRenewed.clear(); }

module.exports = { isNotTracked, rememberOwnerNetwork, rememberId, notTrackedIds, netKey, COLLECTION, _reset };
