/* THE PETS ON A PROFILE (11 Dec 2026, the owner's): up to three Habbo
   Origins dogs, cats and crocs a player has put on their own profile, as
   player_state.profile.pets. Typed in by the player: Origins tells nobody
   which pets an account owns, so nothing here is checked against the hotel.

   Each is { pet, breed, colour, name }: which animal, the breed as the
   game's number for it (its place in DATA.breeds, js/habbopets-data.js), the
   colour as the game's own code, and the name, at most 15 characters as in
   the game. The colours are the ones js/habbopets-art.js offers; the two
   lists have to say the same (tools/test-profile-pets.js checks). */
const { mottoHit, filterHit, ALLOWED } = require("./player-nick");

const PETS_MAX = 3;
const PET_NAME_MAX = 15;
const DOG_CAT = ["ff7b3a", "ff9763", "ffcdb3", "f59500", "fbbd5c", "fee4b2", "edd400", "f5e759", "fbf8b1", "84a95f", "b0c993", "dbefc7",
    "65b197", "91c7b5", "c5edde", "7f89b2", "98a1c5", "cad2ec", "a47fb8", "c09ed5", "dbc7e9", "bd7e9d", "da9dbd", "ecc6db",
    "dd7b7d", "f08b90", "f9babf", "ababab", "d4d4d4", "ffffff", "d98961", "dfa281", "f1d2c2", "d5b35f", "dac480"];
const CROC = ["fcfad3", "eaa7af", "86bc40", "e8ce25", "8e8839", "888f67", "5e9414", "84ce84", "96e75a", "88e70d", "b99105", "c8d71d", "838851", "c08337", "83a785"];
const KINDS = {
    dog: { breeds: 25, colours: new Set(DOG_CAT) },
    cat: { breeds: 25, colours: new Set(DOG_CAT) },
    croc: { breeds: 12, colours: new Set(CROC) }
};

const tidy = raw => String(raw).normalize("NFC").replace(/[‘’ʼ]/g, "'").replace(/\s+/g, " ").trim();

/* The nickname's word filter, profanity only: a cat called Admin fools
   nobody. Word by word, and with the gaps closed up as a nickname is read. */
function nameHit(name) {
    if (mottoHit(name)) return true;
    const hit = filterHit(name);
    return !!hit && hit.reason === "profanity";
}

// { pet } as it is to be stored, or { error } in words for the player.
function cleanPet(p) {
    if (!p || typeof p !== "object" || Array.isArray(p)) return { error: "Bad pet" };
    const kind = Object.prototype.hasOwnProperty.call(KINDS, p.pet) ? KINDS[p.pet] : null;
    if (!kind || !Number.isInteger(p.breed) || p.breed < 0 || p.breed >= kind.breeds || !kind.colours.has(p.colour)) return { error: "Bad pet" };
    if (typeof p.name !== "string" || p.name.length > 200) return { error: "Bad pet" };
    const name = tidy(p.name);
    if (!name) return { error: "Give your pet a name." };
    if ([...name].length > PET_NAME_MAX) return { error: `Pet names can be at most ${PET_NAME_MAX} characters.` };
    if (!ALLOWED.test(name) || !/[\p{L}\p{N}]/u.test(name)) return { error: "Pet names can use letters, numbers, spaces and - _ . ' ! ? only." };
    if (nameHit(name)) return { error: "The site doesn't allow that name. Try another." };
    return { pet: { pet: p.pet, breed: p.breed, colour: p.colour, name } };
}

// The whole list, as a save sends it: { pets } or { error }.
function cleanPets(list) {
    if (!Array.isArray(list)) return { error: "Bad pets" };
    if (list.length > PETS_MAX) return { error: `Your profile can show up to ${PETS_MAX} pets.` };
    const pets = [];
    for (const p of list) {
        const c = cleanPet(p);
        if (c.error) return c;
        pets.push(c.pet);
    }
    return { pets };
}

/* As stored, for anybody to see. Checked again on the way out, so one the
   word filter has since learned better of isn't shown. */
const petsOf = profile => (profile && Array.isArray(profile.pets) ? profile.pets : [])
    .map(p => cleanPet(p).pet).filter(Boolean).slice(0, PETS_MAX);

module.exports = { cleanPets, petsOf, KINDS, PETS_MAX, PET_NAME_MAX };
