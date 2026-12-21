(function initClubHeaderAndCardWatermarks() {
  const CLUB_LOGO_MAP = {
    shiki1: "2logo.png",     // 磯城1団
    kashihara1: "3logo.png", // 橿原1団
    ikoma2: "4logo.png",     // 生駒2団
    kashihara5: "5logo.png", // 橿原5団
    takada2: "6logo.png",    // 大和高田2団
    nara4: "7logo.png"      // 奈良4団
  };

  function normalizeClubText(label) {
    return String(label || "")
      .replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
      .replace(/[一二三四五六七八九]/g, m => ({
        "一": "1", "二": "2", "三": "3", "四": "4", "五": "5",
        "六": "6", "七": "7", "八": "8", "九": "9"
      }[m] || m))
      .replace(/第/g, "")
      .replace(/\s+/g, "");
  }

  function resolveClubKeyByText(label) {
    const s = normalizeClubText(label);
    if (s.includes("磯城1団")) return "shiki1";
    if (s.includes("橿原1団")) return "kashihara1";
    if (s.includes("生駒2団")) return "ikoma2";
    if (s.includes("橿原5団")) return "kashihara5";
    if (s.includes("大和高田2団")) return "takada2";
    if (s.includes("奈良4団")) return "nara4";
    if (typeof getLeaderClubKey === "function") {
      const k = getLeaderClubKey(label);
      if (k && CLUB_LOGO_MAP[k]) return k;
    }
    return "";
  }

  function enforceRightWatermarkStyle(img, key) {
    const isMobile = window.innerWidth <= 640;
    const size = isMobile ? "84px" : "108px";
    const rightPos = isMobile ? "44px" : "54px";
    const opacity = isMobile ? "0.35" : "0.38";

    img.style.setProperty("position", "absolute", "important");
    img.style.setProperty("top", "50%", "important");
    img.style.setProperty("right", rightPos, "important");
    img.style.setProperty("left", "auto", "important");
    img.style.setProperty("bottom", "auto", "important");
    img.style.setProperty("width", size, "important");
    img.style.setProperty("height", size, "important");
    img.style.setProperty("min-width", size, "important");
    img.style.setProperty("max-width", size, "important");
    img.style.setProperty("min-height", size, "important");
    img.style.setProperty("max-height", size, "important");
    img.style.setProperty("aspect-ratio", "1 / 1", "important");
    img.style.setProperty("object-fit", "contain", "important");
    img.style.setProperty("opacity", opacity, "important");
    img.style.setProperty("pointer-events", "none", "important");
    img.style.setProperty("z-index", "1", "important");
    img.style.setProperty("transform-origin", "50% 50%", "important");
    img.style.setProperty("animation", "pwdClubWatermarkSpinCw 28s linear infinite", "important");
    img.setAttribute("data-club-key", key || "default");
  }

  function applyWatermarkToHero(modalId, teamOrText) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    const hero = modal.querySelector(".scout-profile-hero");
    if (!hero) return;

    hero.style.setProperty("position", "relative", "important");
    hero.style.setProperty("overflow", "hidden", "important");

    const heroTop = hero.querySelector(".scout-profile-hero-top");
    if (heroTop) {
      heroTop.style.setProperty("position", "relative", "important");
      heroTop.style.setProperty("z-index", "3", "important");
      heroTop.style.setProperty("padding-right", window.innerWidth <= 640 ? "98px" : "128px", "important");
    }

    const key = resolveClubKeyByText(teamOrText);
    const logoFile = key ? CLUB_LOGO_MAP[key] : "logo.png";

    let img = hero.querySelector("img.club-header-watermark");
    if (!img) {
      img = document.createElement("img");
      img.className = "club-header-watermark";
      img.alt = "";
      img.setAttribute("aria-hidden", "true");
      img.onerror = function () {
        if (this.getAttribute("src") !== "logo.png") {
          this.setAttribute("src", "logo.png");
        } else {
          this.style.display = "none";
        }
      };
      hero.appendChild(img);
    }

    img.style.removeProperty("display");
    if (img.getAttribute("src") !== logoFile) {
      img.setAttribute("src", logoFile);
    }
    enforceRightWatermarkStyle(img, key);
  }

  function syncOpenModalFromDom(modalId) {
    const m = document.getElementById(modalId);
    if (!m || !m.classList.contains("open")) return;
    const text = [
      m.querySelector("#teamProfileNameHeading")?.textContent,
      m.querySelector("#leaderProfileMachineSub")?.textContent,
      m.querySelector("#scoutProfileBioText")?.textContent,
      m.querySelector("#scoutProfileMachineSub")?.textContent
    ].filter(Boolean).join(" ");
    applyWatermarkToHero(modalId, text);
  }

  function attachWatermarkImg(host, key, extraClass) {
    if (!host || !key || !CLUB_LOGO_MAP[key]) return;
    const src = "./" + CLUB_LOGO_MAP[key];

    host.classList.add("pwd-card-wm-host");
    if (extraClass) host.classList.add(extraClass);

    let img = host.querySelector(":scope > img.pwd-card-wm-img");
    if (!img) {
      img = document.createElement("img");
      img.className = "pwd-card-wm-img";
      img.alt = "";
      img.setAttribute("aria-hidden", "true");
      img.onerror = function () { this.style.display = "none"; };
      host.appendChild(img);
    }
    img.style.display = "block";
    img.setAttribute("data-club-key", key);
    if (img.getAttribute("src") !== src) {
      img.setAttribute("src", src);
    }
  }

  function normalizeTopThreeCardLayout(card) {
    if (!card) return;
    card.style.removeProperty("margin-left");
    card.style.removeProperty("padding-left");
    card.style.setProperty("min-width", "0", "important");
    card.style.setProperty("box-sizing", "border-box", "important");

    if (card.classList.contains("rank-1")) {
      card.style.setProperty("display", "flex", "important");
      card.style.setProperty("align-items", "center", "important");
      card.style.setProperty("justify-content", "space-between", "important");
      card.style.setProperty("padding-left", "8px", "important");
      card.style.setProperty("padding-right", "12px", "important");
      card.style.setProperty("gap", "8px", "important");
    }

    Array.from(card.children).forEach(child => {
      if (child.classList && child.classList.contains("pwd-card-wm-img")) return;
      if (child.classList && child.classList.contains("podium-shimmer-line")) {
        child.style.setProperty("position", "absolute", "important");
        child.style.setProperty("inset", "0", "important");
        child.style.setProperty("pointer-events", "none", "important");
        return;
      }
      if (child.style && child.style.marginLeft && parseFloat(child.style.marginLeft) > 24) {
        child.style.marginLeft = "0px";
      }
    });
  }

  function lookupKeyFromState(text) {
    const clean = normalizeClubText(text);
    const pool = [];
    if (window.appState) {
      if (Array.isArray(appState.participants)) pool.push(...appState.participants);
      if (Array.isArray(appState.leaders)) pool.push(...appState.leaders);
    }
    for (const item of pool) {
      if (!item || !item.team) continue;
      const nameMatch = item.name && clean.includes(normalizeClubText(item.name));
      const carMatch = item.carNo && clean.includes(normalizeClubText(item.carNo));
      const machineMatch = item.machine && clean.includes(normalizeClubText(item.machine));
      if (nameMatch || carMatch || machineMatch) {
        const k = resolveClubKeyByText(item.team);
        if (k) return k;
      }
    }
    return "";
  }

  function applyAllCardWatermarks() {
    const topThree = document.getElementById("topThreeShowcase");
    if (topThree) {
      Array.from(topThree.children).forEach(card => {
        normalizeTopThreeCardLayout(card);
        const textBlob = [
          card.textContent || "",
          card.getAttribute("data-team") || "",
          card.getAttribute("data-club") || "",
          card.getAttribute("aria-label") || ""
        ].join(" ");
        const key = resolveClubKeyByText(textBlob) || lookupKeyFromState(textBlob);
        if (key) attachWatermarkImg(card, key, "pwd-top3-wm-card");
      });
    }

    const teamGrid = document.getElementById("teamCardsGrid");
    if (teamGrid) {
      Array.from(teamGrid.children).forEach(card => {
        const key = resolveClubKeyByText(card.textContent || "");
        if (key) attachWatermarkImg(card, key, "");
      });
    }

    const indBody = document.getElementById("individualTableBody");
    if (indBody) {
      Array.from(indBody.querySelectorAll("tr")).forEach(tr => {
        const txt = tr.textContent || "";
        const key = resolveClubKeyByText(txt) || lookupKeyFromState(txt);
        if (!key) return;
        const cells = Array.from(tr.querySelectorAll("td"));
        const visibleCells = cells.filter(td => getComputedStyle(td).display !== "none");
        const target = visibleCells.length ? visibleCells[visibleCells.length - 1] : cells[cells.length - 1];
        if (target) attachWatermarkImg(target, key, "pwd-row-wm-cell");
      });
    }

    const leaderBoard = document.getElementById("leaderMatchesBoard");
    if (leaderBoard) {
      const rows = leaderBoard.querySelectorAll("li, tr, [class*='row'], [class*='item'], [class*='place'], [class*='rank']");
      rows.forEach(row => {
        if (row === leaderBoard || row.classList.contains("pwd-card-wm-img")) return;
        if (row.closest(".pwd-leader-wm-host") && row.closest(".pwd-leader-wm-host") !== row) return;
        const txt = row.textContent || "";
        if (!/[1-4]位/.test(txt)) return;
        const rankHits = (txt.match(/[1-4]位/g) || []).length;
        if (rankHits > 1) return;
        const key = resolveClubKeyByText(txt) || lookupKeyFromState(txt);
        if (key) attachWatermarkImg(row, key, "pwd-leader-wm-host");
      });
    }
  }

  window.applyClubHeaderWatermark = applyWatermarkToHero;
  window.applyAllCardWatermarks = applyAllCardWatermarks;

  function wrapModalOpeners() {
    if (typeof window.openScoutProfileModal === "function" && !window.openScoutProfileModal.__wmWrapped) {
      const origScout = window.openScoutProfileModal;
      const wrappedScout = function (carNo) {
        const res = origScout.apply(this, arguments);
        try {
          const p = (window.appState && Array.isArray(appState.participants))
            ? appState.participants.find(x => x.carNo === carNo) : null;
          const l = (!p && window.appState && Array.isArray(appState.leaders))
            ? appState.leaders.find(x => x.carNo === carNo) : null;
          const person = p || l;
          applyWatermarkToHero("scoutProfileModal", person ? person.team : "");
          setTimeout(() => syncOpenModalFromDom("scoutProfileModal"), 0);
        } catch (_) {}
        return res;
      };
      wrappedScout.__wmWrapped = true;
      window.openScoutProfileModal = wrappedScout;
    }

    if (typeof window.openTeamProfileModal === "function" && !window.openTeamProfileModal.__wmWrapped) {
      const origTeam = window.openTeamProfileModal;
      const wrappedTeam = function (teamName) {
        const res = origTeam.apply(this, arguments);
        try {
          applyWatermarkToHero("teamProfileModal", teamName || "");
          setTimeout(() => syncOpenModalFromDom("teamProfileModal"), 0);
        } catch (_) {}
        return res;
      };
      wrappedTeam.__wmWrapped = true;
      window.openTeamProfileModal = wrappedTeam;
    }

    if (typeof window.openLeaderProfileModal === "function" && !window.openLeaderProfileModal.__wmWrapped) {
      const origLeader = window.openLeaderProfileModal;
      const wrappedLeader = function (carNo) {
        const res = origLeader.apply(this, arguments);
        try {
          const pool = (window.appState && Array.isArray(appState.leaders))
            ? appState.leaders : (typeof DEFAULT_LEADERS !== "undefined" ? DEFAULT_LEADERS : []);
          const l = pool.find(x => x.carNo === carNo);
          applyWatermarkToHero("leaderProfileModal", l ? l.team : "");
          setTimeout(() => syncOpenModalFromDom("leaderProfileModal"), 0);
        } catch (_) {}
        return res;
      };
      wrappedLeader.__wmWrapped = true;
      window.openLeaderProfileModal = wrappedLeader;
    }
  }

  let cardSyncTimer = null;
  function scheduleCardSync() {
    if (cardSyncTimer) clearTimeout(cardSyncTimer);
    cardSyncTimer = setTimeout(applyAllCardWatermarks, 60);
  }

  const modalObserver = new MutationObserver(() => {
    ["scoutProfileModal", "teamProfileModal", "leaderProfileModal"].forEach(syncOpenModalFromDom);
  });

  const listObserver = new MutationObserver(scheduleCardSync);

  function boot() {
    wrapModalOpeners();
    ["scoutProfileModal", "teamProfileModal", "leaderProfileModal"].forEach(id => {
      const m = document.getElementById(id);
      if (m) modalObserver.observe(m, { attributes: true, attributeFilter: ["class"] });
    });

    ["topThreeShowcase", "teamCardsGrid", "individualTableBody", "leaderMatchesBoard"].forEach(id => {
      const el = document.getElementById(id);
      if (el) listObserver.observe(el, { childList: true, subtree: true });
    });

    applyAllCardWatermarks();
  }

  window.addEventListener("resize", () => {
    ["scoutProfileModal", "teamProfileModal", "leaderProfileModal"].forEach(syncOpenModalFromDom);
    scheduleCardSync();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
  setTimeout(boot, 120);
  setTimeout(applyAllCardWatermarks, 600);
  setInterval(applyAllCardWatermarks, 1500);
})();
