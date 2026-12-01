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

  // Calendar page matches the site's CalendarTile: sage band with a top-lit
  // gradient, soft drop shadow, and a second "page" peeking out underneath.
  // "Vsi termini" is the site's standard orange button.
  var CSS =
    ".k95-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}" +
    ".k95-item a{display:flex;gap:16px;align-items:center;padding:14px 16px 16px;border:1px solid #ececec;border-radius:8px;background:#fff;color:inherit;text-decoration:none;transition:border-color .15s}" +
    ".k95-item a:hover{border-color:#f58220}" +
    ".k95-cal{position:relative;flex:none;width:58px;isolation:isolate}" +
    ".k95-cal::after{content:'';position:absolute;left:5px;right:5px;bottom:-5px;height:12px;border:1px solid #f0f0f0;border-radius:0 0 7px 7px;background:#f4f4f4;z-index:-1}" +
    ".k95-page{border:1px solid #e6e6e6;border-radius:7px;overflow:hidden;text-align:center;background:linear-gradient(#fff,#f7f7f7);box-shadow:0 1px 0 rgba(0,0,0,.04),0 6px 14px -4px rgba(64,46,50,.22)}" +
    ".k95-page b{display:block;background:linear-gradient(#afbfb3,#9eb0a2);color:#fff;font-size:10px;font-weight:700;letter-spacing:.08em;padding:2px 0;box-shadow:inset 0 -1px 0 rgba(0,0,0,.2)}" +
    ".k95-page span{display:block;font-size:22px;line-height:28px;font-weight:600;color:#000}" +
    ".k95-page i{display:block;font-style:normal;font-size:10px;line-height:12px;padding-bottom:4px;opacity:.8}" +
    ".k95-main{flex:1;min-width:0}" +
    ".k95-title{font-weight:600;color:#000;line-height:1.3}" +
    ".k95-modul{font-weight:400;font-size:13px;color:#8a8a8a;margin-left:6px;white-space:nowrap}" +
    ".k95-meta{font-size:14px;color:#5f5355;margin-top:3px;line-height:1.4}" +
    ".k95-spots{display:inline-flex;align-items:center;gap:6px;margin-top:6px;font-size:13px;font-weight:600;color:#006e5e}" +
    ".k95-spots::before{content:'';width:7px;height:7px;border-radius:50%;background:currentColor}" +
    ".k95-spots.k95-few{color:#c4600f}" +
    ".k95-go{flex:none;font-size:14px;font-weight:600;color:#f58220;white-space:nowrap}" +
    ".k95-empty{font-size:15px}" +
    ".k95-all{display:inline-flex;align-items:center;justify-content:center;margin-top:16px;padding:10px 14px;border-radius:4px;background:#f58220;color:#fff;font-size:16px;font-weight:500;line-height:1.5;text-decoration:none;transition:background-color .15s}" +
    ".k95-all:hover{background:#d06e1b;color:#fff}" +
    "@media (max-width:479px){.k95-go{display:none}}";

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
        var page = el("div", "k95-page");
        page.appendChild(el("b", null, MONTHS[Number(parts[1]) - 1]));
        page.appendChild(el("span", null, String(Number(parts[2]))));
        page.appendChild(el("i", null, t.date.split(",")[0].toLowerCase()));
        cal.appendChild(page);

        var main = el("div", "k95-main");
        var modul = (t.title.match(/Modul (\d{4})/) || [])[1];
        var title = el("div", "k95-title", t.title.replace(/\s*\([^)]*\)\s*$/, ""));
        if (modul) title.appendChild(el("span", "k95-modul", "Modul " + modul));
        main.appendChild(title);
        // The calendar page already shows the date, so the text line carries
        // only what it doesn't: time and place.
        var time = t.timeRange ? t.timeRange.replace(" - ", "–") : null;
        var address = t.address ? t.address.replace(/\s+/g, " ") : null;
        var meta = [time, address].filter(Boolean).join(" · ");
        if (meta) main.appendChild(el("div", "k95-meta", meta));
        if (t.spotsLeft !== null) {
          var few = t.spotsLeft <= 5;
          main.appendChild(
            el("div", "k95-spots" + (few ? " k95-few" : ""), (few ? "Še " : "") + spotsText(t.spotsLeft)),
          );
        }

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
