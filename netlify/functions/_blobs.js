/* Opening a Netlify Blobs store, with the credential fallback this site
   needs.

   Netlify is supposed to inject siteID/token automatically inside a deployed
   Function, but that injection is unreliable here — which is why the image
   store has carried a fallback for a while. Bare getStore() THROWS when the
   injection doesn't happen, so anything calling it without this dies on its
   first blob access; the furni scanner did exactly that, stopping dead after
   its first progress write with no error anywhere.

   One copy, used by every store on the site, so the next thing to reach for
   Blobs can't rediscover the same trap. */

const { AsyncLocalStorage } = require("node:async_hooks");
const { getStore } = require("@netlify/blobs");

/* HOW LONG ONE CALL MAY TAKE (26 Dec 2026, the bug scan). The client waits
   for ever on a request nobody answers, and tries a failed one five times
   more with five seconds between, so in an outage a picture hung for over a
   minute. Now a call that has not finished in time fails, as one the store
   refused does, and what was on its way is stopped, so a write given up on
   can't be sent again later. Long enough for the client's own second try.
   Not for the tools/ scripts, which have no visitor waiting (as in _db.js). */
const READ_MS = 8000;
const WRITE_MS = 20000;         // and a list, which can be several requests
const LIMITS = { get: READ_MS, getWithMetadata: READ_MS, getMetadata: READ_MS, set: WRITE_MS, setJSON: WRITE_MS, delete: WRITE_MS, list: WRITE_MS };
const IN_FUNCTION = !(require.main && /[\\/]tools[\\/][^\\/]+$/.test(require.main.filename || ""));

const call = new AsyncLocalStorage();   // the signal of the call a request belongs to
function timedFetch(url, options) {
    const signal = call.getStore();
    return globalThis.fetch(url, signal ? { ...options, signal } : options);
}

function timed(store, limits = LIMITS) {
    return new Proxy(store, {
        get(target, name) {
            const real = target[name];
            if (typeof real !== "function") return real;
            if (!Object.prototype.hasOwnProperty.call(limits, name)) return real.bind(target);
            return (...args) => {
                const stop = new AbortController();
                const work = call.run(stop.signal, () => real.apply(target, args));
                // A paged list is walked by its caller, not waited for here.
                if (!work || typeof work.then !== "function") return work;
                let timer;
                const late = new Promise((ok, no) => {
                    timer = setTimeout(() => {
                        const err = Object.assign(new Error(`Netlify Blobs: no answer to ${name} in ${limits[name] / 1000}s`), { blobsTimedOut: true });
                        no(err);
                        stop.abort(err);
                    }, limits[name]);
                });
                return Promise.race([work, late]).finally(() => clearTimeout(timer));
            };
        }
    });
}

// Every store on the site is opened here, so each has the limit above.
function openStore(options) {
    const { NETLIFY_BLOBS_SITE_ID, NETLIFY_BLOBS_TOKEN } = process.env;
    const opts = { ...options, fetch: timedFetch };
    if (NETLIFY_BLOBS_SITE_ID && NETLIFY_BLOBS_TOKEN) Object.assign(opts, { siteID: NETLIFY_BLOBS_SITE_ID, token: NETLIFY_BLOBS_TOKEN });
    const store = getStore(opts);
    return IN_FUNCTION ? timed(store) : store;
}

const blobStore = name => openStore({ name });

module.exports = { blobStore, openStore, timed, timedFetch };
