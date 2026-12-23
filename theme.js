/* Runs before anything is drawn, so the page never flashes the wrong theme.
   It follows the device until somebody uses the switch, and then remembers. */
(function () {
  var saved = null;
  try { saved = localStorage.getItem("ffs-theme"); } catch (e) { /* storage is blocked */ }
  var light = window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches;
  var root = document.documentElement;
  root.dataset.theme = saved === "light" || saved === "dark" ? saved : light ? "light" : "dark";
  root.classList.add("js");
})();
