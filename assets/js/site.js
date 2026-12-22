(function () {
  var root = document.documentElement;
  var lang = root.getAttribute("data-lang") || "zh";
  var copy = {
    zh: {
      searchLabel: "搜索本站",
      searchPlaceholder: "搜索名称、网址或分类",
      loading: "正在载入目录…",
      empty: "没有找到匹配的网站。",
      count: function (n) { return "共 " + n + " 个网站"; },
      loadError: "目录加载失败，请刷新页面重试。",
      categories: "分类",
      close: "关闭"
    },
    en: {
      searchLabel: "Search this site",
      searchPlaceholder: "Search name, URL, or category",
      loading: "Loading the directory…",
      empty: "No matching sites.",
      count: function (n) { return n + " sites"; },
      loadError: "The directory could not be loaded. Refresh and try again.",
      categories: "Categories",
      close: "Close"
    }
  }[lang];

  try { localStorage.setItem("jifeng-lang", lang); } catch (e) {}

  var searchInput = document.getElementById("site-search");
  var statusEl = document.getElementById("status");
  var listEl = document.getElementById("site-list");
  var topbar = document.querySelector(".topbar");
  var sideList = document.getElementById("side-list");
  var pageShell = document.getElementById("page-shell");
  var navToggle = document.getElementById("nav-toggle");
  var navBackdrop = document.getElementById("nav-backdrop");
  if (!searchInput || !listEl || !sideList || !pageShell) return;

  function syncStickyOffset() {
    if (topbar) root.style.setProperty("--topbar-h", topbar.offsetHeight + "px");
  }

  function mobileNav() {
    return window.matchMedia("(max-width: 900px)").matches;
  }

  function syncNavChrome() {
    var open = pageShell.classList.contains("nav-open");
    if (navBackdrop) navBackdrop.hidden = !(mobileNav() && open);
    document.body.classList.toggle("nav-locked", mobileNav() && open);
    if (mobileNav()) {
      if (navToggle) navToggle.textContent = open ? copy.close : copy.categories;
    } else {
      pageShell.classList.remove("nav-open");
      document.body.classList.remove("nav-locked");
      if (navToggle) navToggle.textContent = copy.categories;
    }
  }

  function closeMobileNav() {
    pageShell.classList.remove("nav-open");
    syncNavChrome();
  }

  searchInput.setAttribute("placeholder", copy.searchPlaceholder);
  var label = document.querySelector(".search-wrap label");
  if (label) label.textContent = copy.searchLabel;
  statusEl.textContent = copy.loading;

  var state = { data: null, category: "", query: "" };
  var spyLock = false;
  var spyQueued = false;

  function displayUrl(url) {
    try {
      var parsed = new URL(url);
      return parsed.hostname.replace(/^www\./, "") + (parsed.pathname === "/" ? "" : parsed.pathname);
    } catch (e) {
      return url;
    }
  }

  function letter(title, url) {
    var source = (title || "").trim();
    if (!source) {
      try { source = new URL(url).hostname.replace(/^www\./, ""); } catch (e) { source = "?"; }
    }
    return (source.charAt(0) || "?").toUpperCase();
  }

  function faviconCandidates(url) {
    var list = [];
    try {
      var parsed = new URL(url);
      var host = parsed.hostname;
      if (!host) return list;
      list.push("https://" + host + "/favicon.ico");
      if (parsed.protocol === "http:") list.push("http://" + host + "/favicon.ico");
      if (host.indexOf("www.") === 0) list.push("https://" + host.slice(4) + "/favicon.ico");
      else list.push("https://www." + host + "/favicon.ico");
    } catch (e) {}
    return list;
  }

  function loadFavicon(icon, title, url) {
    var sources = faviconCandidates(url);
    icon.textContent = letter(title, url);
    if (!sources.length) return;

    var index = 0;
    var settled = false;
    function tryNext() {
      if (settled) return;
      if (index >= sources.length) {
        icon.textContent = letter(title, url);
        return;
      }
      var attempt = index;
      var img = document.createElement("img");
      var finished = false;
      img.alt = "";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      function fail() {
        if (finished || settled || attempt !== index - 1) return;
        finished = true;
        tryNext();
      }
      img.addEventListener("error", fail);
      img.addEventListener("load", function () {
        if (finished || settled || attempt !== index - 1) return;
        if (!img.naturalWidth) {
          fail();
          return;
        }
        finished = true;
        settled = true;
        icon.textContent = "";
        icon.appendChild(img);
      });
      index += 1;
      img.src = sources[attempt];
      window.setTimeout(fail, 2200);
    }
    tryNext();
  }

  function matches(link, category, query) {
    if (!query) return true;
    var hay = [link.title, link.description, link.url, displayUrl(link.url), category.name].join(" ").toLowerCase();
    return hay.indexOf(query) !== -1;
  }

  function setActive(id) {
    state.category = id;
    var buttons = sideList.querySelectorAll(".side-item");
    for (var i = 0; i < buttons.length; i++) {
      var on = buttons[i].dataset.category === id;
      buttons[i].classList.toggle("is-active", on);
      if (on) {
        var top = buttons[i].offsetTop;
        var bottom = top + buttons[i].offsetHeight;
        if (top < sideList.scrollTop) sideList.scrollTop = top;
        else if (bottom > sideList.scrollTop + sideList.clientHeight) {
          sideList.scrollTop = bottom - sideList.clientHeight;
        }
      }
    }
  }

  function jumpToCategory(id) {
    var section = document.getElementById("section-" + id);
    if (!section) return;
    var offset = topbar ? topbar.offsetHeight : 0;
    var target = Math.max(0, window.scrollY + section.getBoundingClientRect().top - offset - 12);
    spyLock = true;
    window.scrollTo({ top: target, behavior: "auto" });
    setActive(id);
    window.setTimeout(function () { spyLock = false; }, 80);
  }

  function syncActiveFromScroll() {
    if (spyLock || state.query.trim() || !state.data) return;
    var offset = (topbar ? topbar.offsetHeight : 0) + 28;
    var current = state.data.categories[0] ? state.data.categories[0].id : "";
    for (var i = 0; i < state.data.categories.length; i++) {
      var section = document.getElementById("section-" + state.data.categories[i].id);
      if (!section) continue;
      if (section.getBoundingClientRect().top - offset <= 0) current = state.data.categories[i].id;
    }
    if (current && current !== state.category) setActive(current);
  }

  function queueSpy() {
    if (spyQueued) return;
    spyQueued = true;
    window.requestAnimationFrame(function () {
      spyQueued = false;
      syncActiveFromScroll();
    });
  }

  function renderButtons() {
    sideList.innerHTML = "";
    state.data.categories.forEach(function (category) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "side-item" + (state.category === category.id ? " is-active" : "");
      btn.dataset.category = category.id;
      btn.textContent = category.name;
      btn.addEventListener("click", function () {
        closeMobileNav();
        if (state.query.trim()) {
          state.query = "";
          searchInput.value = "";
          render();
        }
        jumpToCategory(category.id);
      });
      sideList.appendChild(btn);
    });
  }

  function makeCard(link, category) {
    var card = document.createElement("a");
    card.className = "site-card";
    card.href = link.url;
    card.target = "_blank";
    card.rel = "noopener noreferrer";
    card.title = link.title ? link.title + " · " + link.url : link.url;

    var main = document.createElement("span");
    main.className = "site-card-main";

    var icon = document.createElement("span");
    icon.className = "site-icon";
    loadFavicon(icon, link.title, link.url);

    var text = document.createElement("span");
    text.className = "site-card-text";

    var name = document.createElement("span");
    name.className = "site-name";
    name.textContent = link.title || displayUrl(link.url);

    var desc = document.createElement("span");
    desc.className = "site-desc";
    desc.textContent = link.description || "";

    text.appendChild(name);
    text.appendChild(desc);
    main.appendChild(icon);
    main.appendChild(text);

    var foot = document.createElement("span");
    foot.className = "site-card-foot";
    var cat = document.createElement("span");
    cat.className = "site-category";
    cat.textContent = category.name;
    foot.appendChild(cat);

    card.appendChild(main);
    card.appendChild(foot);
    return card;
  }

  function renderList() {
    var query = state.query.trim().toLowerCase();
    var total = 0;
    listEl.innerHTML = "";

    if (query) {
      var results = document.createElement("div");
      results.className = "site-grid";
      state.data.categories.forEach(function (category) {
        category.links.forEach(function (link) {
          if (!matches(link, category, query)) return;
          total += 1;
          results.appendChild(makeCard(link, category));
        });
      });
      if (total) listEl.appendChild(results);
      statusEl.textContent = total ? copy.count(total) : copy.empty;
      syncStickyOffset();
      return;
    }

    if (!state.data.categories.length) {
      statusEl.textContent = copy.empty;
      return;
    }
    if (!state.category) state.category = state.data.categories[0].id;

    state.data.categories.forEach(function (category) {
      total += category.links.length;
      var block = document.createElement("div");
      block.className = "group-block";
      block.id = "section-" + category.id;
      var groupTitle = document.createElement("h2");
      groupTitle.className = "group-title";
      groupTitle.textContent = category.name;
      block.appendChild(groupTitle);

      var list = document.createElement("div");
      list.className = "site-grid";
      category.links.forEach(function (link) {
        list.appendChild(makeCard(link, category));
      });
      block.appendChild(list);
      listEl.appendChild(block);
    });
    statusEl.textContent = total ? copy.count(total) : copy.empty;
    syncStickyOffset();
    queueSpy();
  }

  function render() {
    renderButtons();
    renderList();
  }

  searchInput.addEventListener("input", function () {
    state.query = searchInput.value;
    render();
    if (state.query.trim()) {
      var topbarBottom = topbar ? topbar.getBoundingClientRect().bottom : 0;
      if (searchInput.getBoundingClientRect().top < topbarBottom + 8) {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    }
  });

  if (navToggle) {
    navToggle.addEventListener("click", function () {
      if (!mobileNav()) return;
      pageShell.classList.toggle("nav-open");
      syncNavChrome();
    });
  }
  if (navBackdrop) navBackdrop.addEventListener("click", closeMobileNav);

  window.addEventListener("scroll", queueSpy, { passive: true });
  window.addEventListener("resize", function () {
    syncStickyOffset();
    syncNavChrome();
    queueSpy();
  });
  syncStickyOffset();
  syncNavChrome();

  fetch("../data/" + lang + ".json")
    .then(function (res) {
      if (!res.ok) throw new Error("bad status");
      return res.json();
    })
    .then(function (data) {
      state.data = data;
      state.category = data.categories[0] ? data.categories[0].id : "";
      render();
    })
    .catch(function () {
      statusEl.textContent = copy.loadError;
    });
})();
