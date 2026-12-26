/* /.netlify/functions/hosted-images: the Warren's Image Hosting (16 Dec 2026,
   the owner's: "a plain image upload function that will host images at a
   clean url ... also allow me to make folders").

   A picture uploaded here is served at /i/<folder>/<name>.<ext> on the site
   (a rewrite to image.js in netlify.toml), to link to from anywhere: Discord,
   Habbo, a forum. Nothing on the site itself points at these, so upload.js's
   "still in use" check has nothing to say about them and is not asked.

   GET ?full=1&path=<path>[&before=<createdAt>&file=<file>]
                               one folder's page: { path, folders: [path], counts: {subfolder: n},
                               images: [record], more }. See listFolder. A live account.
   GET ?full=1                 everything at once (the page from before paging), with `cut`.
   POST { folder: path }       makes a folder (and any parents it needs).   } site-scope
   POST { path, name, dataUrl[, small] } uploads into the folder at path    } writes
                               ("" = top); `small` is an optional small copy (smallOf).
   DELETE ?file=<path/name.ext>  deletes one picture.
   DELETE ?folder=<path>         deletes a folder, only when nothing is in it.
   POST { share: path, on }    shares a folder, or stops (17 Dec 2026, the owner's: "allow
                               me to link to a folder to show all the images in it").
   GET ?shared=<path>          a shared folder's pictures, for anyone: the page at
                               /f/<path> (album.html). Not shared, or gone: 404.

   A folder path is up to 4 parts of a-z, 0-9 and "-", joined by "/". A name
   is one such part; the type (png/jpg/gif/webp) comes from the file's own
   bytes. One name per folder whatever its type, so /i/x.png and /i/x.jpg
   never both exist. The blob key is "hosted/" + the address after /i/. */
const { getDb, ensureUniqueIndex, ensureIndex } = require("./_db");
const { strip } = require("./_strip-image");
const crypto = require("crypto");
const { isAuthorized, hasAccount, canWrite, refuseWrite, UNAUTHORIZED, usernameFromToken, isAuthUnavailable, AUTH_UNAVAILABLE } = require("./_auth");
const { SECURITY_HEADERS } = require("./_headers");
const { imagesStore } = require("./_images");
const { isSafeKey } = require("./_keys");

const IMAGES = "hosted_images", FOLDERS = "hosted_folders";
const MAX_BYTES = 4 * 1024 * 1024;
const PART = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const MAX_DEPTH = 4;
const EXT_BY_MIME = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
const SIGNATURES = {
    "image/png": b => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
    "image/jpeg": b => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
    "image/gif": b => b.length > 6 && b.toString("ascii", 0, 4) === "GIF8",
    "image/webp": b => b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP"
};
const sniff = b => Object.keys(SIGNATURES).find(t => SIGNATURES[t](b)) || null;
const noStore = { ...SECURITY_HEADERS, "Cache-Control": "no-store" };
const json = (statusCode, data) => ({ statusCode, headers: noStore, body: JSON.stringify(data) });

