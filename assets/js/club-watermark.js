(function initClubHeaderWatermarks() {
  const CLUB_LOGO_MAP = {
    shiki1: "2logo.png",
    kashihara1: "3logo.png",
    ikoma2: "4logo.png",
    kashihara5: "5logo.png",
    takada2: "6logo.png",
    nara4: "7logo.png"
  };

  function resolveClubKeyByTeam(teamName) {
    if (typeof getLeaderClubKey === "function") {
      const k = getLeaderClubKey(teamName);
      if (k && CLUB_LOGO_MAP[k]) return k;
    }
    const norm = String(teamName || "").replace(/[0-9]/g, s => String.fromCharCode(s.charCodeAt(0) + 0xFEE0));
    if (norm.includes("磯城１団")) return "shiki1";
    if (norm.includes("橿原１団")) return "kashihara1";
    if (norm.includes("生駒２団")) return "ikoma2";
    if (norm.includes("橿原５団")) return "kashihara5";
    if (norm.includes("大和高田２団")) return "takada2";
    if (norm.includes("奈良４団")) return "nara4";
    return "";
  }

  function applyWatermarkToHero(modalId, teamName) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    const hero = modal.querySelector(".scout-profile-hero");
    if (!hero) return;

    const key = resolveClubKeyByTeam(teamName);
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
    img.setAttribute("src", logoFile);
    img.setAttribute("data-club-key", key || "default");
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
        } catch (_) {}
        return res;
      };
      wrappedLeader.__wmWrapped = true;
      window.openLeaderProfileModal = wrappedLeader;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wrapModalOpeners);
  } else {
    wrapModalOpeners();
  }
  setTimeout(wrapModalOpeners, 0);
})();
