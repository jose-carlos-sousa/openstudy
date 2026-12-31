// Runs before first paint so the page never flashes the wrong theme or text size.
(function () {
  var t = "system", s = {};
  try { s = JSON.parse(localStorage.getItem("openstudy-settings") || "{}"); t = s.theme || t; } catch (e) {}
  document.documentElement.dataset.size = s.size || "medium";
  document.documentElement.lang = s.lang === "pt" ? "pt-PT" : "en";
  var dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.mode = dark ? "dark" : "light";
})();