/* "" for the top, else the parts joined; null when it isn't a folder path. */
function folderPath(v) {
    if (v === undefined || v === null || v === "") return "";
    if (typeof v !== "string") return null;
    const parts = v.trim().replace(/^\/+|\/+$/g, "").split("/");
    if (parts.length > MAX_DEPTH || !parts.every(p => PART.test(p))) return null;
    return parts.join("/");
}
/* A file name as typed: lower case, runs of anything else made "-". */
function slug(v) {
    return String(v || "").toLowerCase().replace(/\.[a-z0-9]{2,5}$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
}
const parentsOf = path => path.split("/").map((_, i, a) => a.slice(0, i + 1).join("/"));
const keyOf = file => "hosted/" + file;
const IMAGE_URL = "/.netlify/functions/image?key=";

/* PAGED BY FOLDER (16 Dec 2026, the bug scan). The list was every record in
   one read (316KB for 1,200 pictures) and stopped silently at 5,000. Now the
   Warren asks for one folder at a time, PAGE pictures a go, newest first,
   with `more` when there are older ones (?before=<createdAt>&file=<file> for
   the next page). Every folder's path still comes, for the breadcrumbs and
   the folder rows, with how many things are in each of this folder's own
   subfolders. Anything cut short says so. */
const PAGE = 200;
const FOLDER_MAX = 2000;
const ALL_MAX = 5000;
const SHARED_MAX = 1000;    // pictures on a shared folder's page
const CHILD_MAX = 300;      // subfolders counted per listing
const COUNT_MAX = 10000;    // "10,000+" past this

const exactly = path => new RegExp("^" + path.replace(/-/g, "\\-") + "(/|$)");
const under = path => new RegExp("^" + path.replace(/-/g, "\\-") + "/");

async function listFolder(images, folders, params) {
    const path = folderPath(params.path);
    if (path === null) return json(400, { error: "That folder isn't one." });
    let query = { folder: path };
    if (params.before !== undefined) {
        const before = String(params.before), file = String(params.file || "");
        if (!/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(before)) return json(400, { error: "Invalid ?before" });
        // Same createdAt, later file: the sort's own tie-break, so no picture is skipped or repeated.
        query = { folder: path, $or: [{ createdAt: { $lt: before } }, { createdAt: before, file: { $gt: file } }] };
    }
    await ensureIndex(images, { folder: 1, createdAt: -1, file: 1 });
    const [f, i] = await Promise.all([
        folders.find({}, { projection: { _id: 0, path: 1, shared: 1 } }).limit(FOLDER_MAX + 1).toArray(),
        images.find(query, { projection: { _id: 0 } }).sort({ createdAt: -1, file: 1 }).limit(PAGE + 1).toArray()
    ]);
    const all = f.slice(0, FOLDER_MAX).map(x => x.path).sort();
    if (path && !all.includes(path) && f.length <= FOLDER_MAX) return json(404, { error: "That folder has gone. Reload the list." });
    const depth = path ? path.split("/").length + 1 : 1;
    const kids = all.filter(p => p.split("/").length === depth && (!path || p.startsWith(path + "/")));
    const counted = kids.slice(0, CHILD_MAX);
    const counts = await Promise.all(counted.map(async p => {
        const [pics, subs] = await Promise.all([
            images.countDocuments({ folder: exactly(p) }, { limit: COUNT_MAX }),
            folders.countDocuments({ path: under(p) }, { limit: COUNT_MAX })
        ]);
        return [p, pics + subs];
    }));
    return json(200, {
        path, folders: all, counts: Object.fromEntries(counts),
        shared: f.slice(0, FOLDER_MAX).filter(x => x.shared === true).map(x => x.path).sort(),
        images: i.slice(0, PAGE), more: i.length > PAGE,
        ...(f.length > FOLDER_MAX ? { foldersCut: true } : {}),
        ...(kids.length > CHILD_MAX ? { countsCut: true } : {})
    });
}

/* A WebP's notes: its EXIF and XMP chunks go, and the VP8X header's flags
   for them are cleared. _strip-image.js does JPEG and PNG. null when the
   file doesn't read as a WebP. */
function stripWebp(b) {
    if (b.length < 12 || b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WEBP") return null;
    const keep = [];
    let at = 12;
    while (at + 8 <= b.length) {
        const type = b.toString("latin1", at, at + 4);
        const size = b.readUInt32LE(at + 4);
        const end = at + 8 + size + (size & 1);
        if (at + 8 + size > b.length) return null;
        if (type === "VP8X" && size >= 1) {
            const c = Buffer.from(b.subarray(at, Math.min(end, b.length)));
            c[8] &= ~0x0c;              // EXIF (0x08) and XMP (0x04) flags
            keep.push(c);
        } else if (type !== "EXIF" && type !== "XMP ") keep.push(b.subarray(at, Math.min(end, b.length)));
        at = end;
    }
    const body = Buffer.concat(keep);
    const head = Buffer.alloc(12);
    head.write("RIFF", 0, "latin1");
    head.writeUInt32LE(body.length + 4, 4);
    head.write("WEBP", 8, "latin1");
    return Buffer.concat([head, body]);
}

/* Where a phone's photo was taken (Exif/GPS) and its other notes are cut out
   before the picture is stored (16 Dec 2026, the bug scan), as event
   albums' are: a hosted picture is linked from anywhere. Not one pixel
   changes. A GIF carries no such notes. null when the file can't be read. */
function stripNotes(buffer, type) {
    if (type === "image/jpeg" || type === "image/png") return strip(buffer, type);
    if (type === "image/webp") return stripWebp(buffer);
    return buffer;
}

/* The small copy the Warren makes as it uploads (16 Dec 2026): its list
   showed every picture full size as its own thumbnail. Optional: a picture
   sent without one, or with one that doesn't read, is stored without, and the
   list falls back to the picture itself, as for every picture from before. */
const SMALL_MAX = 120 * 1024;
function smallOf(dataUrl) {
    if (typeof dataUrl !== "string") return null;
    const m = /^data:[^;,]*;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!m) return null;
    const b = Buffer.from(m[1], "base64");
    if (!b.length || b.length > SMALL_MAX) return null;
    const type = sniff(b);
    if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp") return null;
    const clean = stripNotes(b, type);
    return clean ? { buffer: clean, type } : null;
}

/* A SHARED FOLDER'S PAGE (17 Dec 2026). Only a folder the owner has shared
   (the Share button in the Warren) is listed, and only its own pictures, in
   the order they went up: the page reads like an album. Each picture's
   address is already public at /i/...; this is the list of them. Nothing
   about who uploaded or when goes out. A folder never shared, unshared, or
   gone all answer the same 404, so a guessed name tells nobody anything. */
async function sharedFolder(images, folders, raw) {
    const path = folderPath(raw);
    const none = json(404, { error: "No shared folder here." });
    if (!path) return none;
    const f = await folders.findOne({ path });
    if (!f || f.shared !== true) return none;
    await ensureIndex(images, { folder: 1, createdAt: 1, file: 1 });
    const list = await images.find({ folder: path }, { projection: { _id: 0, url: 1, thumb: 1, name: 1, ext: 1 } })
        .sort({ createdAt: 1, file: 1 }).limit(SHARED_MAX + 1).toArray();
    return {
        statusCode: 200,
        headers: { ...SECURITY_HEADERS, "Cache-Control": "public, max-age=60", "X-Robots-Tag": "noindex, nofollow" },
        body: JSON.stringify({
            path, name: path.split("/").pop(),
            images: list.slice(0, SHARED_MAX).map(i => ({ url: i.url, name: i.name + "." + i.ext, ...(i.thumb ? { thumb: i.thumb } : {}) })),
            ...(list.length > SHARED_MAX ? { cut: true } : {})
        })
    };
}

exports.handler = async (event) => {
    let db;
    try {
        db = await getDb();
    } catch (e) {
        console.error("hosted-images: database connection failed", e);
        return json(503, { error: "Database connection failed" });
    }
    const images = db.collection(IMAGES), folders = db.collection(FOLDERS);
    const params = event.queryStringParameters || {};

    try {
        if (event.httpMethod === "GET" && params.shared !== undefined) return await sharedFolder(images, folders, params.shared);
        if (event.httpMethod === "GET") {
            if (params.full !== "1") return json(400, { error: "Missing ?full=1" });
            if (!(await hasAccount(event))) return UNAUTHORIZED;
            /* No ?path: the whole list, as before, for a Warren tab still
               running the page from before folders were paged. It says when
               it was cut short (`cut`) rather than stopping silently. */
            if (params.path === undefined) {
                const [f, i] = await Promise.all([
                    folders.find({}, { projection: { _id: 0, path: 1 } }).limit(FOLDER_MAX + 1).toArray(),
                    images.find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(ALL_MAX + 1).toArray()
                ]);
                return json(200, {
                    folders: f.slice(0, FOLDER_MAX).map(x => x.path).sort(), images: i.slice(0, ALL_MAX),
                    ...(f.length > FOLDER_MAX ? { foldersCut: true } : {}), ...(i.length > ALL_MAX ? { cut: true } : {})
                });
            }
            return await listFolder(images, folders, params);
        }

        if (!isAuthorized(event)) return UNAUTHORIZED;
        if (!(await canWrite(event, "site"))) return await refuseWrite(event);
        const who = usernameFromToken(event) || "";

        if (event.httpMethod === "DELETE") {
            if (params.file !== undefined) {
                const file = String(params.file || "");
                const rec = await images.findOne({ file });
                if (!rec) return json(404, { error: "That picture has gone already." });
                /* The small copy first, and its failure stops the rest (26 Dec 2026, the second scan): with the
                   record gone nothing named it, and it stayed at its public address. Delete again finishes it. */
                if (typeof rec.thumbKey === "string" && rec.thumbKey.startsWith("hosted/.small/") && isSafeKey(rec.thumbKey)) {
                    await imagesStore().delete(rec.thumbKey);
                }
                if (isSafeKey(rec.key)) await imagesStore().delete(rec.key);
                await images.deleteOne({ file });
                return json(200, { deleted: file });
            }
            const path = folderPath(params.folder);
            if (!path) return json(400, { error: "Missing folder" });
            const inside = new RegExp("^" + path.replace(/-/g, "\\-") + "(/|$)");
            const [pics, subs] = await Promise.all([
                images.countDocuments({ folder: inside }, { limit: 1 }),
                folders.countDocuments({ path: { $regex: "^" + path.replace(/-/g, "\\-") + "/" } }, { limit: 1 })
            ]);
            if (pics || subs) return json(409, { error: "Empty the folder first: it still has pictures or folders in it." });
            const res = await folders.deleteOne({ path });
            if (!res.deletedCount) return json(404, { error: "That folder has gone already." });
            return json(200, { deleted: path });
        }

        if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });
        let body;
        try {
            body = JSON.parse(event.body || "{}");
        } catch (e) {
            return json(400, { error: "Invalid request body" });
        }
        if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });
        const now = new Date().toISOString();

        // A folder shared, or not.
        if (body.share !== undefined) {
            const path = folderPath(body.share);
            if (!path) return json(400, { error: "Only a folder can be shared." });
            const res = await folders.updateOne({ path }, { $set: { shared: body.on === true, sharedAt: now, sharedBy: who } });
            if (!res.matchedCount) return json(404, { error: "That folder has gone. Reload the list." });
            return json(200, { folder: path, shared: body.on === true, url: "/f/" + path });
        }

        // A new folder, and the ones above it.
        if (body.folder !== undefined && body.dataUrl === undefined) {
            const path = folderPath(body.folder);
            if (!path) return json(400, { error: `A folder name is letters, numbers and dashes, up to ${MAX_DEPTH} deep.` });
            await ensureUniqueIndex(folders, "path");
            for (const p of parentsOf(path)) {
                await folders.updateOne({ path: p }, { $setOnInsert: { path: p, createdAt: now, createdBy: who } }, { upsert: true }).catch(e => { if (!e || e.code !== 11000) throw e; });
            }
            return json(201, { folder: path });
        }

        // A picture.
        const folder = folderPath(body.path);
        if (folder === null) return json(400, { error: "That folder isn't one." });
        const name = slug(body.name);
        if (!name) return json(400, { error: "Give the picture a name: letters, numbers and dashes." });
        if (typeof body.dataUrl !== "string") return json(400, { error: "Missing the picture" });
        const m = /^data:[^;,]*;base64,(.+)$/.exec(body.dataUrl);
        if (!m) return json(400, { error: "Expected a base64 image data URL" });
        const buffer = Buffer.from(m[1], "base64");
        if (!buffer.length) return json(400, { error: "That file is empty." });
        if (buffer.length > MAX_BYTES) return json(400, { error: "Too big: keep pictures under 4MB." });
        const type = sniff(buffer);
        if (!type) return json(400, { error: "That file isn't a PNG, JPG, GIF or WebP picture." });
        const clean = stripNotes(buffer, type);
        if (!clean) return json(400, { error: "That picture couldn't be read. Try saving it again as PNG or JPG." });
        if (folder && !(await folders.findOne({ path: folder }))) return json(404, { error: "That folder has gone. Reload the list." });

        const base = (folder ? folder + "/" : "") + name;
        const file = base + "." + EXT_BY_MIME[type];
        const key = keyOf(file);
        if (!isSafeKey(key)) return json(400, { error: "That name can't be used." });
        /* The small copy's key carries random characters, so a name used
           again after a delete never meets a browser's cached copy. Under
           hosted/ so image.js reads it strongly, as the picture; ".small"
           can't be a folder name (PART), so it never meets a real one. */
        const small = smallOf(body.small);
        const thumbKey = small ? `hosted/.small/${base}-${crypto.randomBytes(4).toString("hex")}.${EXT_BY_MIME[small.type]}` : null;
        await ensureUniqueIndex(images, "base");
        const record = {
            file, base, key, folder, name, ext: EXT_BY_MIME[type], type, bytes: clean.length,
            url: "/i/" + file, createdAt: now, createdBy: who,
            ...(thumbKey && isSafeKey(thumbKey) ? { thumbKey, thumb: IMAGE_URL + thumbKey } : {})
        };
        try {
            await images.insertOne(record);
        } catch (e) {
            if (e && e.code === 11000) return json(409, { error: `There's already a picture called “${name}” in this folder.` });
            throw e;
        }
        try {
            await imagesStore().set(key, clean, { metadata: { contentType: type } });
        } catch (e) {
            await images.deleteOne({ file }).catch(() => {});
            throw e;
        }
        /* The small copy is a nicety: one that can't be stored leaves the
           picture listed without it (the list shows the picture itself). */
        if (record.thumbKey) {
            try {
                await imagesStore().set(record.thumbKey, small.buffer, { metadata: { contentType: small.type } });
            } catch (e) {
                console.error("hosted-images: small copy not stored", e && e.message);
                await images.updateOne({ file }, { $unset: { thumbKey: "", thumb: "" } }).catch(() => {});
                delete record.thumbKey; delete record.thumb;
            }
        }
        const { _id, thumbKey: _t, ...out } = record;
        return json(201, out);
    } catch (e) {
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        console.error("hosted-images: request failed", e);
        return json(500, { error: "Something went wrong with the image hosting. Try again in a minute." });
    }
};

/* Failures reported to /warren's Errors tab: see withErrorReporting in _errors.js. */
exports.handler = require("./_errors").withErrorReporting("hosted-images", exports.handler);
