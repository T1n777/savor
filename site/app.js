(function () {
  "use strict";

  var MODE_KEY = "savor_site_mode";
  var ACCENT_KEY = "savor_site_accent";
  var VALID_MODES = { dark: true, light: true };
  var VALID_ACCENTS = { monochrome: true, terracotta: true, sage: true, lavender: true };

  var SLIDES = [
    {
      src: "assets/screenshots/01-cookbook.webp",
      title: "Cookbook & Diet Badges",
      subtitle: "🥬 Veg, 🥚 Egg, and 🍗 Non-Veg indicators paired with connected Material 3 cards and live cover photos.",
      highlights: [
        {
          icon: "layers",
          title: "Clear Diet Badges",
          text: "Every recipe carries a required 🥬 Veg, 🥚 Egg, or 🍗 Non-Veg badge right on the card."
        },
        {
          icon: "image",
          title: "Live Cover Photos",
          text: "Connected M3 card stacks highlight your dish photography without noisy 1px borders."
        },
        {
          icon: "check",
          title: "Offline-Ready List",
          text: "Your cookbook opens immediately from local MMKV cache, even without kitchen Wi-Fi."
        }
      ]
    },
    {
      src: "assets/screenshots/02-filter-sheet.webp",
      title: "75/25 Search & Smart Filter",
      subtitle: "Instant full-text search paired with multi-diet and Match any / Match all category filtering.",
      highlights: [
        {
          icon: "search",
          title: "Instant Full-Text Search",
          text: "Find any recipe by title, ingredient, or section note in milliseconds while typing."
        },
        {
          icon: "sliders",
          title: "Match Any / Match All",
          text: "Combine multiple diet chips and custom emoji categories to narrow weeknight options cleanly."
        },
        {
          icon: "zap",
          title: "75/25 Ergonomic Bar",
          text: "Keep search right under your thumb with one-tap access to the full filter sheet."
        }
      ]
    },
    {
      src: "assets/screenshots/03-recipe-detail.webp",
      title: "Multi-Section Recipes",
      subtitle: "Ingredient - Quantity checklists, custom sections, multi-photo carousels, and full revision history.",
      highlights: [
        {
          icon: "list",
          title: "Structured Checklists",
          text: "Organize ingredients as Ingredient - Quantity items grouped by Sauce, Marinade, or Topping."
        },
        {
          icon: "image",
          title: "Multi-Photo & Video Carousel",
          text: "Swipe through high-res photos and full-length cooking videos streamed via signed Garage S3 URLs."
        },
        {
          icon: "history",
          title: "Built-In Revision History",
          text: "Every save creates a version snapshot so tweaks are reversible whenever you experiment."
        }
      ]
    },
    {
      src: "assets/screenshots/04-cooking-mode.webp",
      title: "Hands-Free Cooking Mode",
      subtitle: "SCREEN AWAKE lock, live step countdown timers, and oversized kitchen typography you can read from across the counter.",
      highlights: [
        {
          icon: "sun",
          title: "Screen Awake Lock",
          text: "Keeps your phone display bright while you stir, chop, or knead with messy hands."
        },
        {
          icon: "clock",
          title: "Live Countdown Timers",
          text: "Start and track countdown timers embedded right inside each cooking step."
        },
        {
          icon: "type",
          title: "Oversized Kitchen Type",
          text: "High-contrast step cards make reading quantities effortless from arm's length."
        }
      ]
    },
    {
      src: "assets/screenshots/05-group-sharing.webp",
      title: "Family & Friend Group Sync",
      subtitle: "7-day invite codes, live \"You're sharing N recipes\" previews, Veg only guardrails, and category sharing rules.",
      highlights: [
        {
          icon: "users",
          title: "7-Day Invite Codes",
          text: "Share a clean deep link or 6-character code — no phone numbers or public profiles required."
        },
        {
          icon: "eye",
          title: "Live Sharing Preview",
          text: "Always see \"You're sharing N recipes\" before confirming group rules or category toggles."
        },
        {
          icon: "shield",
          title: "Veg Only Diet Guardrails",
          text: "Enforce dietary boundaries inside PostgreSQL RLS so filtered dishes never appear."
        }
      ]
    },
    {
      src: "assets/screenshots/06-categories-hsl.webp",
      title: "Custom Emojis & HSL Palette",
      subtitle: "Full 360° Hue + Shade color picker and one-tap + category import from shared family recipes.",
      highlights: [
        {
          icon: "palette",
          title: "360° HSL Color Picker",
          text: "Dial in exact Hue and Shade tones for every category chip alongside your favorite emoji."
        },
        {
          icon: "plus",
          title: "One-Tap Category Import",
          text: "Spot a great category on a family recipe? Tap + to import its emoji and color instantly."
        },
        {
          icon: "layers",
          title: "Shared Category Rules",
          text: "Pick which categories feed into each group so drafts and experiments stay private."
        }
      ]
    },
    {
      src: "assets/screenshots/07-multiselect.webp",
      title: "Long-Press Multi-Select",
      subtitle: "Hold any recipe card to select, tap Select All, and run clean batch delete or management actions.",
      highlights: [
        {
          icon: "check",
          title: "Hold to Select",
          text: "Long-press enters multi-select smoothly with clear tonal selection highlights."
        },
        {
          icon: "layers",
          title: "Select All & Batch Actions",
          text: "Tidy up test recipes or reorganize large cookbooks without opening dishes one by one."
        },
        {
          icon: "shield",
          title: "Safe Confirmation",
          text: "Destructive actions clearly summarize selected recipes before anything is removed."
        }
      ]
    },
    {
      src: "assets/screenshots/08-themes-terracotta-light.webp",
      title: "Material You & Light/Dark",
      subtitle: "Four expressive Material 3 accent seeds across OLED Dark and crisp Light surfaces.",
      highlights: [
        {
          icon: "palette",
          title: "4 Expressive Accent Seeds",
          text: "Switch live between Monochrome, Terracotta, Sage, and Lavender across the entire app."
        },
        {
          icon: "sun",
          title: "OLED Dark & Crisp Light",
          text: "High-contrast palettes tune both hero surfaces and tonal card stacks for day or night cooking."
        },
        {
          icon: "zap",
          title: "Try It On This Page",
          text: "Use the swatch picker in the top bar right now to preview every theme live."
        }
      ],
      showThemeTip: true
    }
  ];

  var ICONS = {
    layers: '<path d="M12 2L2 7l10 5 10-5-10-5z"></path><path d="M2 17l10 5 10-5"></path><path d="M2 12l10 5 10-5"></path>',
    image: '<rect x="3" y="3" width="18" height="18" rx="4"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline>',
    check: '<path d="M20 6L9 17l-5-5"></path>',
    search: '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>',
    list: '<line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line>',
    history: '<path d="M3 3v5h5"></path><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"></path><path d="M12 7v5l4 2"></path>',
    sun: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>',
    clock: '<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>',
    type: '<polyline points="4 7 4 4 20 4 20 7"></polyline><line x1="9" y1="20" x2="15" y2="20"></line><line x1="12" y1="4" x2="12" y2="20"></line>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><path d="M9 12l2 2 4-4"></path>',
    palette: '<circle cx="13.5" cy="6.5" r="1"></circle><circle cx="17.5" cy="10.5" r="1"></circle><circle cx="8.5" cy="7.5" r="1"></circle><circle cx="6.5" cy="12.5" r="1"></circle><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"></path>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>'
  };

  function makeSvg(iconName) {
    var path = ICONS[iconName] || ICONS.check;
    return (
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
      'stroke-linejoin="round">' +
      path +
      "</svg>"
    );
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function copyText(text, btn, defaultLabel, doneLabel) {
    function markDone() {
      btn.textContent = doneLabel;
      window.setTimeout(function () {
        btn.textContent = defaultLabel;
      }, 2000);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(markDone, function () {
        fallbackCopy(text, markDone);
      });
    } else {
      fallbackCopy(text, markDone);
    }
  }

  function fallbackCopy(text, onDone) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      onDone();
    } catch (e) {
      // Ignore clipboard failure in restricted contexts
    }
    document.body.removeChild(ta);
  }

  /* 1. Theme Mode & Material You Accent Controller */
  var root = document.documentElement;
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  var modeToggle = document.getElementById("mode-toggle");
  var swatchBtns = Array.prototype.slice.call(document.querySelectorAll("[data-set-accent]"));

  function applyTheme(mode, accent, persist) {
    var nextMode = VALID_MODES[mode] ? mode : root.dataset.mode || "dark";
    var nextAccent = VALID_ACCENTS[accent] ? accent : root.dataset.accent || "monochrome";

    root.dataset.mode = nextMode;
    root.dataset.accent = nextAccent;

    if (themeMeta) {
      themeMeta.setAttribute("content", nextMode === "dark" ? "#0E0E10" : "#F6F6F9");
    }

    if (modeToggle) {
      modeToggle.setAttribute(
        "aria-label",
        nextMode === "dark" ? "Switch to light mode" : "Switch to dark mode"
      );
    }

    swatchBtns.forEach(function (btn) {
      var active = btn.getAttribute("data-set-accent") === nextAccent;
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });

    if (persist) {
      try {
        localStorage.setItem(MODE_KEY, nextMode);
        localStorage.setItem(ACCENT_KEY, nextAccent);
      } catch (e) {
        // Ignore storage quota / privacy mode errors
      }
    }
  }

  // Sync UI state with inline head boot script
  applyTheme(root.dataset.mode, root.dataset.accent, false);

  if (modeToggle) {
    modeToggle.addEventListener("click", function () {
      var nextMode = root.dataset.mode === "dark" ? "light" : "dark";
      applyTheme(nextMode, root.dataset.accent, true);
    });
  }

  swatchBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var nextAccent = btn.getAttribute("data-set-accent");
      applyTheme(root.dataset.mode, nextAccent, true);
    });
  });

  var applyTerracottaBtn = document.getElementById("apply-terracotta-light");
  if (applyTerracottaBtn) {
    applyTerracottaBtn.addEventListener("click", function () {
      applyTheme("light", "terracotta", true);
      applyTerracottaBtn.textContent = "Applied Terracotta + Light!";
      window.setTimeout(function () {
        applyTerracottaBtn.textContent = "Try switching to Terracotta + Light in the top bar →";
      }, 2400);
    });
  }

  /* 2. Responsive Mobile Menu */
  var menuToggle = document.getElementById("menu-toggle");
  var mobileMenu = document.getElementById("mobile-menu");

  if (menuToggle && mobileMenu) {
    function setMenuOpen(open) {
      menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
      menuToggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
      mobileMenu.hidden = !open;
    }

    menuToggle.addEventListener("click", function () {
      setMenuOpen(mobileMenu.hidden);
    });

    mobileMenu.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        setMenuOpen(false);
      });
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth >= 960 && !mobileMenu.hidden) {
        setMenuOpen(false);
      }
    });
  }

  /* 3. Phone Image Fallback Handling */
  function attachFallbackWatcher(imgEl, labelEl) {
    if (!imgEl || !imgEl.parentElement) return;
    var screen = imgEl.parentElement;

    imgEl.addEventListener("load", function () {
      screen.classList.remove("is-missing");
    });

    imgEl.addEventListener("error", function () {
      screen.classList.add("is-missing");
      if (labelEl) {
        labelEl.textContent = imgEl.getAttribute("data-fallback-title") || labelEl.textContent;
      }
    });

    // Catch images that already failed before script attached
    if (imgEl.complete && imgEl.naturalWidth === 0) {
      screen.classList.add("is-missing");
    }
  }

  function swapPhoneImage(imgEl, labelEl, slide) {
    if (!imgEl || !slide) return;
    var screen = imgEl.parentElement;
    var reduced =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    imgEl.setAttribute("data-fallback-title", slide.title);
    if (labelEl) labelEl.textContent = slide.title;

    if (imgEl.__swapTimer) {
      window.clearTimeout(imgEl.__swapTimer);
      imgEl.__swapTimer = null;
    }

    if (imgEl.getAttribute("src") === slide.src) {
      imgEl.classList.remove("is-fading");
      return;
    }

    if (reduced) {
      imgEl.src = slide.src;
      imgEl.alt = slide.title + " screenshot from Pixel 10a";
      if (screen) screen.classList.remove("is-missing");
      return;
    }

    imgEl.classList.add("is-fading");
    imgEl.__swapTimer = window.setTimeout(function () {
      imgEl.__swapTimer = null;
      if (screen) screen.classList.remove("is-missing");
      imgEl.src = slide.src;
      imgEl.alt = slide.title + " screenshot from Pixel 10a";
      imgEl.classList.remove("is-fading");
    }, 130);
  }

  /* 4. Hero Quick-Switch Preview */
  var heroImg = document.getElementById("hero-screen-img");
  var heroFallback = document.getElementById("hero-fallback-label");
  var heroPills = Array.prototype.slice.call(document.querySelectorAll("[data-hero-slide]"));
  attachFallbackWatcher(heroImg, heroFallback);

  heroPills.forEach(function (pill) {
    pill.addEventListener("click", function () {
      var idx = parseInt(pill.getAttribute("data-hero-slide"), 10);
      var slide = SLIDES[idx];
      if (!slide) return;
      heroPills.forEach(function (p) {
        var active = p === pill;
        p.classList.toggle("is-active", active);
        p.setAttribute("aria-pressed", active ? "true" : "false");
      });
      swapPhoneImage(heroImg, heroFallback, slide);
    });
  });

  /* 5. Interactive 8-Screen App Tour */
  var activeSlide = 0;
  var tablist = document.getElementById("tour-tablist");
  var tourTabs = Array.prototype.slice.call(document.querySelectorAll(".tour-tab"));
  var tourPanel = document.getElementById("tour-panel");
  var tourImg = document.getElementById("tour-screen-img");
  var tourFallback = document.getElementById("tour-fallback-label");
  var tourBadge = document.getElementById("tour-step-badge");
  var tourTitle = document.getElementById("tour-slide-title");
  var tourSubtitle = document.getElementById("tour-slide-subtitle");
  var tourHighlights = document.getElementById("tour-highlights");
  var tourCounter = document.getElementById("tour-counter");
  var tourPrev = document.getElementById("tour-prev");
  var tourNext = document.getElementById("tour-next");
  var tourThemeTip = document.getElementById("tour-theme-tip");

  attachFallbackWatcher(tourImg, tourFallback);

  function renderTourSlide(index, focusTab) {
    var total = SLIDES.length;
    var nextIdx = ((index % total) + total) % total;
    activeSlide = nextIdx;
    var slide = SLIDES[nextIdx];

    tourTabs.forEach(function (tab, i) {
      var isSelected = i === nextIdx;
      tab.classList.toggle("is-active", isSelected);
      tab.setAttribute("aria-selected", isSelected ? "true" : "false");
      tab.setAttribute("tabindex", isSelected ? "0" : "-1");
      if (isSelected) {
        if (focusTab) tab.focus();
        if (tab.scrollIntoView) {
          tab.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
        }
      }
    });

    if (tourPanel) {
      tourPanel.setAttribute("aria-labelledby", "tour-tab-" + nextIdx);
    }

    swapPhoneImage(tourImg, tourFallback, slide);

    if (tourBadge) {
      var num = nextIdx + 1 < 10 ? "0" + (nextIdx + 1) : String(nextIdx + 1);
      tourBadge.textContent = "SCREEN " + num + " · PIXEL 10A";
    }
    if (tourTitle) tourTitle.textContent = slide.title;
    if (tourSubtitle) tourSubtitle.textContent = slide.subtitle;
    if (tourCounter) tourCounter.textContent = nextIdx + 1 + " / " + total;
    if (tourThemeTip) tourThemeTip.hidden = !slide.showThemeTip;

    if (tourHighlights) {
      tourHighlights.innerHTML = slide.highlights
        .map(function (h) {
          return (
            '<div class="m3-stack-item tour-highlight-item">' +
            '<span class="tile-badge" aria-hidden="true">' +
            makeSvg(h.icon) +
            "</span>" +
            '<div class="tile-body">' +
            '<h4 class="tile-title">' +
            escapeHtml(h.title) +
            "</h4>" +
            '<p class="tile-text">' +
            escapeHtml(h.text) +
            "</p>" +
            "</div>" +
            "</div>"
          );
        })
        .join("");
    }
  }

  tourTabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () {
      renderTourSlide(i, false);
    });
  });

  if (tablist) {
    tablist.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        renderTourSlide(activeSlide + 1, true);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        renderTourSlide(activeSlide - 1, true);
      } else if (e.key === "Home") {
        e.preventDefault();
        renderTourSlide(0, true);
      } else if (e.key === "End") {
        e.preventDefault();
        renderTourSlide(SLIDES.length - 1, true);
      }
    });
  }

  if (tourPrev) {
    tourPrev.addEventListener("click", function () {
      renderTourSlide(activeSlide - 1, false);
    });
  }

  if (tourNext) {
    tourNext.addEventListener("click", function () {
      renderTourSlide(activeSlide + 1, false);
    });
  }

  // Softly preload remaining tour screenshots after initial page load
  window.addEventListener("load", function () {
    SLIDES.forEach(function (slide) {
      var preload = new Image();
      preload.src = slide.src;
    });
  });

  /* 6. Copy SHA-1 Fingerprint */
  var copyShaBtn = document.getElementById("copy-sha-btn");
  if (copyShaBtn) {
    copyShaBtn.addEventListener("click", function () {
      var sha = copyShaBtn.getAttribute("data-copy") || "";
      copyText(sha, copyShaBtn, "Copy", "Copied!");
    });
  }

  /* 7. Built-in Group Invite Deep-Link Banner (?code=XXXXXX or #XXXXXX) */
  var params = new URLSearchParams(window.location.search);
  var rawCode = params.get("code") || window.location.hash.replace(/^#\/?/, "");
  // Avoid treating internal section hashes (#tour, #sync, #architecture, #install, #top) as invite codes
  var SECTION_HASHES = {
    top: true,
    tour: true,
    sync: true,
    architecture: true,
    install: true,
    main: true,
    "invite-banner": true,
    "site-header": true
  };
  var isSectionHash = !params.get("code") && SECTION_HASHES[rawCode.toLowerCase()];
  var code = isSectionHash
    ? ""
    : (rawCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);

  if (code.length >= 4) {
    var banner = document.getElementById("invite-banner");
    var codeDisplay = document.getElementById("inviteCodeDisplay");
    var openBtn = document.getElementById("inviteOpenBtn");
    var copyBtn = document.getElementById("inviteCopyBtn");
    var dismissBtn = document.getElementById("inviteDismissBtn");
    var deepLink = "savor://join/" + encodeURIComponent(code);

    if (banner && codeDisplay && openBtn) {
      codeDisplay.textContent = code;
      openBtn.setAttribute("href", deepLink);
      banner.hidden = false;

      if (copyBtn) {
        copyBtn.addEventListener("click", function () {
          copyText(code, copyBtn, "Copy Invite Code", "Copied!");
        });
      }

      if (dismissBtn) {
        dismissBtn.addEventListener("click", function () {
          banner.hidden = true;
          if (window.history && window.history.replaceState) {
            window.history.replaceState(null, "", window.location.pathname);
          }
        });
      }

      // Only auto-trigger the custom URL scheme on Android devices
      if (/Android/i.test(navigator.userAgent)) {
        window.setTimeout(function () {
          window.location.href = deepLink;
        }, 350);
      }
    }
  }
})();
