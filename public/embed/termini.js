/*
 * Koda 95 – upcoming termini embed for the main site (Webflow).
 *
 * Usage (Webflow "Embed" element):
 *   <div data-koda95-termini data-program="redna" data-limit="3"></div>
 *   <script src="https://koda95.tahograficuderman.si/embed/termini.js" defer></script>
 *
 * data-program: redna | zacetna | vse (default vse)
 * data-limit:   1–10 (default 3)
 *
 * Renders plain, lightly styled markup that inherits the host page's font and
 * colours (style it further in Webflow via the .k95-* classes).
 */
(function () {
  var API = "https://koda95.tahograficuderman.si/api/termini";
  var PROGRAM_PAGES = {
    redna: "https://koda95.tahograficuderman.si/redno-usposabljanje?vir=website",
    zacetna: "https://koda95.tahograficuderman.si/zacetno-usposabljanje?vir=website",
    vse: "https://koda95.tahograficuderman.si/redno-usposabljanje?vir=website",
  };

  var CSS =
    ".k95-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}" +
    ".k95-item a{display:flex;gap:14px;align-items:center;padding:12px 14px;border:1px solid #ececec;border-radius:8px;background:#fff;color:inherit;text-decoration:none;transition:border-color .15s}" +
    ".k95-item a:hover{border-color:#f58220}" +
    ".k95-cal{flex:none;width:48px;border:1px solid #e6e6e6;border-radius:6px;overflow:hidden;text-align:center;background:#fff}" +
    ".k95-cal b{display:block;background:#9eb0a2;color:#fff;font-size:10px;letter-spacing:.08em;padding:1px 0}" +
    ".k95-cal span{display:block;font-size:20px;line-height:28px;font-weight:600;color:#000}" +
    ".k95-main{flex:1;min-width:0}" +
    ".k95-title{font-weight:600;color:#000;line-height:1.3}" +
    ".k95-meta{font-size:13px;opacity:.75;margin-top:2px}" +
    ".k95-go{flex:none;font-size:14px;font-weight:600;color:#f58220;white-space:nowrap}" +
    ".k95-empty{font-size:15px}" +
    ".k95-all{display:inline-block;margin-top:12px;font-weight:600;color:#f58220;text-decoration:underline;text-underline-offset:3px}";

  var MONTHS = ["JAN", "FEB", "MAR", "APR", "MAJ", "JUN", "JUL", "AVG", "SEP", "OKT", "NOV", "DEC"];

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function addStyles() {
    if (document.getElementById("k95-styles")) return;
    var style = el("style");
    style.id = "k95-styles";
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  function spotsText(n) {
    var lastTwo = n % 100;
    if (lastTwo === 1) return n + " prosto mesto";
    if (lastTwo === 2) return n + " prosti mesti";
    if (lastTwo === 3 || lastTwo === 4) return n + " prosta mesta";
    return n + " prostih mest";
  }

  function render(container, termini, program) {
    container.textContent = "";
    if (!termini.length) {
      container.appendChild(
        el("p", "k95-empty", "Trenutno ni razpisanih terminov. Novi termini bodo objavljeni kmalu."),
      );
    } else {
      var list = el("ul", "k95-list");
      termini.forEach(function (t) {
        var parts = t.dateISO.split("-");
        var item = el("li", "k95-item");
        var link = el("a");
        link.href = t.url;

        var cal = el("div", "k95-cal");
        cal.setAttribute("aria-hidden", "true");
        cal.appendChild(el("b", null, MONTHS[Number(parts[1]) - 1]));
        cal.appendChild(el("span", null, String(Number(parts[2]))));

        var main = el("div", "k95-main");
        main.appendChild(el("div", "k95-title", t.title.replace(/\s*\([^)]*\)\s*$/, "")));
        var meta = [t.date, t.timeRange, t.address && t.address.replace(/\s+/g, " ")].filter(Boolean).join(" · ");
        if (t.spotsLeft !== null) meta += " · " + spotsText(t.spotsLeft);
        main.appendChild(el("div", "k95-meta", meta));

        link.appendChild(cal);
        link.appendChild(main);
        link.appendChild(el("span", "k95-go", "Prijava →"));
        item.appendChild(link);
        list.appendChild(item);
      });
      container.appendChild(list);
    }
    var all = el("a", "k95-all", "Vsi termini");
    all.href = PROGRAM_PAGES[program] || PROGRAM_PAGES.vse;
    container.appendChild(all);
  }

  function load(container) {
    var program = container.getAttribute("data-program") || "vse";
    var limit = container.getAttribute("data-limit") || "3";
    fetch(API + "?program=" + encodeURIComponent(program) + "&limit=" + encodeURIComponent(limit))
      .then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then(function (data) {
        render(container, data.termini || [], program);
      })
      .catch(function () {
        // Never leave the box empty: fall back to a plain link.
        render(container, [], program);
      });
  }

  function init() {
    addStyles();
    var containers = document.querySelectorAll("[data-koda95-termini]");
    for (var i = 0; i < containers.length; i++) load(containers[i]);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
