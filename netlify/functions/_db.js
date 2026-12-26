/* Shared MongoDB connection helper for Netlify Functions.
   Caches the client across warm serverless invocations instead of
   reconnecting on every request. */
const { MongoClient } = require("mongodb");

/* ---- HOW MANY CONNECTIONS THIS IS ALLOWED TO OPEN, and why it matters.

   The Node driver defaults to maxPoolSize: 100. That is a sensible number
   for one long-lived server and the wrong number entirely for a serverless
   function, because there is not one of these — Netlify runs as many
   instances as the traffic needs, each with its own client and its own
   pool. Twenty concurrent instances at the default is two thousand
   connections asked of a cluster whose plan allows five hundred, and what
   happens then is not a slow site: it is connections being refused, which
   surfaces as the archive failing to load for everybody at once.

   The ceiling is low because the work is small. A function invocation
   handles ONE request and almost every request here is a single query, so
   the pool is idle the moment it has answered. Three (4 Nov 2026; it was
   five) still serves the handlers that ask several things in parallel (the
   sitemap, daily-scores): they queue for a moment on a connection already
   open, which on a cold instance beats opening five, each with its own TLS
   and sign-in, at a cluster with a connection cap.

   This is the setting that decides whether a launch-day crowd is served or
   turned away, and it had never been set. */
const MAX_POOL = 3;

/* A connection nobody has used for a minute is closed. A warm instance can
   sit idle for many minutes before Netlify reaps it, and Atlas counts every
   one of its connections against the cap all that time. A minute keeps them
   for a burst of traffic, and only a quiet instance pays to reconnect. */
const MAX_IDLE_MS = 60 * 1000;

/* And how long to wait before admitting the cluster is not answering.

   The driver's default is thirty seconds, which is longer than a function
   is allowed to run — so a cluster that is unreachable produced a timeout
   at the platform's hand rather than an error this code could return, and
   the caller saw a dead request instead of a handled failure. Five seconds
   is comfortably longer than a healthy connect and comfortably shorter
   than every client timeout on the front end (js/api.js allows 10s, then
   15s, before falling back to the bundled archive). */
const SERVER_SELECTION_MS = 5000;

/* The same idea for the two waits server selection does not cover: opening
   the TCP/TLS connection itself, and a query that was sent and never
   answered. The driver's defaults are 30s and "forever", so a cluster that
   was reachable but stalled (a failover mid-query, a saturated tier) held
   the function until the platform killed it at ten seconds — and the
   caller got Lambda's own timeout body instead of the JSON 503 every
   handler knows how to send.

   The socket allowance is a little longer than the others because it
   bounds a whole operation, not a handshake, and the heaviest queries a
   function runs (the activity log's aggregation, the leaderboards' group
   stages) should get to finish on a slow day. Seven seconds (it was eight)
   lands inside a ten-second function limit even after a cold connect, with
   room to answer. Waiting for a free connection from the pool is held to
   the connect's five, as the driver would otherwise wait for ever.

   Functions only. The tools/ scripts share this file, run under plain node
   on the owner's PC, and some of them (the furni scan, the level builds)
   do long operations that have every right to take longer; they have no
   platform timeout to beat. Told apart by the script that was started,
   not by an environment variable: the admin's scan button spawns
   tools/furni-scan-local.js from inside a function with the function's
   whole environment copied across (AWS_LAMBDA_FUNCTION_NAME included), so
   only the entry point says which one this is. */
const CONNECT_MS = 5000;
const SOCKET_MS = 7000;
/* PATIENT, for a function that would rather wait than fail (26 Dec 2026, the
   opening rush): event-albums.js asks for it as it loads, and each function is
   bundled apart, so nothing else is changed by it. The free database takes 100
   calls a second and makes the rest wait their turn. Giving up after seven
   seconds only sent the same call again behind the others: with 500 people
   entering and the rest of the site asking 100 a second, waiting twenty made a
   quarter fewer calls and entries a third sooner (.claude/bug-scan-2026-12-26b-
   entries-server.md). One connection, not three: the calls queue at the
   database either way, and five hundred is all it has for every instance. */
let socketMs = SOCKET_MS, waitMs = CONNECT_MS, poolMax = MAX_POOL;
function patient() { socketMs = 20000; waitMs = 40000; poolMax = 1; }
const IN_FUNCTION = !(require.main && /[\\/]tools[\\/][^\\/]+$/.test(require.main.filename || ""));

/* The PROMISE is cached, not the client, and that is not a detail.

   Caching the client meant two things went wrong under exactly the
   conditions a busy launch produces. Two invocations arriving in the same
   warm instance before the first connect resolved both saw a client that
   existed and neither waited for it. And worse: if connect() REJECTED, the
   dead client stayed in the variable for the life of that instance, so a
   single transient Atlas hiccup left one warm instance failing every
   request it was handed afterwards, with nothing to clear it but a cold
   start.

   Caching the promise fixes both. Concurrent callers await the same
   connect, and a rejection clears the cache so the next request tries
   again rather than inheriting the failure. */
let clientPromise = null;

