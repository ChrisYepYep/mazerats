/* The lift's sounds, made live and kept quiet: nothing bright, nothing sudden. Doors are a soft felted slide with a low wooden settle at the end. The ride is a
   slow warm hum you feel more than hear. Arrival is two low, rounded notes that swell in and fade, with no ding on the front of them.
   The maze doors are heavier and wooden: a latch, a slow swing on old hinges, and shutting, a low bump as it meets its frame.
   LiftSounds.doors(), .ride(seconds), .arrive(), .doorOpen(), .doorShut(), .doorLocked() */
"use strict";
(function () {
    let ctx = null, out = null, noise = null;
    function start() {
        /* Mute on the walking page means quiet, doors and lifts too */
        try { if (window.HALLWAY_PLAY && localStorage.getItem("hallway-music") === "0") return false; } catch (e) { /* no storage: sounds on */ }
        if (ctx) { if (ctx.state !== "running") ctx.resume().catch(() => {}); return true; }
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
        ctx = new AC({ latencyHint: "balanced" });
        out = ctx.createGain(); out.gain.value = .9;
        const soft = ctx.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 1400; soft.Q.value = .3;
        out.connect(soft); soft.connect(ctx.destination);
        /* brown noise: warm, no hiss */
        const n = ctx.sampleRate * 3, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0); let last = 0;
        for (let i = 0; i < n; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
        noise = buf;
        return true;
    }
    /* the engine rests a few seconds after its last sound ends, as the music's does: it ran on for the rest of the visit (15 Nov scan, live L9).
       start() wakes it again */
    let until = 0, restT = 0;
    function rest(end) { until = Math.max(until, end); clearTimeout(restT); restT = setTimeout(() => { if (ctx && ctx.state === "running" && ctx.currentTime >= until) ctx.suspend().catch(() => {}); }, Math.max(0, until - ctx.currentTime + 3.4) * 1000); }
    function hush(at, peak, attack, hold, release) {
        rest(at + attack + hold + release + .1); const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + attack); g.gain.setValueAtTime(peak, at + attack + hold); g.gain.linearRampToValueAtTime(0, at + attack + hold + release); g.connect(out); return g;
    }
    function felt(at, dur, from, to, peak) {
        const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
        const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.Q.value = .2; f.frequency.setValueAtTime(from, at); f.frequency.linearRampToValueAtTime(to, at + dur);
        s.connect(f); f.connect(hush(at, peak, dur * .35, dur * .3, dur * .35)); s.start(at, Math.random() * 2); s.stop(at + dur + .05);
    }
    function tone(at, freq, peak, attack, release) {
        const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = freq;
        const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 700;
        o.connect(f); f.connect(hush(at, peak, attack, 0, release)); o.start(at); o.stop(at + attack + release + .05);
    }
    window.LiftSounds = {
        doors() {
            if (!start()) return; const t = ctx.currentTime + .02;
            felt(t, 1.15, 180, 320, .17);
            tone(t + 1.05, 92, .045, .03, .5);          // the doors settle, low and soft
        },
        ride(seconds) {
            if (!start()) return; const t = ctx.currentTime + .02, s = seconds || 3;
            felt(t, s, 90, 150, .1);
            tone(t, 62, .03, s * .4, s * .6);
            tone(t, 93.5, .014, s * .45, s * .55);
        },
        doorOpen() {
            if (!start()) return; const t = ctx.currentTime + .02;
            tone(t, 240, .06, .003, .05); tone(t + .05, 150, .06, .003, .09);      // the latch
            felt(t + .12, 1.0, 110, 240, .13);                                     // the swing
            tone(t + .95, 70, .03, .05, .35);                                      // and its weight coming to rest
        },
        /* only while a sound is still due: woken by every click (editor.js soundBack), a rested engine ran on until the next lift (29 Nov scan) */
        resume() { if (ctx && ctx.state !== "running" && ctx.currentTime < until) ctx.resume().catch(() => {}); },
        doorLocked() {
            if (!start()) return; const t = ctx.currentTime + .02;
            tone(t, 240, .06, .003, .05); tone(t + .07, 170, .05, .003, .06); tone(t + .17, 240, .05, .003, .05); tone(t + .24, 170, .04, .003, .06);      // the handle tried, twice
        },
        doorShut() {
            if (!start()) return; const t = ctx.currentTime + .02;
            felt(t, .85, 240, 110, .11);
            tone(t + .86, 72, .14, .008, .3); tone(t + .86, 170, .05, .003, .08); tone(t + .93, 230, .03, .003, .05);   // against the frame, and the latch
        },
        arrive() {
            if (!start()) return; const t = ctx.currentTime + .02;
            tone(t, 293.66, .022, .28, 1.5);
            tone(t + .22, 392, .018, .32, 1.7);
        }
    };
})();
