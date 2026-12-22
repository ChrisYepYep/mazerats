/* Product codes put in by hand on /ecshop (22 Dec 2026, the owner's: Add or
   Amend Product Code on every furni, behind a password).

   The matching in _ecshop-codes.js can only go by what Habbo publishes; staff
   sometimes say otherwise. Each code somebody puts in is one row in the
   ecshop_code_edits collection, { _id: class name, code, at, by }, and wins
   over the matched one every time the list is built. Two furni never share a
   code: a matched one that a hand-made one uses is taken off its old furni.

   On the list: pe is 1 on a furni whose code was put in by hand. What the
   matching gave each furni is kept beside the items as autoCodes (class ->
   code, or the codes it may be), so a change can be undone at once. Who may
   change them, and the record of it, is ecshop-codes.js. */
const { getDb } = require("./_db");

const EDITS = "ecshop_code_edits";
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// class -> code. Throws when the database can't be asked.
async function readEdits() {
    const rows = await (await getDb()).collection(EDITS).find({}, { projection: { code: 1 } }).toArray();
    return new Map(rows.map(r => [r._id, r.code]));
}

// The matched codes on a stored copy; one from before autoCodes has only its items'.
const autoOf = state => (state && state.autoCodes) || snapshot(((state && state.items) || []).filter(i => !i.pe));
function snapshot(items) {
    const out = {};
    for (const it of items) if (it.pc || it.pm) out[it.c] = it.pc || it.pm;
    return out;
}
// The hand-made codes a stored copy already carries, for when the database can't be asked.
const editsOn = state => new Map(((state && state.items) || []).filter(i => i.pe && i.pc).map(i => [i.c, i.pc]));

function applyEdits(items, auto, edits) {
    const listed = new Set(items.map(i => i.c));
    const taken = new Set([...edits].filter(([c]) => listed.has(c)).map(([, code]) => code));
    for (const it of items) {
        delete it.pc; delete it.pm; delete it.pe;
        if (edits.has(it.c)) { it.pc = edits.get(it.c); it.pe = 1; continue; }
        const a = has(auto, it.c) ? auto[it.c] : null;
        if (typeof a === "string") { if (!taken.has(a)) it.pc = a; }
        else if (Array.isArray(a)) {
            const left = a.filter(c => !taken.has(c));
            if (left.length) it.pm = left;
        }
    }
}

// Whether the items leave out a hand-made code, or carry one since changed or put back.
const behind = (items, edits) => items.some(i => (edits.get(i.c) || "") !== (i.pe ? i.pc : ""));

module.exports = { EDITS, readEdits, autoOf, snapshot, editsOn, applyEdits, behind };
