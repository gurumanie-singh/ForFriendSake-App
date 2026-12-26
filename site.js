/* ForFriendSake: the header, the theme switch and the message to copy.
   Every page reads the same without this file. */

(function () {
  "use strict";

  var root = document.documentElement;
  function byId(id) { return document.getElementById(id); }

  /* ── Night and day ────────────────────────────────
     Works like the switch on Threat Brief: the new theme fills the page as a circle growing
     out of the button. Browsers without view transitions, and people who prefer less
     motion, get a plain change. */

  var button = byId("theme");
  var chrome = document.querySelectorAll('meta[name="theme-color"]');
  var calm = matchMedia("(prefers-reduced-motion: reduce)");
  var deviceIsLight = matchMedia("(prefers-color-scheme: light)");

  function show() {
    var light = root.dataset.theme === "light";
    chrome.forEach(function (meta) { meta.content = light ? "#f3f5f8" : "#000000"; });
    if (button) button.setAttribute("aria-label", light ? "Switch to night" : "Switch to day");
  }
  function set(theme) {
    root.dataset.theme = theme;
    show();
  }
  function flip() {
    var next = root.dataset.theme === "light" ? "dark" : "light";
    set(next);
    try { localStorage.setItem("ffs-theme", next); } catch (e) { /* private window */ }
  }
  var reveal = null;
  if (button) {
    button.addEventListener("click", function () {
      if (!document.startViewTransition || calm.matches) { flip(); return; }
      var box = button.getBoundingClientRect();
      var x = box.left + box.width / 2, y = box.top + box.height / 2;
      root.style.setProperty("--reveal-x", x + "px");
      root.style.setProperty("--reveal-y", y + "px");
      root.style.setProperty("--reveal-r", Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + "px");
      root.classList.add("theme-reveal");
      var mine = reveal = document.startViewTransition(flip);
      mine.ready.catch(function () { /* skipped by a second tap or a hidden tab */ });
      mine.finished.finally(function () { if (reveal === mine) root.classList.remove("theme-reveal"); });
    });
  }
  // Until somebody chooses, follow the device.
  deviceIsLight.addEventListener("change", function () {
    try { if (localStorage.getItem("ffs-theme")) return; } catch (e) { /* storage is blocked */ }
    set(deviceIsLight.matches ? "light" : "dark");
  });
  show();

  /* ── Header ───────────────────────────────────── */

  var header = byId("site-nav");
  var small = byId("nav-get"), big = byId("get");
  function onScroll() { header.classList.toggle("is-solid", scrollY > 12); }
  if (header) {
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
  }
  if (small && big && "IntersectionObserver" in window) {
    small.classList.add("waits");
    new IntersectionObserver(function (seen) {
      small.classList.toggle("waits", seen[0].isIntersecting || seen[0].boundingClientRect.top > 0);
    }).observe(big);
  }

  /* ── The walk around the bay ──────────────────────
     Eight pictures that scroll sideways. A finger, a trackpad and the arrow keys work
     without this; the two buttons are for a mouse. */

  var walk = byId("walk"), go = byId("walk-go");
  if (walk && go) {
    var back = go.children[0], on = go.children[1];
    var move = function (way) {
      var one = walk.querySelector("li").offsetWidth, fit = Math.max(1, Math.floor(walk.clientWidth / one) - 1);
      walk.scrollBy({ left: way * one * fit, behavior: calm.matches ? "auto" : "smooth" });
    };
    var ends = function () {
      back.disabled = walk.scrollLeft < 8;
      on.disabled = walk.scrollLeft > walk.scrollWidth - walk.clientWidth - 8;
    };
    back.addEventListener("click", function () { move(-1); });
    on.addEventListener("click", function () { move(1); });
    walk.addEventListener("scroll", ends, { passive: true });
    addEventListener("resize", ends);
    ends();
    go.hidden = false;
  }

  /* ── The message for the group chat ───────────── */

  var send = byId("send"), message = byId("message");
  if (send && message) {
    var link = "https://apps.apple.com/app/id6757169962";
    var phone = matchMedia("(pointer: coarse)").matches && !!navigator.share;
    var label = phone ? "Send" : "Copy";
    if (phone || navigator.clipboard) {
      send.hidden = false;
      send.textContent = label;
    }
    send.addEventListener("click", function () {
      var words = message.textContent.trim();
      var sent = phone ? navigator.share({ text: words, url: link }) : navigator.clipboard.writeText(words + " " + link);
      sent.then(function () {
        if (phone) return;
        send.textContent = "Copied";
        setTimeout(function () { send.textContent = label; }, 2400);
      }).catch(function () { /* closed without sending */ });
    });
  }
})();
