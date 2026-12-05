// Shows the invite code from /join/?code=ABCD2345 or /join/ABCD2345.
// Mirrors InviteLink in the app: 6-8 letters and digits, nothing else.
(function () {
  "use strict";
  var raw = new URLSearchParams(window.location.search).get("code");
  if (!raw) {
    var parts = window.location.pathname.split("/").filter(Boolean);
    if (parts.length === 2 && parts[0] === "join") raw = parts[1];
  }
  var code = (raw || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{6,8}$/.test(code)) return;

  var el = document.getElementById("joinCode");
  el.textContent = code;
  el.hidden = false;
  el.setAttribute("aria-label", "Invite code " + code.split("").join(" "));

  var copy = document.getElementById("joinCopy");
  if (!navigator.clipboard) return;
  copy.hidden = false;
  copy.addEventListener("click", function () {
    navigator.clipboard.writeText(code).then(function () {
      copy.textContent = "Copied";
      setTimeout(function () { copy.textContent = "Copy code"; }, 1800);
    });
  });
})();
