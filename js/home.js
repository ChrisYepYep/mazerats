/* Drives the homepage (home.html) — the only browsing page on the site.
   The top row (Mazes / Events) picks which category is being browsed; the
   sub row beneath it always shows exactly 3 filter buttons, but which 3
   depends on the active top button — Open/Archived/Collab under Mazes,
   Upcoming/Past/Archive under Events (see SUB_OPTIONS). The "Featured
   Mazes" button (#featured-mazes-btn) lives inside its own .featured-frame
   below that, which opens beneath it to show the featured pick instead —
   hiding the search/sort row and minimizing .chrome-frame out of the way
   while it's active (see setFeaturedPanelState) — and stays open until a
   sub-nav filter or a top-nav category is clicked, both of which drop back
   to normal browsing (see showFeatured below). Clicking a row opens the
   full detail modal, with its own gallery viewer and lightbox. */
document.addEventListener("DOMContentLoaded", () => {
    const grid = document.getElementById("featured-grid");
    const introEl = document.getElementById("featured-intro");
    const searchWrap = document.getElementById("search-wrap");
    const searchInput = document.getElementById("room-search");
    const sortSelect = document.getElementById("room-sort");
    // Events have no difficulty field (see normalize()) — hidden while
    // viewing Events, see updateChrome().
    const difficultySortOptions = sortSelect.querySelectorAll('option[value^="difficulty"]');
    /* The two sort options whose wording depends on what is being browsed.
       The markup carries the maze wording, which is the right default — the
       archive opens on Mazes — and updateChrome swaps them for the events
       one. Held as a table rather than as two lookups so the pairs sit
       beside each other and cannot drift apart. */
    const sortLabelOptions = [
        { opt: sortSelect.querySelector('option[value="name"]'), maze: "Sort by: Maze name", event: "Sort by: Event name" },
        { opt: sortSelect.querySelector('option[value="owner"]'), maze: "Sort by: Maze owner", event: "Sort by: Event host" }
    ].filter(o => o.opt);
    const emptyEl = document.getElementById("featured-empty");
    const topNavBtns = document.querySelectorAll("#top-nav .chrome-nav-btn");
    const subNavEl = document.getElementById("sub-nav");
    const subNavBtns = document.querySelectorAll("#sub-nav .chrome-nav-btn");
    const eventsArchiveNote = document.getElementById("events-archive-note");
    // "Sorted by …" on the line over the list (see updateSortChip).
    const sortChip = document.getElementById("sort-chip");
    const featuredMazesBtn = document.getElementById("featured-mazes-btn");
    const whatsNewBtn = document.getElementById("whats-new-btn");
    const timelineBtn = document.getElementById("timeline-btn");
    const furniBtn = document.getElementById("furni-btn");
    // The opening view's own pieces (30 Oct 2026): see renderOpening.
    const browseWindow = document.getElementById("browse-window");
    const openingInput = document.getElementById("opening-search-input");
    const openingDice = document.getElementById("opening-dice");
    const archiveHomeBtn = document.getElementById("archive-home-btn");
    const featuredRefreshBtn = document.getElementById("featured-refresh-btn");
    const featuredFrame = document.getElementById("featured-frame");
    const featuredFrameBody = document.getElementById("featured-frame-body");
    const featuredFrameList = document.getElementById("featured-frame-list");
    const featuredFrameEmpty = document.getElementById("featured-frame-empty");
    const chromeFrameMinimizeToggle = document.getElementById("chrome-frame-minimize-toggle");
    const chromeFrameMinimizeArrow = chromeFrameMinimizeToggle.querySelector(".chrome-frame-minimize-arrow");
    const browseChromeFrame = chromeFrameMinimizeToggle.closest(".chrome-frame");
    // The list's own body, made inert while it is slid away — see
    // setFeaturedPanelState.
    const browseChromeBody = browseChromeFrame.querySelector(".chrome-body");

    const SUB_OPTIONS = {
        mazes: [["open", "OPEN"], ["archived", "ARCHIVED"], ["collab", "COLLAB"]],
        events: [["upcoming", "UPCOMING"], ["past", "PAST"], ["archive", "ARCHIVE"]]
    };

    const modalOverlay = document.getElementById("room-modal");
    const modalCard = modalOverlay.querySelector(".modal");
    const modalThumb = document.getElementById("modal-thumb");
    const modalThumbFrame = document.getElementById("modal-thumb-frame");
    const galleryViewport = document.getElementById("gallery-viewport");
    const modalGalleryImg = document.getElementById("modal-gallery-img");
    const galleryMissingPill = document.getElementById("gallery-missing-pill");
    const galleryPrev = document.getElementById("gallery-prev");
    const galleryNext = document.getElementById("gallery-next");
    const galleryCounter = document.getElementById("gallery-counter");
    const galleryPosition = document.getElementById("gallery-position");
    const galleryBonusTab = document.getElementById("gallery-bonus-tab");
    const galleryStrip = document.getElementById("gallery-strip");
    const photoFrameTemplate = document.getElementById("photo-frame-template");
    const furniStrip = document.getElementById("furni-strip");
    const furniCardTemplate = document.getElementById("furni-card-template");
    const modalName = document.getElementById("modal-name");
    // The window's own titlebar, which now carries the Share and Completed
    // pair as well as the title and the close button.
    const modalTitlebar = modalOverlay.querySelector(".chrome-titlebar");
    const modalCreator = document.getElementById("modal-creator");
    const modalBuilder = document.getElementById("modal-builder");
    const modalMeta = document.getElementById("modal-meta-items");
    const modalDesc = document.getElementById("modal-desc");
    const modalLinksWrap = document.getElementById("modal-links-wrap");
    const modalLinks = document.getElementById("modal-links");
    const modalTags = document.getElementById("modal-tags");
    const modalEcBadge = document.getElementById("modal-ec-badge");
    const modalEcLabel = document.getElementById("modal-ec-label");
    const modalArticle = document.getElementById("modal-article");
    const modalArticleTitle = document.getElementById("modal-article-title");
    const modalArticleMeta = document.getElementById("modal-article-meta");
    const modalArticleBody = document.getElementById("modal-article-body");
    const modalArticleLink = document.getElementById("modal-article-link");
    // The window itself, inside the overlay — what .is-ec is set on.
    const modalEl = modalOverlay.querySelector(".modal");
    /* An event's "Read the article": a chip among the event's own, in the
       article's look (3 Nov 2026, the owner's): the same .tag.tag-filter as the article list's chips, at the right of the
       builder's row. Its title in the tooltip and accessible name. */
    function drawModalArticleLinks(n) {
        // An event's articles, or a maze's (4 Dec 2026, the owner's): the same buttons.
        const list = n && n.id && window.Articles && Articles.loaded()
            ? (n.isEvent ? Articles.forEvent(n.id) : typeof Articles.forMaze === "function" ? Articles.forMaze(n.id) : []) : [];
        modalTags.querySelectorAll("[data-article-link]").forEach(x => x.remove());
        modalTags.insertAdjacentHTML("beforeend", list.map(a => `<a class="tag tag-filter tag-article" href="${escapeHtml(window.RecordAddress.of("article", a))}" data-article-link="${escapeHtml(a.id)}" title="${escapeHtml(a.title || "")}" aria-label="Read the article: ${escapeHtml(a.title || "")}">${list.length > 1 ? `Read: ${escapeHtml(a.title || "")}` : "Read the article"}</a>`).join(""));
    }
    // The articles can land after an event's window opened from its address: its buttons then.
    if (window.Articles) Articles.onLoad(() => {
        if (modalItem && modalOverlay.classList.contains("open")) drawModalArticleLinks(modalItem);
    });
    modalTags.addEventListener("click", e => {
        const a = e.target.closest("[data-article-link]");
        if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !window.Articles) return;
        e.preventDefault();
        closeModal({ fromHistory: true, keepFocus: true, handOff: true });
        Articles.open(a.dataset.articleLink);
    });
    const modalClose = document.getElementById("modal-close");

    const modalViewport = document.getElementById("modal-viewport");
    const modalPrimaryView = document.getElementById("modal-primary-view");
    const oldVersionsPill = document.getElementById("old-versions-pill");
    const oldVersionLayer = document.getElementById("old-version-layer");
    const oldVersionImg = document.getElementById("old-version-img");
    const oldVersionsRail = document.getElementById("old-versions-rail");

    const lightboxOverlay = document.getElementById("image-lightbox");
    const lightboxImg = document.getElementById("lightbox-img");
    const lightboxClose = document.getElementById("lightbox-close");
    const lightboxPrev = document.getElementById("lightbox-prev");
    const lightboxNext = document.getElementById("lightbox-next");
    const lightboxCounter = document.getElementById("lightbox-counter");

    let topView = "mazes"; // "mazes" | "events" — opens on Mazes by default
    let mazesSub = "open"; // "open" | "archived" | "collab"
    let eventsSub = "upcoming"; // "upcoming" | "past" | "archive"
    // Whether the visitor has picked an Events sub-tab themselves. Until they
    // have, the landing tab is chosen for them — see resolvedEventsSub().
    let eventsSubTouched = false;
    let sortBy = "name"; // "date" | "name" | "owner" | "difficulty"
    // Set the moment the visitor picks a sort themselves, after which their
    // choice stands wherever they go and the per-view default below stops
    // having an opinion. Same shape as eventsSubTouched just above.
    let sortTouched = false;
    /* The dropdown told what sortBy says, once, before anything reads it.
       Firefox restores a form's last values when a page is reloaded, so the
       select could come back showing "Maze Owner" while the list underneath
       was sorted by name — and nothing corrected it until the visitor
       happened to change the sort, because updateChrome only writes the
       select when sortBy itself moves. */
    sortSelect.value = sortBy;

    /* On a phone the sort menu shares its row with Timeline and Furni, and
       at the 16px iOS needs (see the search row at the end of style.css)
       "Sort by: Maze Name" is wider than what those two leave it, so it
       showed "Sort by: Maze Nar". There the options drop their "Sort by: "
       — the menu still has its label ("Sort the archive") for a screen
       reader — and get it back on a wider screen.

       Any touch screen too, not only a narrow one: there the menu is 16px
       at every width (same reason), and on a tablet "Sort by: Maze Owner"
       took 189px of a 512px row and left the search box 165px, too narrow
       for its own placeholder. */
    /* Each option keeps its full wording in data-full; updateChrome writes
       the Maze/Event wording through the same function, so the two cannot
       disagree about which to show. */
    const SORT_PREFIX = "Sort by: ";
    const narrowSort = window.matchMedia ? window.matchMedia("(max-width: 640px), (pointer: coarse)") : null;
    function sortOptionText(full) {
        return narrowSort && narrowSort.matches && full.startsWith(SORT_PREFIX) ? full.slice(SORT_PREFIX.length) : full;
    }
    [...sortSelect.options].forEach(o => { o.dataset.full = o.textContent; });
    const fitSortLabels = () => [...sortSelect.options].forEach(o => { o.textContent = sortOptionText(o.dataset.full); });
    fitSortLabels();
    if (narrowSort) {
        if (narrowSort.addEventListener) narrowSort.addEventListener("change", fitSortLabels);
        else if (narrowSort.addListener) narrowSort.addListener(fitSortLabels);
    }
    let query = "";
    // Independent of topView/mazesSub/eventsSub — layers a featured pick
    // over whichever category is active rather than replacing it, so
    // dropping back out (via a sub-nav filter or a top-nav click) returns
    // to exactly where browsing left off.
    let showFeatured = false;
    /* Layers over whichever category is active, exactly as showFeatured
       does, rather than being a fourth tab: what is new is not a kind of
       maze, it is a slice across both kinds. Any top-nav or sub-nav click
       drops back out of it. */
    let showWhatsNew = false;
    /* The archive in order, in the same place and on the same terms. It
       lived on a page of its own at first, which was the wrong home for it:
       the one route to it was a footer link, so the piece that tells the
       archive's story was the piece nobody would find. It belongs in the
       window everything else is read in. */
    let showTimeline = false;
    /* THE ARTICLES LIST (11 Dec 2026, the owner's): every article, newest
       first, as rows in the archive's own frame, a view like the Timeline's
       (the menu's Articles row, /articles). A row opens the article in its
       window (js/articles.js) over the list, as a maze row opens its maze. */
    let showArticles = false;
    /* Browsing the archive by furni rather than by maze. What this leads to
       is furniFilter's listing, which predates it — this is only the way in.
       Cleared by the same top-nav and sub-nav clicks the other two are. */
    let showFurni = false;
    /* THE OPENING VIEW (30 Oct 2026, the owner's). The archive used to open
       on Mazes > Open; now it opens with neither tab picked, the frame
       raised over the foot of the two tabs, and a view of its own in it:
       the spotlight, what is on, what was added, today's games, two
       featured mazes and the ways into the rest (renderOpening). Every
       visit starts here, a link to a maze or event included (it opens over
       this). Picking a tab, a section, What's New, the Timeline or Furni
       leaves it; the tab already showing, pressed again, the window's
       title and the menu's Home row come back to it. */
    let showOpening = true;
    // Brings an open side menu's figures up to date (18 Dec 2026, the bug scan); wireSideMenu sets it.
    let refreshSideMenu = () => {};
    /* THE THREE VIEWS' OWN ADDRESSES (2 Nov 2026, the owner's): /news (What's
       New), /timeline and /furni open the archive on that view, and opening
       one by a click puts its address in the bar (see syncViewAddress).
       Read here, before the first render, as ?q= is below. */
    const VIEW_PATHS = { news: "/news", timeline: "/timeline", furni: "/furni", articles: "/articles" };
    const VIEW_TITLES = { news: "What's New", timeline: "Timeline", furni: "Furni", articles: "Articles" };
    // syncViewAddress's state, up here because a render can run before it.
    let viewAddressLive = false;   // its part of the page has run
    let viewBackPending = false;   // our own step back off a view, in flight
    let viewStepReopened = false;  // that step has just put a waiting window's entry on top
    let viewFromHistory = false;   // a render that Back or Forward asked for
    // Whether the opening view was showing when a view was pushed, so Back
    // off it puts the opening view back rather than the list under it.
    let viewOverOpening = false;
    let lastShowOpening = true;
    // The view an address names: null for the archive's own (/home),
    // undefined for any other (a maze's, a guide's...).
    function viewKeyOfPath(pathname) {
        const p = String(pathname || "").replace(/\/+$/, "") || "/";
        if (p === "/home") return null;
        return Object.keys(VIEW_PATHS).find(k => VIEW_PATHS[k] === p);
    }
    // Kept for hideLoader, which brings the window into view on a phone.
    const viewAtLoad = viewKeyOfPath(location.pathname);
    {
        const atLoad = viewAtLoad;
        if (atLoad) {
            showOpening = false;
            // Refreshed on a view: Back off it is onto /home, which opens on
            // the opening view (22 Dec 2026, the bug scan).
            viewOverOpening = true;
            showWhatsNew = atLoad === "news";
            showTimeline = atLoad === "timeline";
            showArticles = atLoad === "articles";
            showFurni = atLoad === "furni";
        }
    }
    // The furni browser's piece opened in place, by key (see placeFurniExpand).
    let furniExpanded = null;
    /* A search carried in the address (?q=), so a filtered list is a link
       somebody can send. Read once, before the first render; kept in step
       from then on by syncSearchToUrl. */
    try {
        const fromUrl = new URLSearchParams(location.search).get("q");
        if (fromUrl) {
            query = fromUrl.slice(0, 200);
            searchInput.value = query;
        }
    } catch (e) { /* no search in the address, or one that will not parse */ }
    let activeGallery = null;
    // Furni per room image for whatever is open, keyed by image path.
    // Events never have any (see normalize), and this says so out loud so
    // the gallery does not have to infer it from an empty object.
    let activeFurni = null;
    let activeIsEvent = false;
    // Which maze the modal is currently showing, so the furni cards can
    // leave it out of "also in" — see renderFurniAlsoIn.
    let activeRoomId = "";
    let activeIndex = 0;
    let autoAdvanceTimer = null;
    let slideOutgoingEl = null;
    let slideRequestSeq = 0;
    let modalCloseToken = 0;
    // Whatever had focus right before openModal() ran (a row, or the
    // header's event-ticker link) — restored once the modal finishes
    // closing, so a keyboard user lands back where they were instead of
    // focus silently resetting to the top of the page.
    let modalTriggerEl = null;
    let oldVersionsGallery = null;
    // Which older version is showing, or -1 for "the current room image".
    // One number rather than an index plus an open flag: the two could
    // disagree, and this cannot. Declared up here with the rest of the
    // modal's state because restartAutoAdvance reads it, and that runs long
    // before the older-versions block further down.
    let oldVersionShown = -1;
    let ROOMS = [];
    let EVENTS = [];
    let dataLoaded = false;
    /* Whether the loading screen has gone, and whether the archive request
       failed outright. Both only matter to the empty state: what an empty
       grid MEANS depends on which of the three is true, and render() has no
       other way to tell "not here yet" from "not there at all". Declared
       here rather than beside the loader further down, which is built after
       the first render() call and would still be in its temporal dead zone. */
    let loaderGone = false;
    let loadFailed = false;
    /* A dead link's note, waiting for the loading screen to go (see
       tellAddressMissing). Up here for the same temporal-dead-zone reason:
       hideLoader reads it. */
    let pendingMissingNote = null;
    let currentItems = [];

    // An event's status comes from its own start/end dates — see
    // js/event-status.js, which the header ticker and the admin form read
    // from too so all three can't drift apart.
    const eventStatus = EventStatus.derive;
    const isUpcomingTabEvent = EventStatus.isUpcomingish;

    // Written from the shared module rather than left hardcoded in
    // home.html, so the note can never claim a cutoff the code doesn't
    // apply — it follows ARCHIVE_YEARS from 1 to 2 on its own.
    if (eventsArchiveNote) {
        eventsArchiveNote.textContent = EventStatus.noticeText();
    }

    // "Upcoming" is the natural landing tab for Events, but it's a dead end
    // when nothing is scheduled — fall back to Past so the tab opens on
    // something with content in it. Only applies until the visitor picks a
    // sub-tab themselves, and never before the data has loaded, so the row
    // can't briefly show Past and then jump to Upcoming as events arrive.
    function resolvedEventsSub() {
        if (eventsSubTouched || !dataLoaded) return eventsSub;
        return EVENTS.some(isUpcomingTabEvent) ? eventsSub : "past";
    }

    function effectiveView() {
        return topView === "mazes" ? mazesSub : resolvedEventsSub();
    }

    const emptyMessagesNoSearch = {
        featured: "No mazes archived yet.",
        open: "No open mazes archived yet.",
        archived: "No archived mazes yet.",
        collab: "No collab mazes yet.",
        upcoming: "No events scheduled.",
        past: "No past events yet.",
        archive: "No archived events yet."
    };

    /* COLLAB IS ITS OWN FIELD (4 Oct 2026, the owner's). A maze is a collab
       or not (`collab: true`, the Warren's Collab maze box), and open,
       closed or unknown either way, so a collab carries its Open or Closed
       too. It used to be a fourth status, "collab", in place of either;
       mazes still stored that way are collabs whose status is not known
       yet, until an admin edits them and chooses one. These two are the
       only places that know about the old way. */
    function isCollabRoom(r) {
        return !!r && (r.collab === true || r.status === "collab");
    }
    function roomStatus(r) {
        const s = r && r.status;
        return s === "open" || s === "closed" ? s : "unknown";
    }

    function sourceItems(view) {
        // Collab mazes are listed under Collab alone, whatever their status.
        if (view === "featured" || view === "open") return ROOMS.filter(r => !isCollabRoom(r) && roomStatus(r) !== "closed");
        if (view === "archived") return ROOMS.filter(r => !isCollabRoom(r) && roomStatus(r) === "closed");
        if (view === "collab") return ROOMS.filter(isCollabRoom);
        // A live event belongs in Upcoming, not stranded in Past — it's
        // still happening, and this is the tab someone checks to find
        // something to go to. sortItems pins them to the top of it.
        if (view === "upcoming") return EVENTS.filter(isUpcomingTabEvent);
        if (view === "past") return EVENTS.filter(e => eventStatus(e) === "past");
        return EVENTS.filter(e => eventStatus(e) === "archive");
    }

    // Normalizes a room or event into one shared shape so rendering and the
    // modal don't need to branch on what kind of thing they're showing.
    //
    // The raw record rides along on the result, non-enumerable so that no
    // spread, Object.keys or JSON of a normalized record ever sees it, purely
    // so searchHaystack can key its cache on something that outlives one
    // render — see the comment above that function.
    function normalize(item, isEvents) {
        const n = normalizeShape(item, isEvents);
        if (item && typeof item === "object") Object.defineProperty(n, "_raw", { value: item });
        return n;
    }

    /* ---- ONE MALFORMED RECORD MUST NOT TAKE THE ARCHIVE WITH IT.

       Every field below used to be passed straight through and then used as
       whatever type it was supposed to be: tags .map'd, relatedImages
       .filter'd, sortKey and owner .localeCompare'd. A single record saved
       with tags as a string, or a creator as a number, threw inside
       render() — and render() throwing on the load path meant the grid
       never drew AND openFromAddress never ran, so the whole archive went
       blank and every shared link on the site stopped opening. One bad row
       cost all of them.

       So each field is coerced to the type the rest of this file assumes:
       text to a string ("" for anything missing or not text-like), lists to
       an array, the furni map to a plain object. A value of the wrong shape
       reads as absent rather than as an exception. sanitizeRecords applies
       the same rule to the raw records at load, for the handful of places
       (the timeline, the stats, the furni index) that read them directly. */
    function asText(v) {
        if (v == null) return "";
        if (typeof v === "string") return v;
        if (typeof v === "number" || typeof v === "boolean") return String(v);
        return "";
    }
    function asList(v) {
        return Array.isArray(v) ? v : [];
    }
    function asTags(v) {
        return asList(v).filter(t => typeof t === "string" || typeof t === "number").map(String);
    }
    function asMap(v) {
        return v && typeof v === "object" && !Array.isArray(v) ? v : {};
    }
    function asImageRef(v) {
        return v && typeof v === "object" && !Array.isArray(v) ? v : null;
    }

    const RECORD_TEXT_FIELDS = ["id", "slug", "name", "title", "creator", "host", "added", "date", "endDate",
        "createdAt", "updatedAt", "description", "details", "difficulty", "status", "thumb", "linksReferences"];
    const RECORD_LIST_FIELDS = ["gallery", "relatedImages"];

    /* The raw records, made safe in place as they arrive (see the note
       above asText). Anything that is not an object at all is dropped: there
       is nothing in it to show. Only fields holding the WRONG type are
       touched — a missing field stays missing, so nothing downstream that
       asks "is this set?" gets a different answer. */
    function sanitizeRecords(list) {
        if (!Array.isArray(list)) return [];
        return list.filter(r => r && typeof r === "object" && !Array.isArray(r)).map(r => {
            RECORD_TEXT_FIELDS.forEach(k => {
                if (r[k] != null && typeof r[k] !== "string") r[k] = asText(r[k]);
            });
            RECORD_LIST_FIELDS.forEach(k => {
                if (r[k] != null && !Array.isArray(r[k])) r[k] = [];
            });
            if (r.tags != null) r.tags = asTags(r.tags);
            if (r.furni != null) r.furni = asMap(r.furni);
            ["entrance", "finish"].forEach(k => {
                if (r[k] != null && !asImageRef(r[k])) r[k] = null;
            });
            return r;
        });
    }

    function normalizeShape(rawItem, isEvents) {
        // Guarded rather than trusted: see asText above.
        const item = rawItem && typeof rawItem === "object" ? rawItem : {};
        const gallery = asList(item.gallery);
        const entrance = asImageRef(item.entrance);
        const finish = asImageRef(item.finish);
        // A gallery room can be stored as a bare path string rather than
        // { image } (30 Sept 2026); reading .image off it skipped it, so a
        // record whose first room was stored that way got no thumbnail.
        const g0 = gallery[0];
        const firstImage = (entrance && entrance.image) || (typeof g0 === "string" ? g0 : g0 && g0.image) || "";
        if (isEvents) {
            return {
                isEvent: true,
                /* The record's own id, carried through the normalized shape.

                   Everything that has to name one particular maze or event
                   from the outside needs it: the share link (/maze/<id>),
                   the "walked it" tick that remembers which ones you have
                   done, the what's-new list and the timeline. Before this,
                   a normalized record could only be identified by its
                   display name, which is neither stable nor unique. */
                id: asText(item.id),
                // Its address (/event/<slug>), which follows its title. See
                // RecordAddress in js/site.js.
                slug: asText(item.slug),
                name: asText(item.title),
                subtitle: asText(item.host) ? `by ${asText(item.host)}` : "",
                statusKey: eventStatus(item),
                statusLabel: EventStatus.labelFor(item),
                hotel: item.hotel,
                owner: asText(item.host),
                dateFieldLabel: "Date",
                dateValue: item.date,
                endDateValue: item.endDate,
                /* Which EC season this event belongs to, or "" for a
                   regular one — which is also what every event that
                   predates the field reads as, since it simply has none.

                   Whitelisted rather than passed through: this value ends
                   up in a class name (ec-title-s1), and the only two that
                   mean anything are the two the admin page offers. */
                ecSeason: ["s1", "s2"].includes(item.ecSeason) ? item.ecSeason : "",
                /* A Habbo Origins article read in by an admin, standing in
                   for this event's full details. Carried whole: it was
                   sanitised where it was fetched, not here. */
                article: item.article && item.article.body ? item.article : null,
                // Events use the exact same fallback chain (entrance shot,
                // then the first room-by-room gallery image, when no thumb
                // is set) and the same gallery/entrance/finish shape as
                // mazes, so openModal's gallery-building logic already
                // works unmodified for either kind.
                thumb: asText(item.thumb) || asText(firstImage),
                description: asText(item.description),
                details: asText(item.details),
                linksReferences: asText(item.linksReferences),
                tags: asTags(item.tags),
                gallery: Array.isArray(item.gallery) ? gallery : undefined,
                entrance,
                finish,
                // Extra images attached to this maze/event in the admin panel, shown
                // in the floating photo frame off the gallery viewport's photo-wall
                // icons. Normalized here so a missing field is just an empty list.
                relatedImages: asList(item.relatedImages).filter(r => r && r.image),
                // Furni detected in this maze/event's room images by the admin
                // scan, keyed by gallery image — see renderFurniStrip.
                /* Events carry no furni: an event's images are posters
                   and promos rather than rooms, so there is nothing in
                   them worth recording. Left off the normalized shape
                   entirely rather than passed through empty, so nothing
                   downstream has to ask whether this one counts. */
                sortKey: asText(item.date)
            };
        }
        return {
            isEvent: false,
            // See the events branch above for what these are for.
            id: asText(item.id),
            slug: asText(item.slug),
            name: asText(item.name),
            subtitle: asText(item.creator) ? `by ${asText(item.creator)}` : "",
            statusKey: roomStatus(item),
            statusLabel: roomStatus(item) === "open" ? "Open" : roomStatus(item) === "closed" ? "Closed" : "Unknown",
            // Shown as a Collab pill beside the status (see statusPillsHtml).
            collab: isCollabRoom(item),
            hotel: item.hotel,
            owner: asText(item.creator),
            dateFieldLabel: "Opened",
            dateValue: item.added,
            // No dedicated thumbnail? Fall back to the entrance shot, then
            // the first room-by-room gallery image, rather than showing
            // nothing — both are the same kind of image (a single
            // screenshot representing the room), and a maze that skipped
            // the thumbnail/entrance fields but still has a gallery almost
            // always has its first room stand in for one anyway.
            thumb: asText(item.thumb) || asText(firstImage),
            description: asText(item.description),
            details: asText(item.details),
            linksReferences: asText(item.linksReferences),
            tags: asTags(item.tags),
            gallery: Array.isArray(item.gallery) ? gallery : undefined,
            entrance,
            finish,
            // Extra images attached to this maze/event in the admin panel, shown
            // in the floating photo frame off the gallery viewport's photo-wall
            // icons. Normalized here so a missing field is just an empty list.
            relatedImages: asList(item.relatedImages).filter(r => r && r.image),
            // Furni detected in this maze/event's room images by the admin
            // scan, keyed by gallery image — see renderFurniStrip.
            furni: asMap(item.furni),
            difficulty: asText(item.difficulty),
            sortKey: asText(item.added)
        };
    }

    /* Everything a record actually says about itself, as one lower-cased
       string, worked out once per record and kept.

       The search used to read three fields — name, "by <builder>", and the
       tags — which is a search of the archive's LABELS rather than of the
       archive. Everything a maze is actually about lived in prose nobody
       could search: the description, the longer details, and the furni the
       scan found in its rooms. Somebody who remembered a maze had a piano
       in it, or was "the one with the aquarium corridor", had no way to ask.

       So the haystack is the whole record. The furni is the part that earns
       this most — five hundred room images were scanned piece by piece and
       the result was reachable only by opening a maze and reading down a
       strip. Now "bonsai" finds the mazes with a bonsai in them.

       Cached, because matchesQuery runs once per record per keystroke and
       the furni map alone is a few hundred entries: building this string
       fresh each time turned typing into a stutter.

       THE CACHE USED TO LIVE ON THE NORMALIZED RECORD, which did nothing.
       render() normalizes every record afresh on every call — every
       keystroke — so each one arrived with an empty _haystack and the furni
       was flattened again anyway, and an empty result then did it again for
       the other kind in the empty state. So it is keyed on the RAW record now,
       which is the object that actually persists between keystrokes, in a
       WeakMap that is thrown away whole whenever the archive reloads (see
       where ROOMS and EVENTS are assigned) so an edited maze cannot keep an
       old haystack.

       The status label is left out of the cached part and added each time:
       an event's label ("Live", "Upcoming", "Past") moves with the clock
       while its raw record does not, and it is one short string. */
    let haystackCache = new WeakMap();
    function searchHaystack(n) {
        if (n._haystack !== undefined) return n._haystack;
        const raw = n._raw;
        let base = raw ? haystackCache.get(raw) : undefined;
        if (base === undefined) {
            base = staticHaystack(n);
            if (raw) haystackCache.set(raw, base);
        }
        n._haystack = base + " \u0000 " + String(n.statusLabel || "").toLowerCase() + (n.collab ? " collab" : "");
        return n._haystack;
    }

    function staticHaystack(n) {
        const parts = [
            n.name,
            n.subtitle,
            descPlain(n.description),
            descPlain(n.details),
            ...(n.tags || []),
            n.difficulty
        ];
        /* The furni is stored keyed by the gallery image it was found in,
           so the same piece appears once per room it stands in — flattened
           and de-duplicated, or a maze with a dozen rooms of the same tile
           would carry it a dozen times for nothing.

           A scanned image is a record — { items: [...] } — rather than a
           bare list, so that an image which found nothing can still say it
           was scanned; a plain array is what anything added by hand looks
           like. Both shapes are unwrapped exactly as renderFurniStrip
           unwraps them, and hidden pieces are skipped for the same reason
           it skips them: they exist precisely so they do not reach the
           site, and a maze should not be findable by a piece a person
           deliberately took off it. */
        const furni = n.furni && typeof n.furni === "object" ? n.furni : null;
        if (furni) {
            const seen = new Set();
            for (const key of Object.keys(furni)) {
                const record = furni[key];
                // asList, as warmFurniIcons and the strip read it: an `items`
                // that was a number made for...of throw, and this runs for
                // every record on every keystroke.
                const items = Array.isArray(record) ? record : asList(record && record.items);
                for (const piece of items) {
                    if (!piece || piece.hidden) continue;
                    const label = piece.name;
                    if (label && !seen.has(label)) { seen.add(label); parts.push(label); }
                }
            }
        }
        return parts.filter(Boolean).join(" \u0000 ").toLowerCase();
    }

    /* ---------- the search, with filters in it ----------

       The box takes plain words the way it always has, and ALSO a handful
       of named filters, written the way a lot of sites have taught people to
       write them:

           by:ChrisYepYep   tag:illusion   hotel:es   diff:hard
           furni:throne     year:2025      -collab    "aquarium corridor"

       A word with a minus in front excludes; quotes keep a phrase together;
       any of the named filters can be negated too (-tag:collab). Words that
       are not filters still search the whole record, exactly as before.

       The filters live IN THE BOX rather than in a separate row of controls,
       and that is the design rather than a shortcut. Clicking a tag, a
       difficulty, a hotel or a builder's name in a maze's window writes the
       filter into the box (see applyFilterChip), so the thing you clicked is
       visible, editable and deletable in the place you already search — and
       the syntax teaches itself the first time anybody clicks a tag. The
       address carries the box (?q=, see syncSearchToUrl), so a filtered list
       is a link you can send.

       Parsed once per distinct query string, not per record per keystroke. */
    const SEARCH_KEYS = {
        by: "by", builder: "by", host: "by", owner: "by",
        tag: "tag", tags: "tag",
        hotel: "hotel",
        diff: "diff", difficulty: "diff",
        furni: "furni",
        year: "year"
    };

    /* One token of the box: an optional "-", an optional key, then a
       quoted value or a bare word. Inside quotes \" is a quote and \\ a
       backslash (30 Sept 2026): a chip for a tag or builder with a quote
       in its name wrote tag:"say "hi"", which parsed as tag "say " and a
       stray word, so the chip found nothing. filterToken escapes, and
       searchValue undoes it. A lone backslash is kept as typed. Shared by
       parseSearch and withFilter, which must split the box identically;
       each copies it, as a /g pattern carries its position with it. */
    const SEARCH_TOKEN = /(-?)(?:([a-z]+):)?(?:"((?:\\.|[^"\\]|\\)*)"?|(\S+))/gi;
    const searchValue = quoted => quoted.replace(/\\(["\\])/g, "$1");

    let parsedFor = null;
    let parsedSearch = null;

    function parseSearch(raw) {
        if (raw === parsedFor) return parsedSearch;
        const out = { words: [], not: [], keys: [], notKeys: [] };
        const re = new RegExp(SEARCH_TOKEN);
        let m;
        while ((m = re.exec(raw)) !== null) {
            if (!m[0]) { re.lastIndex++; continue; }
            /* A filter still being typed narrows nothing (30 Sept 2026). With
               nothing after the colon the pattern cannot take "by:" as a key,
               so it fell back to reading it as the WORD "by:" — which no
               record contains — and the list emptied the moment the colon
               went in, until a name followed. A lone "-" did the same. The
               `!value` skip below was meant to cover this and never saw it. */
            const bare = /^-?([a-z]+):$/i.exec(m[0]);
            if (m[0] === "-" || (bare && SEARCH_KEYS[bare[1].toLowerCase()])) continue;
            const neg = m[1] === "-";
            const rawKey = m[2] ? m[2].toLowerCase() : "";
            const value = (m[3] !== undefined ? searchValue(m[3]) : m[4] || "").trim().toLowerCase();
            const key = SEARCH_KEYS[rawKey];
            if (rawKey && !key) {
                // "foo:bar" with a key nobody knows is just a word with a
                // colon in it — a maze could be called that.
                const word = `${rawKey}:${value}`;
                (neg ? out.not : out.words).push(word);
                continue;
            }
            if (!value) continue;
            // exact: the value was quoted. See keyMatches' "by" case.
            if (key) (neg ? out.notKeys : out.keys).push({ key, value, exact: m[3] !== undefined });
            else (neg ? out.not : out.words).push(value);
        }
        parsedFor = raw;
        parsedSearch = out;
        return out;
    }

    // Difficulty accepts its label as well as its key: "very hard",
    // "very-hard" and "veryhard" all mean the same thing to somebody typing.
    function diffKey(v) {
        return String(v || "").toLowerCase().replace(/[\s_]+/g, "-");
    }

    // The furni names alone, for furni:. Cached against the raw record the
    // same way the haystack is, and dropped with it when the archive reloads.
    let furniNameCache = new WeakMap();
    function furniNamesOf(n) {
        const raw = n._raw;
        if (raw && furniNameCache.has(raw)) return furniNameCache.get(raw);
        const names = [];
        const furni = n.furni && typeof n.furni === "object" ? n.furni : null;
        if (furni) {
            for (const key of Object.keys(furni)) {
                const record = furni[key];
                // asList: see staticHaystack.
                const items = Array.isArray(record) ? record : asList(record && record.items);
                for (const piece of items) {
                    if (piece && !piece.hidden && piece.name) names.push(String(piece.name).toLowerCase());
                }
            }
        }
        if (raw) furniNameCache.set(raw, names);
        return names;
    }

    function keyMatches(n, { key, value, exact }) {
        switch (key) {
            case "by":
                // Collabs list several builders in one field; any of them counts.
                /* A QUOTED name is matched whole, an unquoted one as a
                   substring. The "More by Star" chip wrote by:Star, which then
                   listed Starlight's mazes too — so a chip now always quotes
                   its builder (see filterToken), and a name somebody types
                   loosely still finds whatever it is part of, as before. */
                return String(n.owner || "").toLowerCase().split(",")
                    .some(b => exact ? b.trim() === value : b.trim().includes(value));
            case "tag":
                // Quoted is whole here too, as for "by": the "Maze" chip
                // listed every "Amazement" and "Furni Maze" as well.
                return asTags(n.tags).some(t => exact ? t.toLowerCase().trim() === value : t.toLowerCase().includes(value));
            case "hotel":
                // One on ALL hotels is on this one too (11 Dec 2026).
                return [value, "all"].includes(String(n.hotel || "").toLowerCase());
            case "diff":
                return diffKey(n.difficulty) === diffKey(value)
                    || diffKey(DIFFICULTY_LABELS[n.difficulty]) === diffKey(value);
            case "furni":
                return furniNamesOf(n).some(name => name.includes(value));
            case "year":
                return String(n.dateValue || "").slice(0, 4) === value;
            default:
                return true;
        }
    }

    function matchesQuery(n) {
        const raw = query.trim();
        if (!raw) return true;
        const s = parseSearch(raw);
        const hay = searchHaystack(n);
        for (const w of s.words) if (!hay.includes(w)) return false;
        for (const w of s.not) if (hay.includes(w)) return false;
        for (const k of s.keys) if (!keyMatches(n, k)) return false;
        for (const k of s.notKeys) if (keyMatches(n, k)) return false;
        return true;
    }

    /* BEST MATCH FIRST (scan 18 Nov evening). A search kept the list's own
       order, A to Z by default, so "lit" put 100% CONFUSED MAZE (a furni
       name) first and The Little Maze far down. Now, for the plain words
       typed: a name with a word starting with each of them, then a name
       containing them, then a builder or host, then the rest (description,
       tags, furni), each group in the list's own order. */
    function searchWords() {
        const raw = query.trim();
        return raw ? parseSearch(raw).words : [];
    }
    function matchTier(n, words) {
        const name = String(n.name || "").toLowerCase();
        const nameWords = name.split(/[^a-z0-9À-￿]+/).filter(Boolean);
        if (words.every(w => nameWords.some(nw => nw.startsWith(w)) || name.startsWith(w))) return 0;
        if (words.every(w => name.includes(w))) return 1;
        const by = String(n.owner || "").toLowerCase();
        if (words.every(w => name.includes(w) || by.includes(w))) return 2;
        return 3;
    }

    /* WHY A ROW MATCHED, when it was the furni (scan 18 Nov evening):
       "throne" listed twenty mazes and nothing on them said why. The pieces
       whose names hold a typed word (or a furni: filter) that the rest of the
       record does not, as the catalogue spells them; two at most. */
    function furniHitNames(n) {
        const raw = query.trim();
        if (!raw) return [];
        const s = parseSearch(raw);
        const rest = [n.name, n.subtitle, n.owner, descPlain(n.description), descPlain(n.details), ...(n.tags || []), n.difficulty]
            .filter(Boolean).join(" ").toLowerCase();
        const terms = s.words.filter(w => !rest.includes(w))
            .concat(s.keys.filter(k => k.key === "furni").map(k => k.value));
        if (!terms.length) return [];
        const furni = n.furni && typeof n.furni === "object" ? n.furni : null;
        if (!furni) return [];
        const found = [];
        for (const key of Object.keys(furni)) {
            const record = furni[key];
            const items = Array.isArray(record) ? record : asList(record && record.items);
            for (const piece of items) {
                if (!piece || piece.hidden || !piece.name) continue;
                const label = String(piece.name);
                const low = label.toLowerCase();
                if (terms.some(t => low.includes(t)) && !found.includes(label)) {
                    found.push(label);
                    if (found.length === 2) return found;
                }
            }
        }
        return found;
    }

    /* A filter token for the box, quoted when the value has a space in it
       ("very hard", a tag like "FURNI MAZE") so it survives being parsed
       back out.

       A builder is ALWAYS quoted, because quoting is what makes "by" match
       the name exactly rather than any name containing it — see keyMatches.
       Only chips come through here, so only a chip's builder is exact. A
       tag is always quoted for the same reason (30 Sept 2026). A quote or
       backslash inside is escaped (see SEARCH_TOKEN), and a value with a
       quote in it is quoted whatever its key, so it reads back whole. */
    function filterToken(key, value) {
        const v = String(value || "").trim();
        return (/[\s"]/.test(v) || key === "by" || key === "tag")
            ? `${key}:"${v.replace(/["\\]/g, "\\$&")}"` : `${key}:${v}`;
    }

    /* The box's text with one filter set: any earlier filter of the SAME kind
       is replaced rather than stacked, because clicking "Hard" after "Easy"
       means "show me hard ones now", not "show me mazes that are both". */
    function withFilter(text, key, value) {
        const kept = [];
        const re = new RegExp(SEARCH_TOKEN);
        let m;
        while ((m = re.exec(text)) !== null) {
            if (!m[0]) { re.lastIndex++; continue; }
            const k = m[2] ? SEARCH_KEYS[m[2].toLowerCase()] : null;
            if (k === key && m[1] !== "-") continue;
            kept.push(m[0]);
        }
        kept.push(filterToken(key, value));
        return kept.join(" ");
    }

    // Order matters here — it's also the ascending "easiest first" sort
    // order used by the Difficulty option in the sort dropdown, and js/
    // admin.js keeps its own copy of the same value/label pairs.
    /* IMPOSSIBLE (5 Oct 2026, the owner's), past Extreme: a maze nobody can
       finish. It cannot be marked completed (isImpossible, below) and is not
       one of the open mazes the totals count. */
    const DIFFICULTY_ORDER = ["easy", "medium", "hard", "very-hard", "extreme", "impossible"];
    const DIFFICULTY_LABELS = {
        easy: "Easy",
        medium: "Medium",
        hard: "Hard",
        "very-hard": "Very Hard",
        extreme: "Extreme",
        impossible: "Impossible"
    };

    // String(), like admin.js's copy: every caller happens to pass a string
    // today, but a number or a null reaching this used to throw rather than
    // escape, and the callers are spread across every render path here.
    function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    /* A stored value that is about to become part of a class name.

       Escaping alone is not enough there: an escaped value cannot break out
       of the attribute, but it can still carry a space and so add classes of
       its own choosing, and a maze's status is written into the class list
       straight from the record. The status and difficulty values the site
       actually uses are all lower-case words and hyphens, so anything else is
       reduced to that rather than rejected — "Very Hard" still styles as
       something, it just cannot smuggle anything in. */
    function cssToken(str) {
        return String(str == null ? "" : str).toLowerCase().replace(/[^a-z0-9-]/g, "");
    }

    /* A stored address that is about to become a link someone clicks.

       Only http and https go through. Escaping keeps a URL inside its
       attribute, but "javascript:..." is a perfectly well-formed attribute
       value and runs when clicked — and every link this is used for comes
       from the database (a maze's Habbo link, an article's source, a furni's
       catalogue page), which is not somewhere a script should be able to
       live. Returns "" for anything else, and every caller hides its link
       when it gets "", so a bad address reads as no address rather than as
       a link that does something unexpected. */
    function safeHttpUrl(str) {
        const raw = String(str == null ? "" : str).trim();
        if (!raw) return "";
        try {
            const url = new URL(raw, location.href);
            return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
        } catch (e) {
            return "";
        }
    }

    /* A description in the guides' text format (30 Sept 2026): /warren now
       has Bold, Italic, Link and list buttons over a maze's or an event's
       descriptions, and js/guide-text.js is what reads them, escaping
       everything first, so nothing typed there reaches the page as markup
       it did not make itself. The room window shows it formatted; a card,
       a timeline note and the search read it with the format taken off, so
       a card stays one plain line.

       GuideText is loaded by home.html after this file, so both fall back
       to the text as it was typed — shown as plain text, never as markup —
       for anything drawn before it arrives. */
    function descPlain(text) {
        const s = String(text == null ? "" : text);
        return typeof GuideText !== "undefined" ? GuideText.plain(s) : s;
    }
    /* The bar's wrapper (js/custom-scrollbar.js) follows its target's display
       on the next frame. A window opened from a link was drawn for a frame
       or more with the photo strip's wrapper still display:none, and then
       jumped 130px as it came in (20 Nov 2026, the scan: a layout shift of
       0.11). Set in the same frame here; the bar's own refresh agrees. */
    function showScrollWrapNow(el) {
        const wrap = el && el.parentElement;
        if (!wrap || !wrap.classList.contains("custom-scrollbar-wrap")) return;
        wrap.style.display = getComputedStyle(el).display === "none" ? "none" : "";
    }

    function showDesc(el, text) {
        const s = String(text == null ? "" : text);
        if (typeof GuideText !== "undefined") el.innerHTML = GuideText.render(s);
        else el.textContent = s;
    }

    // Turns any bare URL in the Links & References text into a real,
    // clickable <a>. Trailing punctuation is peeled off the link itself
    // rather than swallowed into it: plain sentence punctuation (a period, a
    // comma...), and a closing paren specifically when it has no matching
    // "(" earlier in the match — i.e. it's closing surrounding text like
    // "(see url)", not part of the URL's own path.
    /* URLS ARE FOUND IN THE RAW TEXT, AND EVERY PIECE IS ESCAPED ON ITS WAY
       OUT — not the other way round, which is how this used to work.

       It escaped the whole string first and then looked for URLs in the
       result, on the theory that URLs never contain the characters
       escapeHtml touches. The URL does not, but what sits NEXT to it does:
       a link written in quotes, "https://x", was escaped to
       &quot;https://x&quot; and the match ran on through the entity, so the
       link went to https://x&quot and the closing quote vanished into it.
       Apostrophes (&#39;) did the same. Matching the raw text lets the match
       simply stop at a quote or an angle bracket, and nothing reaches the
       page without passing through escapeHtml. */
    function linkifyText(str) {
        const text = String(str == null ? "" : str);
        const re = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
        let out = "";
        let last = 0;
        let m;
        while ((m = re.exec(text)) !== null) {
            out += escapeHtml(text.slice(last, m.index));
            last = m.index + m[0].length;
            out += linkifyOne(m[0]);
        }
        return out + escapeHtml(text.slice(last));
    }

    // One matched URL, raw, as its <a> plus any punctuation peeled off it.
    function linkifyOne(match) {
        let core = match;
        let trailing = "";
        while (core.length) {
            const last = core[core.length - 1];
            if (".,!?;:".includes(last)) {
                trailing = last + trailing;
                core = core.slice(0, -1);
                continue;
            }
            if (last === ")" && (core.match(/\)/g) || []).length > (core.match(/\(/g) || []).length) {
                trailing = last + trailing;
                core = core.slice(0, -1);
                continue;
            }
            break;
        }
        if (!core) return escapeHtml(match);
        const href = /^https?:\/\//i.test(core) ? core : `https://${core}`;
        return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener" class="ref-link">${escapeHtml(core)}</a>${escapeHtml(trailing)}`;
    }

    // Room thumbnails start invisible (see .row-thumb-img in style.css) and
    // fade in once actually loaded, instead of popping in abruptly the
    // instant each one's network request finishes — img.complete covers
    // the case where it's already cached and "load" will never fire.
    /* A thumbnail that never arrives is taken out rather than left sitting
       at opacity 0 — which is also precisely what it looks like while it is
       still loading, so a failed one read as perpetually about to appear.
       Removed, the row settles into the same plain dark square a maze with
       no image set already shows. Same treatment, for the same reason, that
       a builder avatar gets when habbo.com's imaging service fails. */
    function dropThumb(img) {
        const crop = img.closest(".row-thumb-crop");
        (crop || img).remove();
    }

    function wireThumbFadeIn(container) {
        container.querySelectorAll(".row-thumb-img").forEach(img => {
            /* complete is true for a FAILED image as well as a cached one,
               so it cannot stand alone: a 404 already in the browser cache
               fires no "error" event here and would have been revealed as a
               broken-image icon. naturalWidth is what tells the two apart. */
            if (img.complete) {
                if (img.naturalWidth > 0) img.classList.add("is-loaded");
                else dropThumb(img);
                return;
            }
            img.addEventListener("load", () => img.classList.add("is-loaded"), { once: true });
            img.addEventListener("error", () => dropThumb(img), { once: true });
        });
    }

    // Shared by the row card and the modal — difficulty (if set) always
    // leads, styled as a tag but colour-coded, followed by the room's own
    // tags in whatever order they were saved.
    /* Everything interpolated here is admin-entered and lands in innerHTML,
       so it is escaped on the way in — the same rule js/admin.js already
       applies to every list it renders. Not because a visitor can reach these
       fields, but because a maze name with a "<" in it should show that
       character rather than open a tag, and a compromised admin account
       should not be able to run script in a visitor's session. */
    function tagsHtml(n) {
        const difficultyHtml = n.difficulty
            ? `<span class="tag difficulty-${cssToken(n.difficulty)}">${escapeHtml(DIFFICULTY_LABELS[n.difficulty] || n.difficulty)}</span>`
            : "";
        // asTags: a record that is not normalized (or was saved with tags as
        // a string) must not throw here — see the note above asText.
        return difficultyHtml + asTags(n.tags).map(t => `<span class="tag">${escapeHtml(t)}</span>`).join("");
    }

    /* The same chips as tagsHtml, in a maze's window, as BUTTONS: each one
       lists everything else that shares it. The row cards keep the plain
       spans — the whole card is already one button there, and a button
       inside a button is neither valid nor something a thumb can aim at.

       Followed by a "More by" chip per builder. The builder card above hides
       the plain "by" line whenever it resolves, so the names are otherwise
       not something you can press anywhere in the window. */
    function modalFilterChipsHtml(n) {
        const chip = (key, value, label, cls, title) =>
            `<button type="button" class="tag tag-filter${cls ? " " + cls : ""}" data-filter-key="${key}" data-filter-value="${escapeHtml(value)}" title="${escapeHtml(title)}">${escapeHtml(label)}</button>`;
        const kind = n.isEvent ? "event" : "maze";
        const diffLabel = DIFFICULTY_LABELS[n.difficulty] || n.difficulty;
        const parts = [];
        if (n.difficulty) {
            parts.push(chip("diff", diffLabel, diffLabel, `difficulty-${cssToken(n.difficulty)}`, `Every ${String(diffLabel).toLowerCase()} ${kind}`));
        }
        (n.tags || []).forEach(t => parts.push(chip("tag", t, t, "", `Everything tagged ${t}`)));
        creatorNames(n.owner)
            .filter(name => othersBy(n, name) > 0)
            .forEach(name => parts.push(chip("by", name, `More by ${name}`, "tag-by", `Everything by ${name}`)));
        return parts.join("");
    }

    /* How many OTHER mazes (or events, for an event) carry this builder's
       name, matched the way the "by" filter matches them (keyMatches), so a
       chip is only offered when pressing it would find something. A builder
       with one maze in the archive had a "More by" chip that led back to the
       very maze it was pressed in. */
    function othersBy(n, name) {
        const value = String(name).trim().toLowerCase();
        const pool = n.isEvent ? EVENTS : ROOMS;
        return pool.filter(raw => {
            if (raw.id === n.id) return false;
            const owner = n.isEvent ? raw.host : raw.creator;
            // Whole-name, as the chip's quoted filter now is: counting
            // Starlight towards "More by Star" offered a chip for mazes Star
            // never built.
            return String(owner || "").toLowerCase().split(",").some(b => b.trim() === value);
        }).length;
    }

    /* A chip in a maze's window was pressed: close the window and show the
       archive filtered by it.

       The filter is written into the search box (see withFilter), so what
       was applied is visible and can be edited or deleted like any search.
       The list is put back to the plain archive for the record's own kind —
       out of What's New, the timeline and the furni browser, which each
       draw their own thing and would ignore a filter — and onto the tab
       the record lives in, so the one you came from is in the list you
       land on. */
    function applyFilterChip(key, value, n) {
        /* An event opened from a placard in the Hallway (22 Dec 2026): the list
           is behind it, so pressing one seemed to do nothing. The window is
           shut, then the Hallway, each stepping back off its own address, and
           the filter goes on once the archive's is back. */
        if (window.Hallway && Hallway.isOpen && !arguments[3]) {
            closeModal({ handOff: true });
            const on = () => applyFilterChip(key, value, n, true);
            const inHallway = () => /^\/hallway\/?$/.test(location.pathname);
            let tries = 0;
            (function leave() {
                // The window's own step back first, or two at once would leave the site's page.
                if (pendingBack && tries++ < 40) { setTimeout(leave, 25); return; }
                Hallway.close();
                tries = 0;
                (function wait() { if (inHallway() && tries++ < 40) setTimeout(wait, 25); else on(); })();
            })();
            return;
        }
        const next = withFilter(query.trim(), key, value);
        closeModal({ handOff: true });
        /* Your Profile, if the maze was opened from it, would otherwise sit
           over the very list this is taking the visitor to (4 Oct 2026). */
        closeProgressIfOpen();
        showOpening = false;
        showFeatured = false;
        showWhatsNew = false;
        showTimeline = false; showArticles = false;
        showFurni = false;
        furniFilter = null;
        if (n) {
            if (n.isEvent) {
                topView = "events";
                // Same test sourceItems uses to file an event under a tab.
                // Looked up by id when the record has no _raw (10 Oct 2026):
                // a What's New note is a copy of one, and Object.assign
                // leaves the non-enumerable _raw behind.
                const raw = n._raw || (n.id && EVENTS.find(e => e && e.id === n.id));
                if (raw) {
                    eventsSub = isUpcomingTabEvent(raw) ? "upcoming" : eventStatus(raw) === "past" ? "past" : "archive";
                    eventsSubTouched = true;
                }
            } else {
                topView = "mazes";
                const tab = n.collab ? "collab" : MAZE_TAB_OF_STATUS[n.statusKey];
                if (tab) mazesSub = tab;
            }
        }
        searchInput.value = next;
        query = next;
        render();
        const results = document.querySelector(".home-results");
        if (results) results.scrollTop = 0;
    }

    // Which Mazes tab a status is listed under — the mapping sourceItems
    // uses. A collab maze is under Collab whatever its status (see above).
    const MAZE_TAB_OF_STATUS = { open: "open", unknown: "open", closed: "archived" };

    /* The box, in the address bar. replaceState rather than pushState: typing
       is not navigation, and a Back button that stepped through every
       keystroke would be worse than one that ignores them. The hash is left
       alone — it belongs to the maze window (see syncModalHistory). */
    let syncedSearch = null;

    /* WHILE TYPING, THE ADDRESS WAITS. Every replaceState is a page view to
       Umami (it follows history changes), and this ran on every keystroke,
       so typing "christmas" logged nine page views of nine half-words. The
       LIST still filters on every key — render is untouched — but the
       address is only written once typing stops for SEARCH_URL_SETTLE_MS,
       or at once when the box loses focus or Enter is pressed (see the
       search box's listeners). searchTyping is set by the input listener
       for the length of its own render and nothing else, so every other
       render (a tab, a chip, the popstate re-sync) still writes at once
       and cancels a wait that is pending. */
    const SEARCH_URL_SETTLE_MS = 600;
    let searchTyping = false;
    let searchUrlTimer = null;
    function syncSearchToUrl() {
        clearTimeout(searchUrlTimer);
        searchUrlTimer = null;
        if (searchTyping) {
            searchUrlTimer = setTimeout(flushSearchToUrl, SEARCH_URL_SETTLE_MS);
            return;
        }
        writeSearchToUrl();
    }
    // Writes a wait that is pending now; nothing if none is.
    function flushSearchToUrl() {
        if (searchUrlTimer === null) return;
        clearTimeout(searchUrlTimer);
        searchUrlTimer = null;
        writeSearchToUrl();
    }
    function writeSearchToUrl() {
        /* Not while the address is a maze window's, nor while a step back
           off one is on its way. A filter chip closes the window and sets
           a search in the same moment (see applyFilterChip), and the
           history.back() that closing takes has not landed yet — so this
           wrote ?q= onto the MAZE's entry, the one being left, where it
           stayed for Forward to bring back. The popstate that ends the
           step back re-syncs (see leaveModalHistory's listener), and
           syncedSearch is left alone here so that it still counts as
           unsynced until then. */
        if (pendingBack || onModalAddress()) return;
        const q = query.trim();
        if (q === syncedSearch) return;
        syncedSearch = q;
        try {
            const url = new URL(location.href);
            if (q) url.searchParams.set("q", q);
            else url.searchParams.delete("q");
            const next = url.pathname + url.search + url.hash;
            if (next !== location.pathname + location.search + location.hash) {
                history.replaceState(history.state, "", next);
            }
        } catch (e) { /* an address the URL parser refuses is left as it is */ }
    }

    /* Counted once per burst of typing rather than per keystroke, and
       without the query — see the note in js/track.js. */
    let searchTracked = null;
    function noteSearch() {
        if (!window.Track) return;
        clearTimeout(searchTracked);
        searchTracked = setTimeout(() => window.Track.event("search"), 1200);
    }

    function sortItems(items) {
        const sorted = items.slice();
        if (sortBy === "name") {
            sorted.sort((a, b) => compareNames(a.name, b.name));
        } else if (sortBy === "owner") {
            // String(): see the note above asText — a record this sort could
            // not read used to throw here and blank the whole list. By the
            // letters, as the name sort is (26 Oct 2026): a glyph-decorated
            // owner or host no longer sorts by its glyph. compareNames
            // String()s what it is given.
            sorted.sort((a, b) => compareNames(a.owner || "", b.owner || ""));
        } else if (sortBy === "difficulty-asc" || sortBy === "difficulty-desc") {
            const dir = sortBy === "difficulty-asc" ? 1 : -1;
            sorted.sort((a, b) => {
                const ai = DIFFICULTY_ORDER.indexOf(a.difficulty);
                const bi = DIFFICULTY_ORDER.indexOf(b.difficulty);
                // Unrated items have no place in either direction of the
                // scale, so they're always pushed to the end regardless of
                // which way the rated items are sorting.
                if (ai === -1 && bi === -1) return 0;
                if (ai === -1) return 1;
                if (bi === -1) return -1;
                return (ai - bi) * dir;
            });
        } else {
            /* By date, either way round. sortKey is an ISO string on both
               kinds — an event's start, a maze's opening — so comparing
               them as text is comparing them as dates.

               This is also the fallback for anything unrecognised, which is
               deliberate: it is the default for the events lists, and a
               stale value from somewhere should land on it rather than on
               nothing. */
            /* Undated records go last whichever way round. Descending did
               that by accident ("" sorts below any date); ascending — now
               the Upcoming tab's default, see updateChrome — would have put
               every "Date TBC" event ABOVE the one happening tomorrow. */
            const dir = sortBy === "date-asc" ? -1 : 1;
            sorted.sort((a, b) => {
                const ak = String(a.sortKey || "");
                const bk = String(b.sortKey || "");
                if (!ak || !bk) return (ak ? 0 : 1) - (bk ? 0 : 1);
                return dir * bk.localeCompare(ak);
            });
        }
        // An event happening right now is the one thing someone opening the
        // Events tab needs to see first, so LIVE is lifted to the top of
        // whichever sort is active rather than being subject to it. Array
        // sort is stable, so this only moves the live entries — everything
        // else keeps the order the sort above just gave it.
        sorted.sort((a, b) => (b.statusKey === "live" ? 1 : 0) - (a.statusKey === "live" ? 1 : 0));
        // Best match first while searching (see matchTier); stable, so each
        // group keeps the order above, live events first within it.
        const words = searchWords();
        if (words.length) {
            const tier = new Map(sorted.map(n => [n, matchTier(n, words)]));
            sorted.sort((a, b) => tier.get(a) - tier.get(b));
        }
        return sorted;
    }

    // Gallery entries used to be plain image path strings (labels derived
    // from the filename); the admin's room-by-room editor now stores richer
    // {image, label} objects instead. Normalize both shapes so old seeded
    // data keeps working alongside anything added through the new editor.
    function normalizeGalleryItem(entry) {
        if (typeof entry === "string") return { image: entry, label: deriveGalleryLabel(entry), bonus: false, runThrough: false, oldVersions: [] };
        /* Each field through asText/asList. deriveGalleryLabel calls
           .split on what it is given, so an object with no image (a room
           added in the admin before its screenshot — the "Awaiting Room
           Image" case, which is meant to work) or with a number or object
           there threw out of openModal; and an oldVersions that was not a
           list threw later, on the room change that filtered it. A room
           with neither image nor label is captioned plain "Room" (its
           "3 of 10" position still says which). */
        const image = asText(entry.image);
        return {
            image,
            label: asText(entry.label) || (image ? deriveGalleryLabel(image) : "Room"),
            bonus: !!entry.bonus,
            runThrough: !!entry.runThrough,
            oldVersions: asList(entry.oldVersions)
        };
    }

    // Event start/end are stored as UTC ISO strings — render them as a
    // fixed-UTC duration range so the displayed time never silently shifts
    // with the visitor's local timezone. Collapses to one date when start
    // and end share a day.
    function formatUtcParts(iso) {
        const d = new Date(iso);
        if (isNaN(d)) return null;
        return {
            date: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
            time: d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" })
        };
    }

    // Maze "Opened" dates get the same day/month/year formatting as event
    // dates (see formatUtcParts above) — just the date half, since a maze's
    // opening has no time component the way an event's start/end does.
    function formatMazeDate(iso) {
        if (!iso) return "";
        // "YYYY-MM" with no day (the admin's Day dropdown left on "—", for
        // a maze whose exact opening date isn't known) — new Date() would
        // otherwise silently default the missing day to the 1st and
        // display a specific date that was never actually given.
        const monthOnly = /^(\d{4})-(\d{2})$/.exec(iso);
        if (monthOnly) {
            const d = new Date(`${iso}-01T00:00:00Z`);
            if (isNaN(d)) return iso;
            return d.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
        }
        const parts = formatUtcParts(iso);
        return parts ? parts.date : iso;
    }

    /* An event with no date yet reads "TBC" rather than going blank. A date
       is often the last thing settled about an event, and an empty field
       looks like the page failed to load it rather than like nobody has
       picked one — which is the actual state of affairs and worth saying. */
    function formatEventDuration(startIso, endIso) {
        if (!startIso) return "TBC";
        const start = formatUtcParts(startIso);
        if (!start) return startIso;
        const end = endIso ? formatUtcParts(endIso) : null;
        if (!end) return `${start.date}, ${start.time} UTC`;
        if (start.date === end.date) return `${start.date}, ${start.time}–${end.time} UTC`;
        return `${start.date} ${start.time} UTC – ${end.date} ${end.time} UTC`;
    }

    /* Icons for the sub-nav tabs.

       Two of the six have one — OPEN and ARCHIVED, which are doors and so
       get drawn as doors. Collab is not a door, and none of the three events
       tabs has art at all, so the row read as two finished tabs beside four
       unfinished ones rather than as a deliberate pair.

       Off until the other four exist. Everything needed to bring them back
       is still here and still works: the art, the map below, the markup, and
       .chrome-nav-sub-icon's own CSS. Flip this to true and the doors return
       exactly as they were.

       A flag rather than a CSS rule hiding them, so the browser is not asked
       for two PNGs on every page load that nobody will see. */
    const SHOW_SUB_NAV_ICONS = false;

    const SUB_NAV_ICONS = {
        open: "door_open_icon_active.png",
        archived: "door_closed_icon_active.png"
    };

    function renderSubNav() {
        // Always visible now (there's no more state that hides it — the
        // featured view sits on top of whichever category/filter is
        // already selected here rather than replacing this row).
        subNavEl.style.display = "flex";
        const options = SUB_OPTIONS[topView];
        // null while showFeatured — none of the 3 filters actually apply to
        // the featured pick, so none of them should read as selected (and,
        // as a side effect, the active tab's own merge-bridge — pure CSS,
        // keyed off .active — disappears along with it).
        const activeSub = showFeatured ? null : (topView === "mazes" ? mazesSub : resolvedEventsSub());
        subNavBtns.forEach((btn, i) => {
            const [value, label] = options[i];
            const icon = SHOW_SUB_NAV_ICONS ? SUB_NAV_ICONS[value] : null;
            // Icon is absolutely positioned (see its own CSS) rather than
            // laid out inline before the label, specifically so it doesn't
            // shift the label off the button's own centre — it just floats
            // in the gap between the label and the button's left edge.
            // Label itself is wrapped in its own span (not left as a bare
            // text node) so it can be raised above the active tab's merge-
            // bridge the same way the icon is — plain inline text paints
            // below any z-index'd descendant in the same stacking context
            // regardless of DOM order, so the bridge's ::after (z-index: 2)
            // would otherwise always win against it.
            const iconHtml = icon ? `<img class="chrome-nav-sub-icon" src="assets/img/${icon}" alt="" aria-hidden="true">` : "";
            btn.innerHTML = `${iconHtml}<span class="chrome-nav-sub-label">${label}</span>`;
            btn.dataset.subValue = value;
            btn.classList.toggle("active", value === activeSub);
            /* .active is a picture of the selection and nothing else, so a
               screen reader met three identical buttons and no way to learn
               which tab it was on. aria-pressed says it in words, set from the
               same test so the two cannot disagree — the same pairing
               What's New and the Timeline buttons already use. */
            btn.setAttribute("aria-pressed", value === activeSub ? "true" : "false");
        });
    }

    function updateChrome() {
        // .chrome-intro/#featured-intro isn't used by any current view —
        // left in the markup (and kept hidden) rather than removed, in case
        // a future view wants an intro line above the list again.
        introEl.style.display = "none";
        updateSearchWrap();
        if (whatsNewBtn) {
            whatsNewBtn.classList.toggle("active", showWhatsNew);
            whatsNewBtn.setAttribute("aria-pressed", showWhatsNew ? "true" : "false");
        }
        if (timelineBtn) {
            timelineBtn.classList.toggle("active", showTimeline);
            timelineBtn.setAttribute("aria-pressed", showTimeline ? "true" : "false");
        }
        if (furniBtn) {
            // Lit while browsing the furni list AND while looking at the
            // mazes one of them picked out — the filtered listing is still
            // this view, just one step further in.
            const inFurni = showFurni || !!furniFilter;
            furniBtn.classList.toggle("active", inFurni);
            furniBtn.setAttribute("aria-pressed", inFurni ? "true" : "false");
        }
        /* Neither of the cross-archive views takes an ordering from this:
           one is "newest first" by definition and the other is the archive
           in its own order. The search box is left alone — narrowing either
           of them by name is a reasonable thing to want. */
        sortSelect.disabled = showWhatsNew || showTimeline || showArticles || showFurni || !!furniFilter;
        featuredMazesBtn.classList.toggle("active", showFeatured);
        /* Reshuffles only on the render() that actually flips showFeatured
           to true — the panel opening. This comment used to claim every
           other render while it stays open only follows a nav click that
           closes it, but that was never true: a search keystroke, a status
           tick, a Save, the account arriving — all of them render, and each
           one dealt the visitor a fresh pair of picks while they were
           reading the last. Every other render now re-draws the same picks
           (see renderFeaturedList); the Refresh button is the other way to
           ask for new ones. */
        const featuredOpening = showFeatured && !featuredWasOpen;
        featuredWasOpen = showFeatured;
        renderFeaturedList(featuredOpening);
        // Couples .chrome-frame's minimize state to showFeatured — see this
        // function's own comment for why the two frames' heights need to be
        // computed together.
        /* Forced on every render while the panel stays open. The render
           above has just rebuilt the rows, and a rebuilt row has lost the
           display: none trimFeaturedToFit gave it — so on a phone, any
           status tick or account sync put back the fourth pick the trim had
           taken off, sliced in half at the panel's foot. Without force the
           "nothing changed" guard skipped the trim, since the panel itself
           had not moved. Refresh has always forced for the same reason. */
        setFeaturedPanelState(showFeatured, showFeatured && !featuredOpening);
        // aria-pressed beside .active for the same reason as the sub-nav's
        // (see renderSubNav), and aria-expanded on Featured Mazes because
        // what it does is open and close the panel beneath it.
        /* Neither tab, on the opening view (30 Oct 2026) and on What's New,
           the Timeline and Furni (3 Nov 2026, the owner's: they are not
           inside Mazes, so they wear the opening view's look: the frame
           raised over the tabs, the sub-row and search row tucked under it,
           the frame's own search box at its top; css:
           #browse-window.is-opening). */
        const raised = showOpening || showWhatsNew || showTimeline || showArticles || showFurni || !!furniFilter;
        topNavBtns.forEach(btn => {
            const on = !raised && btn.dataset.top === topView;
            btn.classList.toggle("active", on);
            btn.setAttribute("aria-pressed", on ? "true" : "false");
        });
        if (browseWindow) browseWindow.classList.toggle("is-opening", raised);
        /* And is-raised on the three views and a furni's list, not the opening
           view itself (3 Nov 2026, the bug scan): is-opening hid the line
           over the list, so their order ("Newest first", "Most mazes first")
           and Clear filter went with it. The css shows that line again under
           is-raised; the sort chip still keeps off the opening view itself
           (updateSortChip). */
        if (browseWindow) browseWindow.classList.toggle("is-raised", raised && !showOpening);
        // The frame's own search box says what is being searched, unless
        // it is the one being typed in.
        if (openingInput && openingInput.value !== query && document.activeElement !== openingInput) openingInput.value = query;
        featuredMazesBtn.setAttribute("aria-expanded", showFeatured ? "true" : "false");
        renderSubNav();

        // Sorting by difficulty was a silent no-op the whole time while
        // browsing Events (nothing about it visibly changed, with no
        // indication why) — hidden in that view instead, and reset back to
        // the default sort if it was already selected when switching into
        // it, so a stale hidden option is never left sitting selected.
        const isEvents = topView === "events";

        /* Featured Mazes is about mazes, so it is not offered while the
           Events tab is showing.

           Switching tabs already turned the panel itself off — see the
           topNavBtns handler — but the frame around it stayed, so browsing
           events came with a "Featured Mazes" header and a "Refresh
           recommendations" button sitting above the events list, offering to
           do something to a set of things that were not on screen.

           THIS USED TO HIDE THE WHOLE FRAME, and that took the events with
           it. `.featured-frame` is not a wrapper around the Featured Mazes
           header — it is the wrapper around EVERYTHING, the results list
           included: `.chrome-frame` > `.chrome-body` > `.home-results` >
           `#featured-grid` all sit inside it (see home.html). So `hidden`
           here emptied the window on every Events tab — Upcoming, Past and
           Archive alike — while the rows themselves rendered correctly into
           a grid nobody could see. The header ticker kept showing the next
           event throughout, which is what made it look like a display bug
           rather than a missing list.

           The three featured-only children go instead, by class, so the
           results stay exactly where they are. `display: none` on them takes
           their space with them, so there is no empty band above the list —
           which is the thing hiding the frame was reaching for. */
        if (featuredFrame) featuredFrame.classList.toggle("is-events", isEvents);
        // "Clear filter", on the line over the list, whenever it is narrowed.
        const clearBtn = document.getElementById("clear-filter-btn");
        if (clearBtn) clearBtn.hidden = !(query.trim() || furniFilter);

        // Explains the auto-archiving rule (see eventStatus) at the point it
        // actually matters — sitting in the Archive listing itself, rather
        // than as a note somewhere the visitor has to go looking for.
        if (eventsArchiveNote) {
            // Not over the raised views (3 Nov 2026), which are not Events > Archive.
            eventsArchiveNote.hidden = !(isEvents && !showFeatured && !raised && resolvedEventsSub() === "archive");
        }
        difficultySortOptions.forEach(opt => { opt.hidden = isEvents; });

        /* The two options that name what is being sorted say "Maze" in the
           markup, which is wrong while the Events tab is showing: an event
           has a title and a host, not a maze name and a maze owner. The
           difficulty pair above is already hidden here for the same kind of
           reason — this is the rest of that thought.

           Retitled rather than duplicated, so there is still one <select>
           with one set of values and nothing downstream has to know. */
        sortLabelOptions.forEach(({ opt, maze, event }) => {
            opt.dataset.full = isEvents ? event : maze;
            opt.textContent = sortOptionText(opt.dataset.full);
        });
        if (isEvents && sortBy.startsWith("difficulty")) {
            sortBy = "name";
            sortSelect.value = "name";
            sortTouched = false;
        }

        /* Every events list opens newest first — upcoming, past and archive
           alike. All three are runs of dated things, and the one being
           looked for is nearly always the most recent; alphabetical order is
           the right default for an archive of mazes and the wrong one here.

           A default, not a lock: it applies until the visitor picks a sort
           of their own, and their choice then follows them between tabs
           rather than being reset by arriving at one of these.

           EXCEPT UPCOMING, which runs soonest first. "Newest" on a list of
           things that have not happened yet means the furthest away, so the
           tab somebody opens to find the next event led with one months off
           and put tomorrow's at the bottom. Past and Archive keep newest
           first: there the most recent really is the one being looked for. */
        if (!sortTouched) {
            const eventsDefault = resolvedEventsSub() === "upcoming" ? "date-asc" : "date-desc";
            const want = (isEvents && !showFeatured) ? eventsDefault : "name";
            if (sortBy !== want) {
                sortBy = want;
                sortSelect.value = want;
            }
        }
        updateSortChip(isEvents);
    }

    /* "SORTED BY …" ON THE LINE OVER THE LIST (2 Nov 2026, the owner's). The
       order was only ever said by the Sort menu, which sits in the search row
       and is greyed out in the views that keep an order of their own, so a
       list could be in an order nothing on screen named. The chip names it
       in every list; where Sort is greyed out, its title (and the menu's)
       says why. Only the order sortItems really applies is named: Upcoming's
       date-asc is the soonest event first, not the oldest. */
    function sortChipState(isEvents) {
        if (showWhatsNew) return { text: "Newest first", why: "What's New always lists the newest change first" };
        if (showTimeline) return { text: "Newest first", why: "The Timeline always runs from the newest to the oldest" };
        if (showArticles) return { text: "Newest first", why: "The articles are listed newest first" };
        if (furniFilter) return { text: "Most pictures first", why: "The rooms this furni is in, the most pictures of it first" };
        if (showFurni) return { text: "Most mazes first", why: "Furni are listed by how many mazes they are in" };
        const upcoming = isEvents && resolvedEventsSub() === "upcoming";
        const words = {
            name: "Sorted by name",
            owner: isEvents ? "Sorted by host" : "Sorted by owner",
            "date-desc": upcoming ? "Furthest first" : "Newest first",
            "date-asc": upcoming ? "Soonest first" : "Oldest first",
            "difficulty-asc": "Easiest first",
            "difficulty-desc": "Hardest first"
        };
        return { text: words[sortBy] || "", why: "" };
    }
    function updateSortChip(isEvents) {
        if (!sortChip) return;
        const { text, why } = sortChipState(isEvents);
        // Not over Featured's two random picks, nor on the opening view.
        sortChip.hidden = !text || showFeatured || showOpening;
        sortChip.textContent = text;
        if (why) sortChip.title = why + ".";
        else sortChip.removeAttribute("title");
        if (sortSelect.disabled && why) sortSelect.title = "Sort is off here. " + why + ".";
        else sortSelect.removeAttribute("title");
    }

    // Shared by the main grid and the featured-frame's own list (see
    // renderFeaturedList) — same row markup either place, just a different
    // container around it.
    // Rows are plain <div>s (see roomRowHtml's own tabindex/role="button"),
    // not real <button>s — using real buttons here would mean unpicking a
    // lot of existing .chrome-list-row/.row-* CSS built assuming a div, so
    // instead this wires the same click + Enter/Space activation any
    // interactive element needs by hand. Shared by both the main grid and
    // .featured-frame's own list (see renderFeaturedList) since they render
    // the exact same row markup.
    /* ---- WARMING A MAZE'S PICTURES BEFORE IT IS OPENED.

       The loading screen preloads every row's THUMBNAIL, so the archive list
       arrives all at once — but a maze's own pictures were never part of
       that, and could not be: there are 538 of them across 39 mazes, and
       fetching the lot up front would be several megabytes to show a grid.
       So opening a maze fetched its gallery from cold and the strip filled in
       one picture at a time.

       Fetched on INTENT instead. Hovering a row, or tabbing onto it, is a
       reliable signal that it is about to be opened, and by the time the
       click lands the browser has them in cache and the strip is simply
       there. The median maze has nine pictures; this costs nothing for a
       maze nobody opens.

       AFTER A PAUSE, not on the first pixel of hover. Running the mouse down
       the list crosses every row in it, and warming each in turn would fire
       hundreds of requests to show one maze. A short dwell is the difference
       between "moving past this" and "looking at this".

       Only the first few thumbnails: the strip shows about eight at a time
       and scrolls, so the rest can arrive lazily as they always did. The
       large image is warmed too — it is the one the modal shows immediately,
       and at 900px it is the slowest single thing in there. */
    const WARM_THUMBS = 12;
    const WARM_DWELL_MS = 120;
    const warmedGalleries = new Set();

    /* How many strip thumbnails are loaded eagerly when a modal opens.
       Declared here beside WARM_THUMBS so the two stay in step — what is
       warmed on hover should cover what is asked for on open. */
    const STRIP_EAGER = 10;

    /* Fetch one image and, if the browser will, decode it too.

       .src alone gets the bytes into the HTTP cache, which is most of the
       win but not all of it: the picture still has to be turned into a
       bitmap, and for a 900px screenshot that is real work on the main
       thread at exactly the moment the modal is trying to animate open.
       decode() moves it off that moment. Everything is optional — the
       promise rejects if the image is replaced or the format is refused,
       and a warm that fails is simply a warm that did not happen, so it is
       swallowed rather than surfaced. */
    function warmImage(url) {
        const img = new Image();
        img.decoding = "async";
        img.src = url;
        if (img.decode) img.decode().catch(() => {});
    }

    /* A record's key across BOTH collections. Ids are only unique within
       one: "christmas-maze" is a maze and an event, so anything keyed on
       the bare id treated the two as one — the event's gallery counted as
       warmed because the maze's had been, and a render's focus restore
       could land on the wrong one of the pair. */
    function recordKey(n) {
        return (n && n.isGuide ? "guide:" : n && n.isArticle ? "article:" : n && n.isEvent ? "event:" : "maze:") + String((n && n.id) || "");
    }

    function warmGallery(n) {
        if (!n || !imgCdn) return;
        const key = n.id ? recordKey(n) : n.name;
        if (!key || warmedGalleries.has(key)) return;
        warmedGalleries.add(key);

        // The same order, and the same three sources, openModal builds its
        // combinedGallery from — so these are the exact URLs it will ask for.
        const images = [
            ...(n.entrance && n.entrance.image ? [n.entrance.image] : []),
            // A plain path string is a room too — the older seeded shape
            // normalizeGalleryItem accepts — and was skipped here, so those
            // mazes were never warmed at all.
            ...((n.gallery || []).map(g => (typeof g === "string" ? g : g && g.image)).filter(s => typeof s === "string" && s)),
            ...(n.finish && n.finish.image ? [n.finish.image] : [])
        ];
        if (!images.length) return;

        warmImage(imgCdn(images[0], 900, null, 78));
        images.slice(0, WARM_THUMBS).forEach(src => {
            warmImage(imgCdn(src, 110, 110, 55));
        });
    }

    // `selector` (2 Nov 2026): the rows that are these items, when others share the list (an article's).
    function wireRowActivation(container, items, selector) {
        container.querySelectorAll(selector || ".chrome-list-row").forEach((row, i) => {
            row.addEventListener("click", () => openModal(items[i]));
            row.addEventListener("keydown", e => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault(); // stops Space from also scrolling the page
                openModal(items[i]);
            });

            let dwell = 0;
            const startWarm = () => {
                clearTimeout(dwell);
                dwell = setTimeout(() => warmGallery(items[i]), WARM_DWELL_MS);
            };
            const stopWarm = () => clearTimeout(dwell);

            row.addEventListener("pointerenter", startWarm, { passive: true });
            row.addEventListener("pointerleave", stopWarm, { passive: true });
            // Keyboard gets it without the dwell: arriving on a row by it is
            // already a deliberate act, not a mouse passing over.
            row.addEventListener("focus", () => warmGallery(items[i]));
            /* Touch with the dwell, called off if the finger moves (5 Oct
               2026, the bug scan): scrolling a list on a phone puts a finger
               down on row after row, and each one started a full-size
               picture and a dozen thumbnails before anything was chosen. A
               tap still warms it; a scroll does not. */
            row.addEventListener("touchstart", startWarm, { passive: true });
            row.addEventListener("touchmove", stopWarm, { passive: true });
        });
    }

    /* What follows the "by <name>" on a row, if anything.

       Open Mazes trade their description for the date the maze opened.
       An events list carries its date as well, but keeps its description:
       when an event happens is the first thing anyone wants from it — all
       three events tabs are sorted by it, and until now the date was only
       ever visible once the row had been opened — while the description is
       the only line that says what the event actually is.

       An event gets the full start/end span, worded exactly as the modal
       words it, and one that has not been scheduled yet says "Date TBC"
       rather than going blank. Not the bare "TBC" formatEventDuration
       hands back: that reads as an answer to a "Date:" label, and nothing
       on this line supplies one (js/site.js's ticker spells out the same
       reasoning for the same reason). */
    function rowDateHtml(n) {
        const when = n.isEvent
            ? (n.dateValue ? formatEventDuration(n.dateValue, n.endDateValue) : "Date TBC")
            : (n.dateValue ? `${n.dateFieldLabel} ${formatMazeDate(n.dateValue)}` : "");
        if (!when) return "";
        /* A multi-day event is the one date long enough to wrap, and left to
           itself the line breaks wherever it runs out of room — mid-date, so
           the row reads as two half-dates rather than a span. Each end is
           wrapped and held together instead, leaving the range dash as the
           only place a break can happen.

           Held apart with markup, not a non-breaking space: U+00A0 in Volter
           Goldfish is 60% wider than a normal one (see the Alt Codes window,
           js/glyphs.js), so a date
           spaced with them comes out visibly gappier than the name beside it.

           Splitting on the spaced dash is safe because it is the only place
           formatEventDuration puts one — a same-day event's own start–end
           dash is unspaced, and belongs inside a part rather than between
           two of them. */
        const parts = when.split(" – ")
            .map(part => `<span class="row-date-part">${escapeHtml(part)}</span>`)
            .join(" – ");
        /* The separator only earns its place between two things, so a row
           with no builder or host to separate the date from goes without.

           Its own span, with no space before it, so it stays welded to the
           end of the name and the line can only break after it — see
           .row-date-dot, which also explains why it is not the middot it
           reads as. */
        const dot = n.subtitle
            ? `<span class="row-date-dot" aria-hidden="true">•</span>`
            : "";
        return `${dot} <span class="row-date">${parts}</span>`;
    }

    /* The row's own title. An EC event wears its season's name plate — the
       medal, and the name in the plate beside it (see .ec-title). Anything
       else is the plain heading it has always been.

       The plate is a list-row thing only. The modal titles the event in the
       window's own titlebar, which is chrome rather than content, and a
       gold plate sitting in it would read as a second window. The modal
       carries the badge on its own instead — see openModal. */
    function ecTitleHtml(n) {
        const name = escapeHtml(n.name || "");
        if (!n.ecSeason) return `<h3>${name}</h3>`;
        return `<h3 class="ec-title ec-title-${n.ecSeason}"><span class="ec-title-name">${name}</span></h3>`;
    }

    /* ---------- walked it ----------

       Which mazes this visitor has actually been through, kept in their own
       browser and nowhere else. No account, no server, nothing that leaves
       the machine — the same line js/track.js draws, and for the same
       reason: this is a personal note about a maze, not a fact about a
       person that the site has any business holding.

       It is here because an archive of things you can go and do is a
       different object once it knows which ones you have done: the list
       stops being a catalogue you read and becomes one you finish.

       localStorage rather than sessionStorage, which is the one place this
       deliberately differs from tracking — a tick is worthless if it dies
       with the tab. Every read and write is wrapped: private mode refuses
       storage outright, and a visitor in it should lose the ticks, not the
       archive. */
    const WALKED_KEY = "mazerats_walked";
    let walkedIds = new Set();

    function loadWalked() {
        try {
            const raw = localStorage.getItem(WALKED_KEY);
            const list = raw ? JSON.parse(raw) : [];
            walkedIds = new Set(Array.isArray(list) ? list.filter(id => typeof id === "string") : []);
        } catch (e) {
            walkedIds = new Set();
        }
    }

    function saveWalked() {
        try {
            localStorage.setItem(WALKED_KEY, JSON.stringify([...walkedIds]));
        } catch (e) { /* private mode, or the quota — the ticks are the loss */ }
    }

    /* ---------- the ticks, when there is an account to hang them on ----

       Signed out this whole section does nothing and the ticks live in
       localStorage exactly as they always have. Signed in they are kept
       against the account too, so the list you are finishing is the same
       list on your phone.

       The device is never the loser in a disagreement. On sign-in the two
       sets are UNIONED rather than one replacing the other: a tick made
       here before signing in survives, and so does one made on a machine
       this browser has never seen. That is only safe because a walked list
       is a set — there is no "which is newer" to get wrong.

       TWO BOOKS ARE KEPT BESIDE EACH LIST, both in localStorage because a
       sign-in outlives the tab:

       - PENDING: ids ticked on this device (signed in or out) that the
         account has not yet confirmed holding. Only these are ever pushed.
         Each device used to PUT its WHOLE list, so a device that had not
         heard about an un-tick made elsewhere put the maze straight back
         (the server unions). An id leaves this book once a server reply
         includes it.

       - FROM ACCOUNT: ids that are in the local list only because the
         account's copy was merged in. On sign-out (or any answer of
         "nobody", which also covers an expired session) exactly these are
         taken back out. They used to stay, so the next person to sign in
         on the same browser uploaded the previous account's ticks as their
         own. Stripping only this book, rather than restoring a snapshot,
         is what guarantees a signed-out visitor's own ticks are never
         lost: a hand-made tick is never in it, and ticking an id by hand
         takes it out. It also lets an un-tick made on another device reach
         this one: an id that came from the account and is no longer on it
         is dropped here too.

       Upgrading from before these books: with no pending book on record,
       every local id not known to be the account's is treated as pending
       once. That is the old behaviour, one last time, so nobody's
       unsynced ticks are stranded by the change. */
    const TICK_LISTS = ["walked", "saved"];
    const PENDING_KEY = { walked: "mazerats_walked_pending", saved: "mazerats_saved_pending" };
    const ACCOUNT_KEY = { walked: "mazerats_walked_account", saved: "mazerats_saved_account" };
    const pendingTicks = { walked: new Set(), saved: new Set() };
    const accountTicks = { walked: new Set(), saved: new Set() };

    /* WHOSE each pending tick is. The pending book used to be anybody's:
       tick a maze while signed in as one player, sign out before the
       account confirmed it (a slow request, a tab closed mid-save), and
       the next player to sign in on this browser uploaded it as their own
       — syncWalked pushed the whole book to whoever it found. Each pending
       id now carries the player id it was ticked under (none for a tick
       made signed out, which the first account to sign in adopts, as it
       always did), and only the signed-in player's own ids are ever
       pushed. Another player's stay in the book, untouched, for when they
       sign in here again. Kept beside the book rather than inside it so a
       browser with the old plain-array book still reads it. */
    const PENDING_BY_KEY = { walked: "mazerats_walked_pending_by", saved: "mazerats_saved_pending_by" };
    const pendingOwner = { walked: new Map(), saved: new Map() };

    /* UN-TICKS, KEPT UNTIL THEY LAND. An un-tick went to the account as a
       single fire-and-forget DELETE, so one that failed — offline, a
       timeout, the tab closed first — was simply lost, and the next sync
       read the account's copy as "ticked on another device" and put the
       maze straight back. Each removal now waits in this book (id → the
       player it was made under) until the account is known to have let go
       of it: the forget call reporting success, or a later fetch that no
       longer lists it. syncWalked retries whatever is still here, and
       nothing in it is re-added from the account meanwhile. */
    const FORGET_KEY = { walked: "mazerats_walked_forget", saved: "mazerats_saved_forget" };
    const pendingForget = { walked: new Map(), saved: new Map() };

    function tickSet(list) { return list === "walked" ? walkedIds : savedIds; }
    function persistTickSet(list) { if (list === "walked") saveWalked(); else persistSaved(); }

    // The signed-in player's id as a string, or null — what the two books
    // above are tagged with.
    function currentPlayerId() {
        const me = window.Account && Account.current;
        return me && me.id != null ? String(me.id) : null;
    }

    function readIdSet(key) {
        try {
            const raw = localStorage.getItem(key);
            if (raw == null) return null;
            const list = JSON.parse(raw);
            return new Set(Array.isArray(list) ? list.filter(id => typeof id === "string") : []);
        } catch (e) { return null; }
    }
    function writeIdSet(key, set) {
        try { localStorage.setItem(key, JSON.stringify([...set])); } catch (e) { /* private mode */ }
    }
    // { id: playerId } maps, for the two tagged books. Anything that is not
    // a plain object of strings reads as empty rather than throwing.
    function readIdMap(key) {
        try {
            const raw = localStorage.getItem(key);
            const obj = raw ? JSON.parse(raw) : null;
            const map = new Map();
            if (obj && typeof obj === "object" && !Array.isArray(obj)) {
                Object.keys(obj).forEach(id => {
                    const who = obj[id];
                    map.set(id, typeof who === "string" && who ? who : null);
                });
            }
            return map;
        } catch (e) { return new Map(); }
    }
    function writeIdMap(key, map) {
        const obj = {};
        map.forEach((who, id) => { obj[id] = who || ""; });
        try { localStorage.setItem(key, JSON.stringify(obj)); } catch (e) { /* private mode */ }
    }
    function persistBooks(list) {
        writeIdSet(PENDING_KEY[list], pendingTicks[list]);
        writeIdSet(ACCOUNT_KEY[list], accountTicks[list]);
        // Owners only for ids still pending: the map must not outgrow the book.
        [...pendingOwner[list].keys()].forEach(id => { if (!pendingTicks[list].has(id)) pendingOwner[list].delete(id); });
        writeIdMap(PENDING_BY_KEY[list], pendingOwner[list]);
        writeIdMap(FORGET_KEY[list], pendingForget[list]);
    }

    // After loadWalked and loadSaved, which it reads. One list at a time so
    // another tab's write (see the storage listener below) can reload just
    // the list it touched.
    function loadTickBook(list) {
        accountTicks[list] = readIdSet(ACCOUNT_KEY[list]) || new Set();
        pendingOwner[list] = readIdMap(PENDING_BY_KEY[list]);
        pendingForget[list] = readIdMap(FORGET_KEY[list]);
        const stored = readIdSet(PENDING_KEY[list]);
        if (stored) {
            pendingTicks[list] = stored;
        } else {
            pendingTicks[list] = new Set([...tickSet(list)].filter(id => !accountTicks[list].has(id)));
            persistBooks(list);
        }
    }
    function loadTickBooks() { TICK_LISTS.forEach(loadTickBook); }

    /* Whether a book entry tagged `who` is the signed-in player's to act
       on. An untagged pending tick (made signed out) is adopted by whoever
       is signed in — see pushablePending — so it counts as theirs. */
    function isMine(who, me) { return !who || who === me; }

    /* The pending ids that may go up to the signed-in account: its own,
       and any made signed out, which are tagged with it from here on so a
       failed push is not later handed to somebody else instead. */
    function pushablePending(list) {
        const me = currentPlayerId();
        if (!me) return [];
        let adopted = false;
        const out = [];
        pendingTicks[list].forEach(id => {
            const who = pendingOwner[list].get(id) || null;
            if (!isMine(who, me)) return;
            if (!who) { pendingOwner[list].set(id, me); adopted = true; }
            out.push(id);
        });
        if (adopted) persistBooks(list);
        return out;
    }

    /* Sends one removal and clears its entry only when the account says it
       went. Account.forgetWalked/forgetSaved are expected to resolve true
       on a 2xx; anything that is not exactly true (false, a failure, or
       an older account.js that resolves nothing at all) leaves the entry
       where it is, for syncWalked to retry — or to clear once a fetch
       shows the account no longer holds the id. Cleared only if the id has
       not been touched again since this left: a re-tick in the meantime
       has taken it out of the book already, and a fresh un-tick has its
       own send on the way. */
    function sendForget(list, id) {
        if (!window.Account || !Account.current) return;
        const fn = list === "walked" ? Account.forgetWalked : Account.forgetSaved;
        if (typeof fn !== "function") return;
        const at = tickTouchedAt[list].get(id) || 0;
        let sent;
        try { sent = fn(id); } catch (e) { return; }
        Promise.resolve(sent).then(ok => {
            if (ok !== true) return;
            if ((tickTouchedAt[list].get(id) || 0) !== at || !pendingForget[list].has(id)) return;
            pendingForget[list].delete(id);
            persistBooks(list);
        }, () => { /* stays in the book; the next sync tries again */ });
    }

    /* When each id was last ticked or un-ticked by hand, as a running
       count rather than a time, so syncWalked can tell which answers are
       older than the visitor's own last word. See the note in syncWalked. */
    let tickEditSeq = 0;
    const tickTouchedAt = { walked: new Map(), saved: new Map() };

    // A tick or un-tick made by hand on this device.
    function noteTick(list, id, on) {
        tickTouchedAt[list].set(id, ++tickEditSeq);
        const me = currentPlayerId();
        accountTicks[list].delete(id);
        if (on) {
            pendingTicks[list].add(id);
            // Tagged with who ticked it — see PENDING_BY_KEY.
            if (me) pendingOwner[list].set(id, me);
            else pendingOwner[list].delete(id);
            // A re-tick is the visitor's last word; the removal is off.
            pendingForget[list].delete(id);
        } else {
            pendingTicks[list].delete(id);
            // Signed out there is no account to tell, and nothing of the
            // account's is on this browser to take back (dropAccountTicks
            // has already taken it), so only a signed-in un-tick is booked.
            // Before the account has answered nobody knows which this is
            // (22 Dec 2026, the bug scan): booked with no name on it, so the
            // sync sends it rather than putting the tick back, and dropped
            // by dropAccountTicks if the answer is nobody.
            if (me) pendingForget[list].set(id, me);
            else if (window.Account && (!Account.known || Account.unsure)) pendingForget[list].set(id, null);
        }
        persistBooks(list);
        if (me) {
            if (on) Account.saveState({ [list]: pushablePending(list) });
            else sendForget(list, id);
        }
    }

    /* A server reply that holds an id confirms it: it is no longer pending.

       AND IT NOW BELONGS TO THE ACCOUNT, which it used to leave out. A
       confirmed id left the pending book and joined no other, so as far as
       this device knew it was a hand-made tick and nothing to do with the
       account — and syncWalked only lets the account take away ids in the
       account book. Tick a maze on your phone while signed in, un-tick it
       on your laptop, and the phone kept it forever, however often it
       synced. Once the account holds it, the account is where it lives:
       an un-tick anywhere now reaches here, and signing out takes it off
       this browser along with the account's other ticks (it comes back on
       signing in again, because the account still has it). */
    function confirmTicks(state) {
        if (!state) return;
        const signedIn = !!(window.Account && Account.current);
        const me = currentPlayerId();
        TICK_LISTS.forEach(list => {
            const server = new Set(Array.isArray(state[list]) ? state[list] : []);
            let changed = false;
            pendingTicks[list].forEach(id => {
                if (!server.has(id)) return;
                // Another player's tick is theirs to have confirmed, not
                // this account's to claim — see PENDING_BY_KEY.
                if (!isMine(pendingOwner[list].get(id), me)) return;
                pendingTicks[list].delete(id);
                if (signedIn && tickSet(list).has(id)) accountTicks[list].add(id);
                changed = true;
            });
            if (changed) persistBooks(list);
        });
    }

    function syncWalked() {
        if (!window.Account || !Account.current) return;
        /* Where the visitor's own ticking had got to when this asked.

           The answer can take a while, and it describes the account as it
           was when the request left. Un-tick a maze in the meantime and the
           answer still lists it — and this used to read that as "ticked on
           another device" and put it straight back, so a slow connection
           resurrected whatever you had just taken off. Anything touched by
           hand since the request left is the visitor's newer word on it,
           and is skipped below in all three directions. */
        const askedAt = tickEditSeq;
        /* And who asked. An answer that lands after signing out (or after
           someone else has signed in) is the previous player's account, and
           applying it put their ticks back on a browser that had just taken
           them off (30 Sept 2026). It is dropped whole; syncedFor is left
           alone, since it already belongs to whoever is signed in now, and
           their own announcement has asked for their own answer. */
        const askedFor = currentPlayerId();
        // Only the ticks are read here, not the games' figures.
        Account.fetchState({ stats: false }).then(state => {
            if (currentPlayerId() !== askedFor) return;
            // A failed read is tried again at the next announcement.
            if (!state) { syncedFor = null; return; }
            let anyChange = false;
            const patch = {};

            TICK_LISTS.forEach(list => {
                const local = tickSet(list);
                const server = new Set(Array.isArray(state[list]) ? state[list] : []);
                const touchedSince = id => (tickTouchedAt[list].get(id) || 0) > askedAt;
                let changed = false;
                // Taken off the account elsewhere: leaves here too, if this
                // device only had it from the account in the first place.
                accountTicks[list].forEach(id => {
                    if (touchedSince(id)) return;
                    if (!server.has(id)) { accountTicks[list].delete(id); local.delete(id); changed = true; }
                });
                /* Un-ticks still waiting to land (see FORGET_KEY). One the
                   account no longer lists HAS landed, whatever the forget
                   call said, and leaves the book; one it still lists is
                   sent again. Another player's removals are left for them. */
                const me = currentPlayerId();
                const forgetting = new Set();
                pendingForget[list].forEach((who, id) => {
                    if (!isMine(who, me) || touchedSince(id)) return;
                    if (!server.has(id)) { pendingForget[list].delete(id); return; }
                    forgetting.add(id);
                });
                server.forEach(id => {
                    if (touchedSince(id)) return;
                    // Still being taken off the account: this answer is the
                    // account before the removal, not a tick from elsewhere.
                    if (forgetting.has(id)) return;
                    if (!local.has(id)) { local.add(id); accountTicks[list].add(id); changed = true; }
                });
                // Confirmed, so the account's now — see confirmTicks for
                // why it has to join that book rather than just leave this.
                pendingTicks[list].forEach(id => {
                    if (touchedSince(id) || !server.has(id)) return;
                    if (!isMine(pendingOwner[list].get(id), me)) return;
                    pendingTicks[list].delete(id);
                    accountTicks[list].add(id);
                });
                /* Only what was ticked HERE and the account has not seen goes
                   up, so a device that is merely up to date (or out of date)
                   stays quiet. And only this player's own — see
                   pushablePending: another account's unconfirmed ticks used
                   to go up with them. */
                const up = pushablePending(list);
                if (up.length) patch[list] = up;
                persistBooks(list);
                forgetting.forEach(id => sendForget(list, id));
                if (changed) { persistTickSet(list); anyChange = true; }
            });

            if (Object.keys(patch).length) Account.saveState(patch);
            if (anyChange) {
                // In place: this lands whenever the network says, not when
                // the visitor did anything — see renderInPlace.
                renderInPlace();
                repaintToggles();
                updateWalkedCount();
                refreshProgressIfOpen();
            }
        });
    }

    /* Every Completed and Save button on the page, painted from the sets as
       they are now.

       renderInPlace redraws the LISTS, but an open maze window builds its
       own buttons once, when it opens, and nothing redrew them. A sync that
       brought a tick in from another device left the window saying
       "Completed?" over a maze that was completed — and since the click
       read the set rather than the button, the next press, meant as a
       tick, took the tick away. Called wherever the sets change without a
       hand on the button: the account's answer, a sign-out, another tab. */
    function repaintToggles() {
        document.querySelectorAll(".walked-toggle[data-walked-id]")
            .forEach(btn => paintWalkedToggle(btn, isWalked(btn.dataset.walkedId)));
        document.querySelectorAll(".saved-toggle[data-saved-id]")
            .forEach(btn => {
                const id = btn.dataset.savedId, saved = isSaved(id);
                if (!btn.classList.contains("is-clearing")) paintSavedToggle(btn, saved);
                // Tucked away while completed, as todoFollowsDone leaves it.
                btn.classList.toggle("is-done", isWalked(id) && !saved && !btn.classList.contains("is-clearing"));
            });
    }

    // Nobody signed in (a sign-out, or a session that has lapsed): the
    // account's ticks leave this browser; the visitor's own stay. (Ticks
    // made here that the account has since confirmed count as the
    // account's — see confirmTicks — and come back with the next sign-in.)
    function dropAccountTicks() {
        let anyChange = false;
        TICK_LISTS.forEach(list => {
            // Un-ticks made before this answer: there is no account to tell.
            let unnamed = false;
            pendingForget[list].forEach((who, id) => { if (!who) { pendingForget[list].delete(id); unnamed = true; } });
            if (unnamed) persistBooks(list);
            if (!accountTicks[list].size) return;
            const local = tickSet(list);
            accountTicks[list].forEach(id => local.delete(id));
            accountTicks[list].clear();
            persistBooks(list);
            persistTickSet(list);
            anyChange = true;
        });
        // And the ones a player ticked that their account never confirmed.
        if (fitPendingToPlayer(null)) anyChange = true;
        if (anyChange) {
            renderInPlace();
            repaintToggles();
            updateWalkedCount();
            refreshProgressIfOpen();
        }
    }

    /* A PLAYER'S UNCONFIRMED TICKS ARE THEIRS TO SEE (30 Sept 2026). A tick
       made signed in whose save never landed (offline, a timeout, the tab
       shut first) waits in the pending book tagged with its player — and
       stayed in the list on screen too, where neither sign-out nor the
       next player's sign-in took it off: the only book either of those
       reads is the account one, and a tick the account never confirmed is
       not in it. So the next person on this browser, signed in or not, saw
       the last player's mazes ticked as their own, and un-ticking one threw
       the other player's pending tick away.

       Now the list shows only pending ticks that belong to whoever is here:
       the signed-out visitor's own (untagged) and, signed in, the player's
       own. Another player's stay in the book, off the list, and come back
       on it when they sign in here again — and go up to their account then,
       as they always did (pushablePending). `me` is the signed-in player's
       id, or null. Returns whether the list changed. */
    function fitPendingToPlayer(me) {
        let anyChange = false;
        TICK_LISTS.forEach(list => {
            const local = tickSet(list);
            let changed = false;
            pendingTicks[list].forEach(id => {
                const who = pendingOwner[list].get(id) || null;
                if (who && who !== me && local.has(id)) { local.delete(id); changed = true; }
                else if (who && who === me && !local.has(id)) { local.add(id); changed = true; }
            });
            if (changed) { persistTickSet(list); anyChange = true; }
        });
        return anyChange;
    }

    /* ANOTHER TAB'S TICKS. Each tab held the lists in memory from its own
       load and wrote the whole set back on every tick, so with the archive
       open in two tabs the second tick overwrote the first tab's — and the
       books beside them went the same way. The browser tells every other
       tab when one writes a key, so a tab now re-reads the list (and its
       books) the moment another changes it, and its own next write starts
       from the merged truth rather than a stale copy. */
    // Which list a stored key belongs to. Worked out when asked rather than
    // up here, where SAVED_KEY (declared further down) is not defined yet.
    function tickListOfKey(key) {
        return TICK_LISTS.find(list =>
            [list === "walked" ? WALKED_KEY : SAVED_KEY, PENDING_KEY[list], ACCOUNT_KEY[list],
                PENDING_BY_KEY[list], FORGET_KEY[list]].includes(key)) || null;
    }
    window.addEventListener("storage", e => {
        try { if (e.storageArea && e.storageArea !== localStorage) return; } catch (err) { return; }
        // A null key is a clear() of the whole store: both lists.
        const one = e.key == null ? null : tickListOfKey(e.key);
        const lists = e.key == null ? TICK_LISTS : one ? [one] : [];
        if (!lists.length) return;
        lists.forEach(list => {
            if (list === "walked") loadWalked(); else loadSaved();
            loadTickBook(list);
        });
        // One tick in the other tab writes up to five keys (the list and
        // its four books), so the redraw waits for the burst to finish.
        clearTimeout(tickStorageRedraw);
        tickStorageRedraw = setTimeout(() => {
            renderInPlace();
            repaintToggles();
            updateWalkedCount();
            refreshProgressIfOpen();
        }, 0);
    });
    let tickStorageRedraw = null;

    /* Once per player, not once per announcement: nickname saves, "Not
       now", a refused write and the rest all announce too, and each one
       used to cost another player-data read (29 Sept 2026). */
    let syncedFor = null;
    function onAccountAnswer(me) {
        if (me) {
            if (me.id === syncedFor) return;
            syncedFor = me.id;
            // Before the account answers, so the list is this player's at
            // once — see fitPendingToPlayer.
            if (fitPendingToPlayer(me.id != null ? String(me.id) : null)) {
                renderInPlace();
                repaintToggles();
                updateWalkedCount();
                refreshProgressIfOpen();
            }
            syncWalked();
        } else {
            syncedFor = null;
            dropAccountTicks();
        }
    }

    function isWalked(id) {
        return !!id && walkedIds.has(id);
    }

    function setWalked(id, walked) {
        if (!id) return;
        if (walked) walkedIds.add(id);
        else walkedIds.delete(id);
        saveWalked();
        /* And onto the account, if there is one. Removal is its own call
           because the save unions rather than replaces — see forgetWalked
           in js/account.js for why that has to be true. Only the pending
           ticks are sent, not the whole list: see noteTick above. */
        noteTick("walked", id, walked);
        // Every place that maze appears follows the tick at once: it can be
        // on the main list and in the featured panel at the same time, and
        // its modal may be open over both.
        document.querySelectorAll(`.walked-toggle[data-walked-id="${CSS.escape(id)}"]`)
            .forEach(btn => paintWalkedToggle(btn, walked));
        updateWalkedCount();
        todoFollowsDone(id, walked);
        /* Un-completing the favourite unpicks it: the server takes it off
           as the removal lands (player-data.js), and the profile's copy
           follows now, so ticking it again does not quietly bring it back. */
        if (!walked) {
            const d = ownData();
            if (d && d.favourite === id) d.favourite = null;
        }
        repaintFavToggles();
        // Your Profile, if it is open under the maze (4 Oct 2026).
        refreshProgressIfOpen();
    }

    /* DONE TAKES IT OFF THE TO DO LIST, AND SAYS SO (3 Oct 2026, the
       owner's). A maze on both lists used to stay "Saved" on the button
       while quietly vanishing from the list in Your Progress (savedShown
       leaves completed ones out), so completing one looked like it had done
       nothing to the save, and the list looked like it had lost it.

       Now completing really takes it off: the To do button reads "Ticked
       off" for a moment, then tucks away, since a completed maze
       has nothing left to do. Un-ticking Completed brings the button back,
       and puts the maze back on the list if it was Completed that took it
       off — remembered for this page only, so a slip of the finger costs
       nothing. A completed maze that was never on the list just has the
       button tucked away, with no message. */
    const clearedByDone = new Set();
    const DONE_NOTE_MS = 1800;

    function todoFollowsDone(id, walked) {
        const buttons = document.querySelectorAll(`.saved-toggle[data-saved-id="${CSS.escape(id)}"]`);
        if (walked) {
            const wasOn = isSaved(id);
            if (wasOn) {
                setSaved(id, false, { quiet: true });
                clearedByDone.add(id);
            }
            buttons.forEach(btn => {
                if (!wasOn) { btn.classList.add("is-done"); return; }
                const label = btn.querySelector(".saved-toggle-label");
                /* Short enough for one line in the phone's action bar and the
                   desktop's Actions drawer, measured (3 Oct 2026): "Done! Off
                   your list" wrapped in both. "Ticked off" says done and off
                   the list at once. */
                if (label) label.textContent = "Ticked off";
                btn.classList.add("is-clearing");
                btn.title = "Completed, so it's off your To do list";
                clearTimeout(btn._doneTimer);
                btn._doneTimer = setTimeout(() => {
                    btn.classList.remove("is-clearing");
                    // Still completed? Tuck it away. Un-ticked meanwhile: leave it be.
                    if (isWalked(id)) btn.classList.add("is-done");
                    paintSavedToggle(btn, isSaved(id));
                }, DONE_NOTE_MS);
            });
        } else {
            const restore = clearedByDone.delete(id);
            if (restore) setSaved(id, true, { quiet: true });
            buttons.forEach(btn => {
                clearTimeout(btn._doneTimer);
                btn.classList.remove("is-done", "is-clearing");
                paintSavedToggle(btn, isSaved(id));
            });
        }
    }

    function paintWalkedToggle(btn, walked) {
        btn.classList.toggle("is-walked", walked);
        btn.setAttribute("aria-pressed", walked ? "true" : "false");
        btn.title = walked ? "Completed. Click to unmark." : "Mark this as completed";
        const label = btn.querySelector(".walked-toggle-label");
        if (label) label.textContent = walked ? "Completed" : "Completed?";
    }

    /* The count above the list — "12 of 37 walked".

       Only over mazes, never events: an event is something that happened on
       a date, not something a visitor can go and complete. And only over
       the mazes that are actually open, since a closed one cannot be walked
       any more and counting it would make the total unreachable by design.
       Hidden entirely at zero: a fresh visitor should meet the archive, not
       a scoreboard reading 0. */
    /* A hallway is not a maze. It is the corridor that joins them — there is
       nothing in it to solve, so it cannot be completed, and counting it
       among the mazes makes every total slightly wrong and the walked tally
       permanently unreachable by one.

       Read off the tag rather than a separate field, because the tag is
       already how the archive says what a room is, and matched
       case-insensitively so "Hallway", "hallway" and "HALLWAY" all count. */
    const HALLWAY_TAG = "hallway";

    function isHallway(record) {
        return (record && Array.isArray(record.tags) ? record.tags : [])
            .some(t => String(t).trim().toLowerCase() === HALLWAY_TAG);
    }

    /* Collab mazes count (28 Sept 2026). They were left out along with the
       closed ones, but Collab says who BUILT a maze, not whether it can be
       walked: they sit in their own tab and are as walkable as any open one,
       so completing one earned nothing and the total quietly ignored a whole
       tab. Only Closed — gone from the hotel, collab or not (4 Oct 2026) —
       and hallways stay out. */
    /* An Impossible maze (5 Oct 2026, the owner's): no Completed, no To do
       and no Favourite on it (each asks for a maze that can be finished),
       and it is not one of the open mazes — so none of the totals, the bar,
       By difficulty or the badges count it. */
    function isImpossible(record) {
        return String((record && record.difficulty) || "").toLowerCase() === "impossible";
    }

    function walkableRooms() {
        return ROOMS.filter(r => roomStatus(r) !== "closed" && !isHallway(r) && !isImpossible(r));
    }

    /* "N of M completed", wherever it is shown: the open mazes only, as the
       profile's bar has them (see CLOSED MAZES in progressFigures). */
    function completionCount() {
        const open = walkableRooms();
        return { done: open.filter(r => isWalked(r.id)).length, total: open.length };
    }

    function updateWalkedCount() {
        const el = document.getElementById("walked-count");
        if (!el) return;
        /* Only over the maze listings. It counts mazes, so it has no
           business above a list of events, above What's New (which is both
           kinds at once) or above the timeline (which is the whole archive
           in order) — in any of those it would be a tally of something the
           list on screen is not about. */
        /* Neither furni view either. The browser is a list of PIECES, so a
           tally of mazes over it is a count of something that is not on
           screen; and the filtered listing that a piece hands over to is a
           handful of mazes, over which "3 of 28 completed" is a figure
           about the whole archive floating above a list that is not it. */
        const appliesHere = topView === "mazes"
            && !showWhatsNew && !showTimeline && !showArticles && !showFurni && !furniFilter;
        // The profile's own figure (completionCount).
        const { done, total } = completionCount();
        if (!appliesHere || !done || !total) {
            el.hidden = true;
            return;
        }
        el.hidden = false;
        // Worded as the ticks are: they say Completed, so this counts
        // completed. The two are the same act and should read as it.
        el.textContent = `${done} of ${total} completed`;
        el.classList.toggle("is-complete", done === total);
    }

    /* The tick itself. A button rather than a checkbox: it carries its own
       label and its own art, and a native checkbox in this chrome would be
       the one unstyled control on the page.

       Only the modal shows one. A tick on every list row put a control on a
       row that is already a control — the whole row opens the maze — and
       gave the archive the look of a checklist before anyone had asked for
       one. Marking a maze off belongs where you land after actually walking
       it, which is its own page. */
    /* A CLOSED maze offers no To do (3 Oct 2026, the owner's): it is gone
       from the hotel, so there is nothing to save it for. Only offered,
       though, not taken away: a maze somebody saved before it closed still
       shows the button, ticked, so they can take it off their list. Without
       it there would be no way to. (It offered no Completed either, until
       4 Oct 2026 — see walkedToggleHtml.) */
    function closedAndUnticked(n, ticked) {
        return n.statusKey === "closed" && !ticked;
    }

    function walkedToggleHtml(n) {
        // No Completed on an event, and none on a hallway either: there is
        // nothing in a corridor to have finished. Nor on an Impossible maze —
        // unless it was ticked before it was marked so, which can be undone.
        if (n.isEvent || !n.id || isHallway(n)) return "";
        const walked = isWalked(n.id);
        if (isImpossible(n) && !walked) return "";
        /* A CLOSED maze can be marked completed again (4 Oct 2026, the
           owner's): somebody who walked it while it was open should be able
           to say so. It shows on the profile as a closed maze completed (see
           CLOSED MAZES in progressFigures), but counts towards no badge and
           not the "N of M completed" figure: both are taken over
           walkableRooms, which leaves closed mazes out. To do stays off
           on a closed maze (closedAndUnticked): there is no going to walk it. */
        return `<button type="button" class="walked-toggle${walked ? " is-walked" : ""}" ` +
            `data-walked-id="${escapeHtml(n.id)}" aria-pressed="${walked ? "true" : "false"}" ` +
            `title="${walked ? "Completed. Click to unmark." : "Mark this as completed"}" ` +
            `data-track="walked-toggle" data-track-label="${escapeHtml(n.id)}">` +
            `<span class="walked-toggle-tick" aria-hidden="true"></span>` +
            `<span class="walked-toggle-label">${walked ? "Completed" : "Completed?"}</span>` +
            `</button>`;
    }

    /* ---------- the other list: ones to go and walk ----------

       Walked answers "have I done this"; saved answers "I mean to". They
       are separate lists rather than two states of one, because a maze you
       have walked and would happily walk again is both, and a control that
       made you choose would be answering a question nobody asked.

       Same shape as walked throughout — a set in localStorage, unioned onto
       the account when there is one — so there is one pattern here rather
       than two. */
    const SAVED_KEY = "mazerats_saved";
    let savedIds = new Set();

    function loadSaved() {
        try {
            const raw = localStorage.getItem(SAVED_KEY);
            const list = raw ? JSON.parse(raw) : [];
            savedIds = new Set(Array.isArray(list) ? list.filter(id => typeof id === "string") : []);
        } catch (e) {
            savedIds = new Set();
        }
    }

    function persistSaved() {
        try {
            localStorage.setItem(SAVED_KEY, JSON.stringify([...savedIds]));
        } catch (e) { /* private mode — the list is the loss, not the archive */ }
    }

    function isSaved(id) {
        return !!id && savedIds.has(id);
    }

    function setSaved(id, saved, opts) {
        if (!id) return;
        if (saved) savedIds.add(id);
        else savedIds.delete(id);
        persistSaved();
        noteTick("saved", id, saved);
        // A press of its own is not one Completed took back (see todoFollowsDone).
        if (!(opts && opts.quiet)) clearedByDone.delete(id);
        document.querySelectorAll(`.saved-toggle[data-saved-id="${CSS.escape(id)}"]`)
            .forEach(btn => paintSavedToggle(btn, saved));
        // Put back by un-ticking Completed: no "where did it go" note for that.
        if (saved && !(opts && opts.quiet)) tellWhereSavedGo();
        // Your Profile's To do, if it is open under the maze (4 Oct 2026).
        refreshProgressIfOpen();
    }

    /* ---------- the one thing Save never said ----------

       Where the maze went.

       Pressing Save turned a button into "Saved" and that was the whole of
       the feedback. It is honest and it is useless: it confirms the press,
       which the reader already knew about, and says nothing about the list
       they have just joined. The list does exist — Your Progress, under
       "Saved" (the heading was "Saved to complete" once, and this note went
       on quoting it after it changed) — but it is behind the burger, under
       two other headings,
       and nothing on the way to it mentions saving. So the reasonable
       conclusion from the button alone is that Save is a bookmark that goes
       nowhere, which is exactly what it looked like.

       ONCE PER BROWSER, not once per save. The question "where did that go"
       is asked the first time and never again, and a note that reappears on
       every save is a note somebody is dismissing rather than reading by the
       third maze. The flag is written once the note is actually in the page
       rather than when it is dismissed, so a reader who navigates away
       mid-toast has still been told — but no earlier than that. It used to
       be written first thing, before the note existed, and the note was
       then drawn underneath the room modal (see .saved-note's z-index), so
       the one showing it ever got was spent where nobody could see it.

       It OFFERS THE PLACE rather than just naming it. Saying "find it under
       Your Progress" leaves the reader to go and find Your Progress; a
       button that opens it turns the answer into the thing itself, which is
       the difference between an explanation and a way through.

       No counter anywhere. A number beside Save would be a second thing to
       keep in step with two lists that already disagree by design — a maze
       both saved and walked is on one and not the other — and the menu row
       already carries "· N saved" for anyone who wants the figure. */
    const SAVED_TOLD_KEY = "mazerats_saved_told";

    function tellWhereSavedGo() {
        try {
            if (localStorage.getItem(SAVED_TOLD_KEY)) return;
        } catch (e) {
            /* Private mode: nothing can be remembered, so this would show on
               every single save. Better to say it never than to nag. */
            return;
        }

        // One at a time, in case a second save lands while the first is up.
        const existing = document.getElementById("saved-note");
        if (existing) existing.remove();

        const note = document.createElement("div");
        note.className = "saved-note";
        note.id = "saved-note";
        // polite rather than assertive: it is a courtesy, and it must not cut
        // across whatever a screen reader is in the middle of saying.
        note.setAttribute("role", "status");
        note.setAttribute("aria-live", "polite");
        note.innerHTML = `
            <p class="saved-note-text">Added to your To do. It is waiting for you in
                <strong>Your Profile</strong>, under &ldquo;To do&rdquo;, until you complete it.</p>
            <div class="saved-note-actions">
                <button type="button" class="saved-note-go">Take me there</button>
                <button type="button" class="saved-note-close">Got it</button>
            </div>`;
        document.body.appendChild(note);
        // Now it has been shown, and only now does it count as told.
        try { localStorage.setItem(SAVED_TOLD_KEY, "1"); } catch (e) { /* private mode */ }

        let timer = null;
        const close = () => {
            clearTimeout(timer);
            note.classList.add("is-out");
            // Removed on a timer rather than on animationend: the event does
            // not arrive at all when animations are off, and a note that
            // cannot leave is worse than one that leaves unanimated.
            setTimeout(() => note.remove(), 240);
        };

        note.querySelector(".saved-note-close").addEventListener("click", close);
        /* The room modal goes first. Save is pressed inside it, so it is
           almost always open when this is, and Your Progress opening
           underneath it (both are .modal-overlay windows at the same layer,
           and the room modal comes later in the page) was a button that
           appeared to do nothing.

           openProgress closes the modal itself, and it has to be the one
           that does: it takes the modal's opener (the row the maze was
           opened from) as its own before letting the modal go. Closing it
           here first threw that opener away (keepFocus clears it), so Your
           Progress recorded this note's button — gone a moment later — and
           closing it dropped focus to <body>. */
        note.querySelector(".saved-note-go").addEventListener("click", () => {
            close();
            openProgress();
        });

        /* Long, and deliberately so. This is two lines of prose with a
           choice at the end of it, not a "Link copied" — the reader has to
           finish reading before the offer means anything, and a toast that
           leaves while somebody is still deciding has wasted the one showing
           it gets. Hovering or tabbing into it stops the clock entirely. */
        const HOLD = 9000;
        const start = () => { clearTimeout(timer); timer = setTimeout(close, HOLD); };
        note.addEventListener("pointerenter", () => clearTimeout(timer));
        note.addEventListener("pointerleave", start);
        note.addEventListener("focusin", () => clearTimeout(timer));
        note.addEventListener("focusout", start);

        /* It arrives on a CSS animation attached to the class itself, so
           there is no "add a class next frame" dance here and nothing to go
           wrong if that frame is slow to come. The only thing script does
           about the animation is take it away again. */
        start();
    }

    /* "TO DO", NOT "SAVE" (3 Oct 2026, the owner's). Save said what the
       button did to the browser, not what it meant to the player, and it
       sat beside Completed without saying they were one list's two ends.
       To do and Completed read as a to-do list and its done column. The
       stored list keeps its old name ("saved") everywhere underneath; only
       the words a visitor reads changed. */
    const TODO_LABEL = { on: "On my To do", off: "To do" };
    const TODO_TITLE = { on: "On your To do list. Click to take it off.", off: "Add this to your To do list" };

    function paintSavedToggle(btn, saved) {
        btn.classList.toggle("is-saved", saved);
        btn.setAttribute("aria-pressed", saved ? "true" : "false");
        btn.title = saved ? TODO_TITLE.on : TODO_TITLE.off;
        const label = btn.querySelector(".saved-toggle-label");
        if (label) label.textContent = saved ? TODO_LABEL.on : TODO_LABEL.off;
    }

    function savedToggleHtml(n) {
        // Same exclusions as Completed, and for the same reason: if there is
        // nothing in a hallway to finish, there is nothing to save it for.
        // An Impossible maze likewise: a To do it could never leave. Only
        // offered, not taken away, as a closed one's (closedAndUnticked): one
        // saved before the maze was marked Impossible can still come off.
        if (n.isEvent || !n.id || isHallway(n)) return "";
        const saved = isSaved(n.id);
        if (closedAndUnticked(n, saved) || (isImpossible(n) && !saved)) return "";
        // Tucked away while the maze is completed — see DONE TAKES IT OFF.
        const done = isWalked(n.id) && !saved;
        return `<button type="button" class="saved-toggle${saved ? " is-saved" : ""}${done ? " is-done" : ""}" ` +
            `data-saved-id="${escapeHtml(n.id)}" aria-pressed="${saved ? "true" : "false"}" ` +
            `title="${saved ? TODO_TITLE.on : TODO_TITLE.off}" ` +
            `data-track="saved-toggle" data-track-label="${escapeHtml(n.id)}">` +
            `<span class="saved-toggle-mark" aria-hidden="true"></span>` +
            `<span class="saved-toggle-label">${saved ? TODO_LABEL.on : TODO_LABEL.off}</span>` +
            `</button>`;
    }

    /* One delegated listener for every tick on the page, however it got
       there — rows are rebuilt on every render and the modal builds its own,
       so binding them individually would mean rebinding forever.

       In the CAPTURE phase, which is load-bearing. A row is itself a button
       that opens the maze (see wireRowActivation), and its handler sits on
       the row — so during bubbling the row is reached long before the
       document is, and a stopPropagation() here would arrive after the
       modal had already opened. Capture runs document-first, so this can
       take the click off the row entirely: ticking a maze is not asking to
       open it. */
    document.addEventListener("click", e => {
        const walkBtn = e.target.closest(".walked-toggle");
        if (walkBtn) {
            e.stopPropagation();
            e.preventDefault();
            /* The opposite of what the BUTTON showed, not of what the set
               holds. They can differ for a moment — a sync or another tab
               changed the set and the repaint has not reached this button
               yet — and the press means "change what I can see". Reading
               the set turned a press meant as a tick into an un-tick. */
            const id = walkBtn.dataset.walkedId;
            setWalked(id, walkBtn.getAttribute("aria-pressed") !== "true");
            return;
        }
        // The save toggle sits inside the same row and needs the same
        // rescue from it.
        const saveBtn = e.target.closest(".saved-toggle");
        if (saveBtn) {
            e.stopPropagation();
            e.preventDefault();
            // From the button's own state, as Completed above.
            const id = saveBtn.dataset.savedId;
            setSaved(id, saveBtn.getAttribute("aria-pressed") !== "true");
        }
    }, true);

    // Keyboard rows activate on Enter/Space too (see wireRowActivation), and
    // the same press would otherwise both tick the maze and open it.
    document.addEventListener("keydown", e => {
        if (e.key !== "Enter" && e.key !== " ") return;
        if (!e.target.closest) return;
        if (!e.target.closest(".walked-toggle") && !e.target.closest(".saved-toggle")) return;
        e.stopPropagation();
    }, true);

    loadWalked();
    loadSaved();
    loadTickBooks();

    /* The exact request a row's thumbnail makes, in one place.

       It has to be one place. The loading screen preloads every row's
       thumbnail so the archive arrives all at once, and it was preloading
       the RAW path — the untouched screenshot straight off the image
       function — while the rows themselves asked the CDN for a 160px
       version of it. Every picture was therefore fetched twice, once at
       full size for nobody: 57 requests and 31MB of originals against
       236KB of thumbnails actually drawn, with the biggest single file
       just under 4MB. The progress bar spent the whole load waiting on
       the copy that was thrown away.

       Both callers go through here now, so the preload and the render
       cannot want different files again. */
    function rowThumbUrl(thumb) {
        return imgCdn(thumb, 160, 160, 65);
    }
    // A guide's What's New thumbnail (see the log's render below).
    function guideLogThumb(thumb) {
        return typeof GuideText !== "undefined" && GuideText.thumbSrc ? GuideText.thumbSrc(thumb, 60) : thumb;
    }

    /* What the thumbnail is a picture OF, in words.

       This is for search engines rather than for screen readers, and the
       distinction is the whole reason it is safe to add. The row around this
       image is role="button" with its own aria-label, and an aria-label
       replaces everything inside the element it sits on — so assistive
       technology still announces "View Alt Maze, button" exactly as before
       and never reads this twice. What changes is what an image crawler
       sees: five hundred room screenshots that said nothing about
       themselves now say which maze they are from and who built it, which
       is the only description of them that exists anywhere.

       The builder is included where there is one, because "Alt Maze" and
       "Alt Maze by markeh" are differently useful in an image search, and
       the second costs nothing. */
    function rowThumbAlt(n) {
        const name = (n.name || "").trim();
        const kind = n.isEvent ? "event" : "maze room";
        if (!name) return `A ${kind} from the Maze Rats archive`;
        /* `owner`, not `creator`. These rows are handed the normalised shape
           built by normalize(), which keeps the builder under `owner` and
           spends `creator` on the way in — reading the wrong one here would
           not have thrown, it would just have quietly dropped the
           attribution from every one of them. */
        const by = (n.owner || "").trim();
        return by ? `${name}, a ${kind} by ${by}` : `${name}, a ${kind}`;
    }

    /* A record's status as pills: its one status, or for a collab maze
       (4 Oct 2026) Collab and then its Open or Closed — none when that is
       not known yet (see isCollabRoom). The list rows stack them, Collab on
       top (.row-pills); the maze window and the timeline set them side by
       side. `cls` is added to each, for the timeline's own. */
    function statusPillsHtml(n, cls) {
        const pill = (key, label) =>
            `<span class="${cls ? cls + " " : ""}status-badge status-${cssToken(key)}">${escapeHtml(label || "")}</span>`;
        if (!n.collab) return pill(n.statusKey, n.statusLabel);
        return pill("collab", "Collab") + (n.statusKey === "unknown" ? "" : pill(n.statusKey, n.statusLabel));
    }

    // "Has Throne", on a row the search found by its furni (see furniHitNames).
    function furniHitHtml(n) {
        const names = furniHitNames(n);
        return names.length ? `<p class="row-furni-hit">Has ${names.map(escapeHtml).join(", ")}</p>` : "";
    }

    function roomRowHtml(n, isOpenView) {
        // Events always show their date; mazes only do on the Open list.
        const showDate = isOpenView || n.isEvent;

        return `
            <div class="chrome-list-row featured" data-record-id="${escapeHtml(n.id || "")}" data-focus-key="${escapeHtml(recordKey(n))}" data-difficulty="${cssToken(n.difficulty)}" tabindex="0" role="button" aria-label="View ${escapeHtml(n.name || "maze")}" data-track="${n.dateFieldLabel === "Date" ? "event-open" : "maze-open"}" data-track-label="${escapeHtml(n.name || "")}">
                <div class="row-thumb">
                    ${n.thumb ? `<div class="row-thumb-crop"><img class="row-thumb-img" src="${rowThumbUrl(n.thumb)}" alt="${escapeHtml(rowThumbAlt(n))}" loading="lazy"></div>` : ""}
                </div>
                <div class="row-info">
                    ${whatsNewDatesHtml(n)}
                    ${ecTitleHtml(n)}
                    <p class="row-creator">${escapeHtml(n.subtitle || "")}${showDate ? rowDateHtml(n) : ""}</p>
                    ${isOpenView ? "" : `<p class="row-desc">${escapeHtml(descPlain(n.description))}</p>`}
                    ${furniHitHtml(n)}
                    <div class="row-tags">${tagsHtml(n)}</div>
                </div>
                <div class="row-side">
                    <span class="row-pills">${statusPillsHtml(n)}</span>
                    <span class="chrome-go">Go<span class="chrome-go-arrow" aria-hidden="true"></span></span>
                </div>
            </div>
        `;
    }

    /* ---------- what's new ----------

       The one question an archive is bad at answering: has anything changed
       since I was last here? Thirty-eight mazes sorted by name look
       identical on every visit, so a returning visitor has no way to tell
       without re-reading the list they already read.

       This is both kinds at once, newest first. "Newest" means the date the
       record entered the archive (createdAt, stamped by the server on
       insert — see netlify/functions/rooms.js), falling back to the maze's
       own opening date or the event's date for everything catalogued before
       that field existed. The fallback is honest rather than exact: those
       older records genuinely have nothing better to sort by, and they are
       the ones that have been here longest anyway.

       The log is not truncated. It used to keep the twelve most recent, and
       twelve turned out to be about one afternoon's work: a session that
       touched a dozen mazes filled every slot, and the log answered "what
       has changed lately" with "everything that changed yesterday" — with
       nothing on screen admitting there was a thirteenth thing. A log that
       silently ends is worse than a long one, and this one is bounded by
       the archive itself, which is fifty-odd records grouped under a
       handful of day headings. */

    /* The day everything already in the archive is counted as having been
       added.

       createdAt is stamped by the server from now on (see
       netlify/functions/rooms.js), but nothing catalogued before that field
       existed has one, and their own opening dates are not the same fact —
       a maze built in 2024 was not added to the archive in 2024. So the
       whole existing archive shares one honest backfill date rather than
       each record claiming a date it cannot support. */
    const ARCHIVE_BACKFILL_DATE = "2026-08-21";

    function archivedAt(item, isEvent) {
        return item.createdAt || ARCHIVE_BACKFILL_DATE;
    }

    /* What a record's own date is, used only to break the tie between the
       many records that share the backfill date above. Without it those
       would fall back on collection order, which is no order at all; with
       it, the backfilled block reads newest-maze-first underneath anything
       genuinely added since. */
    function ownDate(item, isEvent) {
        return (isEvent ? item.date : item.added) || "";
    }

    /* The last thing that happened to a record, which is what this list is
       actually ranked on.

       Ranking on the archived date alone was wrong, and quietly so: every
       record catalogued before createdAt existed shares one backfill date,
       so editing one could not move it. A maze whose furni had just been
       re-scanned sat exactly where it had always sat, hundreds of places
       down, and What's New reported nothing new about it.

       Comparing the two as strings is safe even though they are different
       shapes — "2026-08-21" against "2026-09-03T18:21:24.741Z". They share
       their first ten characters, so the day decides it, and on the same
       day the timestamp sorts after the bare date, which is the right way
       round: the edit happened during or after the day it was archived. */
    function activityAt(item, isEvent) {
        const archived = archivedAt(item, isEvent);
        const updated = item.updatedAt || "";
        return updated > archived ? updated : archived;
    }

    /* Guides, in the same log as the archive (see js/guides.js and
       netlify/functions/guides.js). A guide is "added" on the day it was
       first published and "updated" on a later day's edit, the same rule a
       maze follows; drafts never appear. Built in the log's own shape, with
       its search text ready-made, because normalize() is for archive records
       and a guide has none of their fields. */
    function guideLogItems() {
        const list = window.Guides && Guides.loaded() ? Guides.list() : [];
        return list.filter(g => g && g.publishedAt).map(g => {
            /* String() on both dates: a guide whose stamp came back as
               anything but a string (a number, a Date-shaped object) threw
               on .slice here, and this runs inside the side menu's badge
               count — so one odd guide took the whole menu down with it.
               And the day compared is the one the log groups by (see
               localDayKey), so an edit is never filed under a day it was
               not grouped by. */
            const published = String(g.publishedAt);
            const edited = g.updatedAt ? String(g.updatedAt) : "";
            // The Guides window's rule too (GuideText.wasUpdated), so the
            // two never disagree on "Updated" and "Added".
            const updated = typeof GuideText !== "undefined"
                ? GuideText.wasUpdated({ publishedAt: published, updatedAt: edited })
                : !!(edited && localDayKey(edited) > localDayKey(published));
            const n = {
                isGuide: true,
                id: g.id,
                name: g.title,
                // The same fallback the Guides window uses (js/guide-text.js).
                thumb: typeof GuideText !== "undefined" ? GuideText.thumbOf(g) : (g.thumb || ""),
                // Its spotlight picture (12 Dec 2026): Recently added's card shows it when there is one.
                spotPic: g.spotlightImage || "",
                category: g.category || "",
                archivedAt: published,
                updatedAt: edited,
                changes: Array.isArray(g.changes) ? g.changes : [],
                activityAt: updated ? edited : published,
                activity: updated ? "updated" : "added",
                // The summary as it reads (1 Oct 2026): as typed, a search for
                // "https" or "maze" matched a guide by a link's address.
                _haystack: [g.title, g.category,
                    typeof GuideText !== "undefined" ? GuideText.plain(g.summary) : g.summary,
                    "guide"].join(" ").toLowerCase()
            };
            return { n, at: n.activityAt, own: "" };
        });
    }

    // The guides arrive on their own request; a log already on screen
    // redraws to include them — in place (10 Oct 2026), as any render
    // nobody asked for must, so a reader part-way down keeps their place.
    // The opening view too (18 Dec 2026): a pinned guide that landed after the
    // cards were drawn was left off Recently added.
    if (window.Guides) Guides.onLoad(() => { if (showWhatsNew || showOpening) renderInPlace(); refreshSideMenu(); });

    /* ARTICLES (2 Nov 2026, the owner's), in the log as entries of their own
       kind with their own label, "Article": each published article once, on
       its What's New day, with its What's New title, line and picture,
       which the Warren sets on the article itself (its `wn`; each empty
       field falls back to the article's own: the day it went public, its
       title, its summary, its thumbnail). Hidden there, it is not drawn.
       Pressed, it opens the article. */
    // An article's text with its format off, worked out once per copy of it (the menu's count asks often).
    const articleWordsKept = new WeakMap();
    function articleWords(a) {
        if (!articleWordsKept.has(a)) articleWordsKept.set(a, typeof ArticleText !== "undefined" ? ArticleText.plain(a.body || "") : "");
        return articleWordsKept.get(a);
    }
    function articleLogItems() {
        const list = window.Articles && Articles.loaded() ? Articles.list() : [];
        return list.filter(a => a && a.publishedAt && !(a.wn && a.wn.hidden === true)).map(a => {
            const wn = a.wn && typeof a.wn === "object" ? a.wn : {};
            const day = typeof wn.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(wn.day) ? wn.day : String(a.publishedAt);
            const text = typeof wn.text === "string" && wn.text.trim() ? wn.text : (typeof GuideText !== "undefined" ? GuideText.plain(a.summary || "") : String(a.summary || ""));
            const n = {
                isArticle: true,
                id: a.id,
                name: typeof wn.title === "string" && wn.title.trim() ? wn.title : a.title,
                thumb: (typeof wn.image === "string" && wn.image) || Articles.thumbOf(a),
                noteText: text,
                author: a.author || "",
                activityAt: day,
                activity: "article",
                ...postBadge(wn),
                // Its words as they read, its text's included, so a search finds what it says.
                _haystack: [a.title, wn.title, text, a.author, "article", articleWords(a)].join(" ").toLowerCase()
            };
            return { n, at: day, own: "" };
        });
    }
    // The articles arrive on their own request too: the log, the opening
    // view (its search) and the side menu's count redraw in place.
    if (window.Articles) {
        Articles.onLoad(() => { if (showWhatsNew || showOpening || showArticles) renderInPlace(); refreshSideMenu(); });
        // Couldn't be read: the Articles list says so, with Try again (18 Dec 2026, the bug scan).
        if (Articles.onFail) Articles.onFail(() => { if (showArticles) renderInPlace(); });
    }

    // The Guides row's second line in the side menu.
    // The menu row's line (12 Dec 2026, the owner's pick): guides cover events too now.
    function guidesState() { return "Stuck? Start here"; }

    /* ---------- WHAT'S NEW, BY HAND (4 Oct 2026, the owner's) ----------

       What the Warren's What's New panel (js/admin-whats-new.js) adds to
       the log and changes about it, read from netlify/functions/whats-new.js
       once a visit. Until it arrives — or if it never does — the log is the
       automatic one, exactly as before.

         posts       site news, and notes on a maze or event, each an entry
                     of its own on the day it was given
         overrides   per automatic entry (keyed as recordKey keys it): taken
                     off the log, filed under another day, labelled Added or
                     Updated whatever the dates say, or given its own line
                     instead of the automatic "what changed" one */
    let whatsNewHand = { posts: [], overrides: new Map() };

    function takeWhatsNewHand(data) {
        if (!data || typeof data !== "object") return;
        whatsNewHand = {
            posts: Array.isArray(data.posts) ? data.posts.filter(p => p && p.type === "post") : [],
            overrides: new Map((Array.isArray(data.overrides) ? data.overrides : [])
                .filter(o => o && typeof o.target === "string").map(o => [o.target, o]))
        };
        /* The opening view too (18 Dec 2026, the bug scan), as the guides above:
           Recently added is built from this log, so a record hidden or
           re-dated here stayed on its cards when this answer came last. */
        if (showWhatsNew || showOpening) renderInPlace();
        refreshSideMenu();
    }

    function loadWhatsNewHand() {
        fetch("/.netlify/functions/whats-new", { headers: { Accept: "application/json" } })
            .then(res => (res.ok ? res.json() : null))
            .then(takeWhatsNewHand)
            .catch(() => { /* the automatic log stands on its own */ });
    }
    loadWhatsNewHand();

    /* On a development host only: draw the log with posts and overrides
       that are not in the database, to see how they look without writing
       any (local dev reads the live one). */
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) window.previewWhatsNew = takeWhatsNewHand;

    // One automatic entry ({ n, at, own }), as the Warren has changed it.
    function applyWhatsNewOverride(x) {
        const o = whatsNewHand.overrides.get(recordKey(x.n));
        if (!o) return;
        /* AN OVERRIDE BELONGS TO THE DAY IT WAS WRITTEN FOR (20 Nov 2026, the
           owner's: Doors of Mystery's new entrance picture came up under its
           13 Nov line, "Room Added: Glukko Arms"). It is kept per record, so
           the record's next day of edits took its text, label and day over.
           Now, when the record has been edited on a later day than the one
           the override was saved about, the newest entry is the automatic
           one, and the override goes to the earlier day's entry it was
           written for (earlierEntries). "Hidden" still hides the whole record. */
        const ovDay = overrideDayOf(x.n, o);
        if (ovDay && x.n.updatedAt && localDayKey(x.n.updatedAt) > ovDay) {
            x.n.pastOverride = { o, day: ovDay };
            if (o.hidden) x.n.override = { hidden: true };
            return;
        }
        x.n.override = o;
        if (o.day) { x.at = o.day; x.n.activityAt = o.day; }
        if (o.activity === "added" || o.activity === "updated") x.n.activity = o.activity;
        if (o.text) x.n.customChange = o.text;
    }

    /* The local day of the entry an override was saved about: the record's
       latest day of activity (arrival or a kept day of edits) at or before
       the moment the override was saved. "" when that can't be told (an
       override saved before overrides were stamped), which keeps the old
       behaviour. */
    function overrideDayOf(n, o) {
        const saved = Date.parse(o && o.updatedAt);
        if (!Number.isFinite(saved)) return "";
        const raw = (n.isEvent ? EVENTS : ROOMS).find(r => r.id === n.id);
        const stamps = [n.archivedAt, n.updatedAt]
            .concat(raw && Array.isArray(raw.pastChanges) ? raw.pastChanges.map(p => p && p.at) : [])
            .filter(s => typeof s === "string" && s && Date.parse(s) <= saved + 60000);
        if (!stamps.length) return "";
        stamps.sort((a, b) => Date.parse(b) - Date.parse(a));
        return localDayKey(stamps[0]);
    }

    // A post's chosen label, if it has one (see logBadgeClass).
    function postBadge(p) {
        const custom = p.badge === "custom" && typeof p.badgeText === "string" ? p.badgeText.trim().slice(0, 14) : "";
        return { badge: ["added", "updated", "news", "note"].includes(p.badge) ? p.badge : "", badgeText: custom };
    }

    // The posts, as log entries.
    const NEWS_THUMB = "/assets/img/news-thumb.png";
    function whatsNewPosts() {
        const out = [];
        whatsNewHand.posts.forEach(p => {
            // Hidden in the Warren: kept, not shown (4 Oct 2026).
            if (!p || typeof p.day !== "string" || p.hidden === true) return;
            if (p.kind === "note") {
                // A note is about a record, and goes with it if it goes.
                const m = /^(maze|event):(.+)$/.exec(String(p.target || ""));
                if (!m) return;
                const isEvent = m[1] === "event";
                const raw = (isEvent ? EVENTS : ROOMS).find(r => r.id === m[2]);
                if (!raw) return;
                const n = Object.assign({}, normalize(raw, isEvent), {
                    isNote: true, postId: p.id, noteText: String(p.text || ""),
                    activityAt: p.day, activity: "note",
                    ...postBadge(p)
                });
                n._haystack = [n.name, n.owner, p.text, "note"].join(" ").toLowerCase();
                out.push({ n, at: p.day, own: "" });
                return;
            }
            const n = {
                isPost: true, postId: p.id, id: p.id,
                name: String(p.title || ""), noteText: String(p.text || ""),
                /* Every news post has the same picture (28 Oct 2026, the
                   owner's): a piece of the maze from the first Discord
                   banner (assets/img/news-banner.png; whats-new-discord.js
                   posts a slimmer one now), cut from below its words. A picture
                   uploaded in the Warren is no longer shown. */
                thumb: NEWS_THUMB,
                link: typeof p.link === "string" ? p.link : "",
                activityAt: p.day, activity: "news",
                ...postBadge(p),
                _haystack: [p.title, p.text, "news"].join(" ").toLowerCase()
            };
            out.push({ n, at: p.day, own: "" });
        });
        return out;
    }

    function whatsNewItems() {
        const wrap = (item, isEvent) => {
            const n = normalize(item, isEvent);
            // What the list is ranked on, and what it prints, are different
            // things: it ranks on the latest activity and prints both dates.
            const at = activityAt(item, isEvent);
            const own = ownDate(item, isEvent);
            /* The two dates this list exists to show, carried on the
               normalized record so the row can print them.

               "Archived" is when it entered the archive; on records written
               before createdAt existed it falls back to the maze's own
               opening date, which is marked as approximate rather than
               presented as something it isn't. "Updated" is only ever a
               real server stamp — a record nobody has edited since it was
               added simply doesn't have one, and says nothing rather than
               repeating the first date. */
            // As strings, whatever the record held: they are sliced and
            // compared below, and a non-string threw (see guideLogItems).
            n.archivedAt = String(archivedAt(item, isEvent) || "");
            n.updatedAt = item.updatedAt ? String(item.updatedAt) : "";
            /* Carried across here rather than in normalize(), alongside the
               other three fields this log needs and nothing else does.
               normalize builds an explicit shape — it does not spread the
               record — so anything not named there is dropped, which is
               exactly what happened to this on the first attempt. */
            n.changes = Array.isArray(item.changes) ? item.changes : [];
            /* What the log groups and captions by: the day something
               happened, and which of the two things happened. An edit made
               the same day a record was catalogued is part of cataloguing
               it, so only a later day counts as an update.

               The reader's day, through localDayKey, which is what the log
               GROUPS by. This compared UTC days while the grouping used
               local ones, so an edit at 00:30 BST to something archived the
               evening before was headed under the new day and captioned
               "Added", and one late on the same local evening was an
               "update" to something added a few hours earlier. */
            n.activityAt = at;
            n.activity = (n.updatedAt && n.archivedAt
                && localDayKey(n.updatedAt) > localDayKey(n.archivedAt))
                ? "updated" : "added";
            return { n, at, own };
        };
        const rooms = ROOMS.map(r => wrap(r, false));
        const events = EVENTS.map(e => wrap(e, true));
        const auto = rooms.concat(events, guideLogItems());
        // The Warren's changes to them, and its own posts (WHAT'S NEW, BY HAND).
        auto.forEach(applyWhatsNewOverride);
        const shown = auto.filter(x => !(x.n.override && x.n.override.hidden));
        return shown.concat(...shown.filter(x => !x.n.isGuide).map(earlierEntries))
            .concat(whatsNewPosts())
            // Articles (2 Nov 2026): their own What's New fields, set on the article.
            .concat(articleLogItems())
            .filter(x => x.at)
            /* Most recent activity first — added or edited, whichever came
               last — and among everything sharing the backfill date with
               nothing since, newest in its own right first. */
            /* The reader's own DAY first (4 Oct 2026, the bug scan), as the
               log groups by it: sorted on the raw strings, which is UTC
               order, a post's bare "YYYY-MM-DD" fell between timestamps of a
               neighbouring local day west of Greenwich and the same day
               heading came out twice. Within a day, a post (a bare date)
               leads, then everything else most recent first. */
            .sort((a, b) => localDayKey(b.at).localeCompare(localDayKey(a.at))
                || (/^\d{4}-\d{2}-\d{2}$/.test(String(b.at)) - /^\d{4}-\d{2}-\d{2}$/.test(String(a.at)))
                || String(b.at).localeCompare(String(a.at)) || String(b.own).localeCompare(String(a.own)))
            .map(x => x.n);
    }

    /* A record's earlier days, each an entry of its own (28 Oct 2026, the
       owner's). The entry above is the record's latest day; a record edited
       on three days was that one line, and the days before it were gone —
       The Secrets of Glukko, added on the 26th and edited on the 27th and
       28th, was a single "Updated" under the 28th. Now it is three: Added
       on the day it arrived, and one Updated for each day it was edited,
       from pastChanges (kept by keepPastDay in netlify/functions/_changes.js
       from that date on — a day before then is not known, so not drawn).
       The Warren's override is the latest entry's; these keep their own day,
       label and line. Two kept days that fall on one day share an entry,
       as the log groups by day (localDayKey). */
    function earlierEntries(x) {
        const n = x.n;
        if (n.activity !== "updated" || !n.archivedAt) return [];
        const latest = localDayKey(x.at);
        const born = localDayKey(n.archivedAt);
        const byDay = new Map();
        const raw = (n.isEvent ? EVENTS : ROOMS).find(r => r.id === n.id);
        /* A kept day that is the latest entry's own day, read locally, goes
           into the latest entry's line (30 Oct 2026, the bug scan). The
           server keeps days by UTC, so saves at 23:30 and 00:30 UTC are two
           kept days but one day in New York or Sydney, and the 23:30 save's
           changes were dropped here with nowhere to go. Copied, never pushed
           into: n.changes is the record's own array (whatsNewItems). Not
           when the Warren has filed the entry under another day, which is
           then no longer the day those saves were made. */
        const sameDay = [];
        (raw && Array.isArray(raw.pastChanges) ? raw.pastChanges : []).forEach(p => {
            if (!p || typeof p.at !== "string") return;
            const day = localDayKey(p.at);
            if (day === latest && day > born && !(n.override && n.override.day) && Array.isArray(p.changes)) sameDay.push(...p.changes);
            if (day <= born || day >= latest) return;
            const had = byDay.get(day);
            const keys = Array.isArray(p.changes) ? p.changes : [];
            if (!had) byDay.set(day, { at: p.at, changes: keys.slice() });
            else keys.forEach(k => { if (!had.changes.includes(k)) had.changes.push(k); });
        });
        if (sameDay.length) {
            const keys = new Set((Array.isArray(n.changes) ? n.changes : []).concat(sameDay));
            // One imagery line, as the server's order() gives it.
            if (keys.has("imagery")) keys.delete("imagery-added");
            // In the server's order, which CHANGE_WORDS follows; unknown keys last.
            const rank = k => { const i = Object.keys(CHANGE_WORDS).indexOf(k); return i < 0 ? Infinity : i; };
            n.changes = [...keys].filter(k => typeof k === "string").sort((a, b) => (rank(a) - rank(b)) || 0);
        }
        const entry = (at, activity, changes) => {
            const e = {
                n: Object.assign({}, n, {
                    activityAt: at, activity, changes, updatedAt: activity === "updated" ? at : "",
                    override: null, pastOverride: null, customChange: "", logKey: recordKey(n) + "@" + localDayKey(at)
                }),
                at, own: x.own
            };
            // The Warren's override, on the day it was written for (see applyWhatsNewOverride).
            const past = n.pastOverride;
            if (past && localDayKey(at) === past.day) {
                const o = past.o;
                e.n.override = o;
                if (o.day) { e.at = o.day; e.n.activityAt = o.day; }
                if (o.activity === "added" || o.activity === "updated") e.n.activity = o.activity;
                if (o.text) e.n.customChange = o.text;
            }
            return e;
        };
        const out = [...byDay.values()].map(d => entry(d.at, "updated", d.changes));
        /* Added only on a real arrival stamp: a record from before createdAt
           sits on the backfill date, the archive's starting state rather
           than news, and the 35 of those edited since would otherwise have
           crowded back onto 21 August. */
        if (raw && raw.createdAt && born < latest) out.push(entry(n.archivedAt, "added", []));
        return out;
    }

    /* How far back "lately" reaches, for the side menu's badge only — the
       log itself shows everything.

       The badge needs a number that means "worth opening this", and the
       length of the whole log is not that number: it counts the archive,
       not the news, and it would sit there reading 59 for ever. A window
       decays on its own, which is the behaviour a "new" badge should have —
       it empties out if nothing happens, without anybody having to mark
       anything as read.

       Fourteen days rather than seven because the archive goes quiet for a
       week at a time and a badge that is usually empty is a badge nobody
       looks at. It also, today, sits either side of the backfill date,
       which is the right answer for a different reason: the fifty-odd
       records catalogued in one go on 21 August are the archive's starting
       state, not news about it. */
    const WHATS_NEW_RECENT_DAYS = 14;

    function whatsNewRecentCount() {
        // The same UTC day on both sides, as the log itself groups (see
        // localDayKey), so the badge and the log agree about the edge.
        const now = new Date();
        const back = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - WHATS_NEW_RECENT_DAYS, 12));
        const cutoff = localDayKey(back.toISOString());
        return whatsNewItems().filter(n => localDayKey(n.activityAt) >= cutoff).length;
    }

    /* The dated line What's New adds to a row, and nowhere else adds.

       It answers the question that view is for — when did this turn up, and
       has it changed since — which is not worth a line of every row in the
       ordinary listings, where it would just be a third date competing with
       the maze's own opening. */
    /* Printed on the UTC day the log is grouped by (see localDayKey), as
       every date on the site is. A bare YYYY-MM-DD stays the calendar day
       it names. */
    function whatsNewDate(value) {
        // A month with no day is formatMazeDate's to say ("May 2024").
        if (/^\d{4}-\d{2}$/.test(String(value || ""))) return formatMazeDate(value);
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDayKey(value));
        if (!m) return formatMazeDate(value);
        return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12))
            .toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    }

    function whatsNewDatesHtml(n) {
        if (!showWhatsNew || !n.archivedAt) return "";
        const parts = [
            `<span class="row-when-item">Archived: ${escapeHtml(whatsNewDate(n.archivedAt))}</span>`
        ];
        // Only when it is genuinely later than the day it arrived: an edit
        // made an hour after cataloguing is part of cataloguing it.
        // Local days, as the caption decides it — see whatsNewItems.
        if (n.updatedAt && localDayKey(n.updatedAt) > localDayKey(n.archivedAt)) {
            parts.push(`<span class="row-when-item">Edited: ${escapeHtml(whatsNewDate(n.updatedAt))}</span>`);
        }
        // No separator glyph between them: a bullet or a dash would have to
        // borrow another face to render at all (Volter Goldfish draws both
        // as pictures), and this line is meant to be one font throughout.
        // The gap between the two items does the separating.
        return `<p class="row-when">${parts.join("")}</p>`;
    }

    /* ---------- What's New, as an update log ----------

       This used to draw the same .chrome-list-row the archive draws, with
       two extra dates on it — which is exactly why it was confusing: the
       view that answers "what has changed lately" looked identical to the
       view that answers "what is there". Nothing on screen said you had
       gone anywhere.

       So it renders its own shape, the way the Timeline and the furni
       browser do. Grouped under the day it happened, each line captioned
       with what happened rather than with what the thing is, and strung on
       a rule down the left so it reads down the page as a sequence of
       events rather than across as a catalogue of objects. */

    /* What an edit actually did, in a few words.

       The keys are written by netlify/functions/_changes.js at the moment of
       the save, because that is the only moment both versions of a record
       exist. The WORDING lives here rather than there on purpose: a stored
       sentence would have to be migrated to be rewritten, and a stored key
       only has to be re-read.

       Every key the server can emit has a line. A key with no line here is
       skipped rather than printed raw — a log reading "ecSeason" helps
       nobody — but that is a fallback, not a plan: anything added to GROUPS
       there wants a row here. */
    const CHANGE_WORDS = {
        "imagery-added": "Added room imagery",
        "imagery": "Room imagery updated",
        /* The thumbnail is the picture a record is LISTED under; the entrance
           and finish are pictures of the maze. They shared a line until an
           event whose promo image changed was told its entrance had. */
        "thumb": "Thumbnail updated",
        "furni": "Updated furni listing",
        "markers": "Entrance or finish updated",
        "status": "Status changed",
        "difficulty": "Difficulty re-rated",
        "tags": "Tags updated",
        "dates": "Dates updated",
        "links": "Links updated",
        "text": "Changes made to texts",
        "details": "Details updated",
        // A guide's own (netlify/functions/guides.js); "text" above is shared.
        "sections": "Sections rewritten",
        "images": "Pictures updated",
    };

    /* The word at the head of each entry. News and Note are the Warren's own
       (WHAT'S NEW, BY HAND). */
    // And Article (2 Nov 2026): an article's entry, in a rose of its own.
    const LOG_VERBS = { added: "Added", updated: "Updated", news: "News", note: "Note", article: "Article" };
    /* A post's own label (27 Oct 2026, the owner's; badge in
       netlify/functions/whats-new.js): another of these words and its
       colour, or words typed in the Warren (badgeText) in the kind's. Only
       the label: the entry is still news or a note in every other way. */
    const logBadgeClass = n => (n.badge && LOG_VERBS[n.badge] ? n.badge : n.activity);

    /* THE LOG'S PICTURES, ZOOMED INTO THE MIDDLE (4 Oct 2026, the owner's).
       A room screenshot at 34x24 was a smear: it was fetched as a 160px
       SQUARE, cropped a second time to the box's wider shape, and shrunk
       with pixelated scaling, which keeps one pixel in five and drops the
       rest. Now it is fetched already in the box's shape at six times its
       size (204x144), drawn at twice the box (68x48) with ordinary smooth
       scaling, and the frame shows the middle half of it — the room at 2x,
       so the furni can be made out at this size. A guide's picture is pixel
       art and is left as it was (guideLogThumb). A news picture is usually
       a graphic — a logo, a banner — rather than a room, so it is shown
       whole, shrunk smoothly: through the image service in the box's shape
       when it is one of ours, as it is when it is from another site. */
    function logThumbHtml(n) {
        const attrs = 'alt="" loading="lazy" decoding="async"';
        if (n.isGuide) return `<img class="updatelog-thumb" src="${escapeHtml(guideLogThumb(n.thumb))}" ${attrs}>`;
        // An article's thumbnail is drawn for it, a banner as often as a room: whole, as a news picture is.
        if (n.isArticle) return `<img class="updatelog-thumb is-smooth" src="${escapeHtml(imgCdn(n.thumb, 102, null, 75))}" ${attrs}>`;
        if (n.isPost) {
            const t = String(n.thumb);
            // Our own file, already the box's shape at four times its size.
            if (t === NEWS_THUMB) return `<img class="updatelog-thumb is-smooth" src="${t}" ${attrs}>`;
            return `<img class="updatelog-thumb is-smooth" src="${escapeHtml(/^\/(?![\/\\])/.test(t) ? imgCdn(t, 102, null, 75) : t)}" ${attrs}>`;
        }
        return `<span class="updatelog-thumb-crop"><img class="updatelog-thumb-zoom" src="${escapeHtml(imgCdn(n.thumb, 204, 144, 75))}" ${attrs}></span>`;
    }

    /* EVERY CHANGE, TWO TO A LINE. The list is ordered by the server with
       pictures and furni first, so the first line is the one a reader would
       have picked out anyway, and anything more wraps onto the lines below.

       It used to be one line: the first two, then "+1 more". That told a
       reader something else had changed and kept back what — Twister Maze
       read "Added room imagery · Updated furni listing · +1 more" — when the
       word it was hiding would have fitted on the next line. Each line is its
       own row in .updatelog-what's column, so it keeps the row's ellipsis on
       a narrow screen rather than wrapping mid-phrase.

       Nothing at all for a record with no `changes` field, which is every
       record edited before this existed and every record only ever added.
       An absent line is honest; inventing "Updated" for them would be the
       log telling somebody something it does not know. */
    function changeLineHtml(n) {
        const keys = Array.isArray(n.changes) ? n.changes : [];
        const words = keys.map(k => CHANGE_WORDS[k]).filter(Boolean);
        if (!words.length) return "";

        const lines = [];
        for (let i = 0; i < words.length; i += 2) lines.push(words.slice(i, i + 2).join(" · "));
        return lines.map(line => `<span class="updatelog-change">${escapeHtml(line)}</span>`).join("");
    }

    /* The log is grouped and headed by the VISITOR'S day, not UTC's.

       It was UTC throughout — the grouping sliced the ISO string and
       "Today" was today in Greenwich — so for a UK reader, an hour of every
       summer night belonged to the wrong day: something catalogued at
       00:30 BST was filed under yesterday and headed "Yesterday" while it
       was, to them, today. Every other timezone was out by more. What a
       reader means by "today" is their own, so both the grouping key and
       the labels were made local; the formatting stays en-GB.

       UTC again (4 Nov 2026, the owner's): a list card used the reader's
       zone and its article UTC, so near midnight they named different days.
       Every date on the site is now the one UTC day.

       A bare date with no time (the fallback for records older than the
       createdAt stamp — see whatsNewItems) is a calendar day already, not
       an instant, and is kept exactly as written: read as an instant it is
       midnight UTC, which west of Greenwich is the evening before. */
    function localDayKey(value) {
        const s = String(value || "");
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
        const d = new Date(s);
        if (isNaN(d)) return s.slice(0, 10);
        const pad = x => String(x).padStart(2, "0");
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    }

    function logDayLabel(day) {
        const now = new Date();
        const today = localDayKey(now.toISOString());
        const y = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1, 12));
        const yesterday = localDayKey(y.toISOString());
        if (day === today) return "Today";
        if (day === yesterday) return "Yesterday";
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
        if (!m) return day;
        const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
        // The year only where it is not this one — on a log that mostly
        // covers recent weeks, repeating it on every heading is noise.
        const sameYear = day.slice(0, 4) === today.slice(0, 4);
        return d.toLocaleDateString("en-GB", {
            weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
            ...(sameYear ? {} : { year: "numeric" })
        });
    }

    /* The log's headings say "Today" and "Yesterday", which are only true
       on the day they were drawn. Left open over midnight, the log went on
       calling yesterday "Today" until something else happened to redraw
       it. So the reader's day is noted at each draw and checked once a
       minute while the log is showing; when it has turned over, the log is
       drawn again in place (keeping focus and scroll, as any unasked-for
       render must). A minute late at midnight is fine; a day late is not.
       The opening view the same since 18 Dec 2026 (the bug scan): its cards
       kept "Added today" on yesterday's. Its daily games' lines are looked at
       each time as well, since the games keep their own clock (Daily.now). */
    let dayDrawn = null;
    setInterval(() => {
        refreshSideMenu();
        if (!(showWhatsNew || showOpening) || !dayDrawn) return;
        if (localDayKey(new Date().toISOString()) !== dayDrawn) renderInPlace();
        else refreshOpeningGames();
    }, 60000);

    function renderWhatsNew() {
        dayDrawn = localDayKey(new Date().toISOString());
        const items = whatsNewItems().filter(matchesQuery);
        currentItems = items;

        if (!items.length) {
            grid.innerHTML = "";
            emptyEl.textContent = query.trim()
                ? "Nothing new matches your search."
                : "Nothing has been added yet.";
            emptyEl.style.display = "block";
            return;
        }
        emptyEl.style.display = "none";

        // Already ordered newest first by whatsNewItems, so walking it in
        // order and starting a new group each time the day changes keeps
        // that order without sorting anything twice.
        const days = [];
        items.forEach((n, i) => {
            const day = localDayKey(n.activityAt);
            const last = days[days.length - 1];
            if (!last || last.day !== day) days.push({ day, entries: [{ n, i }] });
            else last.entries.push({ n, i });
        });

        grid.innerHTML = `
            <p class="updatelog-intro">What's been added, changed and announced on Maze Rats, most recent first.</p>
            <div class="updatelog">
                ${days.map(group => `
                    <section class="updatelog-day">
                        <h3 class="updatelog-date">
                            <span>${escapeHtml(logDayLabel(group.day))}</span>
                            <span class="updatelog-count">${group.entries.length}</span>
                        </h3>
                        <ul class="updatelog-entries">
                            ${group.entries.map(({ n, i }) => `
                                <li>
                                    <${n.isPost && !n.link ? "div" : 'button type="button"'} class="updatelog-entry${n.isPost && !n.link ? " is-static" : ""}" data-log-index="${i}" data-record-id="${escapeHtml(n.id || "")}" data-focus-key="${escapeHtml(n.isPost ? "post:" + n.postId : n.isNote ? "note:" + n.postId : n.isArticle ? "article:" + n.id : n.logKey || recordKey(n))}">
                                        <span class="updatelog-verb is-${logBadgeClass(n)}${n.badgeText ? " is-custom" : ""}">${n.badgeText ? escapeHtml(n.badgeText) : LOG_VERBS[logBadgeClass(n)] || "Added"}</span>
                                        ${n.thumb
                                            /* A guide's picture is pixel art, so it is never put
                                               through the 160px crop maze screenshots get. It
                                               was the full upload (450KB for a 34px square); now
                                               it is a whole-number PNG scale-down, as on the
                                               Guides window's cards (GuideText.thumbSrc, 30 Sept
                                               2026). 60px wide covers the 34x24 box for pictures
                                               up to 2.5 times wider than tall. .updatelog-thumb
                                               sizes both. */
                                            ? logThumbHtml(n)
                                            : `<span class="updatelog-thumb is-blank" aria-hidden="true"></span>`}
                                        <span class="updatelog-what">
                                            <span class="updatelog-name">${escapeHtml(n.name || "")}</span>
                                            <span class="updatelog-meta">${escapeHtml(n.isPost ? "Site news" : n.isArticle ? "Article" + (n.author ? ` · by ${n.author}` : "") : n.isGuide
                                                ? "Guide" + (n.category ? ` · ${n.category}` : "")
                                                : (n.isEvent ? "Event" : isHallway(n) ? "Hallway" : "Maze")
                                                    + (n.owner ? ` · ${n.owner}` : "")
                                            )}</span>
                                            ${n.noteText ? `<span class="updatelog-text">${escapeHtml(n.noteText)}</span>`
                                                : n.customChange ? `<span class="updatelog-change">${escapeHtml(n.customChange)}</span>`
                                                : n.activity === "updated" ? changeLineHtml(n) : ""}
                                        </span>
                                    </${n.isPost && !n.link ? "div" : "button"}>
                                </li>`).join("")}
                        </ul>
                    </section>`).join("")}
            </div>`;

        /* A thumbnail that fails becomes the blank square an entry with no
           picture already shows. It was left as the browser's broken-image
           icon — the one place in the archive where a missing picture still
           looked like one, because the rows' own handling (wireThumbFadeIn)
           only ever looks for .row-thumb-img. Same complete/naturalWidth
           test as there, for the same reason: a 404 already in the cache
           fires no error event. */
        grid.querySelectorAll("img.updatelog-thumb, img.updatelog-thumb-zoom").forEach(img => {
            const blank = () => {
                const span = document.createElement("span");
                span.className = "updatelog-thumb is-blank";
                span.setAttribute("aria-hidden", "true");
                // A zoomed one's frame goes with it (logThumbHtml).
                (img.closest(".updatelog-thumb-crop") || img).replaceWith(span);
            };
            if (img.complete) {
                if (!img.naturalWidth) blank();
                return;
            }
            img.addEventListener("error", blank, { once: true });
        });

        grid.querySelectorAll(".updatelog-entry").forEach(btn => {
            btn.addEventListener("click", () => {
                const n = currentItems[Number(btn.dataset.logIndex)];
                if (n && n.isPost) {
                    /* Site news: its link, if it has one. A page of this
                       site opens in place if it is one of this page's own
                       windows or records (openSiteLinkInPlace), and is
                       otherwise visited in this tab; anywhere else opens
                       in a new one. */
                    if (!n.link) return;
                    // "//host" (and "/\host", which browsers read the same) is
                    // another site, not one of ours (4 Oct 2026, the bug scans).
                    // MazeErrors.leaving (26 Oct 2026): what fails as the page goes is not filed as an error.
                    if (/^\/(?![\/\\])/.test(n.link)) {
                        if (!openSiteLinkInPlace(n.link)) {
                            if (window.MazeErrors && typeof MazeErrors.leaving === "function") MazeErrors.leaving(n.link);
                            location.href = n.link;
                        }
                    }
                    else window.open(n.link, "_blank", "noopener");
                }
                else if (n && n.isGuide) { if (window.Guides) Guides.open(n.id); }
                else if (n && n.isArticle) { if (window.Articles) Articles.open(n.id); }
                else if (n) openModal(n);
            });
        });
    }

    /* ---------- the opening view (30 Oct 2026, the owner's) ----------

       What the archive window opens on: see showOpening. Drawn into the
       results panel like What's New and the Timeline, top to bottom:

         the spotlight     the slides the Spotlight tab holds, turning, a
                           banner under the picture saying what it shows;
         on now            live and upcoming events, three at most, only
                           while there is no spotlight (11 Dec 2026);
         recently added    the newest Added entries on What's New, four;
         today's games     Guess the Maze and Odd One Out, and the others;
         featured mazes    two picks, dealt as the Featured panel deals them;
         explore           the archive's counts and the ways into it;
         missing pieces    a word for the records that need help.

       Typing in the frame's own box (#opening-search-input) swaps all of it
       for the search's rows, mazes and events together. Sections with
       nothing to say leave themselves out. */

    // The spotlight slides as the tab's own code builds them (wireSpotlight sets this).
    let spotlightSlide = null;
    // And the picture a slide shows: one that failed to load gives way to the next (18 Dec 2026).
    let spotlightPic = null;
    // The two featured picks, kept between renders until Refresh deals again.
    let openingPicks = [];

    /* The spotlight, as a strip of its own at the head of the view. It is
       one element kept across renders (each render rebuilds the view around
       it), so its turn and its place are not lost to a status tick.
       wireSpotlight hands it the live list every time it rechecks. */
    const openingSpot = (() => {
        const TURN_MS = 7000;
        const reduced = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
        const el = document.createElement("div");
        el.className = "opening-spot";
        el.hidden = true;
        let key = "", index = 0, turn = null, paused = false, pointer = false, focused = false;
        const slides = () => [...el.querySelectorAll(".welcome-promo-slide")];
        /* THE BANNER UNDER THE PICTURE (11 Dec 2026, the owner's pick, "A"
           from the mock-ups): what the slide showing is, in one line, with a
           button to it. It stands under every slide, event or not, at one
           height, so nothing below the spotlight ever moves. Each slide has
           its own words (.opening-bar-text) and its own button label, all
           laid in the same place: the turn fades the old out and then the
           new in (css), and the button, as wide as its longest label, stays
           still. A press anywhere on it is a press on the slide. */
        let known = false;
        const bar = document.createElement("div");
        bar.className = "opening-bar";
        bar.innerHTML = `<span class="opening-bar-texts"></span><a class="view-switch-btn opening-bar-go"><span class="opening-bar-labels"></span></a>`;
        const barTexts = bar.firstElementChild, barGo = bar.lastElementChild, barLabels = barGo.firstElementChild;
        // { kind (its colour), state, what, by, label } for one slide.
        function barWords(ev) {
            if (ev._link) {
                const hall = /^\/hallway\/?(?:[?#]|$)/i.test(ev._link);
                const caption = String(ev.spotlightCaption || "").replace(/\^([^^]*)\^/g, "$1").trim();
                return { kind: "other", state: hall ? "Explore" : "Spotlight", what: caption || ev.title || "", by: "", label: hall ? "Enter" : "Open" };
            }
            if (ev._article) return { kind: "other", state: "Article", what: ev.author ? `by ${ev.author}` : ev.title || "", by: "", label: "Read article" };
            // A guide's slide (13 Dec 2026, the bug scan): it read "Coming up · Date TBC · View event".
            if (ev._guide) return { kind: "other", state: "Guide", what: ev.title || "", by: "", label: "Read guide" };
            const status = eventStatus(ev);
            const host = normalize(ev, true).owner;
            const by = host ? `by ${host}` : "";
            if (status !== "live" && status !== "upcoming") {
                const end = new Date(ev.endDate || ev.date || "");
                const day = isNaN(end) ? "" : end.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
                return { kind: "other", state: "Past event", what: day ? `Ended ${day}` : "", by, label: "View event" };
            }
            return status === "live"
                ? { kind: "live", state: "Live now", what: openingWhen(ev).replace(/^On now$/, ""), by, label: "View event" }
                : { kind: "soon", state: "Coming up", what: openingWhen(ev), by, label: "View event" };
        }
        /* Written again at every recheck (20 seconds: "Ends in 40 minutes"
           counts down, an event goes live), and only where the words differ. */
        function fillBar() {
            const set = (node, words) => { if (node.textContent !== words) node.textContent = words; node.hidden = !words; };
            shown.forEach((ev, i) => {
                const text = barTexts.children[i], label = barLabels.children[i];
                if (!text || !label) return;
                const w = barWords(ev);
                if (text.dataset.kind !== w.kind) text.dataset.kind = w.kind;
                set(text.children[0], w.state);
                set(text.children[1], w.what);
                set(text.children[2], w.by);
                set(label.firstElementChild, w.label);
            });
        }
        function buildBar() {
            barTexts.replaceChildren(...shown.map(() => {
                const t = document.createElement("span");
                t.className = "opening-bar-text";
                t.innerHTML = `<span class="opening-bar-state"></span><span class="opening-bar-what"></span><span class="opening-bar-by"></span>`;
                return t;
            }));
            barLabels.replaceChildren(...shown.map(() => {
                const l = document.createElement("span");
                l.className = "opening-bar-label";
                l.innerHTML = `<span></span><span class="chrome-go-arrow" aria-hidden="true"></span>`;
                return l;
            }));
            fillBar();
        }
        bar.addEventListener("click", e => {
            // A new tab, if that is what was asked for: the button is a real link.
            if (e.target.closest("a") && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
            e.preventDefault();
            const a = slides()[index];
            if (a) a.click();
        });
        /* WHERE EACH CAPTION SITS (30 Oct 2026, the owner's): on a computer,
           where the landing page puts it (the event's spotlightCaptionAt);
           on a phone, the homepage's own position (spotlightCaptionAtHome,
           else the landing page's), as the spotlight tab has it. Again when
           the window crosses the phone width: 640px, FEATURED_PHONE_MAX's
           number (declared further down, after this has already run). */
        const phone = window.matchMedia ? window.matchMedia("(max-width: 640px)") : null;
        let shown = [];
        function placeCaptions() {
            const onPhone = !!(phone && phone.matches);
            slides().forEach(a => {
                const ev = shown.find(e => e.id === a.dataset.id);
                const cta = a.querySelector(".welcome-promo-cta");
                if (!ev || !cta) return;
                const at = onPhone ? (ev.spotlightCaptionAtHome || ev.spotlightCaptionAt) : ev.spotlightCaptionAt;
                cta.classList.toggle("is-top", at === "top");
            });
        }
        if (phone && typeof phone.addEventListener === "function") phone.addEventListener("change", placeCaptions);
        function show(i) {
            const all = slides();
            if (!all.length) return;
            index = ((i % all.length) + all.length) % all.length;
            all.forEach((s, n) => {
                const on = n === index;
                s.classList.toggle("is-shown", on);
                s.tabIndex = on ? 0 : -1;
                s.setAttribute("aria-hidden", on ? "false" : "true");
            });
            [barTexts, barLabels].forEach(box => [...box.children].forEach((t, n) => t.classList.toggle("is-shown", n === index)));
            const to = all[index], words = barLabels.children[index];
            barGo.href = to.href;
            if (to.target) { barGo.target = to.target; barGo.rel = to.rel; }
            else { barGo.removeAttribute("target"); barGo.removeAttribute("rel"); }
            barGo.setAttribute("aria-label", `${words ? words.textContent : "Open"}: ${(shown[index] && shown[index].title) || "Spotlight"}${to.target ? " (opens in a new tab)" : ""}`);
            el.querySelectorAll(".welcome-promo-dot").forEach((d, n) => {
                d.classList.toggle("is-on", n === index);
                if (n === index) d.setAttribute("aria-current", "true");
                else d.removeAttribute("aria-current");
            });
        }
        /* Turns while it is on screen and nobody is pointing at it, reading it or behind a window.
           NO TIMER AT ALL WHILE NOBODY CAN SEE IT (31 Oct 2026, the bug scan):
           the opening view swapped for another (the strip is taken out of the
           page), scrolled out of the panel, or the tab in the background. It
           used to wake every 7 seconds regardless, to do nothing. Back on
           screen it starts a fresh 7 seconds, as it does after a pointer leaves. */
        let onScreen = typeof IntersectionObserver !== "function";
        if (!onScreen) {
            new IntersectionObserver(entries => {
                onScreen = entries[entries.length - 1].isIntersecting;
                schedule();
            }).observe(el);
        }
        document.addEventListener("visibilitychange", () => schedule());
        function schedule() {
            clearTimeout(turn);
            turn = null;
            if (!onScreen || document.hidden || paused || slides().length < 2 || (reduced && reduced.matches)) return;
            turn = setTimeout(() => {
                const covered = !!document.querySelector(".modal-overlay.open");
                if (el.isConnected && !pointer && !focused && !covered && !document.hidden) show(index + 1);
                schedule();
            }, TURN_MS);
        }
        function update(list) {
            if (!spotlightSlide) return;
            const next = JSON.stringify(list.map(ev => [ev.id, spotlightPic(ev), ev.spotlightCaption || "", ev.spotlightColour || "", ev.spotlightCaptionAtHome || "", ev.spotlightCaptionAt || "", ev.title || "", ev.slug || "", ev._link || ""]));
            el.hidden = !list.length;
            // Which records it holds decides what is drawn under it (see renderOpening's `now` and `added`).
            const ids = JSON.stringify(list.map(ev => ev.id));
            const moved = !known || ids !== JSON.stringify(shown.map(ev => ev.id));
            known = true;
            if (next === key) {
                shown = list;
                fillBar();
                if (moved) openingSpotChanged();
                return;
            }
            key = next;
            const was = el.querySelector(".welcome-promo-slide.is-shown");
            const wasId = was ? was.dataset.id : "";
            const frame = document.createElement("div");
            frame.className = "spotlight-frame";
            frame.append(...list.map(ev => spotlightSlide(ev)));
            if (list.length > 1) {
                const dots = document.createElement("span");
                dots.className = "welcome-promo-dots";
                list.forEach((ev, i) => {
                    const d = document.createElement("button");
                    d.type = "button";
                    d.className = "welcome-promo-dot";
                    d.setAttribute("aria-label", `Show spotlight ${i + 1} of ${list.length}`);
                    d.addEventListener("click", () => { paused = true; clearTimeout(turn); show(i); });
                    dots.appendChild(d);
                });
                frame.appendChild(dots);
            }
            // A custom slide's caption is the banner's words: not over the picture as well.
            list.forEach((ev, i) => { const cta = ev._link && frame.children[i].querySelector(".welcome-promo-cta"); if (cta) cta.remove(); });
            // What the keyboard was on goes with the old slides: the banner's button, or the slide (18 Dec 2026, the bug scan).
            const held = el.contains(document.activeElement) ? document.activeElement : null;
            el.replaceChildren(frame, bar);
            shown = list;
            buildBar();
            placeCaptions();
            const keep = list.findIndex(ev => ev.id === wasId);
            show(keep >= 0 ? keep : 0);
            if (held) {
                const to = held === barGo ? barGo : el.querySelector(".welcome-promo-slide.is-shown");
                if (to) to.focus({ preventScroll: true });
                if (!el.contains(document.activeElement)) focused = false;
            }
            schedule();
            if (moved) openingSpotChanged();
        }
        el.addEventListener("pointerenter", e => { pointer = e.pointerType !== "touch"; });
        el.addEventListener("pointerleave", () => { pointer = false; });
        el.addEventListener("focusin", e => { try { focused = e.target.matches(":focus-visible"); } catch (x) { focused = true; } });
        el.addEventListener("focusout", e => { if (!el.contains(e.relatedTarget)) focused = false; });
        /* The slide takes focus before the event window opens from it (31 Oct
           2026, the bug scan): Safari, and a click made in script, leave a
           pressed link unfocused, so the window remembered <body> as what
           opened it and handed focus to the archive window on close instead
           of back to this slide. Runs before the page's link handler (on
           document) opens the window. */
        el.addEventListener("click", e => {
            const a = e.target.closest(".welcome-promo-slide");
            if (!a) return;
            if (document.activeElement !== a) a.focus({ preventScroll: true });
            if (window.Track) Track.event("opening", "spotlight");
        });
        if (reduced && typeof reduced.addEventListener === "function") reduced.addEventListener("change", schedule);
        // has: whether a record is among the slides, by its slide's id ("article:" before an article's).
        return { el, update, known: () => known, any: () => shown.length > 0, has: id => shown.some(ev => ev.id === id) };
    })();
    function openingSpotChanged() {
        if (dataLoaded && showOpening && !query.trim()) renderInPlace();
    }

    // "Ends in 3 days" for a live event of more than a day, else its start
    // ("Starts Sat 31 Oct, 17:00 UTC"): the header ticker's rule (endsIn in js/site.js).
    function openingWhen(raw) {
        const DAY = 24 * 60 * 60 * 1000;
        const start = new Date(raw.date), end = new Date(raw.endDate || "");
        if (eventStatus(raw) === "live") {
            if (!isNaN(start) && !isNaN(end) && end - start > DAY) {
                const left = end - Date.now();
                const say = (n, unit) => `Ends in ${n} ${unit}${n === 1 ? "" : "s"}`;
                if (left >= DAY) return say(Math.round(left / DAY), "day");
                if (left >= 3600000) return say(Math.floor(left / 3600000), "hour");
                return say(Math.max(1, Math.floor(left / 60000)), "minute");
            }
            return "On now";
        }
        // "Date TBC", as the header and the rows say it (20 Nov 2026, the scan).
        if (isNaN(start)) return "Date TBC";
        const day = start.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
        const time = start.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
        return `Starts ${day}, ${time} UTC`;
    }

    /* "Ends in N" KEPT CURRENT (31 Oct 2026, the bug scan): the On now rows
       were only drawn again when an event's status changed, so "Ends in 40
       minutes" could sit there for the best part of an hour. Every 30
       seconds while the rows are in the page and the tab is in front, each
       row's words are worked out again and changed only if they differ (the
       rows themselves stay, so focus and hover are not disturbed). Stops by
       itself once the opening view is gone; a hidden tab waits, and is
       brought up to date the moment it is shown again. */
    let openingNowRaw = [];
    let openingWhenTimer = null;
    function tickOpeningWhen() {
        clearTimeout(openingWhenTimer);
        openingWhenTimer = null;
        const rows = grid.querySelectorAll(".opening-now-row");
        if (!rows.length || document.hidden) return;
        rows.forEach(b => {
            const raw = openingNowRaw[Number(b.dataset.now)];
            const sub = b.querySelector(".opening-sub");
            const words = sub && sub.firstChild;
            if (!raw || !words || words.nodeType !== Node.TEXT_NODE) return;
            const said = openingWhen(raw);
            if (words.nodeValue !== said) words.nodeValue = said;
        });
        openingWhenTimer = setTimeout(tickOpeningWhen, 30000);
    }
    document.addEventListener("visibilitychange", tickOpeningWhen);

    // A section's heading: its name, a dotted rule, and where "more" goes.
    /* Explore's two icons (30 Oct 2026, the owner's: "a chair" for Furni,
       "a calendar" for the Timeline): pixel art, one pixel to a CSS pixel,
       each drawn in the button's amber with a 1px black outline worked out
       around the shape, as the site's other small pixel marks are. a: the
       amber, w: the parchment (a lit face), d: black inside the shape. */
    function pixelIcon(rows) {
        const H = rows.length, W = rows[0].length;
        const at = (x, y) => (y >= 0 && y < H && x >= 0 && x < W ? rows[y][x] : ".");
        // w through its own variable, so a palette that turns parchment dark (Christmas light mode) can keep it light.
        const fill = { a: "currentColor", w: "var(--x-ico-lit, var(--parchment))", d: "#000" };
        let rects = "";
        for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) {
            const c = at(x, y);
            if (c !== ".") { rects += `<rect x="${x + 1}" y="${y + 1}" width="1" height="1" fill="${fill[c]}"/>`; continue; }
            // The outline: any empty pixel touching the shape, corners included.
            let near = false;
            for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy) !== ".") { near = true; break; }
            if (near) rects += `<rect x="${x + 1}" y="${y + 1}" width="1" height="1" fill="#000"/>`;
        }
        return `<svg width="${W + 2}" height="${H + 2}" viewBox="0 0 ${W + 2} ${H + 2}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${rects}</svg>`;
    }
    const OPENING_ICON = {
        // A chair, front on, as the plainest chair icons draw it: a back with its panel lit, a lit seat wider than the back, two legs.
        chair: pixelIcon([
            "..aaaaaaaa..",
            "..awwwwwwa..",
            "..awwwwwwa..",
            "..awwwwwwa..",
            "..awwwwwwa..",
            "..aaaaaaaa..",
            "aaaaaaaaaaaa",
            "awwwwwwwwwwa",
            "aaaaaaaaaaaa",
            ".aa......aa.",
            ".aa......aa.",
            ".aa......aa."
        ]),
        // A calendar: two rings over an amber header, a page of day squares in four columns.
        calendar: pixelIcon([
            "..a.......a..",
            "aaaaaaaaaaaaa",
            "aaaaaaaaaaaaa",
            "wwwwwwwwwwwww",
            "wddwddwddwddw",
            "wddwddwddwddw",
            "wwwwwwwwwwwww",
            "wddwddwddwddw",
            "wddwddwddwddw",
            "wwwwwwwwwwwww"
        ])
    };

    function openingHead(title, more, go) {
        return `<div class="opening-head"><h3 class="opening-head-title">${escapeHtml(title)}</h3><span class="opening-head-rule" aria-hidden="true"></span>`
            + (more ? `<button type="button" class="opening-more" data-go="${escapeHtml(go)}" data-focus-key="${escapeHtml("opening-head:" + go)}" data-track="opening" data-track-label="${escapeHtml(go)}">${escapeHtml(more)}<span class="opening-more-arrow" aria-hidden="true"></span></button>` : "")
            + `</div>`;
    }

    /* The games' pictures, chosen by hand (30 Oct 2026, the owner's): a room
       by its maze and its place in that maze's gallery, so a re-upload keeps
       the choice. Guess the Maze's is blurred behind its question mark: Alt
       Maze's sixth room, Mode Paths. Odd One Out's four were picked because
       the room fills the picture, edge to edge, so no black shows in the
       squares; the third, The Little Maze's Miftah Madness among Laberinto
       Cooperativo's three, is outlined as the odd one. */
    const OPENING_GUESS_ROOM = { maze: "alt-maze", room: 5 };
    const OPENING_ODD_ROOMS = [
        { maze: "laberinto-cooperativo", room: 0 },
        { maze: "laberinto-cooperativo", room: 1 },
        { maze: "the-little-maze", room: 1 },
        { maze: "laberinto-cooperativo", room: 2 }
    ];
    function openingRoomPicture(pick) {
        const maze = ROOMS.find(r => r && r.id === pick.maze);
        const g = maze && Array.isArray(maze.gallery) ? maze.gallery[pick.room] : null;
        return (g && (typeof g === "string" ? g : g.image)) || "";
    }

    /* RECENTLY ADDED, BY HAND (12 Dec 2026, the owner's): the Warren's pins
       and hidden (settings.recentAdded; Controls › Recently added). Pinned
       ones come first, in their order, whatever their age, and even when the
       spotlight shows them too: pinning is asking for it. The newest fill the
       places left, as before, less any hidden here. */
    /* And since the same day: shown (in its place even when the spotlight or
       On now has it), skipAbove (false: skip nothing for that) and kinds
       (which kinds fill the places by themselves). */
    const RECENT_SLOTS = 4;
    const RECENT_KINDS = ["maze", "event", "guide", "article"];
    let recentAdded = { pins: [], hidden: [], shown: [], skipAbove: true, kinds: RECENT_KINDS };
    function recentAddedItems(above) {
        const all = whatsNewItems();
        const pinKeys = recentAdded.pins.map(p => p && p.key).filter(Boolean);
        const hidden = new Set(recentAdded.hidden);
        const shown = new Set(recentAdded.shown || []);
        const kinds = new Set(Array.isArray(recentAdded.kinds) ? recentAdded.kinds : RECENT_KINDS);
        const pinned = pinKeys.map(k => recentRecord(k, all)).filter(Boolean);
        const seen = new Set(pinned.map(recordKey));
        const auto = all.filter(n => {
            if (!(n.activity === "added" || n.isArticle) || n.isPost || n.isNote) return false;
            const k = recordKey(n);
            if (!kinds.has(k.slice(0, k.indexOf(":")))) return false;
            if (recentAdded.skipAbove !== false && !shown.has(k) && above(n)) return false;
            if (hidden.has(k) || seen.has(k)) return false;
            seen.add(k);
            return true;
        });
        return pinned.concat(auto).slice(0, RECENT_SLOTS);
    }
    /* A pinned key as a card. A maze or event on the day it was added, as its
       Added entry reads, even when its latest entry is an update or What's
       New hides it; a guide or an article as its log entry, else as built
       from the record itself. Gone from the archive: nothing, and it is
       skipped. */
    function recentRecord(key, all) {
        const [kind, ...rest] = String(key).split(":");
        const id = rest.join(":");
        if (kind === "maze" || kind === "event") {
            const isEvent = kind === "event";
            const raw = (isEvent ? EVENTS : ROOMS).find(r => r && r.id === id);
            if (!raw || (!isEvent && isHallway(raw))) return null;
            return Object.assign(normalize(raw, isEvent), { activityAt: archivedAt(raw, isEvent), activity: "added" });
        }
        const hit = all.find(n => recordKey(n) === key);
        if (hit) return hit;
        if (kind === "guide") {
            const g = guideLogItems().find(x => x.n.id === id);
            return g ? g.n : null;
        }
        if (kind === "article" && window.Articles && Articles.loaded()) {
            const a = Articles.list().find(x => x && x.id === id);
            if (!a) return null;
            return { isArticle: true, id: a.id, name: a.title || "", thumb: Articles.thumbOf(a), author: a.author || "", activityAt: String(a.publishedAt || ""), activity: "article" };
        }
        return null;
    }

    /* A Recently added card's two dates, each named (30 Oct 2026, the
       owner's): when the thing itself was, as the archive's rows word it,
       and when it reached the archive: ["Event 31 Oct 2026", "Added 28 Oct"],
       ["Opened Jun 2024", "Added 3 Oct"], ["Guide", "Added today"]. Side by
       side with a dot between, or one to a line on a phone (css). */
    function openingCardWhen(n) {
        const at = new Date(n.activityAt);
        const day = logDayLabel(localDayKey(n.activityAt));
        /* The year only when it isn't this one (20 Nov 2026, the scan: at
           1280 "Added 28 Oct / 2026" left the year alone on a third line). */
        const thisYear = !isNaN(at) && at.getUTCFullYear() === new Date().getUTCFullYear();
        const added = "Added " + (/^(Today|Yesterday)$/.test(day) ? day.toLowerCase()
            : isNaN(at) ? day : at.toLocaleDateString("en-GB", Object.assign({ day: "numeric", month: "short", timeZone: "UTC" }, thisYear ? {} : { year: "numeric" })));
        if (n.isGuide) return ["Guide", added];
        // An article's day is the one it went out (its What's New day).
        if (n.isArticle) return ["Article", added.replace(/^Added/, "Published")];
        if (n.isEvent) {
            const start = n.dateValue ? formatUtcParts(n.dateValue) : null;
            return [start ? `Event ${start.date}` : "Event date TBC", added];
        }
        return n.dateValue ? [`Opened ${formatMazeDate(n.dateValue)}`, added] : [added];
    }

    /* "Archived" rather than "New" on Recently added (30 Oct 2026, the
       owner's): for something old that has only now reached the archive, so
       a past event or a maze from last year does not read as just made. An
       event that had ended by the day it was added; a maze that was closed,
       or had opened more than a month before. */
    function openingIsOld(n) {
        // By id when the copy has no _raw (an "Added" entry from
        // earlierEntries is an Object.assign copy), as applyFilterChip does.
        const raw = n && (n._raw || (n.id && (n.isEvent ? EVENTS : ROOMS).find(r => r && r.id === n.id)));
        const addedAt = Date.parse(n && n.activityAt);
        if (!raw || isNaN(addedAt) || n.isGuide || n.isArticle) return false;
        if (n.isEvent) {
            const end = Date.parse(raw.endDate || raw.date || "");
            return !isNaN(end) && end < addedAt;
        }
        if (roomStatus(raw) === "closed") return true;
        const opened = Date.parse(raw.added || "");
        return !isNaN(opened) && addedAt - opened > 30 * 86400000;
    }

    /* "New article" only for two weeks (4 Dec 2026, the owner's, from the
       bug scan): an article stays on Recently added until something newer
       pushes it out, so after 14 days from going out its flag says just
       "Article". Never "Archived": it was new to the site when it went out.
       (js/welcome.js has no such flag: its article slides say no "New".) */
    const ARTICLE_NEW_DAYS = 14;
    function openingArticleIsOld(n) {
        const at = Date.parse(n && n.activityAt);
        return !isNaN(at) && Date.now() - at > ARTICLE_NEW_DAYS * 86400000;
    }

    /* The published articles the search matches (2 Nov 2026), newest first,
       as the search reads any record: their words (the text's too) and their
       author as "by:". Hidden from What's New or not: it is still an article. */
    function openingArticleHits() {
        return articleRowItems().filter(matchesQuery);
    }

    /* Every published article as a row's record, newest first: the search's
       hits above and the Articles list (renderArticles) read the same. Its
       linked event and maze are looked up in the archive for their names. */
    function articleRowItems() {
        const list = window.Articles && Articles.loaded() ? Articles.list() : [];
        return list.map(a => {
            const ev = a.eventId ? EVENTS.find(e => e && e.id === a.eventId) : null;
            const mz = a.mazeId ? ROOMS.find(r => r && r.id === a.mazeId) : null;
            const d = new Date(a.publishedAt);
            return {
                isArticle: true, id: a.id, name: a.title || "", owner: a.author || "",
                thumb: Articles.thumbOf(a),
                author: a.author || "",
                day: isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
                summary: typeof GuideText !== "undefined" ? GuideText.plain(a.summary || "") : String(a.summary || ""),
                links: [ev && ev.title ? `Event: ${ev.title}` : "", mz && mz.name ? `Maze: ${mz.name}` : ""].filter(Boolean),
                _haystack: [a.title, a.summary, a.author, "article", articleWords(a)].join(" ").toLowerCase()
            };
        });
    }

    /* An article as one of the archive's rows: the writer where a maze's
       builder is, the day it went up where an event's date is, its summary
       where a description is, and the event or maze it is about where the
       tags are. `track` is the label js/track.js counts the press under. */
    function articleRowHtml(n, track) {
        const dot = n.author && n.day ? `<span class="row-date-dot" aria-hidden="true">•</span>` : "";
        return `
                <div class="chrome-list-row featured art-row" data-article-hit="${escapeHtml(n.id)}" data-focus-key="${escapeHtml("article:" + n.id)}" tabindex="0" role="button" aria-label="Read ${escapeHtml(n.name || "the article")}" data-track="${escapeHtml(track)}" data-track-label="article">
                    <div class="row-thumb">
                        ${n.thumb ? `<div class="row-thumb-crop"><img class="row-thumb-img" src="${rowThumbUrl(n.thumb)}" alt="" loading="lazy"></div>` : ""}
                    </div>
                    <div class="row-info">
                        <h3>${escapeHtml(n.name)}</h3>
                        <p class="row-creator">${n.author ? `by ${escapeHtml(n.author)}` : ""}${dot}${n.day ? ` <span class="row-date"><span class="row-date-part">${escapeHtml(n.day)}</span></span>` : ""}</p>
                        ${n.summary ? `<p class="row-desc">${escapeHtml(n.summary)}</p>` : ""}
                        ${n.links.length ? `<div class="row-tags">${n.links.map(t => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</div>` : ""}
                    </div>
                    <div class="row-side">
                        <span class="row-pills"><span class="status-badge art-badge">Article</span></span>
                        <span class="chrome-go">Go<span class="chrome-go-arrow" aria-hidden="true"></span></span>
                    </div>
                </div>`;
    }
    // A row opens its article in the article window, over the list.
    function wireArticleRows(container) {
        container.querySelectorAll("[data-article-hit]").forEach(row => {
            const go = () => { if (window.Articles) Articles.open(row.dataset.articleHit); };
            row.addEventListener("click", go);
            row.addEventListener("keydown", e => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                go();
            });
        });
    }

    /* The Articles list (11 Dec 2026, the owner's): the rows alone, newest
       first, in the frame. Its search box searches the whole archive, as on
       the Timeline (the opening view's box). */
    function renderArticles() {
        currentItems = [];
        const loaded = window.Articles && Articles.loaded();
        const items = articleRowItems();
        /* Try again was pressed and took the keyboard's place with it: given
           to what the answer brings (18 Dec 2026, the bug scan), unless the
           visitor has gone somewhere else meanwhile. */
        const asked = articlesAskedAgain && (!document.activeElement || document.activeElement === document.body);
        if (!items.length) {
            grid.innerHTML = "";
            if (window.Articles && !loaded && Articles.failed()) {
                // A failed read said "Loading…" for ever. The Guides list's words and button.
                emptyEl.textContent = "The articles couldn't be loaded just now. ";
                const again = document.createElement("button");
                again.type = "button";
                again.className = "guides-textbtn";
                again.dataset.focusKey = "articles:retry";
                again.textContent = "Try again";
                again.addEventListener("click", () => {
                    articlesAskedAgain = true;
                    Articles.load();
                    renderInPlace();
                });
                emptyEl.appendChild(again);
                emptyEl.style.display = "block";
                if (asked) again.focus({ preventScroll: true });
                articlesAskedAgain = false;
                return;
            }
            emptyEl.textContent = !window.Articles ? "The articles couldn't be loaded. Try refreshing the page."
                : loaded ? "There are no articles yet. Check back soon." : "Loading the articles…";
            emptyEl.style.display = "block";
            return;
        }
        articlesAskedAgain = false;
        emptyEl.style.display = "none";
        grid.innerHTML = items.map(n => articleRowHtml(n, "articles-list")).join("");
        wireArticleRows(grid);
        wireThumbFadeIn(grid);
        const first = asked ? grid.querySelector("[data-article-hit]") : null;
        if (first) first.focus({ preventScroll: true });
    }
    let articlesAskedAgain = false;

    /* TODAY'S GAMES on the opening view, as the menu words them: each daily's
       second line, by game. On their own (18 Dec 2026, the bug scan) so they
       can be written again without drawing the view again: a tile went on
       saying "Not played today" after the game under it had been played. */
    function openingGameLines() {
        const status = name => { try { return typeof window[name] === "function" ? window[name]() : null; } catch (e) { return null; } };
        const line = (s, idle, game) => !s ? idle : s.finished ? `Done today: ${dailyDonePoints(s, game)}` : s.started ? `${s.done} of ${s.total} done` : "Not played today";
        return {
            guess: line(status("GuessStatus"), "Today's five rooms", "guess"),
            odd: line(status("OddOneOutStatus"), "Spot the room that doesn't belong", "odd")
        };
    }
    function refreshOpeningGames() {
        const rows = showOpening ? grid.querySelectorAll("[data-game-line]") : [];
        if (!rows.length) return;
        const lines = openingGameLines();
        rows.forEach(el => {
            const said = lines[el.dataset.gameLine];
            if (said && el.textContent !== said) el.textContent = said;
        });
    }
    // The game's file here at last, a day finished, or its window shut (js/daily-loader.js, js/guess.js, js/oddoneout.js).
    ["mazerats:daily-loaded", "mazerats:daily-done", "mazerats:daily-closed"].forEach(name =>
        document.addEventListener(name, () => { refreshOpeningGames(); refreshSideMenu(); }));

    function renderOpening() {
        // The day its words are for: see dayDrawn.
        dayDrawn = localDayKey(new Date().toISOString());
        // Its own picks; nothing from a list left behind is reachable from here.
        currentItems = [];
        emptyEl.style.display = "none";

        /* SEARCHING: the rows, mazes then events, each kind in the list's
           own order, with a line saying how many of each. */
        if (query.trim()) {
            const mazes = sortItems(normalizeAll(kindItems("mazes"), false).filter(matchesQuery));
            const events = sortItems(normalizeAll(kindItems("events"), true).filter(matchesQuery));
            const rows = rowsHtml(mazes.concat(events), false);
            currentItems = rows.items;
            // Articles too (2 Nov 2026, the owner's), first, as rows of their own.
            const arts = openingArticleHits();
            if (!rows.items.length && !arts.length) {
                grid.innerHTML = "";
                emptyEl.textContent = "Nothing in the archive matches that. Try a builder's name, a tag or a piece of furni.";
                emptyEl.style.display = "block";
                return;
            }
            /* 20 Nov 2026, the scan: "maze" found 40 while the menu says 39 in
               all; the Hallway was counted as a maze here only. Said on its own. */
            const hall = rows.items.filter(n => !n.isEvent && isHallway(n._raw || n)).length;
            const m = rows.items.filter(n => !n.isEvent).length - hall, e = rows.items.length - m - hall;
            const parts = [arts.length ? `${arts.length} ${arts.length === 1 ? "article" : "articles"}` : "",
                m ? `${m} ${m === 1 ? "maze" : "mazes"}` : "", e ? `${e} ${e === 1 ? "event" : "events"}` : "",
                hall ? "the Hallway" : ""].filter(Boolean);
            const said = parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] : parts[0];
            // In the archive's own row, so they read as more of what was found.
            grid.innerHTML = `<p class="opening-found">${escapeHtml(said)} found</p>${arts.map(n => articleRowHtml(n, "opening")).join("")}${rows.html}`;
            wireArticleRows(grid);
            // The archive's rows only: an article's is wired above.
            wireRowActivation(grid, currentItems, ".chrome-list-row:not(.art-row)");
            wireThumbFadeIn(grid);
            return;
        }

        /* ON NOW: live first, then the soonest. Only while the spotlight has
           nothing in it (11 Dec 2026, the owner's): with one, its banner says
           when and where for the event it shows, and this list said it all
           over again. Not before the spotlight has been read, either, or the
           list would come and go as the page opens. */
        const now = !openingSpot.known() || openingSpot.any() ? [] : EVENTS.filter(e => e && isUpcomingTabEvent(e))
            .sort((a, b) => (eventStatus(a) === "live" ? 0 : 1) - (eventStatus(b) === "live" ? 0 : 1)
                || String(a.date || "~").localeCompare(String(b.date || "~")))
            .slice(0, 3);
        const nowItems = normalizeAll(now, true);

        /* RECENTLY ADDED: the log's own Added entries, so a hidden one stays
           hidden, and its articles among them (4 Dec 2026, the owner's), each
           on its What's New day, so one hidden there is not here either. Not
           what is just above already (11 Dec 2026, the owner's): a new event
           was in the spotlight, On now and here, the same thing three times.
           The next newest takes its place. */
        const nowIds = new Set(now.map(e => e.id));
        const above = n => openingSpot.has((n.isArticle ? "article:" : n.isGuide ? "guide:" : "") + n.id) || (n.isEvent && nowIds.has(n.id));
        const added = (() => {
            try { return recentAddedItems(above); } catch (e) { return []; }
        })();

        // FEATURED: two, kept until Refresh (or until one has left the archive).
        const pool = normalizeAll(sourceItems("featured"), false);
        openingPicks = openingPicks.map(old => pool.find(n => n.id === old.id)).filter(Boolean);
        if (openingPicks.length < 2) openingPicks = pickFeatured(pool, 2);
        // The Featured panel's own rows (renderFeaturedList), its difficulty colours with them (css).
        const picks = rowsHtml(openingPicks, false);

        const gameLines = openingGameLines();
        const guessArt = openingRoomPicture(OPENING_GUESS_ROOM);
        const oddArt = OPENING_ODD_ROOMS.map(openingRoomPicture).filter(Boolean);
        // Read in a try: it is declared further down this file, by the side menu.
        let ff = null, pura = "maintenance";
        try { ff = ffClosedState; pura = puraState; } catch (e) { /* not declared yet: worded as open */ }

        // EXPLORE: the counts behind each way in.
        // A hallway is browsed with the mazes but never counted as one (isHallway).
        const count = v => sourceItems(v).filter(r => !isHallway(r)).length;
        const mazeCount = ROOMS.filter(r => !isHallway(r)).length;
        /* Api's stand-in for an archive it couldn't reach is one sample maze:
           "1 mazes, 1 builders" is not a figure, so no figures at all. */
        const archiveDown = !!(Api._degraded && (Api._degraded.has("room data") || Api._degraded.has("event data")));
        const builders = new Set(ROOMS.filter(r => !isHallway(r)).flatMap(r => String((r && r.creator) || "").split(/\s*(?:,|&|\band\b)\s*/i)).map(s => s.trim().toLowerCase()).filter(Boolean)).size;
        const firstYear = ROOMS.map(r => String((r && r.added) || "").slice(0, 4)).filter(y => /^\d{4}$/.test(y)).sort()[0];
        const missing = (() => { try { return deadEndFigures(); } catch (e) { return null; } })();

        /* A guide's picture at the card's size (31 Oct 2026, the bug scan): it
           went through the What's New log's 60px copy, drawn here at up to five
           times that and blurred. GuideText.thumbSrc asks for a whole-number
           scale-down, so pixel art stays crisp; GUIDE_CARD_PX is the widest
           the art is drawn in a card. */
        const GUIDE_CARD_PX = 300;
        const thumbOf = (n, w, h) => n.isGuide
            ? (typeof GuideText !== "undefined" && GuideText.thumbSrc ? GuideText.thumbSrc(n.thumb, GUIDE_CARD_PX) : n.thumb)
            : imgCdn(n.thumb, w, h, 75);
        // The strip is the same element every time, but is out of the page for
        // a moment, which drops the keyboard's place in it (18 Dec 2026, the bug scan).
        const spotHeld = openingSpot.el.contains(document.activeElement) ? document.activeElement : null;
        grid.innerHTML = `
            <div class="opening" id="opening">
                <div class="opening-spot-slot"></div>
                ${nowItems.length ? `
                <section class="opening-section">
                    ${openingHead("On now & coming up", "All events", "events")}
                    <div class="opening-now">
                        ${nowItems.map((n, i) => `
                        <button type="button" class="opening-now-row" data-now="${i}" data-focus-key="${escapeHtml("opening:" + recordKey(n))}" data-track="opening" data-track-label="now">
                            <span class="opening-now-thumb"${n.thumb ? ` style="background-image:url('${escapeHtml(imgCdn(n.thumb, 120, 120, 75))}')"` : ""} aria-hidden="true"></span>
                            <span class="opening-now-what">
                                <span class="opening-name">${escapeHtml(n.name || "")}</span>
                                <span class="opening-sub">${escapeHtml(openingWhen(now[i]))}${n.owner ? `<span class="opening-by"> <span class="row-date-dot" aria-hidden="true">•</span> by ${escapeHtml(n.owner)}</span>` : ""}</span>
                            </span>
                            ${statusPillsHtml(n)}
                            <span class="chrome-go opening-go">Go<span class="chrome-go-arrow" aria-hidden="true"></span></span>
                        </button>`).join("")}
                    </div>
                </section>` : ""}
                ${added.length ? `
                <section class="opening-section">
                    ${openingHead("Recently added", "What's New", "whatsnew")}
                    <div class="opening-cards">
                        ${added.map((n, i) => `
                        <button type="button" class="opening-card" data-added="${i}" data-focus-key="${escapeHtml("opening-added:" + recordKey(n))}" data-track="opening" data-track-label="added">
                            <span class="opening-card-pic${n.isGuide && !n.spotPic ? " is-art" : ""}"${n.spotPic ? ` style="background-image:url('${escapeHtml(imgCdn(n.spotPic, 360, 224, 75))}')"` : n.thumb ? ` style="background-image:url('${escapeHtml(thumbOf(n, 360, 224))}')"` : ""} aria-hidden="true">
                                ${openingIsOld(n)
                                    ? `<span class="opening-flag is-archived">Archived</span>`
                                    : n.isArticle && openingArticleIsOld(n)
                                    ? `<span class="opening-flag is-article">Article</span>`
                                    : `<span class="opening-flag is-${n.isGuide ? "guide" : n.isArticle ? "article" : n.isEvent ? "event" : "maze"}">New ${n.isGuide ? "guide" : n.isArticle ? "article" : n.isEvent ? "event" : "maze"}</span>`}
                            </span>
                            <span class="opening-card-what">
                                <span class="opening-name">${escapeHtml(n.name || "")}</span>
                                ${n.owner || n.author ? `<span class="opening-sub">by ${escapeHtml(n.owner || n.author)}</span>` : ""}
                                <span class="opening-sub opening-card-when">${openingCardWhen(n).map(escapeHtml).map(s => `<span>${s}</span>`).join('<span class="opening-when-dot" aria-hidden="true"> · </span>')}</span>
                            </span>
                        </button>`).join("")}
                    </div>
                </section>` : ""}
                <section class="opening-section">
                    ${openingHead("Games", "Leaderboards", "boards")}
                    <div class="opening-games">
                        <div class="opening-game">
                            <span class="opening-game-art is-guess"${guessArt ? ` style="background-image:url('${escapeHtml(imgCdn(guessArt, 240, 140, 70))}')"` : ""} aria-hidden="true"><span>?</span></span>
                            <span class="opening-game-what">
                                <span class="opening-name">Guess the Maze <span class="side-menu-tag opening-daily">Daily</span></span>
                                <span class="opening-sub" data-game-line="guess">${escapeHtml(gameLines.guess)}</span>
                                <button type="button" class="view-switch-btn opening-play" data-game="guess" data-focus-key="opening-game:guess" data-track="opening" data-track-label="guess" aria-label="Play Guess the Maze">Play</button>
                            </span>
                        </div>
                        <div class="opening-game">
                            <span class="opening-game-art is-odd" aria-hidden="true">${oddArt.map(p => `<i style="background-image:url('${escapeHtml(imgCdn(p, 120, 120, 75))}')"></i>`).join("")}</span>
                            <span class="opening-game-what">
                                <span class="opening-name">Odd One Out <span class="side-menu-tag opening-daily">Daily</span></span>
                                <span class="opening-sub" data-game-line="odd">${escapeHtml(gameLines.odd)}</span>
                                <button type="button" class="view-switch-btn opening-play" data-game="odd" data-focus-key="opening-game:odd" data-track="opening" data-track-label="odd" aria-label="Play Odd One Out">Play</button>
                            </span>
                        </div>
                        <!-- The two that are not dailies, tiles of their own (30 Oct 2026, the
                             owner's), each on the part of its link card that shows the game. -->
                        <div class="opening-game">
                            <span class="opening-game-art is-ff" aria-hidden="true"></span>
                            <span class="opening-game-what">
                                <span class="opening-name">Fallin' Furni</span>
                                <span class="opening-sub">${ff === "coming-soon" ? "Coming soon" : ff === "maintenance" ? "Maintenance" : "Sit on every seat, in order"}</span>
                                <button type="button" class="view-switch-btn opening-play" data-game="ff" data-focus-key="opening-game:ff" data-track="opening" data-track-label="ff" aria-label="${ff === "coming-soon" ? "Take a look at" : "Play"} Fallin' Furni">${ff === "coming-soon" ? "Take a look" : "Play"}</button>
                            </span>
                        </div>
                        <div class="opening-game">
                            <span class="opening-game-art is-pura" aria-hidden="true"></span>
                            <span class="opening-game-what">
                                <span class="opening-name">Pura Panic</span>
                                <span class="opening-sub">${pura === "live" ? "Pure nostalgia, pure panic" : "Maintenance"}</span>
                                <button type="button" class="view-switch-btn opening-play" data-game="pura" data-focus-key="opening-game:pura" data-track="opening" data-track-label="pura" aria-label="Play Pura Panic">Play</button>
                            </span>
                        </div>
                    </div>
                </section>
                ${picks.items.length ? `
                <section class="opening-section">
                    ${openingHead("Featured mazes", "Refresh", "refresh")}
                    <div class="opening-featured chrome-list">${picks.html}</div>
                </section>` : ""}
                <section class="opening-section">
                    ${openingHead("Explore the archive")}
                    ${archiveDown ? "" : `<p class="opening-stats"><b>${mazeCount}</b> ${mazeCount === 1 ? "maze" : "mazes"} <span class="row-date-dot" aria-hidden="true">•</span> <b>${EVENTS.length}</b> ${EVENTS.length === 1 ? "event" : "events"} <span class="row-date-dot" aria-hidden="true">•</span> <b>${builders}</b> ${builders === 1 ? "builder" : "builders"}${firstYear ? ` <span class="row-date-dot" aria-hidden="true">•</span> since ${escapeHtml(firstYear)}` : ""}</p>`}
                    <div class="opening-explore">
                        <button type="button" data-go="open" data-focus-key="opening-go:open" data-track="opening" data-track-label="open"><span class="opening-x-n">${archiveDown ? "" : count("open")}</span>Open mazes</button>
                        <button type="button" data-go="archived" data-focus-key="opening-go:archived" data-track="opening" data-track-label="archived"><span class="opening-x-n">${archiveDown ? "" : count("archived")}</span>Archived</button>
                        <button type="button" data-go="collab" data-focus-key="opening-go:collab" data-track="opening" data-track-label="collab"><span class="opening-x-n">${archiveDown ? "" : count("collab")}</span>Collabs</button>
                        <button type="button" data-go="events" data-focus-key="opening-go:events" data-track="opening" data-track-label="events"><span class="opening-x-n">${archiveDown ? "" : EVENTS.length}</span>Events</button>
                        <button type="button" data-go="timeline" data-focus-key="opening-go:timeline" data-track="opening" data-track-label="timeline"><span class="opening-x-ico is-timeline" aria-hidden="true">${OPENING_ICON.calendar}</span>Timeline</button>
                        <button type="button" data-go="furni" data-focus-key="opening-go:furni" data-track="opening" data-track-label="furni"><span class="opening-x-ico is-furni" aria-hidden="true">${OPENING_ICON.chair}</span>Furni</button>
                    </div>
                </section>
                ${missing ? `
                <button type="button" class="opening-nudge" data-go="missing" data-focus-key="opening-go:missing" data-track="opening" data-track-label="missing">
                    <span class="opening-nudge-mark" aria-hidden="true">!</span>
                    <span><b>${missing} ${missing === 1 ? "record needs" : "records need"} your help.</b> Know a missing entrance, date or picture? <u>Missing Pieces</u></span>
                </button>` : ""}
            </div>`;

        // The spotlight strip, the same element every time.
        const slot = grid.querySelector(".opening-spot-slot");
        if (slot) slot.replaceWith(openingSpot.el);
        if (spotHeld && spotHeld.isConnected) spotHeld.focus({ preventScroll: true });

        grid.querySelectorAll(".opening-now-row").forEach(b => b.addEventListener("click", () => openModal(nowItems[Number(b.dataset.now)])));
        openingNowRaw = now;
        tickOpeningWhen();
        grid.querySelectorAll(".opening-card").forEach(b => b.addEventListener("click", () => {
            const n = added[Number(b.dataset.added)];
            if (n && n.isGuide) { if (window.Guides) Guides.open(n.id); }
            else if (n && n.isArticle) { if (window.Articles) Articles.open(n.id); }
            else if (n) openModal(n);
        }));
        const featured = grid.querySelector(".opening-featured");
        if (featured) {
            openingPicks = picks.items;
            wireRowActivation(featured, openingPicks);
            wireThumbFadeIn(featured);
        }
        grid.querySelectorAll("[data-game]").forEach(b => b.addEventListener("click", () => {
            const game = b.dataset.game;
            if (game === "guess" && typeof window.openGuessGame === "function") window.openGuessGame();
            else if (game === "odd" && typeof window.openOddOneOut === "function") window.openOddOneOut();
            else if (game === "ff" && typeof window.openFallinFurni === "function") window.openFallinFurni(false, "opening");
            else if (game === "pura" && typeof window.openPuraPanic === "function") window.openPuraPanic();
        }));
        grid.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => {
            const go = b.dataset.go;
            if (go === "open" || go === "archived" || go === "collab") showArchiveView("mazes", go);
            else if (go === "events") showArchiveView("events");
            else if (go === "timeline") { if (timelineBtn) timelineBtn.click(); }
            else if (go === "furni") { if (furniBtn) furniBtn.click(); }
            else if (go === "whatsnew") toggleWhatsNew();
            else if (go === "boards") { if (window.Leaderboards) Leaderboards.open("all"); }
            else if (go === "missing") { if (window.MazeConsole) MazeConsole.openMissing(); }
            else if (go === "refresh") {
                const held = new Set(openingPicks.map(n => n.id));
                const fresh = pickFeatured(pool.filter(n => !held.has(n.id)), 2);
                openingPicks = fresh.length ? fresh : pickFeatured(pool, 2);
                renderInPlace();
            }
            /* 20 Nov 2026, the scan. (1) The mazes list kept the scroll of
               whatever was in the panel before, so "28 Open mazes" opened a
               third of the way down and "4 Collabs" at the very bottom: a
               list opened from here starts at its top. (2) render() took
               the pressed button away and focus fell to the page's top; it
               goes to the thing that now shows that list (its tab, or the
               view's own button), or to the new Refresh. A window that took
               focus itself (Leaderboards, Missing Pieces) keeps it. */
            if (go !== "refresh" && go !== "boards" && go !== "missing") {
                const results = document.querySelector(".home-results");
                if (results) results.scrollTop = 0;
            }
            const lost = !document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected;
            if (!lost) return;
            const target = go === "refresh" ? grid.querySelector('[data-go="refresh"]')
                : go === "timeline" ? timelineBtn
                : go === "furni" ? furniBtn
                : go === "whatsnew" ? whatsNewBtn
                : (go === "open" || go === "archived" || go === "collab") ? Array.from(topNavBtns).find(t => t.dataset.top === "mazes")
                : go === "events" ? Array.from(topNavBtns).find(t => t.dataset.top === "events")
                : null;
            if (target && target.offsetParent !== null) { target.focus({ preventScroll: true }); return; }
            // A view whose own button isn't on show: the first thing in the new list.
            const results = document.querySelector(".home-results");
            const first = results && Array.from(results.querySelectorAll('button, a[href], [tabindex="0"]'))
                .find(x => x.offsetParent !== null && !x.disabled);
            if (first) first.focus({ preventScroll: true });
        }));
    }

    /* ---------- the timeline ----------

       The archive read as a history rather than a list: every maze and every
       event in the order it happened, grouped by year, with the mazes of a
       year and the events of that year beside each other so a run of collab
       mazes and the collab that produced them read as one moment instead of
       as entries in two different tabs.

       Rendered into the same results panel the listings use, so it scrolls
       where they scroll and closes the way they close. Every entry opens the
       real modal — this is an index of the archive, not a second copy of it. */

    // Collab is a pill of its own beside these (4 Oct 2026; statusPillsHtml).
    const TIMELINE_STATUS_LABELS = {
        open: "Open",
        closed: "Closed",
        unknown: "Unknown"
    };

    /* The year an entry belongs to, taken off the front of its own date
       string rather than parsed. A maze whose opening is recorded as
       "2024-06" with no day is a real and common case (the admin form allows
       it), and new Date() would either invent the first of the month or fail
       outright. The year is all this needs and it is always the first four
       characters. */
    function timelineYearOf(iso) {
        const m = /^(\d{4})/.exec(String(iso || ""));
        return m ? m[1] : "";
    }

    /* Whether a record belongs on the timeline at all, dated or not.

       Hallways are left off. The stats at the timeline's own foot count
       mazes without them (see archiveStats and isHallway), and the header
       above counted with them, so the one page gave two different numbers
       for "how many mazes" a scroll apart.

       And the search box applies. It stays visible and usable over the
       timeline, and typing into it used to do nothing at all there — no
       narrowing, no message — which reads as a broken box. Matched through
       the same normalize/matchesQuery pipeline as every list, so a filter
       like by:Name means the same thing here as anywhere. */
    function onTimeline(record, isEvent) {
        if (!isEvent && isHallway(record)) return false;
        return matchesQuery(normalize(record, isEvent));
    }

    /* No description on an entry, short or full (30 Oct 2026, the owner's):
       its name, who made it and its pills. The record it opens holds the words. */
    function timelineEntries() {
        const entries = [];
        ROOMS.forEach(room => {
            if (!room.name || !timelineYearOf(room.added) || !onTimeline(room, false)) return;
            entries.push({
                kind: "maze",
                id: room.id || "",
                when: room.added || "",
                name: room.name,
                by: room.creator || "",
                statusKey: roomStatus(room),
                statusLabel: TIMELINE_STATUS_LABELS[roomStatus(room)],
                collab: isCollabRoom(room),
                ecSeason: ""
            });
        });
        EVENTS.forEach(ev => {
            if (!ev.title || !timelineYearOf(ev.date) || !onTimeline(ev, true)) return;
            entries.push({
                kind: "event",
                id: ev.id || "",
                when: ev.date || "",
                name: ev.title,
                by: ev.host || "",
                statusKey: eventStatus(ev),
                statusLabel: EventStatus.labelFor(ev),
                ecSeason: ["s1", "s2"].includes(ev.ecSeason) ? ev.ecSeason : ""
            });
        });
        return entries;
    }

    /* One line under each year saying what that year held, in counts rather
       than prose: the archive cannot know that 2024 was the year of the
       collab boom, but it can say six of that year's mazes were collabs,
       which is the same fact without the editorialising.

       The separator is handed to another face on purpose. Volter Goldfish
       draws several punctuation codepoints as PICTURES — an em dash comes
       out as a musical note, a bullet as a symbol — so anything set in it
       that needs a divider has to borrow one character from Roboto. The
       archive's list rows already do this; see .row-date-dot. */
    function timelineYearNote(entries) {
        const mazes = entries.filter(e => e.kind === "maze");
        const events = entries.filter(e => e.kind === "event");
        const collabs = mazes.filter(e => e.collab).length;
        const parts = [];
        if (mazes.length) parts.push(`${mazes.length} ${mazes.length === 1 ? "maze" : "mazes"}`);
        if (collabs) parts.push(`${collabs} ${collabs === 1 ? "collab" : "collabs"}`);
        if (events.length) parts.push(`${events.length} ${events.length === 1 ? "event" : "events"}`);
        return parts.join('<span class="timeline-sep" aria-hidden="true">•</span>');
    }

    function timelineEntryHtml(entry, index) {
        const date = formatMazeDate(entry.when);
        const medal = entry.ecSeason
            ? `<img class="timeline-medal" src="/assets/img/ec/ec-badge-${entry.ecSeason}.png" alt="Event Creators season ${entry.ecSeason === "s1" ? "one" : "two"}">`
            : "";
        return `
            <li class="timeline-entry timeline-entry-${entry.kind}">
                <span class="timeline-date">${escapeHtml(date || "Undated")}</span>
                <span class="timeline-dot" aria-hidden="true"></span>
                <div class="timeline-entry-body">
                    <p class="timeline-entry-name">
                        ${medal}<button type="button" class="timeline-open" data-timeline-index="${index}" data-record-id="${escapeHtml(entry.id)}" data-focus-key="${escapeHtml(entry.kind + ":" + entry.id)}">${escapeHtml(entry.name)}</button>
                        ${statusPillsHtml(entry, "timeline-badge")}
                    </p>
                    ${entry.by ? `<p class="timeline-entry-by">${entry.kind === "event" ? "Event hosted" : "Maze built"} by ${escapeHtml(entry.by)}</p>` : ""}
                </div>
            </li>`;
    }

    function renderTimeline() {
        const entries = timelineEntries();
        if (!entries.length) {
            grid.innerHTML = "";
            emptyEl.textContent = query.trim()
                ? "Nothing on the timeline matches your search."
                : "Nothing dated in the archive yet.";
            emptyEl.style.display = "block";
            return;
        }
        emptyEl.style.display = "none";

        // Held in order so a row can name its own entry by index rather than
        // by an id that would have to be looked up in two collections.
        const flat = [];
        const byYear = new Map();
        entries.forEach(entry => {
            const year = timelineYearOf(entry.when);
            if (!byYear.has(year)) byYear.set(year, []);
            byYear.get(year).push(entry);
        });
        // Newest first, all the way down: the years, and the entries within
        // each of them. Running the years backwards and their contents
        // forwards meant the list changed direction at every heading — you
        // read December at the top of the page and January at the foot of
        // the first year, then jumped back to December again.
        const years = [...byYear.keys()].sort((a, b) => b.localeCompare(a));

        const mazeCount = entries.filter(e => e.kind === "maze").length;
        const eventCount = entries.length - mazeCount;
        // No dash in this sentence on purpose — see timelineYearNote.
        /* One year is "in 2026", not "from 2026 to 2026" (1 Oct 2026), as a
           builder's search or a year filter often leaves it. Undated
           entries (year "") name no year. */
        const dated = years.filter(Boolean);
        const span = dated.length > 1 ? `, from ${dated[dated.length - 1]} to ${dated[0]}`
            : dated.length === 1 ? `, in ${dated[0]}` : "";
        const summary = `${mazeCount} ${mazeCount === 1 ? "maze" : "mazes"} and ` +
            `${eventCount} ${eventCount === 1 ? "event" : "events"}${span}.`;

        /* What a timeline cannot show, said out loud.

           Anything without a date has nowhere to sit on a timeline, so it is
           left out — which is right, and was silent. The header counted 36
           mazes while the tabs counted 38, and nothing anywhere accounted for
           the other two. A timeline that quietly drops records is a timeline
           you cannot trust as a census. */
        // Through onTimeline, so the hallway and the search are counted out
        // here on exactly the terms they are counted out of the entries.
        const undatedMazes = ROOMS.filter(r => r.name && !timelineYearOf(r.added) && onTimeline(r, false)).length;
        const undatedEvents = EVENTS.filter(e => e.title && !timelineYearOf(e.date) && onTimeline(e, true)).length;
        const undatedTotal = undatedMazes + undatedEvents;
        const missing = [];
        if (undatedMazes) missing.push(`${undatedMazes} ${undatedMazes === 1 ? "maze" : "mazes"}`);
        if (undatedEvents) missing.push(`${undatedEvents} ${undatedEvents === 1 ? "event" : "events"}`);
        // One subject, one verb: the counts are joined into a single phrase
        // and the agreement follows the total, not the phrasing.
        /* Events are held, not opened (10 Oct 2026): "1 event is not shown
           here: there is no record of when it opened" said of an event what
           is only true of a maze. Mazes open, events are held, and a mix of
           the two is said plainly as having no date. */
        const one = undatedTotal === 1;
        const why = !undatedEvents
            ? (one ? "there is no record of when it opened." : "there is no record of when they opened.")
            : !undatedMazes
                ? (one ? "there is no record of when it was held." : "there is no record of when they were held.")
                : "they have no date on record.";
        const omission = undatedTotal
            ? `<p class="timeline-omission">${escapeHtml(missing.join(" and "))} ` +
              // A colon rather than a dash: .timeline-omission is set in
              // Volter Goldfish, which draws U+2014 as a musical note.
              (one ? "is not shown here: " : "are not shown here: ") + why +
              `</p>`
            : "";

        const html = years.map(year => {
            const ofYear = byYear.get(year).slice()
                .sort((a, b) => String(b.when).localeCompare(String(a.when)));
            const rows = ofYear.map(entry => {
                flat.push(entry);
                return timelineEntryHtml(entry, flat.length - 1);
            }).join("");
            return `
                <section class="timeline-year">
                    <h3 class="timeline-year-head">
                        <span class="timeline-year-number">${escapeHtml(year)}</span>
                        <span class="timeline-year-note">${timelineYearNote(ofYear)}</span>
                    </h3>
                    <ul class="timeline-list">${rows}</ul>
                </section>`;
        }).join("");

        /* Stats at the FOOT of the timeline, not the head of it.

           At the top they were a wall of counts standing between someone
           opening the Timeline and the timeline itself — the thing they
           actually came for. At the bottom they read as what they are: what
           all of that adds up to, once you have scrolled through it. */
        grid.innerHTML =
            `<p class="timeline-summary">${escapeHtml(summary)}</p>` +
            omission +
            `<div class="timeline">${html}</div>` +
            archiveStatsHtml();

        grid.querySelectorAll(".timeline-open").forEach(btn => {
            btn.addEventListener("click", () => {
                const entry = flat[Number(btn.dataset.timelineIndex)];
                if (!entry) return;
                const record = entry.kind === "event"
                    ? EVENTS.find(e => e.id === entry.id)
                    : ROOMS.find(r => r.id === entry.id);
                if (record) openModal(normalize(record, entry.kind === "event"));
            });
        });
    }

    // .chrome-frame is dedicated to plain Mazes/Events browsing now — the
    // Featured pick lives entirely in .featured-frame instead (see
    // renderFeaturedList) — so this always shows effectiveView() regardless
    // of showFeatured, rather than swapping to the featured pool while that
    // frame's open (chrome-frame is minimized out of the way then anyway).
    /* Every render keeps a keyboard user's place.

       The lists are rebuilt wholesale with innerHTML, so the row that had
       focus is destroyed and focus falls to <body> — and several renders
       happen with nobody asking: the 15s event-status tick, the account's
       ticks arriving (syncWalked) or leaving (dropAccountTicks). A keyboard
       user part-way down the list was thrown back to the top of the page by
       a timer. So the focused entry's record id is noted before the render
       and the entry with the same id is focused after it, if it is still
       there.

       Keyed on data-focus-key, not the bare record id. The id alone is not
       unique ("christmas-maze" is a maze AND an event — see recordKey), and
       the controls that are not records at all had nothing to be found by:
       the furni browser's tiles, the furni listing's room rows, the chip's
       Back and Clear, and the empty state's "Search events instead" (which
       sits in emptyEl, beside the grid rather than in it). Each of those
       lost focus to <body> on the 15s tick. Every one of them now carries
       a stable key: rows, What's New and timeline entries their kind and
       id, the rest what they are.

       Nothing happens unless focus was on one of those entries, so a render
       from typing in the search box or pressing a tab is untouched. */
    function render() {
        /* Leaving the furni browser closes its open piece (2 Oct 2026, the
           owner's), so coming back starts fresh. "See every room" keeps its
           own way back (leaveFurniFilter), which is not leaving. */
        if (!showFurni && furniExpanded) furniExpanded = null;
        const active = document.activeElement;
        const held = active && active.closest && active.closest("[data-focus-key]");
        const container = held && (grid.contains(held) ? grid
            : featuredFrameList.contains(held) ? featuredFrameList
                : emptyEl.contains(held) ? emptyEl : null);
        const keep = container && held.dataset.focusKey
            ? { container, key: held.dataset.focusKey, cls: held.classList[0] }
            : null;
        renderView();
        // Still focused on something that survived the render: leave it be.
        if (!keep || (document.activeElement !== document.body && keep.container.contains(document.activeElement))) return;
        const again = Array.from(keep.container.querySelectorAll("[data-focus-key]"))
            .find(el => el.dataset.focusKey === keep.key && (!keep.cls || el.classList.contains(keep.cls)));
        if (again) again.focus({ preventScroll: true });
    }

    /* A render nobody asked for — the list's scroll position is put back
       as well as its focus. Replacing the rows can clamp or jump the
       panel's scroll (the list is briefly a different height, and a
       restored focus would otherwise scroll itself into view), which to
       somebody reading reads as the page jumping on its own. */
    function renderInPlace() {
        const results = document.querySelector(".home-results");
        const top = results ? results.scrollTop : 0;
        const bodyTop = featuredFrameBody.scrollTop;
        render();
        if (results) results.scrollTop = top;
        featuredFrameBody.scrollTop = bodyTop;
    }

    function renderView() {
        /* Any of the layered views turned on leaves the opening view, from
           wherever it was turned on (a button, the menu, a maze's furni
           card), so no way into one has to remember to say so. */
        if (showOpening && (showFeatured || showWhatsNew || showTimeline || showArticles || showFurni || furniFilter)) showOpening = false;
        updateChrome();
        // The view's own address first, so a search is written onto it.
        syncViewAddress();
        syncSearchToUrl();

        if (!dataLoaded) {
            grid.innerHTML = "";
            /* An empty grid with the empty state hidden is the right picture
               only while the loading screen is still over it saying so. Once
               that has gone the same picture is a lie: a complete, healthy
               looking archive holding no mazes at all.

               It can be up for a while. The loader gives up at
               LOADER_MAX_WAIT (8s) and the archive request is allowed 10s and
               then 15s before it falls back to the bundled copy (see
               _getWithFallback in js/api.js), so a slow connection can spend
               the best part of twenty seconds looking at an archive that
               appears to be empty. Say which it is instead. */
            emptyEl.textContent = loadFailed
                ? "Couldn't load the archive. Try refreshing the page."
                : "Still loading the archive…";
            emptyEl.style.display = loaderGone ? "block" : "none";
            return;
        }

        // The opening view draws itself too, or the search typed into it.
        if (showOpening) {
            renderOpening();
            updateWalkedCount();
            return;
        }

        /* The timeline takes the whole results panel: it is not a filtered
           list of the same rows but a different shape entirely, so it draws
           itself and returns rather than falling through the row machinery
           below. */
        if (showTimeline) {
            renderTimeline();
            updateWalkedCount();
            return;
        }

        // The articles, on the same footing (11 Dec 2026).
        if (showArticles) {
            renderArticles();
            updateWalkedCount();
            return;
        }

        /* What's New, on the same footing: it is a log of changes, not a
           list of things, and drawing it as maze rows was what made it hard
           to tell you had gone anywhere. */
        if (showWhatsNew) {
            renderWhatsNew();
            updateWalkedCount();
            return;
        }


        /* The furni browser, on the same footing as the timeline: it renders
           its own thing and returns rather than going through the row
           machinery, because a furni is not a maze and a list of them is not
           a list of maze rows. Picking one hands over to furniFilter, which
           is the listing that already existed. */
        if (showFurni && !furniFilter) {
            renderFurniBrowser();
            updateWalkedCount();
            return;
        }

        /* And a chosen piece lists the ROOMS it is in rather than the mazes
           — which is what the archive actually knows, room.furni being
           keyed by the picture each match came from. */
        if (furniFilter) {
            renderFurniRooms();
            updateWalkedCount();
            return;
        }

        const view = effectiveView();
        /* Only the plain listings reach this point (10 Oct 2026, the bug
           scan): What's New and the furni filter each return above with a
           renderer of their own, so the branches for them that used to sit
           here — their pools, the furni chip and its Clear and Back wiring
           (now wireFurniChip, beside renderFurniRooms) — could never run. */
        /* A search or a filter looks across EVERY tab of its kind — Open,
           Archived and Collab for mazes, all three event tabs for events —
           because the tabs are how the archive is shelved, not something a
           person searching knows or cares about. "tag:illusion" on Open used
           to list only the open ones, and an "Also in: Archived 6" row under
           them was how you found out there were more. Each row still carries
           its own status badge, so nothing is lost by mixing them. */
        const searching = !!query.trim();
        const items = sortItems(normalizeAll(searching ? kindItems(topView) : sourceItems(view), topView === "events")
            .filter(matchesQuery));

        // The Open Mazes list trades the short description for the date the
        // maze opened, shown right next to the owner's name instead. A
        // search across every tab keeps the description.
        const isOpenView = !searching && view === "open";

        // Only the records that actually drew — see rowsHtml. currentItems
        // has to be exactly that list, because wireRowActivation pairs
        // rows with it by position.
        const rows = rowsHtml(items, isOpenView);
        currentItems = rows.items;
        grid.innerHTML = rows.html;

        wireRowActivation(grid, currentItems);
        wireThumbFadeIn(grid);

        renderEmptyState(view, currentItems.length === 0);
        updateWalkedCount();
    }

    /* Normalize a list of raw records, skipping any that will not.

       normalize is written not to throw (see the note above asText), and
       this is the second line behind it: whatever a record turns out to be
       wrong in next, it costs that one record rather than the list. The
       archive going blank over a single bad save — and every deep link with
       it, since the load path never reached openFromAddress — is what this
       exists to stop. */
    function normalizeAll(list, isEvents) {
        const out = [];
        asList(list).forEach(item => {
            try { out.push(normalize(item, isEvents)); }
            catch (e) { console.warn("Skipped a record that would not normalize", item && item.id, e); }
        });
        return out;
    }

    /* The row markup for a list, one record at a time, leaving out any row
       that throws while it is drawn — for the same reason as normalizeAll.
       Returns the records that made it alongside their markup, because the
       rows are wired to their records by position and the two must agree. */
    function rowsHtml(items, isOpenView) {
        const kept = [];
        let html = "";
        items.forEach(n => {
            try {
                html += roomRowHtml(n, isOpenView);
                kept.push(n);
            } catch (e) {
                console.warn("Skipped a row that would not render", n && n.id, e);
            }
        });
        return { items: kept, html };
    }

    // Every record of one kind, across all three of its tabs — what a search
    // looks through (see render).
    function kindItems(kind) {
        return kind === "events" ? EVENTS : ROOMS;
    }

    /* ---------- the empty state, and the way out of it ----------

       A search already covers every tab of its kind (see render), so when
       it comes back empty the only place left to look is the OTHER kind —
       "Halloween 2024" is a collab maze and an event, and somebody typing it
       has no way to know which of the two the archive filed it under. So an
       empty search says so, and if the other kind has matches it offers one
       button across that keeps the search (which the ordinary nav buttons
       deliberately do not do; they clear it — see their handlers).

       Only on a search. With no query an empty tab is simply empty. */
    const MAZE_VIEWS = ["open", "archived", "collab"];
    const EVENT_VIEWS = ["upcoming", "past", "archive"];

    // How many of one kind match what is currently typed. Normalised through
    // the same pipeline the real list uses, so "matches" means exactly what
    // it means everywhere else.
    function countOfKind(kind) {
        return normalizeAll(kindItems(kind), kind === "events")
            .filter(matchesQuery)
            .length;
    }

    function renderEmptyState(view, isEmpty) {
        emptyEl.style.display = isEmpty ? "block" : "none";
        if (!isEmpty) { emptyEl.innerHTML = ""; return; }

        const searching = !!query.trim();
        // Not "No events scheduled." when the events never arrived
        // (1 Oct 2026): that reads as a fact, not an outage. Checked before
        // the search wording too (10 Oct 2026): "No events match your
        // search." over events that never loaded is the same false fact.
        const eventsFailed = topView === "events" && Api._degraded && Api._degraded.has("event data");
        const message = showWhatsNew
            ? (searching ? "Nothing new matches your search." : "Nothing has been added yet.")
            : eventsFailed
                ? "Couldn't load the events. Try refreshing the page."
                : searching
                    ? (topView === "events" ? "No events match your search." : "No mazes match your search.")
                    : emptyMessagesNoSearch[view];

        emptyEl.innerHTML = "";
        const say = document.createElement("p");
        say.className = "archive-empty-say";
        say.textContent = message;
        emptyEl.appendChild(say);

        // What's New already searches both kinds at once.
        if (!searching || showWhatsNew) return;

        const other = topView === "events" ? "mazes" : "events";
        const n = countOfKind(other);
        if (!n) return;

        const row = document.createElement("div");
        row.className = "archive-empty-jumps";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "archive-empty-jump";
        // Found again after a background render — see render().
        btn.dataset.focusKey = "jump:" + other;
        const label = document.createElement("span");
        label.className = "archive-empty-jump-label";
        label.textContent = other === "events" ? "Search events instead" : "Search mazes instead";
        // Counted out loud: "there might be something over there" and
        // "there are two things over there" are different offers.
        const count = document.createElement("span");
        count.className = "archive-empty-jump-count";
        count.textContent = String(n);
        btn.append(label, count);
        btn.setAttribute("aria-label", `Search ${other} instead, ${n} ${n === 1 ? "match" : "matches"}`);
        /* The events sub the tab would actually land on, not the stored one
           (3 Oct 2026): eventsSub is still "upcoming" until somebody picks,
           and the jump marks it touched — so with nothing scheduled this
           locked the tab to an empty Upcoming instead of falling to Past as
           the top nav's Events does. */
        btn.addEventListener("click", e => jumpKeepingSearch(other === "events" ? resolvedEventsSub() : mazesSub, e));
        row.appendChild(btn);
        emptyEl.appendChild(row);
    }

    /* Switch tabs without throwing the search away.

       The nav buttons clear the box on purpose: picking a category by hand
       is starting again. Arriving from here is the opposite — the search is
       the reason you are going. So this sets the same state they do and
       leaves `query` and the input alone.

       eventsSubTouched is set for the same reason the sub-nav sets it: the
       visitor has now chosen an events tab explicitly, and resolvedEventsSub
       must stop second-guessing them. */
    /* Whether a press came from a finger (10 Oct 2026).

       Handing focus back to the search box is right for a mouse or a
       keyboard, where the next keystroke should carry on refining. On a
       phone it pops the on-screen keyboard up over the very results the
       press was for. A click with detail 0 is the keyboard's, so focus.
       Otherwise the click's own pointerType when the browser gives one,
       else the last pointerdown's (click is a plain MouseEvent in Safari
       and older Firefox — see the canvas's note further down), else
       whether this is a touch device at all. */
    let lastPressPointerType = "";
    document.addEventListener("pointerdown", e => { lastPressPointerType = e.pointerType || ""; }, true);
    function pressWasTouch(e) {
        if (e && e.detail === 0) return false;
        const type = (e && e.pointerType) || lastPressPointerType;
        if (type) return type === "touch" || type === "pen";
        return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    }

    function jumpKeepingSearch(view, e) {
        showOpening = false;
        if (MAZE_VIEWS.includes(view)) {
            topView = "mazes";
            mazesSub = view;
        } else {
            topView = "events";
            eventsSub = view;
            eventsSubTouched = true;
        }
        showFeatured = false;
        showWhatsNew = false;
        showTimeline = false; showArticles = false;
        showFurni = false;
        furniFilter = null;
        render();
        // Back to the box, so the next keystroke carries on refining rather
        // than going nowhere — the button that was just pressed no longer
        // exists to hold focus, and focus would otherwise fall to <body>.
        // Not after a finger's press (10 Oct 2026): see pressWasTouch.
        if (searchInput && !pressWasTouch(e)) searchInput.focus();
    }

    // Populates .featured-frame's own list — one maze per difficulty (two
    // picks, four on a phone), reshuffled each time this view opens rather
    // than sorted/stable across visits, so it reads as a rotating teaser
    // rather than a real second browsing list (that's .chrome-frame's job,
    // nested right below — see home.html). Only actually reshuffles the
    // moment showFeatured flips true, or on Refresh; every other render
    // while it stays open re-draws the same picks (see updateChrome's own
    // comment and renderFeaturedList).
    /* How many picks the frame shows.

       Two on a desktop, where that is all the panel has room for. Four on a
       phone, because the panel is the same fixed height there but the rows
       are much shorter: two picks left around 130px of empty ground beneath
       them and pushed the minimised browse frame's own restore sliver below
       the fold, so the panel read as a hole in the page rather than as a
       list that had finished. The space is filled with mazes instead — and
       since each pick is a different difficulty, four of them still read as
       the colour ramp the panel is for.

       Read fresh on each open rather than captured once: a phone that turns
       landscape crosses this line, and the next open should answer to where
       it is now. */
    const FEATURED_PHONE_MAX = 640;
    function featuredFrameCount() {
        return window.innerWidth <= FEATURED_PHONE_MAX ? 4 : 2;
    }
    let featuredListItems = [];
    // Whether the panel was open at the previous render, so the render that
    // opens it can be told apart from the ones that merely happen while it
    // is open. See updateChrome.
    let featuredWasOpen = false;

    // Fisher-Yates — every entry gets an equal shot rather than always
    // favouring whichever happened to sort first.
    function shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    // Position in DIFFICULTY_ORDER, with anything unrated sorted to the end
    // rather than the front (indexOf would hand back -1 for it).
    function difficultyRank(difficulty) {
        const i = DIFFICULTY_ORDER.indexOf(difficulty || "");
        return i === -1 ? DIFFICULTY_ORDER.length : i;
    }

    // One maze per difficulty rating, so the two picks are always two
    // different colours rather than, say, two Hard mazes in a row — the
    // row tint is the whole point of this list. Difficulties are drawn at
    // random but the result is returned easiest-first, so the list always
    // reads as a ramp regardless of which two came up.
    // count: how many to deal — the frame's full count, or (renderFeaturedList's
    // top-up) only the places a pick that left has emptied.
    function pickFeatured(pool, count = featuredFrameCount()) {
        const byDifficulty = new Map();
        pool.forEach(n => {
            const key = n.difficulty || "";
            if (!byDifficulty.has(key)) byDifficulty.set(key, []);
            byDifficulty.get(key).push(n);
        });

        // Rated difficulties are drawn from first; an unrated maze only gets
        // pulled in when there are fewer than two real ratings to fill the
        // list with, since it has no colour of its own to contribute.
        const rated = shuffle(DIFFICULTY_ORDER.filter(d => byDifficulty.has(d)));
        const unrated = byDifficulty.has("") ? [""] : [];

        return rated.concat(unrated)
            .slice(0, count)
            .map(key => {
                const group = byDifficulty.get(key);
                return group[Math.floor(Math.random() * group.length)];
            })
            .sort((a, b) => difficultyRank(a.difficulty) - difficultyRank(b.difficulty));
    }

    /* reshuffle: deal new picks (the panel opening, or Refresh). Otherwise
       the picks already dealt are drawn again, re-read from the current
       archive by id so a maze edited or saved in the meantime shows as it
       now is — and a fresh deal only if there is nothing to redraw (the
       panel was opened before the archive had loaded, or every pick has
       since left the pool). */
    function renderFeaturedList(reshuffle) {
        if (!showFeatured || !dataLoaded) return;

        const pool = normalizeAll(sourceItems("featured"), false);
        const kept = reshuffle ? [] : featuredListItems
            .map(old => pool.find(n => n.id && n.id === old.id))
            .filter(Boolean);
        /* Topped up when a pick has left (10 Oct 2026). A maze deleted or
           un-featured while the panel was open left it one short until it
           was closed and opened again. The empty places are dealt afresh
           from the difficulties not already showing, so the rows still read
           as a ramp of different colours; with no such difficulty left
           there is nothing to add and the panel stays as it is. */
        let picks = kept;
        const want = featuredFrameCount();
        if (kept.length && kept.length < want) {
            const held = new Set(kept.map(n => n.difficulty || ""));
            const extra = pickFeatured(pool.filter(n => !held.has(n.difficulty || "")), want - kept.length);
            picks = kept.concat(extra).sort((a, b) => difficultyRank(a.difficulty) - difficultyRank(b.difficulty));
        }
        // Through rowsHtml so a pick that will not draw is dropped rather
        // than taking the panel down with it — see normalizeAll.
        const rows = rowsHtml(picks.length ? picks : pickFeatured(pool), false);
        featuredListItems = rows.items;

        featuredFrameList.innerHTML = rows.html;
        wireRowActivation(featuredFrameList, featuredListItems);
        wireThumbFadeIn(featuredFrameList);

        featuredFrameEmpty.textContent = emptyMessagesNoSearch.featured;
        featuredFrameEmpty.style.display = featuredListItems.length === 0 ? "block" : "none";

        sayFeaturedCount();
    }

    /* What the picks are (4 Oct 2026, the owner's), counted from the rows
       actually SHOWING: four or two are dealt (featuredFrameCount), and
       trimFeaturedToFit may then hide some to fit the panel, so it runs
       again after every trim (setFeaturedPanelState). The line is the same
       height whatever the number says, so recounting never re-trims. */
    function sayFeaturedCount() {
        const note = document.getElementById("featured-frame-note");
        if (!note) return;
        const n = Array.from(featuredFrameList.children).filter(row => row.style.display !== "none").length;
        const words = ["", "One maze", "Two mazes", "Three mazes", "Four mazes"];
        note.textContent = n ? `${words[n] || `${n} mazes`} picked at random from the archive.` : "";
        note.hidden = !n;
    }

    // "Refresh recommendations" — same reshuffle as renderFeaturedList, just
    // triggered by its own button instead of the panel opening, and with a
    // clone-and-slide transition (same technique site.js's header-events
    // ticker uses) so the outgoing set visibly continues down out of the
    // frame while the new set slides down into the spot they vacate,
    // instead of the swap just cutting instantly.
    let featuredRefreshInFlight = false;

    function refreshFeaturedList() {
        if (!showFeatured || !dataLoaded || featuredRefreshInFlight) return;
        featuredRefreshInFlight = true;

        // Clipped to exactly the area .featured-frame-body was showing at
        // the moment of the click (fixed height, own overflow: hidden) —
        // anchored against .featured-frame itself (its own containing
        // block, see that rule's own comment) rather than left inside
        // .featured-frame-body, since the recompute below reads *that*
        // element's scrollHeight to size itself for the new pair, and a
        // still-present outgoing clone sitting inside it would inflate
        // that reading with the outgoing set's own height for as long as
        // the clone takes to finish sliding away and get removed. Without
        // its own clip standing in for the one it lost by moving out,
        // though, the outgoing pair would slide unclipped through
        // .featured-frame's *whole* remaining height instead of stopping
        // right where .chrome-frame begins, sliding across its minimized
        // sliver on the way past instead of disappearing behind the edge
        // of where the picks used to end.
        /* From the top of the picks' own clip, not the body's (4 Oct 2026):
           the body now opens with the line "Two mazes picked at random…"
           and Refresh, which the outgoing picks must not slide over. */
        const bodyRect = featuredFrameBody.getBoundingClientRect();
        const listClip = featuredFrameList.parentElement;
        const clipTop = listClip ? Math.max(bodyRect.top, listClip.getBoundingClientRect().top) : bodyRect.top;
        const frameRect = featuredFrame.getBoundingClientRect();
        const outgoingClip = document.createElement("div");
        outgoingClip.className = "featured-frame-list-outgoing-clip";
        outgoingClip.style.top = (clipTop - frameRect.top) + "px";
        outgoingClip.style.height = Math.max(0, bodyRect.bottom - clipTop) + "px";
        featuredFrame.appendChild(outgoingClip);

        const outgoing = featuredFrameList.cloneNode(true);
        outgoing.removeAttribute("id");
        outgoing.classList.add("featured-frame-list-outgoing");
        /* A picture of the old picks, not the picks (26 Oct 2026): its rows
           are copies of focusable role="button" rows with no handlers, so
           for the half second they slide away Tab could land on one and a
           screen reader read both sets. */
        outgoing.inert = true;
        outgoing.setAttribute("aria-hidden", "true");
        outgoingClip.appendChild(outgoing);

        renderFeaturedList(true);

        // Starts the real (now new-content) list above the frame, no
        // transition yet, before the reflow below locks that in as the
        // starting point for the animation to it below.
        featuredFrameList.style.transition = "none";
        featuredFrameList.style.transform = "translateY(-100%)";

        void featuredFrameList.offsetWidth;

        outgoing.style.transition = "";
        featuredFrameList.style.transition = "";
        outgoing.style.transform = "translateY(100%)";
        featuredFrameList.style.transform = "translateY(0)";

        // .featured-frame-body's own height (and .chrome-frame's slide
        // offset below it) were sized for the *previous* set's combined
        // height — force is needed here since active isn't changing, just
        // what it needs to fit; without it the "nothing changed" guard in
        // setFeaturedPanelState would skip re-measuring entirely.
        setFeaturedPanelState(true, true);

        /* Runs once, and cancels the other of its two triggers when it does.
           It used to run twice — transitionend at 0.5s, then the fallback
           below at 0.6s regardless — and the second run cleared
           featuredRefreshInFlight for whatever refresh had STARTED in the
           100ms between. That one was then still mid-slide with the guard
           down, so a third click stacked another outgoing clone on top of
           it. */
        let finished = false;
        let fallback = 0;
        const finish = () => {
            if (finished) return;
            finished = true;
            clearTimeout(fallback);
            outgoingClip.remove();
            featuredRefreshInFlight = false;
        };
        outgoing.addEventListener("transitionend", finish, { once: true });
        // Fallback in case transitionend never fires (e.g. the tab was
        // backgrounded mid-transition and the browser skipped the frame,
        // same reasoning as closeModal's own fallback below) — without
        // this, featuredRefreshInFlight could get stuck true forever,
        // silently disabling every future click on this button for the
        // rest of the session. .featured-frame-list-outgoing's own
        // transition is 0.5s (see css/style.css); comfortably clear of that.
        fallback = setTimeout(finish, 600);
    }

    // #search-wrap's own natural (fully padded) height — cached rather than
    // re-measured on demand, since the only times it's safe to read (not
    // mid-collapse, padding genuinely at 14px) are exactly the moments
    // updateSearchWrap already touches it below. js/home.js's
    // setFeaturedPanelState needs this value too (to work out how much
    // space #search-wrap will free up once it finishes collapsing), but by
    // the time that runs #search-wrap's own collapse is already underway,
    // so it reads this cache instead of trying to measure a moving target.
    let searchWrapNaturalHeight = searchWrap.scrollHeight;

    /* Re-measured on resize, and so is the featured panel that reads it.

       .featured-frame-body's max-height and .chrome-frame's matching offset
       were worked out once, at the moment the panel opened, and nothing ever
       looked at them again — so a window resized while the panel was open
       left both holding numbers measured against a layout that no longer
       existed. Crossing a breakpoint rewraps the rows into a taller list
       than the max-height baked in for the old one, and the body scrolls
       even though the panel itself has room to spare.

       Coalesced onto one animation frame: resize fires continuously while a
       window is being dragged, and setFeaturedPanelState both reads and
       writes layout. */
    let featuredResizeFrame = 0;
    window.addEventListener("resize", () => {
        // Only safe to trust while genuinely expanded — mid-collapse (or
        // fully collapsed) this would just measure the squashed size.
        if (searchWrap.style.maxHeight !== "0px") {
            searchWrapNaturalHeight = searchWrap.scrollHeight;
        }
        if (!showFeatured) return;
        cancelAnimationFrame(featuredResizeFrame);
        featuredResizeFrame = requestAnimationFrame(() => {
            // force: neither `active` nor chromeFrameMinimized has moved, so
            // the "nothing changed" guard would otherwise skip the re-measure
            // that is the entire point of this call.
            setFeaturedPanelState(true, true);
        });
    });

    /* AND WHEN THE PICKS THEMSELVES GROW (3 Oct 2026). The panel is sized to
       the picks' height at the moment it opens, and that height is not
       final then: a row's thumbnail and its fonts can still be arriving,
       and each settles the row a few pixels taller. Measured on a 1506x1024
       window: the panel was capped at the 168px the picks measured on
       opening, they settled at 216px, and the body scrolled with 400px of
       room to spare below it — the cut-off rows this whole function exists
       to prevent. The window-resize listener above never saw it, since
       nothing about the window moved.

       So the list is watched for its own size, and a change while the panel
       is open re-runs the sizing on the next frame. It cannot loop: the
       re-run trims rows (a size change), but the trim settles at the same
       height every time it is asked about the same rows, and an observer
       only reports a size that is different from the last one it gave. */
    if (typeof ResizeObserver === "function") {
        let featuredGrowFrame = 0;
        let featuredListHeight = -1;
        new ResizeObserver(entries => {
            const h = Math.round(entries[entries.length - 1].contentRect.height);
            if (h === featuredListHeight) return;
            featuredListHeight = h;
            if (!showFeatured || !featuredPanelReady) return;
            cancelAnimationFrame(featuredGrowFrame);
            featuredGrowFrame = requestAnimationFrame(() => setFeaturedPanelState(true, true));
        }).observe(featuredFrameList);
    }

    // Bumped every call and captured by each pending requestAnimationFrame
    // callback below, which bails out if this has moved on by the time it
    // fires — own counter rather than one shared across other animated
    // pieces on this page (see setFeaturedPanelState's own), since this
    // function has no early-return guard of its own: every call is real
    // work, so every call needs to be able to invalidate the previous one's
    // still-pending callback. A shared counter that other functions bump
    // even on their own no-op calls would invalidate a legitimately still-
    // pending callback here that has nothing to do with them.
    let searchWrapGeneration = 0;

    // Slides up (and, thanks to .chrome-nav-sub's higher z-index, visually
    // behind it — see #search-wrap's own comment) rather than an instant
    // display:none/flex toggle, so entering/leaving the featured view reads
    // as one continuous motion instead of a hard cut.
    function updateSearchWrap() {
        const myGeneration = ++searchWrapGeneration;
        const wasCollapsed = searchWrap.style.maxHeight === "0px";
        /* Collapsed is out of the tab order too. max-height: 0 and opacity:
           0 hide the box and the sort select from the eye only, so Tab still
           walked into a search field nobody could see while Featured was
           open. inert takes them out of focus and out of the accessibility
           tree together, and comes off the moment the row is shown again. */
        searchWrap.inert = showFeatured;
        /* Already collapsed and staying that way: nothing to do. Every
           render while Featured is open used to run the collapse again from
           the top — max-height set back to the full scrollHeight for a frame
           and then animated to 0 — so a status tick or a sync made the
           hidden row twitch visibly behind the sub-nav. The generation was
           still bumped above, which is wanted: it cancels a reveal that may
           be pending from a close-and-reopen inside one frame. */
        if (showFeatured && wasCollapsed) return;
        if (showFeatured) {
            // Lock in the current expanded height as the transition's start
            // — max-height can't animate *from* "none".
            searchWrap.style.maxHeight = searchWrap.scrollHeight + "px";
            requestAnimationFrame(() => {
                if (myGeneration !== searchWrapGeneration) return;
                searchWrap.style.maxHeight = "0px";
                // Padding alone (a fixed 20px top / 12px bottom, unaffected
                // by max-height/border-box) would otherwise leave a 32px-tall
                // residual even at max-height: 0 — animated to 0 right
                // alongside it so the collapse actually reaches 0, which
                // js/home.js's setFeaturedPanelState relies on when working
                // out how much space this frees up for .featured-frame.
                searchWrap.style.paddingTop = "0px";
                searchWrap.style.paddingBottom = "0px";
                searchWrap.style.opacity = "0";
                searchWrap.style.transform = "translateY(-100%)";
            });
        } else if (wasCollapsed) {
            // Genuinely coming back from collapsed — animate the reveal.
            // Deliberately does NOT re-measure scrollHeight here to refresh
            // searchWrapNaturalHeight, unlike the two branches below — mid-
            // transition, with padding/max-height either still animating or
            // just having been reassigned in this same tick, a flex
            // container's own children can get laid out against a stale
            // intermediate size for one frame, reporting a squashed
            // scrollHeight even though nothing is actually wrong. The
            // cached value (set at load and refreshed on resize, both times
            // #search-wrap is genuinely settled) is trustworthy; a fresh
            // read here isn't.
            requestAnimationFrame(() => {
                if (myGeneration !== searchWrapGeneration) return;
                searchWrap.style.maxHeight = searchWrapNaturalHeight + "px";
                searchWrap.style.paddingTop = "20px";
                searchWrap.style.paddingBottom = "12px";
                searchWrap.style.opacity = "1";
                searchWrap.style.transform = "translateY(0)";
                /* ...and once the reveal is over, let go of that number (1 Dec
                   2026, the owner's bug). The cache was taken at load or on
                   a resize, so it can be shorter than the row is now (fonts
                   in, the sort select filled, a wrap at this width), and
                   max-height was left holding it: Featured Mazes closed onto
                   a search row with its bottom cut off by the overflow, until
                   some other render happened to run the branch below. Back to
                   none, the row is its own height again, and the cache is
                   refreshed from a settled box. A timer rather than
                   transitionend, which never fires when the cached height
                   already equals the current one. 450ms: the 0.4s
                   transition and a little over. */
                setTimeout(() => {
                    if (myGeneration !== searchWrapGeneration || showFeatured) return;
                    searchWrap.style.maxHeight = "none";
                    searchWrapNaturalHeight = searchWrap.scrollHeight;
                }, 450);
            });
        } else {
            // First render, or already showing — nothing to animate out of,
            // so just make sure it's fully visible with no transition
            // in flight (avoids an unwanted grow-in on page load). Safe to
            // trust a fresh measurement here — genuinely settled, not
            // mid-transition.
            searchWrap.style.maxHeight = "none";
            searchWrap.style.paddingTop = "20px";
            searchWrap.style.paddingBottom = "12px";
            searchWrapNaturalHeight = searchWrap.scrollHeight;
            searchWrap.style.opacity = "1";
            searchWrap.style.transform = "translateY(0)";
        }
    }

    // Couples .featured-frame-body's open/close to .chrome-frame's minimize
    // — entering the featured view slides .chrome-frame (now nested
    // *inside* .featured-frame, see home.html) straight down until only its
    // own top CHROME_FRAME_VISIBLE_SLIVER worth still shows above
    // .featured-frame's own clipped bottom edge (see .chrome-frame's own
    // comment in style.css), while .featured-frame-body opens to show its
    // own couple of random picks above it. .chrome-frame keeps its real,
    // full flex: 1 size the whole time — sliding is purely a transform, not
    // a resize — so it still automatically fills whatever
    // .featured-frame-body isn't using, the same way it always filled
    // #browse-window's own leftover space before .featured-frame existed;
    // the slide distance just has to be measured fresh each time since that
    // full size isn't a constant — see setFeaturedPanelState's own comment
    // for why that's worked out by arithmetic rather than just measured.
    const CHROME_FRAME_VISIBLE_SLIVER = 12;

    /* How tall .featured-frame-body's contents actually are.

       scrollHeight rounds to a whole pixel, and it rounds DOWN as readily as
       up: the picks' heights are fractional as a matter of course, since the
       featured rows are the ones set to line-height: normal and their line
       boxes come out at whatever the font's metrics make them (two picks at
       420px wide measure 265.09px against a scrollHeight of 265). Rounding
       the cap down puts max-height a sliver under the content it is meant to
       clear, which is not something to leave sitting under an
       overflow-y: auto.

       Chromium rounds its own scroll box the same way and shows no scrollbar
       for that sliver, so this is a guard rather than a fix for anything
       observed here — the scrollbar this panel actually grew came from the
       resize path (see the listener above). Engines are not obliged to agree
       about a fraction of a pixel, and a cap that is honestly >= its contents
       costs nothing.

       Summing the children's own rects keeps the fraction, and ceil rounds
       it the safe way. scrollHeight stays as a floor: it accounts for
       margins between the children, which a sum of rects does not. */
    function featuredBodyContentHeight() {
        const rects = Array.from(featuredFrameBody.children)
            .reduce((total, el) => total + el.getBoundingClientRect().height, 0);
        return Math.max(featuredFrameBody.scrollHeight, Math.ceil(rects));
    }

    /* Drops picks off the end until the rest fit the height the panel is
       actually going to get.

       WHY THIS IS NEEDED AT ALL. How many picks are drawn is decided by
       width — four on a phone, two otherwise (see featuredFrameCount) — and
       how much room they get is decided by height. The two never spoke, so a
       phone drew four rows into a space that fits about three. Measured at
       375x667: 485px of rows into a 354px panel, the third cut off 8px from
       its bottom and the fourth entirely below it.

       The panel was given overflow-y: auto for this, which stopped it
       CLIPPING but did not stop it looking clipped — the scrollbar is the
       site's own custom one and reserves no width, so what a phone actually
       shows is a row sliced in half and no indication anything is below it.
       A featured list you have to discover is scrollable is not doing the
       one job it has.

       WHY IT MEASURES RATHER THAN COUNTS. Row heights are not equal: a name
       that wraps to two lines makes a 119px row where a short one makes
       100px, so any fixed number is right for some draws and wrong for
       others — which is exactly why this went unnoticed, being a property of
       the random picks rather than of the layout. Dropping one at a time and
       re-asking is the only answer that cannot be wrong about a draw it has
       not seen.

       IT ASKS featuredBodyContentHeight, the same function the cap is
       computed from, so the two cannot disagree about what a height includes
       — padding, borders, box-sizing, the lot. Cheap enough to do the
       obvious way: at most four rows, so at most three extra measurements.

       display is set inline rather than using the hidden ATTRIBUTE, because
       .chrome-list-row declares its own display and any class-level display
       outranks [hidden] — the same trap .guess-options[hidden] is written to
       avoid in style.css. One row is always kept: a panel with nothing in it
       is worse than one with a single pick. */
    function trimFeaturedToFit(budget) {
        const rows = Array.from(featuredFrameList.children);
        rows.forEach(row => { row.style.display = ""; });
        if (rows.length < 2 || budget <= 0) return;

        for (let i = rows.length - 1; i >= 1; i--) {
            if (featuredBodyContentHeight() <= budget) break;
            rows[i].style.display = "none";
        }
    }
    // Must match .featured-frame's own negative margin-top in style.css —
    // see the comment on featuredFrameTarget below for why this needs
    // adding back into that calculation.
    const FEATURED_FRAME_OVERLAP = 15;
    let chromeFrameMinimized = false;
    let featuredPanelReady = false;

    function setFeaturedPanelState(active, force) {
        // Arrow (and the strip itself, see .chrome-frame-minimize-toggle's
        // own opacity rule) only ever shows while minimized — restoring is
        // its only job now that minimizing itself happens by pressing
        // "FEATURED MAZES" instead (see that button's own click handler).
        chromeFrameMinimizeArrow.innerHTML = active ? "&#9650;" : "";
        chromeFrameMinimizeToggle.setAttribute("aria-label", active ? "Restore the results" : "Minimise the results");
        featuredFrame.classList.toggle("is-open", active);
        browseChromeFrame.classList.toggle("is-minimized", active);
        /* Kept out of the tab order whenever they cannot be seen, which CSS
           alone never did. The restore strip is opacity: 0 while the list is
           showing, yet it stayed a tabbable button — and pressing Enter on
           it ran its click handler, which empties the search box, so a
           keyboard user tabbing past lost their search to a control they
           could not see. The other way round, while Featured is open the
           list has slid away to a 12px sliver, but every row in it was still
           reachable by Tab. inert on both, flipped with the state they
           follow. */
        chromeFrameMinimizeToggle.inert = !active;
        if (browseChromeBody) browseChromeBody.inert = active;
        /* And the panel's own body while it is shut (4 Oct 2026, the bug
           scan): folded to nothing it still held Refresh — inside it since
           Refresh moved onto the caption line — and the last picks, all
           reachable by Tab and none of them visible. */
        featuredFrameBody.inert = !active;

        // force bypasses the "nothing changed" guard below — used by
        // refreshFeaturedList to re-run the sizing math after swapping in a
        // new pair of picks whose combined height may differ from the old
        // one's, even though active/chromeFrameMinimized haven't changed.
        if (active === chromeFrameMinimized && featuredPanelReady && !force) return;
        featuredPanelReady = true;
        chromeFrameMinimized = active;

        // .chrome-frame's slide distance (and .featured-frame-body's own
        // open target, capped below) are worked out by arithmetic instead
        // of measuring anything currently mid-transition — .chrome-frame's
        // own live flex: 1-computed size reflects whatever .featured-
        // frame-body's height happens to be *this frame* (still easing
        // towards its target, not there yet), not the final settled size,
        // and .featured-frame's own total height has the exact same
        // problem one level up: it's flex: 1 too, and #search-wrap
        // collapsing/revealing (kicked off by updateSearchWrap, called just
        // before this from the same updateChrome pass) is *also* still
        // mid-flight, so .featured-frame's live height reflects a stale
        // partial reading of that, not what it's about to settle at either.
        // Reading either one here would bake a mid-transition snapshot into
        // a fixed number and everything would visibly fall out of step for
        // the rest of the animation.
        //
        // Everything actually needed is stable instead: #search-wrap's own
        // top edge never moves regardless of its collapsed/expanded state
        // (ordinary block flow — a box's top is set by what precedes it,
        // not by its own height), and .featured-frame's own bottom edge is
        // just as fixed (#browse-window's own height is constant, and
        // .featured-frame is the only flex: 1 item below #search-wrap, so
        // it always grows/shrinks from its *top* to soak up whatever
        // #search-wrap isn't using — its bottom edge never has to move to
        // do that). Together those bracket the one true constant this
        // whole calculation rests on: the combined space #search-wrap and
        // .featured-frame have always divided between them. (browseWindow's
        // own bottom edge is deliberately NOT used for this — there's a
        // further fixed gap between .featured-frame's real bottom and
        // #browse-window's own, so anchoring on the window instead of
        // .featured-frame directly overshoots by exactly that gap.)
        // featuredFrame.bottom is .featured-frame's own outer (border-box)
        // edge, but .chrome-frame's real flex: 1 fill only ever reaches its
        // *inner* edge — .featured-frame's own border takes up the last bit
        // past that, subtracted separately below since it's specifically
        // .chrome-frame's own budget being one border thinner, not
        // .featured-frame's.
        //
        // .featured-frame's own -15px margin-top (see its CSS rule) makes it
        // overlap up underneath #search-wrap by that same amount, so this
        // span (#search-wrap's top to .featured-frame's bottom) is now 15px
        // *shorter* than the two elements' combined real height — that
        // overlap is permanent (not tied to active/inactive), so it's added
        // back in below regardless of which branch runs.
        const featuredFrameBorderBottom = parseFloat(getComputedStyle(featuredFrame).borderBottomWidth) || 0;
        const totalFlexSpace = featuredFrame.getBoundingClientRect().bottom - searchWrap.getBoundingClientRect().top;
        const featuredFrameTarget = totalFlexSpace - (active ? 0 : searchWrapNaturalHeight) + FEATURED_FRAME_OVERLAP;
        const spaceForBodyAndChrome = featuredFrameTarget - featuredMazesBtn.getBoundingClientRect().height - featuredFrameBorderBottom;

        // .featured-frame-body's own open/close — a single assignment
        // animates it correctly either direction, no lock-in-current-value
        // dance needed: closing, its previous value was always a real
        // number (never "none"), and opening, it was already sitting at a
        // real 0. Capped at leaving .chrome-frame at least its own visible
        // sliver's worth of room — the couple of featured picks in here are
        // random every time (see renderFeaturedList), and an unlucky set
        // with long descriptions can otherwise want more height than
        // .featured-frame has to give, leaving .chrome-frame nothing (or
        // even a negative budget) to work with.
        /* The budget, named rather than inlined, because the trim below and
           the cap below that have to be given the SAME number — a row kept
           against one figure and a panel sized to another is the bug this is
           fixing, one level down. */
        const bodyBudget = Math.max(0, spaceForBodyAndChrome - CHROME_FRAME_VISIBLE_SLIVER);

        /* Fit the picks to the budget BEFORE the cap is worked out, so the
           cap is computed against what will actually be shown. Done here and
           not in renderFeaturedList because the budget does not exist until
           this point: the render runs first and knows only how many picks to
           draw, never how much room they will get.

           Safe to measure rows now even though the panel itself is mid
           transition, which the rest of this function is at pains to avoid —
           a row's own height does not depend on the height of the box it
           sits in, so it is settled even while its container is not. It is
           the CONTAINER that cannot be trusted here, and the container is
           not what this reads. */
        if (active) trimFeaturedToFit(bodyBudget);
        // The caption counts what the trim left showing, not what was dealt.
        if (active) sayFeaturedCount();

        const bodyTarget = active
            ? Math.min(featuredBodyContentHeight(), bodyBudget)
            : 0;
        featuredFrameBody.style.maxHeight = bodyTarget + "px";

        const chromeFrameTarget = spaceForBodyAndChrome - bodyTarget;
        const offset = active ? Math.max(0, chromeFrameTarget - CHROME_FRAME_VISIBLE_SLIVER) : 0;
        browseChromeFrame.style.transform = `translateY(${offset}px)`;
    }

    // Every slide shows whatever the admin actually named that image in its
    // own label field — the entrance and finish bookends included, so a maze
    // can title its own way in and out ("Front Door", "The Vault") instead
    // of every maze reading the same two words. Blank fields still fall back
    // to "Entrance"/"Finish", applied where entranceItem/finishItem are
    // built rather than here. Left as a function rather than inlined at its
    // three call sites (the pill, and the strip's alt/title) so label policy
    // still has one place to live.
    function displayLabel(g) {
        return g.label;
    }

    // opts.instant skips the slide entirely (used when a room's modal first
    // opens — there's no meaningful "previous" image to slide away from,
    // and sliding in from a stale leftover position would look like a glitch).
    function showGalleryImage(index, opts = {}) {
        if (!activeGallery || !activeGallery.length) return;
        // Taken before anything is rebuilt — see rescueModalFocus at the end.
        const focusBefore = document.activeElement;
        const nextIndex = (index + activeGallery.length) % activeGallery.length;
        // Direction is read off the raw, pre-wrap index vs. the current one
        // so wrapping past either end (last -> first via Next, first -> last
        // via Prev) still slides the way the button implies instead of
        // snapping backwards because the wrapped index looks smaller.
        const direction = index > activeIndex ? 1 : (index < activeIndex ? -1 : 1);
        // Reduced motion swaps the picture outright: the slide is a full
        // frame's width of movement, every twelve seconds, which is exactly
        // the kind of motion that setting asks a page not to make.
        const skipSlide = opts.instant || nextIndex === activeIndex || reducedMotionQuery.matches;
        activeIndex = nextIndex;
        const g = activeGallery[activeIndex];
        const label = displayLabel(g);
        // Entrance/Finish are bookends, not numbered rooms — the position
        // counter only ever reflects g.roomIndex/g.roomTotal, which are only
        // set on kind:"room" entries, so it's hidden for the bookends.
        const position = (g.kind === "room" && g.roomIndex) ? `${g.roomIndex} of ${g.roomTotal}` : "";
        // Furni is recorded against the individual room image, so the strip
        // changes with the picture rather than listing the whole maze at once.
        renderFurniStrip(activeFurni && g.image ? activeFurni[g.image] : null);
        warmFurniIcons(nearbyFurni());
        const newAlt = `${modalName.textContent}: ${label}`;
        const oldSrc = modalGalleryImg.getAttribute("src");

        // A room added without a screenshot yet (see admin.js's gallery
        // editor) has no image to show or slide to — swap straight to the
        // placeholder pill instead. Clearing modalGalleryImg's own src (not
        // just hiding it) means oldSrc reads as empty next time too, so
        // navigating away from a missing image never tries to slide *out*
        // of one either.
        if (g.image) {
            const newSrc = imgCdn(g.image, 900, null, 78);
            modalGalleryImg.style.display = "block";
            galleryMissingPill.style.display = "none";
            if (!skipSlide && oldSrc) {
                slideGalleryImage(oldSrc, modalGalleryImg.alt, newSrc, newAlt, direction);
            } else {
                cancelGallerySlide();
                modalGalleryImg.style.transition = "none";
                modalGalleryImg.style.transform = "translateX(0)";
                modalGalleryImg.src = newSrc;
                modalGalleryImg.alt = newAlt;
            }
        } else {
            cancelGallerySlide();
            modalGalleryImg.style.transition = "none";
            modalGalleryImg.style.transform = "translateX(0)";
            modalGalleryImg.removeAttribute("src");
            modalGalleryImg.alt = "";
            modalGalleryImg.style.display = "none";
            galleryMissingPill.style.display = "block";
        }
        galleryCounter.textContent = label;
        galleryPosition.textContent = position;
        galleryPosition.style.display = position ? "inline-flex" : "none";
        galleryBonusTab.style.display = (g.kind === "room" && g.bonus) ? "inline-flex" : "none";

        // Old-version images belong to whichever room is on screen, not the
        // maze as a whole — re-derived every time the active image changes.
        // Older versions belong to the room currently showing in the
        // gallery, not to the maze — so moving to the next room drops any
        // older version that is up rather than leaving it over a picture it
        // has nothing to do with.
        // asList, not `|| []`: a hand-edited record with oldVersions as an
        // object or a string got past the `||` and threw on .filter, taking
        // the whole room change down with it.
        oldVersionsGallery = asList(g.oldVersions).filter(v => v && v.image);
        resetOldVersionInstant();
        renderOldVersionsRail();
        oldVersionsPill.style.display = oldVersionsGallery.length ? "inline-flex" : "none";
        // Both pills live in the picture's top-left corner; the frame says
        // when this one is up so the Pause pill steps down beneath it.
        if (oldVersionsPill.parentElement) oldVersionsPill.parentElement.classList.toggle("has-old-versions", oldVersionsGallery.length > 0);
        markActiveOldVersion();

        galleryStrip.querySelectorAll("img, .gallery-strip-missing").forEach((thumb, i) => {
            thumb.classList.toggle("active", i === activeIndex);
        });
        /* Only the strip scrolls, and only sideways. This was
           scrollIntoView, which scrolls EVERY scrollable ancestor to bring
           the thumb into view — and on a phone the whole overlay is one of
           them, so each auto-advance (every 12s) and every arrow press
           dragged the window down to the thumbnail tray, away from the
           picture the visitor was looking at. Measured off the two rects
           rather than offsetLeft, which counts from whatever positioned
           ancestor the strip happens to have rather than from the strip. */
        scrollGalleryStripToActive();

        if (lightboxOverlay.classList.contains("open")) {
            // Nothing to zoom into for a room with no image — close rather
            // than show the lightbox's own broken/blank image.
            if (!g.image) closeLightbox();
            else {
                // The target picture itself, not modalGalleryImg.src: a slide
                // only assigns that once its preload lands, so copying it here
                // left the lightbox one image behind the arrows.
                lightboxImg.src = imgCdn(g.image, 900, null, 78);
                lightboxImg.alt = newAlt;
                lightboxCounter.textContent = position ? `${label} · ${position}` : label;
            }
        }
        rescueModalFocus(focusBefore);
    }

    /* A room moved to by a person (the arrows, their keys, a thumbnail), read
       out (26 Dec 2026, the second scan: pressing Next room said nothing).
       Never the slideshow's own moves, which don't come through here. Said by
       the enlarged picture's own line while that is up. A beat later, so keys
       held down say only where they stop, and taken away again, so the line
       doesn't go on naming a room the slideshow has left. */
    const lightboxStatus = document.getElementById("lightbox-status");
    function moveRoom(index) {
        showGalleryImage(index);
        const g = activeGallery && activeGallery[activeIndex];
        if (!g) return;
        const spoken = [displayLabel(g), galleryPosition.textContent, g.image ? "" : galleryMissingPill.textContent].filter(Boolean).join(", ");
        clearModalStatus();
        modalStatusTimer = setTimeout(() => {
            const line = lightboxStatus && lightboxOverlay.classList.contains("open") ? lightboxStatus : modalStatus;
            if (!line) return;
            line.textContent = spoken;
            modalStatusTimer = setTimeout(clearModalStatus, 5000);
        }, 150);
    }

    /* Centres the active thumbnail in the strip (see the comment at its call
       in showGalleryImage for why it is a scrollTo and not scrollIntoView).
       Its own function because openModal runs it a second time: on a fresh
       open, showGalleryImage runs while the overlay is still display:none,
       every rect measures 0 and the strip stayed at the start — so a maze
       opened on its fifth room showed the first thumbnails with the lit one
       out of sight. */
    function scrollGalleryStripToActive(instant) {
        const activeThumb = galleryStrip.children[activeIndex];
        if (!activeThumb) return;
        const stripRect = galleryStrip.getBoundingClientRect();
        const thumbRect = activeThumb.getBoundingClientRect();
        galleryStrip.scrollTo({
            left: galleryStrip.scrollLeft + (thumbRect.left - stripRect.left)
                - (galleryStrip.clientWidth - thumbRect.width) / 2,
            behavior: instant || reducedMotionQuery.matches ? "auto" : "smooth"
        });
    }

    /* A room change rebuilds the furni row and the older-version picker
       from scratch, and hides the big picture for a room still "Awaiting
       Room Image". Whatever of those held keyboard focus was thrown away or
       hidden under it, and focus fell to <body> — out of the window, where
       the next Tab starts from the top of the page behind the overlay. When
       that has happened, focus goes to the Next arrow (the control that
       most likely caused it, and the natural way on), or failing that to
       the window itself. Only rescues focus that was inside the window;
       anything that has already moved it somewhere real is left alone. */
    function rescueModalFocus(lost) {
        // (A removed element is no longer "contained", hence the isConnected.)
        if (!lost || lost === document.body || (lost.isConnected && !modalOverlay.contains(lost))) return;
        if (!modalOverlay.classList.contains("open") || modalOverlay.classList.contains("closing")) return;
        if (lost.isConnected && lost.getClientRects().length) return;
        const now = document.activeElement;
        if (now && now !== document.body && now !== lost) return;
        const next = [galleryNext, modalCard].find(el => el && el.getClientRects().length);
        if (next) next.focus({ preventScroll: true });
    }

    function stopAutoAdvance() {
        if (autoAdvanceTimer) {
            clearInterval(autoAdvanceTimer);
            autoAdvanceTimer = null;
        }
    }

    /* ---------- holding the carousel still ----------

       The room pictures advance on their own every 12 seconds, and for a
       long time nothing could stop that: no control, no respect for the
       visitor's reduced-motion setting, and no notice taken of someone
       reading the description or tabbing through the thumbnails while the
       picture above them changed. Now three things hold it:

       - prefers-reduced-motion: it never advances on its own at all, and
         the arrows swap the picture instead of sliding it (showGalleryImage).
       - the Pause button on the picture, which stays paused until pressed
         again — for the rest of the visit, not just this maze, since the
         reason someone paused one is rarely about that one maze.
       - a visitor inside the picture or the description panel: hovered by
         a real pointer, or keyboard focus (focus-visible only, so a mouse
         click on an arrow does not leave the carousel stuck until focus
         happens to move somewhere else). */
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    // A touchscreen reports :hover on whatever was last tapped, and keeps
    // reporting it — hover only counts where there is a pointer to hover.
    const canHoverQuery = window.matchMedia("(hover: hover)");
    const galleryPauseBtn = document.getElementById("gallery-pause");
    let carouselPausedByUser = false;

    function carouselHoldAreas() {
        return [modalThumbFrame, modalOverlay.querySelector(".room-desc-panel")].filter(Boolean);
    }

    function isFocusVisible(el) {
        // matches() throws on a selector the browser does not know, and
        // :focus-visible is recent enough for that to matter; an older
        // browser treats any focus there as deliberate.
        try { return el.matches(":focus-visible"); } catch (e) { return true; }
    }

    function carouselHeld() {
        const areas = carouselHoldAreas();
        const f = document.activeElement;
        if (f && f !== document.body && isFocusVisible(f) && areas.some(a => a.contains(f))) return true;
        return canHoverQuery.matches && areas.some(a => a.matches(":hover"));
    }

    // The button only exists where there is something for it to stop.
    function syncGalleryPauseBtn() {
        if (!galleryPauseBtn) return;
        /* Nor while an older version is up: restartAutoAdvance refuses to
           run then (see its oldVersionShown guard), so "Play" there was a
           button that did visibly nothing. markActiveOldVersion re-syncs
           this whenever an older version comes or goes. */
        const shown = !!(activeGallery && activeGallery.length >= 2) && !reducedMotionQuery.matches
            && oldVersionShown < 0;
        galleryPauseBtn.style.display = shown ? "inline-flex" : "none";
        galleryPauseBtn.textContent = carouselPausedByUser ? "▶︎ Play" : "❚❚ Pause"; // U+FE0E: iOS would otherwise draw the emoji play button
        galleryPauseBtn.setAttribute("aria-label", carouselPausedByUser ? "Play the slideshow" : "Pause the slideshow");
        galleryPauseBtn.classList.toggle("is-paused", carouselPausedByUser);
    }

    if (galleryPauseBtn) {
        galleryPauseBtn.addEventListener("click", () => {
            carouselPausedByUser = !carouselPausedByUser;
            syncGalleryPauseBtn();
            if (carouselPausedByUser) stopAutoAdvance();
            else {
                /* Play moves on at once. The button sits on the picture, so
                   the pointer that pressed it (or the focus left on it) is
                   exactly what carouselHeld counts as "someone is looking" —
                   every tick after Play declined, and Play looked broken.
                   One step now shows it took; the countdown then runs from
                   here as usual and the hold applies again once the visitor
                   moves away. */
                showGalleryImage(activeIndex + 1);
                restartAutoAdvance();
            }
        });
    }

    // Someone switching the setting with a room open gets it straight away
    // rather than on the next maze.
    const onReducedMotionChange = () => {
        syncGalleryPauseBtn();
        restartAutoAdvance();
    };
    if (reducedMotionQuery.addEventListener) reducedMotionQuery.addEventListener("change", onReducedMotionChange);
    else if (reducedMotionQuery.addListener) reducedMotionQuery.addListener(onReducedMotionChange);

    // Leaving the picture or the description hands the carousel back for a
    // full fresh countdown, the same as leaving the furni row does. Bound
    // once, on elements that outlive every maze shown in them.
    carouselHoldAreas().forEach(area => {
        area.addEventListener("pointerleave", () => {
            if (!carouselHeld() && !furniInUse()) restartAutoAdvance();
        });
        area.addEventListener("focusout", e => {
            if (e.relatedTarget && area.contains(e.relatedTarget)) return;
            if (!furniInUse()) restartAutoAdvance();
        });
    });

    // Restarts the 12s countdown from scratch — called both to kick off the
    // carousel and after any manual navigation, so clicking prev/next or a
    // thumbnail doesn't get immediately overridden by a stale timer.
    function restartAutoAdvance() {
        stopAutoAdvance();
        /* Only for a window that is up and staying up. closeModal() tears
           down the furni cards on its way out, and closing a card restarts
           the carousel — so every close with a card open started a fresh
           12s interval over a window that was fading away, and nothing was
           left to clear it. closeLightbox has always had this guard; it
           lives here now so no other caller has to remember it. (openModal
           starts the carousel only once "open" is on, for the same reason.) */
        if (!modalOverlay.classList.contains("open") || modalOverlay.classList.contains("closing")) return;
        if (!activeGallery || activeGallery.length < 2) return;
        if (reducedMotionQuery.matches || carouselPausedByUser) return;
        if (lightboxOverlay.classList.contains("open")) return;
        /* An older version is up over the current room. Advancing would
           swap the picture out from under a deliberate comparison — and
           worse, silently, since the carousel moving on also clears the
           older-version panel and its picker.

           Guarded here rather than at each caller: opening an older version
           stops the timer itself, but half a dozen other things restart it
           (leaving the furni row, closing the furni card, the arrows, the
           arrow keys) and every one of them would have to remember. */
        if (oldVersionShown >= 0) return;
        autoAdvanceTimer = setInterval(() => {
            // Reading the furni row is a deliberate act, and advancing the
            // room out from under it swaps every icon and closes the card
            // mid-sentence. The timer keeps ticking and simply declines;
            // leaving the row restarts it for a full fresh countdown rather
            // than whatever was left of the interval it interrupted.
            if (furniInUse()) return;
            // The same courtesy for the picture and the description.
            if (carouselHeld()) return;
            /* Nor while the tab is in the background (26 Oct 2026): nobody
               is looking, and every tick there fetched a 900px picture and
               ran a slide for no one. The room left on screen is the one
               waiting when they come back. */
            if (document.hidden) return;
            showGalleryImage(activeIndex + 1);
        }, 12000);
    }

    // Slides the outgoing image out one side while the new one slides in
    // from the other, matching direction so they read as a single swap
    // rather than two unrelated moves. Only ever one slide in flight — a
    // leftover outgoing clone from an interrupted transition is discarded
    // immediately rather than left to finish, so rapid navigation (spamming
    // next, or a manual click right as the timer fires) never stacks clones.
    //
    // The new image is preloaded first and the slide only starts once it's
    // actually decoded — otherwise the incoming image would slide in blank
    // (or showing the browser's broken-image icon) and only paint once the
    // network catches up mid-animation. If navigation moves on again before
    // that load finishes (seq no longer matches), this preload's result is
    // just discarded rather than starting a now-stale slide.
    function slideGalleryImage(oldSrc, oldAlt, newSrc, newAlt, direction) {
        const seq = ++slideRequestSeq;
        let started = false;

        const startSlide = () => {
            if (started || seq !== slideRequestSeq) return;
            started = true;

            if (slideOutgoingEl) {
                slideOutgoingEl.remove();
                slideOutgoingEl = null;
            }

            const outgoing = modalGalleryImg.cloneNode(true);
            outgoing.removeAttribute("id");
            outgoing.classList.add("gallery-slide-outgoing");
            outgoing.src = oldSrc;
            outgoing.alt = oldAlt;
            outgoing.style.transition = "none";
            outgoing.style.transform = "translateX(0)";
            galleryViewport.appendChild(outgoing);
            slideOutgoingEl = outgoing;

            modalGalleryImg.style.transition = "none";
            modalGalleryImg.style.transform = `translateX(${direction * 100}%)`;
            modalGalleryImg.src = newSrc;
            modalGalleryImg.alt = newAlt;

            // Forces the browser to commit the "start" transforms above before
            // the transition to their end state is requested below — without
            // this the two style writes get coalesced into one paint and
            // neither image appears to move.
            void modalGalleryImg.offsetWidth;

            outgoing.style.transition = "";
            modalGalleryImg.style.transition = "";
            outgoing.style.transform = `translateX(${-direction * 100}%)`;
            modalGalleryImg.style.transform = "translateX(0)";

            outgoing.addEventListener("transitionend", () => {
                outgoing.remove();
                if (slideOutgoingEl === outgoing) slideOutgoingEl = null;
            }, { once: true });
        };

        const preload = new Image();
        preload.onload = startSlide;
        // A failed load still has to swap in — the broken-image box is a
        // more honest result than never advancing the carousel again.
        preload.onerror = startSlide;
        preload.src = newSrc;
        if (preload.complete) startSlide();
    }

    // Called by every path that sets the picture without sliding (the
    // instant swap, a room with no screenshot, a gallery-less event, and
    // closing the window). Bumping the seq is what makes a preload still in
    // flight from the previous picture — or the previous maze — give up when
    // it lands, instead of sliding maze A's room into maze B's window; and a
    // half-finished outgoing clone is removed so it can't hang over the new one.
    function cancelGallerySlide() {
        slideRequestSeq++;
        if (slideOutgoingEl) {
            slideOutgoingEl.remove();
            slideOutgoingEl = null;
        }
    }

    // ---------- Related Images ----------

    // How many photo icons show before the rest fold away behind a "+",
    // how long one icon's pop takes, and how far apart they're staggered.
    const PHOTO_ICON_VISIBLE = 5;
    const PHOTO_ICON_POP_MS = 260;
    const PHOTO_ICON_POP_STEP_MS = 55;

    // Opening and closing the folded tail is driven from here rather than a
    // :hover rule, because closing has to animate: display can't be
    // transitioned, so the icons have to stay laid out until their exit
    // animation has played out. .is-closing keeps them in the row for
    // exactly that long, then hands back to the default display:none.
    function expandPhotoStrip(strip) {
        if (!strip || !strip.classList.contains("has-overflow")) return;
        // Not while the fan is one button (a phone, 20 Nov 2026): its icons can't be told apart by a finger anyway.
        const fan = strip.querySelector(".gallery-photo-fan");
        if (fan && getComputedStyle(fan).display !== "none") return;
        clearTimeout(strip._collapseTimer);
        strip.classList.remove("is-closing");
        strip.classList.add("is-open");
    }

    function collapsePhotoStrip(strip) {
        if (!strip || !strip.classList.contains("has-overflow")) return;
        // Held open for as long as a photo frame is up: the icons are how
        // you reach the other pictures, and folding them away the moment
        // the pointer moved across to the frame would be perverse.
        if (openPhotoFrames.length) return;
        if (!strip.classList.contains("is-open")) return;
        strip.classList.remove("is-open");
        strip.classList.add("is-closing");
        clearTimeout(strip._collapseTimer);
        strip._collapseTimer = setTimeout(() => {
            strip.classList.remove("is-closing");
        }, Number(strip.dataset.popOutMs) || PHOTO_ICON_POP_MS);
    }

    // Called whenever a frame opens or the last one closes.
    function syncPhotoStripToFrames() {
        const strip = modalMeta.querySelector(".gallery-photos");
        if (!strip) return;
        if (openPhotoFrames.length) expandPhotoStrip(strip);
        else if (!strip.matches(":hover")) collapsePhotoStrip(strip);
    }

    // One photo-wall icon per related image, sitting at the right-hand end
    // of the modal's meta row. The strip is rebuilt per modal open and left
    // out entirely when a maze/event has no related images, so nothing is
    // left hanging off the end of that row for one that has none.
    function renderRelatedImages(n) {
        const existing = modalMeta.querySelector(".gallery-photos");
        if (existing) existing.remove();

        const related = n.relatedImages || [];
        if (!related.length) return;

        const strip = document.createElement("div");
        strip.className = "gallery-photos";
        // Past this many, the tail is folded away behind a "+" until the
        // strip is hovered — a maze with a dozen related images would
        // otherwise run its icons across the whole meta row.
        const overflows = related.length > PHOTO_ICON_VISIBLE;
        if (overflows) strip.classList.add("has-overflow");

        related.forEach((entry, i) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "gallery-photo-btn";
            // The row runs right to left (see .gallery-photos), so later
            // entries sit further left — and the left one overlaps the right
            // one, which means the z-index has to climb with the index.
            btn.style.zIndex = String(i + 1);
            const label = entry.name || "Related image";
            btn.setAttribute("aria-label", `View related image: ${label}`);
            btn.title = label;
            btn.dataset.track = "photo-open";
            // String(): a name saved as a number threw on .slice and took the
            // whole window down with it (26 Oct 2026; see asText).
            btn.dataset.trackLabel = String(entry.name || "").slice(0, 60);
            btn.addEventListener("click", () => openPhotoFrame(entry));

            if (overflows && i >= PHOTO_ICON_VISIBLE) {
                btn.classList.add("is-overflow");
                // The folded icons all sit to the left of the visible five,
                // and the first of them is the rightmost of that group — so
                // stepping the delay up the list runs the reveal right to
                // left, starting alongside the icons already showing. The
                // fold-back runs the stagger the other way, leaving them
                // left to right.
                btn.style.setProperty("--pop-in-delay", `${(i - PHOTO_ICON_VISIBLE) * PHOTO_ICON_POP_STEP_MS}ms`);
                btn.style.setProperty("--pop-out-delay", `${(related.length - 1 - i) * PHOTO_ICON_POP_STEP_MS}ms`);
            }
            strip.appendChild(btn);
        });

        if (overflows) {
            // Sits where the sixth icon would be. Hovering the strip is what
            // normally opens it; this is here for the tap that has no hover
            // to give, and to say plainly that there are more.
            const more = document.createElement("button");
            more.type = "button";
            more.className = "gallery-photo-more";
            // One above the last visible icon, so it overlaps it the same
            // way every icon overlaps its right-hand neighbour. It only
            // exists while the folded icons are hidden, so it can't collide
            // with theirs.
            more.style.zIndex = String(PHOTO_ICON_VISIBLE + 1);
            const hiddenCount = related.length - PHOTO_ICON_VISIBLE;
            // The count says how many are still folded away, so the row
            // states what it is holding back rather than only hinting.
            more.textContent = `+${hiddenCount}`;
            more.title = `${hiddenCount} more related image${hiddenCount === 1 ? "" : "s"}`;
            more.setAttribute("aria-label", more.title);
            more.addEventListener("click", () => expandPhotoStrip(strip));
            strip.appendChild(more);

            // How long the whole fold-back takes: one icon's animation plus
            // the last one's stagger. Read back by collapsePhotoStrip.
            const lastDelay = (related.length - 1 - PHOTO_ICON_VISIBLE) * PHOTO_ICON_POP_STEP_MS;
            strip.dataset.popOutMs = String(PHOTO_ICON_POP_MS + lastDelay);

            strip.addEventListener("mouseenter", () => expandPhotoStrip(strip));
            strip.addEventListener("mouseleave", () => collapsePhotoStrip(strip));
            // Opens on Tab too, and folds away once focus leaves entirely
            // (relatedTarget is where focus went — null when it left the page).
            strip.addEventListener("focusin", () => expandPhotoStrip(strip));
            strip.addEventListener("focusout", e => {
                if (!strip.contains(e.relatedTarget)) collapsePhotoStrip(strip);
            });
        }

        /* 20 Nov 2026, the scan: on a phone the fan was five 14px slivers and
           an 18px "+24", far too small to aim at. Under a touch screen's
           finger (css: pointer coarse, 640px and under) the whole fan is one
           button over the icons, and each tap opens the next of its
           pictures, the first one first. Hidden everywhere else. */
        const fan = document.createElement("button");
        fan.type = "button";
        fan.className = "gallery-photo-fan";
        fan.style.zIndex = String(related.length + 2);
        const fanLabel = () => `Related pictures (${related.length}): open the next one`;
        fan.setAttribute("aria-label", fanLabel());
        fan.dataset.track = "photo-open";
        fan.dataset.trackLabel = "fan";
        fan.addEventListener("click", () => {
            const next = related.find(r => !openPhotoFrames.some(f => f.dataset.image === r.image))
                || related[0];
            openPhotoFrame(next);
        });
        strip.appendChild(fan);

        // Appended to the meta row, which openModal fills in above this —
        // rebuilding that row wipes anything already inside it, so this has
        // to run after, not before.
        modalMeta.appendChild(strip);
    }

    // Every open frame, in the order they were opened. Each photo-wall icon
    // opens its own, so a visitor can put two pictures side by side and
    // compare them rather than one replacing the other in a single window.
    const openPhotoFrames = [];
    // Cascade counter, so a second frame doesn't land exactly on top of the
    // first and look like nothing happened.
    let photoFrameSeq = 0;
    // Raised past the base z-index each time a frame is touched, so whatever
    // was clicked last comes to the front of the pile.
    let photoFrameTopZ = 300;

    const PHOTO_FRAME_W = 175;
    const PHOTO_FRAME_H = 194;

    // Measured off the rendered box rather than offsetWidth/offsetHeight:
    // those report the frame's unscaled 175x194 even while it's being shown
    // at 2x (see .is-2x), which would let a zoomed frame sit half off the
    // screen. Needs the frame to already be in the document to measure.
    function clampFrame(frame, left, top) {
        const rect = frame.getBoundingClientRect();
        const maxLeft = Math.max(0, window.innerWidth - rect.width);
        const maxTop = Math.max(0, window.innerHeight - rect.height);
        frame.style.left = `${Math.min(maxLeft, Math.max(0, left))}px`;
        frame.style.top = `${Math.min(maxTop, Math.max(0, top))}px`;
    }

    /* The stacking counters used to climb by one on every touch, forever.
       A long visit spent shuffling frames and cards carried them past the
       saved-progress note (900) and the skip link (999), and a card from
       one maze then sat on top of both. Two things keep them in their band
       now: the counter drops back to its base whenever nothing of its kind
       is open, and when it reaches the top of its band the open ones are
       renumbered from the base in the order they are stacked, which keeps
       the same pile with small numbers. (They also now live inside the
       room modal's overlay — see openPhotoFrame — whose own z-index is a
       ceiling none of this can pass.) Returns the new top. */
    function raiseInStack(el, open, base, top, ceiling) {
        if (top >= ceiling) {
            top = base;
            open.filter(o => o !== el)
                .sort((a, b) => (Number(a.style.zIndex) || 0) - (Number(b.style.zIndex) || 0))
                .forEach(o => { o.style.zIndex = String(++top); });
        }
        el.style.zIndex = String(++top);
        return top;
    }

    const PHOTO_FRAME_Z = 300;   // must match .photo-frame z-index in the CSS
    // Fewer than the 19 slots between PHOTO_FRAME_Z and the cards' 320 —
    // see openPhotoFrame.
    const MAX_PHOTO_FRAMES = 12;

    function bringPhotoFrameToFront(frame) {
        // Kept under 320, where the furni cards start (see furniCardTopZ):
        // a card is meant to stand in front of every frame.
        photoFrameTopZ = raiseInStack(frame, openPhotoFrames, PHOTO_FRAME_Z, photoFrameTopZ, 319);
    }

    // The photo frame and the furni card are both fixed-position, draggable,
    // X-closable boxes, so they share the positioning and the drag outright
    // rather than each carrying its own copy. Named for what they do here so
    // the furni-card code doesn't read as if it were operating on a frame.
    const clampToViewport = clampFrame;
    const startCardDrag = startFrameDrag;

    function closePhotoFrame(frame) {
        const i = openPhotoFrames.indexOf(frame);
        if (i !== -1) openPhotoFrames.splice(i, 1);
        /* Closed from inside (its X, or Escape while on it): removing the
           frame took focus with it, and a keyboard user was dropped on
           <body> — outside the room window, with the next Tab starting from
           the top of the page. Back to the photo icon that opened it, or to
           the window itself when that icon has gone. */
        const hadFocus = frame.contains(document.activeElement);
        /* Closed mid-pan or mid-drag (Escape with the button still down):
           a removed element's lost capture is reported to the document, not
           to the box, so neither endPan nor endFrameDrag ever ran and body
           was left with user-select:none — no text on the page could be
           selected until a reload. Nothing can be mid-gesture on a frame
           that is going, so both are undone here. */
        if (frame.classList.contains("is-panning") || dragFrame === frame) {
            document.body.style.userSelect = "";
            if (dragFrame === frame) { dragFrame = null; dragPointerId = null; }
        }
        frame.remove();
        if (!openPhotoFrames.length) photoFrameTopZ = PHOTO_FRAME_Z;
        syncPhotoStripToFrames();
        if (hadFocus) {
            const back = frame._opener;
            if (back && back.isConnected && back.offsetParent !== null) back.focus({ preventScroll: true });
            else if (modalOverlay.classList.contains("open")) modalCard.focus({ preventScroll: true });
        }
    }

    function closeAllPhotoFrames() {
        openPhotoFrames.slice().forEach(closePhotoFrame);
    }

    // ---------- furni found in a room ----------

    // Furni detected in the room image showing above (see the admin scan).
    // One icon per item; the strip is rebuilt on every gallery change, since
    // each room image has its own furni.
    /* Fetches the icons of the rooms either side of the one on screen, so
       paging through a maze finds them already in the HTTP cache rather than
       re-running the wait at every room.

       Only the neighbours, since 27 Oct 2026 (the overnight scan). It used
       to be every room the moment the maze opened, back when the whole site
       had 374 distinct icons; The Little Maze alone now has 797, and opening
       it fetched all of them from FurniIndex for a visitor who might look at
       two rooms. FURNI_WARM_AHEAD rooms forward and FURNI_WARM_BEHIND back
       keep the next click instant at a few dozen requests.

       Deliberately unawaited and error-swallowing: this is a nicety, and a
       furni whose icon 404s should cost nothing more than that icon. */
    const warmedFurniIcons = new Set();
    const FURNI_WARM_BATCH = 12;
    const FURNI_WARM_AHEAD = 3;
    const FURNI_WARM_BEHIND = 1;
    // The furni records of the rooms around activeIndex, shaped as
    // activeFurni is (image -> record), for warmFurniIcons.
    function nearbyFurni() {
        if (!activeFurni || !activeGallery || !activeGallery.length) return null;
        const near = {};
        const n = activeGallery.length;
        for (let d = -FURNI_WARM_BEHIND; d <= FURNI_WARM_AHEAD; d++) {
            if (!d || Math.abs(d) >= n) continue;
            const g = activeGallery[(activeIndex + d + n) % n];
            if (g && g.image && activeFurni[g.image]) near[g.image] = activeFurni[g.image];
        }
        return near;
    }
    function warmFurniIcons(furni) {
        if (!furni) return;
        const queue = [];
        for (const record of Object.values(furni)) {
            // asList: an `items` that is truthy but not a list (an object, a
            // string) made for...of throw — or walk a string's characters.
            // A bare array is a valid record too (see renderFurniStrip).
            for (const item of Array.isArray(record) ? record : asList(record && record.items)) {
                if (!item || item.hidden || !item.icon) continue;
                if (warmedFurniIcons.has(item.icon)) continue;
                warmedFurniIcons.add(item.icon);
                queue.push(item.icon);
            }
        }
        if (!queue.length) return;

        // In idle-time batches at low priority, never in one go. A 35-room
        // maze queues 227 icons, and firing those at once puts 227 requests
        // in front of the room screenshot — which is 100-750KB, is the thing
        // the visitor is actually looking at, and matters far more than an
        // icon three rooms ahead.
        const idle = window.requestIdleCallback || (fn => setTimeout(fn, 200));
        const pump = () => {
            for (const url of queue.splice(0, FURNI_WARM_BATCH)) {
                const img = new Image();
                img.decoding = "async";
                img.fetchPriority = "low";
                img.src = url;
            }
            if (queue.length) idle(pump);
        };
        idle(pump);
    }

    /* Ordering the furni row: theme, then type, then name.

       The row arrives in the order the SCANNER produced it, which is
       descending matched-pixel count — an artefact of the matching algorithm
       and meaningless to a reader. A room image holds sixteen furni at the
       median and up to sixty-four, and two thirds of them hold more than the
       twelve the row shows before it scrolls, so the order is doing real
       work.

       FurniIndex has no category or type field — the whole of what it
       returns is id, name, className, motto, icon, the two sprite grids,
       releaseDate and url. So both keys below are derived from className and
       the display name.

       Hand-added furni sorts exactly like scanned furni and needs no special
       case: the admin picker stores className with each entry it adds, and
       netlify/functions/_furni-payload.js backfills it from the catalogue by
       icon for anything recorded before that existed. An entry that somehow
       still has none falls back to matching on its display name alone, which
       is why the type words below cover ordinary English as well as the
       Habbo class vocabulary. */

    /* Type words, checked against className tokens AND the display name.
       Habbo class names are not all English — sohva is a sofa, amme a bath,
       kaappi a cabinet — so the Finnish shows up here alongside the obvious.
       Order matters: the first list to match wins, which is what keeps
       "turntable" out of Table. Covers 83% of the archive's furni; the rest
       fall to (untyped), which sorts last within its theme. */
    const FURNI_TYPES = [
        ["Bathroom",     ["bath", "toilet", "sink", "shower", "tub", "loo", "portaloo", "amme", "hcamme", "wc"]],
        ["Media",        ["tv", "television", "turntable", "radio", "jukebox", "telephone", "phone", "speaker", "camera", "monitor"]],
        ["Machine",      ["machine", "vendro", "dicemaster", "dice", "fesh", "mtd", "provider", "lever", "switch", "button"]],
        ["Seating",      ["chair", "sofa", "sohva", "stool", "bench", "seat", "throne", "armchair", "sofachair", "tuoli", "pouffe"]],
        ["Table",        ["table", "poyta", "desk", "counter", "nightstand", "coffeetable"]],
        ["Bed",          ["bed", "cot", "bunk", "hammock", "sanky"]],
        ["Plant",        ["plant", "cactus", "bonsai", "tree", "flower", "bush", "palm", "yukka", "pineapple", "garland", "ivy", "fern", "rose"]],
        ["Lighting",     ["lamp", "lantern", "light", "candle", "torch", "chandelier", "bblamp", "dragonlamp", "lamppu"]],
        ["Wall art",     ["poster", "painting", "picture", "banner", "mural", "frame"]],
        ["Storage",      ["shelf", "shelves", "cabinet", "drawer", "wardrobe", "chest", "bookcase", "crate", "box", "kaappi", "limukaappi", "locker"]],
        ["Flooring",     ["rug", "carpet", "mat", "matto", "tile", "tile1", "floor"]],
        ["Divider",      ["door", "gate", "fence", "divider", "screen", "curtain", "wall", "post", "pillar", "column"]],
        ["Food & drink", ["tray", "barrel", "bottle", "cup", "drink", "food", "fruit", "cake", "juice", "icecream", "bar", "tea", "coffee"]],
        ["Decoration",   ["statue", "trophy", "urn", "vase", "fountain", "pillow", "cushion", "parasol", "fan", "balloon", "figure", "ornament", "sign", "flag", "clock", "mirror", "rocket", "teleport", "duck", "elephant", "bunny", "pumpkin", "fireplace", "snowman", "tubes", "pipe"]],
    ];
    const FURNI_TYPE_WORDS = new Set(FURNI_TYPES.reduce((all, [, words]) => all.concat(words), []));

    function furniTokens(entry) {
        return (String(entry.className || "") + " " + String(entry.name || ""))
            .split(/[^a-z0-9]+/i)
            .filter(Boolean)
            .map(t => t.toLowerCase());
    }

    function furniType(entry) {
        const tokens = furniTokens(entry);
        for (const [label, words] of FURNI_TYPES) {
            if (tokens.some(t => words.indexOf(t) !== -1)) return label;
        }
        return null;
    }

    /* The className prefix is the furni's line — gothic_chair, arabian_table,
       tiki_torch. But plenty of prefixes are the OBJECT rather than a line
       (plant_yukka, poster_fox), and those name no theme at all, so a prefix
       counts only when it isn't itself a type word. That rule needs no
       curated list of themes, which is the point: new Habbo lines classify
       themselves. Covers 54% of the archive; the rest sort as unthemed. */
    function furniTheme(entry) {
        const className = String(entry.className || "");
        if (className.indexOf("_") === -1) return null;
        const prefix = className.split(/[_*]/)[0].toLowerCase();
        if (!prefix || /^\d+$/.test(prefix) || FURNI_TYPE_WORDS.has(prefix)) return null;
        return prefix;
    }

    // Anything with no theme sorts after everything that has one, and the
    // same for type within a theme — a known group beats a leftover.
    function compareFurni(a, b) {
        const at = furniTheme(a), bt = furniTheme(b);
        if (at !== bt) {
            if (!at) return 1;
            if (!bt) return -1;
            return at.localeCompare(bt);
        }
        const ak = furniType(a), bk = furniType(b);
        if (ak !== bk) {
            if (!ak) return 1;
            if (!bk) return -1;
            return ak.localeCompare(bk);
        }
        return String(a.name || "").localeCompare(String(b.name || ""), undefined, { numeric: true });
    }

    function renderFurniStrip(record) {
        // The old row's arrows are about to be thrown away; one still
        // scrolling under a resting pointer would otherwise keep its
        // animation loop running against a detached row (see makeFurniArrow).
        furniArrowStops.forEach(stop => stop());
        furniArrowStops.clear();
        furniStrip.innerHTML = "";
        /* An event has no furni on any of its images — its pictures are
           posters rather than rooms — so the row goes entirely rather than
           standing empty with a note about a scan that is never coming.

           The case below for keeping the row's space even when it is empty
           is about a MAZE gallery, where some images have been scanned and
           some have not and the row would otherwise appear and disappear
           between them. An event has no such middle state.

           Nor has a maze with no pictures at all. There is no room image
           for furni to belong to, so "No furni recorded for this room yet"
           was a note about a room that is not on screen, standing in an
           empty band under the maze's thumbnail. */
        if (activeIsEvent || !activeGallery || !activeGallery.length) {
            furniStrip.hidden = true;
            return;
        }
        // The scan stores a record per room image — { scannedAt,
        // roomColours, items } — not a bare list, so a room that found
        // nothing can still say whether it was scanned and skipped or
        // simply had no furni in it. A plain array is accepted too, for
        // anything added by hand.
        // asList rather than `|| []`: an `items` that was an object or a
        // string got through and threw on .filter below.
        const list = Array.isArray(record) ? record : asList(record && record.items);
        // Hidden ones stay in the record — the admin can put them back, and
        // a rescan would only find a false positive again — but never reach
        // the site.
        const furni = list.filter(f => f && !f.hidden && (f.sprite || f.icon)).sort(compareFurni);

        /* The row keeps its space whether or not it has anything to put in
           it. Hiding it outright made the modal jump: the furni row sits
           between the room image and the body, so every room without furni
           pulled the creator, tags, meta and description up by the row's
           full height — and paging through a gallery where some images have
           been scanned and some have not made the whole card twitch on each
           advance.

           An explicit line is also the more honest answer. A missing row
           says nothing; it reads as a room that has no furni in it, when
           what it usually means is a room the scan has not reached yet. */
        furniStrip.hidden = false;
        furniStrip.classList.toggle("is-empty", !furni.length);
        if (!furni.length) {
            const note = document.createElement("p");
            note.className = "furni-strip-empty";
            /* Worded for the common case and the true one at once. "No furni
               data yet" is the state: this room has not been matched against
               the catalogue, or was matched before the catalogue listed what
               is in it. "Not scanned yet" would be wrong for a room that was
               scanned and legitimately found nothing. */
            note.textContent = "No furni recorded for this room yet";
            furniStrip.appendChild(note);
            return;
        }

        // Icons live in their own scroller so a room holding thirty furni
        // scrolls instead of running the row across the whole modal. The
        // wrapper around it is what the end arrows are positioned against —
        // inside the scroller they would slide away with the icons.
        const inner = document.createElement("div");
        inner.className = "furni-strip-inner";
        const scroller = document.createElement("div");
        scroller.className = "furni-strip-scroll";

        furni.forEach(entry => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "furni-icon-btn";
            // No title attribute: it would raise the browser's own tooltip
            // next to the cursor at the same moment the card opens, saying
            // the same thing twice. aria-label carries the name for screen
            // readers without drawing anything.
            btn.setAttribute("aria-label", `Details for ${entry.name || "this furni"}`);
            const img = document.createElement("img");
            // The sprite when there is no icon (5 Oct 2026, the bug scan): a
            // furni the new API has no icon for came through as an empty one.
            img.src = entry.icon || entry.sprite;
            img.alt = "";
            // NOT lazy. The row caps at twelve icons and scrolls, so the
            // browser considered everything past the twelfth off-screen and
            // never requested it — a room with 32 furni loaded 12 of them and
            // left the other 20 blank until they were scrolled to. These
            // average 823 bytes; the whole site's 374 distinct icons come to
            // 300KB, less than one room screenshot. There is nothing here
            // worth deferring.
            img.decoding = "async";
            btn.appendChild(img);

            // Hovering opens the card; the card decides for itself whether to
            // stay (see openFurniCard).
            btn.addEventListener("mouseenter", () => openFurniCard(entry, btn));
            // Keyboard and touch have no hover to give, so the same thing on
            // focus and on click — and a click pins it outright, since there
            // is no pointer to move into it.
            btn.addEventListener("focus", () => { if (!furniRefocusing) openFurniCard(entry, btn); });
            btn.dataset.track = "furni-open";
            btn.dataset.trackLabel = entry.name || "";
            btn.addEventListener("click", e => {
                const card = openFurniCard(entry, btn, true);
                /* Pressed from the keyboard (a click with no pointer behind
                   it reports detail 0): the card's controls — its link, its
                   "also in", its X — sit outside the row in the tab order,
                   so they could be seen but never reached. Focus goes into
                   the card, as a photo frame's does; its X or Escape hands
                   it back to this icon (see closeFurniCard). */
                if (card && e.detail === 0) {
                    const first = card.querySelector(".furni-card-close");
                    if (first) first.focus({ preventScroll: true });
                }
            });
            scroller.appendChild(btn);
        });

        const left = makeFurniArrow(scroller, -1);
        const right = makeFurniArrow(scroller, 1);
        inner.appendChild(left);
        // Leaving the row hands the carousel back — see furniInUse. Bound
        // once on the container, which outlives the icons inside it.
        // ("furni-strip pointerleave")
        if (!furniStrip.dataset.pauseWired) {
            furniStrip.dataset.pauseWired = "1";
            furniStrip.addEventListener("pointerleave", () => {
                if (!furniInUse()) restartAutoAdvance();
            });
        }

        inner.appendChild(scroller);
        inner.appendChild(right);

        // Names the row from the empty space at its left end — the icons are
        // right-aligned, so this costs no room.
        const caption = document.createElement("span");
        caption.className = "furni-strip-caption";
        caption.textContent = "FURNI INFO";
        furniStrip.appendChild(caption);

        furniStrip.appendChild(inner);
        wireFurniScrollHints(inner, scroller, left, right);

    }

    // How fast a hovered arrow drags the row along, in pixels per SECOND —
    // under two icons a second, slow enough to read what is coming past
    // rather than a flick. Measured against elapsed time rather than per
    // frame, or the same hover would run at half speed on a 60Hz screen and
    // double on a 144Hz one.
    const FURNI_HOVER_SCROLL = 60;
    // Every live arrow's stop(), so renderFurniStrip can end their loops
    // before it throws the old row away.
    const furniArrowStops = new Set();

    /* One end-cap of the icon row: a solid arrow that scrolls the row while
       the pointer rests on it, and jumps a full row-width when clicked.
       There is no scrollbar to grab — it ate more height than the icons
       could spare and cut across the chrome — so these are the only visible
       sign the row goes further, which is why they dim rather than vanish
       at the ends: an arrow that disappears takes the hint with it. */
    function makeFurniArrow(scroller, dir) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "furni-strip-arrow " + (dir < 0 ? "is-left" : "is-right");
        btn.setAttribute("aria-label", dir < 0 ? "Scroll furni left" : "Scroll furni right");
        btn.tabIndex = -1;

        let frame = null;
        let last = 0;
        // scrollLeft rounds to whole pixels: assigning 0.9 lands on 1, but
        // assigning 0.33 lands on 0. A per-frame movement below half a pixel
        // therefore does not move the row AT ALL — it reads back the same
        // value it started from, every frame, forever. At 60px/second that
        // is any display above 120Hz. So the fraction is banked here and
        // only whole pixels are ever handed to scrollLeft.
        let carry = 0;
        const step = now => {
            /* The row was rebuilt (the next room) or the window closed
               while the pointer rested here, so no pointerleave ever came —
               and the loop went on scrolling a detached row every frame for
               the rest of the visit. A removed arrow ends its own loop. */
            if (!btn.isConnected) { frame = null; return; }
            // Capped so a backgrounded tab, where frames stop arriving,
            // doesn't come back and jump the row a long way in one step.
            const dt = Math.min(now - last, 100) / 1000;
            last = now;
            carry += FURNI_HOVER_SCROLL * dt * dir;
            const whole = Math.trunc(carry);
            if (whole) {
                scroller.scrollLeft += whole;
                carry -= whole;
            }
            frame = requestAnimationFrame(step);
        };
        const start = () => {
            if (frame !== null) return;
            carry = 0;
            frame = requestAnimationFrame(now => { last = now; step(now); });
        };
        const stop = () => { if (frame !== null) cancelAnimationFrame(frame); frame = null; };
        furniArrowStops.add(stop);

        // Pointer events rather than mouseenter/leave so a touch that lands
        // on the arrow doesn't leave it scrolling forever with no pointer to
        // move away — on touch it is a tap, handled by the click below.
        btn.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") start(); });
        btn.addEventListener("pointerleave", stop);
        btn.addEventListener("pointerdown", stop);
        btn.addEventListener("click", () => {
            stop();
            scroller.scrollBy({ left: scroller.clientWidth * dir, behavior: reducedMotionQuery.matches ? "auto" : "smooth" });
        });
        return btn;
    }

    /* Keeps the arrows honest: hidden entirely when the row fits (nothing to
       hint at), and the one pointing at an end the row has already reached
       is dimmed. The observer matters because the strip is built while the
       modal is still hidden, where every width reads as zero — the first
       real measurement only arrives once it is shown. */
    function wireFurniScrollHints(inner, scroller, left, right) {
        const update = () => {
            const max = scroller.scrollWidth - scroller.clientWidth;
            const atStart = scroller.scrollLeft <= 1;
            const atEnd = scroller.scrollLeft >= max - 1;
            inner.classList.toggle("has-overflow", max > 1);
            left.classList.toggle("is-spent", atStart);
            right.classList.toggle("is-spent", atEnd);
        };
        scroller.addEventListener("scroll", update);
        if (typeof ResizeObserver === "function") new ResizeObserver(update).observe(scroller);
        update();
    }

    // Cards opened by hovering are "transient" — the next hover replaces
    // them. Moving the pointer into one, or dragging it, pins it, so it can
    // be read, dragged around and closed on its own terms. Without that a
    // hover-opened card could never be reached to use its link or its X.
    const openFurniCards = [];

    /* Whether the furni row is currently being used, which holds the room
       carousel where it is. Hover is read from the DOM rather than tracked
       in a variable: the modal can close with the pointer still over the
       strip, and a missed pointerleave would otherwise leave the carousel
       paused for good. Touch has no hover, but a tap opens a card, and an
       open card counts. */
    /* Is the visitor reading the furni row right now? The carousel checks
       this before every advance, so that it never swaps the room out from
       under someone looking at its furni.

       The is-empty test is load-bearing. The strip keeps its space when a
       room has no furni — that is what stopped the modal jumping between
       scanned and unscanned rooms — so a bare ":hover" now also matches a
       50px band containing nothing but the "no furni recorded" note.
       Resting the pointer there paused the gallery indefinitely, with
       nothing on screen to suggest why or how to resume it. Only a row with
       icons in it can be under a deliberate read. */
    function furniInUse() {
        if (openFurniCards.length > 0) return true;
        return !furniStrip.classList.contains("is-empty") && furniStrip.matches(":hover");
    }

    let transientFurniCard = null;
    let furniCardSeq = 0;

    /* Cards stack the same way frames do: whatever was touched last is in
       front. Its own counter rather than the photo frames' one, starting at
       the z-index the CSS gives a card, so that raising a card keeps it
       above the frames instead of dropping it into their range. */
    const FURNI_CARD_Z = 320;  // must match .furni-card z-index in the CSS
    let furniCardTopZ = FURNI_CARD_Z;
    // Set while closeFurniCard hands focus back to an icon, whose own focus
    // handler would otherwise open the card again straight away.
    let furniRefocusing = false;

    // Held inside its own band the same way the frames are (see
    // raiseInStack); the band's top is arbitrary, it only has to exist.
    function bringFurniCardToFront(card) {
        furniCardTopZ = raiseInStack(card, openFurniCards, FURNI_CARD_Z, furniCardTopZ, 399);
    }

    /* The card's height follows its content, and part of that content is a
       sprite that has not arrived yet. Until it loads the card is short, and
       since placement sets the TOP edge, every pixel gained afterwards
       pushes the BOTTOM further below the icon it is supposed to sit on. So
       the card is placed once immediately and again once the sprite has
       settled its height.

       The sprite is capped small in the CSS and sits beside the description,
       so nothing here resizes the card any more — this only re-places it. */
    // Base card, and the widths the sprite shares its row with: 28px of
    // border, a 6px gap, and the description column. At the base width the
    // sprite's share is 92px — anything wider makes the CARD wider by the
    // difference rather than scaling the sprite down.
    const FURNI_CARD_W = 240;      // must match .furni-card width in the CSS
    const FURNI_CARD_CHROME = 148; // 28px border + 6px gap + 114px description
    // 1:1, because the card is now given FurniIndex's own small artwork
    // rather than the large sprite the scanner matched against (see
    // netlify/functions/_furni-payload.js). The two sizes are exactly a
    // factor of two apart — the Study Desk is 82x90 large and 42x45 small —
    // so this used to halve the large one to arrive at the small one's
    // dimensions by downsampling. Now the real asset is to hand, drawing it
    // untouched is both sharper and simpler: no resampling at all, rather
    // than a resample chosen to be the least damaging one available.
    //
    // Sizes hold up: the widest small sprite in the archive is 76px against
    // the 92px the card gives a sprite, so none of them widens the card.
    const FURNI_CARD_SCALE = 1;

    function placeFurniCardForImage(card, place) {
        const img = card.querySelector(".furni-card-icon");
        const apply = () => {
            // Sized here rather than capped in the CSS, so the card can be
            // built around whatever the sprite turns out to be. It only ever
            // grows: a small sprite leaves the card at its base width rather
            // than reshaping it for every furni.
            if (img.naturalWidth) {
                // Rounded to whole pixels: at 1:1 this is already exact,
                // but the rounding keeps the sizing honest if the scale is
                // ever moved off 1 again.
                const w = Math.round(img.naturalWidth * FURNI_CARD_SCALE);
                const h = Math.round(img.naturalHeight * FURNI_CARD_SCALE);
                img.style.width = `${w}px`;
                img.style.height = `${h}px`;
                const needed = w + FURNI_CARD_CHROME;
                card.style.width = needed > FURNI_CARD_W ? `${needed}px` : "";
            }
            // Place again now the sprite has arrived. The card's height
            // follows it, and its final size is only known at this point —
            // before it, the card is an empty box. The first placement can
            // only work from that provisional height, and since the top edge
            // is what gets set, every pixel gained afterwards pushes the
            // BOTTOM further below the icon it is supposed to sit on.
            //
            // Only re-place a card still sitting where it was put: a slow
            // sprite could load after the card has been dragged, and yanking
            // it back out from under the pointer would be worse than leaving
            // it a little off its anchor.
            if (card.style.left === card.dataset.placedLeft) place();
        };
        if (img.complete) apply();
        else {
            img.addEventListener("load", apply, { once: true });
            // A sprite that 404s still settles the card's height — at the
            // alt-text box rather than an image — so it still needs placing.
            img.addEventListener("error", apply, { once: true });
        }
    }

    function closeFurniCard(card) {
        const i = openFurniCards.indexOf(card);
        if (i !== -1) openFurniCards.splice(i, 1);
        if (transientFurniCard === card) transientFurniCard = null;
        // The hover watch lives partly on the ICON, which outlives the card,
        // so it has to be taken off again or every open leaves another pair
        // of listeners on it pointing at a card that no longer exists.
        if (card._teardownHoverWatch) card._teardownHoverWatch();
        // Closed from inside (its X, or Escape on one of its links): focus
        // goes back to the furni icon it came from, not to <body> — the same
        // reason as closePhotoFrame.
        const hadFocus = card.contains(document.activeElement);
        card.remove();
        if (!openFurniCards.length) furniCardTopZ = FURNI_CARD_Z;
        if (hadFocus) {
            const back = card._anchor;
            if (back && back.isConnected) {
                // The icon opens its card on focus; handing focus back must
                // not open the card that was just closed.
                furniRefocusing = true;
                try { back.focus({ preventScroll: true }); } finally { furniRefocusing = false; }
            } else if (modalOverlay.classList.contains("open")) modalCard.focus({ preventScroll: true });
        }
        // restartAutoAdvance itself declines while the window is closing,
        // which is when closeModal runs this for every card still open.
        if (!furniInUse()) restartAutoAdvance();
    }

    function pinFurniCard(card) {
        card.dataset.pinned = "true";
        if (transientFurniCard === card) transientFurniCard = null;
    }

    /* ---------- which other mazes hold this furni ----------

       The scan records, for every room image, which furni were found in it.
       Read the other way round it answers a question nobody could ask
       before: where else is this thing? That is the archive's own data
       being useful about itself, and it is the one thing here no other
       fansite can do — the index already exists, it was simply only ever
       consulted in one direction.

       Built once, lazily, from ROOMS. Keyed by the furni's Furni Index URL
       where it has one, its classname next and its name last, which is
       exactly the key openFurniCard uses to tell two cards apart, so a card
       and its index entry can never disagree about which furni they mean.
       The classname step (1 Oct 2026) is for furni FurniIndex hasn't listed
       yet: same-named colours ("Chair") have no URL to tell them apart. */
    let furniIndexByKey = null;

    function furniKeyOf(entry) {
        return entry.url || entry.className || entry.name || "";
    }

    /* The scan records a maze's furni keyed by the picture it came from, and
       nothing removes that record when the picture itself is deleted from
       the maze. So room.furni can hold rooms that are no longer IN the
       record — illusion-maze still carries a scan for a picture taken out
       of its gallery — and the index counted them: a piece could claim to
       be "in" a maze where no room on show contains it, and the furni
       listing offered a room that opened on a different picture. Only
       pictures the record still shows — its entrance, its gallery, its
       finish — count. */
    function recordImageSet(room) {
        const present = new Set();
        if (room.entrance && room.entrance.image) present.add(room.entrance.image);
        if (room.finish && room.finish.image) present.add(room.finish.image);
        asList(room.gallery).forEach(g => {
            const image = typeof g === "string" ? g : (g && g.image);
            if (image) present.add(image);
        });
        return present;
    }

    // [image, record] for each scanned picture still in the record.
    function liveFurniRecords(room) {
        const present = recordImageSet(room);
        const furni = room.furni && typeof room.furni === "object" ? room.furni : {};
        return Object.entries(furni).filter(([image]) => present.has(image));
    }

    function buildFurniIndex() {
        const index = new Map();
        ROOMS.forEach(room => {
            if (!room.furni || !room.id) return;
            /* A hallway is not a maze (see isHallway), so it cannot be one
               of the "N mazes" a piece is found in. Left in, the index said
               a widespread piece was in 29 mazes while the archive counted
               28 — the same one-out the completion tally had, in the one
               place a reader would most naturally check the number. */
            if (isHallway(room)) return;
            // A furni found in six of a maze's rooms is still one maze.
            const seenHere = new Set();
            liveFurniRecords(room).forEach(([, record]) => {
                asList(record && record.items).forEach(item => {
                    // Hidden by an admin (a false match) never reaches the
                    // site, so it is not "in" anything either — the furni
                    // listing already skipped these; the count did not.
                    if (!item || item.hidden) return;
                    const key = furniKeyOf(item);
                    if (!key || seenHere.has(key)) return;
                    seenHere.add(key);
                    if (!index.has(key)) index.set(key, []);
                    index.get(key).push({ id: room.id, name: room.name || room.id });
                });
            });
        });
        // Alphabetical within each furni, by the same comparison the archive
        // sorts by, so the list reads the way the list of mazes does.
        index.forEach(list => list.sort((a, b) => compareNames(a.name, b.name)));
        return index;
    }

    function mazesWithFurni(entry) {
        if (!furniIndexByKey) furniIndexByKey = buildFurniIndex();
        return furniIndexByKey.get(furniKeyOf(entry)) || [];
    }

    /* ---------- what the archive adds up to ----------

       Counted from the records already in memory rather than asked for: the
       furni index is the same one the "Also in N other mazes" line runs on,
       and the rest is arithmetic over ROOMS and EVENTS.

       These are findings nobody else can produce. Five hundred-odd Origins
       maze screenshots have been scanned for furni, and until now the only
       thing that came out of it was a line at the foot of a tooltip. The
       most-used piece across the whole archive, and the ones that turn up in
       exactly one maze, are the interesting halves of the same index.

       Cached: it walks every room's furni and the answer cannot change while
       the page is open. */
    let archiveStatsCache = null;

    function archiveStats() {
        if (archiveStatsCache) return archiveStatsCache;
        if (!furniIndexByKey) furniIndexByKey = buildFurniIndex();

        // Every image the archive holds of a room, entrance and finish shots
        // included — the count people are actually impressed by.
        let roomImages = 0;
        ROOMS.forEach(room => {
            if (room.entrance && room.entrance.image) roomImages++;
            if (room.finish && room.finish.image) roomImages++;
            // Only rooms that have their picture: an "Awaiting Room Image"
            // entry is a room with no photograph yet.
            asList(room.gallery).forEach(g => { if (g && normalizeGalleryItem(g).image) roomImages++; });
        });

        // Each name in a shared credit ("A, B") is a person of their own,
        // not one more person called "A, B".
        const builders = new Set();
        ROOMS.filter(r => !isHallway(r)).forEach(r => creatorNames(r.creator).forEach(name => builders.add(name.toLowerCase())));
        const hosts = new Set();
        EVENTS.forEach(e => creatorNames(e.host).forEach(name => hosts.add(name.toLowerCase())));

        /* The furni league table. One entry per piece, counting the number
           of DIFFERENT mazes it appears in — a chair placed forty times in
           one room is not a widespread chair.

           A display name is carried alongside the key because the key is
           whatever identified it (a FurniIndex URL, usually), which is not
           something to put in front of a reader. */
        /* Named from the same live, visible scans the index and the furni
           browser read (see furniBrowserEntries), so "N furni the scan has
           identified" here is the browser's "pieces identified" too. */
        const names = new Map();
        ROOMS.filter(room => !isHallway(room)).forEach(room => {
            liveFurniRecords(room).forEach(([, record]) => {
                asList(record && record.items).forEach(item => {
                    if (!item || item.hidden) return;
                    const key = furniKeyOf(item);
                    if (key && item.name && !names.has(key)) names.set(key, item.name);
                });
            });
        });

        const ranked = [...furniIndexByKey.entries()]
            .map(([key, mazes]) => ({ key, name: names.get(key) || key, mazes: mazes.length }))
            .filter(f => f.name && f.name !== f.key)
            .sort((a, b) => b.mazes - a.mazes || compareNames(a.name, b.name));

        const onlyOnce = ranked.filter(f => f.mazes === 1);

        // Which maze holds the most pieces nobody else used. A builder's
        // taste, measured rather than asserted.
        const uniqueByMaze = new Map();
        onlyOnce.forEach(f => {
            const home = (furniIndexByKey.get(f.key) || [])[0];
            if (!home) return;
            if (!uniqueByMaze.has(home.id)) uniqueByMaze.set(home.id, { name: home.name, n: 0 });
            uniqueByMaze.get(home.id).n++;
        });
        const rarest = [...uniqueByMaze.entries()]
            .map(([id, v]) => ({ id, ...v }))
            .sort((a, b) => b.n - a.n || compareNames(a.name, b.name))[0] || null;

        archiveStatsCache = {
            // Hallways are not mazes — see isHallway. Counting them here
            // would put the stats block one out from the walked tally,
            // which counts the same set.
            mazes: ROOMS.filter(r => !isHallway(r)).length,
            events: EVENTS.length,
            roomImages,
            people: new Set([...builders, ...hosts]).size,
            furniKinds: ranked.length,
            mostUsed: ranked[0] || null,
            runnersUp: ranked.slice(1, 4),
            onlyOnce: onlyOnce.length,
            rarest
        };
        return archiveStatsCache;
    }

    /* ---------- browsing the archive by furni ----------

       Every piece the scan has identified, as a wall of sprites. Pressing
       one hands over to furniFilter — the listing that has always existed
       behind the "Also in N other mazes" line at the foot of a furni card,
       and was reachable ONLY from there: you had to already be inside a
       maze, looking at a piece, to discover that the archive could answer
       this question at all.

       WHY IT IS BANDED, RAREST FIRST

       This was a list of 434 names sorted most-widespread first, and both
       halves of that were wrong.

       The sort was backwards. The top of the list was "Fireplace, 28
       mazes" — and filtering the archive down to 28 of its 39 mazes is not
       a filter, it is almost the whole archive. The pieces worth finding
       are at the other end: nearly half of everything the scan knows about
       turns up in exactly ONE maze, and a piece only one maze ever used is
       that maze's fingerprint. Those were two hundred rows down.

       And a list of names is the wrong shape for objects whose entire
       appeal is that they are pictures. You could search it if you already
       knew what you wanted, which is the one case that did not need help.
       Sprites in a grid can be browsed; names in a list can only be read.

       So: rarest band first, each one captioned with the single maze that
       used it, then the pieces a handful of mazes share, then the common
       kit last. The bands are worked out from the data at render time
       rather than written down, so they stay honest as the scan grows. */

    // Where the bands fall. Absolute counts rather than proportions of the
    // archive: "only one maze uses this" means the same thing whether the
    // archive holds thirty mazes or three hundred.
    const FURNI_SOLO = 1;
    const FURNI_FEW_MAX = 4;

    function furniBrowserEntries() {
        if (!furniIndexByKey) furniIndexByKey = buildFurniIndex();
        const seen = new Map();
        /* Filtered here as well as in the index, and that matters: a piece
           found ONLY in the hallway would otherwise be listed with a count
           of zero and fall through all three bands, which sort on 1, 2-4
           and 5+. It would vanish from the page without saying so. */
        /* Walked the way buildFurniIndex walks it — only pictures still in
           the record (liveFurniRecords), and never an item an admin hid —
           so a piece's tile and its count come from the same scans. This
           read every scan ever stored, including ones for pictures since
           deleted, so a piece seen only in a removed picture was listed
           with a count the index did not agree with (often zero, which
           fell through every band), and the head's "pieces identified"
           counted it. Anything the index has no maze for is dropped below. */
        ROOMS.filter(room => !isHallway(room)).forEach(room => {
            liveFurniRecords(room).forEach(([, record]) => {
                asList(record && record.items).forEach(item => {
                    if (!item || item.hidden) return;
                    const key = furniKeyOf(item);
                    if (!key || seen.has(key)) return;
                    const mazes = furniIndexByKey.get(key) || [];
                    // The small in-room sprite where the scan recorded one,
                    // the catalogue icon otherwise — the same fallback the
                    // furni card itself uses.
                    seen.set(key, {
                        key,
                        // As text (26 Oct 2026): the browser lower-cases it
                        // to search, and a name that was not a string threw
                        // there and left the whole view blank.
                        name: item.name ? String(item.name) : key,
                        icon: item.sprite || item.icon || "",
                        mazes: mazes.length,
                        // Carried only when there IS one, because naming it
                        // is the whole point of the first band.
                        only: mazes.length === 1 ? mazes[0] : null
                    });
                });
            });
        });
        return [...seen.values()]
            .filter(f => f.name && f.name !== f.key && f.mazes > 0)
            // Rarest first, and alphabetically within a count so the grid
            // has an order you can follow rather than an arbitrary one.
            .sort((a, b) => a.mazes - b.mazes || compareNames(a.name, b.name));
    }

    function furniTileHtml(f, opts) {
        /* The caption under each sprite carries the finding, not the
           number: for a piece only one maze used, that maze's name is far
           more interesting than the digit 1 — unless the tile already sits
           under that maze's name (opts.inMaze, the signature groups). */
        const caption = opts && opts.inMaze ? ""
            : f.only
            ? `only in ${escapeHtml(f.only.name)}`
            : `${f.mazes} mazes`;
        const label = f.only
            ? `${f.name}: used only by ${f.only.name}`
            : `${f.name}: in ${f.mazes} mazes`;
        return `
            <button type="button" class="furni-tile" data-furni-key="${escapeHtml(f.key)}" data-focus-key="${escapeHtml("furni:" + f.key)}"
                    aria-label="${escapeHtml(label)}">
                <span class="furni-tile-art">
                    ${f.icon
                        ? `<img src="${escapeHtml(f.icon)}" alt="" loading="lazy" decoding="async">`
                        : `<span class="furni-tile-art-missing" aria-hidden="true"></span>`}
                </span>
                <span class="furni-tile-name">${escapeHtml(f.name)}</span>
                ${caption ? `<span class="furni-tile-meta">${caption}</span>` : ""}
            </button>`;
    }

    /* Which of the browser's shortened lists are open in full (2 Oct 2026):
       band keys, and "sig:<maze id>" for one maze's signature pieces. Kept
       for the visit, so a re-render (a tick, a search cleared) doesn't
       fold them back up. */
    const furniOpen = new Set();
    // Whole rows of the desktop panel's five tiles across.
    const FURNI_BAND_CAP = 10;
    const FURNI_SIG_MAZES = 6;
    const FURNI_SIG_SAMPLE = 5;

    /* data-focus-key on these and on the complete-maze names (10 Oct 2026,
       the bug scan): render() can only hand focus back to something that
       carries one, so another tab's tick or the account's ticks arriving
       redrew the browser and dropped a keyboard user on <body>. */
    function furniMoreHtml(openKey, total, shown) {
        const open = furniOpen.has(openKey);
        if (!open && total <= shown) return "";
        return `<button type="button" class="view-switch-btn furni-band-more" data-open-key="${escapeHtml(openKey)}" data-focus-key="${escapeHtml("furni-more:" + openKey)}" aria-expanded="${open}">${open ? "Show fewer" : `Show all ${total}`}</button>`;
    }

    /* A band's tiles. `cap` shortens it to its first few, with a button for
       the rest — the browse view's bands run to hundreds (2 Oct 2026, the
       owner's: "massive"); a search shows every match uncapped. */
    function furniBandHtml(band) {
        if (!band.items.length) return "";
        const open = !band.cap || furniOpen.has(band.key);
        const items = open ? band.items : band.items.slice(0, band.cap);
        return `
            <section class="furni-band">
                <h4 class="furni-band-head">
                    <span class="furni-band-title">${escapeHtml(band.title)}</span>
                    <span class="furni-band-count">${band.items.length}</span>
                </h4>
                <p class="furni-band-note">${escapeHtml(band.note)}</p>
                <div class="furni-grid">${items.map(f => furniTileHtml(f)).join("")}</div>
                ${band.cap ? furniMoreHtml(band.key, band.items.length, band.cap) : ""}
            </section>`;
    }

    /* SIGNATURE PIECES (2 Oct 2026, the owner's). The furni only one maze
       used were a wall of 460 tiles, nearly half of them The Little Maze's.
       Grouped by maze instead, the mazes with the most first, each with a
       few of its pieces: which mazes went their own way, and with what.
       The sample is the same few every visit (ordered by a hash of the key
       rather than alphabetically, so it isn't always the A's). */
    function furniSignatureHtml(solo) {
        if (!solo.length) return "";
        const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
        const byMaze = new Map();
        solo.forEach(f => {
            if (!f.only) return;
            const id = f.only.id || f.only.name;
            if (!byMaze.has(id)) byMaze.set(id, { id, name: f.only.name, items: [] });
            byMaze.get(id).items.push(f);
        });
        const groups = [...byMaze.values()]
            .sort((a, b) => b.items.length - a.items.length || compareNames(a.name, b.name));
        const shown = furniOpen.has("sig") ? groups : groups.slice(0, FURNI_SIG_MAZES);
        return `
            <section class="furni-band">
                <h4 class="furni-band-head">
                    <span class="furni-band-title">Signature pieces</span>
                    <span class="furni-band-count">${solo.length}</span>
                </h4>
                <p class="furni-band-note">${solo.length} pieces turn up in one maze and nowhere else. These are the mazes that went their own way the most.</p>
                <div class="furni-sig-list">
                    ${shown.map(g => {
                        const key = "sig:" + g.id;
                        // Opened in full, the sample stays at the front and
                        // the rest follow alphabetically, so the five just
                        // looked at don't scatter.
                        const sample = g.items.slice().sort((a, b) => hash(a.key) - hash(b.key)).slice(0, FURNI_SIG_SAMPLE);
                        const items = furniOpen.has(key)
                            ? sample.concat(g.items.filter(f => !sample.includes(f)))
                            : sample;
                        return `
                        <div class="furni-sig">
                            <p class="furni-sig-head">
                                <span class="furni-sig-name">${escapeHtml(g.name)}</span>
                                <span class="furni-sig-n">${g.items.length} only here</span>
                            </p>
                            <div class="furni-grid">${items.map(f => furniTileHtml(f, { inMaze: true })).join("")}</div>
                            ${furniMoreHtml(key, g.items.length, FURNI_SIG_SAMPLE)}
                        </div>`;
                    }).join("")}
                </div>
                ${groups.length > FURNI_SIG_MAZES
                    ? `<button type="button" class="view-switch-btn furni-band-more" data-open-key="sig" data-focus-key="furni-more:sig" aria-expanded="${furniOpen.has("sig")}">${furniOpen.has("sig") ? "Show fewer mazes" : `Show all ${groups.length} mazes`}</button>`
                    : ""}
            </section>`;
    }

    function renderFurniBrowser() {
        const all = furniBrowserEntries();
        // Trimmed like the archive's own search (matchesQuery): a stray
        // trailing space typed or pasted into the box otherwise matched
        // only names with a space at that point, and emptied the grid.
        const q = query.trim().toLowerCase();
        /* THE BOX'S FILTERS WORK HERE TOO (1 Oct 2026). The whole box was
           matched against furni names as one string, so the syntax the
           chips teach — tag:illusion, by:"X" — found no furni at all and
           said so. It is now read by parseSearch: words (and furni:) match
           a piece's name, minus-words rule names out, and the maze filters
           narrow the pieces to those found in the mazes they match. A
           tile's count stays its count across the whole archive. */
        let entries = all;
        let filtered = false;
        /* Searching only once the box says something (10 Oct 2026). A
           filter still being typed ("by:" before its name, a lone "-")
           parses to nothing, and every band was un-capped under "430
           pieces match 'by:'" — the whole browser drawn at once, labelled
           as a search. Until something parses, it is still browsing. */
        let searching = false;
        if (q) {
            const s = parseSearch(query.trim());
            const names = s.words.concat(s.keys.filter(k => k.key === "furni").map(k => k.value));
            const notNames = s.not.concat(s.notKeys.filter(k => k.key === "furni").map(k => k.value));
            const mazeKeys = s.keys.filter(k => k.key !== "furni");
            const mazeNot = s.notKeys.filter(k => k.key !== "furni");
            searching = !!(names.length || notNames.length || mazeKeys.length || mazeNot.length);
            let inMazes = null;
            if (mazeKeys.length || mazeNot.length) {
                filtered = true;
                inMazes = new Set();
                /* keyMatches reads the NORMALIZED shape (owner, dateValue),
                   as matchesQuery hands it; a raw room has creator and added
                   instead, so by: and year: matched no maze at all and every
                   such search came back empty. */
                const asMaze = room => normalize(room, false);
                ROOMS.filter(room => {
                    if (isHallway(room)) return false;
                    const n = asMaze(room);
                    return mazeKeys.every(k => keyMatches(n, k)) && !mazeNot.some(k => keyMatches(n, k));
                })
                    .forEach(room => liveFurniRecords(room).forEach(([, record]) => {
                        asList(record && record.items).forEach(item => {
                            const key = item && !item.hidden ? furniKeyOf(item) : "";
                            if (key) inMazes.add(key);
                        });
                    }));
            }
            entries = all.filter(f => {
                const name = f.name.toLowerCase();
                return names.every(w => name.includes(w)) && !notNames.some(w => name.includes(w))
                    && (!inMazes || inMazes.has(f.key));
            });
        }

        if (!entries.length) {
            grid.innerHTML = "";
            emptyEl.textContent = !all.length
                ? "The archive has not been scanned for furni yet."
                : filtered
                    ? "No furni has been found in the mazes that search matches."
                    : "No furni by that name has been found in the archive.";
            emptyEl.style.display = "block";
            return;
        }
        emptyEl.style.display = "none";

        const solo = entries.filter(f => f.mazes === FURNI_SOLO);
        // Most-shared first in this one (2 Oct 2026): it is shortened to its
        // first few, and those should be the ones nearest to common.
        const few = entries.filter(f => f.mazes > FURNI_SOLO && f.mazes <= FURNI_FEW_MAX)
            .slice()
            .sort((a, b) => b.mazes - a.mazes || compareNames(a.name, b.name));
        // Most-used first in this one, because within "everything common"
        // the ranking IS the interesting part.
        const common = entries.filter(f => f.mazes > FURNI_FEW_MAX)
            .slice()
            .sort((a, b) => b.mazes - a.mazes || compareNames(a.name, b.name));

        /* The common kit leads now, then the mazes' signature pieces, then
           the handful (2 Oct 2026, the owner's). Browsing, each is cut to a
           few with "Show all"; a search shows every match, uncapped, and the
           one-maze pieces as the plain band they were — a search is for
           finding a piece, not for browsing mazes. */
        const cap = searching ? 0 : FURNI_BAND_CAP;
        const commonBand = {
            key: "common",
            title: "The common kit",
            // Opened in full ("Show all"), it no longer shows only the top few.
            note: searching || furniOpen.has("common") || common.length <= cap ? "What most Origins mazes are built from, most widespread first."
                : `What most Origins mazes are built from: the ${Math.min(cap, common.length)} most widespread of ${common.length}.`,
            items: common, cap
        };
        const fewBand = {
            key: "few",
            title: "Shared by a handful",
            note: `In ${FURNI_SOLO + 1} to ${FURNI_FEW_MAX} mazes: the pieces a few builders found and the rest did not.`,
            items: few, cap
        };
        const bandsHtml = searching
            ? [commonBand, { key: "solo", title: "Used by one maze alone", note: "Nobody else built with these.", items: solo }, fewBand].map(furniBandHtml).join("")
            : furniBandHtml(commonBand) + furniSignatureHtml(solo) + furniBandHtml(fewBand);

        /* A proper head, because without one this view arrived with no
           explanation of itself: a wall of four hundred sprites and a
           single line of small print. It is the least self-evident thing on
           the site — nothing else here is a list of OBJECTS — so it needs
           to say what was done, what came of it, and what pressing one of
           them will do.

           Every figure is counted from `all`, the same array the bands
           below are built from, so the summary and the thing it summarises
           cannot disagree. Counting them independently is exactly what put
           the progress card's difficulty breakdown six mazes out. */
        const soloCount = all.filter(f => f.mazes === FURNI_SOLO).length;
        const widest = all.reduce((best, f) => (!best || f.mazes > best.mazes ? f : best), null);

        const stat = (n, label) =>
            `<div class="furni-stat">
                <span class="furni-stat-n">${escapeHtml(Number(n).toLocaleString("en-GB"))}</span>
                <span class="furni-stat-l">${escapeHtml(label)}</span>
            </div>`;

        /* Which mazes' furni listings are whole (2 Oct 2026, the owner's):
           ticked one by one in /warren ("Furni complete" on a maze's row),
           named here alphabetically as one line of prose rather than a
           list. Said only once at least one maze is ticked. */
        // compareNames is the archive's own name order: decorations and a
        // leading "The" set aside, so "*ÕMaze EmpireÕ*" files under M.
        const complete = ROOMS.filter(r => r && r.furniComplete === true && !isHallway(r) && String(r.name || "").trim())
            .sort((a, b) => compareNames(a.name, b.name));
        // Each name opens its maze (wired below, with the tiles).
        const completeHtml = complete.length
            ? `<p class="furni-head-complete">Not all mazes' furni listings are fully complete. Currently these mazes have 100% furni listings:
                <span class="furni-head-complete-names">${complete.map((r, i) =>
                    `<span class="furni-head-complete-one"><button type="button" class="furni-head-complete-link" data-room-id="${escapeHtml(r.id)}" data-focus-key="${escapeHtml("furni-complete:" + r.id)}">${escapeHtml(String(r.name).trim())}</button>${i < complete.length - 1 ? "," : ""}</span>`).join(" ")}</span></p>`
            : "";

        const head = `
            <section class="furni-head">
                ${completeHtml}
                <h3 class="furni-head-title">Browse by furni</h3>
                <p class="furni-head-blurb">Every room picture in the archive has been scanned and matched
                    against Habbo's furni catalogue. This is what it found. Pick any piece to see every
                    maze it turns up in.</p>
                <div class="furni-head-stats">
                    ${stat(all.length, "pieces identified")}
                    ${stat(soloCount, soloCount === 1 ? "used by one maze" : "used by one maze only")}
                    ${widest ? stat(widest.mazes, "mazes at its widest") : ""}
                </div>
                ${searching
                    ? `<p class="furni-head-filter">${entries.length} ${entries.length === 1 ? "piece matches" : "pieces match"} “${escapeHtml(query.trim())}”.</p>`
                    : ""}
            </section>`;

        grid.innerHTML = head + bandsHtml;

        grid.querySelectorAll(".furni-band-more").forEach(btn => {
            btn.addEventListener("click", () => {
                const key = btn.dataset.openKey;
                const closing = furniOpen.has(key);
                if (closing) furniOpen.delete(key); else furniOpen.add(key);
                renderFurniBrowser();
                // Back on the same button, now saying the opposite.
                const again = [...grid.querySelectorAll(".furni-band-more")].find(b => b.dataset.openKey === key);
                if (again) {
                    again.focus({ preventScroll: true });
                    /* "Show fewer" under a list of hundreds pulls the button
                       up past the top of the panel, leaving the visitor
                       looking at the next band with no idea where it went
                       (night 3, 2 Oct 2026). Brought back into view, the
                       least distance. Not on opening: that would jump past
                       the very tiles just shown. */
                    if (closing) again.scrollIntoView({ block: "nearest" });
                }
            });
        });

        /* A piece opens IN PLACE (2 Oct 2026, the owner's): the mazes that
           use it, in a panel under its row, rather than the whole view
           swapping to a filtered listing that read as leaving the browser.
           Pressing it again closes it. */
        grid.querySelectorAll(".furni-tile").forEach(btn => {
            btn.setAttribute("aria-expanded", "false");
            btn.addEventListener("click", e => {
                const key = btn.dataset.furniKey;
                furniExpanded = furniExpanded === key ? null : key;
                placeFurniExpand(all);
                /* Into the panel when the keyboard opened it (10 Oct 2026).
                   The panel goes after the LAST tile of the row, so Tab from
                   the piece walked the rest of the row first and the panel
                   it had just opened was out of order. detail 0 is a
                   keyboard click; a mouse or finger leaves focus be. */
                if (e.detail === 0 && furniExpanded === key) {
                    const close = grid.querySelector(".furni-expand .furni-expand-close");
                    if (close) close.focus();
                }
            });
        });

        // The complete-mazes line's names open their maze, over this view.
        grid.querySelectorAll(".furni-head-complete-link").forEach(btn => {
            btn.addEventListener("click", () => {
                const room = ROOMS.find(r => r.id === btn.dataset.roomId);
                if (room) openModal(normalize(room, false));
            });
        });

        placeFurniExpand(all);
    }

    /* Which piece is open in place: furniExpanded, declared beside showFurni
       near the top, since render() reads it from its first call. */

    // The mazes a piece is in, each with the rooms it was found in, in the
    // order they are walked; the mazes with the most rooms first.
    function furniMazesFor(key) {
        const out = [];
        ROOMS.filter(room => !isHallway(room)).forEach(room => {
            const images = [];
            liveFurniRecords(room).forEach(([image, record]) => {
                if (asList(record && record.items).some(f => f && !f.hidden && furniKeyOf(f) === key)) images.push(image);
            });
            if (images.length) out.push({ room, images: images.sort((a, b) => galleryOrderOf(room, a) - galleryOrderOf(room, b)) });
        });
        return out.sort((a, b) => b.images.length - a.images.length || compareNames(a.room.name, b.room.name));
    }

    /* The panel goes after the LAST tile on the opened tile's row, spanning
       the grid (grid-column 1 / -1), so it opens beneath the whole row and
       the tiles after it move down rather than reflowing around it. Re-run
       on a re-render and on a resize, which can move the row's end. */
    function placeFurniExpand(all) {
        grid.querySelectorAll(".furni-expand").forEach(el => el.remove());
        grid.querySelectorAll(".furni-tile.is-open").forEach(t => {
            t.classList.remove("is-open");
            t.setAttribute("aria-expanded", "false");
            // Nothing to point at once the panel has gone.
            t.removeAttribute("aria-controls");
        });
        if (!furniExpanded) { furniRevealOnRender = false; return; }
        const tile = [...grid.querySelectorAll(".furni-tile")].find(t => t.dataset.furniKey === furniExpanded);
        const entry = (all || furniBrowserEntries()).find(f => f.key === furniExpanded);
        /* The reveal goes with it (night 3): left set when the piece was not
           on show, the NEXT tile anybody pressed was scrolled to the middle
           of the panel and refocused, as if it were coming back. */
        if (!tile || !entry) { furniExpanded = null; furniRevealOnRender = false; return; }

        let last = tile;
        for (const t of tile.parentElement.querySelectorAll(":scope > .furni-tile")) {
            if (t.offsetTop === tile.offsetTop) last = t;
        }
        const mazes = furniMazesFor(entry.key);
        const panel = document.createElement("div");
        panel.className = "furni-expand";
        panel.id = "furni-expand";
        panel.setAttribute("role", "region");
        panel.setAttribute("aria-label", `Mazes with ${entry.name}`);
        panel.innerHTML = `
            <p class="furni-expand-head">
                <span class="furni-expand-title"><span class="furni-expand-name">${escapeHtml(entry.name)}</span> - <span class="furni-expand-n">${mazes.length} ${mazes.length === 1 ? "Maze" : "Mazes"}</span></span>
                <button type="button" class="furni-expand-close" data-focus-key="furni-expand:close">Close</button>
            </p>
            <div class="furni-expand-mazes">
                ${mazes.map((m, i) => `
                    <button type="button" class="furni-expand-maze" data-i="${i}" data-focus-key="${escapeHtml("furni-expand:" + m.room.id)}">
                        <span class="furni-expand-maze-name">${escapeHtml(m.room.name || m.room.id)}</span>
                        <span class="furni-expand-maze-n">${m.images.length} ${m.images.length === 1 ? "room" : "rooms"}</span>
                    </button>`).join("")}
            </div>
            <button type="button" class="view-switch-btn furni-band-more furni-expand-rooms" data-focus-key="furni-expand:rooms">See every room</button>`;
        last.after(panel);
        tile.classList.add("is-open");
        tile.setAttribute("aria-expanded", "true");
        tile.setAttribute("aria-controls", "furni-expand");
        // Back from "See every room": the piece where the visitor left it.
        if (furniRevealOnRender) {
            furniRevealOnRender = false;
            tile.scrollIntoView({ block: "center" });
            tile.focus({ preventScroll: true });
        }

        // A maze opens at the first room the piece is in, over this view, so
        // closing it comes back here with the panel still open.
        panel.querySelectorAll(".furni-expand-maze").forEach(btn => {
            btn.addEventListener("click", () => {
                const m = mazes[Number(btn.dataset.i)];
                if (m) openModal(normalize(m.room, false), { atImage: m.images[0] });
            });
        });
        // Close: the panel goes, and focus back to the piece that opened it.
        panel.querySelector(".furni-expand-close").addEventListener("click", () => {
            furniExpanded = null;
            placeFurniExpand(all);
            tile.focus({ preventScroll: true });
        });
        // Every room's picture, as the listing it used to open.
        panel.querySelector(".furni-expand-rooms").addEventListener("click", () => {
            furniExpanded = null;
            furniFilter = {
                key: entry.key,
                name: entry.name,
                icon: entry.icon,
                // Nothing to go "Back" to: this was reached from the
                // browser, not from inside a maze. The chip drops that
                // button on its own when this is unset.
                fromMazeId: null,
                // ...but clearing it goes back to the browser, with this
                // piece open again (see leaveFurniFilter).
                fromBrowser: true,
                // And with the search it was found by: a piece found by a
                // search is often not on show without one (the bands are
                // shortened, the signature groups sampled), so going back
                // with the box empty could not open it again.
                fromQuery: query.trim()
            };
            // The search term narrowed the FURNI list; it would narrow
            // the maze list too, and mean something different there.
            searchInput.value = "";
            query = "";
            render();
            const results = document.querySelector(".home-results");
            if (results) results.scrollTop = 0;
        });
    }

    /* Clearing a furni filter (2 Oct 2026, the owner's). One opened from
       the browser's "See every room" goes back to the browser with that
       piece open again, rather than out to the maze list; any other (one
       from a maze's furni card) leaves furni altogether, as before. The
       caller renders. */
    let furniRevealOnRender = false;
    function leaveFurniFilter() {
        const was = furniFilter;
        furniFilter = null;
        if (was && was.fromBrowser) {
            showFurni = true;
            furniExpanded = was.key;
            furniRevealOnRender = true;
            // The browser as it was left, search and all (night 3, 2 Oct
            // 2026): see fromQuery. Set after the callers' own clearing of
            // the box, which runs first.
            if (was.fromQuery) {
                searchInput.value = was.fromQuery;
                query = was.fromQuery;
            }
            return true;
        }
        return false;
    }

    /* Escape closes the open piece's panel and goes back to its tile — only
       while focus is in the browser itself, so a maze opened from the panel
       keeps Escape for closing the maze. */
    document.addEventListener("keydown", e => {
        if (e.key !== "Escape" || !furniExpanded || !showFurni || furniFilter) return;
        const active = document.activeElement;
        if (!active || !grid.contains(active)) return;
        const tile = [...grid.querySelectorAll(".furni-tile")].find(t => t.dataset.furniKey === furniExpanded);
        e.preventDefault();
        furniExpanded = null;
        placeFurniExpand();
        if (tile) tile.focus({ preventScroll: true });
    });

    let furniExpandResize = 0;
    window.addEventListener("resize", () => {
        if (!furniExpanded) return;
        clearTimeout(furniExpandResize);
        furniExpandResize = setTimeout(() => {
            if (!showFurni || furniFilter) return;
            /* The panel is rebuilt, and whatever in it had focus — or opened
               the maze window now over it — is carried to its new copy
               (night 3, 2 Oct 2026). A phone fires resize as its toolbar
               slides away on a scroll and as its keyboard opens: focus on
               one of the panel's buttons fell to <body>, and a maze opened
               from it had no button to come back to on closing. */
            const old = document.getElementById("furni-expand");
            const keyIn = el => (old && el && old.contains(el) && el.dataset ? el.dataset.focusKey : null);
            const focusKey = keyIn(document.activeElement);
            const triggerKey = keyIn(modalTriggerEl);
            placeFurniExpand();
            const fresh = document.getElementById("furni-expand");
            const find = key => (fresh && key
                ? [...fresh.querySelectorAll("[data-focus-key]")].find(el => el.dataset.focusKey === key)
                : null);
            const again = find(focusKey);
            if (again) again.focus({ preventScroll: true });
            const trigger = find(triggerKey);
            if (trigger) modalTriggerEl = trigger;
        }, 150);
    });

    /* The stats block that opens the Timeline.

       At the top of the Timeline rather than on a page of its own because
       this is the one view that already takes the whole archive as its
       subject — the numbers are the same thing the years below them say, in
       one line instead of three hundred.

       Every figure is a real count, and the two furni lines are the reason
       the block exists: they are the only place the scan's findings are
       stated as findings. */
    function archiveStatsHtml() {
        const s = archiveStats();
        const tile = (n, label) =>
            `<div class="archive-stat">
                <span class="archive-stat-n">${escapeHtml(Number(n).toLocaleString("en-GB"))}</span>
                <span class="archive-stat-l">${escapeHtml(label)}</span>
            </div>`;

        const facts = [];
        if (s.mostUsed) {
            facts.push(`<p class="archive-fact"><span>Most widespread furni</span>
                <strong>${escapeHtml(s.mostUsed.name)}</strong>
                <em>in ${s.mostUsed.mazes} of ${s.mazes} mazes</em></p>`);
        }
        if (s.rarest && s.rarest.n > 1) {
            // The value here is a MAZE, not a furni — the label has to say
            // so, or the line reads as naming a piece called "The Little
            // Maze".
            facts.push(`<p class="archive-fact"><span>Most singular maze</span>
                <strong>${escapeHtml(s.rarest.name)}</strong>
                <em>${s.rarest.n} furni no other maze used</em></p>`);
        }
        if (s.onlyOnce) {
            facts.push(`<p class="archive-fact"><span>Found in a single maze</span>
                <strong>${s.onlyOnce} furni</strong>
                <em>of ${s.furniKinds} the scan has identified</em></p>`);
        }

        return `<section class="archive-stats" aria-label="What the archive holds">
            <div class="archive-stat-row">
                ${tile(s.mazes, s.mazes === 1 ? "maze" : "mazes")}
                ${tile(s.roomImages, "rooms photographed")}
                ${tile(s.events, s.events === 1 ? "event" : "events")}
                ${tile(s.people, "builders and hosts")}
            </div>
            ${facts.length ? `<div class="archive-facts">${facts.join("")}</div>` : ""}
        </section>`;
    }

    /* Which furni the archive listing is currently filtered to, or null.

       This is the cleaner half of the reverse index. The card used to name
       the other mazes itself, which meant a list of up to six links inside a
       240px tooltip — cramped, and a second, worse listing of mazes sitting
       a few pixels from the real one. Now the card states the count and
       hands the question over: pressing it closes the modal and puts those
       mazes in the archive window, in the rows the archive already uses,
       with a chip at the top saying what is being shown and offering the way
       out. One line in the card, a real list where lists belong. */
    let furniFilter = null;

    function renderFurniAlsoIn(card, entry) {
        const block = card.querySelector(".furni-card-also");
        if (!block) return;

        // Everything but the maze whose room is currently open — "also in"
        // means elsewhere, and the visitor is already looking at this one.
        const others = mazesWithFurni(entry).filter(m => m.id !== activeRoomId);
        if (!others.length) {
            block.remove();
            return;
        }

        block.hidden = false;
        block.textContent = others.length === 1
            ? "Also in 1 other maze"
            : `Also in ${others.length} other mazes`;
        block.title = `Show every maze with ${entry.name || "this furni"} in it`;
        block.dataset.track = "furni-also-list";
        block.dataset.trackLabel = furniKeyOf(entry);

        block.addEventListener("click", () => {
            furniFilter = {
                key: furniKeyOf(entry),
                name: entry.name || "this furni",
                icon: entry.icon || entry.sprite || "",
                // The maze this question was asked from, so the chip can
                // offer the way back to it — see furniFilterChipHtml. Read
                // before closeModal(), which clears it.
                fromMazeId: activeRoomId
            };
            // The cards and the modal belong to the maze being left behind.
            closeAllFurniCards();
            closeModal({ handOff: true });
            // And Your Profile, which would sit over the list (applyFilterChip).
            closeProgressIfOpen();
            // Every layered view writes into the same panel, so the filter
            // takes it over from whichever one was showing. (Deliberately
            // not clearing furniFilter here, unlike the view toggles: it is
            // what was just set.)
            showFeatured = false;
            showWhatsNew = false;
            showTimeline = false; showArticles = false;
            // And the search goes, as the furni browser's tiles clear it:
            // left in, it narrowed "every maze with this in it" to the ones
            // that also matched a search typed for something else.
            searchInput.value = "";
            query = "";
            render();
            const results = document.querySelector(".home-results");
            if (results) results.scrollTop = 0;
        });
    }

    /* Every ROOM a piece was found in, not every maze.

       room.furni is keyed by the picture it was scanned from, so the
       archive already knows exactly which rooms held a thing — the listing
       just never said. "In 12 mazes" is a fact about the archive; "in the
       Ballroom, and Room 7, and the Entrance" is a fact you can go and
       look at, which is what somebody who clicked a sofa actually wanted.

       Hallways are skipped for the same reason they are skipped everywhere
       else (see isHallway). */
    function furniRoomEntries() {
        if (!furniFilter) return [];
        const out = [];
        ROOMS.filter(room => !isHallway(room)).forEach(room => {
            // Only pictures still in the record (see recordImageSet): a row
            // for a deleted one opened the maze on its first room instead.
            liveFurniRecords(room).forEach(([image, record]) => {
                const items = asList(record && record.items);
                if (!items.some(f => f && !f.hidden && furniKeyOf(f) === furniFilter.key)) return;
                out.push({ room, image, label: roomLabelFor(room, image) });
            });
        });
        /* Grouped by maze, and within a maze in the order the gallery is
           actually laid out — so the rooms read the way they are walked
           rather than alphabetically by whatever the picture was called.
           20 Nov 2026, the scan: the mazes themselves come most pictures
           first, as the sort chip says (sortChipState), A to Z on a tie;
           they were A to Z only, which buried The Little Maze's 44. */
        const count = new Map();
        out.forEach(e => count.set(e.room, (count.get(e.room) || 0) + 1));
        return out.sort((a, b) =>
            (count.get(b.room) - count.get(a.room))
            || compareNames(a.room.name, b.room.name)
            || galleryOrderOf(a.room, a.image) - galleryOrderOf(b.room, b.image));
    }

    /* What that picture is called inside its maze — the gallery's own label
       where there is one, the entrance or finish where it is a bookend, and
       the filename's own derived name as a last resort. */
    function roomLabelFor(room, image) {
        if (room.entrance && room.entrance.image === image) return room.entrance.label || "Entrance";
        if (room.finish && room.finish.image === image) return room.finish.label || "Finish";
        const g = (room.gallery || []).find(x => (x && x.image) === image
            || (typeof x === "string" && x === image));
        if (g) return normalizeGalleryItem(g).label;
        /* Through asText, as normalizeGalleryItem now does: deriveGalleryLabel
           calls .split on what it is given, so a picture that was not a
           string threw here and took the whole furni room listing with it.
           Nothing to derive a name from reads as plain "Room". */
        const path = asText(image);
        return path ? deriveGalleryLabel(path) : "Room";
    }

    /* Entrance first, then the gallery in its stored order, then finish —
       the order showGalleryImage itself walks them in.

       NOT galleryPosition: that name is already taken by the #gallery-position
       element four other places read, and shadowing it here would have broken
       the modal's own room counter. */
    function galleryOrderOf(room, image) {
        if (room.entrance && room.entrance.image === image) return -1;
        const i = (room.gallery || []).findIndex(x => (x && x.image) === image
            || (typeof x === "string" && x === image));
        if (i >= 0) return i;
        return Number.MAX_SAFE_INTEGER;
    }

    function renderFurniRooms() {
        /* Narrowed by the search box, maze by maze. The box stays up over
           this listing and typing in it used to change nothing — the one
           list in the archive where a search was silently ignored. Matched
           on the maze each room belongs to, through the same matchesQuery
           every other list uses, and worked out once per maze rather than
           once per room. */
        const searching = !!query.trim();
        const mazeMatches = new Map();
        const entries = furniRoomEntries().filter(e => {
            if (!searching) return true;
            if (!mazeMatches.has(e.room)) mazeMatches.set(e.room, matchesQuery(normalize(e.room, false)));
            return mazeMatches.get(e.room);
        });
        currentItems = [];

        if (!entries.length) {
            grid.innerHTML = furniFilterChipHtml();
            emptyEl.textContent = searching
                ? "None of the rooms with that piece match your search."
                : "That piece is not recorded in any room.";
            emptyEl.style.display = "block";
            wireFurniChip();
            return;
        }
        emptyEl.style.display = "none";

        // Grouped under the maze they belong to, so a piece in four rooms of
        // one maze reads as one maze rather than as four results.
        const byMaze = [];
        entries.forEach(e => {
            const last = byMaze[byMaze.length - 1];
            if (last && last.room.id === e.room.id) last.rooms.push(e);
            else byMaze.push({ room: e.room, rooms: [e] });
        });

        grid.innerHTML = furniFilterChipHtml() + `
            <p class="furni-rooms-count">Found in ${entries.length} ${entries.length === 1 ? "room" : "rooms"}
                across ${byMaze.length} ${byMaze.length === 1 ? "maze" : "mazes"}.</p>
            <div class="furni-rooms">
                ${byMaze.map(group => `
                    <section class="furni-rooms-maze">
                        <h4 class="furni-rooms-name">
                            <span>${escapeHtml(group.room.name || group.room.id)}</span>
                            <span class="furni-rooms-n">${group.rooms.length}</span>
                        </h4>
                        <ul class="furni-rooms-list">
                            ${group.rooms.map(e => `
                                <li>
                                    <button type="button" class="furni-room-row"
                                            data-focus-key="${escapeHtml("room:" + e.room.id + "|" + e.image)}"
                                            data-room-id="${escapeHtml(e.room.id)}"
                                            data-room-image="${escapeHtml(e.image)}">
                                        <img class="furni-room-shot" src="${escapeHtml(rowThumbUrl(e.image))}"
                                             alt="" loading="lazy" decoding="async">
                                        <span class="furni-room-label">${escapeHtml(e.label)}</span>
                                    </button>
                                </li>`).join("")}
                        </ul>
                    </section>`).join("")}
            </div>`;

        wireFurniChip();

        grid.querySelectorAll(".furni-room-row").forEach(btn => {
            btn.addEventListener("click", () => {
                const room = ROOMS.find(r => r.id === btn.dataset.roomId);
                if (!room) return;
                // Straight to that room's own picture, which is the whole
                // point of listing rooms rather than mazes.
                openModal(normalize(room, false), { atImage: btn.dataset.roomImage });
            });
        });
    }

    /* The chip's two exits, bound wherever the chip is drawn. Pulled out of
       render() when the furni listing stopped going through it. */
    function wireFurniChip() {
        const clear = document.getElementById("furni-filter-clear");
        // Out of the furni browser too unless the filter came from it, as
        // clearFilterBtn does: "Also in N other mazes" asked from a maze
        // opened in the browser left showFurni on behind the chip.
        if (clear) clear.addEventListener("click", () => { if (!leaveFurniFilter()) showFurni = false; render(); });

        const back = document.getElementById("furni-filter-back");
        if (back) back.addEventListener("click", () => {
            const id = furniFilter && furniFilter.fromMazeId;
            furniFilter = null;
            render();
            const record = ROOMS.find(r => r.id === id);
            if (record) openModal(normalize(record, false));
        });
    }

    /* The chip above the filtered list: what is being shown, and two ways
       out of it. Rendered into the grid ahead of the rows — it is not a
       .chrome-list-row, so it doesn't disturb wireRowActivation's indexing.

       Two exits because there are two things a visitor might be doing here.
       Back returns to the maze they came from, which is what "I was just
       looking at that" wants; Clear drops the filter and leaves them in the
       archive, which is what "show me everything again" wants. Back is only
       offered when there is a maze to go back to. */
    function furniFilterChipHtml() {
        if (!furniFilter) return "";
        const icon = furniFilter.icon
            ? `<img class="furni-filter-icon" src="${escapeHtml(furniFilter.icon)}" alt="">`
            : "";
        const back = furniFilter.fromMazeId
            ? `<button type="button" class="furni-filter-btn" id="furni-filter-back" data-focus-key="furni-filter-back">Back</button>`
            : "";
        return `<div class="furni-filter">
                ${icon}
                <span class="furni-filter-text">Mazes with <strong>${escapeHtml(furniFilter.name)}</strong></span>
                ${back}
                <button type="button" class="furni-filter-btn" id="furni-filter-clear" data-focus-key="furni-filter-clear" aria-label="${furniFilter.fromBrowser ? "Back to browsing by furni" : "Show the whole archive again"}">Clear</button>
            </div>`;
    }

    function openFurniCard(entry, anchor, pinNow) {
        // Already showing this one? Just keep it — and bring it up, since
        // coming back to its icon while it sits under another card is
        // exactly how a buried one gets asked for.
        let existing = openFurniCards.find(c => c.dataset.furni === furniKeyOf(entry));
        /* Unless it is the hover card of ANOTHER icon with the same key (1 Oct
           2026): a room can show the same piece twice, and FurniIndex gives
           colour variants one page (the 2nd Anniversary Trophy's two colours
           in The Little Maze). Kept, that card was watched only on the first
           icon, so it closed 160ms into hovering the second — showing the
           other colour's picture until it did. It gives way, as any hover
           card does, and this icon gets its own. */
        if (existing && existing === transientFurniCard && existing._anchor !== anchor) {
            closeFurniCard(existing);
            existing = null;
        }
        if (existing) {
            bringFurniCardToFront(existing);
            if (pinNow) pinFurniCard(existing);
            // A card pinned in an earlier room outlives that room's icon;
            // this one is where focus should go back to now.
            if (!existing._anchor || !existing._anchor.isConnected) existing._anchor = anchor;
            return existing;
        }
        // Only the card nobody has moved gives way. Anything dragged out
        // of place stays where it was put — that is what moving one means,
        // and it is what lets several stand open side by side.
        if (transientFurniCard) closeFurniCard(transientFurniCard);

        const card = furniCardTemplate.content.firstElementChild.cloneNode(true);
        card.dataset.furni = furniKeyOf(entry) || String(furniCardSeq++);
        // The furni's own small art in the rotation it was matched in.
        // netlify/functions/_furni-payload.js resolves that from the large
        // sprite the scan actually compared against, and falls back to the
        // large one for the 82 sprites with no small twin; an entry with no
        // sprite at all (hand-added, before any rotation is known) gets the
        // catalogue icon.
        card.querySelector(".furni-card-icon").src = entry.sprite || entry.icon || "";
        card.querySelector(".furni-card-icon").alt = entry.name || "";
        card.querySelector(".furni-card-name-text").textContent = entry.name || "";
        // Habbo's own name for the furni, alongside the display name. Absent
        // rather than empty when unknown, so no gap opens after the name.
        const classEl = card.querySelector(".furni-card-class");
        if (entry.className) classEl.textContent = entry.className;
        else classEl.remove();
        card.querySelector(".furni-card-motto").textContent = entry.motto || "";
        card.querySelector(".furni-card-date").textContent =
            entry.releaseDate ? `Released ${formatMazeDate(entry.releaseDate)}` : "";
        // http(s) only, like every other link built from stored data here
        // (see safeHttpUrl); anything else is treated as no link at all.
        const link = card.querySelector(".furni-card-link");
        const furniUrl = safeHttpUrl(entry.url);
        if (furniUrl) link.href = furniUrl;
        else {
            /* A furni FurniIndex hasn't listed yet (1 Oct 2026): it was
               added by classname, its picture comes from their API, and its
               link fills itself in once they list it (see _furni-payload.js).
               Until then the link's place says so, rather than going blank. */
            const note = document.createElement("span");
            note.className = "furni-card-unlisted";
            note.textContent = "Not yet listed on Furni Index";
            link.replaceWith(note);
        }
        // Where else this same furni turns up in the archive.
        renderFurniAlsoIn(card, entry);

        bringFurniCardToFront(card);
        card._anchor = anchor;
        // "Close" alone, arrived at from the icon, does not say what closes.
        card.querySelector(".furni-card-close").setAttribute("aria-label", `Close ${entry.name || "furni"} details`);
        card.querySelector(".furni-card-close").addEventListener("click", () => closeFurniCard(card));
        // Anywhere on the card raises it, not just the handle — reading a
        // card half-buried under another shouldn't mean finding its 19px
        // header first. Same rule the photo frames follow.
        card.addEventListener("pointerdown", () => bringFurniCardToFront(card));
        card.querySelector(".furni-card-drag").addEventListener("pointerdown", e => startCardDrag(card, e));

        // Into the room modal's overlay rather than <body>, for the same
        // reason as the photo frames (see openPhotoFrame): outside the
        // dialog, the focus trap leaves the card's controls unreachable.
        modalOverlay.appendChild(card);
        openFurniCards.push(card);

        // Sits above its icon with the card's bottom-left corner lapping
        // over it, so the card visibly belongs to the icon it came from
        // rather than floating loose near it. Measured from the card's own
        // height, since that is what puts its BOTTOM at the icon.
        // clampToViewport pulls it back on screen near an edge.
        const r = anchor.getBoundingClientRect();
        const OVERLAP = 8;
        const place = () => {
            // Held by its bottom-RIGHT corner: the card laps over the icon it
            // came from and already overhangs the modal's right edge, so a
            // wide sprite has to grow it leftwards, not further off screen.
            const grew = Math.max(0, card.offsetWidth - FURNI_CARD_W);
            let x = r.left - OVERLAP - grew;
            let y = r.top - card.offsetHeight + OVERLAP;

            /* Nudged clear of any card already sitting there.

               Cards are placed against the icon that opened them, and the
               icons nearest the right-hand end of the strip all clamp to the
               same x — so pinning several furni stacked the last few exactly
               on top of one another and left 37px slivers of everything
               underneath. The step is upward and slightly left, away from the
               strip, which is the same direction the photo frames cascade.

               Only pinned cards count: the transient one is about to close on
               its own, and dodging something that is leaving would move a
               card for no reason the reader can see. */
            const STEP_X = 14, STEP_Y = 16, NEAR = 12;
            for (let guard = 0; guard < 8; guard++) {
                const clash = openFurniCards.some(other => {
                    if (other === card) return false;
                    const o = other.getBoundingClientRect();
                    return Math.abs(o.left - x) < NEAR && Math.abs(o.top - y) < NEAR;
                });
                if (!clash) break;
                x -= STEP_X;
                y -= STEP_Y;
            }

            clampToViewport(card, x, y);
            card.dataset.placedLeft = card.style.left;
        };
        place();
        placeFurniCardForImage(card, place);

        if (pinNow) pinFurniCard(card);
        else transientFurniCard = card;

        /* An unmoved card lives exactly as long as the pointer is on it or on
           the icon it came from, and reading it means travelling from one to
           the other. So both ends are watched, and leaving either only
           SCHEDULES the close — arriving at the other cancels it. Without the
           delay the card would die in the gap between them; the card overlaps
           its icon by 8px, but a pointer moving diagonally still crosses open
           ground for an instant.

           A pinned card ignores all of this. Once it has been moved it
           answers only to its X, or to a click landing away from every
           card. */
        let closeTimer = null;
        const cancelClose = () => { clearTimeout(closeTimer); closeTimer = null; };
        const scheduleClose = () => {
            cancelClose();
            closeTimer = setTimeout(() => {
                if (card.dataset.pinned === "true") return;
                if (card.matches(":hover") || anchor.matches(":hover")) return;
                closeFurniCard(card);
            }, 160);
        };
        anchor.addEventListener("mouseenter", cancelClose);
        anchor.addEventListener("mouseleave", scheduleClose);
        card.addEventListener("mouseenter", cancelClose);
        card.addEventListener("mouseleave", scheduleClose);
        /* Focus is the keyboard's hover, and it needs the same way out. A
           card opened by tabbing onto its icon was watched only for the
           MOUSE leaving — so it never closed, and since an open card counts
           as the furni row being read (furniInUse), it also held the room
           carousel still for as long as it stayed up. Tabbing off the icon
           now closes an unpinned card, unless focus went into the card
           itself or the pointer is still resting on either. */
        const onAnchorFocusOut = e => {
            if (card.dataset.pinned === "true") return;
            const to = e.relatedTarget;
            if (to && (to === anchor || card.contains(to))) return;
            if (card.matches(":hover") || anchor.matches(":hover")) return;
            closeFurniCard(card);
        };
        anchor.addEventListener("focusout", onAnchorFocusOut);
        card._teardownHoverWatch = () => {
            cancelClose();
            anchor.removeEventListener("mouseenter", cancelClose);
            anchor.removeEventListener("mouseleave", scheduleClose);
            anchor.removeEventListener("focusout", onAnchorFocusOut);
        };
        return card;
    }

    /* Anywhere that is not a card and not part of the icon row dismisses
       them. Registered once, in the capture phase, so it still sees the
       click when something inside the modal stops propagation on its own
       handler.

       The row's end arrows are spared alongside the icons. Scrolling the row
       to reach an icon further along is part of using it, not a click
       elsewhere on the page, and closing every open card each time an arrow
       was pressed made a moved card impossible to keep while looking for the
       next furni to stand beside it. */
    document.addEventListener("pointerdown", e => {
        if (!openFurniCards.length) return;
        if (e.target.closest(".furni-card") ||
            e.target.closest(".furni-icon-btn") ||
            e.target.closest(".furni-strip-arrow")) return;
        closeAllFurniCards();
    }, true);

    function closeAllFurniCards() {
        openFurniCards.slice().forEach(closeFurniCard);
    }

    // ---------- zooming inside a photo frame ----------

    // Scroll wheel and single click zoom the picture within its window;
    // double click doubles the whole frame instead (see .is-2x).
    /* What the badge stands for, spelled out beside it. EC is not a thing a
       visitor can be expected to know, and a medal with a numeral on it says
       even less on its own. */
    const EC_SEASON_NAMES = { s1: "Event Creators Season One", s2: "Event Creators Season Two" };

    /* Both forms of that label, as two spans the CSS shows one of: the
       phrase itself on a wide screen, and "EC / S2" on a phone, where the
       full one is a third of the builder row and squeezes the motto beside
       it to one word a line (see .ec-label-short in the CSS).

       Both are written every time rather than the width being read here and
       one chosen: a label picked in JS is right until the phone is turned,
       and would need a matchMedia watch per open modal to stay right. The
       media query already does that for nothing.

       Each is broken over two lines with a real newline rather than markup,
       held by white-space: pre so it breaks exactly there and nowhere else —
       left to wrap on its own the long one came out as three ragged lines.
       js/welcome.js carries its own copy of this for index.html's event
       modal, which is the same row built from the same CSS. */
    function ecLabelForms(season) {
        const full = document.createElement("span");
        full.className = "ec-label-full";
        full.textContent = EC_SEASON_NAMES[season].replace(" Season", "\nSeason");
        const short = document.createElement("span");
        short.className = "ec-label-short";
        // s2 -> "EC\nS2". The medal beside it already carries the numeral,
        // so this is a reminder of which season, not the only sighting of it.
        short.textContent = `EC\n${season.toUpperCase()}`;
        return [full, short];
    }

    const PHOTO_ZOOM_WHEEL_STEP = 1.15;
    // How far the pointer may travel between press and release and still
    // count as a click rather than a drag of the picture.
    const PHOTO_PAN_SLOP = 4;
    // How long a first click waits to see whether a second one is coming.
    // Any lower and a genuine double click starts leaking through as a
    // single one first.
    const PHOTO_DOUBLE_CLICK_MS = 220;
    /* The same two numbers for a finger, which needs both of them looser.

       Two taps meant as a pair land further apart than two clicks do — the
       hand has to lift clear of the glass and come back — and they land in
       slightly different places, where a mouse does not move at all between
       the halves of a double click. 220ms and the pan slop's 4px between
       them reject most real double taps outright.

       Measured against the taps themselves rather than against a browser's
       own idea of one: see the tap handling below for why none of this can
       be left to click/dblclick on a touchscreen. */
    const PHOTO_DOUBLE_TAP_MS = 320;
    const PHOTO_DOUBLE_TAP_SLOP = 24;

    // The frame itself may be transform-scaled (.is-2x), which doubles what
    // a screen pixel is worth inside it. Every measurement below is taken in
    // the frame's own unscaled coordinates, so pointer positions coming from
    // the page have to be divided by this to match.
    function frameScale(frame) {
        return frame.classList.contains("is-2x") ? 2 : 1;
    }

    function photoZoomState(frame) {
        if (!frame._photoZoom) frame._photoZoom = { scale: 1, x: 0, y: 0 };
        return frame._photoZoom;
    }

    // The zoomed-out state: the smallest the picture is allowed to get,
    // which is whatever covers the window. The image is laid out at the
    // window's width, so it already covers horizontally at scale 1 — this
    // only ever has work to do vertically, for a picture wider in aspect
    // than the window it sits in. Covering rather than merely fitting is
    // what keeps the orange filled now the picture arrives uncropped.
    function photoBaseScale(frame) {
        const box = frame.querySelector(".photo-frame-photo-box");
        const img = frame.querySelector(".photo-frame-photo");
        if (!img.offsetWidth || !img.offsetHeight) return 1;
        return Math.max(box.clientWidth / img.offsetWidth, box.clientHeight / img.offsetHeight);
    }

    // Full size: the picture at its own resolution, one image pixel to one
    // screen pixel. Also the zoom ceiling — past 1:1 there's no more detail
    // in the file to show, only interpolation. Never below the base scale,
    // for a picture whose delivered size is smaller than its window.
    function photoMaxScale(frame) {
        const img = frame.querySelector(".photo-frame-photo");
        if (!img.naturalWidth || !img.offsetWidth) return 1;
        return Math.max(photoBaseScale(frame), img.naturalWidth / img.offsetWidth);
    }

    function isPhotoAtFullSize(frame) {
        return photoZoomState(frame).scale >= photoMaxScale(frame) - 0.001;
    }

    function applyPhotoZoom(frame) {
        const state = photoZoomState(frame);
        const box = frame.querySelector(".photo-frame-photo-box");
        const img = frame.querySelector(".photo-frame-photo");
        // Layout size, unaffected by the transform we're about to set.
        const width = img.offsetWidth * state.scale;
        const height = img.offsetHeight * state.scale;

        // The picture always covers its window: no gap can open at an edge,
        // and it can't be pushed off into nowhere. Anything smaller than the
        // window in an axis is centred on it instead.
        state.x = width <= box.clientWidth
            ? (box.clientWidth - width) / 2
            : Math.min(0, Math.max(box.clientWidth - width, state.x));
        state.y = height <= box.clientHeight
            ? (box.clientHeight - height) / 2
            : Math.min(0, Math.max(box.clientHeight - height, state.y));

        img.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.scale})`;
        frame.classList.toggle("is-photo-max", isPhotoAtFullSize(frame));
    }

    // Back to the zoomed-out view, centred on the picture rather than
    // pinned to its top-left corner — the middle is what you want to see
    // first of a shot that's wider than its window.
    function resetPhotoZoom(frame) {
        const box = frame.querySelector(".photo-frame-photo-box");
        const img = frame.querySelector(".photo-frame-photo");
        const state = photoZoomState(frame);
        state.scale = photoBaseScale(frame);
        state.x = (box.clientWidth - img.offsetWidth * state.scale) / 2;
        state.y = (box.clientHeight - img.offsetHeight * state.scale) / 2;
        applyPhotoZoom(frame);
    }

    // Zooms about a point, so whatever is under the cursor stays under it
    // rather than the picture growing from a fixed corner and carrying the
    // thing you were looking at off the edge.
    function zoomPhotoAt(frame, factor, pointX, pointY) {
        setPhotoScaleAt(frame, photoZoomState(frame).scale * factor, pointX, pointY);
    }

    // The picture sits under a sepia tint until it's actually handled —
    // zoomed or panned — at which point the tint fades off and stays off.
    // Set here rather than in applyPhotoZoom, which also runs on load and
    // would clear the tint before anyone had touched anything.
    function markPhotoExplored(frame) {
        frame.classList.add("is-explored");
    }

    function setPhotoScaleAt(frame, scale, pointX, pointY) {
        const state = photoZoomState(frame);
        const next = Math.min(photoMaxScale(frame), Math.max(photoBaseScale(frame), scale));
        if (next === state.scale) return;
        markPhotoExplored(frame);
        const ratio = next / state.scale;
        state.x = pointX - (pointX - state.x) * ratio;
        state.y = pointY - (pointY - state.y) * ratio;
        state.scale = next;
        applyPhotoZoom(frame);
    }

    function wirePhotoZoom(frame) {
        const box = frame.querySelector(".photo-frame-photo-box");
        const img = frame.querySelector(".photo-frame-photo");

        // Where the pointer is, in the picture window's own coordinates.
        function pointIn(e) {
            const rect = box.getBoundingClientRect();
            const scale = frameScale(frame);
            return [(e.clientX - rect.left) / scale, (e.clientY - rect.top) / scale];
        }

        // Set up once the picture has loaded: both the covering scale and
        // the clamping need its real dimensions, and it has none before it
        // arrives.
        img.addEventListener("load", () => resetPhotoZoom(frame));

        box.addEventListener("wheel", e => {
            // A sideways swipe or tilt (no up or down in it) is not a zoom
            // (5 Oct 2026, the bug scan: it zoomed out), and is left alone.
            if (!e.deltaY) return;
            // Otherwise the page scrolls behind the frame at the same time.
            e.preventDefault();
            const [x, y] = pointIn(e);
            zoomPhotoAt(frame, e.deltaY < 0 ? PHOTO_ZOOM_WHEEL_STEP : 1 / PHOTO_ZOOM_WHEEL_STEP, x, y);
        }, { passive: false });

        // Drag the picture around inside its window, and pinch to zoom it.
        // Worth having even unzoomed: fitting on width alone already leaves
        // most pictures taller than the window, so there is something to move.
        //
        // Pointer events with capture, rather than mousedown plus listeners
        // on window. The window is 159px wide and a picture at full size is
        // wider than that, so crossing it means dragging past the frame's
        // own edge almost immediately — and once the pointer is out there,
        // the page behind starts selecting text and swallowing the drag, so
        // the far side of the picture could never be reached. Capturing the
        // pointer routes every move and release back here until the button
        // comes up, wherever it happens to be. It also means no listeners
        // are left on window for each frame that gets opened.
        //
        // Every live pointer is tracked, not just one, because a pinch is two
        // of them. The previous version took whichever pointer went down last
        // and panned from it, so putting a second finger down mid-gesture
        // made the picture jump to follow that finger instead of zooming.
        // One pointer pans; two pinch. The CSS sets touch-action: none on
        // this box, without which none of it runs on a touchscreen at all —
        // the browser claims the gesture as a page scroll or a page zoom and
        // cancels the pointer stream mid-drag.
        const pointers = new Map();   // pointerId -> [x, y] in the box's own coordinates
        let panMoved = false;         // a drag happened, so the click that follows isn't a zoom request
        let panFromX = 0;
        let panFromY = 0;
        let panStart = null;          // where the single panning pointer went down
        // What is driving the gesture. click and dblclick carry no
        // pointerType of their own, so they read it from here.
        let lastPointerType = "mouse";
        let pinchDist = 0;            // finger separation at the last pinch frame
        let pinchMid = null;          // midpoint at the last pinch frame

        // Otherwise the browser starts its own native image-drag and the
        // picture never follows the pointer at all.
        img.addEventListener("dragstart", e => e.preventDefault());

        const points = () => [...pointers.values()];
        const distance = ([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
        const midpoint = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

        // Called whenever the number of live pointers changes, so a gesture
        // always restarts from where the fingers are NOW. Without this,
        // lifting one finger of a pinch would resume panning from wherever
        // the remaining one first went down, snapping the picture across the
        // window.
        function rebaseGesture() {
            const state = photoZoomState(frame);
            const live = points();
            panStart = null;
            pinchMid = null;
            pinchDist = 0;
            if (live.length === 1) {
                panStart = live[0];
                panFromX = state.x;
                panFromY = state.y;
            } else if (live.length >= 2) {
                const two = live.slice(0, 2);
                pinchDist = distance(two);
                pinchMid = midpoint(two);
            }
        }

        box.addEventListener("pointerdown", e => {
            // Touch and pen report button 0 the same as a left click; this
            // only rejects a genuine middle/right mouse button.
            if (e.pointerType === "mouse" && e.button !== 0) return;
            lastPointerType = e.pointerType;
            pointers.set(e.pointerId, pointIn(e));
            if (pointers.size === 1) panMoved = false;
            frame.classList.add("is-panning");
            box.setPointerCapture(e.pointerId);
            rebaseGesture();
            // Belt and braces alongside the capture: stops the drag leaving
            // a trail of selected text across the page behind it.
            document.body.style.userSelect = "none";
            e.preventDefault();
        });

        box.addEventListener("pointermove", e => {
            if (!pointers.has(e.pointerId)) return;
            pointers.set(e.pointerId, pointIn(e));
            const state = photoZoomState(frame);
            const live = points();

            if (live.length >= 2) {
                // Pinch. Scale by how much the fingers' separation changed,
                // about their midpoint, so whatever is between them stays
                // between them — then follow the midpoint itself, which is
                // what lets a pinch drag and zoom in one movement.
                const two = live.slice(0, 2);
                const dist = distance(two);
                const mid = midpoint(two);
                if (pinchDist > 0 && dist > 0) {
                    setPhotoScaleAt(frame, state.scale * (dist / pinchDist), mid[0], mid[1]);
                }
                if (pinchMid) {
                    state.x += mid[0] - pinchMid[0];
                    state.y += mid[1] - pinchMid[1];
                    applyPhotoZoom(frame);
                }
                pinchDist = dist;
                pinchMid = mid;
                panMoved = true;
                markPhotoExplored(frame);
                return;
            }

            if (live.length === 1 && panStart) {
                const [x, y] = live[0];
                const dx = x - panStart[0];
                const dy = y - panStart[1];
                // Past a few pixels this is a drag, and the click that follows
                // on release is a by-product of it rather than a zoom request.
                if (Math.abs(dx) > PHOTO_PAN_SLOP || Math.abs(dy) > PHOTO_PAN_SLOP) {
                    panMoved = true;
                    markPhotoExplored(frame);
                }
                state.x = panFromX + dx;
                state.y = panFromY + dy;
                applyPhotoZoom(frame);
            }
        });

        function endPan(e) {
            if (!pointers.has(e.pointerId)) return;
            // Read before the delete: this is where the finger actually came
            // up, which is what the tap below is measured from.
            const liftedAt = pointers.get(e.pointerId);
            pointers.delete(e.pointerId);
            if (box.hasPointerCapture(e.pointerId)) box.releasePointerCapture(e.pointerId);
            if (pointers.size) {
                // Still holding: a pinch that lost a finger becomes a pan
                // from where the remaining one is.
                rebaseGesture();
                return;
            }
            panStart = null;
            pinchMid = null;
            pinchDist = 0;
            frame.classList.remove("is-panning");
            document.body.style.userSelect = "";
            // The last finger of the gesture has lifted and it never moved
            // far enough to be a drag or a pinch: that is a tap. A mouse
            // gets the same treatment from its own click event below.
            if (e.type === "pointerup" && e.pointerType !== "mouse" && !panMoved) {
                handleTap(liftedAt);
            }
        }

        box.addEventListener("pointerup", endPan);
        box.addEventListener("pointercancel", endPan);
        /* Capture can be lost without a pointerup reaching the box — the
           frame closed by Escape mid-pan, the window blurring, the browser
           taking the gesture. endPan was then never run and body kept
           user-select:none, leaving every piece of text on the page
           unselectable until a reload. endPan ignores pointers it has
           already let go of, so the lostpointercapture that follows an
           ordinary release (and endPan's own releasePointerCapture) is a
           no-op; its tap check only fires on a real pointerup. */
        box.addEventListener("lostpointercapture", endPan);

        /* One tap switches between the fitted view and full size; two double
           the whole frame. Both start with a first tap, so the single-tap
           action is held briefly and dropped if a second one follows — the
           same shape as the click handling below, which does it for a mouse.

           Counted here, off the pointer stream, rather than left to the
           browser's own click/dblclick pair. That pair is what made "double
           click to enlarge" a gesture only a mouse could perform:

           - Whether a double tap produces a dblclick at all is not something
             touchscreens agree on. It is dependable from a mouse and it is
             not dependable from glass, and this box cancels its own
             pointerdown (it has to, for the text selection and the native
             image drag), which is exactly the sort of thing browsers weigh
             when deciding which compatibility events a tap still earns.
           - Where dblclick does arrive, it arrives late: a tap's click waits
             behind the browser's own gesture recognition first. The second
             half of a double tap regularly landed after the 220ms the first
             one waits, so the picture zoomed instead of the frame doubling.

           Pointer events are the one thing every touchscreen sends, on time
           and in full, so the pair is recognised from those and click and
           dblclick are ignored outright for anything that is not a mouse. */
        let clickTimer = null;      // a first click or tap, waiting for a second
        let lastTapAt = 0;
        let lastTapPoint = null;

        // Straight to full size, and straight back to fitted — two states,
        // not a ladder of steps.
        function togglePhotoFullSize(x, y) {
            if (isPhotoAtFullSize(frame)) resetPhotoZoom(frame);
            else setPhotoScaleAt(frame, photoMaxScale(frame), x, y);
        }

        function toggleFrameSize() {
            frame.classList.toggle("is-2x");
            // Re-clamped because at 2x it's twice the size and may now hang
            // off the bottom or right of the window.
            const rect = frame.getBoundingClientRect();
            clampFrame(frame, rect.left, rect.top);
        }

        function handleTap([x, y]) {
            const now = Date.now();
            const pairsWithLast = lastTapPoint &&
                now - lastTapAt < PHOTO_DOUBLE_TAP_MS &&
                Math.hypot(x - lastTapPoint[0], y - lastTapPoint[1]) < PHOTO_DOUBLE_TAP_SLOP;

            if (pairsWithLast) {
                clearTimeout(clickTimer);
                clickTimer = null;
                // Forgotten, so a third tap opens a fresh pair rather than
                // pairing with the second and toggling straight back again.
                lastTapAt = 0;
                lastTapPoint = null;
                toggleFrameSize();
                return;
            }

            lastTapAt = now;
            lastTapPoint = [x, y];
            clearTimeout(clickTimer);
            clickTimer = setTimeout(() => {
                clickTimer = null;
                togglePhotoFullSize(x, y);
            }, PHOTO_DOUBLE_TAP_MS);
        }

        // click and dblclick are MouseEvents and carry no pointerType of
        // their own, so what produced them is remembered from the pointerdown
        // that came first (see the handler above).
        box.addEventListener("click", e => {
            if (lastPointerType !== "mouse") return;   // handleTap has it
            // The tail end of a drag, not a click on the spot.
            if (panMoved) {
                panMoved = false;
                return;
            }
            if (clickTimer) return; // second of a pair — dblclick takes it
            const [x, y] = pointIn(e);
            clickTimer = setTimeout(() => {
                clickTimer = null;
                togglePhotoFullSize(x, y);
            }, PHOTO_DOUBLE_CLICK_MS);
        });

        box.addEventListener("dblclick", e => {
            if (lastPointerType !== "mouse") return;   // handleTap has it
            clearTimeout(clickTimer);
            clickTimer = null;
            e.preventDefault();
            toggleFrameSize();
        });
    }

    function openPhotoFrame(entry) {
        // Clicking the same icon again raises the frame it already opened
        // rather than stacking a second identical copy of it — "one frame
        // per picture", not "one frame per click".
        const already = openPhotoFrames.find(f => f.dataset.image === entry.image);
        if (already) {
            bringPhotoFrameToFront(already);
            return;
        }

        const frame = photoFrameTemplate.content.firstElementChild.cloneNode(true);
        frame.dataset.image = entry.image;
        // Where focus goes back to when the frame is closed from inside it
        // (see closePhotoFrame) — normally the photo icon just pressed.
        const opener = document.activeElement;
        frame._opener = opener && modalOverlay.contains(opener) ? opener : null;
        // Width only, no height: passing both makes imgCdn ask the CDN for
        // fit=cover, which crops the picture to that aspect before it is
        // ever sent. Zooming and panning could then only explore the crop —
        // the sides of a wide room shot were gone before the browser saw
        // them. Asked for at 1200 wide so "full size" has real detail in it.
        frame.querySelector(".photo-frame-photo").src = imgCdn(entry.image, 1200, null, 80);
        frame.querySelector(".photo-frame-photo").alt = entry.name || "";
        frame.querySelector(".photo-frame-name").textContent = entry.name || "";

        /* At most MAX_PHOTO_FRAMES open at once; the one opened longest ago
           makes way. The frames' band is 300-319 (the cards start at 320),
           and raiseInStack's renumbering can only keep a pile inside it if
           the pile is smaller than the band — a maze with twenty-odd related
           pictures, all opened, renumbered its frames straight up through
           the furni cards' numbers and buried a card under a frame. Twelve
           is more than fit on a screen side by side anyway. */
        while (openPhotoFrames.length >= MAX_PHOTO_FRAMES) closePhotoFrame(openPhotoFrames[0]);

        bringPhotoFrameToFront(frame);
        frame.querySelector(".photo-frame-close").addEventListener("click", () => closePhotoFrame(frame));
        // Anywhere on the frame raises it, not just the drag strip — picking
        // a buried frame's picture out of a pile shouldn't require grabbing
        // its 16px handle first.
        frame.addEventListener("pointerdown", () => bringPhotoFrameToFront(frame));
        frame.querySelector(".photo-frame-drag").addEventListener("pointerdown", e => startFrameDrag(frame, e));

        wirePhotoZoom(frame);

        // Appended before positioning: clampFrame measures the rendered box,
        // and a frame still detached from the document measures as zero.
        /* Into the room modal's overlay, not <body>. The window is a modal
           dialog, and the focus trap in js/site.js makes everything outside
           it inert while it is open — a frame out on <body> was outside,
           so its X and its picture could not be reached from the keyboard at
           all. Inside the overlay it is part of the window it belongs to.
           Still position: fixed against the viewport: the overlay carries no
           transform or filter that would become its containing block. */
        modalOverlay.appendChild(frame);

        /* Opens ABOVE the row of photo icons, not in the middle of the
           screen. Centred, it landed squarely on the strip it was launched
           from — so opening one picture covered the icons for all the
           others, which is exactly where the reader is most likely to click
           next.

           Horizontally it stays centred as before; it is only the vertical
           that changes, so the frame still sits over the maze image (which
           is what a picture viewer is expected to cover) and leaves the meta
           row clear.

           The cascade now steps UPWARD, away from the strip, so a second and
           third frame move further clear rather than creeping back over it.
           clampFrame keeps whatever comes out of this on-screen, which is
           also what catches the case of a strip too near the top of the
           window to fit a frame above it. */
        const step = 18;
        const offset = (photoFrameSeq++ % 6) * step;
        const GAP = 10;
        const strip = document.querySelector(".gallery-photos");
        // No strip means the modal has been closed under a frame that is
        // still out; the old centred behaviour is the sensible fallback.
        const top = strip
            ? Math.round(strip.getBoundingClientRect().top - PHOTO_FRAME_H - GAP) - offset
            : Math.round((window.innerHeight - PHOTO_FRAME_H) / 2) + offset;
        clampFrame(
            frame,
            Math.round((window.innerWidth - PHOTO_FRAME_W) / 2) + offset,
            top
        );

        openPhotoFrames.push(frame);
        syncPhotoStripToFrames();
        // Without scrolling, as the maze window (see openModal).
        frame.querySelector(".photo-frame-close").focus({ preventScroll: true });
    }

    // One shared drag, tracking whichever frame is currently held, rather
    // than a pair of window listeners per open frame. Same approach as the
    // console's own drag (js/console.js), clamped on every move so a frame
    // can't be dragged out of reach.
    let dragFrame = null;
    let frameOffsetX = 0;
    let frameOffsetY = 0;

    /* Pointer events, not mouse events. A touch drag emits touchmove and no
       mousemove at all, so on a phone the handle could be pressed and the
       frame would simply never move — photo frames and furni cards were both
       undraggable on every touchscreen. Pointer events cover mouse, touch and
       pen through one path.

       The pointer is captured on the handle so the move and release still
       arrive after the finger leaves it, which it does immediately: these
       frames are small and a drag crosses their edge at once. The handles
       also carry touch-action: none in the CSS, without which the browser
       claims the gesture as a page scroll and cancels the stream mid-drag. */
    let dragPointerId = null;

    function startFrameDrag(frame, e) {
        // Touch and pen report button 0 like a left click; this only rejects
        // a real middle or right mouse button.
        if (e.pointerType === "mouse" && e.button !== 0) return;
        dragFrame = frame;
        dragPointerId = e.pointerId;
        frame.classList.add("is-dragging");
        const rect = frame.getBoundingClientRect();
        frameOffsetX = e.clientX - rect.left;
        frameOffsetY = e.clientY - rect.top;
        document.body.style.userSelect = "none";
        const handle = e.currentTarget;
        if (handle && handle.setPointerCapture) {
            try { handle.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }
        }
        e.preventDefault();
    }

    window.addEventListener("pointermove", e => {
        if (!dragFrame || e.pointerId !== dragPointerId) return;
        // Moving a furni card is what makes it stay: the reader has put it
        // somewhere deliberately, so it stops being a hover tooltip and
        // becomes theirs to dismiss. Here rather than on the handle's
        // pointerdown so that merely grabbing it and letting go doesn't count.
        if (dragFrame.classList.contains("furni-card")) pinFurniCard(dragFrame);
        clampFrame(dragFrame, e.clientX - frameOffsetX, e.clientY - frameOffsetY);
    });

    function endFrameDrag(e) {
        if (!dragFrame || (e && e.pointerId !== dragPointerId)) return;
        dragFrame.classList.remove("is-dragging");
        dragFrame = null;
        dragPointerId = null;
        document.body.style.userSelect = "";
    }

    window.addEventListener("pointerup", endFrameDrag);
    // A cancelled pointer (the browser taking over the gesture, a call
    // arriving) must not leave a frame stuck to the cursor forever.
    window.addEventListener("pointercancel", endFrameDrag);

    /* The big picture is the only way into the lightbox, and it was a
       click-only <img>. Made a real control whenever there is a gallery for
       it to open: in the tab order, announced as a button, and pressed with
       Enter or Space. Its name is set here rather than left to the alt,
       because the alt says what the picture IS ("Alt Maze — Room 3") and a
       button's name has to say what pressing it does. */
    function setGalleryImageOperable(on) {
        if (on) {
            modalGalleryImg.setAttribute("tabindex", "0");
            modalGalleryImg.setAttribute("role", "button");
            modalGalleryImg.setAttribute("aria-label", "Enlarge this picture");
        } else {
            modalGalleryImg.removeAttribute("tabindex");
            modalGalleryImg.removeAttribute("role");
            modalGalleryImg.removeAttribute("aria-label");
        }
    }

    // The held height goes once the picture is in (or failed): see .is-pending in openModal.
    const picturePending = () => modalThumb.classList.remove("is-pending");
    modalGalleryImg.addEventListener("load", picturePending);
    modalGalleryImg.addEventListener("error", picturePending);

    modalGalleryImg.addEventListener("keydown", e => {
        if (e.key !== "Enter" && e.key !== " ") return;
        if (!activeGallery) return;
        // Covered by an older version — see markActiveOldVersion.
        if (oldVersionShown >= 0) return;
        e.preventDefault();
        openLightbox();
    });

    // Where focus was when the lightbox opened, so a keyboard user who
    // opened it from the picture lands back on the picture, not on <body>.
    let lightboxTriggerEl = null;

    function openLightbox() {
        if (!activeGallery || !activeGallery.length) return;
        stopAutoAdvance();
        const g = activeGallery[activeIndex];
        // From the active room rather than modalGalleryImg.src, which still
        // holds the previous picture while a slide's preload is in flight.
        lightboxImg.src = g.image ? imgCdn(g.image, 900, null, 78) : modalGalleryImg.src;
        // And its alt from the same room, for the same reason.
        lightboxImg.alt = g.image ? `${modalName.textContent}: ${displayLabel(g)}` : modalGalleryImg.alt;
        /* Keyed on whether there IS a position, as showGalleryImage does,
           not on kind === "room": bonus and run-through rooms are rooms with
           no number, and they captioned as "Bonus Room — " with a dash
           leading nowhere. A dot between them since 31 Oct 2026, as
           showGalleryImage has it: no em dashes where visitors read. */
        lightboxCounter.textContent = galleryPosition.textContent
            ? `${galleryCounter.textContent} · ${galleryPosition.textContent}`
            : galleryCounter.textContent;
        if (!lightboxOverlay.classList.contains("open")) lightboxTriggerEl = document.activeElement;
        lightboxOverlay.classList.add("open");
        if (lightboxClose) lightboxClose.focus({ preventScroll: true });
    }

    function closeLightbox() {
        const wasOpen = lightboxOverlay.classList.contains("open");
        lightboxOverlay.classList.remove("open");
        const back = lightboxTriggerEl;
        lightboxTriggerEl = null;
        /* The trigger has to be on screen as well as in the document. The
           usual trigger is the big picture itself, and paging the lightbox
           on to a room still "Awaiting Room Image" closes the lightbox with
           that picture display:none — focus() on it silently did nothing,
           and focus was left on the lightbox's hidden X, i.e. nowhere. The
           Next arrow is then the natural place to be (it is how the visitor
           moves on from the empty room); the window itself if not even that
           is showing. */
        if (wasOpen && lightboxOverlay.contains(document.activeElement)) {
            const target = [back, galleryNext, modalCard].find(el =>
                el && document.body.contains(el) && el.getClientRects().length);
            if (target) target.focus({ preventScroll: true });
        }
        // Only resume the carousel if the room modal itself is still open
        // AND not already on its way out — closeModal() also calls this (to
        // reset lightbox state on exit) while "open" is still set for the
        // closing animation, so the "closing" check stops that path from
        // restarting a timer nothing will ever clear.
        if (modalOverlay.classList.contains("open") && !modalOverlay.classList.contains("closing")) {
            restartAutoAdvance();
        }
    }

    /* ---------- older versions of a room ----------

       Shown INSIDE .gallery-viewport: the older image slides up over the
       current one from the viewport's own bottom edge, and slides back down
       to dismiss.

       This replaces a whole second view that reel-swapped the modal's entire
       contents — description, tags, furni row and all — to show a picture of
       the same room from a different day. That treatment was doing far too
       much: what changed between versions is the room, and the two want to
       be compared in the same frame, at the same size, without everything
       around them moving. It also had to freeze the modal to a fixed pixel
       height to stop the card resizing mid-swap, which is the sort of thing
       a design has to do when it is fighting itself.

       Nothing outside the viewport moves now, so none of that is needed. */

    const OLD_VERSION_TRANSITION = "transform 0.42s cubic-bezier(0.22, 1, 0.36, 1)";
    // The pending "slid away, now hide it" listener, if one is waiting —
    // see hideOldVersion.
    let oldVersionHideListener = null;

    function oldVersionsAvailable() {
        return oldVersionsGallery && oldVersionsGallery.length;
    }

    /* The picker: one thumbnail per older version, bottom-left of the
       viewport, sized and styled as the furni icons under it (.furni-icon-btn
       — 34px, same border, radius and hover lift) so the two rows of small
       square controls in this modal read as the same kind of thing.

       Built only when there is more than one to choose between — with a
       single older version the pill is already the whole control, and a
       one-item picker is just a second button doing its job — and SHOWN
       only once an older version is actually up. Sitting the rail on the
       current room image would put four thumbnails of a room over the room,
       claiming a corner of every screenshot in the archive that has ever
       been rephotographed, to offer something nobody had asked for yet. */
    function renderOldVersionsRail() {
        // Hidden only when there is nothing to choose between. Keeping it out
        // of sight until the pill is pressed is the layer's job -- it is off
        // the bottom of the viewport until then, and the rail rides with it.
        const many = oldVersionsAvailable() && oldVersionsGallery.length > 1;
        oldVersionsRail.hidden = !many;
        if (!many) {
            oldVersionsRail.innerHTML = "";
            return;
        }
        oldVersionsRail.innerHTML = oldVersionsGallery.map((v, i) => {
            const label = v.label || `Older version ${i + 1}`;
            return `<button type="button" class="old-version-thumb" data-index="${i}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">` +
                   `<img src="${imgCdn(v.image, 90, 90, 60)}" loading="lazy" alt="">` +
                   `</button>`;
        }).join("");
        oldVersionsRail.querySelectorAll(".old-version-thumb").forEach(btn => {
            btn.addEventListener("click", e => {
                e.stopPropagation();          // never reaches the image's own zoom handler
                const i = Number(btn.dataset.index);
                // A second press on the one already showing puts the current
                // room back — the same button both ways, so there is no
                // separate "close" to go looking for.
                if (i === oldVersionShown) hideOldVersion();
                else showOldVersion(i);
            });
        });
    }

    function markActiveOldVersion() {
        oldVersionsRail.querySelectorAll(".old-version-thumb").forEach((btn, i) => {
            btn.classList.toggle("active", i === oldVersionShown);
        });
        oldVersionsPill.classList.toggle("is-showing", oldVersionShown >= 0);
        syncGalleryPauseBtn();
        /* The current room's picture sits UNDER an older version while one
           is up, but stayed in the tab order as "Enlarge this picture" — and
           Enter on it opened the lightbox on the current room, not the older
           one on screen. Out of the tab order while it is covered (the
           keydown handler also declines then), and back in once it is not,
           but only if setGalleryImageOperable had made it a control at all. */
        if (oldVersionShown >= 0) {
            if (modalGalleryImg.hasAttribute("tabindex")) modalGalleryImg.setAttribute("tabindex", "-1");
        } else if (modalGalleryImg.getAttribute("role") === "button") {
            modalGalleryImg.setAttribute("tabindex", "0");
        }
        if (!oldVersionsAvailable()) return;
        oldVersionsPill.textContent = oldVersionShown >= 0
            ? "Back to current"
            : `See older version${oldVersionsGallery.length > 1 ? "s" : ""}`;
    }

    function showOldVersion(index) {
        if (!oldVersionsAvailable()) return;
        const i = (index + oldVersionsGallery.length) % oldVersionsGallery.length;
        const v = oldVersionsGallery[i];
        const wasHidden = oldVersionShown < 0;
        oldVersionShown = i;

        oldVersionImg.src = imgCdn(v.image, 900, null, 78);
        oldVersionImg.alt = v.label ? `${modalName.textContent}: ${v.label}` : modalName.textContent;
        oldVersionLayer.style.display = "block";

        /* Only the first one slides. Switching between older versions while
           one is already up is a swap, not an arrival — sliding the panel
           out and back in for that would animate the frame rather than the
           change the visitor asked to see. */
        if (wasHidden) {
            oldVersionLayer.style.transition = "none";
            oldVersionLayer.style.transform = "translateY(100%)";
            void oldVersionLayer.offsetHeight;   // commit the start state (see slideGalleryImage)
            // Inline, so the stylesheet's reduced-motion rules cannot reach
            // it — the setting is honoured here instead.
            oldVersionLayer.style.transition = reducedMotionQuery.matches ? "none" : OLD_VERSION_TRANSITION;
            oldVersionLayer.style.transform = "translateY(0)";
            // The room-by-room carousel must not advance out from under an
            // older version the visitor is looking at.
            stopAutoAdvance();
        }
        markActiveOldVersion();
    }

    function hideOldVersion(instant) {
        if (oldVersionShown < 0) {
            if (instant) resetOldVersionInstant();
            return;
        }
        oldVersionShown = -1;
        markActiveOldVersion();

        if (instant) { resetOldVersionInstant(); return; }

        // Reduced motion: gone at once, with no slide and so no transitionend
        // to wait for — but the carousel is handed back all the same.
        if (reducedMotionQuery.matches) {
            resetOldVersionInstant();
            restartAutoAdvance();
            return;
        }

        oldVersionLayer.style.transition = OLD_VERSION_TRANSITION;
        oldVersionLayer.style.transform = "translateY(100%)";
        /* Filtered to the layer's OWN transform. transitionend bubbles, so
           the first one to arrive used to be whichever child finished
           anything first — a rail thumbnail's hover lift ending as the
           pointer left it — and with { once: true } that stray event spent
           the listener and blanked the panel halfway down its slide. Kept
           in a variable so a listener left over from an earlier hide (one
           the layer was re-shown before it could fire) is taken off rather
           than piling up and firing on some later, unrelated slide. */
        if (oldVersionHideListener) oldVersionLayer.removeEventListener("transitionend", oldVersionHideListener);
        oldVersionHideListener = e => {
            if (e.target !== oldVersionLayer || e.propertyName !== "transform") return;
            oldVersionLayer.removeEventListener("transitionend", oldVersionHideListener);
            oldVersionHideListener = null;
            // Re-shown again before this fired — leave it alone.
            if (oldVersionShown >= 0) return;
            oldVersionLayer.style.display = "none";
            oldVersionImg.removeAttribute("src");
        };
        oldVersionLayer.addEventListener("transitionend", oldVersionHideListener);

        if (modalOverlay.classList.contains("open") && !modalOverlay.classList.contains("closing")) {
            restartAutoAdvance();
        }
    }

    // No animation: for switching rooms or opening a different maze, where
    // an older version sliding away from a picture it does not belong to
    // would be describing a relationship that no longer exists.
    function resetOldVersionInstant() {
        oldVersionShown = -1;
        // A slide-away still waiting to finish has nothing left to hide.
        if (oldVersionHideListener) {
            oldVersionLayer.removeEventListener("transitionend", oldVersionHideListener);
            oldVersionHideListener = null;
        }
        oldVersionLayer.style.transition = "none";
        oldVersionLayer.style.transform = "translateY(100%)";
        oldVersionLayer.style.display = "none";
        oldVersionImg.removeAttribute("src");
        markActiveOldVersion();
    }

    function toggleOldVersions() {
        if (oldVersionShown >= 0) hideOldVersion();
        else showOldVersion(0);
    }

    // Builder cards — the Habbo Origins profiles behind a maze's creator
    // line (see netlify/functions/habbo.js). Entirely additive: the plain
    // creator line is rendered first and unconditionally, and these only
    // ever appear on top of it if a lookup succeeds.
    //
    // A token guards against the modal being reopened on a different maze
    // while lookups are still in flight — without it a slow response for
    // maze A could land after the visitor has opened maze B and paint B's
    // modal with A's builders.
    let builderToken = 0;

    // A maze's creator field can credit any number of people, comma-
    // separated ("Vincent, LanceS, ChrisYepYep"), and every one of them gets
    // a card. Each name costs one lookup, but those are cached server-side
    // and the endpoint only answers for names actually credited in this
    // archive (see netlify/functions/habbo.js), so the count is bounded by
    // what an admin has typed rather than by anything a visitor controls.

    function creatorNames(owner) {
        return String(owner || "")
            .split(",")
            .map(s => s.trim())
            .filter(Boolean);
    }

    function relativeLastSeen(iso) {
        const then = new Date(iso);
        if (isNaN(then)) return "";
        const mins = Math.floor((Date.now() - then.getTime()) / 60000);
        if (mins < 1) return "just now";
        if (mins < 60) return mins + (mins === 1 ? " minute ago" : " minutes ago");
        const hours = Math.floor(mins / 60);
        if (hours < 24) return hours + (hours === 1 ? " hour ago" : " hours ago");
        const days = Math.floor(hours / 24);
        if (days < 30) return days + (days === 1 ? " day ago" : " days ago");
        return formatMazeDate(then.toISOString()) || "a while ago";
    }

    // mirrored flips the card: avatar on the right, text to its left. Used
    // for every other card when a maze credits more than one builder, so a
    // stack of them alternates rather than repeating the same silhouette
    // down the left edge.
    function builderCard(profile, mirrored) {
        const card = document.createElement("div");
        card.className = mirrored ? "builder-card builder-card--mirrored" : "builder-card";

        if (profile.avatar) {
            const avatar = document.createElement("img");
            avatar.className = "builder-avatar";
            avatar.src = profile.avatar;
            avatar.alt = "";
            avatar.loading = "lazy";
            // The avatar comes from www.habbo.com's imaging service, which
            // is outside this site's control — if it fails, drop just the
            // image and keep the name/motto rather than leaving a broken
            // icon behind.
            avatar.addEventListener("error", () => avatar.remove());
            card.appendChild(avatar);
        }

        const text = document.createElement("div");
        text.className = "builder-text";

        const nameLine = document.createElement("p");
        nameLine.className = "builder-name";
        // Text nodes throughout: names and mottos are written by Habbo
        // users, not by an admin here.
        nameLine.appendChild(document.createTextNode(profile.name));

        const status = document.createElement("span");
        status.className = profile.online ? "builder-status is-online" : "builder-status";
        status.textContent = profile.online
            ? "Online"
            : (profile.lastAccessTime ? "Last seen " + relativeLastSeen(profile.lastAccessTime) : "");
        if (status.textContent) nameLine.appendChild(status);
        text.appendChild(nameLine);

        if (profile.motto) {
            const motto = document.createElement("p");
            motto.className = "builder-motto";
            motto.textContent = profile.motto;
            text.appendChild(motto);
        }

        card.appendChild(text);
        return card;
    }

    // One card for the whole team on a maze marked Collab: the avatars
    // together on the left, overlapping slightly so they read as a group
    // rather than a list, and just the names beside them. No motto or
    // last-seen here — those belong to one person, and there is no one
    // person to attach them to.
    function collabCard(profiles) {
        const card = document.createElement("div");
        card.className = "builder-card builder-card--collab";

        const avatars = document.createElement("div");
        avatars.className = "builder-avatars";
        profiles.forEach(profile => {
            if (!profile.avatar) return;
            const avatar = document.createElement("img");
            avatar.className = "builder-avatar";
            avatar.src = profile.avatar;
            avatar.alt = "";
            avatar.loading = "lazy";
            avatar.addEventListener("error", () => avatar.remove());
            avatars.appendChild(avatar);
        });
        if (avatars.children.length) card.appendChild(avatars);

        const text = document.createElement("div");
        text.className = "builder-text";
        const nameLine = document.createElement("p");
        nameLine.className = "builder-name";
        // Text node, not innerHTML — these names come from Habbo.
        nameLine.appendChild(document.createTextNode(profiles.map(pr => pr.name).join(", ")));
        text.appendChild(nameLine);
        card.appendChild(text);

        return card;
    }

    async function showBuilderCard(n) {
        const token = ++builderToken;
        modalBuilder.hidden = true;
        modalCreator.hidden = false;
        modalBuilder.innerHTML = "";
        // No card yet (and perhaps never, for a builder not on Origins):
        // the caption goes back to its one-figure position.
        setBuilderFigures(1);

        const names = creatorNames(n.owner);
        if (!names.length) return;

        // In parallel, and individually tolerant: one builder who is not
        // on Origins does not cost the others their card. The function
        // itself decides which hotel to ask and whether the name is even
        // credited in this archive, so there is no hotel check here.
        const profiles = (await Promise.all(names.map(name => Api.getHabboProfile(name))))
            .filter(Boolean);

        // Stale response for a maze the visitor has already navigated away
        // from, or nobody resolved — either way, leave the list hidden.
        if (token !== builderToken || !profiles.length) return;

        /* ONE PERSON GETS A CARD. MORE THAN ONE SHARE ONE. That is the whole
           rule, for mazes and events alike.

           It used to be three separate ones — three or more share a card, a
           Collab-status maze shares at two, everything else keeps a card each
           at two — on the reasoning that a pair is worth showing in full so
           both get their motto and last-seen. In practice it only produced
           inconsistency: the same two names read as one credit on a Collab
           and as two on anything else, and a reader has no way of knowing
           which rule they are looking at.

           Two people who built or ran something together are one credit. The
           motto and last-seen are what a solo card has room for and a shared
           one does not, and that is a fair trade for the archive saying the
           same thing every time. */
        if (profiles.length > 1) {
            modalBuilder.appendChild(collabCard(profiles));
        } else {
            profiles.forEach((profile, i) => modalBuilder.appendChild(builderCard(profile, i % 2 === 1)));
        }
        // The cards carry the builders' names themselves, so the plain
        // "by <name>" line would just repeat them.
        modalCreator.hidden = true;
        modalBuilder.hidden = false;
        setBuilderFigures(modalBuilder.querySelectorAll(".builder-avatar").length);
    }

    /* How many builder figures stand up into the furni row above the card,
       so its "Furni Info" caption can stand clear of them (see
       .furni-strip-caption). One figure is the case the caption's own margin
       was measured for; a collab card lines up several, overlapping, and the
       caption moves right by one figure's step for each extra one — the
       icons on the right give up that width by scrolling, as they already do
       for a long row. */
    function setBuilderFigures(count) {
        if (!furniStrip) return;
        furniStrip.style.setProperty("--builder-figures", String(Math.max(1, count || 1)));
    }

    /* ---------- sharing one maze or event ----------

       The link a visitor can actually pass on: the window's own address,
       /maze/<slug> or /event/<slug>. netlify/functions/share.js serves the
       archive there with that maze's own name and screenshot in the tags a
       chat client's preview crawler reads. Before this
       every link into the site unfurled identically, whichever maze it
       pointed at — and there was no per-maze link to send in the first
       place.

       The clipboard API needs a secure context (https, or localhost), which
       the live site is; the fallback path covers an older browser and a
       clipboard permission that was refused. */
    // The window's polite status line (see #modal-status in home.html).
    const modalStatus = document.getElementById("modal-status");
    // The pending "fill it a beat later" of the last announcement — see say()
    // in renderShareButton.
    let modalStatusTimer = null;

    /* Emptied whenever the window opens or closes. It kept its last line
       ("Link copied") across records, so the next maze opened with a stale
       announcement sitting in its live region — read out again by a screen
       reader walking the window, about a link to a different maze. The
       pending timer goes too, or a close within 60ms of a press refilled it. */
    function clearModalStatus() {
        clearTimeout(modalStatusTimer);
        modalStatusTimer = null;
        if (modalStatus) modalStatus.textContent = "";
        if (lightboxStatus) lightboxStatus.textContent = "";
    }

    function shareUrlFor(n) {
        const path = modalAddress(n);
        return path ? location.origin + path : "";
    }

    function renderShareButton(n, host) {
        const url = shareUrlFor(n);
        if (!url) return;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "modal-share-btn";
        btn.dataset.track = "share-copy";
        btn.dataset.trackLabel = n.id;
        const label = document.createElement("span");
        label.className = "modal-share-label";
        label.textContent = "Share";
        btn.appendChild(label);
        btn.setAttribute("aria-label", `Copy a link to ${n.name || "this"}`);

        let resetTimer = null;
        const say = (text, spoken) => {
            label.textContent = text;
            btn.classList.toggle("is-done", text !== "Share");
            /* Read out through the window's polite status line: the
               button's aria-label outranks its visible text, so "Link
               copied" appearing on it was never announced — a screen reader
               user pressed Share and heard nothing. Emptied first and filled
               a beat later, so a second press still counts as a change. */
            if (modalStatus && spoken) {
                modalStatus.textContent = "";
                clearTimeout(modalStatusTimer);
                modalStatusTimer = setTimeout(() => { modalStatus.textContent = spoken; }, 60);
            }
            clearTimeout(resetTimer);
            // Long enough to read, short enough that the button is back to
            // being a button before anyone reaches for it again.
            resetTimer = setTimeout(() => {
                label.textContent = "Share";
                btn.classList.remove("is-done");
            }, 2200);
        };

        /* One field per button, made on the first failure and reused after.
           Each failed press used to add another, so a visitor pressing
           Share again because nothing seemed to happen stacked up copies of
           the address, each one squeezing the phone's action bar further. */
        let field = null;
        let fieldTimer = null;
        /* Taken away after eight seconds — but never from under focus. It
           is focused and selected the moment it appears, and removing it
           while the visitor was still in it (reaching for Ctrl+C, or away
           in another app to paste) dropped focus on <body>, outside the
           window. While it holds focus it waits for focus to leave; the
           check runs a tick after blur, by when activeElement names where
           focus went — and a blur from switching apps leaves it still
           pointing at the field, so the wait simply continues. */
        let fieldWaiting = false;
        const dropField = () => {
            if (!field || !field.isConnected) return;
            if (document.activeElement === field) {
                if (!fieldWaiting) {
                    fieldWaiting = true;
                    field.addEventListener("blur", () => {
                        fieldWaiting = false;
                        setTimeout(dropField, 0);
                    }, { once: true });
                }
                return;
            }
            field.remove();
        };

        btn.addEventListener("click", async () => {
            /* The window as it was when pressed (3 Oct 2026). The clipboard
               can take its time — a permission prompt — and the answer was
               said regardless, so "Link copied" landed in the status line
               of a window since closed or showing another record. Every
               open and close moves modalCloseToken. */
            const token = modalCloseToken;
            const stale = () => token !== modalCloseToken;
            try {
                await navigator.clipboard.writeText(url);
                if (stale()) return;
                say("Copied", "Link copied");
            } catch (e) {
                if (stale()) return;
                /* No clipboard (an old browser, or permission refused).
                   Select the URL in a field the visitor can copy by hand
                   rather than telling them it failed and leaving them with
                   nothing — the address is the whole point of the button. */
                if (!field) {
                    field = document.createElement("input");
                    field.className = "modal-share-fallback";
                    field.readOnly = true;
                    field.setAttribute("aria-label", "Link to copy");
                }
                field.value = url;
                if (!field.isConnected) btn.after(field);
                field.focus({ preventScroll: true });
                field.select();
                // iOS Safari ignores select() on a read-only field and
                // selects nothing; an explicit range is what it honours.
                try { field.setSelectionRange(0, url.length); } catch (err) { /* not a text field */ }
                // 20 Nov 2026, the scan: a narrow field showed only "https://mazerats.net";
                // the end is the part that says which maze, so that is what shows.
                field.scrollLeft = field.scrollWidth;
                say("Copy this", "Couldn't copy automatically. The link is selected, ready to copy.");
                clearTimeout(fieldTimer);
                fieldTimer = setTimeout(dropField, 8000);
            }
        });

        (host || modalMeta).appendChild(btn);
    }

    /* ---------- the actions tab on the modal ----------

       Save, Completed and Share are built exactly as they always were. All
       this decides is which of two places they are put in, and drives the
       tab when the answer is the drawer. Why they left the titlebar is
       written on the markup in home.html; the width this switches at, and
       why it is that width, is in css/style.css under "the same tab, on the
       room modal".

       One node, MOVED — not two copies kept in step. These buttons carry
       live state (is-saved, is-walked, aria-pressed) that delegated
       listeners update by selector across the whole page, so a second copy
       would be a second thing to keep correct, for nothing. */
    const actionsDrawer = document.getElementById("modal-actions-drawer");
    const actionsPanel = document.getElementById("modal-actions-panel");
    const actionsSpine = document.getElementById("modal-actions-spine");
    /* The same 1000px the stylesheet hides the tab at. Stated twice because
       CSS cannot tell a script anything — kept findable by both sides
       naming the other in a comment. */
    /* Asked as the exact negation of the stylesheet's own query rather than
       as "(min-width: 1000px)". The two look like complements and are not:
       on a fractional width (a zoomed page, a DPI-scaled screen — 999.5px)
       neither matched, so the script moved the actions into the phone's
       bar while the CSS, not yet narrow, kept that bar hidden — and Save,
       Completed and Share vanished from the window altogether. Negating the CSS's query cannot leave a gap. */
    const actionsNarrowQuery = window.matchMedia("(max-width: 999px)");
    const actionsFitDrawer = {
        get matches() { return !actionsNarrowQuery.matches; },
        addEventListener: (type, fn) => actionsNarrowQuery.addEventListener
            ? actionsNarrowQuery.addEventListener(type, fn)
            : actionsNarrowQuery.addListener(fn)
    };

    /* Below 1000px the actions sit in a bar along the foot of the window,
       each with its word: Save, Completed, Share. They used to be three
       unlabelled 24px glyphs in the titlebar, which nobody could read, and
       which squeezed the maze's name. Made here rather than in home.html:
       it is only ever a place for the node below to move to. */
    const actionsBar = (() => {
        const win = modalTitlebar && modalTitlebar.closest(".modal");
        if (!win) return null;
        const bar = document.createElement("div");
        bar.className = "modal-actions-bar";
        win.appendChild(bar);
        return bar;
    })();

    // The tab's panel when the drawer fits; otherwise the bar, or the
    // titlebar as a last resort on a page without the window's markup.
    function actionsHost() {
        if (actionsFitDrawer.matches && actionsPanel) return actionsPanel;
        return actionsBar || modalTitlebar;
    }

    function actionsOpen() {
        return !!actionsDrawer && actionsDrawer.classList.contains("is-open");
    }

    function setActionsOpen(open) {
        if (!actionsDrawer || !actionsSpine) return;
        actionsDrawer.classList.toggle("is-open", open);
        actionsSpine.setAttribute("aria-expanded", open ? "true" : "false");
        // The INCOMPLETE tab below shares this edge; one card out at a time.
        // (Declared further down, and only ever reached once the page has run.)
        if (open && incompleteDrawer && incompleteDrawer.classList.contains("is-open")) {
            incompleteDrawer.classList.remove("is-open");
            if (incompleteSpine) incompleteSpine.setAttribute("aria-expanded", "false");
        }
        /* The Actions card is taller than its ACTIONS spine, and the
           INCOMPLETE tab is placed against the spine, so the open card came
           down over the top of it. While the card is out, the tab steps down
           to clear it by the same 8px gap it keeps from the spine, and goes
           back when the card is put away. Measured rather than fixed, since
           the card's height is its words. */
        if (incompleteDrawer) {
            let push = 0;
            if (open) {
                const cardBottom = actionsDrawer.offsetTop + actionsDrawer.offsetHeight;
                // From where the tab rests, not where a previous push left it.
                const pushed = parseFloat(incompleteDrawer.style.getPropertyValue("--push")) || 0;
                push = Math.max(0, cardBottom + 8 - (incompleteDrawer.offsetTop - pushed));
            }
            incompleteDrawer.style.setProperty("--push", push + "px");
        }
    }

    if (actionsDrawer && actionsSpine && actionsPanel) {
        actionsSpine.addEventListener("click", e => {
            // Kept off the overlay's own click handlers: this press is on
            // the tab, not past the modal, and neither of them should read
            // it as either.
            e.stopPropagation();
            const open = !actionsOpen();
            setActionsOpen(open);
            if (open) {
                const first = actionsPanel.querySelector("button");
                if (first) first.focus({ preventScroll: true });
            }
        });

        /* A press anywhere else inside the modal closes it, the same way the
           archive's menu closes on a click past itself. Bound to the overlay
           rather than the document because a document-level listener would
           also catch the click on a list row that OPENED the modal, and
           close a panel on the way in. */
        modalOverlay.addEventListener("click", e => {
            if (!actionsOpen()) return;
            if (actionsDrawer.contains(e.target)) return;
            setActionsOpen(false);
        });

        /* Crossing the width moves the actions rather than rebuilding them,
           so a room already open keeps its Save and Completed exactly as
           they stand through a resize or a phone being turned. */
        actionsFitDrawer.addEventListener("change", () => {
            const actions = modalOverlay.querySelector(".modal-meta-actions");
            if (actions) actionsHost().appendChild(actions);
            // The tab it was open on may be the thing that just went away.
            setActionsOpen(false);
        });
    }

    /* opts.atImage opens the gallery on that picture rather than on the
       first one. Used by the furni listing, which names actual ROOMS — a
       row that says "the fountain is in Room 7" and then opens on Room 1
       has not answered the thing it was asked. */
    // The record the window is showing, for the controls inside it that act
    // on "this one" — the filter chips and the Dead End strip.
    let modalItem = null;

    function openModal(n, opts = {}) {
        const previousItem = modalItem;
        modalItem = n;
        /* Read before "closing" is taken off below: a window mid-close still
           carries "open", and that case is a fresh open, not a swap. */
        const swapping = modalOverlay.classList.contains("open") && !modalOverlay.classList.contains("closing");
        clearModalStatus();
        /* A different record starts at the top. The description box and
           the overlay (which is what scrolls on a phone) kept their scroll
           positions across a swap — a card's "also in" from far down one
           maze's description opened the next maze scrolled halfway through
           its own text, or with the phone's window scrolled past the
           picture. The same record re-shown (Back and Forward landing on the
           window already up) keeps its place. */
        if (!swapping || previousItem !== n) {
            const descBox = document.getElementById("room-desc-box");
            if (descBox) descBox.scrollTop = 0;
            modalOverlay.scrollTop = 0;
        }
        // Invalidates any in-flight closeModal() from a rapid re-open (its
        // animationend/fallback would otherwise fire later and rip the
        // "open"/"closing" classes off this new instance mid-view).
        modalCloseToken++;
        modalOverlay.classList.remove("closing");
        /* One record replacing another in a window that is already up — a
           furni card's "also in", the console's links, the in-page link
           handler. Everything that floats over the window belongs to the
           record being left: its photo frames, its furni cards, its
           lightbox. None of them used to be closed, so the first maze's
           pictures and cards stayed on screen over the second maze.

           And focus goes back, on close, to what opened the window in the
           first place. Taking activeElement here instead captured the
           control INSIDE the window that did the swapping — a card's link,
           usually already removed — so closing lost focus to <body>. */
        if (swapping) {
            closeLightbox();
            closeAllPhotoFrames();
            closeAllFurniCards();
            if (!modalTriggerEl || !document.body.contains(modalTriggerEl) || modalOverlay.contains(modalTriggerEl)) {
                modalTriggerEl = null;
            }
        } else {
            modalTriggerEl = document.activeElement;
            /* A fresh open is not the one a guide was waiting on (13 Dec
               2026): opened again mid-close, that close never finishes, and
               the guide came back when this unrelated window was shut.
               ArchiveRecords.open sets its own after this returns. */
            afterModalClose = null;
        }
        // Shut for the incoming room. A tab left hanging open from the last
        // one would be showing that one's Save state over this one's window.
        setActionsOpen(false);

        modalName.textContent = n.name;
        modalCreator.textContent = n.subtitle;
        showBuilderCard(n);
        // Featured rows are always maze rooms regardless of which top-nav
        // category is active underneath (see sourceItems' "featured"
        // branch) — same condition render() uses to decide isEvents for
        // normalize(), so a featured row opened while Events is the active
        // category doesn't get formatted as if it were one.
        // Derived from the item's own shape rather than the current
        // topView/showFeatured globals — n can come from either the main
        // grid (topView-dependent) or .featured-frame's own list (always
        // normalize(item, false) regardless of topView), so only n itself
        // reliably says which kind it is.
        const isEventItem = n.dateFieldLabel === "Date";
        const dateDisplay = isEventItem ? formatEventDuration(n.dateValue, n.endDateValue) : formatMazeDate(n.dateValue);
        // The hotel is a filter like the tags below it: pressing it lists
        // everything from the same hotel (see applyFilterChip).
        const hotelHtml = n.hotel
            ? `<span>Hotel: <button type="button" class="meta-filter" data-filter-key="hotel" data-filter-value="${escapeHtml(n.hotel)}" title="${n.hotel === "ALL" ? "Everything that's on all hotels" : `Everything from the ${escapeHtml(n.hotel)} hotel`}">${escapeHtml(n.hotel)}</button></span>`
            : `<span>Hotel: Unknown</span>`;
        modalMeta.innerHTML = `
            ${statusPillsHtml(n)}
            ${hotelHtml}
            <span>${escapeHtml(n.dateFieldLabel)}: ${escapeHtml(dateDisplay || "Unknown")}</span>
        `;
        /* Share and Completed live in the window's titlebar, at its left end
           and on the title's own line.

           They were in the meta row, which was already spoken for: the
           photo-wall strip anchors to that row's right-hand end (see
           renderRelatedImages), so on any maze with related images the two
           groups were laid on top of each other. The titlebar is the right
           home for them anyway — they act on the whole window rather than
           on anything in the body, which is what a titlebar is for.

           The bar is not rebuilt between opens the way the meta row is, so
           the previous maze's pair has to be taken off by hand. */
        const oldActions = modalOverlay.querySelector(".modal-meta-actions");
        if (oldActions) oldActions.remove();
        const actions = document.createElement("div");
        actions.className = "modal-meta-actions";
        /* Either the titlebar, as before, or the tab on the right edge —
           see "the actions tab on the modal" above. Searched for on the
           whole overlay just above rather than in the titlebar, because
           after this line the previous room's set may be in either place. */
        actionsHost().appendChild(actions);
        /* Completed first, then Share. Marking a maze off is the thing a
           visitor does here most often and the one that belongs to this
           maze alone; sharing is about sending it elsewhere, so it sits
           further out. An event has no Completed, and its Share simply
           takes the near position. */
        if (!n.isEvent && n.id) {
            const wrap = document.createElement("span");
            wrap.className = "modal-walked";
            /* Save, then Completed. They read as the two halves of one
               question in the order you meet them — you save a maze before
               you walk it — and Completed stays nearest Share, where it has
               always been. */
            /* Favourite after them (4 Oct 2026, the owner's; see FAVOURITE,
               FROM THE MAZE'S OWN WINDOW): it needs the maze completed, so
               it reads as the step after Completed. */
            wrap.innerHTML = savedToggleHtml(n) + walkedToggleHtml(n) + favToggleHtml(n);
            // A closed maze has no To do (see closedAndUnticked), but can be completed.
            if (wrap.children.length) actions.appendChild(wrap);
            /* Whether it is the favourite comes from the profile's copy;
               not read yet, it is asked for, and the button repaints when
               it lands (loadOwnProfile). */
            if (window.Account && Account.current && !ownData()) loadOwnProfile();
        }
        renderShareButton(n, actions);
        /* A record with nothing to act on — an event with no address to
           share, say — leaves the set empty. Left in, the empty div kept the
           phone's action bar from matching :empty, so the bar showed as a
           bare band along the foot of the window with nothing in it. */
        if (!actions.children.length) actions.remove();
        showDesc(modalDesc, n.details || n.description || "");

        /* The stored Habbo article, if this event has one.
        
           body goes in as markup, which is the one place on this site that
           happens. It is safe because of where it comes from: it was rebuilt
           tag by tag against a whitelist by netlify/functions/article.js
           before it was ever stored, so what is held is already only the
           handful of elements an article is allowed to be. Nothing is fetched
           or parsed here.

           Sanitised twice on the server, and both matter: article.js cleans
           it on IMPORT, and netlify/functions/events.js cleans it again on
           SAVE, because an event save carries the article back in its body
           and whatever arrives there is what gets stored — the import step
           alone would be bypassed by anyone who wrote to the events endpoint
           directly. If either of those ever stops sanitising, this line is
           where it shows.

           An article stands in for the event's full details — the admin form
           will not let both be set — so the description above it is the short
           one, and this reads as the piece itself below it. */
        const article = n.article;
        if (article && article.body) {
            modalArticleTitle.textContent = article.title || "";
            // A dot between, not a dash (31 Oct 2026: no em dashes where visitors read).
            modalArticleMeta.textContent = [article.date, article.category].filter(Boolean).join(" · ");
            modalArticleBody.innerHTML = article.body;
            /* Read a level below the article's title, an h3 since 30 Oct 2026
               (the bug scan): the body's own headings open on an h3 too
               (article.js keeps h3 to h6), which put them beside the title
               rather than under it. aria-level, not new tags, so they look
               exactly as before (.modal-article-body h3 … h6). */
            modalArticleBody.querySelectorAll("h3, h4, h5, h6").forEach(h => {
                h.setAttribute("aria-level", String(Math.min(6, Number(h.tagName.slice(1)) + 1)));
            });
            /* The article's pictures, named (2 Nov 2026, the pre-deploy
               sweep). Habbo's own alt is often missing, empty or the file's
               name ("lpromo_spiderec100_aug26"), which a screen reader reads
               out letter by letter. Words of their own are kept; otherwise
               the first picture (the banner) is the article's title and the
               rest are pictures from it, as the gallery names its rooms. */
            const articleName = (article.title || n.name || "").trim();
            modalArticleBody.querySelectorAll("img").forEach((img, i) => {
                const own = (img.getAttribute("alt") || "").trim();
                if (own && /\s/.test(own) && !/[_]|\.(png|jpe?g|gif|webp)\b/i.test(own)) return;
                img.alt = !articleName ? "A picture from the Habbo article"
                    : i === 0 ? articleName : `A picture from ${articleName}`;
            });
            /* The whole line goes when there is nowhere for it to point,
               rather than falling back to "#".

               An article can be stored without a source URL — nothing in the
               admin form requires one — and the link was shown regardless,
               so an article like that offered "Read it on Habbo Origins" and
               then jumped the reader to the top of the page. A link that
               does not go anywhere is worse than no link, because it costs a
               press to find out. The paragraph is hidden too, not just the
               anchor: hiding the anchor alone leaves its own empty line of
               margin under the article body. */
            // http(s) only (see safeHttpUrl): anything else counts as no
            // source, and the line goes, exactly as a missing one does.
            const source = safeHttpUrl(article.url);
            modalArticleLink.href = source || "#";
            const sourceLine = modalArticleLink.closest(".modal-article-source");
            if (sourceLine) sourceLine.hidden = !source;
            // And the same link under the kicker (30 Oct 2026, the owner's),
            // gone the same way.
            const originLine = modalArticle.querySelector(".modal-article-origin");
            if (originLine) { originLine.hidden = !source; originLine.querySelector("a").href = source || "#"; }
            modalArticle.hidden = false;
        } else {
            // Emptied, not just hidden: an article left in the DOM is a
            // screenful of the last event's text one class away from showing.
            modalArticleBody.innerHTML = "";
            modalArticle.hidden = true;
        }
        if (n.linksReferences) {
            modalLinks.innerHTML = linkifyText(n.linksReferences);
            modalLinksWrap.style.display = "block";
        } else {
            modalLinks.innerHTML = "";
            modalLinksWrap.style.display = "none";
        }
        /* Nothing to read (20 Nov 2026, the scan: A Functional Maze, the
           Hallway): the box is the column's stretch, so empty it still stood
           as a bare band over the photo strip. Hidden then (css .is-empty). */
        const descBoxEl = document.getElementById("room-desc-box");
        if (descBoxEl) {
            descBoxEl.classList.toggle("is-empty",
                !modalDesc.textContent.trim() && !modalDesc.querySelector("img, video, iframe") && modalArticle.hidden && !n.linksReferences);
            showScrollWrapNow(descBoxEl);
        }
        modalTags.innerHTML = modalFilterChipsHtml(n);
        renderModalDeadEnd(n);

        /* An EC event's season medal, at the right of the builder row, and a
           wash of the badge's own green over the modal with it (see
           .modal.is-ec). Off the event's own season, so a regular event —
           which is every event with no ecSeason at all — is left exactly as
           it was. The value reaches a filename, and normalize has already
           reduced it to one of the two seasons or nothing. */
        const ecSeason = isEventItem ? (n.ecSeason || "") : "";
        if (ecSeason) {
            modalEcBadge.src = `/assets/img/ec/ec-badge-${ecSeason}.png`;
            /* The alt keeps the whole phrase on one line, which is what a
               screen reader wants — and it carries the season on a phone,
               where the label beside the medal is abbreviated. */
            modalEcBadge.alt = EC_SEASON_NAMES[ecSeason];
            modalEcLabel.replaceChildren(...ecLabelForms(ecSeason));
        }
        modalEcBadge.hidden = !ecSeason;
        modalEcLabel.hidden = !ecSeason;
        modalEl.classList.toggle("is-ec", !!ecSeason);
        /* "Read the article" (2 Nov 2026, the owner's): an event links back
           to each published article written about it (its eventId). Pressed, the room window
           shuts without stepping back and the article opens over its entry,
           as a guide named in a description does. */
        drawModalArticleLinks(n);

        // The entrance/finish images (if set) always bookend the gallery,
        // ahead of and after the room-by-room shots — they're stored
        // separately from n.gallery so the admin's reorder controls for
        // regular rooms can never displace them. Only kind:"room" entries
        // get a roomIndex/roomTotal, so the position counter (built in
        // showGalleryImage) never counts the bookends.
        const entranceItem = n.entrance && n.entrance.image
            ? { image: n.entrance.image, label: n.entrance.label || "Entrance", kind: "entrance", oldVersions: asList(n.entrance.oldVersions) }
            : null;
        const finishItem = n.finish && n.finish.image
            ? { image: n.finish.image, label: n.finish.label || "Finish", kind: "finish", oldVersions: asList(n.finish.oldVersions) }
            : null;
        /* Anything that is not an entry is dropped before it is normalized.
           One null in a stored gallery (a half-finished admin edit, a bad
           import) made normalizeGalleryItem read .image off null, which
           threw out of openModal — and the page's own error handling then
           took the whole archive to its failed state, over one blank room. */
        // asList: a gallery stored as something other than a list (an
        // object, a string) got past `|| []` and threw on .filter.
        const roomItems = asList(n.gallery)
            .filter(g => typeof g === "string" || (g && typeof g === "object"))
            .map(normalizeGalleryItem);
        // Run-through and bonus rooms (a walk-through / a side quest, not a
        // numbered room of the maze proper) are skipped by the counter
        // entirely — they get no roomIndex/roomTotal, same as the
        // entrance/finish bookends, so showGalleryImage's position display
        // stays blank for them and every other room's "X of Y" count is
        // unaffected by their presence.
        const roomTotal = roomItems.filter(g => !g.runThrough && !g.bonus).length;
        let roomCounter = 0;
        const roomEntries = roomItems.map(g => {
            if (g.runThrough || g.bonus) return { ...g, kind: "room", roomIndex: null, roomTotal: null };
            roomCounter++;
            return { ...g, kind: "room", roomIndex: roomCounter, roomTotal };
        });
        const combinedGallery = [
            ...(entranceItem ? [entranceItem] : []),
            ...roomEntries,
            ...(finishItem ? [finishItem] : [])
        ];

        // Events size the framed viewport to whatever thumbnail is showing
        // rather than letterboxing it inside the fixed-height frame — see
        // .is-event's rules in css/style.css, which do the sizing in CSS off
        // this one class.
        modalThumb.classList.toggle("is-event", !!n.isEvent);
        activeIsEvent = !!n.isEvent;
        activeRoomId = n.isEvent ? "" : (n.id || "");
        // Its icons are warmed a few rooms at a time as the gallery moves
        // (nearbyFurni), not all at once here.
        activeFurni = n.furni || null;
        renderRelatedImages(n);

        if (combinedGallery.length) {
            activeGallery = combinedGallery;
            modalThumb.classList.add("has-gallery");
            modalThumbFrame.style.backgroundImage = "";
            galleryPrev.style.display = "flex";
            galleryNext.style.display = "flex";
            galleryCounter.style.display = "inline-flex";
            galleryStrip.style.display = "flex";
            showScrollWrapNow(galleryStrip);
            /* A room added without a screenshot yet gets a small "?"
               placeholder here instead of a broken <img> — see
               .gallery-strip-missing and showGalleryImage's own handling of
               the same case for the large image.

               The thumbnails you can actually SEE are loaded eagerly; only
               the ones off the end of the tray are left lazy.

               Every one of them used to be lazy, which quietly meant none of
               them could start at all. This markup is written while the
               overlay is still display:none (".open" goes on at the bottom
               of openModal), and an element with no layout box is never
               "near the viewport" — so a lazy image inside one does not
               begin to load until the modal is up and laid out, and then
               loads a few at a time as the browser notices them. Measured on
               a 24-picture maze: 3 requests in the first 1.5 seconds, for
               the 9 thumbnails on screen. That cascade is the pop-in.

               STRIP_EAGER is 10 against the 9 that fit in the tray at its
               usual width, so the count survives a slightly wider window
               without going back to loading the whole hundred of The Little
               Maze up front. */
            /* Keyboard-operable as well as clickable: tabindex="0" and
               role="button", with Enter and Space doing what a click does.
               They were bare <img>s with a click listener, which a keyboard
               cannot reach at all — so for anyone not using a pointer, the
               strip was a row of pictures of rooms they could not go to.
               The alt is the button's name ("Room 3", "Entrance"), which is
               what it says it goes to; the "?" stand-in is given one the
               same way, as a title is not a name. */
            // Pictures sharing a name (an event's, mostly: its own title) are told apart by place (26 Dec 2026, the bug scan).
            const stripName = (g, i) => { const l = displayLabel(g); return activeGallery.filter(x => displayLabel(x) === l).length > 1 ? `${l}, picture ${i + 1} of ${activeGallery.length}` : l; };
            galleryStrip.innerHTML = activeGallery.map((g, i) => g.image
                ? `<img src="${imgCdn(g.image, 110, 110, 55)}" ${i < STRIP_EAGER ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} decoding="async" alt="${escapeHtml(stripName(g, i))}" data-index="${i}" tabindex="0" role="button">`
                : `<div class="gallery-strip-missing" data-index="${i}" title="${escapeHtml(displayLabel(g))}" tabindex="0" role="button" aria-label="${escapeHtml(stripName(g, i))}">?</div>`
            ).join("");
            galleryStrip.querySelectorAll("img, .gallery-strip-missing").forEach(thumb => {
                const go = () => {
                    moveRoom(Number(thumb.dataset.index));
                    restartAutoAdvance();
                };
                thumb.addEventListener("click", go);
                thumb.addEventListener("keydown", e => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    go();
                });
            });
            /* Straight to the picture the caller asked for, when it asked
               for one and this maze actually has it. Falls back to the
               first image rather than to nothing if it does not. */
            const wanted = opts.atImage
                ? activeGallery.findIndex(g => g.image === opts.atImage)
                : -1;
            showGalleryImage(wanted >= 0 ? wanted : 0, { instant: true });
            // The carousel itself is started further down, once "open" is
            // on — restartAutoAdvance declines to run for a closed window.
            setGalleryImageOperable(true);
        } else {
            activeGallery = null;
            // A slide still preloading from the last maze would otherwise
            // land its room in this gallery-less window.
            cancelGallerySlide();
            // No gallery, no lightbox (openLightbox returns at once), so the
            // picture stops being a button rather than being one that does
            // nothing.
            setGalleryImageOperable(false);
            renderFurniStrip(null);
            modalThumb.classList.remove("has-gallery");
            galleryMissingPill.style.display = "none";
            galleryPrev.style.display = "none";
            galleryNext.style.display = "none";
            galleryCounter.style.display = "none";
            galleryPosition.style.display = "none";
            galleryBonusTab.style.display = "none";
            galleryStrip.style.display = "none";
            showScrollWrapNow(galleryStrip);
            galleryStrip.innerHTML = "";
            // A gallery-less event puts its single thumbnail in the
            // viewport's own <img> rather than painting it as a background
            // on the frame behind it: the frame is a fixed height, so a
            // background can only ever be letterboxed inside it, where a
            // real <img> lets the framed box shrink to the image itself
            // (.is-event's CSS). Mazes keep the background treatment, tint
            // overlay and all.
            if (n.isEvent && n.thumb) {
                /* Width only, and no height — which is the whole of it.

                   imgCdn adds fit=cover the moment it is given a height, so
                   asking for 800x500 had the CDN crop the picture to 8:5
                   before it was ever sent. The .is-event rules below it were
                   doing their job perfectly and faithfully preserving the
                   aspect of an image that had already lost its own: a 660x260
                   banner arrived as 416x260 and looked uncropped, because by
                   then it was. Asking for width alone is what actually keeps
                   an event's poster whole; the CSS caps how big it is drawn.

                   900 rather than 800 to match showGalleryImage, which fills
                   this same panel for an event that has a gallery. */
                modalGalleryImg.src = imgCdn(n.thumb, 900, null, 78);
                modalGalleryImg.alt = n.name || "";
                modalGalleryImg.style.transform = "translateX(0)";
                modalGalleryImg.style.display = "block";
                modalThumbFrame.style.backgroundImage = "";
            } else {
                modalGalleryImg.style.display = "none";
                modalThumbFrame.style.backgroundImage = n.thumb
                    ? `linear-gradient(rgba(10,7,4,0.15), rgba(10,7,4,0.35)), url('${imgCdn(n.thumb, 800, 500, 70)}')`
                    : "";
            }
            oldVersionsPill.style.display = "none";
            if (oldVersionsPill.parentElement) oldVersionsPill.parentElement.classList.remove("has-old-versions");
        }

        // Old-version images belong to whichever room is currently showing
        // in the gallery above (not the maze as a whole) — the pill/view
        // are (re)populated per image in showGalleryImage, reset here so
        // reopening the modal never starts mid-way through a previous view.
        resetOldVersionInstant();

        /* An event's picture panel is the picture's own height (fit-content),
           so until a picture not yet in the cache arrived the panel was a
           sliver, and the window jumped 160px a second in (20 Nov 2026, the
           scan). It holds its full height (.is-pending, css) until then. */
        modalThumb.classList.toggle("is-pending", !!n.isEvent && !!modalGalleryImg.getAttribute("src") && !modalGalleryImg.complete);
        const wasOpen = modalOverlay.classList.contains("open");
        modalOverlay.classList.add("open");
        /* A fresh open starts at the top. The reset above can't do it while
           the overlay is display:none (nothing to scroll yet), and the browser
           then gives back the place the last window was left at: on a short
           phone the next maze opened with its title bar and close box out of
           view. */
        if (!wasOpen) {
            modalOverlay.scrollTop = 0;
            const openedDesc = document.getElementById("room-desc-box");
            if (openedDesc) openedDesc.scrollTop = 0;
        }
        /* The thumbnail strip was centred on the active room by
           showGalleryImage above — while the overlay was still display:none
           on a fresh open, where every rect measures 0 and the scroll went
           nowhere. Once more a frame after "open" is on, when there is a
           layout to measure; instant, since this is where the strip starts
           rather than a move the visitor asked for. Skipped if another
           record or a close has got in first. */
        if (activeGallery) {
            requestAnimationFrame(() => {
                if (modalItem !== n || !activeGallery) return;
                if (!modalOverlay.classList.contains("open") || modalOverlay.classList.contains("closing")) return;
                scrollGalleryStripToActive(true);
            });
        }
        // Started (or, for a record with no gallery, stopped — a timer left
        // from the previous maze would otherwise tick on over this one) only
        // now the window is open; see restartAutoAdvance's first guard.
        syncGalleryPauseBtn();
        restartAutoAdvance();
        // Moves keyboard focus into the dialog itself (see modalCard's own
        // tabindex="-1" in home.html — focusable via script, not Tab) so a
        // keyboard user's very next Tab press starts cycling the modal's
        // own contents instead of whatever's still behind the overlay.
        // Without scrolling (30 Sept 2026): on a landscape phone (740x360)
        // the card is taller than the screen, and a plain focus() scrolled
        // the overlay to bring it "into view", so the window opened part
        // way down instead of at its title.
        modalCard.focus({ preventScroll: true });
        // The address follows the window — see "the modal and the Back
        // button" below.
        syncModalHistory(n, wasOpen, opts.fromAddress || null);
    }

    // Plays modalOut (see style.css) before actually hiding the overlay,
    // instead of just snapping display:none the instant the user clicks
    // away — the reverse of the modalIn pop the modal opens with.
    /* opts.fromHistory: the close IS a history step (Back was pressed), so
       it must not take another one of its own.
       opts.keepFocus: something else is about to take focus (the saved
       note's "Take me there" opens Your Progress), and handing it back to
       the row that opened this modal 300ms later would steal it. */
    /* Run once the window has closed (12 Dec 2026, the owner's): a maze or
       event opened from a guide gives the guide back, where the reader was,
       however the window is closed (the X, a click outside, Escape, Back).
       Set by ArchiveRecords.open; waits for this window's own step back to
       land, so the guide's new entry is not the one that Back pops. */
    let afterModalClose = null;
    function runAfterModalClose() {
        const fn = afterModalClose;
        afterModalClose = null;
        if (typeof fn !== "function") return;
        let tries = 0;
        const go = () => {
            if (modalOverlay.classList.contains("open")) return; // opened again meanwhile
            if (pendingBack && tries++ < 40) { setTimeout(go, 25); return; }
            fn();
        };
        go();
    }

    function closeModal(opts = {}) {
        if (!modalOverlay.classList.contains("open") || modalOverlay.classList.contains("closing")) return;

        /* opts.handOff: the window closes to open something else in its
           place (an article, the filtered list, Your Profile, a guide), so a
           guide it was opened from is not given back over that (13 Dec 2026,
           the bug scan). Only a close outright (the X, a click outside,
           Escape, Back) runs afterModalClose. */
        if (opts.handOff) afterModalClose = null;
        const token = ++modalCloseToken;
        modalOverlay.classList.add("closing");
        // Shut on the way out, so the tab does not slide home over a window
        // that is fading out from under it.
        setActionsOpen(false);
        stopAutoAdvance();
        // A slide still preloading must not finish into a closed (or
        // about-to-be-reused) window.
        cancelGallerySlide();
        closeLightbox();
        // These belong to the maze/event being viewed — leaving them
        // floating over the page after its maze has been closed strands
        // pictures with nothing to explain them.
        closeAllPhotoFrames();
        closeAllFurniCards();

        // The page's title and canonical name the archive again.
        shownModalAddress = null;
        if (window.PageMeta) window.PageMeta.restore("modal");

        // Leave the window's address (/maze/<slug>, or an old #maze-… hash)
        // so a refresh after closing doesn't reopen it. When the entry is one this page pushed for the
        // modal, stepping back off it is what removes it — otherwise closing
        // with the X would leave it behind and the next Back would land on
        // the same archive page and appear to do nothing. Anything else (a
        // deep link someone arrived on) is rewritten in place, as before:
        // stepping back from THAT would leave the site.
        if (!opts.fromHistory) leaveModalHistory();

        if (opts.keepFocus) modalTriggerEl = null;
        clearModalStatus();

        /* Only the card's OWN modalOut ends the close. animationend bubbles,
           so with { once: true } the first animation to finish anywhere in
           the window — a thumbnail's, a furni card's, the actions tab's —
           spent the listener and hid the overlay before modalOut had played
           (the same trap hideOldVersion's transitionend fell into). Taken
           off again in finish, so the 300ms fallback finishing first does
           not leave it waiting to fire on the next close. */
        const onAnimationEnd = e => {
            if (e.target !== modalCard || e.animationName !== "modalOut") return;
            finish();
        };
        const finish = () => {
            modalCard.removeEventListener("animationend", onAnimationEnd);
            if (token !== modalCloseToken) return; // superseded by a reopen
            modalOverlay.classList.remove("open", "closing");
            activeGallery = null;
            /* Back to whatever row (or other trigger) opened this modal —
               guarded in case it's no longer in the page (e.g. the list
               re-rendered while the modal was open) rather than calling
               .focus() on a detached element. And it has to be SHOWING: a
               maze opened from Your Progress was opened by a row in a
               window that has since closed, and focus() on a hidden element
               does nothing, leaving focus on <body> with the window gone.
               The archive window (tabindex="-1", the skip link's target) is
               the fallback — where the visitor is, and where Tab carries on
               from. Focus that has already gone somewhere real outside this
               window (another window opening over it) is left there. */
            const now = document.activeElement;
            const focusIsOurs = !now || now === document.body || modalOverlay.contains(now);
            if (focusIsOurs && !opts.keepFocus) {
                const rendered = el => el && document.body.contains(el) && el.getClientRects().length;
                // <body> (a window opened from its address, with nothing
                // focused) is no trigger to go back to either.
                let back = modalTriggerEl !== document.body && rendered(modalTriggerEl) ? modalTriggerEl : null;
                /* Opened from Your Profile, which is still open under the
                   maze and was drawn again while it was up (a tick, a To do):
                   the row that opened it has been replaced. The same maze in
                   the new drawing if it is there, else the profile itself —
                   not the archive behind it (4 Oct 2026). */
                const profile = document.getElementById("progress-overlay");
                if (!back && modalTriggerEl && profile && profile.classList.contains("open") && !document.body.contains(modalTriggerEl)) {
                    const id = modalTriggerEl.dataset && modalTriggerEl.dataset.openMaze;
                    const same = id ? profile.querySelector(`[data-open-maze="${CSS.escape(id)}"]`) : null;
                    back = rendered(same) ? same : document.getElementById("progress-window");
                }
                const fallback = document.getElementById("browse-window");
                if (back) back.focus();
                else if (rendered(fallback)) fallback.focus({ preventScroll: true });
            }
            modalTriggerEl = null;
            runAfterModalClose();
        };
        modalCard.addEventListener("animationend", onAnimationEnd);
        // Fallback in case animationend never fires (e.g. the tab was
        // backgrounded mid-animation and the browser skipped the frame) —
        // the modal must not get stuck permanently mid-close.
        setTimeout(finish, 300);
    }

    /* ---------- the modal and the Back button ----------

       On a phone the room modal fills the screen and looks like a page, so
       Back is what people press to leave it — and it pushed no history
       entry, so Back left the SITE, taking the visitor off the archive
       entirely from what they took to be one level in.

       So opening a modal from inside the page pushes an entry naming it
       (#maze-<id> / #event-<id>, the same addresses a shared link uses), and
       Back pops it and closes the modal. The entries carry a marker in their
       state so this code only ever steps back over entries it made itself.

       - Opened by a click: pushed.
       - Opened while one is already showing (a furni card's "also in", the
         furni listing's Back): the entry is REPLACED, not stacked, so Back
         closes the window rather than walking through every maze viewed in
         it.
       - Opened by a hash change (the header ticker's link while already on
         the archive): the browser has made the entry already, so it is only
         marked as ours.
       - Opened from the address the page LOADED with (a shared link): left
         unmarked. That entry is the visitor's way into the site; closing the
         modal rewrites its hash away, exactly as it always did, and never
         steps back off it.

       Closing by any other route (X, Escape, the backdrop) steps back over
       our own entry — see leaveModalHistory — so it does not linger as a
       dead entry that makes the next Back press appear to do nothing.

       history.back() is asynchronous, so a modal reopened in the gap before
       its popstate lands would have its new entry popped by the old close.
       pendingBack covers that gap: the push waits for the popstate, and the
       popstate knows not to close anything while a reopen is waiting. */
    const MODAL_STATE = "mazeratsModal";
    /* The marker is this document's own token, not just `true` (30 Sept
       2026). history.state outlives the document that wrote it — a reload,
       or a Back that misses the bfcache, hands the new page an entry still
       marked from the old one — and a plain `true` made that entry look
       like ours: closing then called history.back() onto an entry of a
       document that no longer exists, which reloaded the whole archive and
       lost the filter that had just been chosen. */
    const PAGE_TOKEN = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const modalMark = () => ({ [MODAL_STATE]: PAGE_TOKEN });
    let pendingBack = false;
    let pendingPush = null;

    /* The window's own address: /maze/<slug> or /event/<slug>, the same one
       the Share button copies and the share function serves (see
       RecordAddress in js/site.js). The slug follows the record's name; an
       old address is sent on to the new one by the share function before
       this page ever loads. */
    function modalAddress(n) {
        return n && n.id ? window.RecordAddress.of(n.isEvent ? "event" : "maze", n) : "";
    }

    // What the address bar names, if it is a maze or an event: the clean
    // path, or the #maze-<id> / #event-<id> form every link used before it.
    const LEGACY_HASH = /^#(event|maze)-(.+)$/;
    function addressedRecord() {
        const p = window.RecordAddress.parse(location.pathname);
        if (p && (p.kind === "maze" || p.kind === "event")) return { kind: p.kind, key: p.key, legacy: false };
        const m = LEGACY_HASH.exec(location.hash);
        if (!m) return null;
        /* A bare "%" that is not an escape — a hand-edited or truncated
           link — makes decodeURIComponent throw, and uncaught here it took
           the load path down with it. A hash that does not decode names
           nothing, so it is ignored like any other unknown id. */
        try { return { kind: m[1], key: decodeURIComponent(m[2]), legacy: true }; } catch (e) { return null; }
    }
    const onModalAddress = () => !!addressedRecord();

    /* The archive's address to go back to when a window opened from a link
       is closed: the path it came in on for the old #hash form (/home, or
       /guess), and /home for a record's own address.

       A window's address never carries the archive's search (?q=): it is
       the link somebody copies. The search the page had when the window
       took its address over is kept here and put back on close. A window
       opened by a click does not need it — its entry sits on top of the
       archive's, which still has it. */
    let archiveSearch = "";
    function archiveAddress() {
        const p = window.RecordAddress.parse(location.pathname);
        return p ? "/home" + archiveSearch : location.pathname + location.search;
    }

    function ownsModalEntry() {
        return !!(history.state && history.state[MODAL_STATE] === PAGE_TOKEN);
    }

    // history.state with any modal marker taken off (an earlier document's,
    // on the entry this page loaded on — see PAGE_TOKEN).
    function unmarkedState() {
        const s = history.state;
        if (!s || typeof s !== "object" || !(MODAL_STATE in s)) return s;
        const rest = Object.assign({}, s);
        delete rest[MODAL_STATE];
        return Object.keys(rest).length ? rest : null;
    }

    // The address of whatever the window is showing, so a history step that
    // names the same thing does not rebuild the window it is already showing.
    let shownModalAddress = null;

    /* How the window came to open decides what happens to the history:

       - fromAddress "load": the address the page loaded with (a shared link).
         Left unmarked — it is the visitor's way into the site; closing
         rewrites it to the archive rather than stepping back off the site.
         An old #maze-<id> form is rewritten to the clean address in place.
       - fromAddress "hashchange": something on the page followed an old
         #maze-<id> link, so the browser made the entry already. It is
         marked as ours and given the clean address.
       - fromAddress "history": Back or Forward onto an entry that already
         names it. Nothing to add.
       - fromAddress "guides": a maze or an event named in the Guides window
         (js/guides.js), which has closed without touching the history. Its
         own pushed entry (state.guides) is REPLACED by the window's address,
         marked as ours, so the stack is exactly what a click from the
         archive would have left and one Back (or the X) leaves it. An entry
         Guides did not push is handled as a click.
       - otherwise, a click: pushed, or REPLACED when a window is already
         showing (a furni card's "also in"), so Back closes the window rather
         than walking through every maze viewed in it. */
    function syncModalHistory(n, wasOpen, fromAddress) {
        const url = modalAddress(n);
        shownModalAddress = url || null;
        if (!url) return;
        // " | Maze Rats" (31 Oct 2026): the site's titles carry no em dash.
        if (window.PageMeta) window.PageMeta.set("modal", `${n.name || "Maze Rats"} | Maze Rats`, "https://mazerats.net" + url);
        if (pendingBack || viewBackPending) { pendingPush = url; return; }
        const here = location.pathname + location.search;
        const target = url;
        if (fromAddress === "load" || fromAddress === "hashchange") archiveSearch = location.search;
        try {
            if (fromAddress === "history") {
                if (location.pathname !== url) history.replaceState(history.state, "", target);
            } else if (fromAddress === "hashchange") {
                history.replaceState(ownsModalEntry() ? history.state : modalMark(), "", target);
            } else if (fromAddress === "load") {
                // Also when only an inherited marker needs clearing: this
                // entry is the visitor's way in, never ours.
                const inherited = !!(history.state && typeof history.state === "object" && MODAL_STATE in history.state);
                if (here !== target || location.hash || inherited) history.replaceState(unmarkedState(), "", target);
            // The Articles window hands its entry over the same way (2 Nov 2026; js/articles.js).
            } else if (fromAddress === "guides" && history.state && (history.state.guides || history.state.articles)) {
                history.replaceState(modalMark(), "", target);
            } else if (location.pathname === url) {
                // Already at this address: Forward back onto an entry we
                // pushed earlier. Nothing to add.
            } else if (wasOpen && (ownsModalEntry() || onModalAddress())) {
                history.replaceState(history.state, "", target);
            } else {
                history.pushState(modalMark(), "", target);
            }
        } catch (e) { /* a sandboxed frame can refuse history writes; the modal still works */ }
    }

    function leaveModalHistory() {
        /* A step back is already on its way. Close, reopen and close again
           before it lands and the address still names the maze (the back
           has not happened yet), so this used to take a SECOND
           history.back() — which, once the first landed, stepped off the
           archive's own entry and out of the site. The step in flight
           already takes the window's entry away; the reopen that was
           waiting to push its own (pendingPush) is what this close undoes,
           so it is simply dropped. */
        if (pendingBack) { pendingPush = null; return; }
        if (!onModalAddress()) return;
        if (ownsModalEntry()) {
            pendingBack = true;
            history.back();
        } else {
            history.replaceState(null, "", archiveAddress());
        }
    }

    /* ---------- /news, /timeline and /furni (2 Nov 2026, the owner's) ----------

       What's New, the Timeline and Furni are views over the list rather than
       windows, but each now has an address, as a maze does: opening one
       from the page PUSHES it (/home becomes /news), switching between them
       REPLACES it, and leaving one steps BACK off the entry it pushed, so
       Back closes a view and Forward reopens it, and closing one always
       lands on /home. A view the page loaded on (a pasted /timeline) is the
       visitor's way in, never stepped back off: leaving it rewrites its
       address to /home, as a maze opened from a link does. Only /home and
       the three are ever written: on any other address (a maze's window, a
       guide's, Alt Codes) the window that owns it keeps it, and this waits
       until it is back. Called from renderView, so every way into or out of
       a view (a button, the menu, a filter chip, the opening view's links)
       is covered by the one render they all end in. */
    const VIEW_STATE = "mazeratsView";
    const ownsViewEntry = () => !!(history.state && history.state[VIEW_STATE] === PAGE_TOKEN);
    function currentViewKey() {
        if (showWhatsNew) return "news";
        if (showTimeline) return "timeline";
        if (showArticles) return "articles";
        if (showFurni || furniFilter) return "furni";
        return null;
    }
    function syncViewAddress(opts) {
        const key = currentViewKey();
        // The title and canonical name the view while it shows.
        if (window.PageMeta) {
            if (key) window.PageMeta.set("view", `${VIEW_TITLES[key]} | Maze Rats`, "https://mazerats.net" + VIEW_PATHS[key]);
            else window.PageMeta.restore("view");
        }
        const wasOpening = lastShowOpening;
        lastShowOpening = showOpening;
        // Not before this part of the page has run (a render during load).
        if (!viewAddressLive || viewFromHistory || pendingBack || viewBackPending) return;
        const here = viewKeyOfPath(location.pathname);
        if (here === undefined || LEGACY_HASH.test(location.hash)) return;
        if (key === here) return;
        const search = location.search;
        try {
            if (key && here === null) {
                viewOverOpening = wasOpening;
                history.pushState({ [VIEW_STATE]: PAGE_TOKEN }, "", VIEW_PATHS[key] + search);
            } else if (key) {
                history.replaceState(history.state, "", VIEW_PATHS[key] + search);
            } else if (ownsViewEntry() && !(opts && opts.replace)) {
                viewBackPending = true;
                history.back();
            } else {
                const s = history.state;
                const rest = s && typeof s === "object" && VIEW_STATE in s ? Object.assign({}, s) : s;
                if (rest && typeof rest === "object") delete rest[VIEW_STATE];
                history.replaceState(rest && typeof rest === "object" && !Object.keys(rest).length ? null : rest, "", "/home" + search);
            }
        } catch (e) { /* a sandboxed frame can refuse history writes; the view still works */ }
    }
    viewAddressLive = true;
    /* Back and Forward between /home and a view's address. Registered before
       the maze window's own listener, so a step back that window took to
       close itself (pendingBack) is still marked as its own here, and left
       to it. */
    window.addEventListener("popstate", () => {
        if (pendingBack) return;
        if (viewBackPending) {
            viewBackPending = false;
            // The entry under the view carries the search it had then.
            syncedSearch = null;
            syncSearchToUrl();
            /* A window opened while the step back was in flight (a link
               followed from a view you pressed): it has been waiting in
               pendingPush, and goes on top now. Pushed before the step
               landed, the step took its entry away and shut it. */
            if (pendingPush) {
                if (modalOverlay.classList.contains("open") && !modalOverlay.classList.contains("closing")) {
                    history.pushState(modalMark(), "", pendingPush);
                    viewStepReopened = true;
                }
                pendingPush = null;
            }
            return;
        }
        const key = viewKeyOfPath(location.pathname);
        if (key === undefined) return;
        const sameView = key === currentViewKey();
        /* Onto another /home with another search in its address (a hash link
           stacks one): the address is what the list then follows, or the
           filter stays on with no ?q= to say so. */
        if (sameView) {
            if (key !== null) return;
            let asked = "";
            try { asked = (new URLSearchParams(location.search).get("q") || "").slice(0, 200); } catch (e) { asked = ""; }
            if (asked.trim() === query.trim()) return;
        }
        const backToOpening = !sameView && key === null && viewOverOpening;
        // Forward onto a view: what it went over this time, for the next Back.
        if (key !== null && currentViewKey() === null) viewOverOpening = showOpening;
        showFeatured = false;
        showWhatsNew = key === "news";
        showTimeline = key === "timeline";
        showArticles = key === "articles";
        showFurni = key === "furni";
        furniFilter = null;
        if (backToOpening) showOpening = true;
        /* Back on /home, the search its address carries (3 Nov 2026, the bug
           scan): this cleared the box and left ?q= in the address, so the
           list and the link disagreed. Read as on load; a view's own address
           still starts with an empty box. */
        let fromUrl = "";
        if (key === null) {
            try { fromUrl = (new URLSearchParams(location.search).get("q") || "").slice(0, 200); } catch (e) { fromUrl = ""; }
        }
        searchInput.value = fromUrl;
        query = fromUrl;
        syncedSearch = null;
        viewFromHistory = true;
        try { render(); } finally { viewFromHistory = false; }
        const results = document.querySelector(".home-results");
        if (results) results.scrollTop = 0;
    });

    window.addEventListener("popstate", () => {
        // Just put on top by the view's step back, above: nothing to read here.
        if (viewStepReopened) { viewStepReopened = false; return; }
        if (pendingBack) {
            const reopened = pendingPush && modalOverlay.classList.contains("open") && !modalOverlay.classList.contains("closing");
            /* Landed on ANOTHER of our modal entries — possible when an old
               #maze- link was followed while a maze was already open, which
               makes the browser stack a second entry that this code can only
               mark, not prevent. The window is closed, so keep stepping
               until the archive's own entry is reached; stopping here would
               leave an address the next history step reopens. */
            if (!reopened && ownsModalEntry() && onModalAddress()) {
                history.back();
                return;
            }
            /* Or on the entry a shared link came in on, still naming its
               maze — a maze opened from a guide over that link's window
               (see "guides" in syncModalHistory) stacks ours on top of it.
               The window is closed, so it goes back to the archive's
               address, as closing it directly would have done. */
            if (!reopened && onModalAddress()) {
                try { history.replaceState(unmarkedState(), "", archiveAddress()); } catch (e) { /* fine */ }
            }
            pendingBack = false;
            /* And it names the view that was showing then (2 Nov 2026): a
               filter chip leaves the Timeline as it closes the window, so a
               step back onto /timeline is put right, in place. */
            syncViewAddress({ replace: true });
            /* The entry stepped back onto is the one from BEFORE the window
               opened, so it carries whatever search was in the address then.
               A filter chip closes the window and sets a new search in the
               same moment (see applyFilterChip); written into the entry that
               was being left, it went with it. Put it on this one. */
            syncedSearch = null;
            syncSearchToUrl();
            // A modal reopened while the step back was in flight gets the
            // entry it asked for now that the old one is gone.
            if (reopened) {
                history.pushState(modalMark(), "", pendingPush);
            }
            pendingPush = null;
            return;
        }
        /* Forward (or Back) onto a maze's or an event's address: open it.
           An old #maze- link followed on this page fires this too, BEFORE
           its hashchange — and that entry is one the browser has just made
           for the window, so it is treated as the hashchange would treat it
           (marked as ours). The hashchange then finds the window already
           showing it and does nothing. */
        const asked = addressedRecord();
        if (asked) {
            openFromAddress(asked.legacy ? "hashchange" : "history");
            return;
        }
        // Back from a modal's entry to the plain archive: close it, without
        // stepping back a second time.
        if (modalOverlay.classList.contains("open")) {
            closeModal({ fromHistory: true });
        }
    });

    searchInput.addEventListener("input", e => {
        query = e.target.value;
        // Notes that a search happened. The term itself is not sent with this
        // event — but it is in the address (?q=), which Umami records; the
        // privacy policy says so.
        if (e.target.value.trim()) noteSearch();
        // The list at once; the address when typing settles — see
        // syncSearchToUrl. try/finally so a render that throws cannot leave
        // every later render thinking it is typing.
        searchTyping = true;
        try { render(); } finally { searchTyping = false; }
    });
    // Leaving the box, or pressing Enter in it, is the end of typing: the
    // address catches up now rather than 600ms later.
    searchInput.addEventListener("blur", flushSearchToUrl);
    searchInput.addEventListener("keydown", e => { if (e.key === "Enter") flushSearchToUrl(); });

    /* The opening view's box (30 Oct 2026): the same search, kept in the
       same `query`, so leaving for a tab carries nothing over that the main
       box would not show. The results list mazes and events together, in
       the opening view itself (renderOpening). Escape in it clears it. */
    if (openingInput) {
        /* The full hint where it fits; where it doesn't, the words that matter.
           MEASURED, NOT GUESSED FROM THE WIDTH (31 Oct 2026, the bug scan): a
           landscape phone or a touch tablet draws the box at the touch size
           (16px, css), so the full hint was cut off at 812px ("Search mazes and
           events: name, buil…"), and at 320px even "Search the archive" was.
           The longest hint whose words fit the box's text room, measured in
           the box's own font; again whenever the box changes size (the opening
           view shown, a turn of the phone) and once the fonts have loaded. */
        const HINTS = ["Search mazes and events: name, builder, furni…", "Search the archive", "Search"];
        const hintPen = document.createElement("canvas").getContext("2d");
        const fitHint = () => {
            const cs = getComputedStyle(openingInput);
            const room = openingInput.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
            // Not drawn (another view is showing): left as it is until it is.
            if (!hintPen || !(room > 0)) return;
            hintPen.font = cs.font;
            if ("letterSpacing" in hintPen) hintPen.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
            const hint = HINTS.find(h => hintPen.measureText(h).width <= room) || HINTS[HINTS.length - 1];
            if (openingInput.placeholder !== hint) openingInput.placeholder = hint;
        };
        fitHint();
        if (typeof ResizeObserver === "function") new ResizeObserver(fitHint).observe(openingInput);
        else window.addEventListener("resize", fitHint);
        // The css's own switch to the touch size, which can change the font without the width.
        const touchSize = window.matchMedia ? window.matchMedia("(max-width: 640px), (pointer: coarse)") : null;
        if (touchSize && touchSize.addEventListener) touchSize.addEventListener("change", fitHint);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHint, () => {});
        openingInput.addEventListener("input", e => {
            query = e.target.value;
            searchInput.value = query;
            /* The same box over What's New, the Timeline and Furni (3 Nov
               2026): what is typed searches the archive as it does on the
               opening view, so it goes there. */
            if (query.trim() && (showWhatsNew || showTimeline || showArticles || showFurni || furniFilter)) {
                showWhatsNew = showTimeline = showArticles = showFurni = false;
                furniFilter = null;
                showOpening = true;
            }
            if (query.trim()) noteSearch();
            searchTyping = true;
            try { render(); } finally { searchTyping = false; }
            const results = document.querySelector(".home-results");
            if (results) results.scrollTop = 0;
        });
        openingInput.addEventListener("blur", flushSearchToUrl);
        openingInput.addEventListener("keydown", e => {
            if (e.key === "Enter") flushSearchToUrl();
            if (e.key === "Escape" && openingInput.value) {
                // Only the box, not the layer the Escape rule would close next.
                e.stopPropagation();
                openingInput.value = "";
                openingInput.dispatchEvent(new Event("input"));
            }
        });
    }
    /* Go, inside the box (30 Oct 2026, the owner's). The search is already
       live as it is typed, so Go is the end of typing, as Enter is: the
       address catches up and, on a phone, the keyboard goes so the results
       can be seen. With nothing typed it puts the cursor in the box. */
    const wireGo = (go, box) => {
        if (go && box) go.addEventListener("click", () => {
            if (!box.value.trim()) { box.focus(); return; }
            flushSearchToUrl();
            box.blur();
            const results = document.querySelector(".home-results");
            if (results) results.scrollTop = 0;
        });
    };
    /* The search row's keyboard ring, for the keyboard only (2 Nov 2026):
       see .is-pointer-focus in style.css. Marked on the press, so it is in
       place before the focus that follows it; gone with the focus. */
    [searchInput, sortSelect, openingInput].forEach(field => {
        if (!field) return;
        field.addEventListener("pointerdown", () => field.classList.add("is-pointer-focus"));
        field.addEventListener("blur", () => field.classList.remove("is-pointer-focus"));
    });
    wireGo(document.getElementById("opening-go"), openingInput);
    // The archive's own box has the same Go (30 Oct 2026, the owner's).
    wireGo(document.getElementById("room-go"), searchInput);
    /* A maze at random, from every maze in the archive (not the Hallway).

       LEANING TO THE ONES NOT WALKED YET (2 Nov 2026, the owner's). A maze
       the player has not marked Completed weighs SURPRISE_UNWALKED (4), one
       they have weighs SURPRISE_WALKED (1): each unwalked maze is four times
       as likely as each walked one, and a walked maze can still come up.
       With nothing ticked (or everything) every maze is equally likely, as
       it always was. */
    const SURPRISE_UNWALKED = 4;
    const SURPRISE_WALKED = 1;
    function surprisePick(pool) {
        const weights = pool.map(n => (isWalked(n.id) ? SURPRISE_WALKED : SURPRISE_UNWALKED));
        let r = Math.random() * weights.reduce((a, b) => a + b, 0);
        for (let i = 0; i < pool.length; i++) {
            r -= weights[i];
            if (r < 0) return pool[i];
        }
        return pool[pool.length - 1];
    }
    if (openingDice) openingDice.addEventListener("click", () => {
        if (!dataLoaded) return;
        const pool = normalizeAll(kindItems("mazes"), false).filter(n => !isHallway(n));
        if (pool.length) openModal(surprisePick(pool));
    });

    sortSelect.addEventListener("change", e => {
        sortBy = e.target.value;
        sortTouched = true;
        render();
    });

    /* ---------- your progress through the archive ----------

       What the walked and saved lists add up to, in one place. It reads the
       same two sets everything else does rather than keeping its own count,
       so it cannot drift from the ticks on the mazes themselves.

       Works signed out. The numbers are this browser's then rather than the
       account's, which is exactly what they have always been — the panel
       says so, and offers the account as the way to carry them. */

    /* Milestones over percentages, because "27 of 39" is a number and
       "Halfway" is an event. Each is a real threshold against the mazes
       that can actually be walked, so none of them is unreachable by
       design — the closed ones are excluded from the denominator for the
       same reason they are excluded from the count. */
    /* The completion milestones, for the badges below and for the profile's
       "Next:" line. Each has a `key` (3 Oct 2026): the badges a player can
       feature on their profile are chosen by key in Edit Profile and stored
       as one (player-data.js), so a key, once out there, is never renamed —
       which is why Pathfinder is still "bearings". Veteran (50) went on
       4 Oct 2026: the archive is nowhere near fifty mazes, so it could not
       be earned. */
    const MILESTONES = [
        { key: "first-steps", at: 1, name: "First steps" },
        { key: "bearings", at: 5, name: "Pathfinder" },
        { key: "regular", at: 10, name: "Regular" },
        { key: "seasoned", at: 25, name: "Seasoned" }
    ];

    const DIFFICULTY_RANK = ["easy", "medium", "hard", "very-hard", "extreme", "impossible"];
    const prettyDifficulty = d => (d === "unknown" ? "Unrated" : String(d).replace(/-/g, " "));
    // Every word, as the By difficulty list shows them ("Very Hard").
    const capitalise = s => String(s).replace(/\b[a-z]/g, c => c.toUpperCase());

    // The difficulties the archive has mazes of to complete, in order.
    const difficultiesHere = f => DIFFICULTY_RANK.filter(k => f.byDifficulty[k] && f.byDifficulty[k].total);
    const bestStreakOf = d => {
        const g = (d && d.games) || {};
        return Math.max((g.guess && g.guess.best) || 0, (g.odd && g.odd.best) || 0);
    };

    /* ---------- BADGES (3 Oct 2026; the set reworked 4 Oct 2026) ----------

       Every badge a profile can earn, in the order they are shown. Worked
       out wherever they are drawn, from the figures in front of it — never
       stored — so a badge can't outlive the thing it was for (a maze
       un-ticked), and a featured badge sent by hand that was never earned
       simply isn't drawn.

         means  what having it says about the player, shown on its card
         how    how to earn it, shown on its card
         test   (f, d) => earned? — `f` a progressFigures() result, `d` the
                profile from /profiles (null signed out, or not read yet;
                a badge that needs it is simply not earned without it)
         off    kept but not awarded (Top ten: too easy to earn while the
                boards are this small; the owner's, 4 Oct 2026)

       Cleared: <difficulty> went the same day, for Expert. */
    const BADGES = [
        /* the Caretaker's key (7 Nov 2026, the owner's; since 29 Nov found on the Hallway's floor, no longer from a hunt: live-key.js) */
        { key: "hallway-key", name: "The Caretaker's Key", means: "Found the Caretaker's key in the Hallway.", how: "Find the key lying somewhere in the Hallway. It moves every hour or two.", test: (f, d) => !!(d && d.hallwayKey) },
        ...MILESTONES.map(m => ({
            key: m.key, name: m.name,
            means: m.at === 1 ? "Completed a first maze." : `Completed ${m.at} mazes.`,
            how: m.at === 1 ? "Complete your first maze." : `Complete ${m.at} mazes.`,
            test: f => f.walkedHere.length >= m.at
        })),
        {
            key: "expert", name: "Expert",
            means: "Completed a maze of every difficulty.",
            how: f => `Complete at least one maze of each difficulty: ${difficultiesHere(f).map(k => capitalise(prettyDifficulty(k))).join(", ")}.`,
            test: f => {
                const here = difficultiesHere(f);
                return here.length > 0 && here.every(k => f.byDifficulty[k].walked > 0);
            }
        },
        {
            key: "completionist", name: "Completionist",
            means: "Completed every open maze in the archive.",
            how: "Complete every open maze in the archive.",
            test: f => f.walkable.length > 0 && f.walkedHere.length >= f.walkable.length
        },
        {
            key: "streak-7", name: "Week Streak",
            means: "Played a daily game seven days running.",
            how: "Play Guess the Maze or Odd One Out 7 days in a row.",
            test: (f, d) => bestStreakOf(d) >= 7
        },
        {
            key: "streak-30", name: "Month Streak",
            means: "Played a daily game thirty days running.",
            how: "Play Guess the Maze or Odd One Out 30 days in a row.",
            test: (f, d) => bestStreakOf(d) >= 30
        },
        {
            key: "streak-365", name: "Year Streak",
            means: "Played a daily game every day for a year.",
            how: "Play Guess the Maze or Odd One Out 365 days in a row.",
            test: (f, d) => bestStreakOf(d) >= 365
        },
        {
            key: "contributor", name: "Contributor",
            means: "Helped build the archive.",
            how: "Send in maze or event images to help build the archive!",
            // Worked out by the server: see onContributorsList in profiles.js.
            test: (f, d) => !!(d && d.contributor)
        },
        /* Built a maze, or hosted an event, that the archive credits to the
           player's Habbo name (4 Oct 2026). Worked out by the server against
           the name OriginsBot vouched for: see archiveCredits in profiles.js. */
        {
            key: "maze-owner", name: "Maze Owner",
            means: "Built a maze that's in the archive.",
            how: "Build a maze that's in the archive, credited to your Habbo name. Link your Habbo through OriginsBot so it can be matched to you.",
            test: (f, d) => !!(d && d.mazeOwner)
        },
        {
            key: "event-host", name: "Event Host",
            means: "Hosted an event that's in the archive.",
            how: "Host an event that's in the archive, credited to your Habbo name. Link your Habbo through OriginsBot so it can be matched to you.",
            test: (f, d) => !!(d && d.eventHost)
        },
        {
            key: "early-rat", name: "Early Rat",
            means: "Joined in the site's first week.",
            how: "Sign in within a week of the site's launch. It can't be earned any more.",
            test: (f, d) => !!(d && d.earlyRat)
        },
        {
            key: "top-ten", name: "Top ten", off: true,
            means: "In the top ten of the daily games, both added together.",
            how: "Reach the top ten of the daily games' combined leaderboard.",
            test: (f, d) => !!(d && d.combined && d.combined.rank <= 10 && d.combined.points > 0)
        }
    ];

    // A badge's card words, its `how` worked out against the figures if it
    // depends on them (Expert names the difficulties the archive has).
    const badgeHow = (b, f) => (typeof b.how === "function" ? b.how(f) : b.how);

    function earnedBadges(f, d) {
        /* None at all while their Habbo is only guessed from their nickname
           and not yet verified (5 Oct 2026, the owner's: "They cannot have
           any badges until verified"; netlify/functions/_habbo-guess.js).
           Every list of badges comes through here: the profile, its
           featured badge, the Mazer Card and Edit Profile's picker. */
        if (d && d.habboUnverified) return [];
        return BADGES.filter(b => !b.off && b.test(f, d))
            .map(b => ({ key: b.key, name: b.name, means: b.means, how: badgeHow(b, f) }));
    }

    /* `walked` and `saved` are Sets of maze ids: this browser's own by
       default, or another player's completed list (with nothing saved —
       their To do is theirs) when their profile is showing. */
    function progressFigures(walked = walkedIds, saved = savedIds) {
        const walkable = walkableRooms();
        const walkedHere = walkable.filter(r => walked.has(r.id));
        const savedRooms = ROOMS.filter(r => saved.has(r.id));

        // Only ones still to walk: a maze on both lists has been done, and
        // showing it under "to walk" would be a list that never empties.
        /* And only ones that CAN be walked. A saved maze that has since
           closed (or a hallway) sat under "Saved to complete" for good: it
           can never be completed, so it could never leave the list, and it
           counted towards a figure the console's Profile shows as well. The
           same walkableRooms set the headline figure is taken over. */
        const walkableIds = new Set(walkable.map(r => r.id));
        const toWalk = savedRooms.filter(r => walkableIds.has(r.id) && !walked.has(r.id));
        /* What the Saved LIST shows: every saved maze not yet completed,
           closed ones included. Filtering the list the way toWalk is
           filtered made saving a closed maze look broken — the button said
           Saved and the panel said "Nothing saved yet". A closed one is
           listed with a Closed tag instead, and still counts toward none of
           the completion figures. */
        /* The tag reads the STATUS, not the completion set. It was
           "!walkable", and walkable leaves out collabs too, so every saved
           collab maze was labelled Closed when it is nothing of the sort.
           (Collabs now count towards completion as well — see
           walkableRooms.) */
        const savedShown = savedRooms.filter(r => !walked.has(r.id))
            .map(r => ({ room: r, closed: r.status === "closed" }));

        const tally = rooms => {
            const out = {};
            rooms.forEach(r => {
                const d = (r.difficulty || "unknown").toLowerCase();
                out[d] = out[d] || { total: 0, walked: 0 };
                out[d].total++;
                if (walked.has(r.id)) out[d].walked++;
            });
            return out;
        };
        // Open mazes only: what the badges (Expert) are worked out from.
        const byDifficulty = tally(walkable);

        /* CLOSED MAZES, A TALLY OF THEIR OWN (4 Oct 2026, the owner's). The
           big figure and its bar are the OPEN mazes only — what there is
           left to go and walk — so the total never moves; the closed ones a
           player marked completed (walked while they were open) are counted
           apart, as "+ N closed mazes completed" under the bar. For a few
           hours the two were added together, and the total grew with every
           closed maze ticked. `counted` is the pair the profile, the side
           menu, the count over the list and the Mazer Card all show. */
        const closedDone = ROOMS.filter(r => roomStatus(r) === "closed" && !isHallway(r) && !isImpossible(r) && walked.has(r.id));
        const counted = { done: walkedHere.length, total: walkable.length };

        return { walkable, walkedHere, savedRooms, toWalk, savedShown, byDifficulty, closedDone, counted };
    }

    /* ---------- WHOSE PROFILE (3 Oct 2026) ----------

       Your Progress became Your Profile: the same figures, and a profile
       around them that other players can find and look at. The window
       shows one profile at a time — your own (`viewing` null), or another
       player's, picked from the search field at its top (wireProfileSearch
       below).

       Your own is drawn from this browser's ticks, the same sets as
       everything else on the page, so it still cannot disagree with them;
       the rest of it (the Habbo, the badges that need the daily games, the
       choices made in Edit Profile) comes from /profiles?me once signed
       in. Another player's comes whole from /profiles?p=<their public id>.
       See netlify/functions/profiles.js for what may be shown, and to whom. */
    const PROFILES_URL = "/.netlify/functions/profiles";
    const OWN_FRESH_MS = 30 * 1000;
    const own = { data: null, forId: null, at: 0, reading: null, failed: false, askedMeAt: 0 };
    let viewing = null;     // null for your own, or { pid, data, failed }

    // On a 10s leash, as console-profile.js's read is.
    function readProfile(qs) {
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        if (controller) setTimeout(() => controller.abort(), 10000);
        return fetch(`${PROFILES_URL}?${qs}`, {
            credentials: "same-origin",
            headers: { Accept: "application/json" },
            signal: controller ? controller.signal : undefined
        }).then(res => (res.ok ? res.json()
            : Promise.reject(Object.assign(new Error(String(res.status)), { status: res.status }))));
    }

    /* Your own profile's server half, re-read once it is OWN_FRESH_MS old,
       or at once when `force` says something has changed (Edit Profile
       saving). Draws the window again when it lands, if your own is what
       it is showing — it is never called from the drawing itself. */
    function loadOwnProfile(force) {
        const me = window.Account && Account.current;
        if (!me) { own.data = null; own.forId = null; return Promise.resolve(null); }
        if (!force && own.data && own.forId === me.id && Date.now() - own.at < OWN_FRESH_MS) return Promise.resolve(own.data);
        /* A read already out: wait for it. Asked to FORCE (Edit Profile has
           just saved), that read may have left before the save and carry
           the old answer, so another is asked for once it lands (4 Oct
           2026, the bug scan); before, the old answer stood for 30s. */
        if (own.reading) return force ? own.reading.then(() => loadOwnProfile(true)) : own.reading;
        const forId = me.id;
        own.failed = false;
        own.reading = readProfile("me=1")
            .then(body => {
                const now = window.Account && Account.current;
                if (!now || now.id !== forId) return null;
                own.data = body;
                own.forId = forId;
                own.at = Date.now();
                return body;
            })
            .catch(e => {
                own.failed = true;
                /* A revoked session: `me` is asked again, and the page signs
                   out. Once a minute at most, as console-profile.js does, so a
                   `me` that still says signed in cannot set up a loop with the
                   re-read its answer starts. */
                if (e && e.status === 401 && window.Account && typeof Account.refresh === "function" && Date.now() - own.askedMeAt > 60000) {
                    own.askedMeAt = Date.now();
                    Account.refresh();
                }
                return null;
            })
            .finally(() => {
                own.reading = null;
                if (!viewing) refreshProgressIfOpen();
                // And the maze window's Favourite, if one is showing.
                repaintFavToggles();
            });
        return own.reading;
    }

    // Your own server half, but only if it is still yours.
    function ownData() {
        const me = window.Account && Account.current;
        return me && own.data && own.forId === me.id ? own.data : null;
    }

    /* ---------- FAVOURITE, FROM THE MAZE'S OWN WINDOW (4 Oct 2026, the owner's) ----------

       A Favourite button in a maze's Actions, after To do and Completed, as
       well as the choice in Edit Profile (js/console-profile.js). It saves
       exactly as that page does — one PUT of { profile: { favourite } } to
       player-data.js — under the server's rule that a favourite has to be a
       completed maze. So a press:

         signed out        offers the sign-in, as the daily games do
         not completed     asks to mark it Completed first; Yes ticks it
                           and carries on
         no favourite      sets it
         another one       asks "Change Favourite?"; Yes changes it
         this one          unsets it, without asking: the button is a
                           toggle (aria-pressed), and a second press puts it
                           straight back

       The PUT carries the maze in `walked` as well, so a tick made a moment
       before (noteTick sends them on a delay) cannot get the favourite
       turned down for arriving first; the server unions the list, so the
       repeat changes nothing. Whether this maze IS the favourite is read
       off the profile's copy (`own`), and only while it is completed here —
       the rule the Favourite maze section is drawn by. */
    const FAV_TITLE = { on: "Your favourite maze. Click to unpick it.", off: "Make this your favourite maze" };
    let favBusy = false;

    function currentFavourite() {
        const d = ownData();
        return d && d.favourite && isWalked(d.favourite) ? d.favourite : null;
    }

    /* The label stays "Favourite" either way, and the heart (hollow, or
       filled) and aria-pressed say which: "My favourite" would not fit the
       phone's action bar beside the other three. */
    function favToggleHtml(n) {
        // Not on an Impossible maze: a favourite has to be completed
        // (isImpossible) — but one already the favourite can be taken off.
        if (n.isEvent || !n.id || isHallway(n)) return "";
        const on = currentFavourite() === n.id;
        if (isImpossible(n) && !on) return "";
        return `<button type="button" class="fav-toggle${on ? " is-fav" : ""}" ` +
            `data-fav-id="${escapeHtml(n.id)}" aria-pressed="${on ? "true" : "false"}" ` +
            `title="${on ? FAV_TITLE.on : FAV_TITLE.off}" ` +
            `data-track="fav-toggle" data-track-label="${escapeHtml(n.id)}">` +
            `<span class="fav-toggle-mark" aria-hidden="true"></span>` +
            `<span class="fav-toggle-label">Favourite</span>` +
            `</button>`;
    }

    function repaintFavToggles() {
        const fav = currentFavourite();
        document.querySelectorAll(".fav-toggle[data-fav-id]").forEach(btn => {
            const on = fav === btn.dataset.favId;
            btn.classList.toggle("is-fav", on);
            btn.setAttribute("aria-pressed", on ? "true" : "false");
            btn.title = on ? FAV_TITLE.on : FAV_TITLE.off;
        });
    }

    // Account's small window (notice in js/account.js), or nothing at all.
    const favAsk = o => (window.Account && typeof Account.notice === "function" ? Account.notice(o) : Promise.resolve(null));

    async function putFavourite(id) {
        const patch = { profile: { favourite: id } };
        if (id) patch.walked = [id];
        /* 15 seconds, as the pets' save has (24 Dec 2026, the bug scan): one
           that hung kept favBusy set, and every Favourite button dead. */
        const abort = typeof AbortController === "function" ? new AbortController() : null;
        const limit = abort ? setTimeout(() => abort.abort(), 15000) : 0;
        try {
            const res = await fetch("/.netlify/functions/player-data", {
                method: "PUT",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json", Accept: "application/json" },
                body: JSON.stringify(patch),
                signal: abort ? abort.signal : undefined
            });
            const body = await res.json().catch(e => {
                if (abort && abort.signal.aborted) throw e;
                return {};
            });
            if (!res.ok) throw Object.assign(new Error(String(res.status)), { status: res.status });
            return body;
        } finally {
            clearTimeout(limit);
        }
    }

    async function saveFavourite(id) {
        let body;
        try {
            body = await putFavourite(id);
        } catch (e) {
            // A lapsed session: `me` is asked again, and the page signs out.
            if (e && e.status === 401 && window.Account && typeof Account.refresh === "function") Account.refresh();
            await favAsk({
                title: "Not saved",
                html: `<p>${e && e.status === 401
                    ? "You've been signed out. Sign in again to pick a favourite."
                    : "Your favourite couldn't be saved just now. Try again in a moment."}</p>`
            });
            return;
        }
        const p = body && body.profile;
        const d = ownData();
        if (d && p) d.favourite = p.favourite;
        // The reply holds the walked list the PUT carried: those ticks have landed.
        if (body && Array.isArray(body.walked)) confirmTicks(body);
        repaintFavToggles();
        // Edit Profile keeps its own copy of the profile (js/console-profile.js).
        document.dispatchEvent(new CustomEvent("profile:favourite", { detail: { favourite: p ? p.favourite : id } }));
        // And the Profiles window reads it again (refreshProgressIfOpen when it lands).
        loadOwnProfile(true);
        if (id && p && p.favourite !== id) {
            await favAsk({ title: "Not saved", html: "<p>That maze isn't on your completed list yet, so it wasn't saved.</p>" });
        }
    }

    async function pressFavourite(btn) {
        if (favBusy || !window.Account) return;
        const id = btn.dataset.favId;
        if (!id) return;
        const nameOf = mid => { const r = roomById(mid); return escapeHtml((r && r.name) || mid); };

        if (!Account.current) {
            const v = await favAsk({
                title: "Favourite maze",
                html: `<p class="notice-head">Sign in with Discord to pick a favourite maze.</p><p>It's shown at the top of your profile.</p>`,
                actions: [
                    { label: "Sign in with Discord", value: "signin", lead: true },
                    { label: "Not now", value: null }
                ]
            });
            if (v === "signin") Account.signIn();
            return;
        }

        favBusy = true;
        try {
            // From the button, as Completed and To do read theirs.
            if (btn.getAttribute("aria-pressed") === "true") { await saveFavourite(null); return; }

            // The profile's copy, so another favourite is known before asking.
            if (!ownData()) await loadOwnProfile();
            if (!ownData()) {
                await favAsk({ title: "Not saved", html: "<p>Your profile couldn't be read just now. Try again in a moment.</p>" });
                return;
            }

            if (!isWalked(id)) {
                const v = await favAsk({
                    title: "Complete it first",
                    html: `<p class="notice-head">Only mazes you've completed can be your favourite.</p><p>Mark <strong>${nameOf(id)}</strong> as Completed?</p>`,
                    actions: [
                        { label: "Mark completed", value: "yes", lead: true },
                        { label: "Not now", value: null }
                    ]
                });
                if (v !== "yes") return;
                setWalked(id, true);
            }

            const other = currentFavourite();
            if (other && other !== id) {
                const v = await favAsk({
                    title: "Change favourite?",
                    html: `<p>You've already picked <strong>${nameOf(other)}</strong> as your favourite! Want to change it?</p>`,
                    actions: [
                        { label: "Yes", value: "yes", lead: true },
                        { label: "No", value: null }
                    ]
                });
                if (v !== "yes") return;
            }
            await saveFavourite(id);
        } finally {
            favBusy = false;
        }
    }

    document.addEventListener("click", e => {
        const btn = e.target.closest && e.target.closest(".fav-toggle");
        if (!btn) return;
        e.preventDefault();
        pressFavourite(btn);
    });

    /* For the console (js/console-profile.js): the same figures this window
       draws, so the two can never disagree; the completed mazes and earned
       badges its Edit Profile page offers to choose from; and a way to open
       this window. */
    window.ArchiveProgress = {
        figures() {
            const f = progressFigures();
            /* `saved` is the Saved LIST's count — the figure the window's
               own heading and the side menu's "· N saved" both show — so a
               Profile line labelled Saved can agree with them. `toWalk` is
               kept, and is a different number on purpose: saved mazes that
               can still be completed, which leaves out closed ones. */
            /* done and total are the window's big figure, the open mazes
               (see CLOSED MAZES in progressFigures); `closedDone` the closed
               ones completed beside it. */
            return {
                done: f.counted.done, total: f.counted.total, closedDone: f.closedDone.length,
                toWalk: f.toWalk.length, saved: f.savedShown.length
            };
        },
        /* Every maze this browser has ticked, closed ones included (a maze
           you loved is no less your favourite for having gone), by name. */
        completed() {
            // Not an Impossible one: nobody completes those, so none is a favourite.
            return ROOMS.filter(r => walkedIds.has(r.id) && !isHallway(r) && !isImpossible(r))
                .map(r => ({ id: r.id, name: r.name || r.id, creator: r.creator || "" }))
                .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
        },
        // `d` is the player's /profiles?me answer, or null.
        badges: d => earnedBadges(progressFigures(), d || null),
        open: pid => openProgress(pid),
        // Edit Profile saved something: the window's copy is out of date.
        changed: () => loadOwnProfile(true)
    };

    const pfNum = n => Number(n || 0).toLocaleString("en-GB");
    function pfSince(ym) {
        if (!ym) return "";
        const d = new Date(`${ym}-01T00:00:00Z`);
        return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
    }
    const roomById = id => ROOMS.find(r => r.id === id) || null;

    /* The favourite maze's picture (4 Oct 2026, the owner's): its middle,
       cut out by the box (object-fit: none) at a quarter of the size the
       room is drawn in the hotel. Screenshots come in at anything from 950
       to 2900 pixels wide, so each is brought to FAV_W — a quarter of a
       960-wide Habbo window — so that every one shows the same amount of
       room. At the full 960 (unzoomed) the box held a couple of floor
       tiles, and at 480 and 360 it was still too close. */
    const FAV_W = 240;
    const favThumbUrl = thumb => imgCdn(thumb, FAV_W, null, 70);

    /* ...and drawn as the screen would draw it (4 Oct 2026, the owner's:
       full colour looked out of place on the console screen). Dithered in
       the screen's own #eeeeee, in FAV_TONES steps above "off" — a 4x4
       ordered (Bayer) dither between them — with "off" left transparent, so
       the scanlines show through the dark parts as they do everywhere else
       on the screen. Two-tone (1-bit) was too harsh to make the room out;
       four tones still read as a dithered screen, and the room reads too.

       Done here, on a canvas, because the functions have no JPEG or WebP
       decoder; the picture is this site's own (the image CDN), so the
       canvas may read it. Each result is kept for the visit, so a redraw
       of the window does not dither it again. */
    const FAV_BOX = 64;
    const FAV_TONES = 3;
    const BAYER4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    const favDithered = new Map();      // src -> ImageData, or the promise of one

    function ditherFav(img) {
        const S = FAV_BOX;
        const c = document.createElement("canvas");
        c.width = S;
        c.height = S;
        const x = c.getContext("2d");
        // The middle, at the picture's own size (see FAV_W).
        x.drawImage(img, Math.round((img.naturalWidth - S) / 2), Math.round((img.naturalHeight - S) / 2), S, S, 0, 0, S, S);
        const data = x.getImageData(0, 0, S, S);
        const d = data.data;
        const lum = i => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        // Stretched to the picture's own darkest and lightest, so a dim room still has its four tones.
        let lo = 255, hi = 0;
        for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] === 0) continue;
            const l = lum(i);
            if (l < lo) lo = l;
            if (l > hi) hi = l;
        }
        const span = Math.max(1, hi - lo);
        for (let y = 0; y < S; y++) {
            for (let px = 0; px < S; px++) {
                const i = (y * S + px) * 4;
                const v = d[i + 3] === 0 ? 0 : ((lum(i) - lo) / span) * FAV_TONES;
                const base = Math.floor(v);
                const tone = Math.min(FAV_TONES, base + (v - base > (BAYER4[y % 4][px % 4] + 0.5) / 16 ? 1 : 0));
                d[i] = d[i + 1] = d[i + 2] = 238;
                d[i + 3] = Math.round((255 * tone) / FAV_TONES);
            }
        }
        return data;
    }

    // Fills every favourite's canvas under `root` (see the favourite's markup).
    function drawFavThumbs(root) {
        if (!root) return;
        root.querySelectorAll("canvas[data-fav-src]").forEach(canvas => {
            const src = canvas.dataset.favSrc;
            const paint = data => {
                if (data && canvas.isConnected) canvas.getContext("2d").putImageData(data, 0, 0);
            };
            const known = favDithered.get(src);
            if (known && !(known instanceof Promise)) { paint(known); return; }
            const asked = known || new Promise(resolve => {
                const img = new Image();
                img.decoding = "async";
                img.onload = () => {
                    try { resolve(ditherFav(img)); } catch (e) { resolve(null); }
                };
                img.onerror = () => resolve(null);
                img.src = src;
            }).then(data => {
                // A failure is not kept: the next drawing tries again.
                if (data) favDithered.set(src, data);
                else favDithered.delete(src);
                return data;
            });
            if (!known) favDithered.set(src, asked);
            asked.then(paint);
        });
    }

    /* A Habbo, drawn for the console screen (4 Oct 2026): its outline alone,
       in the screen's text colour, by netlify/functions/habbo-outline.js.
       In full colour since 11 Dec 2026 (the owner's) wherever `kind` ends
       in "-colour": this window's. The Mazer Card still takes the outline.
       `url` is the Habbo imaging address profiles.js hands over; only its
       figure is taken from it. `kind` is "body" or "head". "" when there is
       no figure in it, so the caller draws the blank face. */
    /* Raised whenever habbo-outline.js starts drawing differently (2: the
       small size and the head turned with the body, 4 Oct 2026), so a
       browser's day-old copy, and the edge's month-old one, are not kept.
       js/console-profile.js asks with the same number. */
    const OUTLINE_V = 2;
    function outlineSrc(url, kind) {
        let figure = "";
        try { figure = new URL(url).searchParams.get("figure") || ""; } catch (e) { /* not an address */ }
        return figure ? `/.netlify/functions/habbo-outline?figure=${encodeURIComponent(figure)}&kind=${kind}&v=${OUTLINE_V}` : "";
    }

    // One maze as a row that opens it — the To do list's row, reused.
    function mazeRow(r, tag) {
        return `<li><button type="button" class="progress-saved-row" data-open-maze="${escapeHtml(r.id)}">
            <span class="progress-saved-name">${escapeHtml(r.name || r.id)}</span>
            <span class="progress-saved-by">${tag || ""}${escapeHtml(r.creator || "")}</span>
        </button></li>`;
    }
    const closedTag = r => (r.status === "closed"
        ? `<span class="progress-saved-closed" title="Closed: it doesn't count towards badges">Closed</span>` : "");

    /* What a completed list says about the player who completed it.
       `list` is maze ids in the order they were ticked — near enough: two
       devices' ticks are merged as sets, so "recently" is the order they
       reached the account, not a timestamp. Nothing is timed. */
    function highlightsOf(list) {
        // Not an Impossible maze, ticked before it was marked so (5 Oct 2026):
        // nobody completes those, so it is never their Toughest or Latest.
        const rooms = list.map(roomById).filter(r => r && !isHallway(r) && !isImpossible(r));

        // The hardest difficulty reached; the latest of them, if several.
        let hardest = null;
        rooms.forEach(r => {
            const k = DIFFICULTY_RANK.indexOf(String(r.difficulty || "").toLowerCase());
            if (k >= 0 && (!hardest || k >= hardest.k)) hardest = { k, room: r };
        });

        /* "Most mazes by", the builder whose mazes they had completed most,
           was dropped on 4 Oct 2026 (the owner's): no wording for it read
           right. */
        return {
            hardest: hardest ? hardest.room : null,
            /* Open mazes only (4 Oct 2026, the owner's): a closed maze can be
               marked completed, but it is not news about what they have
               been walking. Toughest counts it. */
            recent: rooms.filter(r => r.status !== "closed").slice(-3).reverse()
        };
    }

    /* Your own profile's figures for a Mazer Card (js/mazer-card.js), read
       when the colour is picked: the same numbers the window shows, from
       the same places (progressHtml). Throws without a profile to print,
       which the card's window shows as a jam. */
    function mazerCardData() {
        const d = ownData();
        if (!d) throw new Error("no profile");
        const f = progressFigures();
        const badges = earnedBadges(f, d);
        const featured = d.badge ? badges.find(b => b.key === d.badge) : null;
        /* Not a guessed Habbo (10 Oct 2026, the owner's; NOT VERIFIED in
           progressHtml): a card is printed and kept, so its avatar and
           motto wait until the Habbo is shown to be theirs, and the card is
           drawn as for a player with no Habbo linked. */
        const habbo = d.habboUnverified ? null : (d.habbo || null);
        const g = d.games || {};
        const game = s => (s && s.days ? { streak: s.streak, best: s.best, days: s.days } : null);
        return {
            name: d.name || "A Maze Rat",   // the card's own words for a nameless player (26 Oct 2026)
            motto: habbo && habbo.motto ? habbo.motto : "",
            featured: featured ? featured.name : "",
            since: pfSince(d.since),
            avatar: habbo && habbo.avatar ? outlineSrc(habbo.avatar, "body") : null,
            done: f.counted.done,
            total: f.counted.total,
            closed: f.closedDone.length,
            badges: badges.map(b => b.name),
            games: { guess: game(g.guess), odd: game(g.odd) },
            printed: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
        };
    }

    function placeText(p) {
        // No rank: off the boards (no nickname, 4 Oct 2026; player-profile.js).
        return p && p.rank ? `#${pfNum(p.rank)} of ${pfNum(p.of)}` : "Not ranked";
    }

    function gamesHtml(d, self) {
        const g = d.games || {};
        const row = (label, s) => `<tr>
            <th scope="row">${label}</th>
            <td>${s && s.days ? pfNum(s.streak) : "-"}</td>
            <td>${s && s.days ? pfNum(s.best) : "-"}</td>
            <td>${s ? pfNum(s.days) : "0"}</td>
            <td>${s && s.days ? placeText(s.place) : "-"}</td>
        </tr>`;
        const played = (g.guess && g.guess.days) || (g.odd && g.odd.days);
        return `<section class="progress-block">
            <h4 class="progress-head-sm">Daily games</h4>
            ${played ? `
                <div class="profile-games-wrap">
                    <table class="profile-games">
                        <thead><tr><th scope="col"><span class="visually-hidden">Game</span></th>
                            <th scope="col">Streak</th><th scope="col">Best</th><th scope="col">Days</th><th scope="col">Place</th></tr></thead>
                        <tbody>${row("Guess the Maze", g.guess)}${row("Odd One Out", g.odd)}</tbody>
                    </table>
                </div>
                ${d.combined ? `<p class="progress-note">Both together: <strong>${pfNum(d.combined.points)}</strong> points, ${placeText(d.combined)}.</p>` : ""}`
                : `<p class="progress-note">${self ? "Play a daily game to start a streak." : "Hasn't played the daily games yet."}</p>`}
            ${d.ff ? `<p class="progress-note">Fallin' Furni best run: <strong>${pfNum(d.ff.points)}</strong> points over ${pfNum(d.ff.levels)} ${d.ff.levels === 1 ? "level" : "levels"}, ${placeText(d.ff)}.</p>` : ""}
            ${d.pura ? `<p class="progress-note">Pura Panic best: <strong>${pfNum(d.pura.score)}</strong> points, level ${pfNum(d.pura.level)}, ${placeText(d.pura)}.</p>` : ""}
        </section>`;
    }

    /* The profile in three parts (4 Oct 2026): `face` (the Habbo) and
       `who` (name, badge, motto and the rest) for the header that stays put
       at the top of the screen, and `body` for everything that scrolls
       under it. */
    function progressHtml() {
        const me = window.Account && Account.current;
        const other = viewing;

        if (other && !other.data) {
            return {
                face: `<span class="profile-avatar is-blank" aria-hidden="true"></span>`,
                who: `<p class="progress-note profile-wait">${!other.failed ? "Loading…"
                    : other.habbo ? "That Habbo can't be shown just now. Try again in a moment."
                    : other.missing ? "That profile can't be shown. It may be hidden, or the player may have left."
                    : "That profile can't be shown just now. Try again in a moment."}</p>`,
                body: ""
            };
        }
        if (other && other.habbo) return habboOnlyHtml(other.data);

        const d = other ? other.data : ownData();
        const self = !other;
        const list = other ? (Array.isArray(d.walked) ? d.walked : []) : [...walkedIds];
        const f = other ? progressFigures(new Set(list), new Set()) : progressFigures();
        // The open mazes; closed ones completed are a tally apart (see CLOSED MAZES).
        const total = f.counted.total;
        const done = f.counted.done;
        const pct = total ? Math.round((done / total) * 100) : 0;
        const closedN = f.closedDone.length;
        const badgeDone = done;

        const badges = earnedBadges(f, d);
        /* What the Badges section lists (4 Oct 2026): on your own profile
           every badge there is, the ones not earned yet drawn dimmed, so
           the page itself says what there is to go for; on somebody else's,
           only what they have. Each opens a card saying what it means and
           how to get it (see BADGE CARDS). */
        const badgeList = self
            ? BADGES.filter(b => !b.off).map(b => ({ key: b.key, name: b.name, means: b.means, how: badgeHow(b, f), earned: badges.some(e => e.key === b.key) }))
            : badges.map(b => ({ ...b, earned: true }));
        const featured = d && d.badge ? badges.find(b => b.key === d.badge) : null;
        const next = self ? MILESTONES.find(m => badgeDone < m.at) : null;
        const hl = highlightsOf(list);

        // ---- who ----
        // Never the Discord name, even your own (5 Oct 2026, the bug scan):
        // the nickname, or what your profile is called without one.
        const name = d ? (d.name || "A Maze Rat") : me ? (me.nick || "A Maze Rat") : "Your archive";
        const habbo = d && d.habbo;
        /* The Habbo, never the Discord picture (the owner's call): a
           player without a linked Habbo gets the boards' blank face. */
        const faceSrc = habbo && habbo.avatar ? outlineSrc(habbo.avatar, "body-colour") : "";
        const face = faceSrc
            ? `<img class="profile-avatar" src="${escapeHtml(faceSrc)}" alt="" aria-hidden="true">`
            : `<span class="profile-avatar is-blank" aria-hidden="true"></span>`;
        /* THE HEADER IS THE AVATAR'S HEIGHT (4 Oct 2026, the owner's): three
           short rows beside the 56px figure — the name with Online after it,
           the motto, the featured badge, and "Rat since". Everything
           longer it used to carry goes to the top of the scrolling part
           (`notes`): "In the hotel as", the hidden-profile line, the
           OriginsBot line and the signed-out sign-in sentence. Edit Profile
           is under the search, where My profile sits on somebody else's. */
        const sinceLine = d && d.since
            ? `<p class="profile-line">Rat since ${escapeHtml(pfSince(d.since))}</p>` : "";

        const noteLines = [];
        if (habbo && habbo.name && habbo.name.toLowerCase() !== String(name).toLowerCase()) {
            noteLines.push(`In the hotel as <strong>${escapeHtml(habbo.name)}</strong>.`);
        }
        if (self && !me) {
            noteLines.push(`Kept in this browser. <button type="button" class="progress-signin" data-profile-act="signin">Sign in with Discord</button> to carry it with you and get a profile other players can find.`);
        } else if (self) {
            if (d && d.hidden) noteLines.push(`<span class="profile-hidden-note">Hidden: only you can see this.</span>`);
            if (d && !habbo && !d.habboLinked) noteLines.push("Link your Habbo through OriginsBot to show your avatar and motto here.");
            // A guessed Habbo (NOT VERIFIED below; 10 Oct 2026): where to verify it.
            if (d && habbo && d.habboUnverified) noteLines.push(`This Habbo was matched to your nickname. Verify it's yours in <button type="button" class="progress-signin" data-profile-act="edit">Edit profile</button>.`);
            // Kept off for a filter word (MOTTOS in netlify/functions/profiles.js; 5 Oct 2026).
            if (d && d.mottoHidden) noteLines.push("Your Habbo motto isn't shown: it has a word in it the site doesn't allow. An admin will take a look.");
        }
        const notes = noteLines.length
            ? `<div class="profile-notes">${noteLines.map(l => `<p class="progress-note">${l}</p>`).join("")}</div>` : "";

        /* NOT VERIFIED (10 Oct 2026, the owner's): a Habbo guessed from the
           nickname (netlify/functions/_habbo-guess.js) was drawn as a
           verified one is — outline, motto and the Online dot, nothing to
           tell them apart. Now it carries a "Not verified" tag, outlined as
           the screen's tags are and in its one colour
           (.profile-unverified-tag in style.css), and never the Online dot
           (profiles.js sends none for a guess either). The tag leads the
           MOTTO's line, not the name's: on the name's line it cut an
           ordinary name to "Ch…" in the 360px window, and the motto is the
           guessed Habbo's own, so it is the line the tag is about. */
        const unverified = !!(d && habbo && d.habboUnverified);
        const unverifiedTag = unverified
            ? `<span class="profile-unverified-tag" title="This Habbo matches their nickname, but it hasn't been shown to be theirs yet.">Not verified</span>` : "";
        const mottoText = habbo && habbo.motto ? `"${escapeHtml(habbo.motto)}"` : "";
        const who = `
                    <h3><span class="profile-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>${unverified ? "" : onlineMark(habbo)}</h3>
                    ${mottoText || unverified ? `<p class="profile-motto"${mottoText ? ` title="${escapeHtml(habbo.motto)}"` : ""}>${unverifiedTag}${mottoText}</p>` : ""}
                    ${featured ? `<p class="profile-featured-line"><span class="progress-badge profile-featured" title="${escapeHtml(featured.means)}"><span class="progress-badge-mark" aria-hidden="true"></span><span>${escapeHtml(featured.name)}</span></span></p>` : ""}
                    ${sinceLine}`;

        // ---- pets: up to three, theirs to add (js/profile-pets.js; 11 Dec 2026) ----
        const pets = d && window.ProfilePets ? ProfilePets.html(d.pets || [], self && !!me) : "";

        // ---- favourite maze ----
        const fav = d && d.favourite && list.includes(d.favourite) ? roomById(d.favourite) : null;
        let favourite = "";
        if (fav) {
            const n = normalize(fav, false);
            favourite = `<section class="progress-block">
                <h4 class="progress-head-sm">Favourite maze</h4>
                <button type="button" class="profile-fav" data-open-maze="${escapeHtml(fav.id)}">
                    ${n.thumb ? `<canvas class="profile-fav-img" width="${FAV_BOX}" height="${FAV_BOX}" data-fav-src="${escapeHtml(favThumbUrl(n.thumb))}" aria-hidden="true"></canvas>` : ""}
                    <span class="profile-fav-text">
                        <span class="profile-fav-name">${escapeHtml(fav.name || fav.id)}</span>
                        ${fav.creator ? `<span class="profile-fav-by">by ${escapeHtml(fav.creator)}</span>` : ""}
                        ${fav.difficulty ? `<span class="profile-fav-by">${escapeHtml(capitalise(prettyDifficulty(String(fav.difficulty).toLowerCase())))}</span>` : ""}
                    </span>
                </button>
            </section>`;
        } else if (self && me && done) {
            favourite = `<section class="progress-block">
                <h4 class="progress-head-sm">Favourite maze</h4>
                <p class="progress-note">None chosen yet. Pick one from your completed mazes in <button type="button" class="progress-signin" data-profile-act="edit">Edit profile</button>.</p>
            </section>`;
        }

        /* ---- by difficulty ----
           Ranked easy-to-hard rather than alphabetically, because that is
           the order the ratings mean. But the ranking only decides the
           ORDER — every difficulty actually present is listed, including
           any the ranking has not heard of, which then sort to the end.

           Written that way after the first cut hardcoded the list and
           silently dropped "very-hard": six mazes vanished from a
           breakdown whose totals were supposed to add up to the headline
           figure directly above it. A list that can quietly disagree with
           the number over it is worse than no list. */
        const RANK = [...DIFFICULTY_RANK, "unknown"];
        const rankOf = k => {
            const i = RANK.indexOf(k);
            return i === -1 ? RANK.length : i;
        };
        // The open mazes, as the big figure counts them.
        const diffRows = Object.keys(f.byDifficulty)
            .filter(k => f.byDifficulty[k].total)
            .sort((a, b) => rankOf(a) - rankOf(b) || (a < b ? -1 : 1))
            .map(k => {
                const { total: t, walked: w } = f.byDifficulty[k];
                const p = t ? Math.round((w / t) * 100) : 0;
                return `<li class="progress-diff">
                    <span class="progress-diff-name">${escapeHtml(prettyDifficulty(k))}</span>
                    <span class="progress-diff-bar"><span style="width:${p}%"></span></span>
                    <span class="progress-diff-n">${w}/${t}</span>
                </li>`;
            }).join("");

        // ---- highlights ----
        const hlRows = [];
        if (hl.hardest) {
            hlRows.push(`<div class="profile-hl"><dt>Toughest</dt><dd><button type="button" class="profile-link" data-open-maze="${escapeHtml(hl.hardest.id)}">${escapeHtml(hl.hardest.name || hl.hardest.id)}</button> <span class="profile-dim">${escapeHtml(capitalise(prettyDifficulty(String(hl.hardest.difficulty).toLowerCase())))}</span></dd></div>`);
        }
        if (hl.recent.length) {
            // Each comma kept with the name before it (20 Nov 2026, the scan: ", The Little Maze" wrapped alone).
            hlRows.push(`<div class="profile-hl"><dt>Latest</dt><dd>${hl.recent.map((r, i, all) =>
                `<span class="profile-keep"><button type="button" class="profile-link" data-open-maze="${escapeHtml(r.id)}">${escapeHtml(r.name || r.id)}</button>${i < all.length - 1 ? '<span class="profile-dim">,</span>' : ""}</span>`).join(" ")}</dd></div>`);
        }

        // ---- every completed maze, by name ----
        const completedRooms = list.map(roomById).filter(r => r && !isHallway(r) && !isImpossible(r))
            .sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id), "en", { sensitivity: "base" }));

        const savedList = f.savedShown.length
            ? `<ul class="progress-saved">${f.savedShown.map(({ room: r }) => mazeRow(r, closedTag(r))).join("")}</ul>`
            : `<p class="progress-note">Nothing to do yet. Open a maze and press <strong>To do</strong> to keep it here until you complete it.</p>`;

        /* Under the bar, the closed mazes completed, as a tally of their own
           (see CLOSED MAZES in progressFigures): the bar and By difficulty
           are the open mazes only. Closed ones count towards Toughest, not
           ("walkable", not "open", on the line itself: scan 18 Nov evening.
           Collab mazes count here but sit in their own tab, so "of 29 open
           mazes" disagreed with Explore the Archive's "28 Open mazes".)
           towards the badges or Latest; the Badges section says so. */
        const body = `
            ${notes}
            ${pets}
            ${favourite}

            <section class="progress-block">
                <div class="progress-bignum">
                    <strong>${done}</strong><span>of ${total} walkable mazes completed</span>
                </div>
                <div class="progress-bar"><span style="width:${pct}%"></span></div>
                ${closedN ? `<p class="progress-note">+ ${closedN} closed ${closedN === 1 ? "maze" : "mazes"} completed</p>` : ""}
                ${hlRows.length ? `<dl class="profile-hls">${hlRows.join("")}</dl>` : ""}
            </section>

            ${diffRows ? `<section class="progress-block">
                <h4 class="progress-head-sm">By difficulty</h4>
                <ul class="progress-diffs">${diffRows}</ul>
            </section>` : ""}

            <section class="progress-block">
                <h4 class="progress-head-sm">Badges${self
                    ? ` <span class="progress-count">${badges.length} of ${badgeList.length}</span>`
                    : badges.length ? ` <span class="progress-count">${badges.length}</span>` : ""}</h4>
                ${badgeList.length
                    /* Earned first, and the ones still to get in a list of
                       their own under them (4 Oct 2026, the owner's: one
                       list of both read as clutter). */
                    ? `${[badgeList.filter(b => b.earned), badgeList.filter(b => !b.earned)]
                        .filter(l => l.length)
                        .map(l => `<ul class="progress-badges">${l.map(b => `
                        <li><button type="button" class="progress-badge${b.earned ? "" : " is-locked"}" data-badge-key="${escapeHtml(b.key)}"
                                aria-controls="profile-badge-card" aria-pressed="false"
                                data-badge-name="${escapeHtml(b.name)}" data-badge-means="${escapeHtml(b.means)}"
                                data-badge-how="${escapeHtml(b.how)}" data-badge-earned="${b.earned ? "1" : ""}">
                            <span class="progress-badge-mark" aria-hidden="true"></span>
                            <span>${escapeHtml(b.name)}</span>
                        </button></li>`).join("")}</ul>`).join("")}
                        <div class="profile-badge-card" id="profile-badge-card" hidden></div>
                        <p class="progress-note profile-badge-hint">Select a badge to see what it means and how to get it. Marking Closed mazes as complete does not count towards badges.</p>`
                    : `<p class="progress-note">None yet.</p>`}
                ${next ? `<p class="progress-note">Next: <strong>${escapeHtml(next.name)}</strong> at ${next.at} completed, ${next.at - badgeDone} to go.</p>` : ""}
            </section>

            ${d ? gamesHtml(d, self) : ""}

            ${completedRooms.length ? `<section class="progress-block">
                <details class="profile-completed">
                    <summary class="progress-head-sm">Completed mazes <span class="progress-count">${completedRooms.length}</span></summary>
                    <ul class="progress-saved">${completedRooms.map(r => mazeRow(r, closedTag(r))).join("")}</ul>
                </details>
            </section>` : ""}

            ${self ? `<section class="progress-block">
                <h4 class="progress-head-sm">To do${f.savedShown.length ? ` <span class="progress-count">${f.savedShown.length}</span>` : ""}</h4>
                ${savedList}
            </section>` : ""}`;
        return { face, who, body };
    }

    /* A Habbo with no profile to show (see showHabbo): the header as a
       profile's — the Habbo, its name, Online, its motto — and under it one
       line, in the middle of the screen, saying why there is no more. */
    const NOT_JOINED_LINE = "Not yet joined";
    /* ONLINE, as a mark on the name's line, after it (4 Oct 2026, the
       owner's): a little square box, outlined as the console's tags are,
       with a muted green dot in it. It was an "Online" tag there, wider
       than the name column could spare once the search widened. Its label is drawn in the screen's own style (see
       .profile-online-mark in style.css), not the browser's tooltip, and
       shows on focus as well as on hover, so a keyboard or a tap finds it. */
    function onlineMark(habbo) {
        if (!habbo || !habbo.online) return "";
        return `<span class="profile-online-mark" tabindex="0" role="img" aria-label="Online in Habbo Origins" data-tip="Online in Habbo Origins"></span>`;
    }

    function habboOnlyHtml(d) {
        const habbo = d.habbo || {};
        const name = habbo.name || "Someone";
        const faceSrc = habbo.avatar ? outlineSrc(habbo.avatar, "body-colour") : "";
        const face = faceSrc
            ? `<img class="profile-avatar" src="${escapeHtml(faceSrc)}" alt="" aria-hidden="true">`
            : `<span class="profile-avatar is-blank" aria-hidden="true"></span>`;
        const inactive = d.status === "inactive";
        const statusLine = inactive
            ? (d.since ? `<p class="profile-line">Rat since ${escapeHtml(pfSince(d.since))}</p>` : "")
            : `<p class="profile-line">${NOT_JOINED_LINE}</p>`;
        const who = `
                    <h3><span class="profile-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>${onlineMark(habbo)}</h3>
                    ${habbo.motto ? `<p class="profile-motto" title="${escapeHtml(habbo.motto)}">"${escapeHtml(habbo.motto)}"</p>` : ""}
                    ${statusLine}`;
        const body = `<div class="profile-empty"><p>${inactive
            ? "This maze rat hasn't activated their profile yet!"
            : "This user hasn't joined Maze Rats yet!"}</p></div>`;
        return { face, who, body };
    }

    function renderProgress() {
        const body = document.getElementById("progress-body");
        if (!body) return;
        // The completed list stays open across a redraw if it was open.
        const wasOpen = !!body.querySelector(".profile-completed[open]");
        const parts = progressHtml();
        body.innerHTML = parts.body;
        drawFavThumbs(body);
        if (window.ProfilePets) {
            const shown = viewing ? viewing.data : ownData();
            // Signed out with the pets' picker open: there is no profile to add to.
            if (!viewing && !shown) ProfilePets.leave();
            ProfilePets.paint(body, (shown && shown.pets) || []);
        }
        const face = document.getElementById("profile-face");
        const who = document.getElementById("profile-who");
        if (face) face.innerHTML = parts.face;
        if (who) who.innerHTML = parts.who;
        const list = wasOpen && body.querySelector(".profile-completed");
        if (list) list.open = true;
        // A pinned badge's card stays up through the redraw, if it is still there.
        if (pinnedBadge && !badgeBtn(pinnedBadge)) pinnedBadge = null;
        settleBadgeCard();
        const title = document.getElementById("progress-title");
        // One title, whoever is showing (4 Oct 2026, the owner's).
        if (title) title.textContent = "Profiles";
        const back = document.getElementById("profile-back");
        if (back) back.hidden = !viewing;
        const edit = document.getElementById("profile-edit");
        if (edit) edit.hidden = !!viewing || !(window.Account && Account.current);
        /* MAZER CARDS (4 Oct 2026, the owner's; js/mazer-card.js): your own
           profile, signed in, as a picture to copy, under Edit Profile. A
           hidden profile prints all the same. */
        const mazer = document.getElementById("profile-mazer");
        if (mazer) mazer.hidden = !!viewing || !window.MazerCard || !ownData();
    }

    /* Shows a player's profile in the window: `pid` is their public id, and
       null (or your own id) is your own. The window scrolls back to the
       top for the new profile. */
    function showProfile(pid) {
        const me = window.Account && Account.current;
        const body = document.getElementById("progress-body");
        // A new profile starts with no badge card up, and no pet picked.
        pinnedBadge = null;
        if (window.ProfilePets) ProfilePets.leave();
        if (!pid || (me && me.publicId && me.publicId === pid)) {
            viewing = null;
            renderProgress();
            loadOwnProfile();
        } else {
            const v = { pid, data: null, failed: false };
            viewing = v;
            renderProgress();
            readProfile(`p=${encodeURIComponent(pid)}`)
                .then(data => { v.data = data; })
                // Hidden or gone is a 404; anything else is worth another go.
                .catch(e => { v.failed = true; v.missing = !!e && e.status === 404; })
                .finally(() => { if (viewing === v) renderProgress(); });
        }
        const scroller = document.getElementById("profile-screen-scroll");
        if (scroller) scroller.scrollTop = 0;
    }

    /* A Habbo the search found with no public profile here (4 Oct 2026, the
       owner's): its avatar and motto, and that its player has not joined or
       not activated their profile yet — see habboView in profiles.js. One
       whose player's profile IS public comes back as that profile's id. */
    function showHabbo(name, hotel) {
        pinnedBadge = null;
        if (window.ProfilePets) ProfilePets.leave();
        const v = { habbo: { name, hotel: hotel || "COM" }, data: null, failed: false };
        viewing = v;
        renderProgress();
        readProfile(`h=${encodeURIComponent(name)}&hotel=${encodeURIComponent(v.habbo.hotel)}`)
            .then(data => {
                if (viewing !== v) return;
                if (data && data.pid) { showProfile(data.pid); return; }
                v.data = data;
            })
            .catch(() => { v.failed = true; })
            .finally(() => { if (viewing === v) renderProgress(); });
        const scroller = document.getElementById("profile-screen-scroll");
        if (scroller) scroller.scrollTop = 0;
    }

    /* The window's clicks, bound once rather than on every drawing. */
    /* ---------- BADGE CARDS (4 Oct 2026) ----------

       What a badge means and how it is earned, on a card under the badges.
       Pointing at a badge, or tabbing to it, shows its card; selecting it
       keeps the card up (aria-pressed) until it is selected again or
       another one is, so a phone, with nothing to point with, gets it on a
       tap. One card under the row rather than one hanging off each badge:
       the screen clips anything that would hang over its edge, and a
       card in the flow never can. Survives the window being redrawn. */
    let pinnedBadge = null;

    function badgeBtn(key) {
        const body = document.getElementById("progress-body");
        return key && body ? body.querySelector(`[data-badge-key="${CSS.escape(key)}"]`) : null;
    }

    function showBadgeCard(btn) {
        const body = document.getElementById("progress-body");
        const card = body && body.querySelector("#profile-badge-card");
        if (!card) return;
        body.querySelectorAll("[data-badge-key]").forEach(b => {
            b.classList.toggle("is-showing", b === btn);
            b.setAttribute("aria-pressed", b.dataset.badgeKey === pinnedBadge ? "true" : "false");
        });
        const hint = body.querySelector(".profile-badge-hint");
        if (hint) hint.hidden = !!btn;
        if (!btn) {
            card.hidden = true;
            card.innerHTML = "";
            return;
        }
        const s = btn.dataset;
        card.innerHTML = `
            <p class="profile-badge-card-name">${escapeHtml(s.badgeName)}
                <span class="profile-badge-card-state">${s.badgeEarned ? "Earned" : "Not earned yet"}</span></p>
            <p class="profile-badge-card-means">${escapeHtml(s.badgeMeans)}</p>
            <p class="profile-badge-card-how">How to get it: ${escapeHtml(s.badgeHow)}</p>`;
        card.hidden = false;
    }

    // Back to the pinned badge's card, or none.
    const settleBadgeCard = () => showBadgeCard(badgeBtn(pinnedBadge));

    function onBadgePoint(e) {
        const btn = e.target.closest && e.target.closest("[data-badge-key]");
        if (btn) showBadgeCard(btn);
    }
    function onBadgeLeave(e) {
        const btn = e.target.closest && e.target.closest("[data-badge-key]");
        // Moving between a badge's own parts is not leaving it.
        if (!btn || (e.relatedTarget && btn.contains(e.relatedTarget))) return;
        settleBadgeCard();
    }

    function onProgressClick(e) {
        const badge = e.target.closest("[data-badge-key]");
        if (badge) {
            pinnedBadge = pinnedBadge === badge.dataset.badgeKey ? null : badge.dataset.badgeKey;
            showBadgeCard(pinnedBadge ? badge : null);
            return;
        }
        const pet = e.target.closest("[data-pet-act]");
        if (pet) { ProfilePets.press(pet.dataset.petAct); return; }
        const act = e.target.closest("[data-profile-act]");
        if (act) {
            if (act.dataset.profileAct === "signin" && window.Account) Account.signIn();
            /* Edit Profile is the console's Profile page. The console floats
               over this window (z-index 200 to 100), so this stays open
               beneath it and is drawn again when a choice is saved. */
            else if (act.dataset.profileAct === "edit" && window.MazeConsole) MazeConsole.open("profile");
            else if (act.dataset.profileAct === "mazer" && window.MazerCard) MazerCard.open(mazerCardData);
            return;
        }
        // A maze opens where every other maze opens.
        const btn = e.target.closest("[data-open-maze]");
        if (!btn) return;
        const room = roomById(btn.dataset.openMaze);
        if (!room) return;
        /* The maze opens OVER the profile, which stays where it is (4 Oct
           2026): the profile sits under every window (z-index 90 to their
           100; see .profile-console), so closing the maze finds it exactly
           as it was, scrolled where it was. openModal takes the pressed row
           as its opener, so focus goes back to it. It used to close the
           profile (and for a while to hide it and bring it back, which
           brought it back with the figures from before the maze). */
        openModal(normalize(room, false));
    }

    /* Where focus was when the window opened, handed back when it closes —
       the room modal has always done this (modalTriggerEl) and this window
       did not, so closing it dropped a keyboard user at the top of the
       document. Only recorded on a fresh open, so re-rendering an open
       window cannot overwrite the real opener with something inside it. */
    let progressTriggerEl = null;

    /* Where focus can usefully go back to, given what opened a window.

       Something still on the page and outside every window: itself. A row
       of the side menu (hidden and inert once the menu shuts), anything
       inside the maze window or this one (both about to be shut), a
       control that has since been removed, or nothing at all: the side
       menu's spine, which is always there and is where every one of these
       hand-offs began or could have. Without the fallback, each of those
       cases put focus on <body>, behind the overlays, at the top of the
       document. */
    function focusLanding(el) {
        const spine = document.getElementById("side-spine");
        if (!el || el === document.body || !document.body.contains(el) || typeof el.focus !== "function") return spine;
        if (el.closest && el.closest("#side-menu, #progress-overlay, .saved-note")) return spine;
        if (modalOverlay.contains(el)) return spine;
        return el;
    }

    /* Whether the window was opened by its own address (/profile, /profiles),
       which it keeps while open (see PROFILE_PATH below). */
    let profileAtAddress = false;
    function leaveProfileAddress() {
        if (!profileAtAddress) return;
        profileAtAddress = false;
        if (window.PageMeta) window.PageMeta.restore("profile-address");
        if (!/^\/profiles?\/?$/.test(location.pathname)) return;
        try {
            const url = new URL(location.href);
            url.pathname = "/home";
            url.searchParams.delete("p");
            history.replaceState(history.state, "", url.pathname + url.search + url.hash);
        } catch (e) { /* a sandboxed frame */ }
        // A view picked while the window was open (/timeline...) takes its address now.
        syncViewAddress({ replace: true });
    }

    /* `pid`: a player's public id, to open on their profile rather than
       your own (3 Oct 2026). */
    function openProgress(pid) {
        const overlay = document.getElementById("progress-overlay");
        if (!overlay) return;
        // Their own or somebody else's, never whose (the Warren's Activity).
        if (window.Track && typeof Track.event === "function") Track.event("profile-open", pid ? "other" : "self");
        /* The room modal goes first. Both overlays sat at z-index 100 and
           the modal comes later in the page, so opening this from the
           console's Profile while a maze was showing put Your Progress
           BEHIND it — open, holding focus, and invisible. This window
           floats above the modal now (4 Oct 2026), but the modal is still
           a modal: it keeps focus inside itself, so this window could be
           seen and not typed in. The row that opened the maze is the better
           place to hand focus back to later, so it is taken as this
           window's opener before the modal lets go of it (keepFocus stops
           the modal handing focus back itself, 300ms from now, on top of
           this). */
        let opener = null;
        if (modalOverlay.classList.contains("open") && !modalOverlay.classList.contains("closing")) {
            opener = modalTriggerEl;
            closeModal({ keepFocus: true, handOff: true });
        }
        if (!overlay.classList.contains("open")) progressTriggerEl = opener || document.activeElement;
        // Your own unless somebody else's was asked for; a fresh open never
        // lands on whoever was being looked at last time.
        showProfile(typeof pid === "string" ? pid : null);
        const wasOpen = overlay.classList.contains("open");
        overlay.classList.add("open");
        // No modal-open on <body>: the page behind stays usable, as it does
        // behind the console. Placed where it opens until it has been
        // dragged somewhere (see wireProgressDrag).
        if (!wasOpen && !progressDragged) placeProgressDefault();
        /* Dragged, it reopens where it was left — held inside the window
           as it is now (4 Oct 2026, the bug scan): a phone turned while it
           was shut reopened it off the edge, its handle out of reach. */
        else if (!wasOpen) clampProgress();
        // Without scrolling, as the maze window (see openModal).
        document.getElementById("progress-window").focus({ preventScroll: true });
    }

    /* The window, drawn again if it is showing. It was drawn once on open
       and never again, so ticks arriving from the account (syncWalked) or
       leaving with a sign-out (dropAccountTicks) changed every figure on
       the page except the ones in the window that exists to show them.
       Focus inside it is lost with the markup, so it goes back to the
       window itself rather than falling to <body> behind the overlay. */
    function refreshProgressIfOpen() {
        // An open side menu gives the same figures (18 Dec 2026, the bug scan).
        refreshSideMenu();
        const overlay = document.getElementById("progress-overlay");
        if (!overlay || !overlay.classList.contains("open")) return;
        const body = document.getElementById("progress-body");
        const who = document.getElementById("profile-who");
        const active = document.activeElement;
        const hadFocus = !!((body && body.contains(active)) || (who && who.contains(active)));
        /* The same control again after the redraw, found by what it is (4
           Oct 2026, the bug scan): every redraw — the profile's own read
           landing a second after it opens, a sign-in check — used to throw a
           keyboard user back to the top of the window. */
        let again = null;
        if (hadFocus && active.dataset) {
            const d = active.dataset;
            again = d.badgeKey ? `[data-badge-key="${CSS.escape(d.badgeKey)}"]`
                : d.openMaze ? `[data-open-maze="${CSS.escape(d.openMaze)}"]`
                : d.profileAct ? `[data-profile-act="${CSS.escape(d.profileAct)}"]`
                : d.petAct ? `[data-pet-act="${CSS.escape(d.petAct)}"]`
                : active.matches(".profile-completed > summary") ? ".profile-completed > summary" : null;
        }
        // Which of the matches it was (18 Nov 2026): one maze can be the
        // Favourite card, the Latest link and a Completed row at once, and
        // the first match threw focus up the window.
        const scope0 = document.getElementById("progress-window");
        const againIdx = again && scope0 ? Math.max(0, [...scope0.querySelectorAll(again)].indexOf(active)) : 0;
        renderProgress();
        if (hadFocus) {
            const scope = document.getElementById("progress-window");
            const target = again && scope ? (scope.querySelectorAll(again)[againIdx] || scope.querySelector(again)) : null;
            if (target) target.focus({ preventScroll: true });
            else if (scope) scope.focus({ preventScroll: true });
        }
    }

    /* opts.keepFocus: something is about to open in its place (a saved
       maze's row opens the room modal) and will take focus itself. */
    function closeProgressIfOpen() {
        const overlay = document.getElementById("progress-overlay");
        if (overlay && overlay.classList.contains("open")) closeProgress({ keepFocus: true });
    }

    function closeProgress(opts = {}) {
        const overlay = document.getElementById("progress-overlay");
        if (!overlay) return;
        overlay.classList.remove("open");
        viewing = null;
        if (window.ProfilePets) ProfilePets.leave();
        profileSearch.reset();
        leaveProfileAddress();
        const back = progressTriggerEl;
        progressTriggerEl = null;
        if (opts.keepFocus) return;
        // The side menu's own rows are hidden once the menu shuts, so a row
        // that opened this is no place to land — its spine is. So is an
        // opener that has gone, which used to leave focus on <body>: see
        // focusLanding.
        const landing = focusLanding(back);
        if (landing && typeof landing.focus === "function") landing.focus({ preventScroll: true });
    }

    if (window.ProfilePets) ProfilePets.connect({ own: ownData, redraw: refreshProgressIfOpen, reload: () => loadOwnProfile(true) });

    (function wireProgress() {
        const overlay = document.getElementById("progress-overlay");
        const close = document.getElementById("progress-close");
        /* Guards on its OWN markup and nothing else.

           This used to require #progress-tab to exist before it would wire
           anything, and that tab went when the three side tabs became one
           menu — so every way of closing the window (the X, the backdrop,
           Escape) silently stopped being bound, while the window itself
           still opened because the menu calls openProgress directly. The
           same mistake had already cost the daily game its deck; a setup
           function has no business depending on whoever happens to open
           it. */
        if (!overlay) return;
        // Wrapped, so the click is not read as closeProgress's options. No
        // backdrop to click any more: it floats, as the console does.
        if (close) close.addEventListener("click", () => closeProgress());
        const body = document.getElementById("progress-body");
        if (body) {
            body.addEventListener("click", onProgressClick);
            // The badges' cards: see BADGE CARDS.
            body.addEventListener("mouseover", onBadgePoint);
            body.addEventListener("focusin", onBadgePoint);
            body.addEventListener("mouseout", onBadgeLeave);
            body.addEventListener("focusout", onBadgeLeave);
        }
        // The header's Edit Profile and Sign in (4 Oct 2026).
        const who = document.getElementById("profile-who");
        if (who) who.addEventListener("click", onProgressClick);
        const edit = document.getElementById("profile-edit");
        if (edit) edit.addEventListener("click", onProgressClick);
        const mazer = document.getElementById("profile-mazer");
        if (mazer) mazer.addEventListener("click", onProgressClick);
        /* A Habbo that could not be drawn (Habbo's imaging down; see
           habbo-outline.js) becomes the blank face rather than a broken
           picture. Images do not bubble their errors, so on the capture
           phase, once for the whole window. */
        overlay.addEventListener("error", e => {
            const img = e.target;
            if (!img || img.tagName !== "IMG" || !img.matches(".profile-avatar, .profile-search-face")) return;
            const blank = document.createElement("span");
            blank.className = `${img.className} is-blank`;
            blank.setAttribute("aria-hidden", "true");
            img.replaceWith(blank);
        }, true);
        // My profile: from another player's profile back to your own.
        const back = document.getElementById("profile-back");
        if (back) back.addEventListener("click", () => {
            showProfile(null);
            const win = document.getElementById("progress-window");
            if (win) win.focus({ preventScroll: true });
        });
        // Escape through the shared rule — see registerEscapeLayer.
        registerEscapeLayer(
            () => overlay.classList.contains("open") ? [overlay] : [],
            () => closeProgress()
        );
    })();

    /* ---------- WHERE THE WINDOW SITS (4 Oct 2026) ----------

       A floating window, as the console is (js/console.js, whose drag this
       follows): it opens centred across the page, near the top, until it
       is dragged; from then on it stays where it was put, across closes,
       for the rest of the visit. Dragged by its yellow frame — never from
       the screen, a control, or the scrollbar — with pointer events and
       touch-action: none on the frame, so a finger drags it too. Kept on
       the screen as the window resizes. */
    let progressDragged = false;

    function placeProgressDefault() {
        const overlay = document.getElementById("progress-overlay");
        if (!overlay) return;
        const w = overlay.offsetWidth;
        const h = overlay.offsetHeight;
        const left = Math.max(0, Math.round((window.innerWidth - w) / 2));
        // A little under the header on a wide screen; as high as it fits on
        // a short one.
        const top = Math.max(0, Math.min(Math.round(window.innerHeight * 0.1), window.innerHeight - h));
        overlay.style.left = left + "px";
        overlay.style.top = top + "px";
    }

    function clampProgress() {
        const overlay = document.getElementById("progress-overlay");
        if (!overlay || !overlay.classList.contains("open")) return;
        const rect = overlay.getBoundingClientRect();
        const left = Math.min(Math.max(0, window.innerWidth - overlay.offsetWidth), Math.max(0, rect.left));
        const top = Math.min(Math.max(0, window.innerHeight - overlay.offsetHeight), Math.max(0, rect.top));
        overlay.style.left = left + "px";
        overlay.style.top = top + "px";
    }

    /* Back into view when the screen changes shape (10 Oct 2026). Clamping
       alone on a resize left the window where the clamp had shoved it: a
       phone turned to landscape and back kept it pressed against an edge,
       off centre, until it was closed and opened again. Now a window never
       dragged is centred again, as it was on open; a dragged one is held
       on screen where it was put, unless the change has left most of it
       off the screen, in which case it is centred too rather than parked
       against the edge it fell off. Run again a frame later on a turn:
       some phones report the old size in the event itself. */
    function keepProgressInView() {
        const overlay = document.getElementById("progress-overlay");
        if (!overlay || !overlay.classList.contains("open")) return;
        if (!progressDragged) { placeProgressDefault(); return; }
        const rect = overlay.getBoundingClientRect();
        const seenW = Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0);
        const seenH = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
        if (seenW < rect.width / 2 || seenH < Math.min(rect.height, window.innerHeight) / 2) placeProgressDefault();
        else clampProgress();
    }

    (function wireProgressDrag() {
        const overlay = document.getElementById("progress-overlay");
        const frame = document.getElementById("progress-window");
        if (!overlay || !frame) return;
        let pointer = null;
        let dx = 0;
        let dy = 0;

        frame.addEventListener("pointerdown", e => {
            if (e.pointerType === "mouse" && e.button !== 0) return;
            if (e.target.closest("button, input, textarea, select, a, .console-screen")) return;
            pointer = e.pointerId;
            progressDragged = true;
            frame.classList.add("is-dragging");
            const rect = overlay.getBoundingClientRect();
            dx = e.clientX - rect.left;
            dy = e.clientY - rect.top;
            document.body.style.userSelect = "none";
            if (frame.setPointerCapture) {
                try { frame.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }
            }
            e.preventDefault();
        });

        window.addEventListener("pointermove", e => {
            if (pointer === null || e.pointerId !== pointer) return;
            const left = Math.min(Math.max(0, window.innerWidth - overlay.offsetWidth), Math.max(0, e.clientX - dx));
            const top = Math.min(Math.max(0, window.innerHeight - overlay.offsetHeight), Math.max(0, e.clientY - dy));
            overlay.style.left = left + "px";
            overlay.style.top = top + "px";
        });

        const end = e => {
            if (pointer === null || (e && e.pointerId !== pointer)) return;
            pointer = null;
            frame.classList.remove("is-dragging");
            document.body.style.userSelect = "";
        };
        window.addEventListener("pointerup", end);
        // A cancelled pointer must not leave the window stuck to the finger.
        window.addEventListener("pointercancel", end);
        // See keepProgressInView (10 Oct 2026).
        window.addEventListener("resize", keepProgressInView);
        window.addEventListener("orientationchange", () => {
            keepProgressInView();
            requestAnimationFrame(keepProgressInView);
        });

        /* The screen itself never scrolls — only the part under the header
           does. But it clips (overflow: hidden), and a clipping box can
           still be scrolled by the browser bringing something into view:
           focus moving to a badge low down, or the search list's highlight,
           slid the whole screen up and the header off its top. Put straight
           back whenever that happens. */
        const screen = frame.querySelector(".console-screen");
        if (screen) screen.addEventListener("scroll", () => {
            if (screen.scrollTop || screen.scrollLeft) { screen.scrollTop = 0; screen.scrollLeft = 0; }
        });
    })();

    /* ---------- FINDING A PLAYER (3 Oct 2026) ----------

       The search field at the top right of the window. Typing two letters
       or more asks /profiles?q= (a quarter of a second after the typing
       stops, and only the latest answer is drawn), and the matches drop
       down under the field; picking one shows their profile in the window.

       A combobox as ARIA describes one: the field keeps focus, the arrow
       keys move a highlighted option (aria-activedescendant), Enter picks
       it, and Escape shuts the list first — it is registered as a layer of
       its own inside the window, so the shared rule closes it before the
       window. A click anywhere else shuts it too. */
    const profileSearch = (function wireProfileSearch() {
        const input = document.getElementById("profile-search-input");
        const list = document.getElementById("profile-search-results");
        const none = { reset() {} };
        if (!input || !list) return none;
        const box = input.closest(".profile-search") || input.parentNode;

        let timer = 0;
        let seq = 0;
        let results = [];
        let active = -1;

        function shut() {
            list.hidden = true;
            list.innerHTML = "";
            results = [];
            active = -1;
            input.setAttribute("aria-expanded", "false");
            input.removeAttribute("aria-activedescendant");
        }

        function say(text) {
            results = [];
            active = -1;
            input.removeAttribute("aria-activedescendant");
            list.innerHTML = `<li class="profile-search-msg" role="presentation">${escapeHtml(text)}</li>`;
            list.hidden = false;
            input.setAttribute("aria-expanded", "true");
        }

        /* A result's name: a player's, or a Habbo's (4 Oct 2026: the search
           finds any Habbo, joined or not). A Habbo says which hotel it is on
           — COM, ES or BR, since the same name on another hotel is somebody
           else — in a tag at the far end of the row, which the name gives
           way to. Not ".es": after a name that read as a web address. */
        function searchName(p) {
            const name = `<span class="profile-search-name">${escapeHtml(p.id ? p.name : p.habbo)}</span>`;
            return !p.id && p.hotel
                ? `${name}<span class="profile-search-hotel">${escapeHtml(String(p.hotel).toUpperCase())}</span>` : name;
        }

        function draw(q) {
            if (!results.length) { say(`No players or Habbos found for "${q}".`); return; }
            list.innerHTML = results.map((p, i) => `
                <li class="profile-search-opt${i === active ? " is-active" : ""}" id="profile-opt-${i}" role="option"
                    aria-selected="${i === active ? "true" : "false"}" data-i="${i}">
                    ${p.avatar && outlineSrc(p.avatar, "head-colour")
                        ? `<img class="profile-search-face" src="${escapeHtml(outlineSrc(p.avatar, "head-colour"))}" alt="" aria-hidden="true" loading="lazy">`
                        : `<span class="profile-search-face is-blank" aria-hidden="true"></span>`}
                    ${searchName(p)}
                </li>`).join("");
            list.hidden = false;
            input.setAttribute("aria-expanded", "true");
            if (active >= 0) input.setAttribute("aria-activedescendant", `profile-opt-${active}`);
            else input.removeAttribute("aria-activedescendant");
        }

        async function run(q) {
            const mine = ++seq;
            say("Searching…");
            try {
                const body = await readProfile(`q=${encodeURIComponent(q)}`);
                if (mine !== seq) return;
                results = Array.isArray(body.players) ? body.players : [];
                active = -1;
                draw(q);
            } catch (e) {
                if (mine !== seq) return;
                say("Search isn't working just now. Try again in a moment.");
            }
        }

        function pick(i) {
            const p = results[i];
            if (!p) return;
            seq++;
            clearTimeout(timer);
            input.value = "";
            shut();
            if (p.id) showProfile(p.id);
            else showHabbo(p.habbo, p.hotel);
            const win = document.getElementById("progress-window");
            if (win) win.focus({ preventScroll: true });
        }

        input.addEventListener("input", () => {
            clearTimeout(timer);
            const q = input.value.trim();
            if (q.length < 2) { seq++; shut(); return; }
            /* The last search's matches are no longer the answer (4 Oct 2026,
               the bug scan): Enter in the quarter-second before the new ask
               used to open the top match for what WAS typed. */
            seq++;
            say("Searching…");
            timer = setTimeout(() => run(q), 250);
        });

        input.addEventListener("keydown", e => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                if (!results.length) return;
                e.preventDefault();
                const step = e.key === "ArrowDown" ? 1 : -1;
                active = (active + step + results.length) % results.length;
                draw(input.value.trim());
                const el = document.getElementById(`profile-opt-${active}`);
                if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest" });
            } else if (e.key === "Enter") {
                e.preventDefault();
                if (results.length) pick(active >= 0 ? active : 0);
            }
        });

        // Pressing an option leaves focus in the field; the click picks it.
        list.addEventListener("mousedown", e => e.preventDefault());
        list.addEventListener("click", e => {
            const opt = e.target.closest("[data-i]");
            if (opt) pick(Number(opt.dataset.i));
        });

        document.addEventListener("click", e => {
            if (!list.hidden && !box.contains(e.target)) shut();
        }, true);

        registerEscapeLayer(() => (list.hidden ? [] : [list]), () => { shut(); input.focus({ preventScroll: true }); });

        return {
            // The window closing: an empty field and no list next time.
            reset() {
                seq++;
                clearTimeout(timer);
                input.value = "";
                shut();
            }
        };
    })();

    /* /profile — YOUR PROFILE'S ADDRESS (4 Oct 2026). The homepage with the
       window open (netlify.toml rewrites it here), and /profile?p=<public
       id> one player's. Opened by its address it keeps it while open (30 Nov
       2026, below); opened from the menu it has none of its own. */
    // /profiles too (4 Oct 2026, the owner's: the window is titled Profiles).
    const PROFILE_PATH = /^\/profiles?\/?$/;
    if (PROFILE_PATH.test(location.pathname)) {
        let pid = null;
        try { pid = new URLSearchParams(location.search).get("p"); } catch (e) { /* none */ }
        /* THE ADDRESS KEPT WHILE THE WINDOW IS OPEN (30 Nov 2026, the owner's
           pick in the scan), as /guess, /guides and the others keep theirs:
           the tab is titled Profiles and the bar still says /profile. Closing
           it puts the archive's back (leaveProfileAddress, in closeProgress).
           It used to go to /home at once, so the link in the bar was not the
           one that had been opened. */
        profileAtAddress = true;
        if (window.PageMeta) window.PageMeta.set("profile-address", "Profiles | Maze Rats", "https://mazerats.net" + location.pathname.replace(/\/+$/, ""));
        openProgress(pid && /^[A-Za-z0-9_-]{16}$/.test(pid) ? pid : null);
        /* Focused again once the page is shown (27 Oct 2026, the overnight
           scan). The gate in home.html's <head> keeps <html> hidden while it
           decides, and focus() on anything hidden does nothing, so the first
           Tab began at the top of the page behind the window. Not if the
           focus has gone somewhere since, or the window has shut. */
        if (!window.__mrRevealed) {
            document.addEventListener("mazerats:revealed", () => {
                const overlay = document.getElementById("progress-overlay");
                const win = document.getElementById("progress-window");
                const active = document.activeElement;
                if (!overlay || !win || !overlay.classList.contains("open")) return;
                if (active && active !== document.body && active !== document.documentElement) return;
                win.focus({ preventScroll: true });
            }, { once: true });
        }
    }
    /* Back onto the /profile entry after the window has shut (a maze opened
       from it stacked its own address on top): the archive's address, as
       closing it directly gives. */
    window.addEventListener("popstate", () => {
        const overlay = document.getElementById("progress-overlay");
        if (!PROFILE_PATH.test(location.pathname) || (overlay && overlay.classList.contains("open"))) return;
        try {
            const url = new URL(location.href);
            url.pathname = "/home";
            url.searchParams.delete("p");
            history.replaceState(history.state, "", url.pathname + url.search + url.hash);
        } catch (e) { /* a sandboxed frame */ }
    });

    /* PURA PANIC (6 Oct 2026): fetched the first time somebody opens it, as
       the daily games are (js/daily-loader.js) — the rules, then the game,
       which brings its own stylesheet. Nothing of it loads on an ordinary
       visit. /purapanic is the homepage with it open (netlify.toml; the old
       /pura is sent there), and the Games menu always offers it, saying
       "Maintenance" while the Warren has it shut (puraState below). */
    let puraLoading = null;
    function loadPuraScript(src) {
        return new Promise((resolve, reject) => {
            const tag = document.createElement("script");
            tag.src = src;
            tag.async = true;
            tag.onload = resolve;
            tag.onerror = () => reject(new Error("could not load " + src));
            document.head.appendChild(tag);
        });
    }
    window.openPuraPanic = function () {
        if (window.PuraPanic) { window.PuraPanic.open(); return; }
        if (!puraLoading) {
            puraLoading = loadPuraScript("js/pura-engine.js?v=16")
                // The soundtrack is a nicety: a failed load plays on in silence.
                .then(() => loadPuraScript("js/pura-music.js?v=7").catch(() => {}))
                .then(() => loadPuraScript("js/pura-panic.js?v=60"))
                // A failed load forgets itself, so the next press asks again.
                .catch(err => { puraLoading = null; throw err; });
        }
        puraLoading.then(() => { if (window.PuraPanic) window.PuraPanic.open(); })
            // Said to the visitor too, as Fallin' Furni's is (27 Oct 2026; tellNotLoaded below).
            .catch(e => {
                console.warn("Pura Panic could not be loaded", e);
                tellNotLoaded("Pura Panic", "Pura Panic");
            });
    };
    // The address stays /purapanic while the window is open, as /guess does;
    // closing it puts the archive's back (js/pura-panic.js).
    if (/^\/(pura|purapanic)\/?$/.test(location.pathname)) {
        window.openPuraPanic();
    }

    /* FALLIN' FURNI (25 Oct 2026): a console window, its game page in a
       frame (js/ff-window.js, which brings its own stylesheet). Only that
       small file is fetched when it opens; the game's page loads inside it,
       behind its own loading bar. A phone gets the same window, filling
       its screen (28 Oct 2026, the owner's: it went to the game's own page
       before, and should open "as seamless as it does on desktop"; see ON
       A PHONE in js/ff-window.js). */
    let ffLoading = null;
    /* COUNTED (26 Oct 2026, the bug scan): the window opening, as Pura
       Panic's does, labelled with how it was reached — "menu", "link" (a
       What's New link) or "route" (arriving at /fallinfurni). Only the
       Games-menu row's own "menu" event counted it before, so a window
       opened from a link or the address was never seen. js/track.js loads
       after this file, so an open on arrival is counted once the page's
       scripts have all run. */
    function countOpen(name, how) {
        const send = () => { if (window.Track && typeof window.Track.event === "function") window.Track.event(name, how); };
        if (window.Track || document.readyState !== "loading") send();
        else document.addEventListener("DOMContentLoaded", send, { once: true });
    }
    /* A window whose script would not load says so (26 Oct 2026, the bug
       scan): it only went to the console, and the Games row did nothing. */
    function tellNotLoaded(title, what) {
        if (window.Account && typeof Account.notice === "function") {
            Account.notice({ title, html: `<p class="notice-lines">${what} couldn't be loaded just now. Check your connection and try again.</p>` });
        }
    }
    /* THE PRESS THAT OPENS IT STARTS ITS SOUND, ON A PHONE (28 Oct 2026, the
       owner's: the music did not play by itself on his phone). A phone's
       browser lets sound start only inside a press on the page that makes
       it, and the game's sound is made in its frame, which had not been
       pressed: the title's tune waited for a tap on the game. So the press
       on the Games row makes the game's audio here, there and then — made,
       started, and a moment of silence played through it, which is what
       an iPhone needs to call it started — and the game in the frame plays
       through this one (setup in js/ff-audio.js) instead of making its own.
       The window closes it (close in js/ff-window.js). A finger only: a
       desk's browser already lets the frame play on the homepage's click. */
    function primeFFAudio() {
        try {
            if (!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches)) return;
            const old = window.FFAudioCtx;
            if (old && old.state !== "closed") { if (old.state !== "running") old.resume().catch(() => {}); return; }
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            // Silent when the ring/silent switch is (see setup in js/ff-audio.js).
            if (navigator.audioSession) navigator.audioSession.type = "ambient";
            const ctx = new AC();
            const hush = ctx.createBuffer(1, 1, ctx.sampleRate);
            const src = ctx.createBufferSource();
            src.buffer = hush;
            src.connect(ctx.destination);
            src.start(0);
            if (ctx.state !== "running") ctx.resume().catch(() => {});
            window.FFAudioCtx = ctx;
        } catch (e) { /* the game makes its own, and waits for a tap, as before */ }
    }
    window.openFallinFurni = function (replace, how) {
        if (how !== "route") primeFFAudio();
        if (!(window.FFWindow && window.FFWindow.isOpen)) countOpen("ff-open", how || "other");
        if (window.FFWindow) { window.FFWindow.open(); return; }
        if (!ffLoading) {
            ffLoading = loadPuraScript("js/ff-window.js?v=6")
                .catch(err => { ffLoading = null; throw err; });
        }
        ffLoading.then(() => { if (window.FFWindow) window.FFWindow.open(); })
            .catch(e => {
                console.warn("Fallin' Furni could not be loaded", e);
                tellNotLoaded("Fallin' Furni", "Fallin' Furni");
            });
    };
    // /fallinfurni is the homepage with the game open (netlify.toml).
    if (/^\/fallinfurni\/?$/.test(location.pathname)) {
        window.openFallinFurni(true, "route");
    }

    /* HABBO PETS (11 Dec 2026, the owner's): every dog, cat and croc, in a
       window of its own (js/habbopets-window.js), fetched when it is first
       wanted. /habbopets is the homepage with it open; the quiet way in is
       the link in the footer (js/site.js). */
    let petsLoading = null;
    window.openHabboPets = function (opts) {
        if (!petsLoading) {
            petsLoading = loadPuraScript("js/habbopets-window.js?v=3")
                .catch(err => { petsLoading = null; throw err; });
        }
        petsLoading.then(() => window.HabboPetsWindow.open(opts))
            .catch(e => {
                console.warn("Habbo Pets could not be loaded", e);
                tellNotLoaded("Habbo Pets", "Habbo Pets");
            });
    };
    if (/^\/habbopets\/?$/.test(location.pathname)) window.openHabboPets({ fromAddress: true });

    /* THE YEAR IN REVIEW (18 Dec 2026, the owner's): the light show in
       js/xmas-popup.js, by its menu row and at /review2026,
       The row is Shown, Admins only or Hidden in the Warren's menu card and
       nothing else decides it, no date (the owner's: "i'll just toggle it when
       ready"); the address works for anybody who has it (the owner's, to share
       it with people first). The row starts it at once, so the music
       is begun here, inside the press itself: Safari would not let it play once
       the script had been fetched. The address opens its window, whose button
       is the press. */
    let reviewLoading = null;
    function loadYearReview() {
        if (window.XmasPopup) return Promise.resolve();
        if (!reviewLoading) {
            reviewLoading = new Promise((resolve, reject) => {
                const link = document.createElement("link");
                link.rel = "stylesheet"; link.href = "/css/xmas-popup.css?v=9";
                link.onload = resolve; link.onerror = () => reject(new Error("could not load the year in review's styles"));
                document.head.appendChild(link);
            }).then(() => loadPuraScript("/js/festive.js?v=7")).then(() => loadPuraScript("/js/xmas-popup.js?v=22")).catch(err => { reviewLoading = null; throw err; });
        }
        return reviewLoading;
    }
    const reviewNotLoaded = e => { console.warn("The Year in Review could not be loaded", e); tellNotLoaded("Year in Review", "The Year in Review"); };
    window.openYearReview = function () {
        // Its Opus copy where AAC can't be played (js/xmas-popup.js, NO_AAC).
        const probe = document.createElement("audio"), noAac = !probe.canPlayType('audio/mp4; codecs="mp4a.40.2"') && !!probe.canPlayType('audio/ogg; codecs="opus"');
        const song = new Audio("/assets/sounds/year-in-review." + (noAac ? "ogg" : "m4a") + "?v=2");
        song.volume = 0;
        const Air = window.AudioContext || window.webkitAudioContext;
        let air = null;      // for the fireworks' own sounds, begun here for the same reason
        try { air = Air ? new Air() : null; } catch (e) { /* none to be had */ }
        const p = song.play();
        if (p) p.then(() => { if (!song.wanted) song.pause(); }, () => {});
        loadYearReview().then(() => window.XmasPopup.review({ song, air })).catch(e => { song.pause(); if (air) air.close(); reviewNotLoaded(e); });
    };
    if (/^\/review2026\/?$/.test(location.pathname)) {
        loadYearReview().then(() => window.XmasPopup.arrive()).catch(reviewNotLoaded);
    }
    document.addEventListener("click", e => {
        const a = e.target.closest && e.target.closest('.site-footer a[href="/habbopets"]');
        // A new tab or window, if that is what was asked for.
        if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        window.openHabboPets();
    });

    /* RAT RACE (11 Oct 2026): loaded the first time it is opened, as Pura
       Panic is; /ratrace is the homepage with it open (netlify.toml), and the
       Games menu offers it, saying "Maintenance" while the Warren has it shut
       (ratState below). /home?ratrace still opens it on the dev server. */
    let ratLoading = null;
    window.openRatRace = function () {
        if (window.RatRace) { window.RatRace.open(); return; }
        if (!ratLoading) {
            // The art, the lettering and the maps, then the game (12 Oct 2026: the platform game);
            // the other zones' art and drawing (js/rat-race-zones.js) with them (13 Oct 2026).
            ratLoading = loadPuraScript("js/rat-race-music.js?v=32").catch(() => {})
                .then(() => Promise.all(["js/rat-race-art.js?v=18", "js/rat-race-font.js?v=4", "js/rat-race-levels.js?v=20", "js/rat-race-zones.js?v=24"].map(loadPuraScript)))
                .then(() => loadPuraScript("js/rat-race.js?v=103"))
                .catch(err => { ratLoading = null; throw err; });
        }
        ratLoading.then(() => { if (window.RatRace) window.RatRace.open(); })
            // Said to the visitor too, as Fallin' Furni's is (27 Oct 2026).
            .catch(e => {
                console.warn("Scout's Trail could not be loaded", e);
                tellNotLoaded("Scout's Trail", "Scout's Trail");
            });
    };
    /* AN ADMIN, CHECKED (26 Oct 2026, the bug scan). A Warren token merely
       sitting in this browser is a hint, not an admin: on a shared computer
       an expired one showed everybody the hidden Scout's Trail. This asks
       the server once a tab (POST auth "verify", as js/rat-race.js does)
       and keeps the answer in the same sessionStorage flag js/skin-wear.js
       keeps for its preview — { tail, at }, the token's last 12 characters
       — so either one's check serves the other. Good for an admin session's
       48 hours; a refusal clears it. Nothing is asked without a token. */
    const ADMIN_VERIFIED_KEY = "mazerats_skin_preview_verified";
    const ADMIN_SESSION_MS = 48 * 60 * 60 * 1000;
    /* ASKED AGAIN AFTER TEN MINUTES (27 Oct 2026, the overnight scan). The
       flag's `at` is when it was checked, not when the session began, so
       trusted for 48 hours from there it could outlive the token by most
       of a day, and a shared computer showed the hidden row long after.
       Past ten minutes it still counts (an admin's menu does not blink),
       but the server is asked again behind it, and a refusal clears it. */
    const ADMIN_RECHECK_MS = 10 * 60 * 1000;
    let adminCheck = null;
    function adminToken() { try { return localStorage.getItem("mazerats_admin_token") || ""; } catch (e) { return ""; } }
    // How long ago this token was last vouched for; Infinity for never (or another token).
    function adminFlagAge() {
        const token = adminToken();
        if (!token) return Infinity;
        try {
            const v = JSON.parse(sessionStorage.getItem(ADMIN_VERIFIED_KEY) || "null");
            return v && v.tail === token.slice(-12) && Number.isFinite(v.at) ? Math.max(0, Date.now() - v.at) : Infinity;
        } catch (e) { return Infinity; }
    }
    function adminVerifiedNow() {
        const age = adminFlagAge();
        if (!(age < ADMIN_SESSION_MS)) return false;
        if (age >= ADMIN_RECHECK_MS) adminVerified();
        return true;
    }
    function adminVerified() {
        if (adminFlagAge() < ADMIN_RECHECK_MS) return Promise.resolve(true);
        const token = adminToken();
        if (!token || typeof Api === "undefined" || typeof Api.verifySession !== "function") return Promise.resolve(false);
        if (!adminCheck) {
            const tail = token.slice(-12);
            adminCheck = Api.verifySession(token).then(who => {
                adminCheck = null;   // settled: the next stale flag asks afresh
                const ok = Boolean(who && who.username);
                try {
                    if (ok) sessionStorage.setItem(ADMIN_VERIFIED_KEY, JSON.stringify({ tail, at: Date.now() }));
                    else sessionStorage.removeItem(ADMIN_VERIFIED_KEY);
                } catch (e) { /* private mode: asked again next time */ }
                // Once this has settled: the rows only an admin has, in a menu already open (18 Dec 2026).
                setTimeout(() => refreshSideMenu(), 0);
                return ok;
            // A blip: the flag as it stands (good for its 48 hours), asked again next time.
            }, () => { adminCheck = null; return adminFlagAge() < ADMIN_SESSION_MS; });
        }
        return adminCheck;
    }

    /* SCOUT'S TRAIL BY ITS ADDRESS, OR A LINK TO IT (26 Oct 2026, the bug
       scan). /scout (and /ratrace, /ariadne, which netlify.toml sends there)
       and What's New links used to open the window and fetch ~1.8MB of game
       for anybody, only for the game to say it was being worked on. Now
       the settings are read first: live or in maintenance, it opens;
       hidden, only for an admin the server has vouched for, and anybody
       else stays on the archive, the address quietly put back to /home. The Games-menu row
       keeps calling openRatRace itself: it is only offered while the game
       is live or in maintenance, or hidden to a checked admin. */
    const SCOUT_PATH = /^\/(scout|ariadne|ratrace)\/?$/;
    function openRatRaceIfShown() {
        const settings = (typeof Api !== "undefined" && typeof Api.getSiteSettings === "function")
            ? Api.getSiteSettings().catch(() => null) : Promise.resolve(null);
        return settings
            /* In maintenance too (27 Oct 2026, the owner's): the window says it
               is being worked on, as the Games-menu row's press does, rather
               than the address quietly going back to /home. A real answer
               only, as ratState's: the fallback has no ratRaceState. */
            .then(s => (s && (s.ratRaceState === "live" || (!s.fromCache && s.ratRaceState === "maintenance"))) || adminVerified())
            .then(ok => {
                if (ok) { window.openRatRace(); return; }
                if (SCOUT_PATH.test(location.pathname)) {
                    try { history.replaceState(history.state, "", "/home" + location.search + location.hash); } catch (e) { /* stays */ }
                }
            });
    }
    /* The Hallway's address (6 Nov 2026): the checks are its own, so an admin always gets in. */
    window.hallwayAdminCheck = () => adminVerified();
    // (15 Oct 2026: Scout's Trail, at /scout; /ariadne and /ratrace are sent there by netlify.toml)
    if (SCOUT_PATH.test(location.pathname) || (location.hostname === "localhost" && /[?&](scout|ariadne|ratrace)\b/.test(location.search))) {
        openRatRaceIfShown();
    }

    /* A What's New link to a page of this site, opened where it can be
       without loading the page again (4 Oct 2026): the windows that live on
       this page, and the mazes and events in it. Returns whether it did;
       anything else is left to an ordinary visit, in the same tab. */
    function openSiteLinkInPlace(link) {
        let u;
        try { u = new URL(link, location.origin); } catch (e) { return false; }
        if (u.origin !== location.origin) return false;
        const path = u.pathname.replace(/\/+$/, "") || "/";
        if (PROFILE_PATH.test(path)) {
            const pid = u.searchParams.get("p");
            openProgress(pid && /^[A-Za-z0-9_-]{16}$/.test(pid) ? pid : null);
            return true;
        }
        // A malformed %-escape is left to an ordinary visit, not a throw.
        const decode = v => { try { return decodeURIComponent(v); } catch (e) { return null; } };
        let m;
        if ((m = /^\/guides(?:\/([^/]+))?$/.exec(path)) && window.Guides) {
            if (m[1] && decode(m[1]) === null) return false;
            Guides.open(m[1] ? decode(m[1]) : (u.searchParams.get("g") || null));
            return true;
        }
        // An article, or the Articles list (2 Nov 2026).
        if ((m = /^\/(?:article\/([^/]+)|articles)$/.exec(path)) && window.Articles) {
            if (m[1] && decode(m[1]) === null) return false;
            Articles.open(m[1] ? decode(m[1]) : null);
            return true;
        }
        if (path === "/glyphs" && window.Glyphs) { Glyphs.open(); return true; }
        // A link to one pet (/habbopets#cat/...) is left to an ordinary visit.
        if (path === "/habbopets" && !u.hash) { window.openHabboPets(); return true; }
        if (path === "/review2026") { window.openYearReview(); return true; }
        if (path === "/guess" && typeof window.openGuessGame === "function") { window.openGuessGame(); return true; }
        if (path === "/odd" && typeof window.openOddOneOut === "function") { window.openOddOneOut(); return true; }
        if (path === "/pura" || path === "/purapanic") { window.openPuraPanic(); return true; }
        // Only once the settings say it is live, or for a checked admin (26 Oct 2026; see openRatRaceIfShown).
        if (path === "/scout" || path === "/ariadne" || path === "/ratrace") { openRatRaceIfShown(); return true; }
        // Its window too (26 Oct 2026); not the editor, /fallinfurni?edit=1, which is a page.
        if (path === "/fallinfurni" && !u.search) { window.openFallinFurni(false, "link"); return true; }
        if ((m =/^\/(maze|event)\/([^/]+)$/.exec(path))) {
            const key = decode(m[2]);
            const record = key === null ? null : findRecord(m[1], key);
            if (record) { openRecord(m[1], record, {}); return true; }
        }
        // The archive itself, as it is: already here. "/" is the landing
        // page, and /home with a search wants the page loaded with it. So
        // does /home with a #hash (5 Oct 2026, the bug scan): an old-style
        // /home#maze-<id> link counted as "already here" and did nothing;
        // given to the browser, the hashchange opens it.
        return path === "/home" && !u.search && !u.hash;
    }

    /* The Hallway's arcade cabinets open the games through this, over the Hallway (8 Nov 2026) */
    window.openSiteLinkInPlace = openSiteLinkInPlace;

    /* Pulls the account's ticks down as soon as we know who is signed in,
       and again if they sign in or out during the visit. onChange fires on
       every answer including "nobody", which now takes the account's
       ticks back off this browser (see dropAccountTicks) unless the
       answer was only a failed request (Account.unsure). */
    if (window.Account) {
        Account.onChange(me => {
            if (me) onAccountAnswer(me);
            else if (!Account.unsure) onAccountAnswer(null);
            // Whose day the daily games' lines tell (18 Dec 2026, the bug scan).
            refreshOpeningGames();
            // The window's header names who is signed in (or offers the
            // sign-in), so a change of answer redraws it even when no tick
            // moved — see refreshProgressIfOpen.
            refreshProgressIfOpen();
            // The maze window's Favourite is somebody else's now, or nobody's.
            repaintFavToggles();
            // And the window's profile half is too: read again for whoever it is.
            const overlay = document.getElementById("progress-overlay");
            if (overlay && overlay.classList.contains("open") && !viewing) loadOwnProfile(true);
            /* Your own profile, opened by its public id before this answer
               came (a /profile?p= link on page load), was drawn as a
               stranger's; it becomes yours now (4 Oct 2026, the bug scan). */
            else if (overlay && overlay.classList.contains("open") && viewing && viewing.pid && me && me.publicId === viewing.pid) showProfile(null);
        });
        if (Account.onStored) Account.onStored(confirmTicks);
        Account.ready();
    }

    /* ---------- Missing Pieces ----------

       Records that stop short: a maze nobody screenshotted the finish of, an
       event with no photos, a builder never written down. js/dead-ends.js
       lists what a record can be missing (the "dead ends" name in the code is
       the feature's first draft; people see "Missing Pieces"). This is the
       archive's half: the INCOMPLETE tab on a maze's window, and the data the
       console's Missing Pieces list and Add Maze Info form read (see
       js/console-info.js, and window.MissingPieces below).

       Every missing piece here was MARKED BY HAND in /warren. Nothing is
       inferred from the record — the page used to guess, and a maze whose
       entrance is simply its room 1 was advertised as missing an entrance
       shot. A record with no flag is complete as far as this page is
       concerned.

       The flags are one small cached read, fetched when the archive loads so
       a maze's window can show its tab the moment it opens. If it fails, the
       page shows nothing as missing, which is the safe way to be wrong. */
    const DEAD_ENDS_URL = "/.netlify/functions/dead-ends";
    const deadEnds = { flags: new Map(), trail: new Map(), loaded: false };
    let deadEndsReq = null;
    const deadEndsListeners = [];

    function loadDeadEnds() {
        if (deadEndsReq) return deadEndsReq;
        /* On a 10s leash, as the public reads in js/api.js are (30 Sept
           2026). A request that merely hung never settled, so deadEndsReq
           stayed set and Missing Pieces said "Loading…" for as long as the
           tab was open; the abort lands in the catch below like any other
           failure, and the next ask starts afresh. */
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const leash = controller ? setTimeout(() => controller.abort(), 10000) : null;
        deadEndsReq = fetch(DEAD_ENDS_URL, { headers: { Accept: "application/json" }, signal: controller ? controller.signal : undefined })
            .then(res => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
            .then(data => {
                deadEnds.flags = new Map((data.flags || []).map(f => [`${f.type}:${f.id}`, f]));
                deadEnds.trail = new Map((data.trail || []).map(t => [`${t.type}:${t.id}`, t.leads]));
                deadEnds.loaded = true;
                if (modalItem && modalOverlay.classList.contains("open")) renderModalDeadEnd(modalItem);
                // The opening view's Missing Pieces line, which waited on these (30 Oct 2026).
                if (showOpening && !query.trim()) renderInPlace();
                refreshSideMenu();
                deadEndsListeners.forEach(fn => { try { fn(); } catch (e) { /* a listener's own problem */ } });
            })
            .catch(() => { deadEndsReq = null; })
            .finally(() => clearTimeout(leash));
        return deadEndsReq;
    }

    function deadEndKey(n) { return `${n.isEvent ? "event" : "maze"}:${n.id}`; }

    // What one normalized record is missing: the pieces an admin marked.
    function gapsOfItem(n) {
        if (typeof DeadEnds === "undefined" || !n || !n.id) return [];
        return DeadEnds.gapsOf(n.isEvent ? "event" : "maze", deadEnds.flags.get(deadEndKey(n)) || null);
    }

    // Every marked record, longest on the list first so the oldest asks do
    // not sink under new ones.
    function deadEndItems() {
        const all = [
            ...ROOMS.map(r => normalize(r, false)),
            ...EVENTS.map(e => normalize(e, true))
        ];
        return all
            .map(n => ({ n, gaps: gapsOfItem(n), flag: deadEnds.flags.get(deadEndKey(n)) || null }))
            .filter(e => e.gaps.length)
            .sort((a, b) => String(a.flag.markedAt || "").localeCompare(String(b.flag.markedAt || ""))
                || compareNames(a.n.name, b.n.name));
    }

    function trailLine(n) {
        const waiting = deadEnds.trail.get(deadEndKey(n)) || 0;
        return waiting
            ? `<p class="incomplete-trail">Someone is on the trail: ${waiting} ${waiting === 1 ? "lead" : "leads"} waiting to be read.</p>`
            : "";
    }

    /* What the console reads. The console is its own file and does not
       share this one's scope, so the archive's records and the flags are
       handed over through this, as plain data: every record anyone could add
       information to, and which of them are marked as missing something. */
    // One shared wait for the archive, rather than a fresh 200ms poll per
    // caller: the console asks every time a page of it is drawn.
    let archiveWait = null;
    /* Settles on a failed load too, not only a good one. It used to wait for
       dataLoaded alone, and the .catch at the foot of this file never sets
       that — so when the archive request blew up, the console and the Add
       Maze Info form sat on "loading" forever, polling every 200ms for a
       flag that was never coming. Callers already check archiveLoaded() /
       loaded() afterwards, which is what tells them the two outcomes apart. */
    function archiveReady() {
        if (dataLoaded || loadFailed) return Promise.resolve();
        if (!archiveWait) {
            archiveWait = new Promise(resolve => {
                const t = setInterval(() => { if (dataLoaded || loadFailed) { clearInterval(t); resolve(); } }, 200);
            });
        }
        return archiveWait;
    }

    window.MissingPieces = {
        /* Resolves once the archive is in and the flags have been ASKED for,
           whether or not that ask worked: loadDeadEnds swallows its own
           failure. So a caller checks loaded() afterwards; calling ready()
           again straight away on a false loaded() is what made the Missing
           Pieces page hammer a dead endpoint forever. */
        ready() {
            return Promise.all([archiveReady(), loadDeadEnds()]);
        },
        loaded: () => dataLoaded && deadEnds.loaded,
        /* The archive alone, for the Add Maze Info form's record list, which
           needs no flags. It used to wait on loaded() above, so a failed
           dead-ends read left the form with no mazes to choose from. */
        archiveReady,
        archiveLoaded: () => dataLoaded,
        // Every maze and event, by name, for the form's "which one" list.
        records() {
            return [
                ...ROOMS.map(r => ({ type: "maze", id: r.id, name: r.name || r.id })),
                ...EVENTS.map(e => ({ type: "event", id: e.id, name: e.title || e.id }))
            ].filter(r => r.id).sort((a, b) => compareNames(a.name, b.name));
        },
        // The marked ones, with what each is missing and the admin's note.
        missing() {
            return deadEndItems().map(e => ({
                type: e.n.isEvent ? "event" : "maze",
                id: e.n.id,
                name: e.n.name,
                pieces: e.gaps,
                note: (e.flag && e.flag.note) || "",
                waiting: deadEnds.trail.get(deadEndKey(e.n)) || 0
            }));
        },
        gapsOf(type, id) {
            return typeof DeadEnds === "undefined" ? [] : DeadEnds.gapsOf(type, deadEnds.flags.get(`${type}:${id}`) || null);
        },
        // A lead was just sent: count it at once rather than waiting for the
        // edge-cached list to catch up, so the sender sees it land.
        noteLead(type, id) {
            const k = `${type}:${id}`;
            deadEnds.trail.set(k, (deadEnds.trail.get(k) || 0) + 1);
            if (modalItem && modalOverlay.classList.contains("open")) renderModalDeadEnd(modalItem);
        },
        // Open a record's window from the console's list.
        openRecord(type, id) {
            const raw = type === "event" ? EVENTS.find(e => e.id === id) : ROOMS.find(r => r.id === id);
            // Through openRecord (5 Oct 2026, the bug scan), so the archive
            // moves to the tab the record is in, as every other way in does.
            if (raw) openRecord(type === "event" ? "event" : "maze", raw, {});
        },
        onChange(fn) { if (typeof fn === "function") deadEndsListeners.push(fn); }
    };

    /* ---- the INCOMPLETE tab on a maze's window ----

       A second tab on the window's right edge, under Actions, in the same
       cream and the same slide: the word INCOMPLETE down the spine, and the
       list of what is missing on the card it pulls out. It is only there on
       a record somebody has marked, so a complete maze's window is exactly
       what it always was.

       Below 1000px there is no room beside the window for a tab to open into
       (see .modal-actions-drawer), so the same card hangs from a small
       INCOMPLETE pill in the meta row instead — the status badge's row,
       which is where "what state is this record in" already lives. */
    const incompleteDrawer = document.getElementById("modal-incomplete-drawer");
    const incompleteSpine = document.getElementById("modal-incomplete-spine");
    const incompletePanel = document.getElementById("modal-incomplete-panel");

    function incompleteCardHtml(n, gaps) {
        const flag = deadEnds.flags.get(deadEndKey(n));
        return `
            <p class="incomplete-title">Still missing</p>
            <ul class="incomplete-list">${gaps.map(key => {
                const p = DeadEnds.piece(key);
                return `<li>${escapeHtml(p ? p.ask : key)}</li>`;
            }).join("")}</ul>
            ${flag && flag.note ? `<p class="incomplete-note">${escapeHtml(flag.note)}</p>` : ""}
            ${trailLine(n)}
            <button type="button" class="incomplete-help" data-lead>I can help</button>`;
    }

    function setIncompleteOpen(open) {
        if (!incompleteDrawer) return;
        incompleteDrawer.classList.toggle("is-open", open);
        if (incompleteSpine) incompleteSpine.setAttribute("aria-expanded", open ? "true" : "false");
        // One card out at a time: the two tabs share an edge.
        if (open) setActionsOpen(false);
    }

    function renderModalDeadEnd(n) {
        const gaps = gapsOfItem(n);
        const strip = document.getElementById("modal-incomplete-strip");
        setIncompleteOpen(false);

        if (!gaps.length) {
            if (incompleteDrawer) incompleteDrawer.hidden = true;
            if (incompletePanel) incompletePanel.innerHTML = "";
            if (strip) strip.remove();
            if (!deadEnds.loaded) loadDeadEnds();
            return;
        }

        const card = incompleteCardHtml(n, gaps);
        if (incompleteDrawer && incompletePanel) {
            incompletePanel.innerHTML = card;
            incompleteDrawer.hidden = false;
        }

        /* The narrow version: a strip across the foot of the meta row that
           says what is missing in a word each and offers the form, with
           nothing to open. It used to be an INCOMPLETE pill that unfolded
           the tab's card inside the row, pushing the window down and running
           off its right edge. The full sentences are in the Add Maze Info
           form the button opens.

           Rebuilt with the meta row, which openModal rewrites on every open,
           so it is added here each time rather than kept. The CSS shows
           whichever of the two, strip or tab, fits the width. */
        const words = [...new Set(gaps.map(key => {
            const p = DeadEnds.piece(key);
            return p && p.word ? p.word : key;
        }))];
        const bar = strip || document.createElement("div");
        bar.id = "modal-incomplete-strip";
        bar.className = "incomplete-strip";
        bar.innerHTML = `
            <span class="incomplete-strip-label">Missing</span>
            <span class="incomplete-strip-words">${words.map(escapeHtml).join(" · ")}</span>
            <button type="button" class="incomplete-strip-help" data-lead>I can help ›</button>`;
        if (!strip) modalMeta.appendChild(bar);
    }

    if (incompleteDrawer && incompleteSpine) {
        incompleteSpine.addEventListener("click", e => {
            e.stopPropagation();
            const open = !incompleteDrawer.classList.contains("is-open");
            setIncompleteOpen(open);
            if (open) {
                const first = incompletePanel.querySelector("button");
                if (first) first.focus({ preventScroll: true });
            }
        });
        // Anywhere else in the window closes it, as the Actions tab does.
        modalOverlay.addEventListener("click", e => {
            if (!incompleteDrawer.classList.contains("is-open")) return;
            if (incompleteDrawer.contains(e.target)) return;
            setIncompleteOpen(false);
        });
        registerEscapeLayer(
            () => incompleteDrawer.classList.contains("is-open") && modalOverlay.classList.contains("open") ? [incompleteDrawer] : [],
            () => { setIncompleteOpen(false); incompleteSpine.focus({ preventScroll: true }); }
        );
    }

    // "I can help" on either version of the card: the console's Add Maze
    // Info form, already pointed at this record.
    modalOverlay.addEventListener("click", e => {
        const btn = e.target.closest("[data-lead]");
        if (!btn || !modalItem) return;
        setIncompleteOpen(false);
        if (window.MazeConsole) MazeConsole.openInfo({ type: modalItem.isEvent ? "event" : "maze", id: modalItem.id });
    });

    // For the side menu's line: how many records are marked. Null until both
    // the archive and the flags are in, so the menu never says "none" early.
    function deadEndFigures() {
        if (!dataLoaded || !deadEnds.loaded || typeof DeadEnds === "undefined") return null;
        return deadEndItems().length;
    }

    /* ---------- the side menu ----------

       One spine on the window's right edge, one panel behind it, the same
       at every width (see .side-spine in css/style.css for what replaced
       what, and why).

       The rows are written here rather than in the markup because each one
       carries a live count — which is the point of the panel. A menu of
       three links is barely worth opening; a menu that tells you the day is
       half played and six mazes have arrived since you last looked is worth
       opening on its own account.

       Adding a fourth way in means one more entry in this array. */
    /* Whether Fallin' Furni is open, for the menu row that offers it.

       THE ROW USED TO BE A CONSTANT. It said "Sit on every seat, in order"
       whether the game was live or shut, because nothing in this file had
       ever read the site settings — and unlike the two daily games above it,
       that row NAVIGATES. So a closed game cost a reader the archive, a whole
       page load, a "Maintenance, back soon!", and the trip back. A row that
       opened in place and did nothing would be a shrug; this was a round
       trip to a locked door.

       IT COSTS NO REQUEST. The settings are already in flight before this
       page is even revealed — the pre-load gate in home.html's <head> asks
       for them and publishes the promise as window.__mrSettings, and
       Api.getSiteSettings adopts it rather than asking again. This is
       reading an answer the page already has.

       Held in a variable rather than awaited, because sideMenuEntries is
       synchronous and called afresh every time the menu is drawn. By the
       time anybody has opened the burger the value is long since here; if it
       somehow is not, null reads as open, which is the wording the row has
       always had and the same way the game itself fails. */
    /* Asked right here rather than from a DOMContentLoaded listener, and that
       is not a shortcut: everything in this file ALREADY runs inside one (see
       the top of the file), so registering another from in here adds it to an
       event that is currently being dispatched — and a listener added during
       dispatch is never called. Written that way first, and the row went on
       saying "Sit on every seat, in order" with the game shut. */
    let ffClosedState = null;
    // Pura Panic's row says "Maintenance" until the Warren puts it live.
    let puraState = "maintenance";
    // And Rat Race's, the same (11 Oct 2026).
    /* Hidden until a real answer says otherwise (26 Oct 2026, the bug scan):
       this started at "maintenance", and the settings' fallback object (an
       unreachable server, the gate's failed request) carries no
       ratRaceState, so for those visitors the hidden game's row came back
       into every menu, saying "Maintenance". Shut stays shut. */
    let ratState = "hidden";
    /* The Hallway's switch (js/hallway.js has the rest). Hidden until the settings say otherwise, so nobody sees a row flash up. */
    let hallwayState = "hidden";
    // The Warren's order and hidden rows for this menu (applyMenuLayout); null is the menu as written.
    let menuLayout = null;

    if (typeof Api !== "undefined") {
        Api.getSiteSettings()
            .then(s => {
                const state = s && s.fallinFurniState;
                if (state === "maintenance" || state === "coming-soon") ffClosedState = state;
                puraState = s && s.puraPanicState === "live" ? "live" : "maintenance";
                if (s && !s.fromCache) ratState = (s.ratRaceState === "live" || s.ratRaceState === "hidden") ? s.ratRaceState : "maintenance";
                // Hidden: a browser holding a Warren token finds out now whether it is still good (see adminVerified).
                if (ratState === "hidden") adminVerified();
                if (s && !s.fromCache && ["coming-soon", "maintenance", "live"].includes(s.hallwayState)) hallwayState = s.hallwayState;
                menuLayout = (s && s.menuLayout && typeof s.menuLayout === "object") ? s.menuLayout : null;
                // Recently added's pins and hidden (12 Dec 2026): redrawn by the line further down.
                const ra = s && s.recentAdded;
                if (ra && Array.isArray(ra.pins) && Array.isArray(ra.hidden)) recentAdded = { pins: ra.pins, hidden: ra.hidden,
                    shown: Array.isArray(ra.shown) ? ra.shown : [], skipAbove: ra.skipAbove !== false,
                    kinds: Array.isArray(ra.kinds) ? ra.kinds : RECENT_KINDS };
                // A row the Warren keeps to admins: find out now whether this browser's token is good.
                if (menuLayout && Array.isArray(menuLayout.admins) && menuLayout.admins.length) adminVerified();
                /* And the rows for admins until placed (ADMINS_FIRST, 2 Nov 2026):
                   asked whenever this browser holds a Warren token at all. */
                else if (adminToken()) adminVerified();
                /* The opening view's game tiles read the two states above
                   (30 Oct 2026, the bug scan): drawn before a slow answer
                   landed, Pura Panic said "Maintenance" until some other
                   render came along. */
                if (dataLoaded && showOpening && !query.trim()) renderInPlace();
                refreshSideMenu();
            })
            .catch(() => { /* fail open, as the game's own gate does */ });
    }

    /* One row's figure, or a plain fallback if working it out throws.

       Every row's second line and badge is computed from something else —
       a game's status hook, the progress figures, the What's New log, the
       guides — and they were all worked out in one go, unguarded, while the
       menu was being built. So one bad record anywhere (a guide whose date
       was not a string, a game hook that threw) took the WHOLE menu down:
       the burger opened onto nothing, and every game and window behind it
       was unreachable. A row that cannot say its figure now says its
       static line instead, and the rest of the menu is untouched. */
    function menuFigure(compute, fallback) {
        try {
            const v = compute();
            return v == null ? fallback : v;
        } catch (e) {
            console.warn("A side menu row could not work out its figure", e);
            return fallback;
        }
    }

    /* THE WARREN'S LAYOUT (30 Oct 2026, the owner's): the menu as written
       below, laid out as the Warren saved it (settings menuLayout, checked
       by netlify/functions/settings.js) with its hidden rows taken out.

         top    the menu from top to bottom, each item a fold ("archive",
                "games") or a row standing on its own outside the folds
         folds  each fold's rows, in order

       Rows are matched by fixed ids, not by their words. A row the layout
       places nowhere stays where it is written: inside its own fold at the
       end, or, if it is written outside the folds, at the foot. A row with
       sections (Mazes, Events) takes them with it. A row kept to admins shows
       only once the server has vouched for this browser's sign-in
       (adminVerifiedNow). A fold with no rows left is not shown. */
    const MENU_IDS = {
        "Home": "home", "Mazes": "mazes", "Events": "events", "Timeline": "timeline", "Furni": "furni",
        "What's New": "whats-new", "Guides": "guides", "Missing Pieces": "missing-pieces",
        "Guess the Maze": "guess", "Odd One Out": "odd", "Fallin' Furni": "fallin-furni", "Pura Panic": "pura",
        "Scout's Trail": "scout", "Leaderboards": "leaderboards", "Your Profile": "profile", "Alt Codes": "alt-codes",
        "Articles": "articles", "The Hallway": "hallway", "Year in Review": "review"
    };
    const MENU_FOLD_NAMES = { archive: "Archive", games: "Games" };
    /* ROWS FOR ADMINS UNTIL THE WARREN SAYS OTHERWISE (2 Nov 2026, the
       owner's: the Articles row is "ADMIN-ONLY for now"). A row named here
       shows only to a checked admin while the saved layout does not place it
       anywhere, as if it were in `admins`; the Warren's menu card shows it
       as "Admins only" (js/admin-menu.js), and once a layout saved there
       places it, that layout decides, Shown included. */
    const ADMINS_FIRST = ["articles", "hallway", "review"];
    /* Once the Warren's switch says Live, the Hallway's row is everybody's, placed or not */
    const adminsFirstNow = () => ADMINS_FIRST.filter(id => !(id === "hallway" && hallwayState === "live"));
    function applyMenuLayout(entries) {
        const layout = menuLayout;
        if (!layout || !Array.isArray(layout.top)) {
            return entries.filter(e => !(adminsFirstNow().includes(MENU_IDS[e.name]) && !adminVerifiedNow()));
        }
        // The menu as written, as units (a row and any sections under it), each with where it is written.
        const units = [];
        let home = "loose";
        for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            if (e.group) { home = e.group.toLowerCase() === "games" ? "games" : "archive"; continue; }
            if (e.endGroup) { home = "loose"; continue; }
            if (e.heading) continue;
            const unit = [e];
            while (e.branch && i + 1 < entries.length && entries[i + 1].sub) unit.push(entries[++i]);
            units.push({ id: MENU_IDS[e.name] || null, home, unit });
        }
        const byId = new Map(units.filter(u => u.id).map(u => [u.id, u]));
        const folds = layout.folds || {};
        const placed = new Set(layout.top.concat(folds.archive || [], folds.games || []));
        const hidden = new Set(Array.isArray(layout.hidden) ? layout.hidden : []);
        const admins = new Set((Array.isArray(layout.admins) ? layout.admins : []).concat(adminsFirstNow().filter(id => !placed.has(id))));
        const shows = u => !u.id || (!hidden.has(u.id) && (!admins.has(u.id) || adminVerifiedNow()));
        const unplaced = where => units.filter(u => u.home === where && (!u.id || !placed.has(u.id)));
        const flat = list => [].concat(...list.filter(shows).map(u => u.unit));
        const out = [];
        layout.top.forEach(item => {
            if (MENU_FOLD_NAMES[item]) {
                const rows = (Array.isArray(folds[item]) ? folds[item] : []).map(id => byId.get(id)).filter(Boolean).concat(unplaced(item));
                const shown = flat(rows);
                if (shown.length) out.push({ group: MENU_FOLD_NAMES[item] }, ...shown, { endGroup: true });
                return;
            }
            const u = byId.get(item);
            if (u) out.push(...flat([u]));
        });
        out.push(...flat(unplaced("loose")));
        return out;
    }

    function sideMenuEntries() {
        return applyMenuLayout(writtenMenuEntries());
    }

    /* A finished daily game's points, as the boards show them (16 Nov 2026,
       the bug scan: the menu said "Done: 42 points" for a day every board
       showed as 218). The total with the speed bonus once the server has
       said it — Guess the Maze's status carries it as `boardPoints`, Odd One
       Out's is read from Daily.filedTotal (THE MENU SAYS WHAT THE BOARDS SAY
       in js/daily.js) — and the room points alone until then, or for a day
       with no bonus. `game` is "guess" or "odd". Both lines, the side menu's
       and the opening view's, are worded here. */
    function dailyDonePoints(s, game) {
        let total = s && Number.isFinite(s.boardPoints) ? s.boardPoints : null;
        if (total === null && s && !("boardPoints" in s) && window.Daily && Daily.filedTotal) {
            try { total = Daily.filedTotal(game); } catch (e) { total = null; }
        }
        return Number.isFinite(total) && total > s.points ? `${total} points incl. speed` : `${s.points} points`;
    }

    function writtenMenuEntries() {
        const g = menuFigure(() => typeof window.GuessStatus === "function" ? window.GuessStatus() : null, null);
        // The last fortnight's worth, not the log's length — see
        // WHATS_NEW_RECENT_DAYS for why the two are different numbers.
        const fresh = menuFigure(whatsNewRecentCount, 0);
        const f = menuFigure(progressFigures, null);
        const de = menuFigure(deadEndFigures, null);

        const o = menuFigure(() => typeof window.OddOneOutStatus === "function" ? window.OddOneOutStatus() : null, null);

        /* Read fresh rather than captured once, for the same reason
           featuredFrameCount is — a phone turned landscape crosses this
           line, and the next time the menu opens it should answer to where
           it is now. Same 640 the featured panel uses; one number for "this
           is a phone" rather than two that can drift apart. */
        const onPhone = window.innerWidth <= FEATURED_PHONE_MAX;

        /* MAZES AND EVENTS (30 Oct 2026, the owner's): the archive window's
           own two tabs, each with its sections under it in a fold of its own.
           The row goes to its tab on whichever section was last chosen there,
           as the tab itself does; a section row goes straight to that
           section. Both leave Featured, What's New, the Timeline and Furni
           as the tabs do (see showArchiveView). The sections carry no
           counts (the owner's): just their names. */
        // The opening view counts too: no tab is showing while it is up.
        const overlay = showOpening || showFeatured || showWhatsNew || showTimeline || showArticles || showFurni;
        const sectionRows = top => SUB_OPTIONS[top].map(([value, label]) => ({
            sub: true,
            name: label.charAt(0) + label.slice(1).toLowerCase(),
            track: `${top === "mazes" ? "Mazes" : "Events"}: ${value}`,
            state: "",
            badge: "",
            on: !overlay && topView === top && (top === "mazes" ? mazesSub : resolvedEventsSub()) === value,
            run: () => showArchiveView(top, value)
        }));
        const upcoming = dataLoaded ? menuFigure(() => sourceItems("upcoming").length, 0) : 0;

        return [
            /* ARCHIVE: the archive's own tools, folded like GAMES and above
               it, since the archive is what the site is for. */
            { group: "Archive" },
            {
                // Back to the opening view (30 Oct 2026, the owner's): see showOpeningView.
                name: "Home",
                state: "Spotlight, what's on, what's new",
                badge: "",
                on: showOpening && !query.trim(),
                run: showOpeningView
            },
            {
                name: "Mazes",
                branch: "mazes",
                // Short, so it stays on one line beside the arrow.
                state: (() => {
                    const n = ROOMS.filter(r => !isHallway(r)).length;
                    return dataLoaded && !(Api._degraded && Api._degraded.has("room data")) ? `${n} ${n === 1 ? "maze" : "mazes"} in all` : "Every maze there is";
                })(),
                badge: "",
                on: !overlay && topView === "mazes",
                run: () => showArchiveView("mazes")
            },
            ...sectionRows("mazes"),
            {
                name: "Events",
                branch: "events",
                state: upcoming ? `${upcoming} upcoming or on now` : "Maze events, past and to come",
                badge: "",
                on: !overlay && topView === "events",
                run: () => showArchiveView("events")
            },
            ...sectionRows("events"),
            /* THE TIMELINE AND FURNI (30 Oct 2026, the owner's): the archive
               window's two other ways of looking across it, under the tabs
               they sit beside. Pressed, each shows its view as its own button
               does, and a second press closes it, as What's New's row does
               (4 Nov 2026, the owner's). */
            {
                name: "Timeline",
                state: "The archive, year by year",
                badge: "",
                on: showTimeline,
                run: () => { if (timelineBtn) timelineBtn.click(); }
            },
            {
                name: "Furni",
                state: "Mazes by the furni in them",
                badge: "",
                on: showFurni || !!furniFilter,
                // In a furni's mazes, the button steps back to the furni list.
                run: () => { if (furniBtn) furniBtn.click(); }
            },
            {
                name: "What's New",
                state: fresh ? "Lately added and changed" : "Nothing new just now",
                badge: fresh ? String(fresh) : "",
                on: showWhatsNew,
                run: toggleWhatsNew
            },
            {
                // How-to guides, in a window of their own (js/guides.js).
                name: "Guides",
                state: menuFigure(guidesState, "Stuck? Start here"),
                badge: "",
                on: false,
                run: () => { if (window.Guides) Guides.open(); }
            },
            {
                /* Every article, newest first (2 Nov 2026), as rows in the
                   archive's frame since 11 Dec (showArticles). For admins
                   only until the Warren places it (ADMINS_FIRST above). */
                name: "Articles",
                state: menuFigure(() => {
                    const n = window.Articles && Articles.loaded() ? Articles.list().length : 0;
                    return n ? `${n} ${n === 1 ? "article" : "articles"} from the archive` : "News from the archive";
                }, "News from the archive"),
                badge: "",
                on: showArticles,
                run: toggleArticles
            },
            {
                /* Walk the archive (6 Nov 2026, js/hallway.js). For admins only until the Warren places it
                   (ADMINS_FIRST above); and while its switch is on Hidden, for admins whatever the layout says. */
                name: "The Hallway",
                state: hallwayState === "live" ? "Walk the archive" : hallwayState === "coming-soon" ? "Coming soon" : hallwayState === "maintenance" ? "Maintenance" : "Hidden (admins only)",
                badge: "",
                on: false,
                run: () => { if (window.Hallway) Hallway.open(); }
            },
            {
                name: "Missing Pieces",
                state: menuFigure(() => de === null ? "Help finish the archive"
                    : de ? `${de} ${de === 1 ? "record needs" : "records need"} your help`
                        : "Every record is complete", "Help finish the archive"),
                badge: "",
                on: false,
                // The console's list, not a view of the archive: each entry
                // leads straight into the Add Maze Info form beside it.
                run: () => { if (window.MazeConsole) MazeConsole.openMissing(); }
            },
            /* GAMES: a row that folds open, holding every game and the
               boards. Rows below it belong to it until the next heading.
               The games used to sit open under a plain "Daily" heading,
               which with Fallin' Furni and the leaderboards among them
               made the menu a long list before it reached the archive. */
            { group: "Games" },
            {
                name: "Guess the Maze",
                // A tag beside the name, since inside the GAMES fold there is
                // no "Daily" heading any more to say which games reset each
                // morning. See .side-menu-tag.
                tag: "Daily",
                state: menuFigure(() => !g ? "Today's five rooms"
                    : g.finished ? `Done: ${dailyDonePoints(g, "guess")}`
                        : g.started ? `${g.done} of ${g.total} rooms done`
                            : "Not played today", "Today's five rooms"),
                /* No points badge: the line below already says "Done — N
                   points", and at the side menu's width the badge pushed the
                   DAILY tag onto a line of its own. */
                badge: "",
                on: false,
                // Opened through the hook js/guess.js publishes: the game
                // owns its own window, and the menu only asks for it.
                run: () => { if (typeof window.openGuessGame === "function") window.openGuessGame(); }
            },
            {
                name: "Odd One Out",
                tag: "Daily",
                state: menuFigure(() => !o ? "Spot the room that does not belong"
                    : o.finished ? `Done: ${dailyDonePoints(o, "odd")}`
                        : o.started ? `${o.done} of ${o.total} rounds done`
                            : "Not played today", "Spot the room that does not belong"),
                badge: "",
                on: false,
                run: () => { if (typeof window.openOddOneOut === "function") window.openOddOneOut(); }
            },
            {
                /* Not a daily puzzle: a room you walk about in, which since
                   25 Oct 2026 opens in a console window of its own the size of
                   the game (js/ff-window.js) — or, on a phone, goes to the
                   game's page. See ffClosedState above. */
                name: "Fallin' Furni",
                /* The second line stops describing the game and starts
                   reporting on it. Two words, not a sentence: this is a
                   status, and "Closed for maintenance" was a status trying to
                   be an explanation. */
                state: ffClosedState === "coming-soon" ? "Coming Soon"
                    : ffClosedState === "maintenance" ? "Maintenance"
                        : "Sit on every seat, in order",
                badge: "",
                on: false,
                /* IT STAYS A DOOR WHILE IT IS SHUT, and that is the point
                   rather than an oversight.

                   The first cut of this disabled the row and dimmed it, on
                   the reasoning that a link to a game you cannot play is a
                   link to a locked door. That is the wrong way round for a
                   game that has not launched: the page behind it says
                   "Coming soon!" over the room itself, with the furni
                   falling, and somebody who walks in and sees that is
                   somebody looking forward to it. Turning them away at the
                   menu is throwing away the only advertising the game has
                   before it opens.

                   So the row reports, it does not close. Nothing here is
                   disabled, nothing is dimmed, and the press goes where it
                   always went — the page's own gate decides what a visitor
                   is allowed to do once they arrive (see the head of
                   fallinfurni.html), which is where that decision belongs
                   and the only place it can be enforced anyway.

                   It is not marked out visually either — no class, no colour.
                   The row looks exactly like the ones around it and the
                   WORDS do the work. See the note by .side-menu-state in
                   css/style.css for the two treatments that were tried and
                   removed.

                   While it is COMING SOON, though, the press does something
                   better than a door: a load of seats falls down the page
                   (js/furni-rain.js), a taste of the game where the page
                   could only say it was not open yet. In maintenance, and
                   once it is live, the row goes to the game as before. */
                /* A WINDOW NOW (25 Oct 2026), js/ff-window.js — and an admin
                   gets the game even while it is Coming Soon, as Pura Panic's
                   do in maintenance (the owner's: "the game doesn't open on
                   the homepage even though i'm signed in as an admin"). The
                   game's own page inside the window still makes the real
                   check; this only decides between the window and the rain. */
                /* AND FOR EVERYONE NOW (26 Oct 2026, the owner's): while it is
                   Coming Soon the window opens on the game's title screen,
                   its music playing, the name, the tagline and COMING SOON
                   under them — the rain is retired from the row. The page in
                   the window takes the way in away from a visitor itself
                   (body[data-ff-closed], fallinfurni.html), so an admin still
                   gets Play and nobody else does. */
                run: () => window.openFallinFurni(false, "menu")
            },
            /* Pura Panic (6 Oct 2026): a window, like the daily games, but
               not a daily — play as often as you like. Always in the menu;
               while the Warren has it in maintenance its second line says
               so, as Fallin' Furni's does, and the press still opens the
               window, which tells a player it is being worked on and lets
               an admin play (js/pura-panic.js). */
            {
                name: "Pura Panic",
                state: puraState === "live" ? "Pure nostalgia, pure panic" : "Maintenance",
                badge: "",
                on: false,
                run: () => window.openPuraPanic()
            },
            // Rat Race (11 Oct 2026): the same, a window that is always in the menu.
            {
                name: "Scout's Trail",
                state: ratState === "live" ? "A Maze Rats adventure" : ratState === "hidden" ? "Hidden (admins only)" : "Maintenance",
                badge: "",
                on: false,
                run: () => window.openRatRace()
            },
            {
                /* Every board in one window (js/leaderboards.js), so the
                   scores can be looked at without finishing a game first.
                   Opens on "All dailies", the board of every game added
                   together, which is not shown at the end of a game any
                   more: this window is its home. */
                name: "Leaderboards",
                state: "Every game, added together",
                badge: "",
                on: false,
                run: () => { if (window.Leaderboards) Leaderboards.open("all"); }
            },
            // The end of the GAMES fold: what follows sits on its own, at
            // the foot of the menu.
            { endGroup: true },
            // The year's light show (18 Dec 2026, the owner's). Who sees it is the Warren's menu card's (see ADMINS_FIRST).
            {
                name: "Year in Review",
                state: "Our 2026, in lights",
                badge: "",
                on: false,
                run: () => window.openYearReview()
            },
            /* Your Profile, on its own between the GAMES fold and Alt Codes
               (4 Oct 2026, the owner's): it is about the player across the
               whole site — mazes, games and badges — not one more archive
               view, so it no longer sits in the ARCHIVE fold. */
            {
                name: "Your Profile",
                state: menuFigure(() => `${f.counted.done} of ${f.counted.total} completed`
                    + (f.savedShown.length ? ` · ${f.savedShown.length} to do` : ""), "Your mazes, badges and games"),
                badge: "",
                on: false,
                run: openProgress
            },
            {
                /* Outside both folds, at the foot of the menu: it is a
                   reference sheet rather than part of the archive or a game.
                   Looking up the character behind a name like "ª Funky Maze
                   ª" is one of the things the site answers, in a window of
                   its own at /glyphs (js/glyphs.js). It used to be a separate
                   page opened in a new tab. */
                name: "Alt Codes",
                state: "Type the pictures in Habbo names",
                badge: "",
                on: false,
                run: () => { if (window.Glyphs) Glyphs.open(); }
            }
        ].filter(e => !(onPhone && e.name === "Alt Codes"))
            /* Rat Race while the Warren has it Hidden: only an admin's menu carries it — one the
               server has vouched for this session (26 Oct 2026, the bug scan; see adminVerified),
               not just a token left in the browser, which on a shared computer showed the row to all. */
            .filter(e => !(e.name === "Scout's Trail" && ratState === "hidden" && !adminVerifiedNow()))
            .filter(e => !(e.name === "The Hallway" && hallwayState === "hidden" && !adminVerifiedNow()));
        /* The sheet is a reference table of several hundred characters
           beside the key combinations that type them, and a key combination
           is a thing a phone does not have. Offering it there is a tab that
           opens onto a page you cannot use for the one thing it is for, so
           on a phone the menu simply does not carry it. The window still
           opens at /glyphs on a phone, for a link somebody was sent. */
    }

    /* The daily games were briefly offered a second time, as a row of buttons
       above the archive on a phone, on the reasoning that the spine holding
       them was too small to find.

       That solved the wrong half of it. The archive is the centrepiece of
       this page, and a stack of game buttons sitting above it pushed the
       window it exists for below the fold — so the first thing a phone
       showed was three ways to leave. The handle was the thing that needed
       fixing, and it has been: it is a proper burger now, at a size a thumb
       can find. The games are behind it, once, where the rest of the menu
       already lives. */

    (function wireSideMenu() {
        const spine = document.getElementById("side-spine");
        const menu = document.getElementById("side-menu");
        const drawer = document.getElementById("side-drawer");
        if (!spine || !menu || !drawer) return;

        /* The open class goes on the DRAWER, not the panel: on a desktop it
           is the whole unit that slides, and the panel is only revealed by
           having been pulled clear of the window. */
        const isOpen = () => drawer.classList.contains("is-open");

        /* Whether each fold (ARCHIVE, GAMES) is open. Shut on every page
           load, so the menu always opens short; kept only for the life of
           the page, so a fold opened and the menu closed and reopened is
           still open. It was remembered in the browser at first, which meant
           a fold opened once came back open after every reload. The old
           stored values are cleared so nobody is left with one. */
        const folds = new Map();
        // Until it is pressed, a fold is as the Warren's layout says it starts (menuLayout.open), else shut.
        const foldOpen = group => folds.has(group) ? folds.get(group) === true
            : !!(menuLayout && Array.isArray(menuLayout.open) && menuLayout.open.includes(String(group).toLowerCase()));
        const rememberFold = (group, open) => { folds.set(group, open); };
        try {
            ["archive", "games"].forEach(g => localStorage.removeItem("mazerats_menu_" + g + "_open"));
        } catch (e) { /* private mode */ }

        // What a row says: its name, tag, badge and second line.
        const rowInner = e => `
                    <span class="side-menu-name">
                        <span>${escapeHtml(e.name || "")}${e.tag ? `<span class="side-menu-tag">${escapeHtml(e.tag)}</span>` : ""}</span>
                        ${e.badge ? `<span class="side-menu-badge">${escapeHtml(e.badge)}</span>` : ""}
                    </span>
                    ${e.state ? `<span class="side-menu-state">${escapeHtml(e.state)}</span>` : ""}
                `;
        // Which rows there are, in which order, and which is lit: all but what they say.
        const shapeOf = entries => JSON.stringify(entries.map(e => [e.group || e.heading || (e.endGroup ? "/" : ""), e.track || e.name || "", e.branch || "", !!e.sub, !!e.on]));
        let drawnShape = "", drawnRows = [];

        /* FIGURES THAT LAND WHILE IT IS OPEN (18 Dec 2026, the bug scan). The
           menu was drawn on opening only, so one opened in the first second or
           two kept "Help finish the archive" and a short What's New count. The
           rows whose words have changed are written again where they stand, so
           focus, the folds and the scroll are untouched, and nothing at all is
           written when nothing has. Only a row come or gone (an admin's), or
           another lit, draws the list again, and then the keyboard goes back
           to the same row. */
        refreshSideMenu = () => {
            if (!isOpen()) return;
            const entries = sideMenuEntries();
            if (shapeOf(entries) === drawnShape) {
                entries.forEach((e, i) => {
                    const inner = rowInner(e);
                    if (inner === drawnRows[i]) return;
                    drawnRows[i] = inner;
                    const btn = menu.querySelector(`.side-menu-item[data-i="${i}"]`);
                    if (btn) btn.innerHTML = inner;
                });
                return;
            }
            const held = menu.contains(document.activeElement) ? document.activeElement : null;
            const nameOf = btn => btn.dataset.group ? "group:" + btn.dataset.group
                : btn.dataset.branch ? "branch:" + btn.dataset.branch : "row:" + (btn.dataset.name || "");
            const key = held ? nameOf(held) : "", top = menu.scrollTop;
            render();
            menu.scrollTop = top;
            if (!held) return;
            const again = [...menu.querySelectorAll("button")].find(b => nameOf(b) === key) || menu.querySelector(".side-menu-group, .side-menu-item");
            if (again) again.focus({ preventScroll: true });
        };

        function render() {
            /* A heading is not a row: it carries no state, no badge and no
               click, and rendering it as a disabled button would put it in
               the tab order for no reason. The index still comes from the
               same array, so what a row does is looked up by its own
               position rather than by counting past the headings. */
            /* Built once and kept, rather than asked for again inside the
               click. The list is no longer the same length at every width —
               a phone drops the Alt Codes row — so re-deriving it later
               risks looking up a row by an index that was true when the
               button was drawn and is not now. The rows a click can reach
               are exactly the rows that were drawn. */
            /* Somebody looking at this list is one click from a game, so
               fetch all three now if they are not here already (see
               js/daily-loader.js). It costs nothing on the common path —
               a returning player's were preloaded at idle and this finds
               them already in hand — and it means the click that follows
               opens a window that is filled rather than one that is filling.

               Fire and forget. Nothing below waits on it: the rows are
               drawn from whatever the status hooks can say right now, and
               what they say with the games absent is the sensible default
               wording each row already carries. */
            if (window.DailyGames) window.DailyGames.preloadAll();

            const entries = sideMenuEntries();
            drawnShape = shapeOf(entries);
            drawnRows = entries.map(rowInner);
            const row = (e, i) => `
                <button type="button" class="side-menu-item${e.sub ? " side-menu-sub" : ""}${e.on ? " is-on" : ""}" data-i="${i}" data-name="${escapeHtml(e.track || e.name)}">${drawnRows[i]}</button>`;
            /* A row with sections (Mazes, Events: 30 Oct 2026). The row itself
               goes to its tab; the arrow beside it folds the sections open
               under it, as ARCHIVE and GAMES fold, shut on every page load.
               The row is lit only while its sections are folded away — open,
               the section that is showing is lit instead, and one lit row
               says where you are better than two. */
            const branch = (e, i, subs) => {
                const open = foldOpen("branch:" + e.branch);
                const id = "side-menu-sub-" + e.branch;
                const lit = { ...e, on: e.on && !open };
                return `
                <div class="side-menu-branch">
                    <div class="side-menu-branch-head">
                        ${row(lit, i).replace("side-menu-item", `side-menu-item${e.on ? " is-here" : ""}`)}
                        <button type="button" class="side-menu-branch-toggle" aria-expanded="${open}" aria-controls="${id}"
                                data-branch="${escapeHtml(e.branch)}" aria-label="${escapeHtml(e.name)} sections">
                            <span class="side-menu-group-arrow" aria-hidden="true"></span>
                        </button>
                    </div>
                    <div class="side-menu-fold side-menu-subfold${open ? " is-open" : ""}" id="${id}"${open ? "" : " inert"}>
                        <div class="side-menu-fold-inner">${subs}</div>
                    </div>
                </div>`;
            };
            // Row i, or a branch starting at row i with its sections: the
            // html and the index of the last row it used.
            const take = i => {
                const e = entries[i];
                if (!e.branch) return [row(e, i), i];
                let subs = "", j = i;
                while (j + 1 < entries.length && entries[j + 1].sub) { j++; subs += row(entries[j], j); }
                return [branch(e, i, subs), j];
            };
            /* A group's rows go inside a fold under its button, up to the
               next heading, group or end marker. The fold is inert while
               shut, so its rows are out of the tab order as well as out of
               sight. */
            let html = "";
            for (let i = 0; i < entries.length; i++) {
                const e = entries[i];
                if (e.endGroup) continue;
                if (e.heading) { html += `<p class="side-menu-heading">${escapeHtml(e.heading)}</p>`; continue; }
                if (!e.group) { const [h, last] = take(i); html += h; i = last; continue; }
                const open = foldOpen(e.group);
                let inner = "";
                while (i + 1 < entries.length && !entries[i + 1].heading && !entries[i + 1].group && !entries[i + 1].endGroup) {
                    const [h, last] = take(i + 1);
                    inner += h;
                    i = last;
                }
                const id = "side-menu-fold-" + e.group.toLowerCase();
                html += `
                <button type="button" class="side-menu-group" aria-expanded="${open}" aria-controls="${id}" data-group="${escapeHtml(e.group)}">
                    <span class="side-menu-group-arrow" aria-hidden="true"></span>
                    <span>${escapeHtml(e.group)}</span>
                </button>
                <div class="side-menu-fold${open ? " is-open" : ""}" id="${id}"${open ? "" : " inert"}>
                    <div class="side-menu-fold-inner">${inner}</div>
                </div>`;
            }
            menu.innerHTML = html;

            menu.querySelectorAll(".side-menu-group").forEach(btn => {
                btn.addEventListener("click", e => {
                    // Opening the fold is not choosing anything: the menu
                    // stays where it is.
                    e.stopPropagation();
                    const open = btn.getAttribute("aria-expanded") !== "true";
                    rememberFold(btn.dataset.group, open);
                    const fold = document.getElementById(btn.getAttribute("aria-controls"));
                    btn.setAttribute("aria-expanded", String(open));
                    if (fold) {
                        fold.classList.toggle("is-open", open);
                        fold.toggleAttribute("inert", !open);
                    }
                });
            });

            // A row's sections, folded open or shut beside it; like the
            // groups, choosing nothing.
            menu.querySelectorAll(".side-menu-branch-toggle").forEach(btn => {
                btn.addEventListener("click", e => {
                    e.stopPropagation();
                    const open = btn.getAttribute("aria-expanded") !== "true";
                    rememberFold("branch:" + btn.dataset.branch, open);
                    btn.setAttribute("aria-expanded", String(open));
                    const fold = document.getElementById(btn.getAttribute("aria-controls"));
                    if (fold) {
                        fold.classList.toggle("is-open", open);
                        fold.toggleAttribute("inert", !open);
                    }
                    const head = btn.previousElementSibling;
                    if (head) head.classList.toggle("is-on", !open && head.classList.contains("is-here"));
                });
            });

            menu.querySelectorAll(".side-menu-item").forEach(btn => {
                btn.addEventListener("click", () => {
                    const entry = entries[Number(btn.dataset.i)];
                    // Closed BEFORE the view changes underneath it, or the
                    // menu is left sitting over the thing it just went to.
                    // Focus goes to the spine first: closing makes the
                    // menu inert, which would drop focus from this row to
                    // the body, and every window opened below records the
                    // focused element as the place to hand focus back to.
                    spine.focus({ preventScroll: true });
                    setOpen(false);
                    // Which feature the menu was used to reach (the Warren's Activity).
                    if (entry) { if (window.Track && typeof Track.event === "function") Track.event("menu", entry.track || entry.name); entry.run(); }
                });
            });
        }

        function setOpen(open) {
            // Re-read on every open: the counts are only true at the moment
            // they are asked for.
            if (open) render();
            drawer.classList.toggle("is-open", open);
            spine.setAttribute("aria-expanded", open ? "true" : "false");
            /* On a desktop the closed menu is still display:flex, only slid
               behind the window, so its buttons stayed in the tab order and
               a keyboard user tabbed through a menu they could not see.
               inert takes them out (and out of the accessibility tree)
               without touching any style, so the slide is unchanged. A
               focused row loses focus to the body when this lands; every
               path that closes the menu then moves focus on itself (the
               row's own window, the spine on Escape, or whatever was
               clicked). */
            menu.toggleAttribute("inert", !open);
            if (open) fitMenu();
        }

        /* ON A PHONE THE PANEL STAYS INSIDE THE WINDOW (2 Dec 2026, the
           owner's bug). Below 900px the panel drops from the titlebar over
           the archive window, and with ARCHIVE and GAMES both open it is
           about 1180px tall: it ran past the window's foot, under the
           fansite links and the footer (which paint over it), and the page
           grew past the footer to hold it. So its height is capped at the
           room between its top and the window's foot (and at the screen's
           height, so all of it can be scrolled without scrolling the page),
           and it scrolls inside itself — see .side-menu in the 900px block
           of css/style.css, which reads --menu-room. Measured rather than a
           fixed figure because the window's height is the archive's: a
           search with one result makes it short, the full list long, and
           every skin draws the same box. Never below 220px, so a very short
           window still shows a usable handful of rows. */
        const narrow = window.matchMedia("(max-width: 900px)");
        function fitMenu() {
            if (!isOpen() || !narrow.matches) { drawer.style.removeProperty("--menu-room"); return; }
            const stack = drawer.parentElement;
            const top = drawer.getBoundingClientRect().top + menu.offsetTop;
            const foot = stack.getBoundingClientRect().bottom;
            const room = Math.min(foot - top - 10, window.innerHeight - 24);
            drawer.style.setProperty("--menu-room", Math.max(220, Math.floor(room)) + "px");
        }
        window.addEventListener("resize", fitMenu);
        if (typeof ResizeObserver === "function") new ResizeObserver(fitMenu).observe(drawer.parentElement);
        // Closed at load, so inert from the start.
        menu.setAttribute("inert", "");

        spine.addEventListener("click", e => {
            e.stopPropagation();
            const open = !isOpen();
            setOpen(open);
            if (open) {
                // The first thing that can take focus: the GAMES button,
                // or a row if the menu ever opens with no group in it.
                const first = menu.querySelector(".side-menu-group, .side-menu-item");
                if (first) first.focus({ preventScroll: true });
            }
        });

        // Anywhere else on the page closes it, which is what a menu that
        // covers content has to do.
        document.addEventListener("click", e => {
            if (!isOpen()) return;
            if (drawer.contains(e.target)) return;
            setOpen(false);
        });

        // Escape goes through the shared top-most-layer rule (EscapeLayers
        // in js/site.js), so it closes the menu only when nothing sits in
        // front of it.
        registerEscapeLayer(
            () => isOpen() ? [drawer] : [],
            () => { setOpen(false); spine.focus({ preventScroll: true }); }
        );

    })();

    /* THE SPOTLIGHT TAB (3 Oct 2026, the owner's). The landing page's
       spotlight (showSpotlight in js/welcome.js) had nowhere on the archive,
       so it gets a tab of its own under MENU, and the card is what the tab
       pulls out. Which events, and when, is the landing page's rule exactly:
       ticked in the Warren, with a thumbnail that loads, inside their
       spotlight dates — rechecked every 20 seconds, so the tab goes the
       moment the last one's window closes. Several take turns while the card
       is out, held while it is pointed at or focused, with dots to pick one
       (which stops the turns, as there).

       A slide links to the event's own address, which the click handler
       further down opens in place. The two drawers are never out at once:
       a press anywhere outside one closes it, and each spine is outside the
       other's drawer. */
    (function wireSpotlight() {
        const drawer = document.getElementById("spotlight-drawer");
        const spine = document.getElementById("spotlight-spine");
        const card = document.getElementById("spotlight-card");
        if (!drawer || !spine || !card || typeof Api === "undefined") return;

        const TURN_MS = 7000;
        const RECHECK_MS = 20000;
        const RAISED = /\^([^^]*)\^/g;
        const homeAt = ev => ev.spotlightCaptionAtHome || ev.spotlightCaptionAt;
        const reduced = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
        // Pictures that would not load (18 Dec 2026, the bug scan: the picture, not the
        // event, so a failed spotlight picture gives way to the thumbnail).
        const broken = new Set();
        let events = null;
        let key = "";
        let index = 0;
        let turn = null;
        let paused = false;
        let pointer = false;
        let focused = false;

        const time = v => {
            const t = typeof v === "string" && v ? Date.parse(v) : NaN;
            return isNaN(t) ? null : t;
        };
        // An event's own spotlight picture first (17 Dec 2026), else its thumbnail.
        const thumb = ev => [ev.spotlightImage, ev.thumb, ev.thumbnail, ev.image].find(v => typeof v === "string" && v && !broken.has(v)) || "";
        spotlightPic = thumb;
        const place = ev => Number.isInteger(ev.spotlightOrder) ? ev.spotlightOrder : Infinity;
        const live = (ev, now) => {
            if (!ev || ev.spotlight !== true || !ev.id || !thumb(ev)) return false;
            const from = time(ev.spotlightFrom), until = time(ev.spotlightUntil);
            return (from === null || from <= now) && (until === null || now < until);
        };
        /* ARTICLES ON THE SPOTLIGHT (2 Nov 2026, the owner's): a published
           article ticked for it in the Warren, with the same fields and the
           same rule as an event's. Each stands in as an event-shaped slide:
           its id marked "article:" so it can never be taken for an event's,
           its thumbnail (or first gallery picture) as the picture, and the
           article itself kept for the slide's address. Its place in the
           Controls' spotlight order is its own spotlightOrder (4 Dec 2026, the
           owner's); one with none follows the placed slides, by its start. */
        /* Read again with the events every three minutes (4 Dec 2026, the bug
           scan), as the landing page does (spotlightArticleList in
           js/welcome.js): js/articles.js reads the list once a visit, so an
           article ticked, unticked, re-dated or placed in the Controls' order
           never reached a homepage left open. The fresh list stands in for
           its spotlight fields only; a failed read keeps the last one. */
        let articlesFresh = null;
        function refreshArticles() {
            if (!window.Articles) return Promise.resolve();
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 15000);
            return fetch("/.netlify/functions/articles", { signal: controller.signal, headers: { Accept: "application/json" } })
                .then(res => (res.ok ? res.json() : null))
                .then(list => { if (Array.isArray(list)) articlesFresh = list.filter(a => a && a.id && a.status === "published"); }, () => {})
                .finally(() => clearTimeout(timer));
        }
        const articleSpots = () => (articlesFresh || (window.Articles && Articles.loaded() ? Articles.list() : []))
            .filter(a => a && a.spotlight === true)
            .map(a => Object.assign({}, a, { id: "article:" + a.id, thumb: Articles.thumbOf(a), _article: a, spotlightOrder: Number.isInteger(a.spotlightOrder) ? a.spotlightOrder : undefined }));
        /* GUIDES ON THE SPOTLIGHT (12 Dec 2026, the owner's), as articles
           are: a published guide ticked for it, its spotlight picture (or
           else its thumbnail) as the slide, its id marked "guide:". Pressed,
           it opens in the Guides window. Read again with the events. */
        let guidesFresh = null;
        function refreshGuides() {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 15000);
            return fetch("/.netlify/functions/guides", { signal: controller.signal, headers: { Accept: "application/json" } })
                .then(res => (res.ok ? res.json() : null))
                .then(list => { if (Array.isArray(list)) guidesFresh = list.filter(g => g && g.id && g.status === "published"); }, () => {})
                .finally(() => clearTimeout(timer));
        }
        const guideSpots = () => (guidesFresh || (window.Guides && Guides.loaded() ? Guides.list() : []))
            .filter(g => g && g.spotlight === true)
            .map(g => Object.assign({}, g, {
                id: "guide:" + g.id,
                // Its spotlight picture is tried first (thumb, above); this is what is left if that won't load.
                thumb: (typeof GuideText !== "undefined" ? GuideText.thumbOf(g) : g.thumb) || g.spotlightImage || "",
                _guide: g,
                spotlightOrder: Number.isInteger(g.spotlightOrder) ? g.spotlightOrder : undefined
            }));
        /* CUSTOM SPOTLIGHTS (29 Nov 2026, the owner's): the Warren's own
           slides, a picture and a link (netlify/functions/_custom-spotlights.js),
           here as on the landing page (spotlightTakeCustom in js/welcome.js),
           in the same saved order. They come in the settings answer this page
           reads anyway (Api.getSiteSettings), and again with the events every
           three minutes. Each is event-shaped, its id marked "spot:", its link
           kept as _link; one caption position serves both pages unless the
           homepage's own was set.

           A LINK TO THE HALLWAY (/hallway) follows the Hallway's own switch
           (settings.hallwayState; js/hallway.js). Hidden: left out for
           visitors, since /hallway then just sends them back to the archive,
           a press that goes nowhere; an admin, who walks it in every state,
           still sees it. Coming soon and Maintenance: shown, and the Hallway's
           own closed screen says so and offers "Back to the archive", which
           is what the menu row does too. Live: in. */
        let customs = [];
        let hallwayState = "hidden";
        // When the slides next change, and asking again then (watchChange, below).
        let changeAt = NaN, changeTimer = 0, lateAsks = 0, changeDue = false, backTimer = 0, customAskedAt = performance.now();
        const outside = link => /^https?:\/\//i.test(link || "");
        const linkOk = link => typeof link === "string" && (outside(link) || (link[0] === "/" && link[1] !== "/" && link.indexOf("\\") < 0));
        const toHallway = link => /^\/hallway\/?(?:[?#]|$)/i.test(link || "");
        // The console's Event Submission page (#submit-entry in js/console.js).
        const toEntry = link => /^\/(?:home(?:\.html|\/)?)?#submit-entry$/i.test(link || "");
        function takeCustoms(s) {
            if (!s || s.fromCache || !Array.isArray(s.spotlights)) return false;
            watchChange(s);
            hallwayState = ["coming-soon", "maintenance", "live"].includes(s.hallwayState) ? s.hallwayState : "hidden";
            customs = s.spotlights
                .filter(x => x && typeof x.id === "string" && x.id && linkOk(x.link))
                .map(x => Object.assign({}, x, { id: "spot:" + x.id, title: x.name || "", _link: x.link.trim() }));
            return true;
        }
        const customSpots = () => customs.filter(c => !toHallway(c._link) || hallwayState !== "hidden" || adminVerifiedNow());
        const isOpen = () => drawer.classList.contains("is-open");
        const slides = () => [...card.querySelectorAll(".welcome-promo-slide")];
        const shownFocus = node => {
            try { return !!node && node.matches(":focus-visible"); } catch (e) { return true; }
        };

        function setOpen(open) {
            drawer.classList.toggle("is-open", open);
            spine.setAttribute("aria-expanded", open ? "true" : "false");
            // Out of the tab order while it is behind the window, as the menu is.
            card.toggleAttribute("inert", !open);
            schedule();
        }
        card.setAttribute("inert", "");

        // The opening view's strip builds its slides here too (30 Oct 2026; see openingSpot).
        // Without this card's own close-on-press: from there it closes nothing.
        spotlightSlide = ev => slideOf(ev);
        function slide(ev) {
            const a = slideOf(ev);
            // Closed before the event window opens over it, focus parked on
            // the spine first so that window has somewhere to hand it back.
            a.addEventListener("click", () => {
                spine.focus({ preventScroll: true });
                setOpen(false);
            });
            return a;
        }
        let firstSlide = true;
        function slideOf(ev) {
            const a = document.createElement("a");
            a.className = "welcome-promo-slide";
            // An article's slide goes to the article (2 Nov 2026; see articleSpots).
            // A custom one to its own link (29 Nov 2026; see takeCustoms): another site in a new tab.
            a.href = ev._link ? ev._link
                : ev._article ? window.RecordAddress.of("article", ev._article)
                : ev._guide ? window.RecordAddress.of("guide", ev._guide) : window.RecordAddress.of("event", ev);
            const away = !!ev._link && outside(ev._link);
            if (away) {
                a.target = "_blank";
                a.rel = "noopener";
            }
            a.dataset.id = ev.id;
            /* A slide left without a caption has none: custom ones since 1 Dec
               2026, events and articles since 4 Dec (the owner's: "Click for
               more details." had stood in for a blank one). */
            const caption = typeof ev.spotlightCaption === "string" ? ev.spotlightCaption.trim() : "";
            a.setAttribute("aria-label", `${ev.title || "Event"}${caption ? ": " + caption.replace(RAISED, "$1") : ""}${away ? " (opens in a new tab)" : ""}`);
            /* Counted when pressed, by its kind alone, as on the landing page
               ("spotlight_open"; 29 Nov 2026). The Hallway opens here, sliding
               in over the archive as from the menu, not by loading the page again. */
            const kind = ev._link ? "custom" : ev._article ? "article" : ev._guide ? "guide" : "event";
            a.addEventListener("click", e => {
                try { if (window.Track && typeof Track.event === "function") Track.event("spotlight_open", kind); } catch (x) { /* counting never stops the link */ }
                // A guide opens in its window, over the page, as from the menu.
                if (ev._guide && window.Guides && !(e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
                    e.preventDefault();
                    /* After this click's other handlers (13 Dec 2026, the bug
                       scan): the Spotlight tab's own (see slide) parks focus
                       on its spine and makes the slide inert, and opened
                       first the guide had its focus taken back to the spine
                       behind it, and remembered the inert slide as its opener. */
                    const gid = ev._guide.id;
                    setTimeout(() => Guides.open(gid), 0);
                    return;
                }
                /* Event Submission opens in place (26 Dec 2026, the bug scan): followed as a
                   link, it left a dead step for Back at every press, and from another
                   view loaded the page again. Opened after this click, as a guide is. */
                if (toEntry(ev._link) && window.MazeConsole && document.getElementById("console-page-entry")
                    && !(e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
                    e.preventDefault();
                    setTimeout(() => MazeConsole.open("entry"), 0);
                    return;
                }
                if (!ev._link || !toHallway(ev._link) || !window.Hallway || typeof Hallway.open !== "function") return;
                if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                Hallway.open();
            });
            const img = document.createElement("img");
            img.className = "welcome-promo-img";
            img.alt = "";
            img.decoding = "async";
            // Handled below, as on the landing page's copy (welcome.js): a
            // failure counted, not filed as an error (5 Oct 2026, the bug scan).
            img.setAttribute("data-fallback", "drop");
            const shownPic = thumb(ev);
            img.addEventListener("error", () => {
                broken.add(shownPic);
                draw();
            }, { once: true });
            // The first sets the page's paint, so it isn't left until last.
            if (firstSlide) { firstSlide = false; img.setAttribute("fetchpriority", "high"); }
            img.src = imgCdn(shownPic, 640, null, 80);
            const cta = document.createElement("span");
            // Over the top of the picture, if the Warren says so (4 Oct 2026):
            // the homepage's own position since 28 Oct, else the landing page's.
            cta.className = homeAt(ev) === "top" ? "welcome-promo-cta is-top" : "welcome-promo-cta";
            // ^…^ is raised, like the "st" of 1st (28 Oct 2026, the Warren's 1st button).
            caption.split(RAISED).forEach((part, i) => {
                if (!part) return;
                if (i % 2 === 0) { cta.append(part); return; }
                const sup = document.createElement("sup");
                sup.className = "welcome-promo-sup";
                sup.textContent = part;
                cta.append(sup);
            });
            if (/^#[0-9a-f]{6}$/i.test(ev.spotlightColour || "")) cta.style.color = ev.spotlightColour;
            a.append(img);
            if (caption) a.append(cta);
            return a;
        }

        function show(i) {
            const all = slides();
            if (!all.length) return;
            index = ((i % all.length) + all.length) % all.length;
            all.forEach((s, n) => {
                const on = n === index;
                s.classList.toggle("is-shown", on);
                s.tabIndex = on ? 0 : -1;
                s.setAttribute("aria-hidden", on ? "false" : "true");
            });
            card.querySelectorAll(".welcome-promo-dot").forEach((d, n) => {
                d.classList.toggle("is-on", n === index);
                if (n === index) d.setAttribute("aria-current", "true");
                else d.removeAttribute("aria-current");
            });
        }

        // Turns only while the card is out: nobody is watching it behind the window.
        function schedule() {
            clearTimeout(turn);
            if (!isOpen() || paused || slides().length < 2 || (reduced && reduced.matches)) return;
            turn = setTimeout(() => {
                const covered = !!document.querySelector(".modal-overlay.open");
                if (!pointer && !focused && !covered && !document.hidden) show(index + 1);
                schedule();
            }, TURN_MS);
        }

        /* A failed fetch is not kept (3 Oct 2026). It was cached as [] for
           the life of the page, so one blip hid the tab until a reload; now
           the next recheck asks again, and meanwhile the last good list
           stands in, if there was one. Api.getEvents never rejects — it
           answers a dead endpoint with the bundled offline copy and keeps
           that promise for the page's life — so a failure is read off
           Api._degraded, the offline copy stands in until a live list
           arrives, and the asking-again is a plain fetch of its own that
           leaves the shared promise and _degraded (which the archive's
           offline notice reads) alone. */
        let lastGood = null;
        let standIn = [];
        let askedShared = false;
        function fetchEvents() {
            if (!askedShared) {
                askedShared = true;
                return Api.getEvents().then(list => {
                    if (Api._degraded && Api._degraded.has("event data")) {
                        standIn = Array.isArray(list) ? list : [];
                        throw new Error("offline copy");
                    }
                    return list;
                });
            }
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 15000);
            return fetch("/.netlify/functions/events", { signal: controller.signal })
                .then(res => {
                    if (!res.ok) throw new Error(`events fetch failed: ${res.status}`);
                    return res.json();
                })
                .then(d => Api._unpack(d))
                .finally(() => clearTimeout(timer));
        }
        let asking = false;
        async function draw() {
            if (!events) {
                asking = true;
                events = fetchEvents().then(
                    list => { asking = false; lastGood = list; return list; },
                    () => { asking = false; events = null; return lastGood || standIn; }
                );
            }
            const list = await events;
            const now = Date.now();
            const on = (Array.isArray(list) ? list : []).concat(articleSpots(), guideSpots(), customSpots())
                .filter(ev => live(ev, now))
                // The Warren's order first (27 Oct 2026), as on the landing page.
                .sort((a, b) => (place(a) - place(b))
                    || (time(a.spotlightFrom) || 0) - (time(b.spotlightFrom) || 0)
                    || String(a.title || "").localeCompare(String(b.title || "")));
            const next = JSON.stringify(on.map(ev => [ev.id, thumb(ev), ev.spotlightCaption || "", ev.spotlightColour || "", homeAt(ev) || "", ev.title || "", ev.slug || "", ev._link || ""]));
            // The opening view's strip shows the same slides (30 Oct 2026).
            openingSpot.update(on);
            if (!on.length) {
                if (isOpen()) setOpen(false);
                drawer.hidden = true;
                card.replaceChildren();
                key = "";
                focused = false;
                clearTimeout(turn);
                return;
            }
            if (next !== key) {
                const was = card.querySelector(".welcome-promo-slide.is-shown");
                const wasId = was ? was.dataset.id : "";
                const hadFocus = card.contains(document.activeElement);
                const frame = document.createElement("div");
                frame.className = "spotlight-frame";
                frame.append(...on.map(slide));
                if (on.length > 1) {
                    const dots = document.createElement("span");
                    dots.className = "welcome-promo-dots";
                    on.forEach((ev, i) => {
                        const d = document.createElement("button");
                        d.type = "button";
                        d.className = "welcome-promo-dot";
                        d.setAttribute("aria-label", `Show spotlight ${i + 1} of ${on.length}`);
                        d.addEventListener("click", () => {
                            paused = true;
                            clearTimeout(turn);
                            show(i);
                        });
                        dots.appendChild(d);
                    });
                    frame.appendChild(dots);
                }
                card.replaceChildren(frame);
                key = next;
                const keep = on.findIndex(ev => ev.id === wasId);
                show(keep >= 0 ? keep : 0);
                if (hadFocus && keep >= 0) {
                    const shown = card.querySelector(".welcome-promo-slide.is-shown");
                    if (shown) shown.focus({ preventScroll: true });
                }
                focused = card.contains(document.activeElement) && shownFocus(document.activeElement);
                schedule();
            }
            drawer.hidden = false;
        }

        // A mouse and keyboard focus hold the turns, a finger doesn't (27 Oct
        // 2026): see startSpotlight in js/welcome.js.
        card.addEventListener("pointerenter", e => { pointer = e.pointerType !== "touch"; });
        card.addEventListener("pointerleave", () => { pointer = false; });
        card.addEventListener("focusin", e => { focused = shownFocus(e.target); });
        card.addEventListener("focusout", e => { if (!card.contains(e.relatedTarget)) focused = false; });
        if (reduced && typeof reduced.addEventListener === "function") reduced.addEventListener("change", schedule);

        // No stopPropagation here: the menu's own outside-click closer is
        // what puts the menu away when this tab is pressed.
        spine.addEventListener("click", () => {
            const open = !isOpen();
            setOpen(open);
            if (open) {
                const shown = card.querySelector(".welcome-promo-slide.is-shown");
                if (shown) shown.focus({ preventScroll: true });
            }
        });

        // Capture phase, because the menu's spine stops its click from
        // bubbling — and pressing it has to put this card away too.
        document.addEventListener("click", e => {
            if (isOpen() && !drawer.contains(e.target)) setOpen(false);
        }, true);

        registerEscapeLayer(
            () => isOpen() ? [drawer] : [],
            () => { setOpen(false); spine.focus({ preventScroll: true }); }
        );

        draw();
        setInterval(draw, RECHECK_MS);
        // The articles come on their own request (js/articles.js): drawn in when they land.
        if (window.Articles) Articles.onLoad(() => draw());
        if (window.Guides) Guides.onLoad(() => draw());
        // The custom spotlights with the settings this page reads anyway (29 Nov 2026; see takeCustoms).
        Api.getSiteSettings().then(s => { if (takeCustoms(s)) draw(); }, () => {});
        /* And again every three minutes with the events (below): the plain
           address, the edge's twenty-second copy every page shares. A failed
           read keeps the last good list. */
        let customAsk = false;
        function refreshCustoms(fresh) {
            if (customAsk) return Promise.resolve();
            customAsk = true;
            customAskedAt = performance.now();
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 15000);
            // `fresh`: past the edge's older copy, one every ten seconds that everybody shares, as the gate asks.
            return fetch("/.netlify/functions/settings" + (fresh === true ? "?fresh=" + Math.floor(Date.now() / 10000) : ""), { signal: controller.signal })
                .then(res => (res.ok ? res.json() : null))
                .then(s => { if (s && typeof s.landingState === "string") takeCustoms(s); }, () => {})
                .finally(() => { clearTimeout(timer); customAsk = false; });
        }

        /* AND ON THE MINUTE (26 Dec 2026, the bug scan): the answer says when a
           slide next starts or ends (changesAt, within ten minutes of it;
           spotlightsChangeAt in _custom-spotlights.js), and this asks again
           then, up to eight seconds apart from everyone else. One already past
           is an old copy, or a clock that is out: asked again three times at
           most, then left to the three minutes. */
        function watchChange(s) {
            const at = typeof s.changesAt === "string" ? Date.parse(s.changesAt) : NaN;
            if (at !== changeAt) { changeAt = at; lateAsks = 0; }
            clearTimeout(changeTimer);
            const wait = at - Date.now();
            if (!(wait < 15 * 60 * 1000) || (wait <= 0 && ++lateAsks > 3)) return;
            changeTimer = setTimeout(askChange, (wait > 0 ? wait + 1500 : 10000) + Math.random() * 8000);
        }
        function askChange() {
            changeDue = document.hidden;
            if (!changeDue) refreshCustoms(true).then(draw);
        }
        /* A tab looked at again, whose timers may have stood still: one ask, a
           minute after the last at the soonest (ten seconds if a change came
           while it was away), however often it is switched. */
        document.addEventListener("visibilitychange", () => {
            clearTimeout(backTimer);
            if (document.hidden) return;
            const left = (changeDue ? 10000 : 60000) - (performance.now() - customAskedAt);
            if (left > 0 && !changeDue) return;
            backTimer = setTimeout(askChange, Math.max(0, left) + Math.random() * 3000);
        });

        /* FROM THE SERVER AGAIN, EVERY THREE MINUTES (30 Oct 2026, the bug
           scan), as the landing page does (refreshSpotlightEvents in
           js/welcome.js). A good answer was kept for the life of the page,
           so the 20-second recheck only re-read it: a spotlight ticked,
           unticked, recaptioned or reordered in the Warren never reached a
           homepage left open. One plain GET every three minutes, none while
           the tab is hidden or an ask is already out; a failed one keeps
           the last good list (draw's own rule) and is asked again at the
           next recheck. */
        setInterval(() => {
            if (document.hidden || asking || !events) return;
            events = null;
            Promise.all([refreshCustoms(), refreshArticles(), refreshGuides()]).then(draw);
        }, 3 * 60 * 1000);
    })();

    /* The side menu's Mazes and Events rows (30 Oct 2026): the same as
       pressing the tab, and then the section if one is named, so the menu and
       the two rows of tabs can never disagree about what each does. */
    function showArchiveView(top, sub) {
        showOpening = false;
        topView = top;
        if (sub && top === "mazes") mazesSub = sub;
        else if (sub) {
            eventsSub = sub;
            eventsSubTouched = true;
        }
        showFeatured = false;
        showWhatsNew = false;
        showTimeline = false; showArticles = false;
        showFurni = false;
        furniFilter = null;
        searchInput.value = "";
        query = "";
        render();
    }

    // Switches straight to that category, keeping whichever sub-filter was
    // last picked for it (defaulting to the first one) — clicking the
    // already-active button is a no-op rather than toggling back to a
    // featured state, now that #featured-mazes-btn is the only way there.
    topNavBtns.forEach(btn => {
        // Which of the two categories people actually browse.
        btn.dataset.track = "tab";
        btn.dataset.trackLabel = btn.dataset.top || "";
        btn.addEventListener("click", () => {
            /* The tab already showing, its list on screen, goes back to the
               opening view (30 Oct 2026, the owner's). From the opening view,
               or from a layer over the list, it goes to the tab as before. */
            const onItsList = !showOpening && btn.dataset.top === topView
                && !showFeatured && !showWhatsNew && !showTimeline && !showArticles && !showFurni && !furniFilter;
            if (onItsList) { showOpeningView(); return; }
            showOpening = false;
            topView = btn.dataset.top;
            showFeatured = false;
            showWhatsNew = false;
            showTimeline = false; showArticles = false;
            showFurni = false;
            furniFilter = null;
            searchInput.value = "";
            query = "";
            render();
        });
    });

    /* Back to the opening view: the tab already showing pressed again, the
       window's title, the menu's Home row. Every layer off, the search
       cleared, and the view from its top. */
    function showOpeningView() {
        showOpening = true;
        showFeatured = false;
        showWhatsNew = false;
        showTimeline = false; showArticles = false;
        showFurni = false;
        furniFilter = null;
        searchInput.value = "";
        query = "";
        render();
        const results = document.querySelector(".home-results");
        if (results) results.scrollTop = 0;
    }
    if (archiveHomeBtn) archiveHomeBtn.addEventListener("click", showOpeningView);

    /* Dark mode's bulb (30 Oct 2026, the owner's). The page's <head> already
       put the remembered choice on <html> before the first paint and left
       window.__mrSetDark to change it; this only keeps the button's state
       and the label js/track.js counts it under in step. Under Frost (the
       Christmas palette) the same switch is LIGHT mode, so the words follow
       whichever it is (__mrDarkIsLight). */
    const darkToggle = document.getElementById("dark-toggle");
    if (darkToggle && window.__mrSetDark) {
        const showDark = () => {
            const on = window.__mrDarkOn();
            const name = window.__mrDarkIsLight() ? "Light mode" : "Dark mode";
            darkToggle.setAttribute("aria-pressed", String(on));
            darkToggle.setAttribute("aria-label", name + (on ? ": on" : ": off"));
            darkToggle.title = on ? name + " off" : name;
            // What the NEXT press does, which is what track.js reads on it.
            darkToggle.dataset.trackLabel = on ? "off" : "on";
        };
        showDark();
        let pressing = false;
        darkToggle.addEventListener("click", () => {
            pressing = true;
            window.__mrSetDark(!window.__mrDarkOn());
            // After track.js has read the label for this press.
            setTimeout(() => { pressing = false; showDark(); }, 0);
        });
        // The palette can change under the page (a skin's window opening), and
        // so can the switch itself, pressed in another tab (31 Oct 2026; the
        // head script's storage listener moves data-dark / data-light). Not
        // for this tab's own press, which waits for track.js as above: the
        // observer would otherwise turn the label before it is read.
        try { new MutationObserver(() => { if (!pressing) showDark(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-dark", "data-light"] }); } catch (e) { /* old browser: the label waits for the next press */ }
    }

    // Sub-row buttons just change the filter within whichever top category
    // is active — no toggle-off, one of the 3 is always selected. Also
    // drops back out of the featured view, same as switching top category.
    subNavBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            const value = btn.dataset.subValue;
            if (!value) return;
            showOpening = false;
            if (topView === "mazes") mazesSub = value;
            else if (topView === "events") {
                eventsSub = value;
                eventsSubTouched = true;
            }
            showFeatured = false;
            showWhatsNew = false;
            showTimeline = false; showArticles = false;
            showFurni = false;
            furniFilter = null;
            searchInput.value = "";
            query = "";
            render();
        });
    });

    // The one way into the featured view — stays active until a sub-nav
    // filter or a top-nav category click above drops back to normal
    // browsing (see their own handlers).
    // A real toggle now — clicking while already active just flips
    // showFeatured back off, which on its own already returns to whichever
    // mazesSub/eventsSub was last selected (neither one gets touched while
    // showFeatured is on) and restores the search row via updateSearchWrap.
    featuredMazesBtn.addEventListener("click", () => {
        showFeatured = !showFeatured;
        // The two layered views are alternatives, not a stack: the featured
        // panel covers the list What's New would be writing into. The
        // Timeline too, which was missed: opening Featured from it left the
        // Timeline drawn underneath, waiting when Featured was closed.
        if (showFeatured) { showWhatsNew = false; showTimeline = false; showArticles = false; showFurni = false; furniFilter = null; }
        searchInput.value = "";
        query = "";
        render();
    });

    /* What's New is a toggle over whatever is underneath, so leaving it puts
       the visitor back exactly where they were — the same shape as the
       featured button above, and for the same reason. The search box is
       cleared on the way in and out: a term typed against the archive is
       rarely the one you want against a list of twelve. */
    /* Its own function rather than a click handler's body, because the side
       menu now needs to do exactly this and there must not be two versions
       of "what What's New does". The button itself is gone from the markup
       — the menu replaced it — but the wiring below is kept and guarded, so
       putting it back anywhere is a line of HTML. */
    function toggleWhatsNew() {
        showWhatsNew = !showWhatsNew;
        // One view at a time: all three write into the same panel.
        if (showWhatsNew) { showFeatured = false; showTimeline = false; showArticles = false; showFurni = false; furniFilter = null; }
        searchInput.value = "";
        query = "";
        render();
    }

    if (whatsNewBtn) {
        whatsNewBtn.dataset.track = "whats-new";
        whatsNewBtn.addEventListener("click", toggleWhatsNew);
    }

    if (timelineBtn) {
        timelineBtn.dataset.track = "timeline";
        timelineBtn.addEventListener("click", () => {
            showTimeline = !showTimeline;
            if (showTimeline) { showFeatured = false; showWhatsNew = false; showArticles = false; showFurni = false; furniFilter = null; }
            searchInput.value = "";
            query = "";
            render();
            // The timeline opens on the newest year, and the panel may be
            // holding the scroll position of whatever list was in it.
            const results = document.querySelector(".home-results");
            if (results) results.scrollTop = 0;
        });
    }

    /* Browse by furni. Same toggle shape as the two above it, with one extra
       job: pressing it while a furni's mazes are being shown steps BACK to
       the list of furni rather than out of the view altogether, because that
       listing is one level inside this one, not beside it. */
    if (furniBtn) {
        furniBtn.dataset.track = "furni-browse";
        furniBtn.addEventListener("click", () => {
            if (furniFilter) {
                furniFilter = null;
                showFurni = true;
            } else {
                showFurni = !showFurni;
            }
            if (showFurni) { showFeatured = false; showWhatsNew = false; showTimeline = false; showArticles = false; }
            searchInput.value = "";
            query = "";
            render();
            const results = document.querySelector(".home-results");
            if (results) results.scrollTop = 0;
        });
    }

    /* The menu's Articles row (11 Dec 2026, the owner's): the list in the
       frame, a toggle as the Timeline's row is. */
    function toggleArticles() {
        showArticles = !showArticles;
        // Asked for again if the last read failed, as opening Guides does (18 Dec 2026, the bug scan).
        if (showArticles && window.Articles && !Articles.loaded() && Articles.failed()) Articles.load();
        if (showArticles) { showFeatured = false; showWhatsNew = false; showTimeline = false; showFurni = false; furniFilter = null; }
        searchInput.value = "";
        query = "";
        render();
        const results = document.querySelector(".home-results");
        if (results) results.scrollTop = 0;
    }
    // The article window's "See all articles" (js/articles.js, showFrameList): on, never toggled off.
    document.addEventListener("mazerats:articles-list", () => { if (!showArticles) toggleArticles(); });

    // Sits on top of #featured-mazes-btn's own header strip (see its CSS)
    // rather than inside it, so this click is its own event, not a bubble
    // off the button underneath — no stopPropagation needed.
    featuredRefreshBtn.addEventListener("click", refreshFeaturedList);

    /* "Clear filter": the search box emptied (which is where every filter
       lives — see withFilter), and a furni listing let go of, back to the
       plain archive in whichever tab and view was underneath. The address
       loses its ?q= with it, through render's syncSearchToUrl. */
    const clearFilterBtn = document.getElementById("clear-filter-btn");
    if (clearFilterBtn) {
        clearFilterBtn.addEventListener("click", e => {
            searchInput.value = "";
            query = "";
            let backToBrowser = false;
            if (furniFilter) {
                backToBrowser = leaveFurniFilter();
                if (!backToBrowser) showFurni = false;
            }
            render();
            const results = document.querySelector(".home-results");
            if (results && !backToBrowser) results.scrollTop = 0;
            // No keyboard popped over the archive by a finger (10 Oct 2026).
            if (!pressWasTouch(e)) searchInput.focus({ preventScroll: true });
        });
    }

    // Restore-only now (see .chrome-frame-minimize-toggle's own opacity
    // rule in style.css — it's invisible and inert whenever not minimized,
    // so this only ever fires from the minimized state) — same exit as
    // pressing "FEATURED MAZES" again.
    chromeFrameMinimizeToggle.addEventListener("click", () => {
        // Belt and braces behind the inert in setFeaturedPanelState: with
        // the list already showing there is nothing to restore, and this
        // must not empty the search box for nothing.
        if (!showFeatured) return;
        showFeatured = false;
        searchInput.value = "";
        query = "";
        render();
        // This strip has just gone inert under the focus it held, so hand
        // focus to the button that reopens the panel rather than to <body>.
        featuredMazesBtn.focus({ preventScroll: true });
    });

    modalClose.addEventListener("click", closeModal);
    /* The backdrop closes the window only when the WHOLE press was on it.
       A click's target is the nearest common ancestor of where the press
       went down and where it came up, so a drag that began on the window
       (selecting the description, dragging a photo frame or furni card —
       both live inside this overlay — past its edge) and ended on the
       backdrop was reported as a click on the overlay itself and shut the
       window mid-gesture. Remember where the press started and require
       both ends on the overlay. */
    let overlayPressTarget = null;
    modalOverlay.addEventListener("pointerdown", e => {
        overlayPressTarget = e.target;
    });
    modalOverlay.addEventListener("click", e => {
        const pressedOnBackdrop = overlayPressTarget === modalOverlay;
        overlayPressTarget = null;
        if (e.target === modalOverlay && pressedOnBackdrop) closeModal();
    });
    // The window's filter chips — tags, difficulty, hotel, "More by".
    modalOverlay.addEventListener("click", e => {
        const chip = e.target.closest("[data-filter-key]");
        if (!chip || !modalOverlay.contains(chip)) return;
        applyFilterChip(chip.dataset.filterKey, chip.dataset.filterValue, modalItem);
    });
    oldVersionsPill.addEventListener("click", toggleOldVersions);
    galleryPrev.addEventListener("click", () => { moveRoom(activeIndex - 1); restartAutoAdvance(); });
    galleryNext.addEventListener("click", () => { moveRoom(activeIndex + 1); restartAutoAdvance(); });
    modalGalleryImg.addEventListener("click", openLightbox);

    lightboxClose.addEventListener("click", closeLightbox);
    lightboxImg.addEventListener("click", closeLightbox);
    lightboxOverlay.addEventListener("click", e => {
        if (e.target === lightboxOverlay) closeLightbox();
    });
    lightboxPrev.addEventListener("click", () => moveRoom(activeIndex - 1));
    lightboxNext.addEventListener("click", () => moveRoom(activeIndex + 1));

    /* Escape, one layer per press, front-most first — the picture over the
       modal, then the tab pulled out of it, then the modal — through the
       one shared rule in js/site.js (EscapeLayers) rather than this
       listener's own if/else chain, which only knew about the three layers
       in this file and could not see the console or the photo frames
       sitting in front of them. */
    function registerEscapeLayer(elements, close) {
        if (window.EscapeLayers) window.EscapeLayers.register({ elements, close });
    }

    registerEscapeLayer(
        () => lightboxOverlay.classList.contains("open") ? [lightboxOverlay] : [],
        () => closeLightbox()
    );
    if (actionsDrawer && actionsSpine) {
        registerEscapeLayer(
            () => actionsOpen() && modalOverlay.classList.contains("open") ? [actionsDrawer] : [],
            () => { setActionsOpen(false); actionsSpine.focus({ preventScroll: true }); }
        );
    }
    registerEscapeLayer(
        () => modalOverlay.classList.contains("open") && !modalOverlay.classList.contains("closing") ? [modalOverlay] : [],
        () => closeModal()
    );
    // Photo frames and furni cards float over everything and can be open
    // several at once; Escape takes them down one at a time, front first.
    registerEscapeLayer(() => openPhotoFrames.slice(), frame => closePhotoFrame(frame));
    registerEscapeLayer(() => openFurniCards.slice(), card => closeFurniCard(card));
    /* The two daily games keep their own Escape listeners in js/guess.js
       and js/oddoneout.js. Registered here so they take part in the same
       ordering — the shared listener stops the event once it acts, so theirs
       never fire as well — and closed through their own X, which runs
       exactly the close() those listeners would have. */
    ["guess", "odd"].forEach(name => {
        const overlay = document.getElementById(`${name}-overlay`);
        const x = document.getElementById(`${name}-close`);
        if (!overlay || !x) return;
        registerEscapeLayer(
            () => overlay.classList.contains("open") ? [overlay] : [],
            () => x.click()
        );
    });

    document.addEventListener("keydown", e => {
        if (!modalOverlay.classList.contains("open")) return;
        /* The arrows only belong to the gallery while the visitor is in
           the window (or its lightbox) — not while typing in a field, and
           not while focus is in something drawn over it, like the console
           (z 200) whose forms were flipping the rooms behind them with
           every cursor move. EscapeLayers keeps its ordering to itself, so
           where focus is stands in for "what is on top". Focus on <body>
           (nothing focused, e.g. after a click on plain page) still counts
           as the window, as it did before. */
        const focusEl = document.activeElement;
        const typing = focusEl && (focusEl.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(focusEl.tagName));
        const inWindow = !focusEl || focusEl === document.body
            || modalOverlay.contains(focusEl) || lightboxOverlay.contains(focusEl);
        /* ...but not from the controls the room change itself rebuilds or
           that float over the window. An arrow on a furni tile, an older
           version's thumbnail or the pill flipped the room, the rebuild
           threw the focused element away (focus fell to <body>) and left
           any open furni card describing a room no longer shown. Frames and
           cards are drawn over the window; arrows there are theirs, not
           the gallery's. */
        const ownArrows = focusEl && focusEl.closest &&
            focusEl.closest("#furni-strip, #old-versions-rail, #old-versions-pill, .photo-frame, .furni-card");
        if (activeGallery && !typing && inWindow && !ownArrows) {
            if (e.key === "ArrowLeft") { moveRoom(activeIndex - 1); restartAutoAdvance(); }
            if (e.key === "ArrowRight") { moveRoom(activeIndex + 1); restartAutoAdvance(); }
        }
        /* No Tab handling here any more. This window kept its own focus trap,
           and it leaked on desktop: it chose "first" and "last" from a
           selector that still matched hidden controls and tabindex=-1 ones
           (the furni row's end arrows, a thumbnail inside a collapsed
           panel), so a Tab from the true last control was never seen as the
           end and walked straight out behind the overlay. js/site.js now
           keeps ONE trap for every aria-modal dialog on the page, which
           knows what is actually visible; this window relies on that. */
    });

    /* ---------- opening a maze or an event from its address ----------

       /maze/<slug> and /event/<slug> are the window's own addresses (see
       "the modal and the Back button"): the share function serves this page
       there, and this opens the window the address names. The old forms,
       /home#maze-<id> and /home#event-<id>, are still honoured — every link
       made before clean addresses used them — and are rewritten to the clean
       address once open.

       `how` is "load" for the address the page loaded with, "hashchange"
       when something on the page followed an old #hash link, and "history"
       for Back and Forward; the window's history handling treats the three
       differently. */
    function findRecord(kind, key) {
        const list = kind === "event" ? EVENTS : ROOMS;
        return list.find(r => window.RecordAddress.matches(r, key)) || null;
    }

    function openRecord(kind, record, opts) {
        /* Over the opening view, it opens where it is and the view stays
           under it (30 Oct 2026): the visit starts there, a shared link
           included, and closing the window leaves the visitor on it. */
        if (showOpening) {
            openModal(normalize(record, kind === "event"), opts);
            return;
        }
        // A maze can sit in any of the three maze tabs, and a link to one
        // should not depend on which tab happens to be showing. Switch to
        // the list it actually lives in before opening it, so closing the
        // modal leaves the visitor somewhere that contains it.
        /* Events the same way (3 Oct 2026): they opened over whatever was
           showing, so closing one from a link left the visitor on Mazes, or
           on an Events tab that did not list it. The sub follows sourceItems'
           own split; marked touched because resolvedEventsSub would
           otherwise turn an untouched "archive" into Past when nothing is
           scheduled. */
        if (kind === "event") {
            topView = "events";
            eventsSub = isUpcomingTabEvent(record) ? "upcoming" : eventStatus(record) === "past" ? "past" : "archive";
            eventsSubTouched = true;
        } else {
            topView = "mazes";
            mazesSub = isCollabRoom(record) ? "collab" : roomStatus(record) === "closed" ? "archived" : "open";
        }
        showFeatured = false;
        /* And out of the layered views, as applyFilterChip does. Switching
           the tab underneath them changed nothing on screen: What's New,
           the Timeline and the furni browser each draw over the tab, so a
           link or a Back step opened the maze over whichever of them was
           up, and closing it left the visitor somewhere that did not list
           it. The search is left alone — a filter the visitor typed is
           theirs to clear. */
        showWhatsNew = false;
        showTimeline = false; showArticles = false;
        showFurni = false;
        furniFilter = null;
        render();
        openModal(normalize(record, kind === "event"), opts);
    }

    /* The record the share function served this page for, by id (its
       <meta name="mazerats:record">, see netlify/functions/share.js). The
       address is matched first; this is for when it cannot be — the archive
       list is edge-cached for a minute, so a maze renamed a moment ago still
       carries its old address in it, and the offline copy carries none. The
       id is the one thing that never changes. */
    function servedRecord(kind) {
        const tag = document.querySelector('meta[name="mazerats:record"]');
        const m = tag && /^(maze|event|guide):(.+)$/.exec(tag.getAttribute("content") || "");
        if (!m || m[1] !== kind) return null;
        const record = (kind === "event" ? EVENTS : ROOMS).find(r => r.id === m[2]);
        if (!record) return null;
        // With the address the page was served at, which the server has
        // just confirmed is current — the list's copy is the stale one, and
        // writing it into the address bar would send the visitor back to
        // the old address.
        const asked = addressedRecord();
        return asked ? { ...record, slug: asked.key } : record;
    }

    /* ---------- a dead link gets a note (29 Sept 2026) ----------

       /maze/<slug> or /event/<slug> naming nothing used to land on the plain
       archive with no word about why: the visitor followed a link to a
       particular maze and got the front page, which reads as the site
       having ignored them. Now a short note says the thing isn't here.

       WHEN TO BELIEVE IT. The share function marks a plain miss (404) by
       serving the page as "Not in the archive" — read here from og:title,
       once, at start-up, before PageMeta puts the archive's own tags back.
       A deleted record's address (410) and a database outage (200) are both
       served as the untagged archive and cannot be told apart from the
       markup, so for those the page's own answer decides: no match in the
       LIVE archive means it is not there. On the offline copy
       (Api._degraded) nothing has an address to match, so a miss there
       proves nothing and says nothing — the offline notice is already
       explaining why the archive is short.

       Guides are not handled here: /guides/<unknown> opens the guides
       window, which already says "That guide isn't available" inside it
       (see draw in js/guides.js).

       ONCE. It is only ever called for the address the page loaded with,
       and that address is replaced with /home in the same breath (see
       openFromAddress), so Back and Forward never come back to a dead
       address to trip it again, and a reload is a reload of /home. (An old
       #maze-/#event- hash naming nothing is also told when followed on the
       page, and its hash cleared the same way — 3 Oct 2026.)

       role=status, polite, and it never takes focus: the visitor has not
       asked it anything, and the archive under it is what they should be
       moving on to. Built on .saved-note — the fixed note at the foot of the
       screen that phones and desktops both already see — with a close ×,
       and it leaves by itself after a while unless it is being used. */
    const SERVED_AS_MISSING = (() => {
        const og = document.querySelector('meta[property="og:title"]');
        return !!(og && /^Not in the archive$/.test(og.getAttribute("content") || ""));
    })();

    /* Whether the list a record of this kind lives in came from the live
       archive (5 Oct 2026, the bug scan): any degraded list counted, so the
       events list being down meant a deleted maze's address was never
       called missing, and never put back to /home. */
    function liveListFor(kind) {
        const label = kind === "event" ? "event data" : "room data";
        const d = Api._degraded, s = Api._stored;
        return !(d && d.has(label)) && !(s && s.has(label));
    }

    /* Offline, from the saved copy (4 Nov 2026, the bug scan): a maze added
       since the visitor's last visit is simply not in it. That proves nothing,
       so the address stays for "Try again" to open, and the note says why. */
    function savedListFor(kind) {
        const s = Api._stored;
        return !!(s && s.has(kind === "event" ? "event data" : "room data"));
    }

    function tellAddressMissing(kind) {
        const liveArchive = liveListFor(kind);
        const saved = !SERVED_AS_MISSING && savedListFor(kind);
        if (!SERVED_AS_MISSING && !liveArchive && !saved) return;
        const what = kind === "event" ? "event" : "maze";

        const show = () => {
            const old = document.getElementById("missing-note");
            if (old) old.remove();
            const note = document.createElement("div");
            note.className = "saved-note missing-note";
            note.id = "missing-note";
            note.setAttribute("role", "status");
            note.setAttribute("aria-live", "polite");
            note.innerHTML = `
                <p class="saved-note-text missing-note-text"></p>
                <button type="button" class="missing-note-close" aria-label="Dismiss this note">&times;</button>`;
            document.body.appendChild(note);
            /* The words go in a moment after the region itself: a live
               region that arrives already holding its text is announced by
               some screen readers and silently skipped by others. */
            const text = note.querySelector(".missing-note-text");
            setTimeout(() => {
                text.textContent = saved
                    ? `That ${what} isn't in your saved copy of the archive. This link will open it once you're back online.`
                    : `That ${what} isn't in the archive. It may have been renamed or removed.`;
            }, 60);

            let timer = null;
            const close = () => {
                clearTimeout(timer);
                if (!note.isConnected || note.classList.contains("is-out")) return;
                note.classList.add("is-out");
                // On a timer, not animationend — see tellWhereSavedGo.
                setTimeout(() => note.remove(), 240);
            };
            note.querySelector(".missing-note-close").addEventListener("click", close);
            /* Twelve seconds is long enough to read one sentence twice. Held
               while the pointer or focus is on it, so it never vanishes from
               under somebody reaching for the ×. */
            const arm = () => { clearTimeout(timer); timer = setTimeout(close, 12000); };
            note.addEventListener("pointerenter", () => clearTimeout(timer));
            note.addEventListener("pointerleave", arm);
            note.addEventListener("focusin", () => clearTimeout(timer));
            note.addEventListener("focusout", arm);
            arm();
        };

        // Not over the loading screen: it waits for hideLoader if that is
        // still up (see pendingMissingNote).
        if (loaderGone || !loaderEl || loaderEl.dataset.done) show();
        else pendingMissingNote = show;
    }

    function openFromAddress(how) {
        if (!dataLoaded) return;
        // Mid-way through stepping back off a closed modal's entries: the
        // address about to be left is not a request to open anything.
        if (pendingBack) return;
        const asked = addressedRecord();
        if (!asked) return;
        const match = findRecord(asked.kind, asked.key) || (how === "load" && !asked.legacy && servedRecord(asked.kind));
        if (!match) {
            /* Nothing here by that name: removed, or a draft of an address.
               The share function has already said so to anything reading the
               page's tags; the visitor gets the archive, at its own address
               rather than one naming something that is not in it — and with
               the archive's own title and canonical, not "Not in the
               archive" or the missing maze's, which would otherwise stay
               for the rest of the visit (and be saved as the page's own by
               the next window that borrows them). */
            /* Only when the miss proves something (3 Oct 2026). On the
               offline copy (Api._degraded) nothing matches, so a valid shared
               /maze/<slug> was rewritten to /home and lost — and the offline
               notice's "Try again", a reload, then reloaded /home. The same
               test tellAddressMissing makes: the share function's own 404,
               or a miss in the live archive. */
            const liveArchive = liveListFor(asked.kind);
            const missProven = liveArchive || (!asked.legacy && SERVED_AS_MISSING);
            /* A dead old #maze-/#event- hash too (3 Oct 2026), on load or
               when followed on the page: it was left in place, so the
               address still named a record, onModalAddress stayed true and
               writeSearchToUrl never wrote the search again. archiveAddress
               is the path without the hash; the page's tags are already the
               archive's, so PageMeta is left alone for it. */
            if (asked.legacy && missProven && (how === "load" || how === "hashchange")) {
                try { history.replaceState(history.state, "", archiveAddress()); } catch (e) { /* fine */ }
                tellAddressMissing(asked.kind);
            }
            if (how === "load" && !asked.legacy && missProven) {
                /* With the search the link carried, which the list below
                   is already filtered by (30 Sept 2026). archiveSearch is
                   only filled in when a window opens, so a dead
                   /maze/x?q=… came out as a bare /home over a filtered
                   list, and a reload lost the filter. */
                archiveSearch = location.search;
                try { history.replaceState(history.state, "", archiveAddress()); } catch (e) { /* fine */ }
                if (window.PageMeta) {
                    window.PageMeta.set("unknown-address", null, null);
                    window.PageMeta.restore("unknown-address");
                }
                // And says so, rather than leaving the visitor to wonder
                // why their link showed the front page.
                tellAddressMissing(asked.kind);
            } else if (how === "load" && !asked.legacy && savedListFor(asked.kind)) {
                tellAddressMissing(asked.kind);
            }
            return;
        }
        const url = modalAddress(normalize(match, asked.kind === "event"));
        // Already showing exactly this: nothing to open, but an old #hash
        // form still gets the clean address.
        if (modalOverlay.classList.contains("open") && !modalOverlay.classList.contains("closing")
            && shownModalAddress === url) {
            if (asked.legacy) {
                archiveSearch = location.search;
                try { history.replaceState(history.state, "", url); } catch (e) { /* fine */ }
            }
            return;
        }
        openRecord(asked.kind, match, { fromAddress: how });
    }

    window.addEventListener("hashchange", () => {
        if (LEGACY_HASH.test(location.hash)) openFromAddress("hashchange");
    });

    /* A link on this page to a maze's or an event's address — the header's
       upcoming-event ticker, a guess's "See it in the archive", a guide —
       opens the window here rather than loading the whole archive again to
       show the same thing. A new tab, or a record this page does not have,
       is left to the browser. */
    document.addEventListener("click", e => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest && e.target.closest("a[href]");
        if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
        let dest;
        try { dest = new URL(a.href, location.href); } catch (err) { return; }
        if (dest.origin !== location.origin) return;
        const p = window.RecordAddress.parse(dest.pathname);
        /* An article's address (2 Nov 2026): its window, here (a spotlight
           slide, a news post's link, an article named in a description). */
        if (p && p.kind === "article" && window.Articles) {
            e.preventDefault();
            /* From inside the room window, which sits over the article's: it
               shuts first, as for its "Read the article" chip, and its entry
               stays under the article's. */
            if (modalOverlay.classList.contains("open") && !modalOverlay.classList.contains("closing")) {
                closeModal({ fromHistory: true, keepFocus: true, handOff: true });
            }
            Articles.open(p.key);
            return;
        }
        if (!p || (p.kind !== "maze" && p.kind !== "event") || !dataLoaded) return;
        const match = findRecord(p.kind, p.key);
        if (!match) return;
        e.preventDefault();
        openRecord(p.kind, match, {});
    });

    /* Links written into a description (30 Sept 2026, the owner's): the
       maze:, event: and guide: links GuideText makes, by the data-guide-*
       it gives them. A maze or an event opens in this same window, in
       place. A guide opens in the Guides window — which sits UNDER the room
       window, so the room window shuts first, without stepping back: its
       entry stays, the guide's goes on top, and Back (or closing the guide)
       lands on the maze's address and opens it again. Anything this page
       cannot show — a record not in the list, the guides not loaded — and
       a new tab are left to the browser, which loads the address. */
    modalDesc.addEventListener("click", e => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest && e.target.closest("[data-guide-maze], [data-guide-event], [data-guide-guide]");
        if (!a) return;
        const guideId = a.dataset.guideGuide;
        if (guideId) {
            const G = window.Guides;
            if (!G || !G.loaded() || !G.list().some(g => window.RecordAddress.matches(g, guideId))) return;
            e.preventDefault();
            closeModal({ fromHistory: true, keepFocus: true, handOff: true });
            G.open(guideId);
            return;
        }
        const kind = a.dataset.guideMaze ? "maze" : "event";
        const match = dataLoaded && findRecord(kind, a.dataset.guideMaze || a.dataset.guideEvent);
        if (!match) return;
        e.preventDefault();
        openRecord(kind, match, {});
    });

    // For the other windows on this page (js/guides.js) that name a maze or
    // an event and want it opened the way a click opens one.
    // opts.fromGuides: the Guides window has closed and left its own
    // history entry for this window to take over (see syncModalHistory).
    window.ArchiveRecords = {
        open(kind, key, opts) {
            const match = dataLoaded && findRecord(kind, key);
            if (!match) return false;
            openRecord(kind, match, opts && opts.fromGuides ? { fromAddress: "guides" } : {});
            afterModalClose = opts && typeof opts.onClose === "function" ? opts.onClose : null;
            return true;
        },
        // The record itself, once the archive is here (2 Nov 2026: an article's event button).
        find: (kind, key) => (dataLoaded && findRecord(kind, key)) || null,
        // Whether find's null means "not in the archive" (13 Dec 2026: a guide's linked pill).
        loaded: () => !!dataLoaded
    };

    render();

    // A derived status is only as fresh as the last render: an event that
    // starts at 19:00 was still showing its "Upcoming" pill at 19:05 on a
    // page that had been sitting open since 18:00, because nothing had asked
    // the question again. This re-checks on a timer and re-renders only when
    // a status has actually moved, so an open listing flips to LIVE by
    // itself (and to Past when the event ends) without a reload.
    //
    // Held off while the modal is open, so the list behind it never rebuilds
    // out from under someone reading it — the next tick after it closes
    // picks the change up.
    let lastStatusSignature = null;

    function eventStatusSignature() {
        return EVENTS.map(e => `${e.id}:${eventStatus(e)}`).join("|");
    }

    /* The open window's own badge, brought up to date in place. The list
       waits for the window to close, but the window itself was left saying
       "Upcoming" on an event that had started while someone was reading
       about it — the one place the visitor is looking. Only the badge is
       touched: re-running openModal would restart the gallery and throw
       away where they had got to. */
    function refreshOpenModalStatus() {
        if (!modalItem || !modalItem.isEvent) return;
        const raw = modalItem._raw || (modalItem.id && EVENTS.find(e => e && e.id === modalItem.id));
        if (!raw) return;
        const fresh = normalize(raw, true);
        if (fresh.statusKey === modalItem.statusKey && fresh.statusLabel === modalItem.statusLabel) return;
        modalItem.statusKey = fresh.statusKey;
        modalItem.statusLabel = fresh.statusLabel;
        const badge = modalMeta.querySelector(".status-badge");
        if (!badge) return;
        badge.className = `status-badge status-${cssToken(fresh.statusKey)}`;
        badge.textContent = fresh.statusLabel;
    }

    setInterval(() => {
        if (!dataLoaded) return;
        if (modalOverlay.classList.contains("open")) {
            refreshOpenModalStatus();
            return;
        }
        const signature = eventStatusSignature();
        if (signature === lastStatusSignature) return;
        lastStatusSignature = signature;
        // In place: a timer, not the visitor, asked for this one, so their
        // focus and scroll are kept — see render and renderInPlace.
        renderInPlace();
    }, 15000);

    /* ---------- Loading screen ----------
       The shell paints almost immediately; what takes seconds is the maze
       list and its thumbnails. Rather than let the page assemble itself in
       front of the visitor, everything is fetched behind the loader and the
       whole archive appears at once.

       The bar tracks real work, so it moves when something has actually
       happened. It is drawn by a small script in home.html (1 Nov 2026),
       which has been counting the page's own scripts since before this one
       loaded; from here this only tells it how each later stage is going:
       the archive's bytes, the events, the drawing, the first thumbnails.
       See window.MazeLoadBar there for the shares and the easing. */
    const loaderEl = document.getElementById("site-loader");
    const loadBar = window.MazeLoadBar || { begin() {}, step() {}, slow() {}, finish() {} };
    loadBar.step("boot", 1);

    /* A stalled THUMBNAIL must never hold the page hostage. Whatever has
       arrived by then is shown regardless.

       IT IS COUNTED FROM WHEN THE DATA LANDS, not from page load, and that
       distinction is the whole of a bug worth describing. Started at page
       load it was a flat 8s cap on everything — while the archive request
       itself is allowed two attempts totalling up to 25s. So on exactly the
       slow load where a visitor most needs to see something happening, the
       loading bar removed itself at eight seconds and left them looking at a
       bare page for another seventeen, with no way to tell a slow site from a
       broken one. The requests cannot hang forever on their own account —
       _getWithFallback always resolves, on its own timeout if nothing else —
       so letting them keep the bar up is safe.

       And a word after ten seconds, because a progress bar that has not moved
       is only reassuring for so long. */
    const LOADER_MAX_WAIT = 8000;
    const LOADER_SLOW_AFTER = 10000;

    /* How big the archive's answer is, as unpacked, so its bytes can be
       counted against something: there is no length to read (it arrives
       compressed and in pieces), so it is whatever this browser saw last
       time, or about what it was when this was written (808KB, 1 Nov 2026). */
    const ROOMS_BYTES_KEY = "mazerats_rooms_bytes";
    let roomsBytesWas = 0;
    try { roomsBytesWas = Number(localStorage.getItem(ROOMS_BYTES_KEY)) || 0; } catch (e) { /* private mode */ }
    const roomsBytesExpected = roomsBytesWas > 1000 ? roomsBytesWas : 830000;
    let roomsBytesGot = 0;

    /* THE GTA SKIN'S LOADING SCREEN STAYS 3s AT LEAST (19 Nov 2026, the
       owner's). Under the skin's Vice palette this loader is GTA's loading
       screen (css/style.css), its collage dealt by js/skin-gta.js; it is
       held until 3s after the page began, unless the phone's Settings have
       it off. The archive is ready underneath meanwhile. */
    /* 30 Nov 2026, the owner's "fix all": only while the Vice City SKIN is
       worn, on the session's first visit (both decided in home.html's <head>,
       data-gta-loader), and a click, a tap or a key skips it. */
    let gtaSkipped = false;
    function gtaHold() {
        if (gtaSkipped) return 0;
        // Only the archive's own address waits (scan 18 Nov evening): a game
        // link (/odd, /guess) sat 3s behind the black Vice loader.
        if (!/^\/(home\/?)?$/.test(location.pathname)) return 0;
        if (document.documentElement.getAttribute("data-theme") !== "vice") return 0;
        if (!document.documentElement.hasAttribute("data-gta-loader")) return 0;
        try { const p = JSON.parse(localStorage.getItem("mazerats_gta_prefs") || "null"); if (p && p.loading === false) return 0; } catch (e) { /* default: on */ }
        return Math.max(0, 3000 - performance.now());
    }
    // Shown once a session: the next /home in this tab's session has the plain loader.
    /* A press while it is up (even before the archive has arrived) ends the
       3s hold: the loader then goes as soon as the archive is in. */
    function skipGtaHold(e) {
        if (!loaderEl || loaderEl.dataset.done) return;
        // Modifier keys alone are not a press (a screenshot shortcut, Alt-Tab).
        if (e && e.type === "keydown" && /^(Shift|Control|Alt|Meta|CapsLock|OS)$/.test(e.key)) return;
        gtaSkipped = true;
        document.removeEventListener("pointerdown", skipGtaHold, true);
        document.removeEventListener("keydown", skipGtaHold, true);
        if (loaderEl.dataset.held) hideLoader();
    }
    if (document.documentElement.hasAttribute("data-gta-loader")) {
        try { sessionStorage.setItem("mazerats_gta_seen", "1"); } catch (e) { /* private mode: every visit, as before */ }
        document.addEventListener("pointerdown", skipGtaHold, true);
        document.addEventListener("keydown", skipGtaHold, true);
        /* The <head> went on what this browser remembered; skin-wear knows
           what is worn now. The skin switched off in the Warren since the last
           visit: the plain loader at once, and no hold. */
        const notGta = () => {
            document.documentElement.removeAttribute("data-gta-loader");
            gtaSkipped = true;
            if (loaderEl && loaderEl.dataset.held) hideLoader();
        };
        document.addEventListener("mazerats:skin-changed", e => {
            if (!(e.detail && e.detail.skin === "gta" && window.SkinWear && SkinWear.mode && SkinWear.mode() === "full")) notGta();
        });
        // skin-wear runs before this file, and has usually decided already.
        if (window.SkinWear && typeof SkinWear.current === "function" && (SkinWear.current() !== "gta" || (SkinWear.mode && SkinWear.mode() !== "full"))) notGta();
    }
    function hideLoader() {
        if (!loaderEl || loaderEl.dataset.done) return;
        const hold = gtaHold();
        if (hold > 0) { if (!loaderEl.dataset.held) { loaderEl.dataset.held = "1"; setTimeout(hideLoader, hold); } return; }
        document.removeEventListener("pointerdown", skipGtaHold, true);
        document.removeEventListener("keydown", skipGtaHold, true);
        /* 20 Nov 2026, the scan: with the gate's settings check slow, the
           archive landed first and this took the loader away while the page
           was still held hidden (data-gate-peek shows only the loader), so a
           returning visitor stared at a bare background for 6 to 18s. It
           stays up until the gate has let the page in (home.html's reveal()). */
        if (document.documentElement.hasAttribute("data-gate-peek") && !window.__mrRevealed) {
            if (!loaderEl.dataset.gateWait) {
                loaderEl.dataset.gateWait = "1";
                document.addEventListener("mazerats:revealed", hideLoader, { once: true });
            }
            return;
        }
        loaderEl.dataset.done = "1";
        loadBar.finish();
        loaderEl.classList.add("is-done");
        setTimeout(() => loaderEl.remove(), 300);
        // The empty state means something different the moment this goes —
        // see render()'s !dataLoaded branch.
        loaderGone = true;
        if (!dataLoaded) render();
        scrollViewIntoSight();
        // After the loader's own 300ms fade, so the note arrives on the
        // archive rather than on top of the loading screen.
        if (pendingMissingNote) {
            const show = pendingMissingNote;
            pendingMissingNote = null;
            setTimeout(show, 320);
        }
    }

    /* A pasted /news, /timeline or /furni on a phone (scan 18 Nov evening):
       the page opened at the top, on the intro, and what was asked for began
       below the fold — one or two lines of it at 320px. The window is
       brought up to sit under the header instead. Only when the page is
       still where it loaded (nobody has scrolled yet), only on a narrow
       screen (a desktop shows the window on the first screen), and not when
       a window is already open over the page. */
    function scrollViewIntoSight() {
        if (!viewAtLoad || !browseWindow || innerWidth > 860 || scrollY > 4) return;
        if (document.querySelector(".modal-overlay.open, .lightbox-overlay.open")) return;
        const header = document.querySelector(".site-header");
        const under = header && getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
        const top = browseWindow.getBoundingClientRect().top + scrollY - under - 6;
        if (top > 0) window.scrollTo({ top, behavior: "auto" });
    }

    /* Waits for every thumbnail, counting each as it lands. Resolves on error
       too: a broken image is one fewer thing to wait for, not a reason to sit
       on the loading screen. */
    function preloadThumbs(urls) {
        let landed = 0;
        loadBar.begin("thumbs");
        if (!urls.length) loadBar.step("thumbs", 1);
        return Promise.all(urls.map(url => new Promise(resolve => {
            const img = new Image();
            let settled = false;
            const done = () => {
                if (settled) return;
                settled = true;
                loadBar.step("thumbs", ++landed / urls.length);
                resolve();
            };
            img.onload = done;
            img.onerror = done;
            // Neither fired: a stalled connection. One thumbnail must not be
            // able to hold the whole page behind the loader.
            setTimeout(done, 5000);
            img.src = url;
        })));
    }

    /* No blanket cap from here — see LOADER_MAX_WAIT. The bar stays up for as
       long as the archive is genuinely still being fetched, and the cap is
       armed below once that has finished, to cover the thumbnails it was
       written for. */
    const slowTimer = setTimeout(() => loadBar.slow(), LOADER_SLOW_AFTER);

    /* Counted separately rather than through Promise.all, so the bar moves
       when the first of the two lands instead of waiting for both. The
       archive in two stages: waiting for the server to answer at all (a
       cold function can take seconds), then its bytes as they arrive. */
    loadBar.begin("wait");
    Api.roomsProgress = n => {
        loadBar.step("wait", 1);
        roomsBytesGot = n;
        // Never quite full on the count alone: the last of it is the unpacking.
        loadBar.step("rooms", Math.min(0.95, n / roomsBytesExpected));
    };
    const roomsReq = Api.getRooms().then(r => {
        Api.roomsProgress = null;
        loadBar.step("wait", 1);
        loadBar.step("rooms", 1);
        if (roomsBytesGot > 1000) {
            try { localStorage.setItem(ROOMS_BYTES_KEY, String(roomsBytesGot)); } catch (e) { /* private mode */ }
        }
        return r;
    });
    loadBar.begin("events");
    const eventsReq = Api.getEvents().then(e => { loadBar.step("events", 1); return e; });

    /* Says out loud that the archive on screen is the bundled stand-in
       rather than the real thing.

       Without this the failure is invisible: the page lays itself out
       perfectly, the loader clears, and the visitor is looking at one maze
       where there are thirty-seven, with no reason to think anything went
       wrong. A quiet line and a way to try again is the least this owes
       them. Built here rather than in home.html because it should not exist
       in the markup at all on the ordinary path. */
    function showDegradedNotice() {
        if (!Api._degraded || !Api._degraded.size) return;
        if (document.getElementById("data-degraded-notice")) return;
        /* ABOVE .archive-stack, NOT INSIDE IT.

           This used to insert itself directly before #browse-window, which put
           it inside .archive-stack — and that stack is load-bearing in two
           ways this notice quietly broke.

           The menu tab hangs off it: .side-drawer is absolutely positioned at
           `top: var(--spine-top)` (92px), measured from the stack, on the
           understanding that the stack begins at the window. Put a 130px
           notice in front of the window and the window moves down while the
           spine does not — measured at 39px adrift, the tab floating in the
           gap above the window instead of attached to its edge.

           And the stack is `width: fit-content`, so a notice wider than the
           window stretched it, moving the window off the centre it shares
           with everything else on the page.

           Sitting above the stack, the notice is just a block in the column
           and the archive window keeps its own geometry entirely. */
        const stack = document.querySelector(".archive-stack");
        const host = stack || document.getElementById("browse-window") || document.querySelector(".chrome-window");
        if (!host || !host.parentNode) return;

        /* WHAT THIS SAYS, AND WHY IT IS WORDED THIS WAY.

           The first version was one apologetic sentence — "Couldn't load the
           live room data. Showing a small offline copy — most of the archive
           is missing." — which is accurate and reads like a broken page. It
           put the shortfall first, gave no sense of whether this was the
           visitor's problem or ours, and offered no reason to think trying
           again would help.

           Three parts instead. A heading that names the state plainly, a line
           that says it is temporary and on our side, and the retry. Somebody
           who lands mid-outage should come away knowing the archive exists
           and is coming back — not that the site is broken.

           A heading rather than a shout: the tone of the rest of the site is
           quiet, and an outage notice in red capitals would be the loudest
           thing on a page about maze rooms. */
        const notice = document.createElement("div");
        notice.id = "data-degraded-notice";
        notice.className = "callout data-degraded-notice";
        // alert, not status: this changes what the page in front of them IS,
        // and a screen reader should be told without waiting for a pause.
        notice.setAttribute("role", "alert");

        const what = [...Api._degraded].join(" and ");
        /* ONLY THE ROOMS HAVE AN OFFLINE COPY (1 Oct 2026). With the mazes
           in and only the events missing, this still said "you're seeing a
           small offline copy — most of the archive isn't here", and there
           is no event copy at all (DEFAULT_EVENTS is empty). Then it says
           what is actually missing, and that the mazes are all here. */
        const roomsOffline = Api._degraded.has("room data");
        const onlyEvents = !roomsOffline && Api._degraded.has("event data") && Api._degraded.size === 1;
        const head = roomsOffline ? "The archive is offline"
            : onlyEvents ? "The events are offline" : "Part of the archive is offline";
        const say = roomsOffline
            ? "We can't reach the live " + escapeHtml(what) +
                " right now, so you're seeing a small offline copy. Most of the archive isn't here. " +
                "This is usually brief; the full archive should be back shortly."
            : onlyEvents
                ? "We can't reach the event list right now. The mazes are all here; the events should be back shortly."
                : "We can't reach the live " + escapeHtml(what) +
                    " right now. The mazes are all here; this is usually brief.";
        notice.innerHTML =
            '<div class="data-degraded-body">' +
                '<p class="data-degraded-head">' + head + "</p>" +
                '<p class="data-degraded-say">' + say + "</p>" +
            "</div>" +
            '<button type="button" class="view-switch-btn data-degraded-retry" id="data-degraded-retry">Try again</button>';

        host.parentNode.insertBefore(notice, host);

        /* Reloading is the honest retry: the fallback data is already in
           memory and every request this page makes happens at start-up, so
           there is nothing to re-run in place. Says what it is doing while it
           happens, because a button that looks inert is a button people press
           four times. */
        const retry = notice.querySelector("#data-degraded-retry");
        if (retry) {
            retry.addEventListener("click", () => {
                retry.disabled = true;
                retry.textContent = "Reconnecting…";
                if (window.MazeErrors && typeof MazeErrors.leaving === "function") MazeErrors.leaving();
                location.reload();
            });
        }
    }

    /* How many rows' thumbnails the loading screen waits for: about one
       screenful of whichever list the page lands on.

       It used to wait for EVERY thumbnail in the archive — every maze and
       every event, most of them on tabs nobody had opened, all behind a
       loader whose whole purpose is to hide the first screen until it is
       ready. The rest load as their rows are scrolled to, which is what
       loading="lazy" on the rows already arranges. LOADER_MAX_WAIT still
       caps the wait whatever happens. */
    const LOADER_PRELOAD_ROWS = 12;
    const LOADER_PICTURE_WAIT = 3000;

    /* And whatever pictures the first screen is actually showing (1 Nov
       2026, the scan). On the opening view the list is empty, so the loader
       waited for nothing and went about two seconds before the spotlight's
       picture arrived on a slow phone. Read off the page as drawn: pictures
       and background pictures in the archive that start within the first
       screen, not yet in. */
    function firstScreenPictures() {
        const root = document.querySelector(".archive-stack") || document.body;
        const reach = (window.innerHeight || 800) * 1.1;
        const urls = [];
        root.querySelectorAll("img, [style*='background-image']").forEach(el => {
            if (urls.length >= 16) return;
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height || r.top > reach || r.bottom < 0) return;
            if (el.tagName === "IMG") {
                const src = el.currentSrc || el.getAttribute("src");
                if (src && !el.complete) urls.push(src);
                return;
            }
            const m = /url\(["']?([^"')]+)["']?\)/.exec(el.style.backgroundImage || "");
            if (m) urls.push(m[1]);
        });
        return urls;
    }

    Promise.all([roomsReq, eventsReq]).then(async ([rooms, events]) => {
        // Made safe before anything reads them — see sanitizeRecords.
        rooms = sanitizeRecords(rooms);
        events = sanitizeRecords(events);
        ROOMS = rooms;
        EVENTS = events;
        // New records, so every cached search string is for an object that
        // no longer exists — dropped whole rather than left to the GC.
        haystackCache = new WeakMap();
        furniNameCache = new WeakMap();

        /* The archive is in. From here the only thing left to wait for is
           thumbnails, which is what the cap was always for — so arm it now
           rather than at page load, where it was cutting the loader off
           mid-request. */
        clearTimeout(slowTimer);
        setTimeout(hideLoader, LOADER_MAX_WAIT);

        showDegradedNotice();
        loadBar.begin("draw");

        dataLoaded = true;
        lastStatusSignature = eventStatusSignature();
        /* Each step on its own, so one failing cannot take the next with it.
           A render that threw used to skip openFromAddress as well — every
           shared link on the site landing on a blank archive — and then
           fell into the catch below, which called render again and threw
           the same error a second time from there. */
        try { render(); } catch (e) { console.error("The archive list failed to render", e); }
        /* Your Profile, if it was opened before the mazes were in (the
           side menu is usable under the loader): it counted against no
           mazes at all — "0 of 0 completed" — and nothing drew it again. */
        try { refreshProgressIfOpen(); } catch (e) { console.error("Your Profile failed to redraw", e); }
        try { openFromAddress("load"); } catch (e) { console.error("Could not open the linked record", e); }
        // An article opened from its address before the events were in: its event button now (2 Nov 2026).
        try { if (window.Articles) Articles.refresh(); } catch (e) { console.error("The open article failed to redraw", e); }
        // And an open guide's linked maze or event, gone from the archive or named afresh (13 Dec 2026).
        try { if (window.Guides && typeof Guides.refresh === "function") Guides.refresh(); } catch (e) { console.error("The open guide failed to redraw", e); }
        // Which records are marked as dead ends. Small and edge-cached, and
        // nothing waits on it: a maze's window re-draws its strip when it
        // lands (see loadDeadEnds).
        loadDeadEnds();

        // Exactly the images the first rows ask for, deduplicated — read off
        // what render() actually drew (currentItems, and the featured picks
        // if the panel is open), through rowThumbUrl, so the preload and the
        // rows cannot want different files. See LOADER_PRELOAD_ROWS.
        const firstScreen = [
            ...(showFeatured ? featuredListItems : []),
            ...currentItems.slice(0, LOADER_PRELOAD_ROWS)
        ];
        let onScreen = [];
        try { onScreen = firstScreenPictures(); } catch (e) { /* the rows' own list still stands */ }
        const thumbs = [...new Set(firstScreen
            .map(n => n && n.thumb)
            .filter(Boolean)
            .map(rowThumbUrl)
            .concat(onScreen))];
        loadBar.step("draw", 1);

        /* Pictures get three seconds of the visitor's time at most (1 Nov
           2026): the archive is drawn and usable by now, and on a slow phone
           the opening view's pictures were holding it behind the loader for
           another three or four. Whatever is still on its way fades in on
           the page itself. */
        await Promise.race([preloadThumbs(thumbs), new Promise(r => setTimeout(r, LOADER_PICTURE_WAIT))]);
        hideLoader();
    }).catch(e => {
        // Api's own reads fall back rather than reject, so reaching this is
        // something unexpected — but the empty grid it leaves behind must
        // still say so rather than sitting on "still loading" forever.
        console.error("The archive failed to load", e);
        // Only a failure to GET the archive is a failed load. Once the data
        // is in, whatever went wrong went wrong in drawing it, and "Couldn't
        // load the archive" would be the wrong thing to say.
        if (!dataLoaded) loadFailed = true;
        hideLoader();
        try { render(); } catch (err) { console.error("The archive list failed to render", err); }
    });
});
