// Language: Lao by default; ?lang=en or the toggle switches; choice remembered on this device.
(function () {
  var root = document.documentElement, KEY = "lc_lang";
  function set(l, save) {
    root.dataset.lang = l; root.lang = l;
    document.querySelectorAll(".lang button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.l === l));
    });
    var t = document.querySelector("meta[name=title-" + l + "]");
    if (t) document.title = t.content;
    if (save) try { localStorage.setItem(KEY, l); } catch (e) {}
  }
  var q = new URLSearchParams(location.search).get("lang"), saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  set(q === "en" || q === "lo" ? q : saved || "lo", false);
  document.addEventListener("click", function (e) {
    var b = e.target.closest(".lang button"); if (b) set(b.dataset.l, true);
  });
  // Hide dated items (data-until="YYYY-MM-DD") once the day has passed.
  var today = new Date().toISOString().slice(0, 10);
  document.querySelectorAll("[data-until]").forEach(function (el) {
    if (el.dataset.until < today) el.classList.add("expired");
  });
  // Gentle reveal on scroll.
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".reveal").forEach(function (el) { io.observe(el); });
  } else document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("in"); });
  var y = document.getElementById("year"); if (y) y.textContent = new Date().getFullYear();
})();
