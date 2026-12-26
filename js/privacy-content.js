/* The privacy policy text, in one place.

   It renders in three separate spots: the homepage console modal's Privacy
   page (js/console.js), the landing page's own privacy modal
   (js/welcome.js), and the formal page at /privacy (privacy.html), which is
   the one with an address of its own: linkable, printable, and readable
   without a 204px porthole. The landing page needs its own copy of the view
   because home.html is off-limits to regular visitors during Coming Soon/
   Maintenance (the gate in home.html's <head> bounces them straight back to
   index.html), so a footer link pointing at home.html#privacy simply
   dead-ends for exactly the visitors who can only ever see the landing page.

   Two renderers, one source: edit the wording here and both update.

   SHORT POINTS SINCE 30 OCT 2026 (the owner's: "rework our privacy policy so
   it's more readable, make it so its shorter and easy to read bullet points
   ... make it so it looks like it was written by a human, so for example
   dont use any emdashes"). Each section is a heading and a few points. Keep
   it that way when something is added:

     - one fact per point, in plain words, as you'd say it to somebody;
     - no em dashes or en dashes, and no " - " asides either: a full stop,
       a comma or brackets instead;
     - straight quotes and apostrophes only. Volter Goldfish, which the
       console sets this in, draws the curly ones (and the bullet character)
       as pictures, which is why the bullets are drawn by CSS;
     - British spelling, as everywhere else: authorised, honour.

   Each point still has to be TRUE of the code. The notes beside a section
   say which files decide what it promises: change one, change both. */