async function getDb() {
    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI environment variable is not set");
    }
    if (!clientPromise) {
        const client = new MongoClient(process.env.MONGODB_URI, {
            maxPoolSize: poolMax,
            maxIdleTimeMS: MAX_IDLE_MS,
            serverSelectionTimeoutMS: SERVER_SELECTION_MS,
            ...(IN_FUNCTION ? { connectTimeoutMS: CONNECT_MS, socketTimeoutMS: socketMs, waitQueueTimeoutMS: waitMs } : {})
        });
        const mine = client.connect().catch(err => {
            if (clientPromise === mine) clientPromise = null;      // let the next request try again
            throw err;
        });
        clientPromise = mine;
        /* A WEDGED POOL IS LET GO TOO (16 Nov 2026, the Warren's Errors tab:
           "HTTP 503 from whats-new"). One warm whats-new instance had all
           MAX_POOL of its connections checked out and none coming back, so
           every request it was handed waited out waitQueueTimeoutMS and
           answered 503 (MongoWaitQueueTimeoutError in the function log), the
           public read and the Warren's alike, for as long as Netlify kept
           that instance warm. The client is never closed and a pool never
           gives back a connection it has lost track of, so that was the rest
           of the instance's life: the same trap as the rejected connect
           above. Now a checkout that times out drops this client (closed in
           the background), and the next request makes a new one. The request
           that timed out still fails; the ones after it don't. */
        client.on("connectionCheckOutFailed", ev => {
            if (!ev || ev.reason !== "timeout" || clientPromise !== mine) return;
            clientPromise = null;
            console.error("_db: a connection checkout timed out; this client is dropped and the next request reconnects");
            client.close(true).catch(() => {});
        });
    }
    const client = await clientPromise;
    return client.db("mazerats");
}

// Memoized the same way cachedClient above is — createIndex is cheap/no-op
// once an identical index already exists, but there's no reason to pay
// even that round-trip on every single request when a warm invocation can
// just remember it already checked. Used by rooms.js/events.js/
// contributors.js so their id-uniqueness is enforced atomically by Mongo
// itself (insert-and-catch-the-duplicate-key-error) instead of a
// check-then-insert race where two near-simultaneous requests can both
// pass a findOne() check before either insert lands, producing two
// documents with the same id.
const ensuredIndexes = new Set();

/* `field` is one field name, or an array of them for a compound key.

   The array form is what ff-scores.js's tournament board needs: its rows
   are unique per (tournament, player) rather than per player, because the
   same person has a row in every meet. A unique index on playerId alone
   would be wrong there — it would let the second tournament overwrite the
   first — and no index at all would leave the upsert open to the same
   check-then-insert race described above, which is precisely the race a
   launch-day crowd is most likely to find.

   The memo key joins the fields, so ["tid","playerId"] and ["playerId"]
   on the same collection are remembered as different indexes. */
async function ensureUniqueIndex(collection, field) {
    const fields = Array.isArray(field) ? field : [field];
    const key = `${collection.collectionName}.${fields.join("+")}`;
    if (ensuredIndexes.has(key)) return;
    const spec = {};
    for (const f of fields) spec[f] = 1;
    await collection.createIndex(spec, { unique: true });
    ensuredIndexes.add(key);
}

/* A plain index, for a SORT rather than for uniqueness.

   `spec` is the full key document, so the direction of each field can be
   given — which matters, because an index only serves a sort whose fields
   and directions it matches in order.

   Memoised and swallowed on failure, unlike the unique one above, and the
   difference is deliberate. A missing unique index is a correctness
   problem and should be noticed; a missing sort index only means the
   query is slower, and taking a leaderboard down because an index could
   not be built is the wrong trade. */
async function ensureIndex(collection, spec) {
    const key = `${collection.collectionName}.sort:${JSON.stringify(spec)}`;
    if (ensuredIndexes.has(key)) return;
    ensuredIndexes.add(key);       // set first: one attempt per warm instance
    try {
        await collection.createIndex(spec);
    } catch (e) { /* the query still works, just unaided */ }
}

/* A TTL index that can change its length (3 Dec 2026). createIndex refuses
   an existing index with a different expireAfterSeconds (IndexOptionsConflict,
   code 85), so a shorter keep in the code would silently never apply. On that
   refusal the live index is changed in place with collMod. Throws if neither
   works, so callers keep their own fallback prune. */
async function ensureTtlIndex(db, collection, field, seconds) {
    try {
        await collection.createIndex({ [field]: 1 }, { expireAfterSeconds: seconds });
    } catch (e) {
        if (!(e && (e.code === 85 || e.codeName === "IndexOptionsConflict"))) throw e;
        try {
            await db.command({ collMod: collection.collectionName, index: { keyPattern: { [field]: 1 }, expireAfterSeconds: seconds } });
        } catch (e2) {
            /* (4 Dec 2026, the bug scan) collMod is a dbAdmin action, which the site's database user (readWrite) may not
               have; and it cannot turn a plain index on the field into a TTL one on every server version. Either way the
               old index is dropped and made again with the new length (dropIndex and createIndex are readWrite actions).
               Another instance dropping it first is fine: the create below still runs, and throws if it fails. */
            const old = (await collection.indexes()).find(ix => ix.key && Object.keys(ix.key).length === 1 && ix.key[field] === 1);
            if (old) await collection.dropIndex(old.name).catch(e3 => { if (!(e3 && (e3.code === 27 || e3.codeName === "IndexNotFound"))) throw e3; });
            await collection.createIndex({ [field]: 1 }, { expireAfterSeconds: seconds });
        }
    }
}

module.exports = { getDb, patient, ensureUniqueIndex, ensureIndex, ensureTtlIndex };
