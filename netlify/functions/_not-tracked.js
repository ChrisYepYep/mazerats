/* The owner, left out of the site's own tracking.

   HIS ACCOUNT, AND NOTHING ELSE (1 Dec 2026, the owner's: "Scrap the IP
   thing and just make it so my account doesn't get tracked - as in the
   discord linked account ChrisYepYep"). The 30 Nov version also left out the
   networks he signed in to the Warren from, and learned more ids from the
   browser he used; both are gone. A network can be shared by strangers (an
   IPv4 address on mobile data is a whole carrier's), and nothing learned can
   go stale or catch somebody else.

   His account is matched by its Discord id, which is the player id
   (players.id) and which nobody else can take: a nickname, a Discord display
   name or a Habbo name can all be set to "ChrisYepYep" by anybody, so no name
   is ever matched.

   WHAT IT LEAVES OUT (the callers): the Activity record (track.js), the live
   Users count (presence.js), the Hallway's search log (hallway-lost.js) and
   the Warren's Hallway figures (_hallway-stats.js, _hallway-log-stats.js),
   whenever the request is signed in as him (the mr_player cookie) or the row
   is his. js/track.js also sends nothing from a browser holding his Warren
   token. His game itself is untouched: Lost Property keeps his finds, points
   and hunts, and the leaderboards are their own business.

   The `not_tracked` collection the earlier version kept is no longer read or
   written; its rows age out on their own TTL. */

// ChrisYepYep's Discord account (players.id).
const OWNER_PLAYER_IDS = new Set(["782534308081696769"]);

function playerOf(event) {
    try { return require("./_player").playerFrom(event); } catch (e) { return null; }
}

/* Whether this request, or the player id given, is his. `db` is unused now
   and kept so the callers need not change. Fails open to "tracked". */
async function isNotTracked(db, event, playerId) {
    try {
        if (playerId != null && OWNER_PLAYER_IDS.has(String(playerId))) return true;
        if (event) {
            const me = playerOf(event);
            if (me && me.id != null && OWNER_PLAYER_IDS.has(String(me.id))) return true;
        }
    } catch (e) { /* tracked, as ever */ }
    return false;
}

// Every id the Warren's figures leave out.
async function notTrackedIds() {
    return new Set(OWNER_PLAYER_IDS);
}

module.exports = { isNotTracked, notTrackedIds, OWNER_PLAYER_IDS };