const PRIVACY_SECTIONS = [
    /* 3 Dec 2026, the owner's: check the whole policy "is up to date, sounds like it's written by a human, and is extremely
       clear to read". Rewritten shorter throughout; the advent calendar taken out (it never went ahead); Fallin' Furni rounds
       kept 60 days, not 180; Hallway Visitor numbers never reused; the click log given a switch of its own. */
    /* 4 Dec 2026, the owner's "add them" from the bug scan: the Style pick and Vice City cash on the account; the Hallway's
       guest progress, Habbo look and carried find, Vice City, Atlas and prize wheel settings in the browser; and the sign-in
       cookie's extra week (_player.js LAPSE_GRACE). */
    /* 26 Dec 2026, the owner's: unlisted pages are never named in this policy. */
    {
        heading: "The short version.",
        points: [
            "We don't sell or share your data, and there are no adverts.",
            "You don't need an account to read the archive or play the games. Signing in with Discord is optional.",
            "We log which parts of the site get clicked, only so we can make it better. It isn't linked to you, and you can turn it off (see \"Counting visits and clicks\").",
            "Nothing here follows you onto other websites.",
            "We don't send emails, and we don't build profiles of you for adverts or marketing.",
            "If you have an account, or played as a guest, ask through the Contact Us form and we'll delete what's linked to it."
        ]
    },
    /* discord-auth.js, _originsbot.js, player-nick.js, players-admin.js. */
    {
        heading: "Signing in with Discord.",
        points: [
            "Signing in lets you send pictures through Add Maze Info, appear on the leaderboards under your own nickname and have a profile. The daily games, Pura Panic and the Hallway can all be played as a guest instead.",
            "We only ask Discord for your basic profile: your user ID, username, display name and avatar. We can't see your email, servers or friends.",
            "We keep those details, and the dates you first and last signed in.",
            "Discord gives us a token to read your profile. We use it once and throw it away, so we can't do anything on Discord as you.",
            "When you sign in, and about once a week until we find one, we ask OriginsBot whether you've linked a Habbo Origins account. We only send it your Discord ID. If you have, we keep that Habbo name and hotel, and it becomes your nickname here, locked so it matches the hotel.",
            "If that Habbo name can't be used, or is too close to another player's nickname, nobody loses their name. The admins sort it out by hand.",
            "We keep a scrambled code for the network you last used. It isn't your IP address and can't be turned back into one. It lets the admins block a network that's being used to abuse the site."
        ]
    },
    {
        heading: "Your nickname.",
        points: [
            "You can choose a nickname, and it's shown instead of your Discord name everywhere on the site. You can change or remove it on the console's Profile page.",
            "We keep your last ten nickname changes, when each was made and who made it, and how many times you changed it that day.",
            "Nicknames go through a word filter. The admins can ask you to pick another, change or remove it, or lock it. If they ask you to pick another, the games stay closed to you until you do.",
            "If the admins turn a nickname down, we keep a simplified copy (up to ten) so the same name can't just be picked again.",
            "Anything an admin does to your nickname or motto goes in the admin log for 90 days, under your Discord ID."
        ]
    },
    {
        heading: "What your account keeps.",
        points: [
            "Mazes you've marked as completed or saved for later, and your daily game progress and scores, so they follow you between devices.",
            "Your favourite maze, featured badge, the Habbo pets you've added, whether your profile is hidden, and when the site first showed you your profile.",
            "Which console notifications you've read or deleted.",
            "Your Style pick, and in the Vice City style your street cash and pay slips, so they follow you between devices.",
            "If you're asked to test Fallin' Furni before it opens, a note that you're a tester, with who added you and when. Nobody else sees it.",
            "If a Habbo with your nickname is suggested as yours, its name and hotel. And so they aren't suggested again, up to ten Habbos that were unlinked from you or that you said aren't yours.",
            "The admins can see a list of everyone who has signed in: Discord name, ID and avatar, sign-in dates, nickname history, how much each person has played and sent, and whether they're blocked. That list is never public."
        ]
    },
    /* profiles.js decides what a profile shows and who is found by search. */
    {
        heading: "What other people can see.",
        points: [
            "Leaderboards show your nickname, your scores and the head of your linked Habbo (or a plain circle). The daily games also show your result grid, which gives nothing about the maze away. Signed in without a nickname, you're not on the boards. Guests are shown by their Guest Rat number.",
            "When you finish a daily game with a nickname, your nickname, result grid and score are posted in the Maze Rats Discord, and the day's top scores are posted there too. Guests are never posted. Those posts stay if you delete your account, so ask us if you want them removed.",
            "Your Discord avatar, username and ID are never shown anywhere. Each leaderboard row has a scrambled stand-in for your account, so the page can find your own row.",
            "Your profile stays hidden until the site has shown you what a profile is, or you choose to show it. After that, anyone can find it by your nickname or your linked Habbo. Until then, searching for your Habbo only shows the Habbo, the month you joined and that your profile isn't active yet.",
            "A profile shows your name, the month you joined, the mazes you've completed and what they add up to, your badges, favourite maze, featured badge and any Habbo pets you've added, daily game streaks and points, your best Fallin' Furni run and Pura Panic game, and how many of your Add Maze Info sends were accepted.",
            "With a Habbo linked, it also shows that Habbo's name, avatar, motto and whether it's online, just as Habbo does. With no Habbo linked, a Habbo with exactly your nickname is shown marked \"Not verified\" (never whether it's online). You can prove it's yours with a code in your motto, or tell us it isn't you.",
            "The Contributor, Maze Owner and Event Host badges are worked out from your Habbo name, and checked again at most every half hour.",
            "A motto with a filtered word in it isn't shown. We keep a note so an admin can approve it or keep it hidden.",
            "You can hide your profile at any time. Your To do list is only ever shown to you."
        ]
    },
    /* ff-runs.js (KEEP_DAYS) and ff-scores.js. */
    {
        heading: "Playing Fallin' Furni.",
        points: [
            "Fallin' Furni isn't open yet. This is what it keeps for testers now, and for everyone once it opens.",
            "For each round we save a short record, just facts and figures (not a video or recording): the levels played, how long each took, the seats taken, how it ended, the points, your window size and whether you used a touchscreen. We use it to tune the game.",
            "Signed in, the record has your Discord name and ID. If you typed a Habbo name to play as, it has that name and hotel too. We don't check that name and never show it.",
            "Each round also keeps the IP address it was played from, signed in or not, so we can spot one connection playing on several accounts. So a round played signed out isn't anonymous.",
            "Only the admins see these records, and they're deleted after 60 days.",
            "Your best run is kept while you have no nickname, but it isn't shown on the boards until you choose one."
        ]
    },
    /* pura-scores.js (GUESTS, THE GAME LOG, CONTINUING) and js/pura-panic.js. */
    {
        heading: "Playing Pura Panic.",
        points: [
            "For each finished game we save a short record so we can tune it: score, rows, level, pieces, how long it lasted, how it ended, the clears and chains, and whether it was continued. We also note whether you were on a touchscreen, had the lights off or muted the music.",
            "A game in progress is saved each time it reaches a new level, so one cut short by a closed tab still counts. We also note each press of Play, to see how many games go unfinished.",
            "Signed in, a record has your Discord ID and the name you go by here. Signed out, it has your proved Habbo or your Guest Rat number.",
            "No IP address is kept. Only the admins see the records, and they're deleted after 180 days.",
            "The leaderboard keeps each player's best game until they delete their account or ask us to remove it.",
            "If the admins take a score off the leaderboard because it looks wrong, they keep a copy with the name on it, so it can be put back. Only the admins see it. It has no end date, but it goes if you delete your account or ask us to remove it.",
            "Signed out, you can play as your Habbo. We check with Habbo Origins that it exists, and you prove it's yours with a short code in your motto. We only keep a scrambled copy of the code, and delete it within the hour. Or you can play as a numbered Guest Rat.",
            "Your browser keeps a token so you can play as that Habbo or Guest Rat again. \"Not you?\" on the first screen makes it forget them.",
            "To stop a score counting twice, we keep a short note of each game sent (for four hours) and each game continued (for just over a day). For just over a day we also keep a scrambled code for the name each game was saved under, so it can't be saved under another."
        ]
    },
    /* _guest.js, daily-guest.js. */
    {
        heading: "Playing the daily games as a guest.",
        points: [
            "You don't have to sign in. Choose \"Play as a guest\" and you get a Guest Rat number, the same one in Pura Panic and the daily games. The leaderboards show you by that number.",
            "Your browser keeps the number in a cookie (for up to 400 days) and in its storage. It's only used to know which Guest Rat you are.",
            "Each day you play is kept like any other player's: your picks, when you made them, your score and your result grid, under your Guest Rat number. No name, account or IP address goes with it.",
            "Your streak and totals are only kept in your browser. They don't follow you to another device, and clearing your browser's data loses them and your number.",
            "If you sign in, the days you played as a guest move to your account, as long as it hasn't played the daily games before. Otherwise they stay with your Guest Rat number.",
            "To stop one network making endless guests, we count new Guest Rats by the scrambled network code (see \"Signing in with Discord\"). That count is deleted after two days.",
            "Scores stay on the leaderboards until you ask us to remove them. Tell us your Guest Rat number."
        ]
    },
    /* hallway-lost.js (VISITOR_IDLE_DAYS 60 for found lists, Visitor numbers never reused, open searches 2 days),
       _hallway-search-log.js (365 days), hallway-progress.js and hallway-look.js (with the account),
       player-forget.js (all of it, on deleting an account). */
    {
        heading: "The Hallway and Lost Property.",
        points: [
            "You can walk the Hallway signed in or as a Visitor. A Visitor gets a number, kept in your browser, so Lost Property and the weekly board know you next time.",
            "A Visitor number is only ever yours. It's never handed to anyone else, so your points stay on the board under it.",
            "What a Visitor has found is deleted once they haven't played for 60 days. Their points stay on the board.",
            "Signed in, your Hallway progress stays with your account: what you've found, keys, hunts and your Lost Property record (things brought back, points, your best and coins). So does the Habbo look you walk as.",
            "Lost Property keeps a note of each search, so we can see which hiding spots are too hard or too easy: your name or Visitor number, what you were sent for and where, when you asked for a clue or a swap, and how it ended. Only the admins see it, and each note is deleted after a year.",
            "A search in progress is deleted after two days at most.",
            "No IP address is kept with any of it. Deleting your account removes all of it."
        ]
    },
    /* contact.js, dead-end-leads.js, event-entries.js, event-albums.js and album-sweep.js. */
    {
        heading: "Messages and submissions.",
        points: [
            "Contact Us keeps your message, Habbo name and, if you give one, a Discord handle. If you're signed in it uses your Discord name, username and ID instead.",
            "Add Maze Info keeps what you write, which maze or event it's about, a Habbo name if you give one and, if you're signed in, your Discord name, username and ID. You need to be signed in to send pictures. Accepted pictures go into the archive, and rejected ones are deleted straight away.",
            "Event Submission keeps your Habbo name, your picture, which event it's for and, if you're signed in, your Discord details. Only the admins judging the event see the picture.",
            "Some events take a submission of several pictures instead. That gets a link, and anyone who has the link can see the pictures and your Habbo name. We remove details like where a photo was taken. The pictures are deleted 60 days after the event, or sooner if you ask us.",
            "When a prize draw winner is announced in an article, the wheel shown there has the Habbo names of everyone whose entry was approved, so anyone can watch it spin. It stays in the article after the event.",
            "All three keep the IP address they were sent from, only to deal with spam and abuse. It's removed after 30 days. Event entries also keep a scrambled code for two days, to count how many have been sent.",
            "Messages and submissions are kept until an admin deletes them. Ask and we'll delete yours. If a submission of yours is accepted, your name may go on the Contributors list."
        ]
    },
    /* track.js and presence-live.js, and the switch below them (localStorage mazerats_no_clicklog, 3 Dec 2026). */
    {
        heading: "Counting visits and clicks.",
        toggle: "clicklog",
        points: [
            "Umami counts visits to the site in total, without knowing who anyone is, and stores nothing in your browser. Archive searches are part of the page address, so Umami sees what was searched for, but not who searched.",
            "We also log which parts of the site get clicked, like which mazes are opened and which games are played. We only use this to see what people use, so we can make the site better.",
            "No IP address, account or name goes with those clicks. Your browser holds a random code until you close the tab, so we can tell which clicks were one visit. The logs are deleted after 60 days.",
            "While a page is open, it also checks in with a random code (never stored in your browser), so we can see how many people are on the site right now. That's about once a minute while you're looking, less often in the background, and it stops after half an hour in the background. Each code is deleted a few minutes after its last check-in.",
            "Because the clicks aren't linked to anyone, we can't find or delete one person's. You can stop them being logged with the switch below.",
            "If your browser sends Do Not Track or Global Privacy Control, none of this happens anyway. Bots and search engines aren't counted either."
        ]
    },
    /* error-report.js and site-errors.js, lost.js (404s), the maintenance check-in, _ratelimit.js, auth.js. */
    {
        heading: "Keeping the site running.",
        points: [
            "If something breaks in your browser, it sends us an error report: what went wrong, the page (with anything you typed taken out), your browser and device type, window size, the country you're in and the last few buttons pressed. The same goes for a link to a page that doesn't exist, so we can fix it. No IP address, account or name goes with it.",
            "A report is deleted once that error hasn't happened for 90 days. Reports aren't sent if your browser sends Global Privacy Control.",
            "When the site is about to go down for maintenance, an open page checks in every few seconds until it's moved to the landing page, so we know when everyone has left. This happens whatever your settings, only for those last couple of minutes, and only uses the same kind of random code.",
            "To stop anyone flooding the site, we count each connection's requests using a scrambled code that changes every day. A few Pura Panic steps (motto codes, new Guest Rat numbers, starting a game) are counted by the network code instead. The counts are deleted within a couple of hours.",
            "Sign-in attempts on the admin panel are logged for 90 days with the IP address, browser and name typed (scrambled if it isn't an admin's name). Admins who sign in get a cookie for 180 days, so other people's wrong guesses can't lock them out."
        ]
    },
    /* Everything in localStorage, sessionStorage and cookies.
       TO ADD WHEN SCOUT'S TRAIL GOES LIVE (26 Oct 2026): a point saying it
       keeps the furthest zone and rubies found (mazerats_ratrace_progress),
       best scores (mazerats_ratrace_best2), lights (mazerats_ratrace_dark)
       and music (mazerats_ratrace_music), all on the device alone. */
    {
        heading: "What's stored in your browser.",
        points: [
            "Your colour scheme and style, a copy of the site's colours, whether the site was last seen open, seasonal decoration settings, the last day you were shown the Christmas pop-up, and how far your clock is from ours (so the daily games agree on the day).",
            "Mazes you've completed or saved (only on your device unless you sign in), and which notifications you've seen.",
            "Daily game progress, marked with a scrambled stand-in for your account, never your Discord ID.",
            "Fallin' Furni: your room, your avatar, any Habbo name you typed and that Habbo's look, your window and sound settings, and a finished round waiting to be saved, while you sign in or if the leaderboard couldn't be reached (until that's done or you close the tab).",
            "Pura Panic: your lights and music settings, your proved Habbo or Guest Rat and its token, a game you left part-way (for up to a day, or until you sign out) and a finished game waiting to be saved, if you were signed out or the leaderboard couldn't be reached (for up to three hours).",
            "The Halloween bat game's best score, which never leaves your device.",
            "The Hallway: your Visitor number and its token; as a Visitor, what you've found, your Lost Property record and your hunts; the Habbo name you typed and its look; anything you're carrying to the Lost Property desk; your sound, camera and time-of-day settings; and a Lost Property search you're in the middle of (for this tab only).",
            "The Vice City style's cash, radio and phone messages, the Atlas's secrets you've found, the prize wheel's sound settings, and a count of error reports sent.",
            "Whether you've turned off click logging, and the random code for this visit's clicks (gone when you close the tab).",
            "Which event you last sent an entry for without signing in, and when, so we can warn you before you send another. It's cleared when you next open the form for a different event, or more than 60 days later.",
            "While the tab is open: links to the last ten submissions you've sent from it and, if you were signed in, your Discord ID beside them. If you sign in part-way through a form, the Habbo name on your entry, or what you'd typed into Add Maze Info, until you're back.",
            "An offline copy: once you've used the archive, your browser keeps its pages, scripts, styles, the public maze and event lists, and the pictures you've seen, so it still opens with no connection. Nothing about your account goes in it.",
            "Some pages also keep what you've typed or picked on your own device, and count how often things are used, without your name or IP address.",
            "If a site-wide block applies to you, when it ends and why.",
            "Cookies: one for ten minutes while you approve Discord sign-in, then a sign-in cookie that lasts 30 days (kept a week longer so we can tell you it ran out), which the page's scripts can't read. Playing the daily games as a guest sets one for up to 400 days, which they can't read either. Admins also have a sign-in token and their own panel settings.",
            "None of it follows you to other websites, and clearing your browser's data removes all of it."
        ]
    },
    {
        heading: "Who else handles your data.",
        points: [
            "Netlify hosts the site and stores its pictures. MongoDB Atlas is our database.",
            "Resend emails us a copy of each Contact Us and Add Maze Info message, including your Discord details if you were signed in.",
            "Umami counts our visits, and Discord handles signing in (so Discord knows you signed in here).",
            "OriginsBot is only sent your Discord ID. Habbo Origins is only sent Habbo names, to look up profiles, check motto codes and run the profile search. Habbo's imaging service is only sent an avatar's look, to draw heads.",
            "Habbos we look up are kept for 90 days after they were last checked, for as long as an account is linked to them, or for good if they're credited in the archive.",
            "Your browser also loads things straight from Habbo (avatars and article pictures), FurniIndex (furni pictures) and Umami. Like any website, they see your IP address and browser."
        ]
    },
    /* _bans.js and discord-auth.js. */
    {
        heading: "Blocks.",
        points: [
            "To deal with abuse, the admins can block a Discord account, an IP address or range, or a network code, for good or for a set time.",
            "A block either stops everything except reading, or closes the whole site apart from this policy.",
            "The site checks blocks each time you use it. A block keeps what it's on, how long it lasts, the reason and which admin made it. Only the admins see the list.",
            "Ended blocks are deleted a week later, and lifted ones straight away. Making, changing or lifting a block goes in the admin log for 90 days."
        ]
    },
    {
        heading: "Deleting your data.",
        points: [
            "You can sign out at any time, or sign out on every device at once. You can also remove our access in Discord's Authorised Apps settings.",
            "To delete your account and everything linked to it (your profile, scores, leaderboard rows, game records, Hallway progress and completed mazes), ask through the Contact Us form.",
            "Played as a guest? Tell us your Guest Rat number, Visitor number or the Habbo you played Pura Panic as, the same way, and we'll remove what's kept under it.",
            "A block stays after your account is deleted. Otherwise anyone blocked could just ask to be forgotten.",
            "Your deletion request stays in the admin log for up to 90 days, under your Discord ID. Contributor credits stay unless you ask us to remove them too."
        ]
    },
    /* Who is answerable for all of the above, and when it last changed. The
       date is here rather than in privacy.html, because the console's copy
       and the landing page's modal show only these sections. */
    {
        heading: "Who runs this site.",
        points: [
            "Maze Rats is run by ChrisYepYep, who is responsible for everything in this policy.",
            "Last updated: 26 December 2026."
        ]
    }
];

