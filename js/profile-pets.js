/* PETS ON A PROFILE (11 Dec 2026, the owner's): up to three Habbo Origins
   dogs, cats and crocs in a row above Favourite maze in the Profiles window,
   in their own colours, and the picker a player adds them with, which is a
   page of that window's own screen (the Habbo Pets window's picker, in the
   console's clothes).

   Typed in by the player: Origins tells nobody which pets an account owns.
   Kept on the account through player-data.js, the whole list each time
   (netlify/functions/_pets.js says what is taken), and sent to everybody
   with the rest of a profile by profiles.js.

   js/home.js draws the window and asks this for the section (html), then for
   the pictures (paint); connect() is how it lends what this needs. The pets'
   own art (js/habbopets-data.js, js/habbopets-art.js) is fetched the first
   time there is a pet to draw or the picker opens. */
(function () {
    "use strict";

    const MAX = 3, NAME_MAX = 15;
    const SAVE_URL = "/.netlify/functions/player-data";
    const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    // Lent by js/home.js: own() your profile's data, redraw() the window, reload() it from the server.
    let home = { own: () => null, redraw: () => {}, reload: () => {} };

    /* ---- the art ---- */

    let loading = null;
    const script = src => new Promise((done, failed) => {
        const tag = document.createElement("script");
        tag.src = src;
        tag.onload = done;
        tag.onerror = () => failed(new Error("could not load " + src));
        document.head.appendChild(tag);
    });
    function art() {
        if (window.HabboPetArt) return Promise.resolve(window.HabboPetArt);
        if (!loading) {
            loading = script("/js/habbopets-data.js?v=1")
                .then(() => script("/js/habbopets-art.js?v=1"))
                .then(() => window.HabboPetArt)
                // A failed load forgets itself, so the next try asks again.
                .catch(e => { loading = null; throw e; });
        }
        return loading;
    }
    const breedOf = (A, p) => (A.DATA.breeds[p.pet] || [])[p.breed] || "";
    const colourOf = (A, p) => A.PETS[p.pet].colours.find(c => c.hex === p.colour);

    /* ---- the row on a profile ---- */

    let picked = null;      // which of your own cards is pressed
    let asking = false;     // "Remove Rex?" is showing for it
    let note = "";          // what came of a removal that failed
    let busy = false;

    const card = (p, i, self) => {
        const inside = `<span class="pf-pet-box"><canvas class="pf-pet-pic" data-pet="${i}" width="1" height="1" aria-hidden="true"></canvas></span>
            <span class="pf-pet-name">${esc(p.name)}</span><span class="pf-pet-breed" data-pet-breed="${i}"></span>`;
        return self
            ? `<li><button type="button" class="pf-pet" data-pet-act="card-${i}" aria-pressed="${picked === i}">${inside}</button></li>`
            : `<li class="pf-pet">${inside}</li>`;
    };

    // `self` is your own profile, signed in: the only one that can be changed.
    function html(pets, self) {
        if (!self && !pets.length) return "";
        if (self && picked !== null && !pets[picked]) { picked = null; asking = false; }
        const p = self && picked !== null ? pets[picked] : null;
        const add = self && pets.length < MAX;
        const head = `<h4 class="progress-head-sm">Pets <span class="progress-count">${self ? `${pets.length} of ${MAX}` : pets.length}</span></h4>`;
        if (!pets.length) {
            return `<section class="progress-block">${head}
                <button type="button" class="pf-pet-first" data-pet-act="add"><span class="pf-plus" aria-hidden="true"></span>Add a pet</button>
            </section>`;
        }
        const tools = !p ? (self ? `<p class="progress-note">${note ? esc(note) : "Select a pet to change or remove it."}</p>` : "")
            : asking ? `<div class="pf-pet-tools"><span>Remove ${esc(p.name)}?</span>
                <button type="button" class="console-btn" data-pet-act="remove-yes"${busy ? " disabled" : ""}>${busy ? "Removing…" : "Remove"}</button>
                <button type="button" class="console-btn" data-pet-act="remove-no"${busy ? " disabled" : ""}>Keep</button></div>`
            : `<div class="pf-pet-tools"><span>${note ? esc(note) : esc(p.name)}</span>
                <button type="button" class="console-btn" data-pet-act="change">Change</button>
                <button type="button" class="console-btn" data-pet-act="remove">Remove</button></div>`;
        return `<section class="progress-block">${head}
            <ul class="pf-pets">${pets.map((q, i) => card(q, i, self)).join("")}${add
                ? `<li><button type="button" class="pf-pet is-add" data-pet-act="add"><span class="pf-plus" aria-hidden="true"></span><span>Add a pet</span></button></li>` : ""}</ul>
            ${tools}
        </section>`;
    }

    // Drawn into `cv` at its own size; the stylesheet doubles it.
    function draw(A, cv, pet, breed, colour) {
        const grid = A.compose(pet, A.POSES[0], 4, 0, false), box = A.bounds(grid);
        cv.width = box.w;
        cv.height = box.h;
        cv.style.setProperty("--w", box.w);
        cv.style.setProperty("--h", box.h);
        A.paint(cv.getContext("2d"), grid, A.colourTable(A.PETS[pet].shade(breed), colour), -box.x, -box.y, 1);
    }

    // The pictures and breeds for a section just drawn into `body`.
    function paint(body, pets) {
        if (!pets.length) return;
        const go = A => pets.forEach((p, i) => {
            const cv = body.querySelector(`canvas[data-pet="${i}"]`), breed = body.querySelector(`[data-pet-breed="${i}"]`);
            if (!cv || !A.PETS[p.pet]) return;
            draw(A, cv, p.pet, p.breed, p.colour);
            breed.textContent = breedOf(A, p);
            const c = colourOf(A, p);
            if (c) cv.closest(".pf-pet").title = c.name + " " + breedOf(A, p);
        });
        if (window.HabboPetArt) go(window.HabboPetArt);
        else art().then(go).catch(() => { /* names only, this time */ });
    }

    function press(act) {
        const d = home.own();
        if (!d || busy) return;
        const pets = d.pets || [];
        note = "";
        if (act === "add") { openPicker(null); return; }
        if (act === "change") { if (pets[picked]) openPicker(picked); return; }
        if (act === "remove") asking = true;
        else if (act === "remove-no") asking = false;
        else if (act === "remove-yes") { remove(); return; }
        else if (act.startsWith("card-")) {
            const i = Number(act.slice(5));
            picked = picked === i ? null : i;
            asking = false;
        }
        home.redraw();
        // The button pressed has gone, and another has its place.
        if (act === "remove") focusAct("remove-no");
        else if (act === "remove-no") focusAct("remove");
    }
    function focusAct(act) {
        const b = document.querySelector(`#progress-window [data-pet-act="${act}"]`);
        if (b) b.focus({ preventScroll: true });
    }

    /* ---- saving ---- */

    /* The whole list, saved. Throws with words for the player. The list it was
       made from goes with it: the server refuses one made from a list since
       changed elsewhere (409, `moved`) and sends the latest, kept here. */
    async function save(pets) {
        const d = home.own();
        const abort = typeof AbortController === "function" ? new AbortController() : null;
        const limit = abort ? setTimeout(() => abort.abort(), 15000) : 0;
        try {
            const res = await fetch(SAVE_URL, {
                method: "PUT",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json", Accept: "application/json" },
                body: JSON.stringify({ profile: { pets, petsWere: (d && d.pets) || [] } }),
                signal: abort ? abort.signal : undefined
            });
            const body = await res.json().catch(() => ({}));
            if (res.status === 401) {
                if (window.Account && typeof Account.sessionEnded === "function") Account.sessionEnded();
                throw new Error("You've been signed out. Sign in again to save your pets.");
            }
            if (res.status === 409 && body && Array.isArray(body.pets)) {
                if (d) d.pets = body.pets;
                throw Object.assign(new Error(body.error), { moved: true });
            }
            if (!res.ok) throw new Error((res.status < 500 && body && body.error) || "That couldn't be saved just now. Try again in a moment.");
            const saved = body && body.profile && body.profile.pets;
            if (d && Array.isArray(saved)) d.pets = saved;
            home.reload();
        } catch (e) {
            if (e && e.name === "AbortError") throw new Error("That took too long. Try again in a moment.");
            // fetch's own words ("Failed to fetch") are no use to anybody.
            if (e instanceof TypeError) throw new Error("That couldn't be saved just now. Check your connection and try again.");
            throw e;
        } finally {
            clearTimeout(limit);
        }
    }

    async function remove() {
        const d = home.own();
        busy = true;
        home.redraw();
        try {
            await save(d.pets.filter((p, i) => i !== picked));
            picked = null;
        } catch (e) {
            note = e.message;
            if (e.moved) { picked = null; note += " This is the latest list."; }
        }
        busy = false;
        asking = false;
        home.redraw();
        focusAct(picked === null ? "add" : "remove");
    }

    /* ---- the picker: a page of the window's screen ---- */

    let page = null, form = null, scrolledTo = 0;
    const $ = s => page.querySelector(s);

    function build() {
        page = document.createElement("form");
        page.className = "pp-page";
        page.id = "profile-pet-page";
        page.hidden = true;
        page.noValidate = true;
        page.setAttribute("aria-labelledby", "pp-title");
        page.innerHTML = `
            <div class="pp-top">
                <div class="pp-stage"><canvas width="1" height="1" role="img"></canvas></div>
                <div class="pp-main">
                    <div class="pp-head"><h3 class="progress-head-sm" id="pp-title"></h3>
                        <button type="button" class="console-btn" data-pp="back">Back</button></div>
                    <p class="pp-what"></p>
                    <label class="pp-label" for="pp-name">Your pet's name</label>
                    <div class="pp-name"><input type="text" class="console-input" id="pp-name" maxlength="${NAME_MAX}" autocomplete="off" spellcheck="false" aria-describedby="pp-status"></div>
                    <button type="submit" class="console-btn pp-go"></button>
                </div>
            </div>
            <p class="pp-status" id="pp-status" role="status"></p>
            <div class="profile-top-rule" aria-hidden="true"></div>
            <div class="pp-scroll" data-scrollbar="console"><div class="pp-body">
                <div class="pp-kinds" role="group" aria-label="Which pet">
                    <button type="button" class="console-btn" data-kind="dog">Dog</button>
                    <button type="button" class="console-btn" data-kind="cat">Cat</button>
                    <button type="button" class="console-btn" data-kind="croc">Croc</button>
                </div>
                <h4 class="progress-head-sm" id="pp-colours-title">Colour</h4>
                <div class="pp-colours" role="radiogroup" aria-labelledby="pp-colours-title"></div>
                <h4 class="progress-head-sm" id="pp-breeds-title">Breed</h4>
                <p class="progress-note pp-croc" hidden>Every croc breed looks the same.</p>
                <div class="pp-breeds" role="radiogroup" aria-labelledby="pp-breeds-title"></div>
            </div></div>`;
        const screen = document.querySelector("#progress-window .profile-console-screen");
        screen.insertBefore(page, screen.querySelector(".console-screen-shadow"));
        if (window.CustomScrollbar) window.CustomScrollbar.attach($(".pp-scroll"));
        $("[data-pp=back]").addEventListener("click", () => closePicker());
        page.addEventListener("submit", e => { e.preventDefault(); submit(); });
        $("#pp-name").addEventListener("input", () => say(""));
        page.querySelectorAll("[data-kind]").forEach(b => b.addEventListener("click", () => {
            if (b.dataset.kind === form.pet) return;
            form.pet = b.dataset.kind;
            fill();
        }));
        // Escape goes back to the profile, not out of the window.
        if (window.EscapeLayers) window.EscapeLayers.register({ elements: () => (page.hidden ? [] : [page]), close: () => closePicker() });
    }
    const say = text => { $(".pp-status").textContent = text; };

    // `index` one of your own pets to change, or null to add one.
    function openPicker(index) {
        const d = home.own();
        if (!d) return;
        const was = index === null ? null : d.pets[index];
        if (!page) build();
        const screen = page.parentElement, scroller = document.getElementById("profile-screen-scroll");
        scrolledTo = scroller ? scroller.scrollTop : 0;
        form = { index, pet: was ? was.pet : "dog", each: {}, was };
        $("#pp-title").textContent = was ? "Change " + was.name : "Add a pet";
        $(".pp-go").textContent = was ? "Save" : "Add to profile";
        $("#pp-name").value = was ? was.name : "";
        $(".pp-what").textContent = "";
        $(".pp-body").hidden = true;
        $(".pp-go").disabled = true;
        say("Loading…");
        page.hidden = false;
        screen.classList.add("is-picking");
        $(".pp-scroll").scrollTop = 0;
        const mine = form;
        art().then(A => {
            if (form !== mine) return;
            if (!page.dataset.ready) wire(A);
            for (const id in A.PETS) form.each[id] = { breed: A.PETS[id].start[0], colour: A.PETS[id].start[1] };
            if (was) form.each[was.pet] = { breed: was.breed, colour: Math.max(0, A.PETS[was.pet].colours.findIndex(c => c.hex === was.colour)) };
            $(".pp-body").hidden = false;
            $(".pp-go").disabled = false;
            say("");
            fill();
        }).catch(e => {
            console.warn("The pets could not be loaded", e);
            if (form === mine) say("The pets couldn't be loaded just now. Go back and try again.");
        });
        // A touch screen keeps its keyboard down until the name is tapped.
        const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
        (coarse ? $("[data-pp=back]") : $("#pp-name")).focus({ preventScroll: true });
    }

    function wire(A) {
        page.dataset.ready = "1";
        A.radios($(".pp-colours"), i => { form.each[form.pet].colour = i; show(true); });
        A.radios($(".pp-breeds"), i => { form.each[form.pet].breed = i; show(false); });
    }

    // A different animal: its own colours and breeds.
    function fill() {
        const A = window.HabboPetArt, id = form.pet, colours = $(".pp-colours"), breeds = $(".pp-breeds");
        page.querySelectorAll("[data-kind]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.kind === id)));
        page.dataset.showing = id;
        $(".pp-croc").hidden = id !== "croc";
        colours.textContent = "";
        A.PETS[id].colours.forEach((c, i) => {
            const b = A.radio("pp-swatch", i, c.name);
            b.style.setProperty("--swatch", "#" + c.hex);
            colours.appendChild(b);
        });
        breeds.textContent = "";
        A.DATA.breeds[id].forEach((name, i) => {
            const b = A.radio("pp-breed", i);
            if (id !== "croc") b.appendChild(document.createElement("canvas"));
            const s = document.createElement("span");
            s.textContent = name;
            b.appendChild(s);
            breeds.appendChild(b);
        });
        show(true);
    }

    function show(repaint) {
        const A = window.HabboPetArt, id = form.pet, mine = form.each[id], c = A.PETS[id].colours[mine.colour];
        A.mark($(".pp-colours"), mine.colour);
        A.mark($(".pp-breeds"), mine.breed);
        const cv = $(".pp-stage canvas"), what = c.name + " " + A.DATA.breeds[id][mine.breed];
        draw(A, cv, id, mine.breed, c.hex);
        cv.setAttribute("aria-label", what);
        $(".pp-what").textContent = what;
        if (repaint && id !== "croc") page.querySelectorAll(".pp-breed canvas").forEach((t, i) => A.thumb(t, id, i, c.hex));
    }

    async function submit() {
        const A = window.HabboPetArt, d = home.own(), go = $(".pp-go");
        if (!A || !d || !form || busy || go.disabled) return;
        const name = $("#pp-name").value.replace(/\s+/g, " ").trim();
        if (!name) { say("Give your pet a name."); $("#pp-name").focus(); return; }
        /* The pet being changed is found again by what it was: the list can
           have moved since this opened (26 Dec 2026, the bug scan). */
        const id = form.pet, mine = form.each[id], was = JSON.stringify(form.was);
        const at = form.index === null ? d.pets.length
            : JSON.stringify(d.pets[form.index]) === was ? form.index : d.pets.findIndex(p => JSON.stringify(p) === was);
        if (at < 0) { say("That pet has been changed or removed somewhere else. Go back to see the latest list."); return; }
        const pets = d.pets.slice();
        pets[at] = { pet: id, breed: mine.breed, colour: A.PETS[id].colours[mine.colour].hex, name };
        const mineForm = form, had = document.activeElement;
        busy = true;
        go.disabled = true;
        say("Saving…");
        try {
            await save(pets);
            busy = false;
            go.disabled = false;
            if (form !== mineForm) return;     // gone back, or the window shut, while it saved
            picked = null;
            closePicker("card-" + at);
        } catch (e) {
            busy = false;
            go.disabled = false;
            if (form !== mineForm) return;
            say(e.moved ? `${e.message} Press ${go.textContent} again to save it.` : e.message);
            if (had && had.isConnected && page.contains(had)) had.focus({ preventScroll: true });
        }
    }

    // Back to the profile, at the button that opened this or the one named.
    function closePicker(act) {
        if (!page || page.hidden) return;
        const from = form && form.index !== null ? "change" : "add";
        shut();
        home.redraw();
        const scroller = document.getElementById("profile-screen-scroll");
        if (scroller) scroller.scrollTop = scrolledTo;
        focusAct(typeof act === "string" ? act : from);
    }
    function shut() {
        if (page && !page.hidden) {
            page.hidden = true;
            page.parentElement.classList.remove("is-picking");
        }
        form = null;
    }

    window.ProfilePets = {
        connect(lent) { home = { ...home, ...lent }; },
        html, paint, press,
        // Another profile is being shown, or the window has shut.
        leave() { picked = null; asking = false; note = ""; shut(); }
    };
})();
