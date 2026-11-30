(function () {
  "use strict";

  var DATA = window.SHEET_DATA;
  if (!DATA || !Array.isArray(DATA.problems)) {
    throw new Error("Sheet data failed to load.");
  }

  var KEY = "infosys-sheet-progress-v1";
  var TIERS = ["All", "Easy", "Medium", "Hard", "Complex", "Onsite"];
  var TIER_ORDER = { Easy: 0, Medium: 1, Hard: 2, Complex: 3, Onsite: 4 };
  var STATUS_ORDER = { "not-started": 0, revise: 1, solved: 2 };
  var LABEL_ORDER = { PYQ: 0, "Official sample": 1, Practice: 2 };
  var COLS = [
    ["day", "Day"],
    ["title", "Problem"],
    ["tier", "Tier"],
    ["topic", "Topic"],
    ["label", "Label"],
    ["source", "Reported in"],
    ["practice", "Practice"],
    ["status", "Status"],
  ];

  var problems = DATA.problems.slice().sort(function (a, b) {
    return a.id - b.id;
  });
  var byId = new Map(problems.map(function (p) { return [p.id, p]; }));
  var idSet = new Set(problems.map(function (p) { return String(p.id); }));
  var byDay = new Map();
  problems.forEach(function (p) {
    if (!byDay.has(p.day)) byDay.set(p.day, []);
    byDay.get(p.day).push(p);
  });

  var state = {
    tier: "All",
    topic: "All topics",
    label: "All labels",
    status: "All statuses",
    day: "All",
    q: "",
    sortKey: "day",
    sortDir: "asc",
  };

  var progress = {};

  var heroSolved = document.getElementById("heroSolved");
  var heroTotal = document.getElementById("heroTotal");
  var heroMeta = document.getElementById("heroMeta");
  var overallFill = document.getElementById("overallFill");
  var overallTrack = document.getElementById("overallTrack");
  var trackerMsg = document.getElementById("trackerMsg");
  var dayGrid = document.getElementById("dayGrid");
  var tierRow = document.getElementById("tierRow");
  var topicFilter = document.getElementById("topicFilter");
  var labelFilter = document.getElementById("labelFilter");
  var statusFilter = document.getElementById("statusFilter");
  var searchFilter = document.getElementById("searchFilter");
  var resultCount = document.getElementById("resultCount");
  var emptyState = document.getElementById("emptyState");
  var tableWrap = document.getElementById("tableWrap");
  var cardList = document.getElementById("cardList");
  var probHead = document.getElementById("probHead");
  var probBody = document.getElementById("probBody");
  var planList = document.getElementById("planList");
  var revisionList = document.getElementById("revisionList");
  var topicBars = document.getElementById("topicBars");

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function statusOf(id) {
    return progress[String(id)] || "not-started";
  }

  function normalizeStatus(value) {
    if (typeof value !== "string") return null;
    var key = value.trim().toLowerCase();
    if (key === "not-started" || key === "not started") return "not-started";
    if (key === "solved") return "solved";
    if (key === "revise") return "revise";
    return null;
  }

  function sanitize(map) {
    var out = {};
    if (!map || typeof map !== "object") return out;
    Object.keys(map).forEach(function (key) {
      if (!/^\d+$/.test(key) || !idSet.has(key)) return;
      var norm = normalizeStatus(map[key]);
      if (norm && norm !== "not-started") out[key] = norm;
    });
    return out;
  }

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!raw || typeof raw !== "object") return {};
      var map = raw.status && typeof raw.status === "object" ? raw.status : null;
      return map ? sanitize(map) : {};
    } catch (err) {
      return {};
    }
  }

  function save() {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, status: progress }));
  }

  function say(text, isError) {
    trackerMsg.textContent = text || "";
    trackerMsg.classList.toggle("is-error", !!isError);
  }

  function labelText(label) {
    return label === "PYQ" ? "Verified PYQ" : label;
  }

  function labelClass(label) {
    if (label === "PYQ") return "badge badge-pyq";
    if (label === "Official sample") return "badge badge-official";
    return "badge badge-practice";
  }

  function tierClass(tier) {
    return "badge badge-" + String(tier).toLowerCase();
  }

  function extLink(text, href) {
    var a = document.createElement("a");
    a.className = "text-link";
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.appendChild(document.createTextNode(text));
    var sr = el("span", "sr-only", " (opens in a new tab)");
    a.appendChild(sr);
    return a;
  }

  function statusSelect(problem) {
    var sel = document.createElement("select");
    sel.className = "status-select";
    sel.setAttribute("aria-label", "Status for " + problem.title);
    [
      ["not-started", "Not started"],
      ["solved", "Solved"],
      ["revise", "Revise"],
    ].forEach(function (pair) {
      var opt = document.createElement("option");
      opt.value = pair[0];
      opt.textContent = pair[1];
      sel.appendChild(opt);
    });
    sel.value = statusOf(problem.id);
    sel.addEventListener("change", function () {
      setStatus(problem.id, sel.value);
    });
    return sel;
  }

  function sortValue(problem, key) {
    switch (key) {
      case "day":
        return problem.day * 1000 + problem.id;
      case "title":
        return problem.title.toLowerCase();
      case "tier":
        return TIER_ORDER[problem.tier];
      case "topic":
        return problem.topic.toLowerCase();
      case "label":
        return LABEL_ORDER[problem.label];
      case "source":
        return problem.source.toLowerCase();
      case "practice":
        return problem.practice.toLowerCase();
      case "status":
        return STATUS_ORDER[statusOf(problem.id)];
      default:
        return problem.id;
    }
  }

  function compare(a, b) {
    var va = sortValue(a, state.sortKey);
    var vb = sortValue(b, state.sortKey);
    var cmp = 0;
    if (typeof va === "number" && typeof vb === "number") cmp = va - vb;
    else cmp = String(va).localeCompare(String(vb));
    if (cmp === 0) cmp = a.id - b.id;
    return state.sortDir === "asc" ? cmp : -cmp;
  }

  function matches(problem) {
    if (state.tier !== "All" && problem.tier !== state.tier) return false;
    if (state.topic !== "All topics" && problem.topic !== state.topic) return false;
    if (state.label !== "All labels" && problem.label !== state.label) return false;
    if (state.status !== "All statuses" && statusOf(problem.id) !== state.status) return false;
    if (state.day !== "All" && problem.day !== state.day) return false;
    if (state.q) {
      var hay = (
        problem.title + " " +
        problem.summary + " " +
        problem.topic + " " +
        problem.practice + " " +
        problem.source
      ).toLowerCase();
      if (hay.indexOf(state.q.trim().toLowerCase()) === -1) return false;
    }
    return true;
  }

  function visibleProblems() {
    return problems.filter(matches).sort(compare);
  }

  function paintSort() {
    probHead.querySelectorAll("[data-sort]").forEach(function (btn) {
      var key = btn.dataset.sort;
      var on = key === state.sortKey;
      btn.classList.toggle("is-active", on);
      btn.textContent = btn.dataset.label + (on ? (state.sortDir === "asc" ? " ↑" : " ↓") : "");
      btn.closest("th").setAttribute(
        "aria-sort",
        on ? (state.sortDir === "asc" ? "ascending" : "descending") : "none"
      );
    });
  }

  function appendCells(parent, problem, idPrefix) {
    parent.dataset.problem = String(problem.id);
    parent.dataset.status = statusOf(problem.id);
    if (idPrefix) parent.id = idPrefix + problem.id;
  }

  function renderLists() {
    var rows = visibleProblems();
    paintSort();
    probBody.replaceChildren();
    cardList.replaceChildren();

    var tableFrag = document.createDocumentFragment();
    var cardFrag = document.createDocumentFragment();

    rows.forEach(function (problem) {
      var tr = document.createElement("tr");
      appendCells(tr, problem, "p-");

      var day = document.createElement("td");
      day.appendChild(el("div", "p-day", "Day " + problem.day));
      day.appendChild(el("div", "p-id", "#" + problem.id));

      var title = document.createElement("td");
      title.appendChild(el("div", "p-title", problem.title));
      title.appendChild(el("div", "p-summary", problem.summary));

      var tier = document.createElement("td");
      tier.appendChild(el("span", tierClass(problem.tier), problem.tier));

      var topic = document.createElement("td");
      topic.appendChild(el("div", "topic-text", problem.topic));

      var label = document.createElement("td");
      var badge = el("span", labelClass(problem.label), labelText(problem.label));
      if (problem.label === "Practice") {
        badge.title = "Closest free problem to practise, not the original question.";
      }
      label.appendChild(badge);

      var source = document.createElement("td");
      source.appendChild(extLink(problem.source, problem.sourceUrl));

      var practice = document.createElement("td");
      practice.appendChild(extLink(problem.practice, problem.practiceUrl));

      var status = document.createElement("td");
      status.appendChild(statusSelect(problem));

      tr.append(day, title, tier, topic, label, source, practice, status);
      tableFrag.appendChild(tr);

      var card = el("article", "q-card");
      appendCells(card, problem, "pm-");
      var meta = el("div", "card-meta");
      meta.appendChild(el("span", "mono", "Day " + problem.day));
      meta.appendChild(el("span", "mono", "#" + problem.id));
      meta.appendChild(el("span", tierClass(problem.tier), problem.tier));
      var cardBadge = el("span", labelClass(problem.label), labelText(problem.label));
      if (problem.label === "Practice") {
        cardBadge.title = "Closest free problem to practise, not the original question.";
      }
      meta.appendChild(cardBadge);
      card.appendChild(meta);
      card.appendChild(el("p", "p-title", problem.title));
      card.appendChild(el("p", "p-summary", problem.summary));
      card.appendChild(el("p", "topic-text", problem.topic));
      var links = el("div", "card-links");
      links.appendChild(extLink(problem.source, problem.sourceUrl));
      links.appendChild(extLink(problem.practice, problem.practiceUrl));
      card.appendChild(links);
      card.appendChild(statusSelect(problem));
      cardFrag.appendChild(card);
    });

    probBody.appendChild(tableFrag);
    cardList.appendChild(cardFrag);

    var text = "Showing " + rows.length + " of " + problems.length;
    if (state.day !== "All") text += " · Day " + state.day;
    resultCount.textContent = text;

    var none = rows.length === 0;
    emptyState.hidden = !none;
    tableWrap.hidden = none;
    cardList.hidden = none;
  }

  function paintHero() {
    var solved = 0;
    var revise = 0;
    problems.forEach(function (problem) {
      var status = statusOf(problem.id);
      if (status === "solved") solved += 1;
      else if (status === "revise") revise += 1;
    });
    var untouched = problems.length - solved - revise;
    heroSolved.textContent = String(solved);
    heroTotal.textContent = String(problems.length);
    heroMeta.textContent = revise + " to revise · " + untouched + " not started";
    overallFill.style.width = (problems.length ? (solved / problems.length) * 100 : 0) + "%";
    overallTrack.setAttribute("aria-valuemax", String(problems.length));
    overallTrack.setAttribute("aria-valuenow", String(solved));
    overallTrack.setAttribute("aria-valuetext", solved + " of " + problems.length + " solved");
  }

  function paintTiers() {
    tierRow.querySelectorAll("[data-tier]").forEach(function (btn) {
      var tier = btn.dataset.tier;
      var items = tier === "All" ? problems : problems.filter(function (p) { return p.tier === tier; });
      var solved = items.filter(function (p) { return statusOf(p.id) === "solved"; }).length;
      btn.querySelector(".tier-frac").textContent = solved + "/" + items.length;
      var on = state.tier === tier;
      btn.setAttribute("aria-checked", on ? "true" : "false");
      btn.tabIndex = on ? 0 : -1;
    });
  }

  function paintDays() {
    dayGrid.querySelectorAll(".day-cell").forEach(function (btn) {
      var day = Number(btn.dataset.day);
      var items = byDay.get(day) || [];
      var solved = items.filter(function (p) { return statusOf(p.id) === "solved"; }).length;
      var revise = items.filter(function (p) { return statusOf(p.id) === "revise"; }).length;
      var plan = DATA.plan.find(function (item) { return item.day === day; });
      btn.querySelector(".day-frac").textContent = solved + "/" + items.length;
      btn.querySelector(".day-meter > span").style.width =
        (items.length ? (solved / items.length) * 100 : 0) + "%";
      btn.classList.toggle("is-done", items.length > 0 && solved === items.length);
      var pressed = state.day === day;
      btn.setAttribute("aria-pressed", pressed ? "true" : "false");
      btn.setAttribute(
        "aria-label",
        "Day " + day + ", " + solved + " of " + items.length + " solved" +
          (revise ? ", " + revise + " to revise" : "") +
          ". " + (plan ? plan.focus + ". " : "") +
          (pressed ? "Showing this day. Activate to show every day." : "Activate to filter the sheet to this day.")
      );
    });
  }

  function paintPips() {
    document.querySelectorAll("[data-for-id]").forEach(function (node) {
      var pip = node.querySelector(".pip");
      if (!pip) return;
      var status = statusOf(node.dataset.forId);
      pip.className = "pip" + (status === "not-started" ? "" : " " + status);
    });
  }

  function applyProgress() {
    paintHero();
    paintTiers();
    paintDays();
    paintPips();
    if (state.status !== "All statuses") {
      renderLists();
      return;
    }
    document.querySelectorAll("[data-problem]").forEach(function (node) {
      var status = statusOf(node.dataset.problem);
      node.dataset.status = status;
      var sel = node.querySelector("select");
      if (sel && sel.value !== status) sel.value = status;
    });
  }

  function setStatus(id, value) {
    var norm = normalizeStatus(value) || "not-started";
    var key = String(id);
    if (norm === "not-started") delete progress[key];
    else progress[key] = norm;
    save();
    applyProgress();
  }

  function syncControls() {
    topicFilter.value = state.topic;
    labelFilter.value = state.label;
    statusFilter.value = state.status;
    searchFilter.value = state.q;
  }

  function showDay(day) {
    state.day = day;
    paintDays();
    renderLists();
    var target = document.getElementById("problem-results");
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function focusProblem(id) {
    state.tier = "All";
    state.topic = "All topics";
    state.label = "All labels";
    state.status = "All statuses";
    state.day = "All";
    state.q = "";
    syncControls();
    paintTiers();
    paintDays();
    renderLists();
    var narrow = window.matchMedia("(max-width: 767px)").matches;
    var node = document.getElementById((narrow ? "pm-" : "p-") + id);
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    node.classList.add("flash");
    window.setTimeout(function () { node.classList.remove("flash"); }, 1400);
  }

  function buildDays() {
    dayGrid.replaceChildren();
    DATA.plan.forEach(function (plan) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "day-cell";
      btn.dataset.day = String(plan.day);
      btn.appendChild(el("div", "day-k", "Day " + plan.day));
      btn.appendChild(el("div", "day-frac", "0/" + plan.count));
      var meter = el("div", "day-meter");
      meter.appendChild(document.createElement("span"));
      btn.appendChild(meter);
      btn.addEventListener("click", function () {
        state.day = state.day === plan.day ? "All" : plan.day;
        paintDays();
        renderLists();
        if (state.day !== "All") {
          document.getElementById("problem-results").scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
      dayGrid.appendChild(btn);
    });
  }

  function buildHead() {
    var tr = document.createElement("tr");
    COLS.forEach(function (col) {
      var th = document.createElement("th");
      th.scope = "col";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sort-btn";
      btn.dataset.sort = col[0];
      btn.dataset.label = col[1];
      btn.textContent = col[1];
      th.appendChild(btn);
      tr.appendChild(th);
    });
    probHead.replaceChildren(tr);
    probHead.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-sort]");
      if (!btn) return;
      var key = btn.dataset.sort;
      if (state.sortKey === key) state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      else {
        state.sortKey = key;
        state.sortDir = "asc";
      }
      renderLists();
    });
  }

  function fillTopics() {
    var topics = Array.from(new Set(problems.map(function (p) { return p.topic; }))).sort(function (a, b) {
      return a.localeCompare(b);
    });
    topics.forEach(function (topic) {
      var opt = document.createElement("option");
      opt.value = topic;
      opt.textContent = topic;
      topicFilter.appendChild(opt);
    });
  }

  function jumpButton(problem, text) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "jump";
    btn.dataset.forId = String(problem.id);
    var pip = el("span", "pip");
    pip.setAttribute("aria-hidden", "true");
    btn.appendChild(pip);
    btn.appendChild(el("span", null, text));
    btn.addEventListener("click", function () { focusProblem(problem.id); });
    return btn;
  }

  function renderPlan() {
    planList.replaceChildren();
    DATA.plan.forEach(function (plan) {
      var card = el("article", "plan-card");
      var head = el("div", "plan-head");
      var titles = el("div");
      titles.appendChild(el("h3", "plan-title", "Day " + plan.day));
      titles.appendChild(el("p", "plan-meta", plan.count + " problems · " + plan.mix));
      head.appendChild(titles);
      var open = document.createElement("button");
      open.type = "button";
      open.className = "quiet-btn";
      open.textContent = "Show in sheet";
      open.addEventListener("click", function () { showDay(plan.day); });
      head.appendChild(open);
      card.appendChild(head);

      var mix = el("div", "mix");
      mix.setAttribute("aria-hidden", "true");
      plan.mix.split("").forEach(function (ch) {
        mix.appendChild(el("i", "mix-" + ch.toLowerCase(), ch));
      });
      card.appendChild(mix);
      card.appendChild(el("p", "plan-focus", plan.focus));

      var list = el("ul", "jump-list");
      (byDay.get(plan.day) || []).forEach(function (problem) {
        var li = document.createElement("li");
        li.appendChild(jumpButton(problem, problem.title));
        list.appendChild(li);
      });
      card.appendChild(list);
      planList.appendChild(card);
    });
  }

  function renderRevision() {
    revisionList.replaceChildren();
    DATA.revision.forEach(function (block) {
      var card = el("article", "rev-card");
      card.appendChild(el("p", "kicker", block.kicker));
      card.appendChild(el("h3", "rev-title", block.label));
      card.appendChild(el("p", "rev-plan", block.plan));
      if (block.problems && block.problems.length) {
        var list = el("ul", "jump-list");
        block.problems.forEach(function (id) {
          var problem = byId.get(id);
          if (!problem) return;
          var li = document.createElement("li");
          li.appendChild(jumpButton(problem, "#" + problem.id + " " + problem.title));
          list.appendChild(li);
        });
        card.appendChild(list);
      }
      if (block.links && block.links.length) {
        var links = el("ul", "mock-links");
        block.links.forEach(function (link) {
          var li = document.createElement("li");
          li.appendChild(extLink(link.label, link.href));
          links.appendChild(li);
        });
        card.appendChild(links);
      }
      revisionList.appendChild(card);
    });
  }

  function renderTopics() {
    var counts = new Map();
    problems.forEach(function (problem) {
      if (problem.label !== "PYQ" || problem.tier === "Onsite") return;
      counts.set(problem.topic, (counts.get(problem.topic) || 0) + 1);
    });
    var rows = Array.from(counts.entries()).sort(function (a, b) {
      return b[1] - a[1] || a[0].localeCompare(b[0]);
    }).slice(0, 10);
    var max = rows.length ? rows[0][1] : 1;
    topicBars.replaceChildren();
    rows.forEach(function (row, index) {
      var wrap = el("div", "bar-row" + (index === 0 ? " is-top" : ""));
      wrap.appendChild(el("div", "bar-label", row[0]));
      var track = el("div", "bar-track");
      var fill = el("div", "bar-fill");
      fill.style.width = (row[1] / max) * 100 + "%";
      track.appendChild(fill);
      track.setAttribute("role", "img");
      track.setAttribute("aria-label", row[0] + ": " + row[1] + " online-test previous-year questions");
      wrap.appendChild(track);
      wrap.appendChild(el("div", "bar-value", String(row[1])));
      topicBars.appendChild(wrap);
    });
    var oa = problems.filter(function (p) { return p.label === "PYQ" && p.tier !== "Onsite"; }).length;
    var oaCount = document.getElementById("oaCount");
    if (oaCount) oaCount.textContent = String(oa);
  }

  function extractStatusMap(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    if (data.status && typeof data.status === "object" && !Array.isArray(data.status)) return data.status;
    var keys = Object.keys(data);
    if (keys.length && keys.every(function (key) { return /^\d+$/.test(key); })) return data;
    return null;
  }

  function exportProgress() {
    var payload = {
      sheet: "infosys-sp-dse",
      version: 1,
      exportedAt: new Date().toISOString(),
      status: Object.assign({}, progress),
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "infosys-sp-dse-progress.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    say("Exported progress.");
  }

  function bind() {
    document.getElementById("exportBtn").addEventListener("click", exportProgress);
    document.getElementById("importBtn").addEventListener("click", function () {
      document.getElementById("importFile").click();
    });
    document.getElementById("importFile").addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      event.target.value = "";
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var data;
        try {
          data = JSON.parse(String(reader.result || ""));
        } catch (err) {
          say("That file isn’t valid JSON.", true);
          return;
        }
        var map = extractStatusMap(data);
        if (!map) {
          say("That file isn’t a progress export from this sheet.", true);
          return;
        }
        var next = sanitize(map);
        var known = Object.keys(map).filter(function (key) { return idSet.has(key); }).length;
        if (known === 0 && Object.keys(map).length > 0) {
          say("No problem numbers in that file match this sheet.", true);
          return;
        }
        if (Object.keys(progress).length && !window.confirm("Replace saved progress on this device with this file?")) {
          return;
        }
        progress = next;
        save();
        applyProgress();
        say("Imported progress.");
      };
      reader.readAsText(file);
    });

    document.getElementById("resetBtn").addEventListener("click", function () {
      if (!window.confirm("Reset all saved progress on this device? This cannot be undone.")) return;
      progress = {};
      save();
      applyProgress();
      say("Progress reset.");
    });

    topicFilter.addEventListener("change", function () {
      state.topic = topicFilter.value;
      renderLists();
    });
    labelFilter.addEventListener("change", function () {
      state.label = labelFilter.value;
      renderLists();
    });
    statusFilter.addEventListener("change", function () {
      state.status = statusFilter.value;
      renderLists();
    });
    searchFilter.addEventListener("input", function () {
      state.q = searchFilter.value;
      renderLists();
    });
    document.getElementById("resetFilters").addEventListener("click", function () {
      state.tier = "All";
      state.topic = "All topics";
      state.label = "All labels";
      state.status = "All statuses";
      state.day = "All";
      state.q = "";
      syncControls();
      paintTiers();
      paintDays();
      renderLists();
    });

    tierRow.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-tier]");
      if (!btn) return;
      state.tier = btn.dataset.tier;
      paintTiers();
      renderLists();
    });
    tierRow.addEventListener("keydown", function (event) {
      var keys = ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"];
      if (keys.indexOf(event.key) === -1) return;
      var buttons = Array.prototype.slice.call(tierRow.querySelectorAll("[data-tier]"));
      var index = buttons.findIndex(function (btn) { return btn.getAttribute("aria-checked") === "true"; });
      var dir = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
      var next = buttons[(index + dir + buttons.length) % buttons.length];
      state.tier = next.dataset.tier;
      paintTiers();
      renderLists();
      next.focus();
      event.preventDefault();
    });

    var themeBtn = document.getElementById("themeToggle");
    function syncThemeLabel() {
      var dark = document.documentElement.classList.contains("dark");
      themeBtn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    }
    themeBtn.addEventListener("click", function () {
      var dark = document.documentElement.classList.toggle("dark");
      localStorage.setItem("theme", dark ? "dark" : "light");
      syncThemeLabel();
    });
    syncThemeLabel();

    document.getElementById("javaTemplate").textContent = DATA.template;
    var copyBtn = document.getElementById("copyTemplate");
    copyBtn.addEventListener("click", function () {
      var text = DATA.template;
      var done = function () {
        copyBtn.textContent = "Copied";
        window.setTimeout(function () { copyBtn.textContent = "Copy template"; }, 1400);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () {
          fallbackCopy(text);
          done();
        });
      } else {
        fallbackCopy(text);
        done();
      }
    });

    window.addEventListener("storage", function (event) {
      if (event.key !== KEY) return;
      progress = load();
      applyProgress();
    });

    var navLinks = Array.prototype.slice.call(document.querySelectorAll("a.nav-link"));
    var sections = navLinks.map(function (link) {
      return document.querySelector(link.getAttribute("href"));
    }).filter(Boolean);
    function spy() {
      var y = window.scrollY + 130;
      var current = sections[0];
      sections.forEach(function (section) {
        if (section.offsetTop <= y) current = section;
      });
      navLinks.forEach(function (link) {
        link.classList.toggle("is-on", current && link.getAttribute("href") === "#" + current.id);
      });
    }
    window.addEventListener("scroll", spy, { passive: true });
    spy();
  }

  function fallbackCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }

  TIERS.forEach(function (tier) {
    if (!tierRow.querySelector('[data-tier="' + tier + '"]')) {
      throw new Error("Missing tier control " + tier);
    }
  });

  progress = load();
  fillTopics();
  buildHead();
  buildDays();
  renderTopics();
  renderPlan();
  renderRevision();
  bind();
  renderLists();
  applyProgress();
})();
