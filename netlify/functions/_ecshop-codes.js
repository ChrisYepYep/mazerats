/* The product code of each furni on /ecshop (21 Dec 2026, the owner's).

   Staff's EC form looks furni up by PRODUCT code, not class name: the part
   between product_ and _name in Habbo's texts. Origins publishes them in
   origins.habbo.com/gamedata/productdata (23,200 on 21 Dec 2026, modern
   Habbo's among them), but nothing it publishes says which furni a code
   gives, and the two rarely match: rare_dragonlamp*4 is "a5 rare_dragonlamp",
   heart is "a2 heart", dyeable_door*63 is "dyeable_door_caramel_apple".

   So each furni ends up with one of:
     pc  its code: productdata has it, and it is known to be this furni's
     pm  codes it may be, when several share its name and nothing says which
         ("A1 E1P" to "A1 EHP" are all just "Chair")
     neither: Origins publishes no code for it that we can find

   HOW A CODE IS KNOWN, in order:
   1. productdata has a product whose code IS the class name (about 1,200).
   2. _ecshop-codes.json, matched on 21 Dec 2026 from the shape of the code,
      the names and descriptions in English, Spanish and Portuguese, and the
      furni's own colours, then read through by hand. "yes" is the code,
      "maybe" the ones it could be, "no" the furni whose nearest match is
      wrong. The numbers are NOT the same on both sides (pillow*5 is
      "a7 pillow"), and names can lie: grand_piano*1 is pink and called
      Turquoise. A few posters are only "maybe" though the numbers agree, as
      Habbo's English list calls that code something else ("poster 51" is a
      Basketball Hoop in Portuguese, a Dutch flag in English). Correct a pair
      there.
   3. For furni newer than that file: the one product with the same name and
      description, when no other furni has that name.
   A code is only ever given to one furni, and never one productdata has
   stopped listing. */

const TABLE = require("./_ecshop-codes.json");

const plain = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "");
// Bundles, badges and modern Habbo's collectables: never a furni on this list by name alone.
const NOT_A_FURNI = /^nft_|deal|^sg_|_bd$|_badge$|_free$|^gamenight_|^clothing_/i;

// productdata_json: code -> { n, d }. One code is a bare number there, hence String.
function parseProducts(pd) {
    const out = new Map();
    const list = pd && pd.productdata && pd.productdata.product;
    for (const p of Array.isArray(list) ? list : []) {
        if (p && p.code != null && p.code !== "") out.set(String(p.code), { n: String(p.name || ""), d: String(p.description || "") });
    }
    return out;
}

function giveCodes(items, products) {
    const used = new Set();
    const give = (it, code) => { it.pc = code; used.add(code); };
    const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    for (const it of items) if (products.has(it.c)) give(it, it.c);
    for (const it of items) {
        const code = !it.pc && has(TABLE.yes, it.c) && TABLE.yes[it.c];
        if (code && products.has(code) && !used.has(code)) give(it, code);
    }

    const byName = new Map(), named = new Map();
    for (const [code, p] of products) {
        const k = plain(p.n) && plain(p.d) && plain(p.n) + "|" + plain(p.d);
        if (k && !NOT_A_FURNI.test(code)) byName.set(k, (byName.get(k) || []).concat(code));
    }
    for (const it of items) named.set(plain(it.n), (named.get(plain(it.n)) || 0) + 1);
    const no = new Set(TABLE.no);
    for (const it of items) {
        if (it.pc || no.has(it.c)) continue;
        if (has(TABLE.maybe, it.c)) {
            const left = TABLE.maybe[it.c].filter(c => products.has(c) && !used.has(c));
            if (left.length) it.pm = left;
            continue;
        }
        if (!plain(it.d) || named.get(plain(it.n)) !== 1) continue;
        const hits = byName.get(plain(it.n) + "|" + plain(it.d)) || [];
        if (hits.length === 1 && !used.has(hits[0])) give(it, hits[0]);
    }
}

// productdata couldn't be read: the codes from the last copy.
function keepCodes(items, prevByClass) {
    for (const it of items) {
        const old = prevByClass.get(it.c);
        if (old && old.pc) it.pc = old.pc;
        else if (old && old.pm) it.pm = old.pm;
    }
}

module.exports = { parseProducts, giveCodes, keepCodes };