function pointList(points, className) {
    const ul = document.createElement("ul");
    ul.className = className;
    points.forEach(text => {
        const li = document.createElement("li");
        li.textContent = text;
        ul.appendChild(li);
    });
    return ul;
}

/* THE CLICK-LOG SWITCH (3 Dec 2026, the owner's: let people turn the click
   log off, worded so it's clear we only log clicks to improve the site). A
   section with toggle: "clicklog" gets it under its points, in all three
   views. It sets localStorage mazerats_no_clicklog, which js/track.js and
   js/presence-live.js read before sending anything. With Do Not Track or
   Global Privacy Control on, those send nothing whatever the switch says,
   so it shows as off and can't be pressed. */
const CLICKLOG_KEY = "mazerats_no_clicklog";
function clickLogBlocked() {
    try { return navigator.globalPrivacyControl === true || navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.msDoNotTrack === "1"; } catch (e) { return false; }
}
function clickLogOn() {
    if (clickLogBlocked()) return false;
    try { return localStorage.getItem(CLICKLOG_KEY) !== "1"; } catch (e) { return true; }
}
function clickLogSwitch(className, buttonClass) {
    const box = document.createElement("div");
    box.className = className;
    const label = document.createElement("span");
    /* (4 Dec 2026, the bug scan): the state is said in this line, and a
       screen reader is told when it changes. The button used to carry
       aria-pressed as well, which with a label that itself flips read out
       "Turn it on, toggle button, pressed" while logging was off. */
    label.setAttribute("aria-live", "polite");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = buttonClass;
    function draw() {
        const on = clickLogOn(), blocked = clickLogBlocked();
        label.textContent = blocked ? "Click logging is off: your browser asks not to be tracked."
            : on ? "Click logging is on." : "Click logging is off.";
        btn.textContent = on ? "Turn it off" : "Turn it on";
        btn.hidden = blocked;
    }
    btn.addEventListener("click", () => {
        try {
            if (clickLogOn()) localStorage.setItem(CLICKLOG_KEY, "1");
            else localStorage.removeItem(CLICKLOG_KEY);
        } catch (e) { /* storage refused: nothing is kept, so nothing changes */ }
        draw();
    });
    // another tab, or another of the three views on this page, flipped it
    window.addEventListener("storage", e => { if (e.key === CLICKLOG_KEY || e.key === null) draw(); });
    box.appendChild(label);
    box.appendChild(btn);
    draw();
    return box;
}

