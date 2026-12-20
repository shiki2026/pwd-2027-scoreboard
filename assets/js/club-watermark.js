(function initClubHeaderWatermarks() {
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

  function applyWatermarkToHero(modalId, teamOrText) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    const hero = modal.querySelector(".scout-profile-hero");
    if (!hero) return;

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
      hero.insertBefore(img, hero.firstChild);
    }
    img.style.display = "";
    img.setAttribute("data-club-key", key || "default");
    if (img.getAttribute("src") !== logoFile) {
      img.setAttribute("src", logoFile);
    }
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

  window.applyClubHeaderWatermark = applyWatermarkToHero;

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

  const observer = new MutationObserver(() => {
    ["scoutProfileModal", "teamProfileModal", "leaderProfileModal"].forEach(syncOpenModalFromDom);
  });

  function boot() {
    wrapModalOpeners();
    ["scoutProfileModal", "teamProfileModal", "leaderProfileModal"].forEach(id => {
      const m = document.getElementById(id);
      if (m) observer.observe(m, { attributes: true, attributeFilter: ["class"] });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
  setTimeout(wrapModalOpeners, 0);
})();
