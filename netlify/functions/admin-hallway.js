/* /.netlify/functions/admin-hallway — the Warren's Hallway section (30 Nov 2026, the owner's: "give the Hallway its own section in the
   Warren"). Owner-only, as Activity is: it names players and Visitors and says where each was sent and when.

   GET ?range=24h|today|week|7d|30d|all  ->  { range, since, overview, log }
     overview  the Hallway and Lost Property in figures (_hallway-stats.js: the visitor log and the game's own records; it was Activity's
               Hallway tab until this section)
     log       every search the server dealt, from its own log (_hallway-log-stats.js): the spots, the things, the players, each search,
               and the map's floors to draw the spots on
   Each half in its own try: one failing is that half's note, never the page. */

const { getDb } = require("./_db");
const { isAuthorized, roleOf, UNAUTHORIZED, forbidden, AUTH_UNAVAILABLE } = require("./_auth");
const { COLLECTION: SITE_EVENTS, KEEP_DAYS: SITE_KEEP_DAYS } = require("./track");
const { SECURITY_HEADERS } = require("./_headers");
const { hallwayStats } = require("./_hallway-stats");
const { logStats } = require("./_hallway-log-stats");
const { LOG_KEEP_DAYS } = require("./_hallway-search-log");
const { publishedMap } = require("./_hallway-map");

const json = (statusCode, data) => ({ statusCode, headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" }, body: JSON.stringify(data) });

/* as admin-activity.js: UTC, ISO weeks from Monday */
const RANGES = {
    "24h": () => new Date(Date.now() - 864e5),
    "today": () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d; },
    "week": () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d; },
    "7d": () => new Date(Date.now() - 7 * 864e5),
    "30d": () => new Date(Date.now() - 30 * 864e5),
    "all": () => null
};

exports.handler = async (event) => {
    if (event.httpMethod !== "GET") return json(405, { error: "Method not allowed" });
    if (!isAuthorized(event)) return UNAUTHORIZED;
    let role;
    try { role = await roleOf(event); } catch (e) { return AUTH_UNAVAILABLE; }
    if (role === null) return UNAUTHORIZED;
    if (role !== "owner") return forbidden("Only an owner can read the Hallway's figures.");

    let db;
    try { db = await getDb(); } catch (e) { console.error("admin-hallway: database connection failed", e); return json(503, { error: "Database connection failed" }); }

    const asked = ((event.queryStringParameters || {}).range || "7d");
    const range = Object.prototype.hasOwnProperty.call(RANGES, asked) ? asked : "7d";
    const since = RANGES[range](), now = Date.now();

    let overview;
    try { overview = await hallwayStats(db, SITE_EVENTS, since, SITE_KEEP_DAYS, now); }
    catch (e) { console.error("admin-hallway: overview", e); overview = { error: "The Hallway's figures couldn't be read just now." }; }

    let log;
    try {
        const map = await publishedMap();
        /* which of the map's spots can be dealt: hallway-lost.js's own rule (a free tile beside it) */
        const dealable = map ? require("./hallway-lost")._for.spotsOf(map) : null;
        log = await logStats(db, since, now, map, { dealable });
        log.keepDays = LOG_KEEP_DAYS;
        if (!map) log.mapNote = "The published map couldn't be read just now, so the spots aren't drawn and spots never dealt aren't listed.";
    } catch (e) { console.error("admin-hallway: search log", e); log = { error: "The search log couldn't be read just now." }; }

    return json(200, { range, since: since ? since.toISOString() : null, now, overview, log });
};

exports.handler = require("./_errors").withErrorReporting("admin-hallway", exports.handler);
