function renderAll() {
      updateDynamicCountLabels();
      updateDataModeBadge();
      renderRaceWizard();
      renderLeaderRaceWizard();
      renderTopThreeAndBanner();
      renderCheerSpotlight(false);
      renderCheerAdminList();
      renderIndividualRanking();
      renderDesignAwardsBoard();
      renderTeamTable();
      renderLeaderRaceBoard();
      renderEntriesRoster();
      renderHistory();
      renderRuleModalNotice();
      renderProjectorDashboard();
      fitScoutNameButtons();
      fitClubLabels();
    }

    function fitClubLabels() {
      document.querySelectorAll(".club-name-nowrap").forEach(el => {
        el.style.fontSize = "";
        el.style.transform = "";
        const parent = el.parentElement;
        if (!parent) return;
        const pRect = parent.getBoundingClientRect();
        if (pRect.width <= 0) return;
        const cs = window.getComputedStyle(parent);
        const padL = parseFloat(cs.paddingLeft) || 0;
        const padR = parseFloat(cs.paddingRight) || 0;
        const avail = pRect.width - padL - padR;
        const natural = el.scrollWidth;
        if (avail > 0 && natural > avail + 1) {
          const curPx = parseFloat(window.getComputedStyle(el).fontSize) || 12;
          const nextPx = Math.max(9.5, curPx * (avail / natural));
          el.style.fontSize = `${nextPx.toFixed(2)}px`;
        }
      });
    }

    function fitScoutNameButtons() {
      document.querySelectorAll(".scout-name-link").forEach(btn => {
        const textSpan = btn.querySelector(".scout-name-text");
        if (!textSpan) return;
        btn.style.fontSize = "";
        textSpan.style.transform = "";
        textSpan.style.letterSpacing = "";

        const rawName = (textSpan.textContent || "").trim();
        const charCount = Array.from(rawName).length;
        btn.classList.remove("char-len-1", "char-len-2", "char-len-3", "char-len-4", "char-len-5", "char-len-6", "char-len-7plus");

        if (charCount >= 7) {
          btn.classList.add("char-len-7plus");
        } else if (charCount === 6) {
          btn.classList.add("char-len-6");
        } else if (charCount === 5) {
          btn.classList.add("char-len-5");
        } else {
          btn.classList.add(`char-len-${Math.max(1, charCount)}`);
        }
      });
    }

    function escapeHtml(str) {
      return String(str ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
    }

    function normalizeGender(gender) {
      const g = String(gender ?? "").trim().toLowerCase();
      if (!g) return "";
      if (g === "女" || g === "女子" || g === "f" || g === "female" || g === "girl" || g.includes("女")) return "girl";
      if (g === "男" || g === "男子" || g === "m" || g === "male" || g === "boy" || g.includes("男")) return "boy";
      return "";
    }

    function getGenderByCarNo(carNo) {
      if (!carNo) return "";
      const p = appState.participants.find(x => x.carNo === carNo);
      if (p && p.gender) return p.gender;
      const l = (appState.leaders || []).find(x => x.carNo === carNo);
      if (l && l.gender) return l.gender;
      return "";
    }

    function getDivisionEmoji(divName) {
      const d = String(divName ?? "").trim();
      if (d.includes("ビーバー")) return "🦫";
      if (d.includes("うさぎ") || d.includes("ウサギ")) return "🐰";
      if (d.includes("しか") || d.includes("シカ")) return "🦌";
      if (d.includes("くま") || d.includes("クマ")) return "🐻";
      if (d.includes("指導者")) return "🧢";
      return "";
    }

    function renderDivisionIconHtml(divName) {
      const emoji = getDivisionEmoji(divName);
      if (!emoji) return "";
      return `<span class="div-mini-icon" aria-hidden="true">${emoji}</span>`;
    }

    function getGenderClass(gender) {
      const norm = normalizeGender(gender);
      if (norm === "girl") return "gender-girl";
      if (norm === "boy") return "gender-boy";
      return "";
    }

    function renderClickableName(name, carNo, gender = "") {
      const rawName = String(name || "");
      const safeName = escapeHtml(rawName);
      const safeCar = escapeHtml(carNo || "");
      const resolvedGender = gender || getGenderByCarNo(carNo);
      const gCls = getGenderClass(resolvedGender);
      const divName = getParticipantDivision({ carNo });
      const iconHtml = renderDivisionIconHtml(divName);
      const len = Array.from(rawName.trim()).length;
      const lenCls = len >= 7 ? "char-len-7plus" : (len === 6 ? "char-len-6" : (len === 5 ? "char-len-5" : `char-len-${Math.max(1, len)}`));
      if (!carNo) return `<span class="name-pill-inline ${gCls}">${iconHtml}<span class="scout-name-text">${safeName}</span></span>`;
      return `<button type="button" class="scout-name-link ${gCls} ${lenCls}" onclick="openScoutProfileModal('${safeCar}')" title="${safeName}さんのプロフィールを見る">${iconHtml}<span class="scout-name-text">${safeName}</span></button>`;
    }

    function renderProjNamePill(name, gender = "", carNo = "") {
      const safeName = escapeHtml(name || "");
      const resolvedGender = gender || getGenderByCarNo(carNo);
      const norm = normalizeGender(resolvedGender);
      const gCls = norm === "girl" ? "gender-girl" : norm === "boy" ? "gender-boy" : "";
      const divName = getParticipantDivision({ carNo });
      const iconHtml = renderDivisionIconHtml(divName);
      return `<span class="proj-name-pill ${gCls}">${iconHtml}${safeName}</span>`;
    }

    let currentProfileCarNo = "";
    let pushedProfileHistoryState = false;
