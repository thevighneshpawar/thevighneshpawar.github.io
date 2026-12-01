(function () {
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var header = document.querySelector(".site-header");
  var navCheck = document.getElementById("nav-toggle");
  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  var floatBtn = document.querySelector(".float-wa");
  function onScroll() {
    if (header) header.classList.toggle("is-stuck", window.scrollY > 24);
    if (floatBtn) floatBtn.classList.toggle("is-on", window.scrollY > window.innerHeight * 0.55);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  if (navCheck) {
    navCheck.addEventListener("change", function () {
      document.body.style.overflow = navCheck.checked ? "hidden" : "";
    });
    document.querySelectorAll(".nav-panel a").forEach(function (link) {
      link.addEventListener("click", function () {
        navCheck.checked = false;
        document.body.style.overflow = "";
      });
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && navCheck.checked) {
        navCheck.checked = false;
        document.body.style.overflow = "";
      }
    });
  }

  var heroMedia = document.querySelector("[data-parallax]");
  if (heroMedia && !reduced) {
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        var y = Math.min(window.scrollY, window.innerHeight);
        heroMedia.style.transform = "translate3d(0," + y * 0.18 + "px,0)";
        ticking = false;
      });
    }, { passive: true });
  }

  var revealNodes = document.querySelectorAll(".reveal");
  if (!reduced && "IntersectionObserver" in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0, rootMargin: "0px 0px -40px 0px" });
    revealNodes.forEach(function (node) { observer.observe(node); });
  } else {
    revealNodes.forEach(function (node) { node.classList.add("is-in"); });
  }

  var rail = document.querySelector(".rail");
  document.querySelectorAll("[data-rail]").forEach(function (button) {
    button.addEventListener("click", function () {
      if (!rail) return;
      var card = rail.querySelector(".gcard");
      var width = card ? card.getBoundingClientRect().width + 16 : 320;
      var dir = Number(button.getAttribute("data-rail")) || 1;
      rail.scrollBy({ left: width * dir, behavior: reduced ? "auto" : "smooth" });
    });
  });

  var catalog = document.getElementById("catalog");
  var cards = Array.prototype.slice.call(document.querySelectorAll("#trip-grid .card"));
  var empty = document.getElementById("empty-state");
  var count = document.getElementById("trip-count");
  var search = document.getElementById("trip-search");
  var moreBtn = document.getElementById("show-more");
  var filter = "all";
  var expanded = false;

  function applyFilter() {
    var query = (search && search.value || "").trim().toLowerCase();
    var shown = 0;
    var matched = 0;
    cards.forEach(function (card) {
      var kind = card.getAttribute("data-kind");
      var priced = card.getAttribute("data-priced") === "true";
      var hay = (card.getAttribute("data-search") || "").toLowerCase();
      var kindOk = filter === "all" || kind === filter || (kind === "both" && (filter === "domestic" || filter === "international")) || (filter === "priced" && priced);
      var textOk = !query || hay.indexOf(query) !== -1;
      var extra = card.hasAttribute("data-extra");
      var hideExtra = !expanded && filter === "all" && !query && extra;
      var visible = kindOk && textOk && !hideExtra;
      card.hidden = !visible;
      if (kindOk && textOk) matched += 1;
      if (visible) shown += 1;
    });
    if (count) {
      var noun = shown === 1 ? "trip" : "trips";
      count.textContent = "Showing " + shown + " of " + matched + " " + noun;
    }
    if (empty) empty.classList.toggle("is-on", shown === 0);
    if (moreBtn) {
      var hasExtra = cards.some(function (card) { return card.hasAttribute("data-extra"); });
      var hideButton = !hasExtra || filter !== "all" || query.length > 0;
      moreBtn.hidden = hideButton;
      moreBtn.textContent = expanded ? "Show fewer trips" : "View all destinations";
      moreBtn.setAttribute("aria-expanded", expanded ? "true" : "false");
    }
  }

  document.querySelectorAll(".filters button").forEach(function (button) {
    button.addEventListener("click", function () {
      filter = button.getAttribute("data-filter") || "all";
      document.querySelectorAll(".filters button").forEach(function (other) {
        other.setAttribute("aria-pressed", other === button ? "true" : "false");
      });
      applyFilter();
    });
  });

  if (search) search.addEventListener("input", applyFilter);
  if (moreBtn) {
    moreBtn.addEventListener("click", function () {
      expanded = !expanded;
      applyFilter();
    });
  }
  if (catalog) applyFilter();

  document.querySelectorAll("[data-jump]").forEach(function (button) {
    button.addEventListener("click", function () {
      var term = button.getAttribute("data-jump") || "";
      if (search) search.value = term;
      expanded = true;
      filter = "all";
      document.querySelectorAll(".filters button").forEach(function (other) {
        other.setAttribute("aria-pressed", other.getAttribute("data-filter") === "all" ? "true" : "false");
      });
      applyFilter();
      var target = document.getElementById("tours");
      if (target) target.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
    });
  });

  document.querySelectorAll("[data-enquire]").forEach(function (link) {
    link.addEventListener("click", function () {
      var destination = link.getAttribute("data-enquire");
      var select = document.getElementById("destination");
      var tripType = document.getElementById("trip-type");
      if (select && destination) {
        var match = Array.prototype.some.call(select.options, function (option) {
          return option.value === destination;
        });
        select.value = match ? destination : "Other";
      }
      if (tripType) {
        var kind = link.getAttribute("data-kind") || "";
        if (kind === "domestic" || kind === "international" || kind === "cruise") {
          tripType.value = kind;
        }
      }
      var note = link.getAttribute("data-note");
      var notes = document.getElementById("notes");
      if (note && notes && !notes.value) notes.value = note;
    });
  });

  var form = document.getElementById("enquiry-form");
  var error = document.getElementById("form-error");
  var status = document.getElementById("form-status");

  function readForm() {
    var data = {
      name: form.name.value.trim(),
      phone: form.phone.value.trim(),
      email: form.email.value.trim(),
      tripType: form.tripType.value,
      destination: form.destination.value,
      dates: form.dates.value.trim(),
      travellers: form.travellers.value.trim(),
      notes: form.notes.value.trim(),
      company: form.company ? form.company.value.trim() : ""
    };
    return data;
  }

  function validate(data) {
    if (data.company) return "Something went wrong. Please use WhatsApp or email instead.";
    if (!data.name) return "Please add your name.";
    var digits = data.phone.replace(/\D/g, "");
    if (digits.length < 8) return "Please add a phone number we can reach you on.";
    if (!data.destination) return "Please choose a destination, or pick Other.";
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      return "That email doesn’t look complete.";
    }
    return "";
  }

  function messageBody(data) {
    return [
      "Hello World In Pocket, I would like a quote.",
      "Name: " + data.name,
      "Phone: " + data.phone,
      data.email ? "Email: " + data.email : "",
      "Trip: " + data.tripType,
      "Destination: " + data.destination,
      data.dates ? "Dates: " + data.dates : "",
      data.travellers ? "Travellers: " + data.travellers : "",
      data.notes ? "Notes: " + data.notes : "",
      "Sent from the World In Pocket enquiry form."
    ].filter(Boolean).join("\n");
  }

  function submitTo(mode) {
    if (!form) return;
    var data = readForm();
    var problem = validate(data);
    if (error) error.textContent = problem;
    if (problem) {
      if (status) status.textContent = "";
      var field = !data.name ? form.name : (data.phone.replace(/\D/g, "").length < 8 ? form.phone : form.destination);
      if (field && field.focus) field.focus();
      return;
    }
    var body = messageBody(data);
    var url = mode === "email"
      ? "mailto:worldinpockettravel@gmail.com?subject=" + encodeURIComponent("Trip enquiry — " + data.destination) + "&body=" + encodeURIComponent(body)
      : "https://wa.me/918108041926?text=" + encodeURIComponent(body);
    if (status) {
      status.textContent = mode === "email"
        ? "Opening your email app with this enquiry filled in."
        : "Opening WhatsApp with this enquiry filled in.";
    }
    window.open(url, "_blank", "noopener");
  }

  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      submitTo("whatsapp");
    });
    var emailBtn = document.getElementById("email-enquiry");
    if (emailBtn) {
      emailBtn.addEventListener("click", function () { submitTo("email"); });
    }
  }
})();