/* Fills a container with the policy for the two console-styled views: each
   section's heading as a .console-blurb, its points as a list, and a
   .console-hashline rule between sections (not after the last). Built from
   DOM nodes rather than an innerHTML string so the copy above never has to
   be HTML-escaped by hand. */
function renderPrivacySections(container) {
    if (!container) return;
    container.innerHTML = "";
    PRIVACY_SECTIONS.forEach((section, i) => {
        if (i > 0) {
            const rule = document.createElement("div");
            rule.className = "console-hashline";
            rule.setAttribute("aria-hidden", "true");
            container.appendChild(rule);
        }
        const p = document.createElement("p");
        p.className = "console-blurb console-privacy-head";
        const strong = document.createElement("strong");
        strong.textContent = section.heading;
        p.appendChild(strong);
        container.appendChild(p);
        container.appendChild(pointList(section.points, "console-privacy-list"));
        if (section.toggle === "clicklog") container.appendChild(clickLogSwitch("privacy-switch privacy-switch-console", "btn-enter-mini"));
    });
}

/* The same policy as an ordinary document, for privacy.html: real headings
   that a screen reader, a search engine and a print stylesheet can all
   navigate by. The wording is shared, so the pages cannot drift apart. */
function renderPrivacyDocument(container) {
    if (!container) return;
    container.innerHTML = "";
    PRIVACY_SECTIONS.forEach(section => {
        const sec = document.createElement("section");
        sec.className = "legal-section";

        const h = document.createElement("h2");
        // The stored headings end in a full stop, which reads correctly as a
        // lead-in in the console and wrongly as a heading of its own.
        h.textContent = section.heading.replace(/\.\s*$/, "");
        sec.appendChild(h);
        sec.appendChild(pointList(section.points, "legal-list"));
        if (section.toggle === "clicklog") sec.appendChild(clickLogSwitch("privacy-switch privacy-switch-doc", "btn-enter-mini"));

        container.appendChild(sec);
    });
}

/* 20 Nov 2026, the scan: privacy.html filled the policy from a script at the
   end of the body, after the first paint, so the footer and the sections
   under it jumped (a layout shift of 0.2 on every desktop load). That page
   now loads this file straight after its empty #legal-body with
   data-render="legal-body", and the policy is drawn before anything below
   it exists. The console and the landing page load it without the
   attribute and render it themselves, as before. */
(function () {
    const s = document.currentScript;
    const id = s && s.getAttribute("data-render");
    if (id) renderPrivacyDocument(document.getElementById(id));
})();
