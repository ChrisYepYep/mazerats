/* The owner, left out of the site's own tracking (30 Nov 2026, the owner's:
   "Can we make it so my IP and anything from my ChrisYepYep accounts doesn't
   get tracked in activity and hallway activity etc?").

   WHO IS LEFT OUT

   - Any player account named ChrisYepYep: its nickname, its Discord name or
     username, or its Habbo name (case and spaces aside). Looked up from the
     players collection, so a new account of his under that name is covered
     the day it signs in, with nothing to keep up to date.
   - His network. Not an address typed in somewhere: every time the owner
     signs in to the Warren (auth.js), the network the request came from
     (clientNet, a whole IPv6 /64 or one IPv4 address) is remembered here as
     a keyed hash, never as the address itself, and kept NET_KEEP_DAYS from
     the last sign-in on it. So his home connection, his phone's, wherever he
     signs in, are recognised from then on, signed in or not, and a network he
     stops using drops out by itself.
   - A Hallway Visitor id (a signed-out player) or player id seen playing
     from one of those networks, remembered the same way, so the Warren's
     Hallway figures can leave out the rows already written under it.

   WHAT IT LEAVES OUT (the callers): the Activity record (track.js), the live
   Users count (presence.js), the Hallway's search log (hallway-lost.js) and
   the Warren's Hallway figures (_hallway-stats.js, _hallway-log-stats.js).
   His game itself is untouched: Lost Property still keeps his finds, points
   and hunts, the leaderboards are their own business.

   One collection, `not_tracked`: { _id: "net:<hash>" | "id:<player or
   visitor id>", at }. A TTL on `at` forgets each NET_KEEP_DAYS after it was
   last renewed. Reads are memoised a minute per warm instance. Every call
   fails open to "tracked": a lookup that cannot be made never loses a real
   visitor's figures. */
const crypto = require("crypto");
const { clientNet } = require("./_net");

const COLLECTION = "not_tracked";
const NET_KEEP_DAYS = 180;
const OWNER_NAME = /^\s*chris\s*yep\s*yep\s*$/i;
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

// The network as a code: keyed, so the stored value names no address.
function netKey(event) {
    const net = clientNet(event);
    if (!net || !process.env.SESSION_SECRET) return null;
    return crypto.createHmac("sha256", process.env.SESSION_SECRET).update("not-tracked|" + net).digest("base64").replace(/[+/=]/g, "").slice(0, 24);
}

let memo = { at: 0, nets: new Set(), ids: new Set() };
let loading = null;
async function lists(db) {
    if (Date.now() - memo.at < MEMO_MS) return memo;
    if (!loading) {
        loading = (async () => {
            try {
                const [rows, owners] = await Promise.all([
                    col(db).find({}, { projection: { _id: 1 } }).limit(5000).toArray(),
                    db.collection("players").find({
                        $or: [{ nick: OWNER_NAME }, { name: OWNER_NAME }, { username: OWNER_NAME }, { "habbo.name": OWNER_NAME }]
                    }, { projection: { _id: 0, id: 1 } }).limit(50).toArray()
                ]);
                const nets = new Set(), ids = new Set();
                for (const r of rows) {
                    const k = String(r._id);
                    if (k.startsWith("net:")) nets.add(k.slice(4));
                    else if (k.startsWith("id:")) ids.add(k.slice(3));
                }
                for (const p of owners) if (p && p.id != null) ids.add(String(p.id));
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

/* Remembers the network of a request the owner made (auth.js, on a good
   sign-in or session check). Renewed at most once an hour per network per
   instance. */
const renewed = new Map();
async function rememberOwnerNetwork(db, event) {
    const key = netKey(event);
    if (!key) return;
    if (Date.now() - (renewed.get(key) || 0) < 3600e3) return;
    renewed.set(key, Date.now());
    if (renewed.size > 200) renewed.clear();
    try {
        await col(db).updateOne({ _id: "net:" + key }, { $set: { at: new Date() } }, { upsert: true });
        memo.nets.add(key);
    } catch (e) { console.error("not-tracked: remember network", e); }
}

/* Whether this request, or the player or Visitor id given, is the owner's.
   `playerId` may be a player id or "visitor:<v>". */
async function isNotTracked(db, event, playerId) {
    try {
        const { nets, ids } = await lists(db);
        if (playerId != null && ids.has(String(playerId))) return true;
        if (event) {
            const key = netKey(event);
            if (key && nets.has(key)) return true;
            const { playerFrom } = require("./_player");
            const me = playerFrom(event);
            if (me && ids.has(String(me.id))) return true;
        }
    } catch (e) { /* tracked, as ever */ }
    return false;
}

/* Remembers a player or Visitor id seen playing from his network, so rows
   already written under it are left out of the Warren's figures too. */
async function rememberId(db, id) {
    if (id == null || id === "") return;
    const key = "id:" + String(id).slice(0, 120);
    if (memo.ids.has(String(id))) return;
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
function _reset() { memo = { at: 0, nets: new Set(), ids: new Set() }; renewed.clear(); }

module.exports = { isNotTracked, rememberOwnerNetwork, rememberId, notTrackedIds, netKey, OWNER_NAME, COLLECTION, _reset };
