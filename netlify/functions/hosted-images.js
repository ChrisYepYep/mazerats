/* /.netlify/functions/hosted-images: the Warren's Image Hosting (16 Dec 2026,
   the owner's: "a plain image upload function that will host images at a
   clean url ... also allow me to make folders").

   A picture uploaded here is served at /i/<folder>/<name>.<ext> on the site
   (a rewrite to image.js in netlify.toml), to link to from anywhere: Discord,
   Habbo, a forum. Nothing on the site itself points at these, so upload.js's
   "still in use" check has nothing to say about them and is not asked.

   GET ?full=1                 { folders: [path], images: [record] }. A live account.
   POST { folder: path }       makes a folder (and any parents it needs).   } site-scope
   POST { path, name, dataUrl } uploads into the folder at path ("" = top). } writes
   DELETE ?file=<path/name.ext>  deletes one picture.
   DELETE ?folder=<path>         deletes a folder, only when nothing is in it.

   A folder path is up to 4 parts of a-z, 0-9 and "-", joined by "/". A name
   is one such part; the type (png/jpg/gif/webp) comes from the file's own
   bytes. One name per folder whatever its type, so /i/x.png and /i/x.jpg
   never both exist. The blob key is "hosted/" + the address after /i/. */
const { getDb, ensureUniqueIndex } = require("./_db");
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
        if (event.httpMethod === "GET") {
            if (params.full !== "1") return json(400, { error: "Missing ?full=1" });
            if (!(await hasAccount(event))) return UNAUTHORIZED;
            const [f, i] = await Promise.all([
                folders.find({}, { projection: { _id: 0, path: 1 } }).limit(2000).toArray(),
                images.find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(5000).toArray()
            ]);
            return json(200, { folders: f.map(x => x.path).sort(), images: i });
        }

        if (!isAuthorized(event)) return UNAUTHORIZED;
        if (!(await canWrite(event, "site"))) return await refuseWrite(event);
        const who = usernameFromToken(event) || "";

        if (event.httpMethod === "DELETE") {
            if (params.file !== undefined) {
                const file = String(params.file || "");
                const rec = await images.findOne({ file });
                if (!rec) return json(404, { error: "That picture has gone already." });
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
        if (folder && !(await folders.findOne({ path: folder }))) return json(404, { error: "That folder has gone. Reload the list." });

        const base = (folder ? folder + "/" : "") + name;
        const file = base + "." + EXT_BY_MIME[type];
        const key = keyOf(file);
        if (!isSafeKey(key)) return json(400, { error: "That name can't be used." });
        await ensureUniqueIndex(images, "base");
        const record = {
            file, base, key, folder, name, ext: EXT_BY_MIME[type], type, bytes: buffer.length,
            url: "/i/" + file, createdAt: now, createdBy: who
        };
        try {
            await images.insertOne(record);
        } catch (e) {
            if (e && e.code === 11000) return json(409, { error: `There's already a picture called “${name}” in this folder.` });
            throw e;
        }
        try {
            await imagesStore().set(key, buffer, { metadata: { contentType: type } });
        } catch (e) {
            await images.deleteOne({ file }).catch(() => {});
            throw e;
        }
        const { _id, ...clean } = record;
        return json(201, clean);
    } catch (e) {
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        console.error("hosted-images: request failed", e);
        return json(500, { error: "Something went wrong with the image hosting. Try again in a minute." });
    }
};

/* Failures reported to /warren's Errors tab: see withErrorReporting in _errors.js. */
exports.handler = require("./_errors").withErrorReporting("hosted-images", exports.handler);
