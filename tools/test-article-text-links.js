/* Article pictures' alt text and links to this site's own pages, in the
   shared text format (js/article-text.js, js/guide-text.js). Added 4 Dec
   2026, from the bug scan. Nothing here reaches a server.
   node tools/test-article-text-links.js */
"use strict";
const assert = require("assert");
const path = require("path");
const G = require(path.join(__dirname, "..", "js", "guide-text.js"));
const A = require(path.join(__dirname, "..", "js", "article-text.js"));

const SRC = "/.netlify/functions/image?key=articles/abc/1-pic.png";
const alt = html => (/ alt="([^"]*)"/.exec(html) || [])[1];
const opts = { pictureAlt: "A picture from Theme Maze Review" };

// Pictures: caption -> alt is the caption as plain words.
assert.strictEqual(alt(A.render(`![The **red** door & hall](${SRC})`, opts)), "The red door &amp; hall");
// No caption -> the page's general words.
assert.strictEqual(alt(A.render(`![](${SRC})`, opts)), "A picture from Theme Maze Review");
assert.strictEqual(alt(A.render(`![](${SRC})`)), "A picture from this article");
// A {plain} sprite with no caption is decoration.
assert.strictEqual(alt(A.render(`![](${SRC}){plain}`, opts)), "");
assert.strictEqual(alt(A.render(`![](${SRC}){right 2x plain}`, opts)), "");
// A {plain} one with a caption still says what it is.
assert.strictEqual(alt(A.render(`![A rat](${SRC}){plain}`, opts)), "A rat");
// The caption still shows under it.
assert.ok(A.render(`![A rat](${SRC})`, opts).includes('<figcaption class="art-caption">A rat</figcaption>'));

// Links to this site's own records open in place, as maze: and event: do.
const mazeLink = '<a class="guide-link" href="/maze/theme-maze" data-guide-maze="theme-maze">Theme Maze</a>';
assert.strictEqual(G.inline("[Theme Maze](maze:theme-maze)"), mazeLink);
assert.strictEqual(G.inline("[Theme Maze](https://mazerats.net/maze/theme-maze)"), mazeLink);
assert.strictEqual(G.inline("[Theme Maze](https://www.mazerats.net/maze/theme-maze/)"), mazeLink);
assert.strictEqual(G.inline("[Theme Maze](https://MazeRats.net/maze/Theme-Maze)"), mazeLink);
assert.strictEqual(G.inline("[V](https://mazerats.net/event/vermins-vault)"),
    '<a class="guide-link" href="/event/vermins-vault" data-guide-event="vermins-vault">V</a>');
// A guide too (26 Dec 2026): it loaded the page again, and closing it went home, not back to the article.
assert.strictEqual(G.inline("[B](https://mazerats.net/guides/maze-basics)"), '<a class="guide-link" href="/guides/maze-basics" data-guide-guide="maze-basics">B</a>');
assert.strictEqual(G.inline("[B](https://mazerats.net/guides)"), '<a class="guide-link" href="/guides">B</a>');
// Other pages of the site: same tab, by path.
assert.strictEqual(G.inline("[Hallway](https://mazerats.net/hallway)"), '<a class="guide-link" href="/hallway">Hallway</a>');
assert.strictEqual(G.inline("[x](https://mazerats.net/maze/theme-maze#top)"), '<a class="guide-link" href="/maze/theme-maze#top">x</a>');
// Never a protocol-relative address to somewhere else.
assert.strictEqual(G.inline("[x](https://mazerats.net//evil.example/a)"), '<a class="guide-link" href="/evil.example/a">x</a>');
// Not this site: a new tab, as before.
assert.strictEqual(G.inline("[x](https://mazerats.net.evil.example/maze/a)"),
    '<a class="guide-link" href="https://mazerats.net.evil.example/maze/a" target="_blank" rel="noopener noreferrer">x</a>');
assert.strictEqual(G.inline("[x](https://mazerats.net:8443/maze/a)").includes('target="_blank"'), true);
assert.strictEqual(G.inline("[W](https://en.wikipedia.org/wiki/Maze)"),
    '<a class="guide-link" href="https://en.wikipedia.org/wiki/Maze" target="_blank" rel="noopener noreferrer">W</a>');
// Plain http to mazerats.net is still not a link (https only).
assert.strictEqual(G.inline("[x](http://mazerats.net/maze/a)"), "x");

// The page's own origin (a preview or the dev server) counts as this site.
global.location = { origin: "http://localhost:8888" };
assert.strictEqual(G.inline("[T](http://localhost:8888/maze/theme-maze)"),
    '<a class="guide-link" href="/maze/theme-maze" data-guide-maze="theme-maze">T</a>');
assert.strictEqual(G.inline("[x](http://localhost:9999/maze/a)"), "x");
delete global.location;

console.log("article text links: ok");
