/* The invite page. Shows the code from /join/?code=ABCD2345 and copies it.
   The rule for a code is the same as InviteLink in the app: 6 to 8 letters and digits. */

(function () {
  "use strict";

  function clean(raw) {
    var code = (raw || "").trim().toUpperCase();
    return /^[A-Z0-9]{6,8}$/.test(code) ? code : null;
  }
  function byId(id) { return document.getElementById(id); }

  var place = byId("code");

  // GitHub Pages shows 404.html for /join/ABCD2345, so that page loads this file too.
  if (!place) {
    var parts = location.pathname.split("/").filter(Boolean);
    var typed = parts.length === 2 && parts[0].toLowerCase() === "join" ? clean(parts[1]) : null;
    if (typed) location.replace("/join/?code=" + typed);
    return;
  }

  var code = clean(new URLSearchParams(location.search).get("code"));
  if (!code) {
    byId("no-code").hidden = false;
    return;
  }

  // Two halves are easier to read out. There is no space between them, so copying by hand works too.
  var half = code.length === 7 ? 4 : code.length / 2;
  [code.slice(0, half), code.slice(half)].forEach(function (part) {
    var span = document.createElement("span");
    span.setAttribute("aria-hidden", "true");
    span.textContent = part;
    place.append(span);
  });
  var spoken = document.createElement("span");
  spoken.className = "sr-only";
  spoken.textContent = "Invite code: " + code.split("").join(" ");
  place.append(spoken);
  place.hidden = false;
  byId("this").textContent = "this";

  // The code stays inside the circle, even one with many wide letters.
  var circle = place.closest(".invite-circle");
  function fit() {
    place.style.fontSize = "";
    var size = parseFloat(getComputedStyle(place).fontSize), room = circle.clientWidth * 0.75;
    if (place.offsetWidth > room) place.style.fontSize = (100 * size * room / place.offsetWidth / circle.clientWidth).toFixed(2) + "cqw";
  }
  fit();
  document.fonts.ready.then(fit);

  var copy = byId("copy");
  if (!navigator.clipboard) return;
  copy.hidden = false;
  copy.addEventListener("click", function () {
    navigator.clipboard.writeText(code).then(function () {
      copy.textContent = "Copied";
      setTimeout(function () { copy.textContent = "Copy code"; }, 2000);
    }).catch(function () {
      // Some apps' built-in browsers refuse. The code is on the screen to type in.
      copy.hidden = true;
    });
  });
})();
