/* The Hallway's soundtrack: lofi, played live with Web Audio, so it costs no download and never quite repeats.
   Eight tracks of a few minutes each over a record's quiet crackle, so there is never a silence.

   The lofi is in the sum: everything going through one worn tape (a single wobble, saturation, the top rolled off), one record's crackle and one small room.
   That's what makes them one album. Everything above the tape is each track's own: its feel, its drums or none, its bass, what plays the chords, what plays the tune, its tempo and even its time signature,
   and each has a second section to go to, so the same one isn't only ever four chords round again.

   Changing track is a handover, not an overlap of two songs:
     - the next track is transposed so it shares the old one's key signature, or moves one step round the circle of fifths
     - the old track finishes on a bar line: its drums, bass and tune stop and it rests on its home chord, going muffled as it goes
     - the new one starts on a bar line with only its chords, then bass and hats, then the full beat
     - only ever one bass, one tune and one beat at a time, and if the key moves the two don't overlap at all
     - the wobble is on the whole mix, so two tracks can't drift out of tune with each other

       HallwayAudio.start()         begin (needs a click first, as all browser audio does)
       HallwayAudio.stop()          fade out
       HallwayAudio.play(i)         hand over to track i
       HallwayAudio.next()          hand over to another track
       HallwayAudio.setVolume(0..1)
       HallwayAudio.onChange = fn   called when the track changes
       HallwayAudio.setPlace("gallery" | "hallway")   the Events Gallery has its own music: hand over to it, or back
       HallwayAudio.renderPreview(seconds, [i, j, ...], sampleRate, { noRecord }) -> an AudioBuffer with handovers spaced evenly, for checking */
