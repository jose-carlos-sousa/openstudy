// Runs before first paint so the page never flashes the wrong theme.
(function () {
  var t = "system";
  try { t = JSON.parse(localStorage.getItem("openstudy-settings") || "{}").theme || t; } catch (e) {}
  var dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.mode = dark ? "dark" : "light";
})();
