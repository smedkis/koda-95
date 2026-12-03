/*
 * Koda 95 – upcoming termini embed for the main site (Webflow).
 *
 * Usage (Webflow "Embed" element):
 *   <div data-koda95-termini data-program="redna" data-limit="3"></div>
 *   <script src="https://koda95.tahograficuderman.si/embed/termini.js" defer></script>
 *
 * data-program: redna | zacetna | vse (default vse — both programs, one button each)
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
  };
  var PROGRAM_LABELS = { redna: "Redno usposabljanje", zacetna: "Začetno usposabljanje" };
  var REQUEST_TIMEOUT_MS = 8000;

  // Calendar page matches the site's CalendarTile: sage band with a top-lit
  // gradient, soft drop shadow, and a second "page" peeking out underneath.
  // "Vsi termini" is the site's standard orange button.
  var CSS =
    // Webflow styles links with its own font; everything inherits the page's.
    ".k95-root,.k95-root a,.k95-root p{font-family:inherit}" +
    // The script's own full-width wrapper is the size container (never the
    // host element, whose width might come from its content).
    ".k95-root{display:block;width:100%;container-type:inline-size}" +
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
    ".k95-spots.k95-full{color:#8a8a8a}" +
    ".k95-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}" +
    ".k95-go{flex:none;font-size:14px;font-weight:600;color:#f58220;white-space:nowrap}" +
    ".k95-empty{font-size:15px}" +
    ".k95-all{display:inline-flex;align-items:center;justify-content:center;padding:10px 14px;border-radius:4px;background:#f58220;color:#fff;font-size:16px;font-weight:500;line-height:1.5;text-decoration:none;transition:background-color .15s}" +
    ".k95-all:hover{background:#d06e1b;color:#fff}" +
    ".k95-all.k95-secondary{background:#fff;color:#000;box-shadow:inset 0 0 0 1px #e0e0e0}" +
    ".k95-all.k95-secondary:hover{background:#fafafa;color:#000}" +
    "@media (max-width:479px){.k95-go{display:none}}" +
    // The whole row is a link, so in a narrow column the "Prijava" hint goes
    // and the text gets the room. Last, so it overrides the base rules.
    "@container (max-width:460px){.k95-go{display:none}.k95-item a{gap:14px}}";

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

  // state: "ok" (list, possibly empty) or "error" (API unreachable) — an
  // outage must never claim there are no sessions.
  function render(host, termini, program, state, scarceThreshold) {
    host.textContent = "";
    var container = el("div", "k95-root");
    host.appendChild(container);
    if (state === "error") {
      container.appendChild(el("p", "k95-empty", "Aktualne termine si oglejte na strani za prijavo."));
    } else if (!termini.length) {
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
        var full = t.spotsLeft === 0;
        if (t.spotsLeft !== null) {
          var few = !full && t.spotsLeft <= scarceThreshold;
          main.appendChild(
            el(
              "div",
              "k95-spots" + (full ? " k95-full" : few ? " k95-few" : ""),
              full ? "Zasedeno" : (few ? "Še " : "") + spotsText(t.spotsLeft),
            ),
          );
        }

        link.appendChild(cal);
        link.appendChild(main);
        if (!full) link.appendChild(el("span", "k95-go", "Prijava →"));
        item.appendChild(link);
        list.appendChild(item);
      });
      container.appendChild(list);
    }
    // "vse" covers both programs, which live on separate pages — so it gets
    // a button for each instead of one that would hide half the sessions.
    var actions = el("div", "k95-actions");
    var pages = program === "redna" || program === "zacetna" ? [program] : ["redna", "zacetna"];
    pages.forEach(function (key, index) {
      var label = pages.length === 1 ? "Vsi termini" : PROGRAM_LABELS[key];
      var button = el("a", "k95-all" + (index > 0 ? " k95-secondary" : ""), label);
      button.href = PROGRAM_PAGES[key];
      actions.appendChild(button);
    });
    container.appendChild(actions);
  }

  function load(container) {
    var program = container.getAttribute("data-program") || "vse";
    var limit = container.getAttribute("data-limit") || "3";
    // A stalled request would otherwise leave the box blank forever.
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = controller
      ? setTimeout(function () {
          controller.abort();
        }, REQUEST_TIMEOUT_MS)
      : null;
    fetch(API + "?program=" + encodeURIComponent(program) + "&limit=" + encodeURIComponent(limit), {
      signal: controller ? controller.signal : undefined,
    })
      .then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then(function (data) {
        render(container, data.termini || [], program, "ok", data.scarceThreshold || 3);
      })
      .catch(function () {
        render(container, [], program, "error", 3);
      })
      .then(function () {
        if (timer) clearTimeout(timer);
      });
  }

  function init() {
    addStyles();
    var containers = document.querySelectorAll("[data-koda95-termini]");
    for (var i = 0; i < containers.length; i++) {
      load(containers[i]);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