(function () {
    "use strict";
    const LOOKAHEAD = 2.2, HANDOVER_LEAD = 30, ROOT_MIN = 44, ROOT_MAX = 55;
    const midi = n => 440 * Math.pow(2, (n - 69) / 12);
    const MAJOR = [0, 2, 4, 7, 9], MINOR = [0, 3, 5, 7, 10], MAJOR7 = [0, 2, 4, 5, 7, 9, 11], MINOR7 = [0, 2, 3, 5, 7, 8, 10];
    const barLenOf = tr => 60 / tr.bpm * (tr.beats || 4);

    /* chords are semitones above the root, all in the track's key; b is the second section, and form says how they come round.
       comp: what plays the chords. bass and drums: how those go. lead and tune: what plays the tune and how it moves. top: how muffled it is. room: how much of the room. gain: a trim, so it sits as loud as the rest. */
    const TRACKS = [
        /* the original: a dusty head-nod beat, electric piano stabs, a felt piano tune */
        { name: "The Long Carpet", root: 50, mode: "maj", bpm: 72, swing: .1, every: 1, mins: 4.2, lead: "felt", tune: "walk", density: .5, pad: 900, padVel: .026,
          comp: "stab", compAt: [0, 1.5, 3.5], bass: "boom", drums: "boom", kick: [0, 2.5], snare: [1, 3], hat: .5, form: "AABA",
          chords: [[0, 7, 11, 14, 16], [-3, 4, 7, 11, 12], [-5, 2, 5, 9, 12], [-7, 0, 4, 7, 9]], b: [[-7, 0, 4, 7, 9], [-5, 2, 5, 9, 12], [-3, 4, 7, 12], [-8, -1, 4, 7]] },
        /* bossa: straight eighths, nylon guitar, cross-stick and shaker, a muted horn over it */
        { name: "Room Service", root: 45, mode: "min", bpm: 94, swing: 0, every: 1, mins: 3.6, lead: "horn", tune: "motif", density: .5, pad: 800, padVel: .012, top: 6000,
          comp: "guitar", bass: "bossa", drums: "bossa", form: "AAB",
          chords: [[0, 7, 10, 14, 15], [5, 12, 15, 19], [-2, 5, 8, 12, 14], [3, 10, 14, 19]], b: [[-4, 3, 7, 12], [2, 8, 12, 15], [-5, 2, 5, 10], [0, 7, 10, 15]] },
        /* a jazz waltz, in three: ride cymbal, walking bass, vibes */
        { name: "Lift Music for No One", root: 53, mode: "maj", bpm: 138, beats: 3, swing: .14, every: 2, mins: 3.4, lead: "vibes", tune: "run", density: .55, pad: 1100, padVel: .012,
          comp: "waltz", bass: "walk", drums: "waltz", form: "AABB", scale: 7, room: 1.15,
          chords: [[0, 7, 11, 14, 16], [2, 9, 12, 16, 17], [-5, 2, 5, 9, 12], [5, 12, 16, 21]], b: [[-3, 4, 7, 11, 12], [-8, -1, 2, 7], [-7, 0, 4, 9], [-5, 2, 5, 9]] },
        /* hardly there: brushes, long upright notes, dark slow chords, a bell with an echo */
        { name: "Night Porter", root: 48, mode: "min", bpm: 58, swing: .1, every: 2, mins: 4.6, lead: "bell", tune: "sparse", density: .35, pad: 600, padVel: .03, top: 2500, room: 1.5,
          comp: "none", bass: "long", drums: "brush", form: "AB", echo: { beats: 1.5, back: .42, send: .5 },
          chords: [[0, 7, 10, 14, 15], [-4, 3, 7, 12], [0, 7, 10, 14], [-2, 5, 8, 12, 14]], b: [[5, 12, 15, 19], [-2, 5, 8, 14], [-4, 3, 7, 12], [-5, 2, 5, 10]] },
        /* all arpeggios: a felt piano rippling, a music box over it, a light rolling shuffle */
        { name: "Wallpaper", root: 55, mode: "maj", bpm: 84, swing: .06, every: 1, mins: 3.8, lead: "box", tune: "motif", density: .4, pad: 1200, padVel: .012, top: 7000,
          comp: "arp", bass: "soft", drums: "soft", form: "AAB",
          chords: [[0, 7, 14, 16], [-3, 4, 7, 11, 12], [-7, 0, 4, 7, 9], [-5, 2, 5, 9, 12]], b: [[-7, 0, 4, 9], [0, 7, 11, 16], [-5, 2, 5, 9], [-3, 4, 7, 12]] },
        /* dub: a heavy bass riff, organ on the off-beats, the drop on three, a melodica, and everything sent into a long echo */
        { name: "Floor Three", root: 52, mode: "min", bpm: 70, swing: .08, every: 1, mins: 4.4, lead: "reed", tune: "sparse", density: .4, pad: 750, padVel: 0, top: 3600, room: .7,
          comp: "skank", bass: "dub", drums: "dub", form: "AAAB", echo: { beats: .75, back: .52, send: .6 }, riff: [[0, 0, 1.2], [1.5, 0, .4], [2, 7, .9], [3, 10, .4], [3.5, 7, .4]],
          chords: [[0, 7, 10, 15], [0, 7, 10, 15], [-2, 5, 10, 14], [-2, 5, 10, 14]], b: [[-4, 3, 7, 12], [-2, 5, 10, 14], [0, 7, 10, 15], [0, 7, 10, 15]] },
        /* a piano trio, swinging properly: ride, walking bass, jazz chords and running lines */
        { name: "Sconces", root: 51, mode: "maj", bpm: 112, swing: .16, every: 1, mins: 3.9, lead: "piano", tune: "run", density: .6, pad: 1000, padVel: 0, top: 6000,
          comp: "charleston", bass: "walk", drums: "jazz", form: "AABA", scale: 7,
          chords: [[0, 7, 11, 14], [-3, 4, 7, 10], [2, 9, 12, 17], [-5, 2, 5, 10]], b: [[-8, -1, 2, 7], [-3, 4, 7, 13], [2, 9, 12, 17], [-5, 2, 5, 10]] },
        /* the last one: a piano on its own in an empty building, playing through an old radio */
        { name: "Everyone Has Gone Home", root: 46, mode: "min", bpm: 54, swing: 0, every: 2, mins: 4.8, lead: "felt", leadVel: .13, tune: "sparse", density: .5, pad: 850, padVel: .034, top: 3000, room: 1.7,
          comp: "roll", bass: "none", drums: "none", form: "AB",
          chords: [[0, 7, 10, 14, 15], [3, 10, 14, 19], [-4, 3, 7, 12], [-2, 5, 8, 12, 14]], b: [[5, 12, 15, 19], [3, 10, 14, 19], [-4, 3, 7, 12], [-5, 2, 5, 10]] }
    ];

    /* ---------- Christmas (8 Nov 2026, the owner's: "lofi chilled versions of carols"): only while the Hallway wears Christmas, and then only these ----------
       melody: a bar at a time, [beat, semitones above the root's octave, length in beats]. Every other time round it plays only the notes on the beat, so it isn't the same twice */
    const I = [0, 7, 11, 14, 16], IV = [-7, 0, 4, 7, 9], V = [-5, 2, 5, 9, 12], ii = [2, 9, 12, 16, 17], vi = [-3, 4, 7, 11, 12], II7 = [2, 9, 12, 18], III7 = [4, 11, 14, 20];
    const SILENT = [[[0, 7, 1.5], [1.5, 9, .5], [2, 7, 1]], [[0, 4, 3]], [[0, 7, 1.5], [1.5, 9, .5], [2, 7, 1]], [[0, 4, 3]], [[0, 14, 2], [2, 14, 1]], [[0, 11, 3]], [[0, 12, 2], [2, 12, 1]], [[0, 7, 3]],
        [[0, 9, 2], [2, 9, 1]], [[0, 12, 1.5], [1.5, 11, .5], [2, 9, 1]], [[0, 7, 1.5], [1.5, 9, .5], [2, 7, 1]], [[0, 4, 3]], [[0, 9, 2], [2, 9, 1]], [[0, 12, 1.5], [1.5, 11, .5], [2, 9, 1]], [[0, 7, 1.5], [1.5, 9, .5], [2, 7, 1]], [[0, 4, 3]],
        [[0, 14, 2], [2, 14, 1]], [[0, 17, 1.5], [1.5, 14, .5], [2, 11, 1]], [[0, 12, 3]], [[0, 16, 3]], [[0, 12, 1], [1, 7, 1], [2, 4, 1]], [[0, 7, 1.5], [1.5, 5, .5], [2, 2, 1]], [[0, 0, 3]], []];
    const JB1 = [[0, 4, 1], [1, 4, 1], [2, 4, 2]], JB3 = [[0, 4, 1], [1, 7, 1], [2, 0, 1.5], [3.5, 2, .5]], JB5 = [[0, 5, 1], [1, 5, 1], [2, 5, 1.5], [3.5, 5, .5]], JB6 = [[0, 5, 1], [1, 4, 1], [2, 4, 1], [3, 4, .5], [3.5, 4, .5]];
    const JINGLE = [JB1, JB1, JB3, [[0, 4, 4]], JB5, JB6, [[0, 4, 1], [1, 2, 1], [2, 2, 1], [3, 4, 1]], [[0, 2, 2], [2, 7, 2]], JB1, JB1, JB3, [[0, 4, 4]], JB5, JB6, [[0, 7, 1], [1, 7, 1], [2, 5, 1], [3, 2, 1]], [[0, 0, 4]]];
    const DK1 = [[0, 7, 1.5], [1.5, 5, .5], [2, 4, 1], [3, 2, 1]], DK2 = [[0, 0, 1], [1, 2, 1], [2, 4, 1], [3, 0, 1]], DK3 = [[0, 2, .5], [.5, 4, .5], [1, 5, .5], [1.5, 2, .5], [2, 4, 1.5], [3.5, 2, .5]], DK4 = [[0, 0, 1], [1, -1, 1], [2, 0, 2]];
    const DECK = [DK1, DK2, DK3, DK4, DK1, DK2, DK3, DK4, [[0, 2, 1.5], [1.5, 4, .5], [2, 5, 1], [3, 2, 1]], [[0, 4, 1.5], [1.5, 5, .5], [2, 7, 1], [3, 2, 1]], [[0, 4, .5], [.5, 6, .5], [1, 7, 1], [2, 9, .5], [2.5, 11, .5], [3, 12, 1]], [[0, 11, 1], [1, 9, 1], [2, 7, 2]],
        DK1, DK2, [[0, 9, .5], [.5, 9, .5], [1, 9, .5], [1.5, 9, .5], [2, 7, 1.5], [3.5, 5, .5]], [[0, 4, 1], [1, 2, 1], [2, 0, 2]]];
    const WISH = [[[0, 12, 1], [1, 12, .5], [1.5, 14, .5], [2, 12, .5], [2.5, 11, .5]], [[0, 9, 1], [1, 9, 1], [2, 9, 1]], [[0, 14, 1], [1, 14, .5], [1.5, 16, .5], [2, 14, .5], [2.5, 12, .5]], [[0, 11, 1], [1, 7, 1], [2, 7, 1]],
        [[0, 16, 1], [1, 16, .5], [1.5, 17, .5], [2, 16, .5], [2.5, 14, .5]], [[0, 12, 1], [1, 9, 1], [2, 7, .5], [2.5, 7, .5]], [[0, 9, 1], [1, 14, 1], [2, 11, 1]], [[0, 12, 2], [2, 7, 1]]];
    const CAROLS = [
        /* by the fire, the lights low: brushes, long upright notes, a felt piano with the tune */
        { name: "Silent Night", xmas: true, root: 48, mode: "maj", bpm: 64, beats: 3, swing: .06, every: 1, mins: 4, lead: "felt", leadVel: .062, tune: "melody", melody: SILENT, mOff: 12, pad: 900, padVel: .016, top: 3200, room: 1.4,
          comp: "waltz", bass: "soft", drums: "brush", form: "A", jingle: .012,
          chords: [I, I, I, I, V, V, I, I, IV, IV, I, I, IV, IV, I, I, V, V, I, vi, I, V, I, I] },
        /* the sleigh ride, slowed right down: a head-nod beat, electric piano stabs and the tune on vibes, bells on every beat */
        { name: "Jingle Bells", xmas: true, root: 50, mode: "maj", bpm: 78, swing: .12, every: 1, mins: 3.6, lead: "vibes", leadVel: .07, tune: "melody", melody: JINGLE, mOff: 24, pad: 900, padVel: .02, top: 5200,
          comp: "stab", compAt: [0, 1.5, 3.5], bass: "boom", drums: "boom", kick: [0, 2.5], snare: [1, 3], hat: .5, form: "A", jingle: .03,
          chords: [I, I, I, I, IV, I, II7, V, I, I, I, I, IV, I, V, I] },
        /* fa la la on a music box over rippling felt piano and a soft shuffle */
        { name: "Deck the Halls", xmas: true, root: 53, mode: "maj", bpm: 80, swing: .08, every: 1, mins: 3.8, lead: "box", leadVel: .04, tune: "melody", melody: DECK, mOff: 12, pad: 1100, padVel: .012, top: 6500,
          comp: "arp", bass: "soft", drums: "soft", form: "A", jingle: .02,
          chords: [I, I, ii, V, I, I, ii, V, V, I, II7, V, I, I, IV, I] },
        /* a jazz waltz for the end of the night: ride, walking bass, the tune on piano */
        { name: "We Wish You a Merry Christmas", xmas: true, root: 51, mode: "maj", bpm: 132, beats: 3, swing: .14, every: 1, mins: 3.2, lead: "piano", leadVel: .07, tune: "melody", melody: WISH, mOff: 12, pad: 1000, padVel: .01, top: 6000, room: 1.1,
          comp: "waltz", bass: "walk", drums: "waltz", form: "A", jingle: .016,
          chords: [I, vi, ii, V, III7, IV, V, I] }
    ];
    TRACKS.push(...CAROLS);
    /* ---------- the Events Gallery (12 Nov 2026, the owner's: "calm piano, some gentle jazz, a nice mixture of relaxing gallery music"): only while you're in the gallery, and there only these ----------
       A bigger, quieter room than the Hallway: more of the room on everything, a grand piano rather than the felt one, brushes rather than a beat. */
    const GALLERY = [
        /* a grand piano on its own, letting its chords ring in a high white room */
        { name: "Private View", place: "gallery", root: 53, mode: "maj", bpm: 60, swing: 0, every: 2, mins: 4.4, lead: "grand", leadVel: .14, tune: "sparse", density: .8, pad: 900, padVel: .024, top: 5200, room: 1.7,
          comp: "roll", compVoice: "grand", compVel: .13, gain: 1.2, bass: "none", drums: "none", form: "AABA",
          chords: [[0, 7, 11, 14, 16], [-3, 0, 4, 7, 11], [2, 5, 9, 12, 16], [-5, 0, 2, 5, 9]], b: [[-7, -3, 0, 4, 7], [-8, -5, -1, 2], [2, 5, 9, 12, 16], [-5, 0, 2, 5, 9]] },
        /* a quiet trio: brushes, walking bass, soft electric piano chords and the piano's line over them */
        { name: "Brushwork", place: "gallery", root: 51, mode: "maj", bpm: 84, swing: .15, every: 1, mins: 4, lead: "grand", leadVel: .075, tune: "run", density: .38, pad: 1000, padVel: .008, top: 5400, room: 1.35,
          comp: "charleston", bass: "walk", drums: "brush", form: "AABA", scale: 7,
          chords: [[2, 5, 9, 12, 16], [-5, -1, 2, 5, 9], [0, 7, 11, 14, 16], [-3, 0, 4, 7, 11]], b: [[-7, -3, 0, 4, 7], [-8, -5, -1, 2], [2, 5, 9, 12, 16], [-5, -1, 2, 5, 9]] },
        /* a slow jazz waltz: vibes with the tune, a ride played softly, long upright notes */
        { name: "Still Life", place: "gallery", root: 48, mode: "maj", bpm: 100, beats: 3, swing: .12, every: 2, mins: 3.8, lead: "vibes", leadVel: .06, tune: "motif", gain: 1.15, density: .45, pad: 1100, padVel: .012, top: 5600, room: 1.45,
          comp: "waltz", bass: "long", drums: "waltz", form: "AABB", scale: 7,
          chords: [[0, 7, 11, 14, 16], [-3, 0, 4, 7, 11], [2, 5, 9, 12, 16], [-5, -1, 5, 9, 16]], b: [[-7, -3, 0, 4, 7], [-8, -5, -1, 2], [2, 5, 9, 12, 16], [-5, 0, 2, 5, 9]] },
        /* the ballad for after hours: the piano with the tune, brushes and a few long bass notes under it */
        { name: "Late Opening", place: "gallery", root: 45, mode: "min", bpm: 64, swing: .08, every: 2, mins: 4.6, lead: "grand", leadVel: .09, tune: "motif", gain: 1.3, density: .4, pad: 850, padVel: .016, top: 4600, room: 1.6,
          comp: "ballad", bass: "long", drums: "brush", form: "AB",
          chords: [[0, 3, 7, 10, 14], [-7, -4, 0, 3, 7], [-4, 0, 3, 7], [-5, -1, 2, 5]], b: [[3, 7, 10, 14], [-4, 0, 3, 7], [2, 5, 8, 12], [-5, -1, 2, 5]] }
    ];
    TRACKS.push(...GALLERY);
    /* ---------- ten more for the Hallway (12 Nov 2026, the owner's: "add 10 new chilled lofi jazz tracks to the normal hallway soundtrack") ----------
       The chords by name, as semitones above the key's root: in a major key, then in a minor one */
    const MAJ = { I: [0, 7, 11, 14, 16], ii: [2, 9, 12, 16, 17], iii: [-8, -1, 2, 7], IV: [-7, 0, 4, 7, 9], iv6: [-7, 0, 3, 9], V: [-5, 2, 5, 9, 12], V7b9: [-5, -1, 5, 8],
        vi: [-3, 4, 7, 11, 12], II7: [2, 9, 12, 18], VI7: [-3, 4, 7, 13], bVII: [-2, 5, 8, 12, 14] };
    const MIN = { i: [0, 7, 10, 14, 15], iv: [5, 12, 15, 19], iv9: [5, 8, 12, 15, 19], bVI: [-4, 3, 7, 12], bIII: [3, 10, 14, 19], bVII: [-2, 5, 8, 12, 14], v: [-5, 2, 5, 10],
        V7: [-5, -1, 2, 5], ii0: [2, 5, 8, 12], bII: [1, 5, 8, 12] };
    const MORE = [
        /* late in the lobby: a lazy head-nod beat with the kick a little early, electric piano, a soft keys line wandering over it */
        { name: "Check-In at Midnight", root: 50, mode: "min", bpm: 76, swing: .12, every: 1, mins: 3.8, lead: "keys", leadVel: .05, tune: "walk", density: .42, pad: 850, padVel: .018, top: 4200,
          comp: "stab", compAt: [0, 2.5], bass: "boom", drums: "boom", kick: [0, 1.75, 2.5], snare: [1, 3], hat: .45, form: "AABA",
          chords: [MIN.i, MIN.iv, MIN.bVII, MIN.bVI], b: [MIN.bIII, MIN.bVI, MIN.ii0, MIN.V7] },
        /* slow, two bars a chord: brushes, a felt piano, the electric piano echoing; the minor four that makes lofi sigh */
        { name: "Do Not Disturb", root: 49, mode: "maj", bpm: 68, swing: .1, every: 2, mins: 4.4, lead: "felt", tune: "sparse", density: .5, pad: 900, padVel: .024, top: 3400, room: 1.3,
          comp: "stab", compAt: [0, 3], bass: "soft", drums: "brush", form: "AB", echo: { beats: .75, back: .3, send: .25 },
          chords: [MAJ.I, MAJ.IV, MAJ.vi, MAJ.iv6], b: [MAJ.ii, MAJ.V, MAJ.iii, MAJ.VI7] },
        /* a lofi bossa in a major key: nylon guitar, the soft kit, vibes humming a tune */
        { name: "Coat Check", gain: 1.12, root: 47, mode: "maj", bpm: 90, swing: 0, every: 1, mins: 3.6, lead: "vibes", leadVel: .05, tune: "motif", density: .45, pad: 1000, padVel: .01, top: 5200,
          comp: "guitar", bass: "bossa", drums: "soft", form: "AAB",
          chords: [MAJ.I, MAJ.II7, MAJ.ii, MAJ.V7b9], b: [MAJ.IV, MAJ.iv6, MAJ.iii, MAJ.VI7] },
        /* jazz hip-hop, swung hard: a kick that skips, walking bass, comping chords and a muted horn */
        { name: "The Ice Machine", root: 53, mode: "min", bpm: 84, swing: .18, every: 1, mins: 3.7, lead: "horn", leadVel: .026, tune: "motif", density: .45, pad: 800, padVel: .01, top: 4600,
          comp: "charleston", bass: "walk", drums: "boom", kick: [0, 2.25, 2.75], snare: [1, 3], hat: .6, form: "AABA",
          chords: [MIN.i, MIN.iv9, MIN.bVII, MIN.bIII], b: [MIN.bVI, MIN.bII, MIN.v, MIN.V7] },
        /* off-beat chords and a bell: a little bouncy, a little sleepy */
        { name: "Housekeeping", gain: 1.25, root: 46, mode: "maj", bpm: 80, swing: .1, every: 1, mins: 3.9, lead: "bell", leadVel: .036, tune: "motif", density: .4, pad: 1000, padVel: .014, top: 4800,
          comp: "stab", compAt: [.5, 2], bass: "boom", drums: "boom", kick: [0, 2.5, 3.25], snare: [1, 3], hat: .35, form: "AABB",
          chords: [MAJ.I, MAJ.iii, MAJ.vi, MAJ.II7], b: [MAJ.IV, MAJ.V, MAJ.I, MAJ.bVII] },
        /* rain on the glass: chords let ring, vibes now and then with an echo, brushes, long bass notes */
        { name: "Rain on the Skylight", root: 48, mode: "min", bpm: 62, swing: .08, every: 2, mins: 4.6, lead: "vibes", leadVel: .05, tune: "sparse", density: .45, pad: 700, padVel: .026, top: 3000, room: 1.5,
          comp: "roll", compVel: .1, bass: "long", drums: "brush", form: "AB", echo: { beats: 1, back: .35, send: .35 },
          chords: [MIN.i, MIN.bVI, MIN.iv9, MIN.V7], b: [MIN.bIII, MIN.bVII, MIN.bVI, MIN.V7] },
        /* the one room that isn't there: a light ride, walking bass and vibes running through two-fives */
        { name: "Room 404", root: 52, mode: "maj", bpm: 96, swing: .16, every: 1, mins: 3.6, lead: "vibes", leadVel: .052, tune: "run", density: .45, pad: 1000, padVel: 0, top: 5400, scale: 7,
          comp: "charleston", bass: "walk", drums: "jazz", form: "AABA",
          chords: [MAJ.ii, MAJ.V7b9, MAJ.I, MAJ.VI7], b: [MAJ.ii, MAJ.V, MAJ.iii, MAJ.VI7] },
        /* going up slowly: a neo-soul push on the chords, a kick on the and of one, a melodica */
        { name: "Penthouse Lift", root: 55, mode: "min", bpm: 72, swing: .08, every: 1, mins: 4, lead: "reed", tune: "sparse", density: .45, pad: 800, padVel: .014, top: 4000,
          comp: "stab", compAt: [0, 1.75, 3], bass: "boom", drums: "boom", kick: [0, .75, 2.5], snare: [1, 3], hat: .55, form: "AABA",
          chords: [MIN.i, MIN.iv, MIN.v, MIN.bVI], b: [MIN.bIII, MIN.iv9, MIN.bII, MIN.V7] },
        /* no hurry to leave: nylon guitar, brushes, a felt piano tune you could hum */
        { name: "Late Checkout", root: 53, mode: "maj", bpm: 70, swing: .06, every: 1, mins: 4.1, lead: "felt", tune: "motif", density: .45, pad: 900, padVel: .016, top: 4400, room: 1.2,
          comp: "guitar", bass: "soft", drums: "brush", form: "AABA",
          chords: [MAJ.I, MAJ.vi, MAJ.ii, MAJ.V], b: [MAJ.IV, MAJ.iv6, MAJ.I, MAJ.VI7] },
        /* the box under the desk: a music box over rippling chords in a minor key, the soft kit, an echo */
        { name: "Lost and Found", gain: 1.2, root: 46, mode: "min", bpm: 76, swing: .06, every: 1, mins: 3.8, lead: "box", tune: "sparse", density: .5, pad: 1000, padVel: .012, top: 5000, room: 1.2,
          comp: "arp", bass: "soft", drums: "soft", form: "AB", echo: { beats: .75, back: .35, send: .3 },
          chords: [MIN.i, MIN.bVI, MIN.bIII, MIN.bVII], b: [MIN.iv9, MIN.bVI, MIN.ii0, MIN.V7] }
    ];
    TRACKS.push(...MORE);
    /* a little seeded random, so a track's bar is the same whenever it's asked for */
    function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
    /* a key signature, as the pitch class of its major key */
    const sigOf = (root, mode) => ((mode === "min" ? root + 3 : root) % 12 + 12) % 12;
    function rootFor(tr, sig) {
        const pc = tr.mode === "min" ? (sig + 9) % 12 : sig;
        let r = tr.root + (((pc - tr.root) % 12) + 12) % 12;
        while (r > ROOT_MAX) r -= 12; while (r < ROOT_MIN) r += 12;
        return r;
    }

    function build(ctx) {
        /* everything musical goes in here, then through one tape */
        const input = ctx.createGain(); input.gain.value = 1;
        const tape = ctx.createDelay(.05); tape.delayTime.value = .014;
        for (const [hz, depth] of [[.27, .0011], [.071, .0026], [5.3, .000035]]) { const l = ctx.createOscillator(), d = ctx.createGain(); l.frequency.value = hz; d.gain.value = depth; l.connect(d); d.connect(tape.delayTime); l.start(); }
        const drive = ctx.createWaveShaper(), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 1.7) / Math.tanh(1.7); } drive.curve = curve; drive.oversample = "none";
        const low = ctx.createBiquadFilter(); low.type = "highpass"; low.frequency.value = 38;
        const warm = ctx.createBiquadFilter(); warm.type = "lowshelf"; warm.frequency.value = 220; warm.gain.value = 2.5;
        const top = ctx.createBiquadFilter(); top.type = "lowpass"; top.frequency.value = 4300; top.Q.value = .5;
        const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -19; comp.ratio.value = 3; comp.attack.value = .012; comp.release.value = .22;
        const master = ctx.createGain(); master.gain.value = 0;
        input.connect(tape); tape.connect(drive); drive.connect(low); low.connect(warm); warm.connect(top); top.connect(comp); comp.connect(master); master.connect(ctx.destination);
        /* a small dark room rather than a long hall: lofi is close */
        const verb = ctx.createConvolver();
        const len = Math.floor(ctx.sampleRate * 1.8), ir = ctx.createBuffer(2, len, ctx.sampleRate), r = rng(4242);
        for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += (r() * 2 - 1 - lp) * (.3 - .22 * t); d[i] = lp * Math.pow(1 - t, 2.6); } }
        verb.buffer = ir;
        const wet = ctx.createGain(); wet.gain.value = .42; verb.connect(wet); wet.connect(input);
        /* the record: a whisper of hiss, soft crackle, the odd pop, on the same loop for ever */
        const sec = 17, nb = ctx.createBuffer(2, ctx.sampleRate * sec, ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
            const d = nb.getChannelData(c); let lp = 0;
            for (let i = 0; i < d.length; i++) { lp += (r() * 2 - 1 - lp) * .22; d[i] = lp * .1; }
            for (let k = 0; k < sec * 7; k++) { const at = Math.floor(r() * (d.length - 200)), loud = Math.pow(r(), 5) * .85 + .05, sign = r() < .5 ? -1 : 1, width = 6 + Math.floor(r() * 24); for (let j = 0; j < width; j++) d[at + j] += sign * loud * Math.pow(1 - j / width, 3) * (j % 2 ? -1 : 1); }
        }
        const rec = ctx.createBufferSource(); rec.buffer = nb; rec.loop = true;
        const recF = ctx.createBiquadFilter(); recF.type = "bandpass"; recF.frequency.value = 1800; recF.Q.value = .35;
        /* taken out (29 Nov 2026, his: "white noise in the background ... i don't like it"): the node stays for noRecord, silent and never started */
        const recG = ctx.createGain(); recG.gain.value = 0; void rec; void recF;
        /* one noise for all the drums */
        const hit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), hd = hit.getChannelData(0); for (let i = 0; i < hd.length; i++) hd[i] = r() * 2 - 1;
        /* a silent output for the clock below to tick through */
        const sink = ctx.createGain(); sink.gain.value = 0; sink.connect(ctx.destination);
        return { ctx, input, master, verb, hit, sink, record: recG, active: [], idx: -1 };
    }

    /* ---------- voices: each sends to the track's bus, and some of it to the room ---------- */
    function send(e, bus, node, wetAmt) { node.connect(bus.dry); if (wetAmt) { const g = e.ctx.createGain(); g.gain.value = wetAmt; node.connect(g); g.connect(bus.wet); } if (bus.echo) { const g = e.ctx.createGain(); g.gain.value = bus.echoSend; node.connect(g); g.connect(bus.echo); } }
    function osc(ctx, type, f, cents, t, stop) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents || 0;
        o.start(t); o.stop(stop); return o;
    }
    /* A note unplugs itself when its sound ends. Left plugged in, a finished note goes on being worked through until the garbage collector gets to it, and a tab in
       the background rarely gets the idle time for that: the load built up minute by minute until the sound broke up (12 Nov 2026, his: crackling in another tab) */
    function reap(src, out) { src.onended = () => { try { out.disconnect(); } catch (x) { /* already gone */ } }; return src; }
    function pad(e, bus, t, dur, notes, cutoff, vel) {
        const c = e.ctx, f = c.createBiquadFilter(); f.type = "lowpass"; f.Q.value = .3;
        f.frequency.setValueAtTime(cutoff * .7, t); f.frequency.linearRampToValueAtTime(cutoff, t + dur * .5); f.frequency.linearRampToValueAtTime(cutoff * .7, t + dur * 1.2);
        const g = c.createGain(), end = t + dur * 1.2;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + Math.min(.5, dur * .25)); g.gain.setValueAtTime(vel, t + dur * .9); g.gain.linearRampToValueAtTime(0, end);
        for (const n of notes) {
            const fr = midi(n);
            reap(osc(c, "triangle", fr, -3, t, end), g).connect(f);
            const s = osc(c, "sine", fr, 3, t, end), h = c.createGain(); h.gain.value = .8; s.connect(h); h.connect(f);
        }
        f.connect(g); send(e, bus, g, .5);
    }
    function bass(e, bus, t, n, vel, dur) {
        const c = e.ctx, g = c.createGain(), end = t + dur + .12, f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 300;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .025); g.gain.exponentialRampToValueAtTime(vel * .55, t + dur); g.gain.linearRampToValueAtTime(0, end);
        reap(osc(c, "sine", midi(n), 0, t, end), g).connect(f);
        const up = osc(c, "triangle", midi(n), 0, t, end), ug = c.createGain(); ug.gain.value = .3; up.connect(ug); ug.connect(f);
        f.connect(g); g.connect(bus.drum);
    }
    /* a soft, worn electric piano. Only a little FM: he doesn't like it bright. */
    function ep(e, bus, t, n, vel, dur, pan) {
        const c = e.ctx, fr = midi(n), end = t + dur + .35;
        const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner();
        car.frequency.value = fr; mod.frequency.value = fr; mg.gain.setValueAtTime(fr * .32, t); mg.gain.exponentialRampToValueAtTime(fr * .02, t + .7);
        mod.connect(mg); mg.connect(car.frequency); f.type = "lowpass"; f.frequency.setValueAtTime(1900, t); f.frequency.exponentialRampToValueAtTime(800, t + 1);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .007); g.gain.exponentialRampToValueAtTime(vel * .32, t + dur); g.gain.linearRampToValueAtTime(0, end);
        p.pan.value = pan; car.connect(f); f.connect(g); g.connect(p); send(e, bus, p, .35);
        mod.start(t); car.start(t); mod.stop(end); car.stop(end); reap(car, p);
    }
    function stab(e, bus, t, notes, vel, dur) { notes.forEach((n, i) => ep(e, bus, t + i * .007, n, vel, dur, (i / Math.max(1, notes.length - 1) - .5) * .5)); }
    function pluck(e, bus, t, n, vel, kind) {
        const c = e.ctx, fr = midi(n), end = t + (kind === "bell" ? 3.4 : 2.6) + .2;
        const g = c.createGain(), f = c.createBiquadFilter(); f.type = "lowpass";
        f.frequency.setValueAtTime(kind === "keys" ? 1500 : kind === "vibes" ? 2200 : kind === "bell" ? 2600 : 1300, t);
        f.frequency.exponentialRampToValueAtTime(kind === "bell" ? 1400 : 520, t + 1.6);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + (kind === "felt" ? .018 : .01));
        g.gain.exponentialRampToValueAtTime(Math.max(vel * .01, .0004), end);
        reap(osc(c, "sine", fr, 0, t, end), g).connect(f);
        if (kind === "felt") { const o2 = osc(c, "sine", fr * 2, 2, t, t + 1.4), h = c.createGain(); h.gain.setValueAtTime(.22, t); h.gain.exponentialRampToValueAtTime(.002, t + 1.3); o2.connect(h); h.connect(f); }
        if (kind === "keys") {
            const m = c.createOscillator(), mg = c.createGain(), o = c.createOscillator(), og = c.createGain();
            m.frequency.value = fr; o.frequency.value = fr; mg.gain.setValueAtTime(fr * .5, t); mg.gain.exponentialRampToValueAtTime(fr * .02, t + 1);
            m.connect(mg); mg.connect(o.frequency); og.gain.value = .55; o.connect(og); og.connect(f); m.start(t); o.start(t); m.stop(end); o.stop(end);
        }
        if (kind === "vibes") {
            const lfo = c.createOscillator(), d = c.createGain(), trem = c.createGain(); lfo.frequency.value = 3.6; d.gain.value = .26; trem.gain.value = .74;
            lfo.connect(d); d.connect(trem.gain); lfo.start(t); lfo.stop(end);
            f.connect(trem); trem.connect(g); send(e, bus, g, .5); return;
        }
        if (kind === "bell") { const o2 = osc(c, "sine", fr * 2.76, 0, t, t + 1.6), h = c.createGain(); h.gain.setValueAtTime(.07, t); h.gain.exponentialRampToValueAtTime(.001, t + 1.5); o2.connect(h); h.connect(f); }
        f.connect(g); send(e, bus, g, kind === "bell" ? .8 : .5);
    }
    /* the gallery's grand piano: a few slightly stretched partials, the high ones dying first, a soft hammer, and low notes ringing longer than high ones */
    const GRAND = [1, .42, .24, .13, .07, .04];
    function grand(e, bus, t, n, vel) {
        const c = e.ctx, fr = midi(n), len = Math.max(1.4, Math.min(4.6, 2.4 + (66 - n) * .07)), end = t + len + .25;
        const g = c.createGain(), f = c.createBiquadFilter(), P = c.createStereoPanner();
        f.type = "lowpass"; f.Q.value = .4; f.frequency.setValueAtTime(Math.min(7000, fr * 7 + 900), t); f.frequency.exponentialRampToValueAtTime(Math.min(2400, fr * 2.5 + 500), t + 1.4);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .012); g.gain.exponentialRampToValueAtTime(vel * .28, t + .7);      // a felt hammer: soft enough not to tick g.gain.exponentialRampToValueAtTime(Math.max(vel * .004, .0003), end);
        GRAND.forEach((amp, k) => {
            if (fr * (k + 1) > 9000) return;
            const h = c.createGain(), stop = t + len / (1 + k * .55) + .1, o = osc(c, "sine", fr * (k + 1) * Math.sqrt(1 + .00032 * (k + 1) * (k + 1)), 0, t, stop);
            h.gain.setValueAtTime(amp, t); h.gain.exponentialRampToValueAtTime(amp * .002, stop); o.connect(h); h.connect(f);
            if (k === 0) { const o2 = reap(osc(c, "sine", fr, 1.6, t, end), P), h2 = c.createGain(); h2.gain.value = .5; o2.connect(h2); h2.connect(f); }      // two strings, a hair apart, so it beats
        });
        const s = c.createBufferSource(), hf = c.createBiquadFilter(), hg = c.createGain(); s.buffer = e.hit; hf.type = "bandpass"; hf.frequency.value = Math.min(5000, fr * 4); hf.Q.value = .8;
        hg.gain.setValueAtTime(0, t); hg.gain.linearRampToValueAtTime(.3, t + .004); hg.gain.exponentialRampToValueAtTime(.002, t + .035); s.connect(hf); hf.connect(hg); hg.connect(f); s.start(t, (t * 5.1) % .8); s.stop(t + .05);
        P.pan.value = Math.max(-.45, Math.min(.45, (n - 62) / 40)); f.connect(g); g.connect(P); send(e, bus, P, .6);
    }
    const key = (e, bus, t, n, vel, kind) => kind === "grand" ? grand(e, bus, t, n, vel) : pluck(e, bus, t, n, vel, kind);
    /* a held tune: a muted horn, or a melodica */
    function held(e, bus, t, n, vel, dur, kind) {
        const c = e.ctx, fr = midi(n), end = t + dur + .18, g = c.createGain(), f = c.createBiquadFilter(), lfo = c.createOscillator(), ld = c.createGain();
        f.type = "lowpass"; f.Q.value = kind === "horn" ? 1.2 : .6;
        f.frequency.setValueAtTime(kind === "horn" ? 500 : 1000, t); f.frequency.linearRampToValueAtTime(kind === "horn" ? 1150 : 1250, t + .09); f.frequency.linearRampToValueAtTime(kind === "horn" ? 750 : 1000, t + dur);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + (kind === "horn" ? .05 : .03)); g.gain.setValueAtTime(vel * .8, t + Math.max(.06, dur - .05)); g.gain.linearRampToValueAtTime(0, end);
        lfo.frequency.value = kind === "horn" ? 4.7 : 5.6; ld.gain.setValueAtTime(0, t); ld.gain.linearRampToValueAtTime(kind === "horn" ? 7 : 3, t + Math.min(dur, .5)); lfo.connect(ld); lfo.start(t); lfo.stop(end);
        const a = c.createOscillator(); a.type = kind === "horn" ? "sawtooth" : "square"; a.frequency.setValueAtTime(fr * (kind === "horn" ? .985 : 1), t); a.frequency.linearRampToValueAtTime(fr, t + .05); ld.connect(a.detune); a.connect(f); a.start(t); a.stop(end); reap(a, g);
        f.connect(g); send(e, bus, g, .45);
    }
    /* a nylon-string guitar, plucked */
    function guitar(e, bus, t, n, vel, pan) {
        const c = e.ctx, fr = midi(n), end = t + 1.1, g = c.createGain(), f = c.createBiquadFilter(), P = c.createStereoPanner();
        f.type = "lowpass"; f.frequency.setValueAtTime(2300, t); f.frequency.exponentialRampToValueAtTime(560, t + .45);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .004); g.gain.exponentialRampToValueAtTime(Math.max(vel * .008, .0003), end);
        reap(osc(c, "triangle", fr, 0, t, end), P).connect(f); const sw = osc(c, "sawtooth", fr, 2, t, t + .5), h = c.createGain(); h.gain.setValueAtTime(.2, t); h.gain.exponentialRampToValueAtTime(.002, t + .4); sw.connect(h); h.connect(f);
        P.pan.value = pan || 0; f.connect(g); g.connect(P); send(e, bus, P, .3);
    }
    /* an old organ, for the off-beats */
    function organ(e, bus, t, notes, vel, dur) {
        const c = e.ctx, end = t + dur + .06, g = c.createGain(), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1500;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .008); g.gain.setValueAtTime(vel, t + dur * .6); g.gain.linearRampToValueAtTime(0, end);
        for (const n of notes) { reap(osc(c, "sine", midi(n), 0, t, end), g).connect(f); const o = osc(c, "sine", midi(n) * 2, 3, t, end), h = c.createGain(); h.gain.value = .5; o.connect(h); h.connect(f); const o3 = osc(c, "sine", midi(n) * 3, 0, t, end), h3 = c.createGain(); h3.gain.value = .22; o3.connect(h3); h3.connect(f); }
        f.connect(g); send(e, bus, g, .25);
    }
    /* an upright bass: a soft thump and a round note that dies away */
    function upright(e, bus, t, n, vel, dur) {
        const c = e.ctx, g = c.createGain(), end = t + dur + .1, f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(620, t); f.frequency.exponentialRampToValueAtTime(240, t + .3);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .012); g.gain.exponentialRampToValueAtTime(vel * .3, t + Math.max(.1, dur)); g.gain.linearRampToValueAtTime(0, end);
        reap(osc(c, "triangle", midi(n), 0, t, end), g).connect(f); const s2 = osc(c, "sine", midi(n), 0, t, end), h = c.createGain(); h.gain.value = .7; s2.connect(h); h.connect(f);
        f.connect(g); g.connect(bus.drum);
    }
    /* dub's bass: nearly all sub */
    function sub(e, bus, t, n, vel, dur) {
        const c = e.ctx, g = c.createGain(), end = t + dur + .06; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .018); g.gain.setValueAtTime(vel * .85, t + dur * .8); g.gain.linearRampToValueAtTime(0, end);
        reap(osc(c, "sine", midi(n), 0, t, end), g).connect(g); g.connect(bus.drum);
    }
    /* ---------- drums, soft and dusty, straight onto the bus's beat path ---------- */
    function noiseHit(e, bus, t, dur, vel, type, freq, q, wetAmt) {
        const c = e.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = e.hit; f.type = type; f.frequency.value = freq; f.Q.value = q;
        g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(Math.max(vel * .004, .0002), t + dur);
        s.connect(f); f.connect(g); g.connect(bus.drum); s.start(t, (t * 7.3) % .8); s.stop(t + dur + .02); reap(s, g);
        if (wetAmt) { const w = c.createGain(); w.gain.value = wetAmt; g.connect(w); w.connect(bus.wet); }
    }
    function kick(e, bus, t, vel) {
        const c = e.ctx, o = c.createOscillator(), g = c.createGain();
        o.frequency.setValueAtTime(118, t); o.frequency.exponentialRampToValueAtTime(47, t + .085);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .004); g.gain.exponentialRampToValueAtTime(.0006, t + .3);
        o.connect(g); g.connect(bus.drum); o.start(t); o.stop(t + .32); reap(o, g);
        /* everything else leans back from the kick */
        const d = bus.duck.gain; d.setValueAtTime(1, t); d.linearRampToValueAtTime(.74, t + .02); d.linearRampToValueAtTime(1, t + .26);
    }
    function snare(e, bus, t, vel) {
        noiseHit(e, bus, t, .17, vel * .6, "bandpass", 1650, .6, .25);
        const c = e.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(205, t); o.frequency.exponentialRampToValueAtTime(150, t + .06);
        g.gain.setValueAtTime(vel * .38, t); g.gain.exponentialRampToValueAtTime(.0005, t + .1); o.connect(g); g.connect(bus.drum); o.start(t); o.stop(t + .12); reap(o, g);
    }
    /* a cross-stick */
    function rim(e, bus, t, vel, wetAmt) {
        noiseHit(e, bus, t, .045, vel * .6, "bandpass", 2100, 2.2, wetAmt || 0);
        const c = e.ctx, o = c.createOscillator(), g = c.createGain(); o.type = "triangle"; o.frequency.value = 1050; g.gain.setValueAtTime(vel * .5, t); g.gain.exponentialRampToValueAtTime(.0004, t + .03); o.connect(g); g.connect(bus.drum); o.start(t); o.stop(t + .05); reap(o, g);
        if (bus.echo) { const q = c.createGain(); q.gain.value = bus.echoSend; g.connect(q); q.connect(bus.echo); }
    }
    const ride = (e, bus, t, vel) => { noiseHit(e, bus, t, .34, vel, "bandpass", 3700, 1.5, .12); noiseHit(e, bus, t, .03, vel * .9, "highpass", 3000, .5, 0); };
    const shaker = (e, bus, t, vel) => noiseHit(e, bus, t, .05, vel, "bandpass", 3300, 1, 0);
    /* a brush going round the snare: the noise swells and falls */
    /* taken out (29 Nov 2026, his): the swells were the "waves of white noise". The brushes' taps stay */
    const BRUSH_SWIRL = false;
    function brush(e, bus, t, dur, vel) {
        if (!BRUSH_SWIRL) return;
        const c = e.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = e.hit; s.loop = true; f.type = "bandpass"; f.frequency.value = 2500; f.Q.value = .5;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + dur * .4); g.gain.linearRampToValueAtTime(0, t + dur);
        s.connect(f); f.connect(g); g.connect(bus.drum); s.start(t, (t * 3.1) % .8); s.stop(t + dur + .02); reap(s, g);
    }
    function sleigh(e, bus, t, vel) {
        const c = e.ctx; noiseHit(e, bus, t, .09, vel * .7, "highpass", 7500, .7, .2);
        for (let k = 0; k < 3; k++) { const o = c.createOscillator(), g = c.createGain(), at = t + k * .011; o.type = "sine"; o.frequency.value = 5200 + ((t * 977 + k * 1301) % 2600); g.gain.setValueAtTime(vel * .35, at); g.gain.exponentialRampToValueAtTime(.0003, at + .07); o.connect(g); g.connect(bus.drum); o.start(at); o.stop(at + .08); reap(o, g); }
    }
    const hat = (e, bus, t, vel, open) => noiseHit(e, bus, t, open ? .16 : .035, vel, "highpass", 6200, .5, 0);

    /* ---------- a track: bar by bar, the same whenever it's asked for ---------- */
    /* Its tune, one bar at a time. Each kind moves differently: walk wanders through a few notes; motif keeps one rhythm for a whole section, so you can hum it;
       run is a jazz player's line of eighths, then a rest; sparse is a few long notes with room round them. The same phrase comes round, and comes back changed. */
    function tuneFor(tr, seedTrack, phrase, barInCycle, ch) {
        if (tr.melody) { const m = (tr.melody[barInCycle % tr.melody.length] || []).map(([b, s, d]) => [b, s + (tr.mOff || 12), d]); return phrase % 2 ? m.filter(n => n[0] % 1 === 0).map(([b, s, d]) => [b, s, Math.max(d, 1)]) : m; }
        const beats = tr.beats || 4, R = rng((seedTrack + 1) * 3571 + phrase * 977 + barInCycle * 131), big = tr.scale === 7, scale = big ? (tr.mode === "min" ? MINOR7 : MAJOR7) : (tr.mode === "min" ? MINOR : MAJOR), N = scale.length, out = [];
        let step = Math.floor(R() * N) + (big ? 3 : 2);
        const noteAt = s => scale[((s % N) + N) % N] + 12 * Math.floor(s / N);
        const settle = n => { let best = n, bd = 99; for (const s of ch) for (const o of [-12, 0, 12]) { const v = s + o, d = Math.abs(v - n); if (d < bd && v >= 0) { bd = d; best = v; } } return best; };
        const place = (beat, dur, strong) => { step += [-2, -1, -1, 1, 1, 2][Math.floor(R() * 6)]; step = Math.max(0, Math.min(N * 2 - 1, step)); const n = noteAt(step); out.push([beat, (strong ? settle(n) : n) + 12, dur]); };
        if (tr.tune === "motif") {
            /* the rhythm comes from the section alone, so every bar of it has the same shape */
            const S = rng((seedTrack + 1) * 811 + phrase * 53), cells = [[0, 1.5, 2.5], [.5, 1, 2], [0, .5, 2, 3], [1, 1.5, 2.5, 3.5], [0, 2, 2.5]], cell = cells[Math.floor(S() * cells.length)];
            if (barInCycle % 4 === 3) { place(0, 2.5, true); return out; }
            for (const b of cell) if (b < beats) place(b, .7, b % 2 === 0);
            return out;
        }
        if (tr.tune === "run") {
            if (barInCycle % 2 === 1 && R() < .55) { place(0, 1, true); return out; }
            const from = Math.floor(R() * Math.max(1, beats - 1));
            for (let b = from; b < beats; b += .5) if (R() < tr.density + .3) { place(b, .45, b % 1 === 0 && b === from); }
            return out;
        }
        if (tr.tune === "sparse") {
            if (R() > tr.density + .25) return out;
            place(R() < .6 ? 0 : 1, 2.4, true);
            if (R() < .45) place(2.5, 1.2, false);
            return out;
        }
        for (let beat = 0; beat < beats; beat += R() < .35 ? 1 : .5) {
            if (R() > tr.density * (beat === 0 ? 1.15 : .75)) continue;
            place(beat, .8, beat % 2 === 0);
        }
        return out;
    }
    /* what plays the chords */
    const COMP = {
        none() {},
        stab(x) { for (const b of (x.coming && x.bar === 0 ? [0] : x.tr.compAt)) if (x.R() < .9) stab(x.e, x.bus, x.nudge(b), x.notes, .027 + x.R() * .008, b === 0 ? 1.5 : .8); },
        guitar(x) {
            /* the bossa's two-bar pattern, the top of the chord struck together */
            const at = x.bar % 2 ? [.5, 2, 3.5] : [0, 1.5, 3], top = x.notes.slice(-3);
            for (const b of (x.coming && x.bar === 0 ? [0] : at)) top.forEach((n, i) => guitar(x.e, x.bus, x.nudge(b) + i * .009, n, .05, (i - 1) * .3));
        },
        waltz(x) { for (const b of (x.coming && x.bar === 0 ? [0] : x.bar % x.tr.every === 0 ? [1, 2] : [1.5])) if (x.R() < .88) stab(x.e, x.bus, x.nudge(b), x.notes.slice(-3), .026, .5); },
        arp(x) {
            const up = [...x.notes, x.notes[1] + 12, x.notes[2] + 12].sort((a, c) => a - c), seq = x.cycle % 2 ? [...up].reverse() : up;
            for (let k = 0; k < 8; k++) { const n = seq[k % seq.length]; pluck(x.e, x.bus, x.nudge(k / 2), n, (k % 4 === 0 ? .05 : .036) + x.R() * .006, "felt"); }
        },
        skank(x) { for (const b of [.5, 1.5, 2.5, 3.5]) if (x.R() < .94) organ(x.e, x.bus, x.nudge(b), x.notes.slice(-3).map(n => n + 12), .017, .24); },
        charleston(x) {
            const R = x.R, at = x.coming ? [0] : [[0, 1.5], [1.5, 3], [.5, 2.5], [0, 2.5], [1.5, 2.5]][Math.floor(R() * 5)];
            for (const b of at) stab(x.e, x.bus, x.nudge(b), x.notes.slice(1), .027 + R() * .006, .5);
        },
        roll(x) {
            /* a chord let ring, its notes one after another from the bottom; a single note answers it in the second bar */
            const kind = x.tr.compVoice || "felt", v = x.tr.compVel || .12;
            if (x.bar % x.tr.every === 0) x.notes.forEach((n, i) => key(x.e, x.bus, x.t + i * .07, n, v, kind));
            else if (x.R() < .7) key(x.e, x.bus, x.nudge(2), x.notes[x.notes.length - 1], v * .75, kind);
        },
        ballad(x) {
            /* a piano ballad's left hand: the root, then the chord laid gently on top; in the second bar, the chord again, softer, and a note of it on the and of three */
            const { e, bus, R, nudge, notes } = x, first = x.bar % x.tr.every === 0;
            if (first) { key(e, bus, x.t, notes[0], .095, "grand"); notes.slice(1).forEach((n, i) => key(e, bus, nudge(1) + i * .018, n, .06 + R() * .008, "grand")); }
            else { notes.slice(1).forEach((n, i) => key(e, bus, nudge(0) + i * .022, n, .048 + R() * .006, "grand")); if (R() < .6) key(e, bus, nudge(2.5), notes[1 + Math.floor(R() * (notes.length - 1))], .05, "grand"); }
        }
    };
    /* what the bass does */
    const BASS = {
        none() {},
        boom(x) {
            const { e, bus, R, nudge, root, ch, next, spb } = x, low = root - 12 + ch[0];
            bass(e, bus, nudge(0), low, .135, spb * 1.5);
            if (R() < .7) bass(e, bus, nudge(2.5), low + (R() < .5 ? 7 : 12), .1, spb * .9);
            if (next !== ch && R() < .5) bass(e, bus, nudge(3.5), root - 12 + next[0] + (R() < .5 ? -2 : 2), .085, spb * .4);
        },
        soft(x) { const low = x.root - 12 + x.ch[0]; bass(x.e, x.bus, x.nudge(0), low, .125, x.spb * 2.4); if (x.R() < .6) bass(x.e, x.bus, x.nudge(2.5), low + 7, .08, x.spb * 1.2); },
        bossa(x) { const low = x.root - 12 + x.ch[0], sp = x.spb; for (const [b, off, l] of [[0, 0, 1.3], [1.5, 7, .4], [2, 7, 1.3], [3.5, 0, .4]]) upright(x.e, x.bus, x.nudge(b), low + off, .125, sp * l); },
        walk(x) {
            /* a note on every beat, through the chord, stepping into the next chord's root from a semitone away */
            const { e, bus, R, nudge, root, ch, next, spb } = x, beats = x.beats, low = root - 12 + ch[0], target = root - 12 + next[0];
            let n = low;
            for (let b = 0; b < beats; b++) {
                if (b === beats - 1 && next !== ch) n = target + (R() < .5 ? -1 : 1);
                else if (b > 0) { const opts = [low + 3 + (x.tr.mode === "maj" ? 1 : 0), low + 7, low + 12, low + 10, low + 5]; n = opts[Math.floor(R() * opts.length)]; while (n > 50) n -= 12; }
                upright(e, bus, nudge(b), n, .13 + (b === 0 ? .02 : 0), spb * .85);
            }
        },
        long(x) { if (x.bar % x.tr.every === 0) upright(x.e, x.bus, x.t, x.root - 12 + x.ch[0], .115, x.spb * 6); else if (x.R() < .5) upright(x.e, x.bus, x.nudge(2), x.root - 12 + x.ch[0] + 7, .09, x.spb * 1.6); },
        dub(x) { const low = x.root - 12 + x.ch[0]; for (const [b, off, l] of x.tr.riff) sub(x.e, x.bus, x.nudge(b), low + off, .17, x.spb * l); }
    };
    /* the drums, or the lack of them */
    const DRUMS = {
        none() {},
        boom(x) {
            const { e, bus, R, nudge, tr, inCycle, cycleLen } = x;
            for (const b of tr.kick) kick(e, bus, nudge(b) + (R() - .5) * .006, .27 + R() * .04);
            for (const b of tr.snare) snare(e, bus, nudge(b) + .012 + R() * .006, .11 + R() * .02);
            if (R() < .35) snare(e, bus, nudge(3.75) + .008, .03);
            for (let b = 0; b < 4; b += .5) { if (R() < .08) continue; hat(e, bus, nudge(b) + (R() - .5) * .006, (b % 1 ? .018 : .03) * tr.hat * 2 * (.8 + R() * .4), b === 3.5 && inCycle === cycleLen - 1); }
            if (R() < .25) hat(e, bus, nudge(1.75), .012 * tr.hat * 2);
        },
        bossa(x) {
            const { e, bus, R, nudge, bar } = x;
            for (const b of [0, 1.5, 2, 3.5]) kick(e, bus, nudge(b), (b % 2 === 0 ? .17 : .1) + R() * .02);
            for (const b of (bar % 2 ? [1, 2.5] : [0, 1.5, 3])) rim(e, bus, nudge(b), .075 + R() * .015, .1);
            for (let b = 0; b < 4; b += .5) shaker(e, bus, nudge(b), b % 1 ? .022 : .012);
        },
        waltz(x) {
            const { e, bus, R, nudge } = x;
            for (const [b, v] of [[0, .05], [1, .04], [1.5, .022], [2, .04]]) ride(e, bus, nudge(b), v + R() * .006);
            kick(e, bus, nudge(0), .1); hat(e, bus, nudge(1), .018);
            if (R() < .4) snare(e, bus, nudge(2.5), .025);
        },
        jazz(x) {
            const { e, bus, R, nudge } = x;
            for (const [b, v] of [[0, .05], [1, .05], [1.5, .024], [2, .05], [3, .05], [3.5, .024]]) ride(e, bus, nudge(b), v + R() * .006);
            for (const b of [1, 3]) hat(e, bus, nudge(b), .024);
            for (let b = 0; b < 4; b++) kick(e, bus, nudge(b), .055);
            for (let k = 0; k < 2; k++) if (R() < .4) snare(e, bus, nudge(Math.floor(R() * 8) / 2), .022 + R() * .02);
        },
        dub(x) {
            const { e, bus, R, nudge, inCycle, cycleLen } = x;
            /* the one drop: nothing on the one, everything on three */
            kick(e, bus, nudge(2), .3); rim(e, bus, nudge(2), .13, .2);
            for (let b = 0; b < 4; b += .5) if (R() > .1) hat(e, bus, nudge(b), b % 1 ? .022 : .012);
            if (inCycle === cycleLen - 1) { rim(e, bus, nudge(3.5), .1); }
        },
        brush(x) {
            const { e, bus, R, nudge, spb, bar } = x;
            for (let b = 0; b < 4; b += 2) brush(e, bus, nudge(b), spb * 1.9, .016);
            for (const b of [1, 3]) noiseHit(e, bus, nudge(b), .09, .024 + R() * .006, "bandpass", 2300, .6, .2);
            if (bar % 2 === 0) kick(e, bus, nudge(0), .13);
        },
        soft(x) {
            const { e, bus, R, nudge } = x;
            kick(e, bus, nudge(0), .17); if (R() < .6) kick(e, bus, nudge(2.5), .11);
            for (const b of [1, 3]) rim(e, bus, nudge(b), .05 + R() * .012);
            for (let b = 0; b < 4; b += .5) shaker(e, bus, nudge(b), b % 1 ? .009 : .016);
        }
    };
    const LEAD_VEL = { bell: .042, box: .03, horn: .03, reed: .018, vibes: .06, piano: .062, felt: .064, keys: .068, grand: .065 };
    function scheduleBar(e, bus, bar) {
        if (bus.lastBar !== null && bar >= bus.lastBar) return;
        const tr = TRACKS[bus.i], beats = tr.beats || 4, spb = 60 / tr.bpm, barLen = spb * beats, t = bus.t0 + bar * barLen, root = bus.root;
        const R = rng((bus.i + 1) * 7919 + bar * 104729), nudge = b => t + (b + (b % 1 >= .49 && b % 1 <= .51 ? tr.swing : b % 1 > .7 ? tr.swing * .5 : 0)) * spb;

        /* going: rest on the home chord, with a last brush of beat if there's time */
        if (bus.outroAt !== null && bar >= bus.outroAt) {
            const n = bar - bus.outroAt, ch0 = tr.chords[0].map(s => root + s);
            if (n === 0) {
                pad(e, bus, t, barLen * (bus.lastBar - bus.outroAt), ch0, tr.pad, .03);
                stab(e, bus, t, ch0, .03, 2.2); bass(e, bus, t, root - 12 + tr.chords[0][0], .13, barLen * .6);
            } else stab(e, bus, t + spb, ch0.slice(1), .018, 2.2);
            return;
        }
        const every = tr.every, n = tr.chords.length, cycleLen = every * n, cycle = Math.floor(bar / cycleLen), inCycle = bar - cycle * cycleLen, form = tr.form || "A";
        const setAt = c => form[c % form.length] === "B" && tr.b ? tr.b : tr.chords, letter = form[cycle % form.length], round = Math.floor(cycle / form.length);
        const ch = setAt(cycle)[Math.floor(inCycle / every)], nextBar = bar + 1, next = setAt(Math.floor(nextBar / cycleLen))[Math.floor((nextBar % cycleLen) / every)], notes = ch.map(s => root + s);
        /* it breathes: every so often the beat drops out for a turn of the chords, and the tune rests for one */
        const coming = bar < bus.intro, noBeat = !coming && cycle % 8 === 7, noTune = (coming && !tr.melody) || cycle % 6 === 5;      // a carol sings from its first bar, or the tune would start mid-line
        const x = { e, bus, tr, R, t, nudge, spb, beats, root, ch, next, notes, bar, cycle, inCycle, cycleLen, coming };

        if (tr.padVel && bar % every === 0) pad(e, bus, t, barLen * every, notes, tr.pad, tr.padVel);
        COMP[tr.comp](x);
        if (!coming || bar >= 1) BASS[tr.bass](x);
        if (!coming && !noBeat) DRUMS[tr.drums](x);
        if (tr.jingle && !coming && !noBeat) for (let b = 0; b < beats; b += .5) if (b % 1 === 0 || R() < .5) sleigh(e, bus, nudge(b), tr.jingle * (b % 1 === 0 ? 1 : .55) * (.8 + R() * .4));
        if (!noTune) {
            /* a section's tune comes round the same for two rounds, then changes */
            const phrase = letter === "B" ? 2 + round % 2 : Math.floor(round / 2) % 3 * 3, vel = tr.leadVel || LEAD_VEL[tr.lead];
            for (const [b, s, dur] of tuneFor(tr, bus.i, phrase, inCycle, ch)) {
                const at = nudge(b) + (R() - .5) * .012, v = vel + R() * vel * .25;
                if (tr.lead === "horn" || tr.lead === "reed") held(e, bus, at, root + s, v, dur * spb, tr.lead);
                else if (tr.lead === "box") pluck(e, bus, at, root + s + 12, v, "bell");
                else if (tr.lead === "piano") pluck(e, bus, at, root + s, v, "felt");
                else if (tr.lead === "grand") grand(e, bus, at, root + s, v);
                else pluck(e, bus, at, root + s, v, tr.lead);
            }
        }
    }
    function startBus(e, i, t, fade, root, intro) {
        const c = e.ctx, tr = TRACKS[i], g = c.createGain(), wet = c.createGain(), dry = c.createGain(), duck = c.createGain(), drum = c.createGain(), f = c.createBiquadFilter(), wetG = c.createGain();
        /* it comes up out of the muffle as well as getting louder */
        f.type = "lowpass"; f.Q.value = .3;
        f.frequency.setValueAtTime(fade > 1 ? 600 : (tr.top || 16000), t); f.frequency.exponentialRampToValueAtTime(tr.top || 16000, t + Math.max(fade * 1.6, .1));
        g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(tr.gain || 1, t, fade / 3);
        wetG.gain.setValueAtTime(0, t); wetG.gain.setTargetAtTime(tr.room || 1, t, fade / 3);
        dry.connect(duck); duck.connect(f); drum.connect(f); f.connect(g); g.connect(e.input);
        wet.connect(wetG); wetG.connect(e.verb);
        const bus = { i, t0: t, nextBar: 0, g, f, wetG, dry, wet, duck, drum, root: root === undefined ? tr.root : root, intro: intro || 0, outroAt: null, lastBar: null, end: t + tr.mins * 60, stopAt: null, fade };
        /* a track with its own long echo, dark, each repeat fainter */
        if (tr.echo) { const d = c.createDelay(3), back = c.createGain(), lp = c.createBiquadFilter(); d.delayTime.value = 60 / tr.bpm * tr.echo.beats; back.gain.value = tr.echo.back; lp.type = "lowpass"; lp.frequency.value = 1500; d.connect(lp); lp.connect(back); back.connect(d); lp.connect(dry); bus.echo = d; bus.echoSend = tr.echo.send; }
        e.active.push(bus); e.idx = i;
        return bus;
    }
    function fadeBus(e, bus, t, fade) {
        const tr = TRACKS[bus.i];
        for (const [p, v] of [[bus.g.gain, tr.gain || 1], [bus.wetG.gain, tr.room || 1]]) { p.setValueAtTime(v, t); p.setTargetAtTime(0, t, fade / 3); p.setValueAtTime(0, t + fade * 1.4); }
        bus.f.frequency.setValueAtTime(tr.top || 16000, t); bus.f.frequency.exponentialRampToValueAtTime(500, t + fade);
        bus.stopAt = t + fade * 1.4;
    }
    /* The handover. now is the audio clock, passed in so a preview can use it too. */
    function handover(e, i, manual, now) {
        const cur = e.active.find(b => b.stopAt === null);
        if (!cur) return startBus(e, i, now + .05, 1);
        const curTr = TRACKS[cur.i];
        /* one that was still waiting to begin just gives up its place */
        if (cur.t0 > now + .02) {
            cur.g.gain.cancelScheduledValues(now); cur.g.gain.setValueAtTime(0, now); cur.wetG.gain.cancelScheduledValues(now); cur.wetG.gain.setValueAtTime(0, now);
            cur.stopAt = now;
            return startBus(e, i, cur.t0, cur.fade, rootFor(TRACKS[i], sigOf(cur.root, curTr.mode)), 3);
        }
        const barLen = barLenOf(curTr), cycle = curTr.every * curTr.chords.length;
        let bar = Math.max(cur.nextBar, Math.ceil((now - cur.t0) / barLen));
        if (!manual) bar = Math.ceil(bar / cycle) * cycle;
        const outro = manual ? 1 : 2, tA = cur.t0 + bar * barLen, tEnd = tA + outro * barLen;
        cur.outroAt = bar; cur.lastBar = bar + outro;
        /* usually a step round the circle of fifths, so the album doesn't sit in one key, and then they don't overlap; now and then the same key signature */
        const sig = sigOf(cur.root, curTr.mode), move = Math.random() < .7, wantSig = move ? (sig + (Math.random() < .5 ? 7 : 5)) % 12 : sig, root = rootFor(TRACKS[i], wantSig);
        const fade = barLen * outro + (move ? 0 : barLen * .5);
        fadeBus(e, cur, tA + (manual ? 0 : barLen * .5), fade);
        const next = barLenOf(TRACKS[i]), begin = move ? tEnd + barLen * .25 : tEnd - barLen * .5;
        return startBus(e, i, begin, next * 1.1, root, 3);
    }
    function pump(e, until, now) {
        for (const bus of e.active) {
            const barLen = barLenOf(TRACKS[bus.i]);
            while (bus.t0 + bus.nextBar * barLen < until && (bus.stopAt === null || bus.t0 + bus.nextBar * barLen < bus.stopAt)) { if (bus.t0 + bus.nextBar * barLen < now - .05) { bus.nextBar++; continue; } scheduleBar(e, bus, bus.nextBar++); }      // bars missed in a long stall are skipped, not all played at once
        }
        e.active = e.active.filter(b => { if (b.stopAt !== null && now > b.stopAt + 8) { try { b.g.disconnect(); b.wetG.disconnect(); } catch (x) { /* already gone */ } return false; } return true; });
    }

    /* ---------- the live player ---------- */
    let eng = null, timer = 0, order = [], orderAt = 0, playing = false, voice = null, orderXmas = null, clockSet = false;
    /* How far ahead notes are booked. A tab in the background has its timers held back to once a second or less, so then it books further ahead */
    const ahead = () => typeof document !== "undefined" && document.hidden ? 5 : LOOKAHEAD;
    /* The clock that keeps booking notes runs on the audio itself as well as on a timer: a silent half-second sound whose end calls the next tick.
       Sound keeps time in a background tab when timers don't (12 Nov 2026) */
    function armClock() {
        if (!eng || clockSet) return;
        const c = eng.ctx, s = c.createConstantSource(); s.offset.value = 0; s.connect(eng.sink);
        s.onended = () => { clockSet = false; try { s.disconnect(); } catch (x) { /* gone */ } if (playing && !voice) { tick(); armClock(); } };
        s.start(); s.stop(c.currentTime + .5); clockSet = true;
    }
    let duckAmt = 0; const ducked = () => 1 - .5 * duckAmt;
    /* carols only at Christmas, shuffled in with the rest then (8 Nov 2026, his: "Christmas should also play the normal soundtrack, shuffled in with christmas music") */
    /* and each place has its own: the Hallway's in the Hallway, the gallery's in the Events Gallery (12 Nov 2026). A track out of its place is hidden from the Playlist, as carols are out of season */
    let place = "hallway";
    const xmasNow = () => !!window.hallwayXmas, inSeason = i => (TRACKS[i].place || "hallway") === place && (!TRACKS[i].xmas || xmasNow());
    const api = {
        tracks: TRACKS.map(t => ({ name: t.name, minutes: t.mins, xmas: !!t.xmas, place: t.place || "hallway" })),
        inSeason,
        get place() { return place; },
        /* the map switch: "gallery" or "hallway". If the music's on it hands over (a bar or two) to the new place's music; if it's off, muted, hushed for an arcade game
           or taken over, nothing plays, and the new place's music is what starts when it comes back */
        setPlace(p) {
            p = p === "gallery" ? "gallery" : "hallway"; if (p === place) return; place = p;
            if (eng && playing && !voice) { const now = eng.ctx.currentTime; handover(eng, nextIndex(), true, now); pump(eng, now + LOOKAHEAD, now); }
            changed();
        },
        onChange: null,
        get playing() { return playing; },
        get current() { return eng && !voice ? eng.idx : -1; },
        volume: .8,
        /* something nearby wants to be heard over the music (the Theatredrome, 9 Nov 2026, his: he couldn't hear it): 0 to 1, the music dipping by up to half */
        duck(d) { d = Math.max(0, Math.min(1, +d || 0)); if (Math.abs(d - duckAmt) < .02) return; duckAmt = d; if (eng && playing && !voice) { const t = eng.ctx.currentTime; eng.master.gain.cancelScheduledValues(t); eng.master.gain.setTargetAtTime(api.volume * .62 * ducked(), t, .9); } },
        get position() { if (!eng || !playing || voice) return null; const b = eng.active.find(x => x.i === eng.idx && x.stopAt === null); return b ? { at: Math.max(0, eng.ctx.currentTime - b.t0), of: b.end - b.t0 } : null; },
        resume() { if (eng && playing && eng.ctx.state !== "running") eng.ctx.resume().catch(() => {}); },
        setVolume(v) { api.volume = v; if (voice) voice.setVolume(v); if (eng && playing && !voice) { const t = eng.ctx.currentTime; eng.master.gain.cancelScheduledValues(t); eng.master.gain.setTargetAtTime(v * .62 * ducked(), t, .1); } },
        /* voice: { start(volume), stop(), setVolume(v) }. It plays only while the music's on; the player's own place in the round is kept for when it gives back */
        takeOver(v) { if (voice === v) return; if (voice && playing) voice.stop(); voice = v; if (playing) { fadeOutTracks(); v.start(api.volume); } changed(); },
        giveBack(v) { if (voice !== v) return; voice = null; if (playing) { v.stop(); playing = false; api.start(); } changed(); },
        get takenOver() { return !!voice; },
        start(i) {
            if (voice) { playing = true; voice.start(api.volume); changed(); return; }
            const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
            if (!eng) eng = build(new AC({ latencyHint: "playback" }));   // music: a longer buffer, so a busy page never starves it (the editor drawing the map on every core did)
            if (eng.ctx.state === "suspended") eng.ctx.resume();
            const t = eng.ctx.currentTime;
            for (const b of eng.active) if (b.stopAt !== null && b.stopAt > t) { for (const g of [b.g.gain, b.wetG.gain]) { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + .25); } b.stopAt = t + .25; }
            eng.master.gain.cancelScheduledValues(t); eng.master.gain.setTargetAtTime(api.volume * .62 * ducked(), t, .8);
            playing = true;
            if (!eng.active.some(b => b.stopAt === null)) startBus(eng, i === undefined || !inSeason(i) ? nextIndex() : i, t + .05, 3, undefined, 2);
            if (!timer) timer = setInterval(tick, 500);
            armClock(); tick(); changed();
        },
        stop() {
            if (voice && playing) voice.stop();
            playing = false; fadeOutTracks();
            changed();
        },
        play(i) { if (voice) return; if (!playing) return api.start(i); handover(eng, i, true, eng.ctx.currentTime); pump(eng, eng.ctx.currentTime + LOOKAHEAD, eng.ctx.currentTime); changed(); },
        next() { if (voice) return; if (!playing) return api.start(); api.play(nextIndex()); },
        /* for checking: render a stretch offline, with the tracks handing over at even spacing. marks: when each one began. */
        renderPreview(seconds, list, sampleRate, opts) {
            /* scheduled as the live player does, a little ahead at a time, so the graph is as big as it is live (all of it at once made every note sit in the graph from the start) */
            const c = new OfflineAudioContext(2, Math.floor((sampleRate || 44100) * seconds), sampleRate || 44100), e = build(c), marks = [], STEP = .5;
            e.master.gain.value = .5;
            if (opts && opts.noRecord) e.record.gain.value = 0;      // for listening for clicks: the record's own crackle would count
            startBus(e, list[0], .05, 3, undefined, 2);
            let k = 1;
            const at = T => { while (k < list.length && T >= seconds * k / list.length) { const b = handover(e, list[k], false, T); marks.push({ track: list[k], at: b.t0 }); k++; } pump(e, T + LOOKAHEAD, T); };
            at(0);
            for (let T = STEP; T < seconds; T += STEP) { const when = T; c.suspend(when).then(() => { at(when); c.resume(); }); }
            api.lastMarks = marks;
            return c.startRendering();
        },
        _forTests: { TRACKS, sigOf, rootFor, tuneFor, engine: () => eng }
    };
    function fadeOutTracks() {
        clearInterval(timer); timer = 0;
        if (!eng) return;
        const t = eng.ctx.currentTime;
        eng.master.gain.cancelScheduledValues(t); eng.master.gain.setTargetAtTime(0, t, .7);
        for (const b of eng.active) if (b.stopAt === null) fadeBus(eng, b, t + 3, .1);
        const e0 = eng; setTimeout(() => { if (!playing || voice) { e0.active.length = 0; e0.ctx.suspend(); } }, 3400);
    }
    /* the next in the round, but never the one already playing: picking one by hand can put it next */
    function nextIndex() { let n = roundNext(); if (eng && n === eng.idx && TRACKS.filter((_, i) => inSeason(i)).length > 1) n = roundNext(); return n; }
    function roundNext() {
        /* a shuffled round, so every track comes up before any comes back */
        if (orderXmas !== xmasNow() + place) { orderXmas = xmasNow() + place; order = []; orderAt = 0; }
        if (orderAt >= order.length) { const a = TRACKS.map((_, i) => i).filter(inSeason); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } if (eng && a[0] === eng.idx && a.length > 1) a.push(a.shift()); order = a; orderAt = 0; }
        return order[orderAt++];
    }
    function changed() { if (api.onChange) api.onChange(); }
    function tick() {
        if (!eng || !playing) return;
        const now = eng.ctx.currentTime, cur = eng.active.find(b => b.stopAt === null);
        if (cur && cur.t0 <= now && (now >= cur.end - HANDOVER_LEAD || (!inSeason(cur.i) && !cur.outOfSeason && (cur.outOfSeason = true)))) handover(eng, nextIndex(), false, now);
        pump(eng, now + ahead(), now);
        changed();
    }
    window.HallwayAudio = api;
})();
