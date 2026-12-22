/* A PICTURE WITHOUT ITS NOTES (11 Dec 2026). A phone's photo carries where it
   was taken, when, and on what, inside the file. An album's pictures are shown
   to anybody with the link (event-albums.js), so those notes are cut out as
   each arrives. Not one pixel changes.

   JPEG: the APP1 (Exif, XMP), APP13 and comment sections go. A photo's "turn
   me this way up" is in its Exif, so when there is one it is written back,
   alone. Anything after the picture's end goes too. PNG: the eXIf, text and time chunks go.

   A file that doesn't read as its own format is answered null. */

function orientationOf(seg) {       // seg: an APP1 section's contents
    if (seg.length < 14 || seg.toString("latin1", 0, 6) !== "Exif\0\0") return 1;
    const t = seg.subarray(6);
    const le = t.toString("latin1", 0, 2) === "II";
    const u16 = o => (o + 2 <= t.length ? (le ? t.readUInt16LE(o) : t.readUInt16BE(o)) : 0);
    const u32 = o => (o + 4 <= t.length ? (le ? t.readUInt32LE(o) : t.readUInt32BE(o)) : 0);
    const ifd = u32(4);
    const n = u16(ifd);
    for (let i = 0; i < n && i < 200; i++) {
        const at = ifd + 2 + i * 12;
        if (u16(at) === 0x0112) { const v = u16(at + 8); return v >= 1 && v <= 8 ? v : 1; }
    }
    return 1;
}

// An Exif section holding the way up and nothing else.
function orientationSection(v) {
    const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, v, 0, 0, 0, 0, 0, 0]);
    const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
    const head = Buffer.from([0xff, 0xe1, 0, 0]);
    head.writeUInt16BE(body.length + 2, 2);
    return Buffer.concat([head, body]);
}

/* Where the picture ends, from the start of its data (22 Dec 2026, the bug
   scan): a phone's "motion" photo has a video after the picture, and some
   have a second picture, each with notes of its own. A 0xff in the data is
   followed by 0 or a restart mark; any other mark is a section to step over
   (a progressive JPEG has several). One with no end mark is kept whole. */
function endOfJpeg(b, at) {
    while (at + 1 < b.length) {
        const ff = b.indexOf(0xff, at);
        if (ff < 0 || ff + 1 >= b.length) return b.length;
        const m = b[ff + 1];
        if (m === 0xd9) return ff + 2;
        if (m === 0xff) at = ff + 1;
        else if (m === 0 || m === 1 || (m >= 0xd0 && m <= 0xd7)) at = ff + 2;
        else {
            if (ff + 4 > b.length) return b.length;
            at = ff + 2 + Math.max(2, b.readUInt16BE(ff + 2));
        }
    }
    return b.length;
}

function stripJpeg(b) {
    const keep = [];
    let turn = 1;
    let at = 2;
    for (;;) {
        // Any number of 0xff may pad a marker.
        if (b[at] !== 0xff) return null;
        while (b[at] === 0xff) at++;
        const marker = b[at++];
        if (marker === undefined) return null;
        if (marker === 0xda) {      // the picture itself, to its end mark
            const head = turn > 1 ? [orientationSection(turn)] : [];
            return Buffer.concat([b.subarray(0, 2), ...head, ...keep, Buffer.from([0xff, 0xda]), b.subarray(at, endOfJpeg(b, at))]);
        }
        if (at + 2 > b.length) return null;
        const size = b.readUInt16BE(at);
        if (size < 2 || at + size > b.length) return null;
        const body = b.subarray(at + 2, at + size);
        if (marker === 0xe1) { const o = orientationOf(body); if (o > 1) turn = o; }
        else if (marker !== 0xed && marker !== 0xfe) keep.push(Buffer.from([0xff, marker]), b.subarray(at, at + size));
        at += size;
    }
}

const PNG_NOTES = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);
function stripPng(b) {
    const keep = [b.subarray(0, 8)];
    let at = 8;
    while (at + 12 <= b.length) {
        const end = at + 12 + b.readUInt32BE(at);
        if (end > b.length) return null;
        const type = b.toString("latin1", at + 4, at + 8);
        if (!PNG_NOTES.has(type)) keep.push(b.subarray(at, end));
        at = end;
        if (type === "IEND") return Buffer.concat(keep);     // anything after it is not the picture
    }
    return null;
}

const strip = (buffer, mime) => (mime === "image/png" ? stripPng(buffer) : stripJpeg(buffer));
module.exports = { strip };
