/* The picture on the page for teams and clubs: 25 people said yes, and 11 are here.
   The finished picture is already in the page. This plays how it got that way, once,
   when somebody scrolls to it. People who prefer less motion just see the end. */

(function () {
  "use strict";

  var map = document.getElementById("turnout"), count = document.getElementById("count");
  if (!map || !("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var GAP = 0.42;  // seconds from one arrival to the next
  var PACE = 185;  // metres a second
  var DOT = 11;    // metres between two dots on a way, as in site.css

  var arcs = map.querySelectorAll(".arc"), people = map.querySelectorAll(".who");
  var said = people.length + map.querySelectorAll(".out").length;
  var walks = Array.from(map.querySelectorAll(".way"), function (way, i) {
    return { way: way, person: people[i], arc: arcs[i], length: way.getTotalLength(), circle: +way.dataset.ring, start: 0, dots: -1, here: null };
  });
  // Everyone sets off so that they reach the circle one after another, at an even pace.
  var first = 1.1 + Math.max.apply(null, walks.map(function (w, i) { return w.circle / PACE - i * GAP; }));
  walks.forEach(function (w, i) { w.start = first + i * GAP - w.circle / PACE; });

  function place(w, gone, moving) {
    var at = w.way.getPointAtLength(gone), here = moving && gone >= w.circle;
    w.person.setAttribute("transform", "translate(" + at.x.toFixed(1) + " " + at.y.toFixed(1) + ")");
    w.person.classList.toggle("waiting", !moving);
    var dots = moving ? Math.floor(gone / DOT) + 1 : 0;
    if (dots !== w.dots) {
      w.dots = dots;
      w.way.style.strokeDasharray = dots ? ("0 " + DOT + " ").repeat(dots - 1) + "0 9999" : "0 9999";
      w.way.style.opacity = dots ? "" : "0";
    }
    if (here !== w.here) {
      w.here = here;
      w.person.classList.toggle("here", here);
      w.arc.classList.toggle("off", !here);
    }
    return here;
  }
  function tell(here) {
    var words = here ? here + " of " + said + (here === 1 ? " is here" : " are here") : said + " said yes";
    if (count.textContent !== words) count.textContent = words;
  }

  var began = 0;
  function step(now) {
    if (!began) began = now;
    var t = (now - began) / 1000, here = 0, busy = false;
    walks.forEach(function (w) {
      var gone = Math.max(0, t - w.start) * PACE;
      if (gone > w.circle) {
        // Inside the circle they slow down and stop.
        var left = w.length - w.circle;
        gone = w.circle + left * (1 - Math.exp((w.circle - gone) / left));
      }
      if (w.length - gone < 0.4) gone = w.length; else busy = true;
      if (place(w, gone, t > w.start)) here++;
    });
    tell(here);
    if (busy) requestAnimationFrame(step);
  }

  walks.forEach(function (w) { place(w, 0, false); });
  tell(0);
  new IntersectionObserver(function (seen, watch) {
    if (!seen[0].isIntersecting) return;
    watch.disconnect();
    requestAnimationFrame(step);
  }, { threshold: 0.4 }).observe(map);
})();
