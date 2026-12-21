function showToast(msg) {
      const el = document.getElementById("toast");
      if (!el) return;
      el.textContent = msg;
      el.classList.add("show");
      clearTimeout(showToast._t);
      showToast._t = setTimeout(() => el.classList.remove("show"), 2600);
    }

    function openRuleModal(e) {
      if (e) e.preventDefault();
      if (typeof window.armOverlayHistoryGuard === "function") window.armOverlayHistoryGuard();
      document.getElementById("ruleModal")?.classList.add("open");
    }
    function closeRuleModal() {
      document.getElementById("ruleModal")?.classList.remove("open");
    }

    function openCheerModal(e) {
      if (e) e.preventDefault();
      if (typeof window.armOverlayHistoryGuard === "function") window.armOverlayHistoryGuard();
      const fb = document.getElementById("cheerModalFeedback");
      if (fb) fb.textContent = "";
      updateCheerCharCount();
      document.getElementById("cheerModal")?.classList.add("open");
    }
    function closeCheerModal() {
      document.getElementById("cheerModal")?.classList.remove("open");
    }

    function updateCheerCharCount() {
      const inp = document.getElementById("cheerMessageInput");
      const cnt = document.getElementById("cheerCharCount");
      if (!inp || !cnt) return;
      const chars = Array.from(inp.value || "");
      if (chars.length > 60) {
        inp.value = chars.slice(0, 60).join("");
      }
      const len = Array.from(inp.value || "").length;
      cnt.textContent = `${len} / 60文字`;
    }
    window.updateCheerCharCount = updateCheerCharCount;

    function submitCheerMessage() {
      if (isSubmittingCheer) return;
      const msgEl = document.getElementById("cheerMessageInput");
      const fbEl = document.getElementById("cheerModalFeedback");
      const btnEl = document.getElementById("submitCheerBtn");

      const sender = (document.getElementById("cheerSenderInput")?.value || "").trim() || "応援サポーター";
      const target = (document.getElementById("cheerTargetInput")?.value || "").trim();
      const rawMsg = (msgEl?.value || "").trim();
      const message = Array.from(rawMsg).slice(0, 60).join("");

      if (!message) {
        if (fbEl) fbEl.textContent = "応援メッセージを入力してください。";
        if (msgEl) msgEl.focus();
        showToast("応援メッセージを入力してください");
        return;
      }

      isSubmittingCheer = true;
      if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = "🚀 送信中...";
      }
      if (fbEl) fbEl.textContent = "";

      try {
        if (!Array.isArray(appState.cheerMessages)) appState.cheerMessages = [];
        const newId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const nowMs = Date.now();
        const newEntry = {
          id: newId,
          sender,
          target,
          message,
          createdAtMs: nowMs,
          createdAt: new Date(nowMs).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })
        };

        appState.cheerMessages.push(newEntry);
        lastKnownCheerIds.add(newId);
        cheerActiveId = newId;
        cheerElapsedSec = 0;

        saveLocalState();
        renderCheerSpotlight(true);

        if (document.getElementById("cheerSenderInput")) document.getElementById("cheerSenderInput").value = "";
        if (document.getElementById("cheerTargetInput")) document.getElementById("cheerTargetInput").value = "";
        if (msgEl) msgEl.value = "";
        updateCheerCharCount();
        closeCheerModal();

        showToast("💌 応援メッセージを送信しました！");
        Promise.resolve(pushToCloud()).catch(() => {});
      } catch (err) {
        if (fbEl) fbEl.textContent = "送信処理中にエラーが発生しました。もう一度お試しください。";
      } finally {
        isSubmittingCheer = false;
        if (btnEl) {
          btnEl.disabled = false;
          btnEl.textContent = "🚀 応援メッセージを送信する";
        }
      }
    }
    window.submitCheerMessage = submitCheerMessage;

    function changeCheerDuration() {
      const sel = document.getElementById("cheerDurationSelect");
      const val = parseInt(sel?.value || "4", 10);
      appState.cheerDurationSec = [4, 6, 8, 12, 15, 20].includes(val) ? val : 4;
      cheerElapsedSec = 0;
      if (typeof renderBpQuiz === "function") renderBpQuiz();
      renderCheerSpotlight(false);
      renderCheerAdminList();
      pushToCloud();
      showToast(`応援メッセージ表示時間を ${appState.cheerDurationSec}秒 に設定しました`);
    }

    function changeCheerAutoExpire() {
      const sel = document.getElementById("cheerAutoExpireSelect");
      const val = parseInt(sel?.value ?? "0", 10);
      appState.cheerAutoExpireSec = Number.isFinite(val) && val >= 0 ? val : 0;
      saveLocalState();
      pruneExpiredCheers(false);
      renderCheerAdminList();
      pushToCloud();
      if (appState.cheerAutoExpireSec > 0) {
        showToast(`経過 ${appState.cheerAutoExpireSec}秒 で自動消去に設定しました`);
      } else {
        showToast("自動消去をオフにしました（手動で消去できます）");
      }
    }

    function getCheerAgeSeconds(item) {
      if (!item) return 0;
      const ms = Number(item.createdAtMs);
      if (Number.isFinite(ms) && ms > 0) {
        return Math.max(0, Math.floor((Date.now() - ms) / 1000));
      }
      return 0;
    }

    function pruneExpiredCheers(notifyIfNone = false) {
      const expireSec = Number(appState.cheerAutoExpireSec ?? 0);
      if (!Array.isArray(appState.cheerMessages) || expireSec <= 0) {
        if (notifyIfNone) showToast("自動消去がオフ（または対象なし）です");
        return false;
      }
      const beforeLen = appState.cheerMessages.length;
      const kept = appState.cheerMessages.filter(item => getCheerAgeSeconds(item) < expireSec);
      const removedCount = beforeLen - kept.length;
      if (removedCount > 0) {
        appState.cheerMessages = kept;
        lastKnownCheerIds = new Set(kept.map(m => m.id));
        if (!kept.some(m => m.id === cheerActiveId)) {
          cheerActiveId = kept.length > 0 ? kept[kept.length - 1].id : null;
          cheerElapsedSec = 0;
        }
        saveLocalState();
        renderCheerSpotlight(false);
        renderCheerAdminList();
        pushToCloud();
        showToast(`経過 ${expireSec}秒 以上の応援 ${removedCount}件 を消去しました`);
        return true;
      } else if (notifyIfNone) {
        showToast("消去対象の経過メッセージはありません");
      }
      return false;
    }

    function deleteCheerMessageById(id) {
      if (!id || !Array.isArray(appState.cheerMessages)) return;
      const beforeLen = appState.cheerMessages.length;
      appState.cheerMessages = appState.cheerMessages.filter(m => m.id !== id);
      if (appState.cheerMessages.length === beforeLen) return;
      lastKnownCheerIds = new Set(appState.cheerMessages.map(m => m.id));
      if (cheerActiveId === id) {
        cheerActiveId = appState.cheerMessages.length > 0 ? appState.cheerMessages[appState.cheerMessages.length - 1].id : null;
        cheerElapsedSec = 0;
      }
      saveLocalState();
      renderCheerSpotlight(false);
      renderCheerAdminList();
      pushToCloud();
      showToast("応援メッセージを消去しました");
    }

    function focusCheerMessageById(id) {
      if (!id || !Array.isArray(appState.cheerMessages)) return;
      if (!appState.cheerMessages.some(m => m.id === id)) return;
      cheerActiveId = id;
      cheerElapsedSec = 0;
      renderCheerSpotlight(true);
      renderCheerAdminList();
      showToast("選択した応援メッセージをスポット表示に切り替えました");
    }

    function renderCheerAdminList() {
      const box = document.getElementById("cheerAdminListBox");
      const badge = document.getElementById("cheerListCountBadge");
      const expSel = document.getElementById("cheerAutoExpireSelect");
      const expNote = document.getElementById("cheerExpireStatusNote");

      const expireSec = Number(appState.cheerAutoExpireSec ?? 60);
      if (expSel && document.activeElement !== expSel) {
        expSel.value = String(expireSec);
      }
      if (expNote) {
        expNote.textContent = expireSec > 0
          ? `${expireSec}秒経過したメッセージは自動で消去されます`
          : "自動消去はオフです（削除ボタンで消去可能）";
      }

      const list = Array.isArray(appState.cheerMessages) ? appState.cheerMessages : [];
      if (badge) badge.textContent = `${list.length}件`;
      if (!box) return;

      if (list.length === 0) {
        box.innerHTML = `<div class="col-sub-info" style="padding:8px;">表示中の応援メッセージはありません（時間経過で消去されたか、まだ届いていません）。</div>`;
        return;
      }

      const reversed = [...list].reverse();
      box.innerHTML = reversed.map(item => {
        const ageSec = getCheerAgeSeconds(item);
        const isExpiring = expireSec > 0 && ageSec >= Math.max(1, expireSec - 10) && ageSec < expireSec;
        const isExpired = expireSec > 0 && ageSec >= expireSec;
        const cardCls = isExpired ? "is-expired" : (isExpiring ? "is-expiring" : "");
        const ageCls = isExpired ? "expired" : (isExpiring ? "expiring" : "");
        const remainText = expireSec > 0
          ? (isExpired ? "消去予定" : `あと${Math.max(0, expireSec - ageSec)}秒で消去`)
          : "手動消去";
        const isCurrent = item.id === cheerActiveId;
        return `
          <div class="cheer-admin-item ${cardCls}">
            <div class="cheer-admin-main">
              <div class="cheer-admin-meta">
                <span>${isCurrent ? "🌟 表示中" : "📩 待機・一覧"}</span>
                <span>from <strong>${escapeHtml(item.sender || "応援サポーター")}</strong></span>
                ${item.target ? `<span>→ ${escapeHtml(item.target)}</span>` : ""}
                <span>（${escapeHtml(item.createdAt || "")}・経過${ageSec}秒）</span>
                <span class="cheer-age-badge ${ageCls}">${escapeHtml(remainText)}</span>
              </div>
              <div class="cheer-admin-msg">「${escapeHtml(item.message || "")}」</div>
            </div>
            <div class="cheer-admin-actions">
              <button type="button" class="cheer-now-btn" onclick="focusCheerMessageById('${escapeHtml(item.id)}')">今すぐ表示</button>
              <button type="button" class="cheer-del-btn" onclick="deleteCheerMessageById('${escapeHtml(item.id)}')">🗑️ 消去</button>
            </div>
          </div>
        `;
      }).join("");
    }

    function advanceCheerMessage() {
      const list = Array.isArray(appState.cheerMessages) ? appState.cheerMessages : [];
      if (list.length <= 1) {
        cheerElapsedSec = 0;
        renderCheerSpotlight(true);
        return;
      }
      const curIdx = list.findIndex(m => m.id === cheerActiveId);
      const nextIdx = (curIdx + 1) % list.length;
      cheerActiveId = list[nextIdx].id;
      cheerElapsedSec = 0;
      renderCheerSpotlight(true);
    }

    function clearCheerMessages() {
      appState.cheerMessages = cloneDefaultCheerMessages();
      cheerActiveId = appState.cheerMessages[0]?.id || null;
      cheerElapsedSec = 0;
      lastKnownCheerIds = new Set(appState.cheerMessages.map(m => m.id));
      renderCheerSpotlight(false);
      renderCheerAdminList();
      pushToCloud();
      showToast("応援メッセージをデフォルト4件にリセットしました");
    }

    function triggerPikongEffect() {
      const banner = document.getElementById("cheerSpotlightBanner");
      if (!banner) return;
      banner.classList.remove("pikong-active");
      void banner.offsetWidth;
      banner.classList.add("pikong-active");
    }

    function renderCheerSpotlight(shouldPikong = false) {
      const msgEl = document.getElementById("cheerSpotMessage");
      const authEl = document.getElementById("cheerSpotAuthor");
      const qBadge = document.getElementById("cheerQueueBadge");
      const timerEl = document.getElementById("cheerTimerText");
      const fillEl = document.getElementById("cheerProgressFill");
      const adminSum = document.getElementById("cheerAdminSummary");
      const durSelect = document.getElementById("cheerDurationSelect");

      const dur = [4, 6, 8, 12, 15, 20].includes(Number(appState.cheerDurationSec)) ? Number(appState.cheerDurationSec) : 4;
      if (durSelect && document.activeElement !== durSelect) {
        durSelect.value = String(dur);
      }

      const list = Array.isArray(appState.cheerMessages) ? appState.cheerMessages : [];
      if (adminSum) {
        adminSum.textContent = `登録済み応援メッセージ: ${list.length}件（表示時間: ${dur}秒）`;
      }

      if (list.length === 0) {
        cheerActiveId = null;
        if (msgEl) msgEl.textContent = "会場外のご家族・サポーターからの応援メッセージを募集中！上の「💌 応援メッセージを送る」から送信できます。";
        if (authEl) authEl.textContent = "2027PWD実行委員長 KAZZY";
        if (qBadge) qBadge.textContent = "待機: 0件";
        if (timerEl) timerEl.textContent = `${dur}秒切替`;
        if (fillEl) fillEl.style.width = "0%";
        return;
      }

      if (!cheerActiveId || !list.some(m => m.id === cheerActiveId)) {
        cheerActiveId = list[0].id;
        cheerElapsedSec = 0;
      }

      const activeIdx = Math.max(0, list.findIndex(m => m.id === cheerActiveId));
      const cur = list[activeIdx];
      const waitingCount = Math.max(0, list.length - 1);

      if (msgEl) msgEl.textContent = `${cur.message}`;
      if (authEl) {
        const targetPart = cur.target ? `${cur.target} へ\n` : "";
        const timePart = cur.createdAt ? `（${cur.createdAt}）` : "";
        authEl.textContent = `${targetPart}from ${cur.sender}${timePart}`;
      }
      if (qBadge) qBadge.textContent = `待機: ${waitingCount}件`;
      if (timerEl) timerEl.textContent = "";
      if (fillEl) {
        const pct = Math.max(0, Math.min(100, ((dur - cheerElapsedSec) / dur) * 100));
        fillEl.style.width = `${pct}%`;
      }

      if (shouldPikong) {
        triggerPikongEffect();
      }
    }

    function startCheerQueueTimer() {
      clearInterval(cheerTickTimer);
      cheerTickTimer = setInterval(() => {
        pruneExpiredCheers(false);
        renderCheerAdminList();
        const list = Array.isArray(appState.cheerMessages) ? appState.cheerMessages : [];
        if (list.length === 0) return;
        const dur = [4, 6, 8, 12, 15, 20].includes(Number(appState.cheerDurationSec)) ? Number(appState.cheerDurationSec) : 4;
        cheerElapsedSec += 1;
        if (cheerElapsedSec >= dur) {
          cheerElapsedSec = 0;
          if (list.length > 1) {
            const idx = list.findIndex(m => m.id === cheerActiveId);
            const nextIdx = (idx + 1) % list.length;
            cheerActiveId = list[nextIdx].id;
            renderCheerSpotlight(true);
          } else {
            renderCheerSpotlight(false);
          }
        } else {
          renderCheerSpotlight(false);
        }
      }, 1000);
    }

    function toggleUtilityPanel() {
      const body = document.getElementById("utilityBody");
      const arrow = document.getElementById("utilityArrow");
      if (!body) return;
      const open = body.classList.toggle("open");
      if (arrow) arrow.textContent = open ? "▲" : "▼";
    }

    let rankingCurrentPage = 1;
    const RANKING_PAGE_SIZE = 10;

    function resetRankingPageAndRender() {
      rankingCurrentPage = 1;
      renderAll();
    }

    function goRankingPage(page, shouldScroll = false) {
      rankingCurrentPage = Math.max(1, Number(page) || 1);
      renderIndividualRanking();
      if (shouldScroll) {
        const wrap = document.getElementById("rankingPaginationTop") || document.getElementById("rankingTableWrap");
        if (wrap) wrap.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }

    function stepRankingPage(delta, shouldScroll = false) {
      goRankingPage(rankingCurrentPage + delta, shouldScroll);
    }

    function selectDivision(divName) {
      selectedDivision = divName;
      rankingCurrentPage = 1;
      document.querySelectorAll("#divisionFilterBar .div-chip").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-div") === divName);
      });
      renderAll();
    }

    function selectInputDivision(divName) {
      selectedInputDivision = divName;
      document.querySelectorAll("#inputDivisionFilterBar .div-chip").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-div") === divName);
      });
      renderSelectOptions();
    }

    function selectPhotoDivision(divName) {
      selectedPhotoDivision = divName;
      document.querySelectorAll("#photoDivisionFilterBar .div-chip").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-div") === divName);
      });
      renderPhotoAdminOptions();
    }

    function getParticipantDivision(p) {
      if (!p) return "";
      if (p.division && ["ビーバー", "うさぎ", "しか", "くま", "指導者"].includes(String(p.division).trim())) {
        return String(p.division).trim();
      }
      const cNo = String(p.carNo || "").trim();
      if (cNo.startsWith("ビーバー")) return "ビーバー";
      if (cNo.startsWith("うさぎ")) return "うさぎ";
      if (cNo.startsWith("しか")) return "しか";
      if (cNo.startsWith("くま")) return "くま";
      if (cNo.startsWith("指導者")) return "指導者";
      return "";
    }

    function matchesDivision(p, divName) {
      if (!divName) return true;
      return getParticipantDivision(p) === String(divName).trim();
    }

    function getFbUrl() {
      try {
        const qUrl = new URLSearchParams(window.location.search).get("fbUrl");
        if (qUrl && /^https?:\/\//i.test(qUrl.trim())) {
          const clean = qUrl.trim().replace(/\/+$/, "");
          localStorage.setItem(STORAGE_FB_URL, clean);
          return clean;
        }
        const stored = (localStorage.getItem(STORAGE_FB_URL) || DEFAULT_FB_URL).trim().replace(/\/+$/, "");
        return /^https?:\/\//i.test(stored) ? stored : DEFAULT_FB_URL;
      } catch (_) { return DEFAULT_FB_URL; }
    }

    function getFbRoom() {
      try {
        const qRoom = new URLSearchParams(window.location.search).get("room");
        if (qRoom) {
          localStorage.setItem(STORAGE_FB_ROOM, qRoom.trim());
          return qRoom.trim();
        }
        return (localStorage.getItem(STORAGE_FB_ROOM) || DEFAULT_FB_ROOM).trim();
      } catch (_) { return DEFAULT_FB_ROOM; }
    }

    function setLiveIndicator(isOnline, labelText) {
      const dot = document.getElementById("liveSyncDot");
      const text = document.getElementById("liveSyncText");
      const note = document.getElementById("syncStatusNote");
      const badge = document.getElementById("roomBadge");
      if (dot) dot.classList.toggle("local", !isOnline);
      if (text) text.textContent = labelText;
      if (note) note.textContent = `接続状態: ${labelText}（ルーム: ${getFbRoom()}）`;
      if (badge) badge.textContent = getFbRoom();
    }

    function saveLocalState() {
      try { localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(appState)); } catch (_) {}
    }

    function loadLocalState() {
      try {
        const raw = localStorage.getItem(STORAGE_STATE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.participants)) {
          appState.participants = parsed.participants.map(p => {
            const defMatch = DEFAULT_PARTICIPANTS.find(d => d.carNo === p.carNo);
            return {
              carNo: p.carNo,
              division: p.division || getParticipantDivision(p) || (defMatch ? defMatch.division : ""),
              machine: p.machine,
              team: p.team,
              name: p.name,
              gender: p.gender || (defMatch ? defMatch.gender : ""),
              intro: p.intro || (defMatch ? defMatch.intro : ""),
              photo: isValidMachinePhotoUrl(p.photo || p.photoUrl || p.image) ? String(p.photo || p.photoUrl || p.image).trim() : getDefaultPhotoByCarNo(p.carNo),
              photoUrl: isValidMachinePhotoUrl(p.photo || p.photoUrl || p.image) ? String(p.photo || p.photoUrl || p.image).trim() : getDefaultPhotoByCarNo(p.carNo),
              racePoints: Number(p.racePoints ?? p.points ?? 0) || 0,
              designPoints: Number(p.designPoints ?? 0) || 0
            };
          });
          appState.leaders = Array.isArray(parsed.leaders) && parsed.leaders.length > 0 ? parsed.leaders : JSON.parse(JSON.stringify(DEFAULT_LEADERS));
          appState.leaderMatches = parsed.leaderMatches && typeof parsed.leaderMatches === "object" ? parsed.leaderMatches : {};
          appState.entrants = parsed.entrants && typeof parsed.entrants === "object" ? parsed.entrants : JSON.parse(JSON.stringify(DEFAULT_ENTRANTS));
          appState.teamLeaderBonus = parsed.teamLeaderBonus && typeof parsed.teamLeaderBonus === "object" ? parsed.teamLeaderBonus : {};
          appState.teamLeaderOshi = parsed.teamLeaderOshi && typeof parsed.teamLeaderOshi === "object" ? parsed.teamLeaderOshi : {};
          appState.history = Array.isArray(parsed.history) ? parsed.history : [];
          appState.designEntries = Array.isArray(parsed.designEntries) ? parsed.designEntries : [];
          appState.cheerMessages = (Array.isArray(parsed.cheerMessages) && parsed.cheerMessages.length > 0)
            ? parsed.cheerMessages
            : cloneDefaultCheerMessages();
          appState.cheerDurationSec = Number(parsed.cheerDurationSec) || 4;
          appState.cheerAutoExpireSec = parsed.cheerAutoExpireSec !== undefined ? Number(parsed.cheerAutoExpireSec) : 0;
          const b1 = appState.participants.find(x => x.carNo === "ビーバー001");
          if (b1 && !b1.photo) {
            b1.photo = "photos/beaver001.jpg";
            b1.photoUrl = "photos/beaver001.jpg";
          }
          appState.modalText = typeof parsed.modalText === "string" ? parsed.modalText : "";
          appState.modalUpdatedAt = typeof parsed.modalUpdatedAt === "string" ? parsed.modalUpdatedAt : "";
          appState.announceShownAtMs = Number(parsed.announceShownAtMs || 0) || 0;
          appState.announceDurationMin = Math.max(1, Number(parsed.announceDurationMin || 3) || 3);
          appState.announceLabel = typeof parsed.announceLabel === "string" ? parsed.announceLabel : "";
          if (Array.isArray(parsed.teams) && parsed.teams.length > 0) {
            TEAMS_9 = parsed.teams;
            appState.teams = parsed.teams;
          } else {
            syncTeamsFromParticipants();
          }
          appState.racePlans = parsed.racePlans && typeof parsed.racePlans === "object" ? parsed.racePlans : {};
          appState.leaderRacePlans = parsed.leaderRacePlans && typeof parsed.leaderRacePlans === "object" ? parsed.leaderRacePlans : {};
          lastKnownCheerIds = new Set(appState.cheerMessages.map(m => m.id));
        }
      } catch (_) {}
    }

    async function pushToCloud() {
      const fbUrl = getFbUrl();
      const room = getFbRoom();
      saveLocalState();
      if (!fbUrl || !room) {
        setLiveIndicator(false, "ローカル保存中");
        return;
      }
      const nowTs = Math.max(Date.now(), lastRemoteUpdatedAt + 1);
      lastRemoteUpdatedAt = nowTs;
      isPushingToCloud = true;
      try {
        const res = await fetch(`${fbUrl}/rooms/${encodeURIComponent(room)}.json`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            updatedAt: nowTs,
            participants: appState.participants,
            leaders: appState.leaders,
            leaderMatches: appState.leaderMatches,
            entrants: appState.entrants,
            teamLeaderBonus: appState.teamLeaderBonus,
            teamLeaderOshi: appState.teamLeaderOshi,
            history: appState.history,
            designEntries: appState.designEntries || [],
            cheerMessages: appState.cheerMessages || cloneDefaultCheerMessages(),
            cheerDurationSec: appState.cheerDurationSec || 4,
            cheerAutoExpireSec: appState.cheerAutoExpireSec ?? 0,
            modalText: appState.modalText || "",
            modalUpdatedAt: appState.modalUpdatedAt || "",
            announceShownAtMs: Number(appState.announceShownAtMs || 0) || 0,
            announceDurationMin: Math.max(1, Number(appState.announceDurationMin || 3) || 3),
            announceLabel: appState.announceLabel || "",
            teams: Array.isArray(appState.teams) && appState.teams.length > 0 ? appState.teams : TEAMS_9,
            racePlans: appState.racePlans || {},
            leaderRacePlans: appState.leaderRacePlans || {}
          })
        });
        if (res.ok) {
          setLiveIndicator(true, "リアルタイム同期中");
        } else {
          setLiveIndicator(false, "ローカル保存中（同期確認中）");
        }
      } catch (_) {
        setLiveIndicator(false, "ローカル保存中（同期確認中）");
      } finally {
        isPushingToCloud = false;
      }
    }

    async function pullFromCloud() {
      if (isPushingToCloud) return;
      const fbUrl = getFbUrl();
      const room = getFbRoom();
      if (!fbUrl || !room) return;
      const pullStartRemoteTs = lastRemoteUpdatedAt;
      try {
        const res = await fetch(`${fbUrl}/rooms/${encodeURIComponent(room)}.json`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (isPushingToCloud || lastRemoteUpdatedAt > pullStartRemoteTs) return;
        if (data && Array.isArray(data.participants) && (data.updatedAt || 0) > lastRemoteUpdatedAt) {
          lastRemoteUpdatedAt = data.updatedAt || Date.now();
          appState.participants = data.participants.map(p => {
            const defMatch = DEFAULT_PARTICIPANTS.find(d => d.carNo === p.carNo);
            return {
              carNo: p.carNo,
              division: p.division || getParticipantDivision(p) || (defMatch ? defMatch.division : ""),
              machine: p.machine,
              team: p.team,
              name: p.name,
              gender: p.gender || (defMatch ? defMatch.gender : ""),
              intro: p.intro || (defMatch ? defMatch.intro : ""),
              photo: isValidMachinePhotoUrl(p.photo || p.photoUrl || p.image) ? String(p.photo || p.photoUrl || p.image).trim() : getDefaultPhotoByCarNo(p.carNo),
              photoUrl: isValidMachinePhotoUrl(p.photo || p.photoUrl || p.image) ? String(p.photo || p.photoUrl || p.image).trim() : getDefaultPhotoByCarNo(p.carNo),
              racePoints: Number(p.racePoints ?? p.points ?? 0) || 0,
              designPoints: Number(p.designPoints ?? 0) || 0
            };
          });
          if (Array.isArray(data.leaders) && data.leaders.length > 0) appState.leaders = data.leaders;
          if (data.leaderMatches && typeof data.leaderMatches === "object") appState.leaderMatches = data.leaderMatches;
          if (data.entrants && typeof data.entrants === "object") appState.entrants = data.entrants;
          if (data.teamLeaderBonus && typeof data.teamLeaderBonus === "object") appState.teamLeaderBonus = data.teamLeaderBonus;
          if (data.teamLeaderOshi && typeof data.teamLeaderOshi === "object") appState.teamLeaderOshi = data.teamLeaderOshi;
          appState.history = Array.isArray(data.history) ? data.history : [];
          appState.designEntries = Array.isArray(data.designEntries) ? data.designEntries : [];
          if (typeof data.cheerDurationSec === "number") appState.cheerDurationSec = data.cheerDurationSec;
          if (typeof data.cheerAutoExpireSec === "number") appState.cheerAutoExpireSec = data.cheerAutoExpireSec;
          if (typeof data.modalText === "string") appState.modalText = data.modalText;
          if (typeof data.modalUpdatedAt === "string") appState.modalUpdatedAt = data.modalUpdatedAt;
          if (typeof data.announceShownAtMs === "number") appState.announceShownAtMs = data.announceShownAtMs;
          if (typeof data.announceDurationMin === "number") appState.announceDurationMin = Math.max(1, data.announceDurationMin || 3);
          if (typeof data.announceLabel === "string") appState.announceLabel = data.announceLabel;
          if (Array.isArray(data.teams) && data.teams.length > 0) {
            TEAMS_9 = data.teams;
            appState.teams = data.teams;
          } else {
            syncTeamsFromParticipants();
          }
          if (data.racePlans && typeof data.racePlans === "object") appState.racePlans = data.racePlans;
          if (data.leaderRacePlans && typeof data.leaderRacePlans === "object") appState.leaderRacePlans = data.leaderRacePlans;

          const incomingCheers = (Array.isArray(data.cheerMessages) && data.cheerMessages.length > 0)
            ? data.cheerMessages
            : cloneDefaultCheerMessages();
          const localOnlyCheers = (appState.cheerMessages || []).filter(
            loc => loc && loc.id && !lastKnownCheerIds.has(loc.id) && !incomingCheers.some(rem => rem && rem.id === loc.id)
          );
          const b1Pull = appState.participants.find(x => x.carNo === "ビーバー001");
          if (b1Pull && !b1Pull.photo) {
            b1Pull.photo = "photos/beaver001.jpg";
            b1Pull.photoUrl = "photos/beaver001.jpg";
          }
          const mergedCheers = [...incomingCheers, ...localOnlyCheers];
          appState.cheerMessages = mergedCheers;
          const newlyArrived = mergedCheers.find(m => !lastKnownCheerIds.has(m.id));
          lastKnownCheerIds = new Set(mergedCheers.map(m => m.id));
          if (newlyArrived) {
            cheerActiveId = newlyArrived.id;
            cheerElapsedSec = 0;
            saveLocalState();
            renderAll();
            renderBpQuiz();
            triggerPikongEffect();
          } else {
            saveLocalState();
            renderAll();
          }
        }
        setLiveIndicator(true, "リアルタイム同期中");
      } catch (_) {}
    }

    function startSyncLoop() {
      pullFromCloud();
      clearInterval(pollTimer);
      pollTimer = setInterval(pullFromCloud, 2000);
    }

    let currentActiveTab = "ranking";

    function getActiveTabName() {
      const activePanel = document.querySelector(".tab-panel.active");
      if (activePanel && activePanel.id && activePanel.id.startsWith("tab-")) {
        return activePanel.id.slice(4);
      }
      return currentActiveTab || "ranking";
    }

    function switchTab(tabName) {
      currentActiveTab = tabName || "ranking";
      window.__earlySwitchTab(currentActiveTab);
      renderAll();
    }
    window.switchTab = switchTab;

    function selectRaceNumber(numStr) {
      selectedRaceNum = numStr;
      document.querySelectorAll("#raceNumGrid .num-chip").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-num") === numStr);
      });
      updateRacePreview();
    }
    
function jumpToMainTab(tabName) {
  if (typeof switchTab === "function") {
    switchTab(tabName);
  }
  requestAnimationFrame(() => {
    const banner = document.getElementById("heroShowcaseBanner");
    if (banner && window.scrollY > banner.offsetTop + 40) {
      banner.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}

function getVisibleFvSlideCards() {
  const track = document.getElementById("fvHeroSliderTrack");
  if (!track) return [];
  return Array.from(track.querySelectorAll(".fv-hslide-card")).filter(card => card.offsetParent !== null);
}

function rebuildFvSliderDots() {
  const dotsWrap = document.getElementById("fvHeroSliderDots");
  const cards = getVisibleFvSlideCards();
  if (!dotsWrap || !cards.length) return;
  if (dotsWrap.children.length !== cards.length) {
    dotsWrap.innerHTML = cards.map((_, i) =>
      `<button type="button" class="fv-hslider-dot${i === 0 ? " is-active" : ""}" onclick="scrollFvSliderTo(${i})"></button>`
    ).join("");
  }
  syncFvSliderDots();
}

function scrollFvSliderTo(index) {
  const track = document.getElementById("fvHeroSliderTrack");
  if (!track) return;
  const cards = getVisibleFvSlideCards();
  if (!cards[index]) return;
  track.scrollTo({ left: cards[index].offsetLeft - track.offsetLeft, behavior: "smooth" });
}

function scrollFvSliderBy(direction) {
  const track = document.getElementById("fvHeroSliderTrack");
  if (!track) return;
  const step = Math.max(240, Math.round(track.clientWidth * 0.72));
  track.scrollBy({ left: direction * step, behavior: "smooth" });
}
window.scrollFvSliderBy = scrollFvSliderBy;

function updateFvSliderArrows() {
  const track = document.getElementById("fvHeroSliderTrack");
  const prevBtn = document.getElementById("fvSliderPrevBtn");
  const nextBtn = document.getElementById("fvSliderNextBtn");
  if (!track || !prevBtn || !nextBtn) return;
  const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
  prevBtn.disabled = track.scrollLeft <= 4;
  nextBtn.disabled = track.scrollLeft >= maxScroll - 4;
}

function syncFvSliderDots() {
  const track = document.getElementById("fvHeroSliderTrack");
  const dotsWrap = document.getElementById("fvHeroSliderDots");
  if (!track || !dotsWrap) return;
  const cards = getVisibleFvSlideCards();
  if (!cards.length) return;
  if (dotsWrap.children.length !== cards.length) {
    dotsWrap.innerHTML = cards.map((_, i) =>
      `<button type="button" class="fv-hslider-dot${i === 0 ? " is-active" : ""}" onclick="scrollFvSliderTo(${i})"></button>`
    ).join("");
  }
  const dots = Array.from(dotsWrap.querySelectorAll(".fv-hslider-dot"));
  const currentLeft = track.scrollLeft;
  const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
  if (maxScroll > 0 && currentLeft >= maxScroll - 6) {
    dots.forEach((dot, idx) => dot.classList.toggle("is-active", idx === cards.length - 1));
    return;
  }
  let nearestIdx = 0;
  let minDiff = Infinity;
  cards.forEach((card, idx) => {
    const diff = Math.abs((card.offsetLeft - track.offsetLeft) - currentLeft);
    if (diff < minDiff) {
      minDiff = diff;
      nearestIdx = idx;
    }
  });
  dots.forEach((dot, idx) => dot.classList.toggle("is-active", idx === nearestIdx));
  updateFvSliderArrows();
}

document.addEventListener("DOMContentLoaded", rebuildFvSliderDots);
    
    function detectDivisionFromRaceKey(raceKey) {
      if (!raceKey) return "";
      if (raceKey.includes("ビーバー")) return "ビーバー";
      if (raceKey.includes("うさぎ") || raceKey.includes("ウサギ")) return "うさぎ";
      if (raceKey.includes("しか") || raceKey.includes("シカ")) return "しか";
      if (raceKey.includes("くま") || raceKey.includes("クマ")) return "くま";
      return "";
    }


    const ADMIN_PASSCODE_VALUE = "2027";
    const ADMIN_AUTH_STORAGE_KEY = "pwd2027_admin_unlocked_v1";
    let pendingAdminActionCallback = null;

    function isAdminPasscodeUnlocked() {
      try {
        return localStorage.getItem(ADMIN_AUTH_STORAGE_KEY) === "1";
      } catch (_) {
        return false;
      }
    }

    function markAdminPasscodeUnlocked() {
      try {
        localStorage.setItem(ADMIN_AUTH_STORAGE_KEY, "1");
      } catch (_) {}
    }


    const ADMIN_SUBTAB_META = {
      race: {
        pill: "🏁 レース結果",
        text: "部門別の第1レース・チャンピオン戦・チャレンジ戦・総合戦の結果を入力します"
      },
      photo: {
        pill: "📸 マシン写真（写真選択→即反映）",
        text: "スマホで撮影した写真一覧（iPhoneの写真・Googleフォト等）から選んで登録すると、自動軽量化されて順位表・TOP3・詳細画面へすぐ反映されます"
      },
      design: {
        pill: "🎨 デザイン賞",
        text: "各部門のCOOL賞・CUTE賞（1位〜5位と得票数）を一括入力します"
      },
      leader: {
        pill: "🧢 指導者レース",
        text: "指導者トーナメントの結果入力と推し指導者ボーナスの自動反映を行います"
      },
      cheer: {
        pill: "💌 応援管理",
        text: "応援メッセージの表示時間・送り出し・個別削除をコントロールします"
      },
      setup: {
        pill: "⚙️ 準備・リセット",
        text: "①CSV名簿の読込 → ②現在の名簿で仮想レースシミュレーション検証 → ③本番0ptリセット"
      },
      all: {
        pill: "📋 すべて表示",
        text: "全6カテゴリ（7エリア）を色分けカードで一覧表示しています"
      }
    };

    function switchAdminSubTab(key) {
      const target = ADMIN_SUBTAB_META[key] ? key : "race";
      const inputSec = document.getElementById("tab-input");
      if (!inputSec) return;

      try {
        sessionStorage.setItem("pwd2027_admin_subtab", target);
      } catch (_) {}

      const isAll = target === "all";
      inputSec.classList.toggle("show-all-admin", isAll);

      inputSec.querySelectorAll(".admin-tab-btn, .admin-all-toggle-btn").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-admintab") === target);
      });
      inputSec.querySelectorAll(".admin-pane").forEach(pane => {
        pane.classList.toggle("active", isAll || pane.getAttribute("data-adminpane") === target);
      });

      const banner = document.getElementById("adminActiveBanner");
      const pill = document.getElementById("adminBannerPill");
      const text = document.getElementById("adminBannerText");
      const meta = ADMIN_SUBTAB_META[target];
      if (banner) {
        banner.className = `admin-active-banner theme-${target}`;
      }
      if (pill) pill.textContent = meta.pill;
      if (text) text.textContent = meta.text;
      if (target === "photo" && typeof ensureDefaultPhotoCarSelected === "function") {
        ensureDefaultPhotoCarSelected();
      }
    }
    window.switchAdminSubTab = switchAdminSubTab;

    function actuallyOpenAdminInputTab() {
      switchTab("input");
      let savedSubTab = "race";
      try {
        savedSubTab = sessionStorage.getItem("pwd2027_admin_subtab") || "race";
      } catch (_) {}
      switchAdminSubTab(savedSubTab);
      const inputSection = document.getElementById("tab-input");
      if (inputSection) {
        inputSection.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    function openAdminPasscodeModal(onSuccess) {
      if (typeof window.armOverlayHistoryGuard === "function") window.armOverlayHistoryGuard();
      pendingAdminActionCallback = typeof onSuccess === "function" ? onSuccess : actuallyOpenAdminInputTab;
      const modal = document.getElementById("adminPasscodeModal");
      const inp = document.getElementById("adminPasscodeInput");
      const err = document.getElementById("adminPasscodeError");
      if (err) err.textContent = "";
      if (inp) {
        inp.value = "";
        modal?.classList.add("open");
        setTimeout(() => inp.focus(), 50);
      } else {
        modal?.classList.add("open");
      }
    }

    function closeAdminPasscodeModal() {
      pendingAdminActionCallback = null;
      const modal = document.getElementById("adminPasscodeModal");
      const err = document.getElementById("adminPasscodeError");
      if (err) err.textContent = "";
      if (modal) modal.classList.remove("open");
    }

    function verifyAdminPasscode() {
      const inp = document.getElementById("adminPasscodeInput");
      const err = document.getElementById("adminPasscodeError");
      const entered = String(inp?.value || "").trim();
      if (entered === ADMIN_PASSCODE_VALUE) {
        markAdminPasscodeUnlocked();
        const cb = pendingAdminActionCallback;
        closeAdminPasscodeModal();
        showToast("🔓 パスコード認証が完了しました");
        if (typeof cb === "function") cb();
      } else {
        if (err) err.textContent = "パスコードが正しくありません。";
        if (inp) {
          inp.value = "";
          inp.focus();
        }
      }
    }

    window.openAdminPasscodeModal = openAdminPasscodeModal;
    window.closeAdminPasscodeModal = closeAdminPasscodeModal;
    window.verifyAdminPasscode = verifyAdminPasscode;

    function openAdminInputTab() {
      if (isAdminPasscodeUnlocked()) {
        actuallyOpenAdminInputTab();
        return;
      }
      openAdminPasscodeModal(actuallyOpenAdminInputTab);
    }


    function handleRaceSelectChange() {
      const sel = document.getElementById("raceSelect");
      const presetSel = document.getElementById("pointPresetSelect");
      const customInp = document.getElementById("customRaceName");
      if (!sel) return;
      const [raceKey, ptsStr] = (sel.value || "").split("|");
      if (presetSel && ptsStr) presetSel.value = ptsStr;
      if (raceKey === "総合チャンピオン戦") {
        selectRaceNumber("");
      } else {
        selectRaceNumber("００１");
      }
      const autoDiv = detectDivisionFromRaceKey(raceKey);
      selectInputDivision(autoDiv);
      if (raceKey === "__CUSTOM__" && customInp) customInp.focus();
      updateRacePreview();
    }

    function getComposedRaceId() {
      const sel = document.getElementById("raceSelect");
      const customInp = document.getElementById("customRaceName");
      const [raceKey] = (sel && sel.value ? sel.value : "ビーバー第1レース|4,3,2,1").split("|");
      const customStr = customInp ? customInp.value.trim() : "";
      if (raceKey === "__CUSTOM__") return `${customStr || "カスタムレース"}${selectedRaceNum}`;
      return `${raceKey}${selectedRaceNum}${customStr ? `（${customStr}）` : ""}`;
    }

    function updateRacePreview() {
      const prev = document.getElementById("raceIdPreview");
      const composed = getComposedRaceId();
      if (prev) prev.textContent = composed;
      const sel = document.getElementById("raceSelect");
      const [raceKey] = (sel && sel.value ? sel.value : "").split("|");
      const autoDiv = detectDivisionFromRaceKey(raceKey);
      if (autoDiv && autoDiv !== selectedInputDivision) {
        selectInputDivision(autoDiv);
      }
    }

    function getTotalPoints(p) {
      const rp = Number(p.racePoints ?? p.points ?? 0) || 0;
      const dp = Number(p.designPoints ?? 0) || 0;
      return rp + dp;
    }

    function renderSelectOptions() {

      const pool = selectedInputDivision
        ? appState.participants.filter(p => matchesDivision(p, selectedInputDivision))
        : appState.participants;

      const sortedPool = [...pool].sort((a, b) => String(a.carNo || "").localeCompare(String(b.carNo || ""), "ja", { numeric: true }));

      ["rank1Select", "rank2Select", "rank3Select", "rank4Select"].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const prev = el.value;
        el.innerHTML = `<option value="">-- 選択なし --</option>`;
        sortedPool.forEach(p => {
          const opt = document.createElement("option");
          opt.value = p.carNo;
          opt.textContent = `[${p.carNo}] ${p.machine}（${p.name} / ${p.team}）`;
          el.appendChild(opt);
        });
        if (prev && sortedPool.some(x => x.carNo === prev)) el.value = prev;
      });

      const leaderPool = Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS;
      ["leaderRank1Select", "leaderRank2Select", "leaderRank3Select", "leaderRank4Select"].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const prev = el.value;
        el.innerHTML = `<option value="">-- 選択なし --</option>`;
        leaderPool.forEach(l => {
          const opt = document.createElement("option");
          opt.value = l.carNo;
          opt.textContent = `[${l.carNo}] ${l.machine}（${l.name} / ${l.team}）`;
          el.appendChild(opt);
        });
        if (prev && leaderPool.some(x => x.carNo === prev)) el.value = prev;
      });

      renderEntrantsInputs();
      renderDesignCarSelects();
      renderPhotoAdminOptions();
    }

    function getDefaultPhotoByCarNo(carNo) {
      const c = String(carNo || "").trim();
      if (c === "ビーバー001") return "photos/beaver001.jpg";
      return "";
    }

    function normalizePhotoSrc(raw) {
      let s = String(raw || "").trim();
      if (!s) return "";
      if (s.startsWith("./")) s = s.slice(2);
      if (s.startsWith("/")) s = s.slice(1);
      if (!/^https?:\/\//i.test(s) && !s.startsWith("data:") && !s.startsWith("blob:") && !s.startsWith("photos/")) {
        s = "photos/" + s;
      }
      return s;
    }

    function getPhotoPath(person) {
      if (!person) return "";
      const p = normalizePhotoSrc(person.photo || person.photoUrl || person.image || "");
      if (p) return p;
      return getDefaultPhotoByCarNo(person.carNo);
    }

    function isValidMachinePhotoUrl(url) {
      const s = String(url || "").trim();
      if (!s) return false;
      if (s.startsWith("data:image/")) return true;
      if (s.startsWith("blob:")) return true;
      if (/^https?:\/\//i.test(s)) return true;
      if (/\.(jpe?g|png|gif|webp|avif)(\?.*)?$/i.test(s)) return true;
      return false;
    }

    function hasActualMachinePhotoData(person) {
      const rawPhoto = getPhotoPath(person);
      if (!isValidMachinePhotoUrl(rawPhoto)) return false;
      const s = String(rawPhoto || "").trim();
      // 実際の画像データ（Base64/Blob/外部URL）または実画像として読み込み成功したパスのみ「写真あり」とする
      if (s.startsWith("data:image/") || s.startsWith("blob:") || /^https?:\/\//i.test(s)) {
        return true;
      }
      if (typeof window.__verifiedMachinePhotos === "object" && window.__verifiedMachinePhotos) {
        return window.__verifiedMachinePhotos[s] === true;
      }
      return false;
    }

    function renderMachinePhotoStageHtml(person, compact = false) {
      const rawPhoto = getPhotoPath(person);
      const validUrl = isValidMachinePhotoUrl(rawPhoto) ? rawPhoto : "";
      const machineLabel = escapeHtml(person?.machine || "マシン");
      const carNoLabel = escapeHtml(person?.carNo || "");
      const prepSvg = `
        <svg class="machine-prep-svg" viewBox="0 0 156 72" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M14 24 H34 M10 34 H30 M16 44 H28" stroke="#c084fc" stroke-width="2.4" stroke-linecap="round" opacity="0.75"/>
          <rect x="14" y="54" width="128" height="6" rx="3" fill="#e9d5ff"/>
          <path d="M36 33 L44 22 L62 22 L68 33 Z" fill="#fbcfe8" stroke="#db2777" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M26 44 L32 33 L94 31 L122 37 L132 41 L132 48 L26 48 Z" fill="url(#racecarGrad)" stroke="#4c1d95" stroke-width="2.4" stroke-linejoin="round"/>
          <path d="M56 32 L114 35.5" stroke="#fef08a" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="48" cy="49" r="9.5" fill="#1e1b4b" stroke="#7c3aed" stroke-width="2.4"/>
          <circle cx="48" cy="49" r="4" fill="#fef08a"/>
          <circle cx="112" cy="49" r="9.5" fill="#1e1b4b" stroke="#7c3aed" stroke-width="2.4"/>
          <circle cx="112" cy="49" r="4" fill="#fef08a"/>
          <defs>
            <linearGradient id="racecarGrad" x1="26" y1="31" x2="132" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#f472b6"/>
              <stop offset="55%" stop-color="#8b5cf6"/>
              <stop offset="100%" stop-color="#3b82f6"/>
            </linearGradient>
          </defs>
        </svg>
      `;
      const prepHtml = `
        <div class="machine-prep-box" style="${compact ? "padding:10px 8px; gap:4px;" : ""}">
          ${prepSvg}
          <div class="machine-prep-label" style="${compact ? "font-size:0.74rem; padding:2px 10px;" : ""}">📷 マシン写真準備中</div>
          ${compact ? "" : `<div class="machine-prep-sub">${carNoLabel ? `[${carNoLabel}] ` : ""}${machineLabel} の写真は順次アップ予定です</div>`}
        </div>
      `;
      if (!validUrl) {
        return prepHtml;
      }
      // 紐づけ情報（photo / photoUrl）は解除せず保持したまま、実画像データの読み込みを検証して未存在時は即座に車のイラスト＋準備中へ切替
      const safeUrlJs = JSON.stringify(validUrl);
      const safeCarJs = JSON.stringify(person?.carNo || "");
      const safeMachJs = JSON.stringify(person?.machine || "マシン");
      const isCompJs = compact ? "true" : "false";
      const alreadyVerified = Boolean(window.__verifiedMachinePhotos && window.__verifiedMachinePhotos[validUrl] === true);
      return `
        <div class="machine-prep-box" style="${compact ? "padding:10px 8px; gap:4px;" : ""}${alreadyVerified ? "display:none;" : ""}">
          ${prepSvg}
          <div class="machine-prep-label" style="${compact ? "font-size:0.74rem; padding:2px 10px;" : ""}">📷 マシン写真準備中</div>
          ${compact ? "" : `<div class="machine-prep-sub">${carNoLabel ? `[${carNoLabel}] ` : ""}${machineLabel} の写真は順次アップ予定です</div>`}
        </div>
        <img class="machine-photo-img" src="${escapeHtml(validUrl)}" alt="${machineLabel}" style="${alreadyVerified ? "display:block;" : "display:none;"}" onload="window.__verifiedMachinePhotos = window.__verifiedMachinePhotos || {}; window.__verifiedMachinePhotos[${safeUrlJs}] = true; this.style.display='block'; const prev = this.previousElementSibling; if(prev && prev.classList.contains('machine-prep-box')) prev.style.display='none'; const st = document.getElementById('scoutProfilePhotoStatus'); if(st) st.textContent='📸 マシン写真掲載中';" onerror="this.onerror=null; window.__verifiedMachinePhotos = window.__verifiedMachinePhotos || {}; window.__verifiedMachinePhotos[${safeUrlJs}] = false; const stg = this.closest('.machine-photo-stage'); if(stg) stg.innerHTML = window.__buildMachinePrepFallbackHtml(${safeCarJs}, ${safeMachJs}, ${isCompJs}); const st = document.getElementById('scoutProfilePhotoStatus'); if(st) st.textContent='📷 マシン写真準備中';" />
      `;
    }

    window.__buildMachinePrepFallbackHtml = function(carNo, machine, compact) {
      return renderMachinePhotoStageHtml({ carNo, machine, photo: "" }, Boolean(compact));
    };

    function renderPhotoAdminOptions() {
      const sel = document.getElementById("photoCarSelect");
      const sumEl = document.getElementById("photoRegisteredSummary");
      if (sel) {
        const prev = sel.value;
        const allParticipants = Array.isArray(appState.participants) ? appState.participants : [];
        const allLeaders = Array.isArray(appState.leaders) ? appState.leaders : [];
        let pool = [];
        if (selectedPhotoDivision === "指導者") {
          pool = [...allLeaders];
        } else if (selectedPhotoDivision) {
          pool = allParticipants.filter(p => matchesDivision(p, selectedPhotoDivision));
        } else {
          pool = [...allParticipants, ...allLeaders];
        }
        pool.sort((a, b) => String(a.carNo || "").localeCompare(String(b.carNo || ""), "ja", { numeric: true }));
        sel.innerHTML = `<option value="">-- 対象マシンを選択（${pool.length}台） --</option>`;
        pool.forEach(p => {
          const hasP = Boolean(getPhotoPath(p));
          const isLeader = getParticipantDivision(p) === "指導者";
          const opt = document.createElement("option");
          opt.value = p.carNo;
          opt.textContent = `${hasP ? "📸" : "⏳"} [${p.carNo}] ${p.machine}（${p.name}${isLeader ? "・指導者" : ""}）`;
          sel.appendChild(opt);
        });
        if (prev && Array.from(sel.options).some(o => o.value === prev)) {
          sel.value = prev;
        }
      }
      if (sumEl) {
        const pCount = (appState.participants || []).filter(p => Boolean(getPhotoPath(p))).length;
        const lCount = (appState.leaders || []).filter(l => Boolean(getPhotoPath(l))).length;
        sumEl.textContent = `現在、写真が登録されているマシン: スカウト ${pCount}台 / 指導者 ${lCount}台（未登録は「マシン写真準備中」を表示）`;
      }
    }

    function findPersonByCarNo(carNo) {
      if (!carNo) return null;
      const p = (appState.participants || []).find(x => x.carNo === carNo);
      if (p) return { person: p, isLeader: false };
      const l = (appState.leaders || []).find(x => x.carNo === carNo);
      if (l) return { person: l, isLeader: true };
      return null;
    }

    function sanitizePhotoFilenameSlug(person) {
      const carNo = String(person?.carNo || "machine").trim();
      const name = String(person?.name || "").trim();
      const asciiCar = carNo
        .replace(/ビーバー/g, "beaver")
        .replace(/うさぎ/g, "usagi")
        .replace(/しか/g, "shika")
        .replace(/くま/g, "kuma")
        .replace(/指導者/g, "leader")
        .replace(/[^\w.-]+/g, "_")
        .toLowerCase();
      const asciiName = name
        .replace(/[^\w぀-ヿ一-龯-]+/g, "")
        .slice(0, 16);
      return asciiName ? `${asciiCar}_${asciiName}` : asciiCar;
    }

    function updateInstantPhotoPreview(person, photoSrc, metaText) {
      const wrap = document.getElementById("photoInstantPreviewWrap");
      const img = document.getElementById("photoInstantPreviewImg");
      const cap = document.getElementById("photoInstantPreviewCaption");
      const meta = document.getElementById("photoInstantPreviewMeta");
      if (!wrap || !img || !cap || !meta) return;
      if (!person || !photoSrc) {
        wrap.style.display = "none";
        img.removeAttribute("src");
        return;
      }
      wrap.style.display = "flex";
      img.src = photoSrc;
      const slugName = `${sanitizePhotoFilenameSlug(person)}.jpg`;
      cap.textContent = `⚡ 即時反映済み：[${person.carNo}] ${person.name || ""}（${person.machine || ""}）`;
      meta.textContent = metaText || `正式保存ファイル名目安: photos/${slugName}`;
    }

    function compressImageFileToBase64(file, maxSide = 880, quality = 0.78) {
      return new Promise((resolve, reject) => {
        if (!file || !file.type || !file.type.startsWith("image/")) {
          reject(new Error("画像ファイルを選択してください"));
          return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("画像の読み込みに失敗しました"));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error("画像のデコードに失敗しました"));
          img.onload = () => {
            try {
              const origW = img.naturalWidth || img.width || 1;
              const origH = img.naturalHeight || img.height || 1;
              let targetW = origW;
              let targetH = origH;
              if (Math.max(origW, origH) > maxSide) {
                if (origW >= origH) {
                  targetW = maxSide;
                  targetH = Math.max(1, Math.round((origH * maxSide) / origW));
                } else {
                  targetH = maxSide;
                  targetW = Math.max(1, Math.round((origW * maxSide) / origH));
                }
              }
              const canvas = document.createElement("canvas");
              canvas.width = targetW;
              canvas.height = targetH;
              const ctx = canvas.getContext("2d");
              if (!ctx) {
                reject(new Error("Canvasの初期化に失敗しました"));
                return;
              }
              ctx.fillStyle = "#ffffff";
              ctx.fillRect(0, 0, targetW, targetH);
              ctx.drawImage(img, 0, 0, targetW, targetH);

              let currentQuality = quality;
              let dataUrl = canvas.toDataURL("image/jpeg", currentQuality);
              // Firebase同期負荷を抑えるため、約260KB（Base64文字数目安350,000）以下へ自動調整
              const maxBase64Len = 350000;
              while (dataUrl.length > maxBase64Len && currentQuality > 0.42) {
                currentQuality = Math.max(0.42, Number((currentQuality - 0.1).toFixed(2)));
                dataUrl = canvas.toDataURL("image/jpeg", currentQuality);
              }
              if (dataUrl.length > maxBase64Len) {
                const scaleDown = Math.sqrt(maxBase64Len / dataUrl.length) * 0.92;
                const w2 = Math.max(320, Math.round(targetW * scaleDown));
                const h2 = Math.max(240, Math.round(targetH * scaleDown));
                canvas.width = w2;
                canvas.height = h2;
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, w2, h2);
                ctx.drawImage(img, 0, 0, w2, h2);
                dataUrl = canvas.toDataURL("image/jpeg", Math.min(currentQuality, 0.72));
                targetW = w2;
                targetH = h2;
              }
              const approxKb = Math.round((dataUrl.length * 3) / 4 / 1024);
              resolve({
                dataUrl,
                width: targetW,
                height: targetH,
                approxKb
              });
            } catch (e) {
              reject(e);
            }
          };
          img.src = String(reader.result || "");
        };
        reader.readAsDataURL(file);
      });
    }

    async function handleCameraPhotoFileChange(event) {
      const fileInput = event?.target || document.getElementById("photoCameraInput");
      const sel = document.getElementById("photoCarSelect");
      const inp = document.getElementById("photoUrlInput");
      const statusEl = document.getElementById("photoInstantStatus");
      const file = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
      if (!file) return;

      if (!sel || !sel.value) {
        showToast("先に「① 対象スカウト・指導者マシン」を選択してください");
        if (fileInput) fileInput.value = "";
        return;
      }
      const found = findPersonByCarNo(sel.value);
      if (!found) {
        if (fileInput) fileInput.value = "";
        return;
      }

      if (statusEl) statusEl.textContent = "⏳ 自動リサイズ・JPEG軽量化＆即時反映中...";
      try {
        const compressed = await compressImageFileToBase64(file, 880, 0.78);
        const suggestedFileName = `photos/${sanitizePhotoFilenameSlug(found.person)}.jpg`;
        found.person.photo = compressed.dataUrl;
        found.person.photoUrl = compressed.dataUrl;
        found.person.suggestedPhotoPath = suggestedFileName;
        if (inp) inp.value = compressed.dataUrl;

        window.__verifiedMachinePhotos = window.__verifiedMachinePhotos || {};
        window.__verifiedMachinePhotos[compressed.dataUrl] = true;

        saveLocalState();
        renderAll();
        if (currentProfileCarNo === sel.value) {
          openScoutProfileModal(sel.value);
        }
        updateInstantPhotoPreview(
          found.person,
          compressed.dataUrl,
          `${compressed.width}×${compressed.height}px・約${compressed.approxKb}KB（Base64同期済）／恒久保存目安: ${suggestedFileName}`
        );
        if (statusEl) {
          statusEl.textContent = `✅ [${found.person.carNo}] へ即時反映しました（約${compressed.approxKb}KB・同期送信中）`;
        }
        await pushToCloud();
        showToast(`⚡ [${found.person.carNo}] ${found.person.name || ""} の写真を即時反映しました`);
      } catch (err) {
        if (statusEl) statusEl.textContent = `⚠️ ${err?.message || "画像処理に失敗しました"}`;
        showToast(err?.message || "画像処理に失敗しました");
      } finally {
        if (fileInput) fileInput.value = "";
      }
    }

    function handlePhotoCarSelectChange() {
      const sel = document.getElementById("photoCarSelect");
      const inp = document.getElementById("photoUrlInput");
      if (!sel || !inp) return;
      const found = findPersonByCarNo(sel.value);
      if (!found) {
        inp.value = "";
        updateInstantPhotoPreview(null, "", "");
        return;
      }
      const pSrc = getPhotoPath(found.person);
      inp.value = pSrc;
      if (hasActualMachinePhotoData(found.person)) {
        const isDataUri = String(pSrc).startsWith("data:image/");
        const approxKb = isDataUri ? Math.round((pSrc.length * 3) / 4 / 1024) : 0;
        updateInstantPhotoPreview(
          found.person,
          pSrc,
          isDataUri
            ? `軽量化Base64反映中（約${approxKb}KB）／恒久保存目安: photos/${sanitizePhotoFilenameSlug(found.person)}.jpg`
            : `参照パス: ${pSrc}`
        );
      } else {
        updateInstantPhotoPreview(null, "", "");
      }
    }

    function saveMachinePhoto() {
      const sel = document.getElementById("photoCarSelect");
      const inp = document.getElementById("photoUrlInput");
      if (!sel || !sel.value) {
        showToast("対象マシンを選択してください");
        return;
      }
      const found = findPersonByCarNo(sel.value);
      if (!found) return;
      const rawVal = String(inp?.value || "").trim();
      const val = rawVal ? normalizePhotoSrc(rawVal) : "";
      found.person.photo = val;
      found.person.photoUrl = val;
      if (val) {
        window.__verifiedMachinePhotos = window.__verifiedMachinePhotos || {};
        window.__verifiedMachinePhotos[val] = true;
      }
      saveLocalState();
      renderAll();
      if (currentProfileCarNo === sel.value) {
        openScoutProfileModal(sel.value);
      }
      if (val && hasActualMachinePhotoData(found.person)) {
        updateInstantPhotoPreview(found.person, val, `反映パス/データ: ${String(val).startsWith("data:image/") ? "軽量化Base64" : val}`);
      } else {
        updateInstantPhotoPreview(null, "", "");
      }
      pushToCloud();
      showToast(val ? `📸 [${found.person.carNo}] の写真を反映しました` : `[${found.person.carNo}] を「マシン写真準備中」にしました`);
    }

    function clearMachinePhoto() {
      const inp = document.getElementById("photoUrlInput");
      if (inp) inp.value = "";
      updateInstantPhotoPreview(null, "", "");
      saveMachinePhoto();
    }

    function renderEntrantsInputs() {
      const grid = document.getElementById("teamInputRowsGrid");
      if (!grid) return;
      const leaders = Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS;
      grid.innerHTML = TEAMS_9.map(team => {
        const val = appState.entrants[team] ?? DEFAULT_ENTRANTS[team] ?? 5;
        const oshiCar = (appState.teamLeaderOshi && appState.teamLeaderOshi[team]) || "";
        const bonusVal = Number((appState.teamLeaderBonus && appState.teamLeaderBonus[team]) ?? 0) || 0;
        const oshiOpts = `<option value="">-- 推し指導者車なし --</option>` + leaders.map(l => {
          const selAttr = l.carNo === oshiCar ? " selected" : "";
          return `<option value="${escapeHtml(l.carNo)}"${selAttr}>[${escapeHtml(l.carNo)}] ${escapeHtml(l.machine)}（${escapeHtml(l.name)}）</option>`;
        }).join("");
        return `
          <div class="form-grid-3" style="margin-bottom:10px; padding:10px 12px; background:#faf5ff; border:1.5px solid #e9d5ff; border-radius:12px; align-items:end;">
            <div>
              <label style="margin-bottom:4px;">🚩 ${escapeHtml(team)}</label>
              <div class="col-sub-info">指導者ボーナス計: <strong style="color:#4338ca;">+${bonusVal}pt</strong></div>
            </div>
            <div>
              <label for="ent_${escapeHtml(team)}">当日出走人数（人）</label>
              <input type="number" id="ent_${escapeHtml(team)}" data-team-entrant="${escapeHtml(team)}" value="${val}" min="1" max="50" />
            </div>
            <div>
              <label for="oshi_${escapeHtml(team)}">推し指導者車（代表・指導者レース連動）</label>
              <select id="oshi_${escapeHtml(team)}" data-team-oshi="${escapeHtml(team)}">${oshiOpts}</select>
            </div>
          </div>
        `;
      }).join("");
    }

    function saveEntrantsAndLeaderOshi() {
      document.querySelectorAll("[data-team-entrant]").forEach(inp => {
        const team = inp.getAttribute("data-team-entrant");
        const num = Math.max(1, parseInt(inp.value || "1", 10) || 1);
        appState.entrants[team] = num;
      });
      if (!appState.teamLeaderOshi) appState.teamLeaderOshi = {};
      document.querySelectorAll("[data-team-oshi]").forEach(sel => {
        const team = sel.getAttribute("data-team-oshi");
        appState.teamLeaderOshi[team] = sel.value || "";
      });
      recomputeTeamLeaderBonusesFromMatches();
      saveLocalState();
      renderAll();
      pushToCloud();
      showToast("出走人数＆推し指導者車を保存しました");
    }

    function getLeaderMatchBonusForRank(matchName, rankNum) {
      const name = String(matchName || "");
      const isR1 = name.includes("第1レース") || name.includes("第1ラウンド");
      const isR2 = name.includes("第2レース") || name.includes("準決勝");
      const isFinal = name.includes("決勝");
      const rankPts = { 1: 5, 2: 3, 3: 2, 4: 1 };
      if (isR1) {
        return rankNum === 1 ? 5 : 0;
      }
      if (isR2 || isFinal) {
        return rankPts[rankNum] || 0;
      }
      return 0;
    }

    function recomputeTeamLeaderBonusesFromMatches() {
      const nextBonus = {};
      TEAMS_9.forEach(t => { nextBonus[t] = 0; });
      const oshiMap = appState.teamLeaderOshi || {};
      const matches = appState.leaderMatches || {};

      Object.entries(matches).forEach(([keyName, m]) => {
        if (!m || !Array.isArray(m.ranks)) return;
        const mName = m.matchName || keyName;
        m.ranks.forEach((carNo, idx) => {
          if (!carNo) return;
          const rankNum = idx + 1;
          const bPt = getLeaderMatchBonusForRank(mName, rankNum);
          if (!bPt) return;
          TEAMS_9.forEach(team => {
            if (oshiMap[team] === carNo) {
              nextBonus[team] = (nextBonus[team] || 0) + bPt;
            }
          });
        });
      });

      appState.teamLeaderBonus = nextBonus;
    }

    function selectDesignCategory(cat) {
      selectedDesignCategory = cat;
      document.querySelectorAll("#designCategoryFilterBar .div-chip").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-dcat") === cat);
      });
      renderDesignAwardsBoard();
    }

    function applyDesignBonusPreset() {
      const pre = document.getElementById("designBonusPreset");
      const inp = document.getElementById("designBonusPt");
      if (!pre || !inp) return;
      if (pre.value !== "custom") {
        inp.value = pre.value;
      }
    }

    function syncDesignBonusPreset() {
      const pre = document.getElementById("designBonusPreset");
      const inp = document.getElementById("designBonusPt");
      if (!pre || !inp) return;
      const val = String(inp.value);
      const matchingOpt = Array.from(pre.options).find(o => o.value === val);
      pre.value = matchingOpt ? matchingOpt.value : "custom";
    }

    function updateDesignAwardTitleDefault() {
      const tSel = document.getElementById("designTypeSelect");
      const dSel = document.getElementById("designDivisionSelect");
      const nameInp = document.getElementById("designAwardName");
      if (!tSel || !dSel || !nameInp) return;
      nameInp.placeholder = `例: ${dSel.value} ${tSel.value}賞（空欄で自動設定）`;
    }

    function handleDesignDivisionChange() {
      updateDesignAwardTitleDefault();
      renderDesignCarSelects();
    }

    function renderDesignCarSelects() {
      const divSel = document.getElementById("designDivisionSelect");
      const targetDiv = divSel ? divSel.value : "ビーバー";
      const divCars = appState.participants.filter(p => matchesDivision(p, targetDiv));

      for (let i = 1; i <= 5; i++) {
        const sel = document.getElementById(`designBulkCar${i}`);
        if (!sel) continue;
        const prev = sel.value;
        sel.innerHTML = `<option value="">-- 選択なし（${targetDiv}部門） --</option>`;
        divCars.forEach(p => {
          const opt = document.createElement("option");
          opt.value = p.carNo;
          opt.textContent = `[${p.carNo}] ${p.machine}（${p.name} / ${p.team}）`;
          sel.appendChild(opt);
        });
        if (prev && divCars.some(x => x.carNo === prev)) {
          sel.value = prev;
        }
      }
    }

    function registerDesignAwardBulk() {
      const awardType = document.getElementById("designTypeSelect")?.value || "COOL";
      const awardDiv = document.getElementById("designDivisionSelect")?.value || "ビーバー";
      const bonusPt = Math.max(0, parseInt(document.getElementById("designBonusPt")?.value || "5", 10) || 0);
      const customTitle = (document.getElementById("designAwardName")?.value || "").trim();
      const awardTitle = customTitle || `${awardDiv} ${awardType}賞`;

      const rows = [];
      const seenCars = new Set();
      for (let i = 1; i <= 5; i++) {
        const rNum = parseInt(document.getElementById(`designBulkRank${i}`)?.value || String(i), 10) || i;
        const carNo = document.getElementById(`designBulkCar${i}`)?.value || "";
        const votesRaw = document.getElementById(`designBulkVotes${i}`)?.value;
        const votes = votesRaw !== "" && votesRaw !== undefined ? Math.max(0, parseInt(votesRaw, 10) || 0) : null;
        if (!carNo) continue;
        if (seenCars.has(carNo)) {
          showToast("同じマシンが複数順位に選ばれています");
          return;
        }
        const p = appState.participants.find(x => x.carNo === carNo);
        if (!p) continue;
        if (!matchesDivision(p, awardDiv)) {
          showToast(`${awardDiv}部門のマシンを選択してください`);
          return;
        }
        seenCars.add(carNo);
        rows.push({ rank: rNum, carNo: p.carNo, name: p.name, machine: p.machine, team: p.team, division: awardDiv, votes });
      }

      if (rows.length === 0) {
        showToast("少なくとも1台マシンを選択してください");
        return;
      }

      rows.sort((a, b) => a.rank - b.rank);
      const minRank = Math.min(...rows.map(r => r.rank));

      rows.forEach(r => {
        const p = appState.participants.find(x => x.carNo === r.carNo);
        const isTopWinner = (r.rank === minRank && bonusPt > 0);
        r.bonusAwarded = isTopWinner ? bonusPt : 0;
        if (p && isTopWinner) {
          p.designPoints = (Number(p.designPoints) || 0) + bonusPt;
        }
      });

      if (!Array.isArray(appState.designEntries)) appState.designEntries = [];
      appState.designEntries = appState.designEntries.filter(
        d => !(d.division === awardDiv && d.awardType === awardType)
      );
      const entryObj = {
        id: Date.now() + Math.random(),
        time: new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
        awardType,
        division: awardDiv,
        awardTitle,
        bonusPt,
        placements: rows
      };
      appState.designEntries.unshift(entryObj);

      const summaryText = rows.map(r => {
        const voteStr = r.votes !== null ? `${r.votes}票` : "";
        const ptStr = r.bonusAwarded > 0 ? `（+${r.bonusAwarded}pt）` : "";
        return `${r.rank}位:${r.machine}（${r.name}）${voteStr ? `[${voteStr}]` : ""}${ptStr}`;
      }).join(" / ");

      appState.history.unshift({
        id: Date.now() + Math.random(),
        category: "DESIGN",
        raceId: `🎨 ${awardTitle}（1〜5位）`,
        time: entryObj.time,
        summary: summaryText,
        placements: rows.map(r => ({
          rank: r.rank,
          carNo: r.carNo,
          name: r.name,
          machine: r.machine,
          team: r.team,
          votes: r.votes,
          pts: r.bonusAwarded
        }))
      });

      for (let i = 1; i <= 5; i++) {
        const cEl = document.getElementById(`designBulkCar${i}`);
        const vEl = document.getElementById(`designBulkVotes${i}`);
        const rEl = document.getElementById(`designBulkRank${i}`);
        if (cEl) cEl.value = "";
        if (vEl) vEl.value = "";
        if (rEl) rEl.value = String(i);
      }

      const designAnnounceMin = document.getElementById("designAnnounceMinutes")?.value || 3;
      triggerAnnounceBanner(`🎨 ${awardTitle}（1〜5位）`, designAnnounceMin);
      renderAll();
      pushToCloud();
      showToast(`🎨 ${awardTitle}（${rows.length}台）を登録しました`);
    }

    function getDesignEntryFor(divName, awardType) {
      if (!Array.isArray(appState.designEntries)) return null;
      return appState.designEntries.find(d => d.division === divName && d.awardType === awardType) || null;
    }

    function handleDesignHeroPhotoError(imgEl) {
      if (!imgEl || !imgEl.parentNode) return;
      const box = document.createElement("div");
      box.className = "design-winner-prep";
      box.innerHTML = `${getPodiumMiniRaceCarSvgHtml()}<span class="design-winner-prep-cap">PHOTO COMING SOON</span>`;
      imgEl.parentNode.replaceChild(box, imgEl);
    }
    window.handleDesignHeroPhotoError = handleDesignHeroPhotoError;

    function renderDesignAwardsBoard() {
      const board = document.getElementById("designAwardsBoard");
      if (!board) return;
      board.innerHTML = `
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:14px;">
          <div style="background:linear-gradient(155deg,#0f172a 0%,#1e1b4b 100%); color:#f8fafc; border:2px solid #38bdf8; border-radius:18px; padding:16px;">
            <div style="font-size:0.78rem; font-weight:900; color:#7dd3fc; letter-spacing:0.06em; margin-bottom:4px;">🗳️ VOTING GUIDE</div>
            <h3 style="margin:0 0 8px; font-size:1.05rem; font-weight:900; color:#fef08a;">投票＆審査ルール</h3>
            <ul style="margin:0; padding-left:18px; font-size:0.86rem; line-height:1.7; color:#e2e8f0;">
              <li><strong>昼休み（12:00〜12:50）</strong>に展示コーナーで全マシンを鑑賞し、投票箱へ投票します。</li>
              <li><strong>COOL賞</strong>・<strong>CUTE賞</strong>それぞれ4部門（ビーバー／うさぎ／しか／くま）ごとに最優秀1台を表彰します。</li>
              <li>最優秀マシンには<strong>個人＆チームスコアに＋5pt</strong>（金色ビッグシール）が加算されます。</li>
            </ul>
          </div>
          <div style="background:linear-gradient(155deg,#1f102e 0%,#341136 100%); color:#fdf2f8; border:2px solid #f472b6; border-radius:18px; padding:16px;">
            <div style="font-size:0.78rem; font-weight:900; color:#f9a8d4; letter-spacing:0.06em; margin-bottom:4px;">🏆 ANNOUNCEMENT</div>
            <h3 style="margin:0 0 8px; font-size:1.05rem; font-weight:900; color:#fef08a;">発表は表彰式までシークレット！</h3>
            <p style="margin:0; font-size:0.86rem; line-height:1.7; color:#fce7f3;">
              デザイン賞の結果は、午後のレース終了後に行われる<strong>表彰式</strong>でサプライズ発表されます。<br>
              レースの速さだけでなく、こだわりのデザインやアイデアでチームの大逆転を狙おう！
            </p>
          </div>
        </div>
      `;
    }

    function registerLeaderRaceResult() {
      const matchName = document.getElementById("leaderMatchSelect")?.value || getDynamicLeaderMatchNames()[0];
      const memo = (document.getElementById("leaderMatchMemo")?.value || "").trim();
      const rIds = [
        document.getElementById("leaderRank1Select")?.value || "",
        document.getElementById("leaderRank2Select")?.value || "",
        document.getElementById("leaderRank3Select")?.value || "",
        document.getElementById("leaderRank4Select")?.value || ""
      ];
      const chosen = rIds.filter(Boolean);
      if (chosen.length === 0) {
        showToast("少なくとも1台の指導者マシンを選択してください");
        return;
      }
      if (new Set(chosen).size !== chosen.length) {
        showToast("同じ指導者マシンが複数の順位に選ばれています");
        return;
      }

      const leaderPool = Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS;
      const placements = [];
      rIds.forEach((carNo, idx) => {
        if (!carNo) return;
        const l = leaderPool.find(x => x.carNo === carNo);
        if (l) {
          placements.push({ rank: idx + 1, carNo: l.carNo, name: l.name, machine: l.machine, team: l.team });
        }
      });

      if (!appState.leaderMatches) appState.leaderMatches = {};
      appState.leaderMatches[matchName] = {
        matchName,
        memo,
        ranks: rIds,
        placements,
        time: new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })
      };

      recomputeTeamLeaderBonusesFromMatches();

      const summary = placements.map(pl => `${pl.rank}位:${pl.name}（${pl.machine}／${pl.team}）`).join(" / ");
      appState.history.unshift({
        id: Date.now() + Math.random(),
        category: "LEADER",
        raceId: `🧢 ${matchName}${memo ? `（${memo}）` : ""}`,
        time: new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
        summary,
        placements
      });

      ["leaderRank1Select", "leaderRank2Select", "leaderRank3Select", "leaderRank4Select"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });
      if (document.getElementById("leaderMatchMemo")) document.getElementById("leaderMatchMemo").value = "";

      renderAll();
      pushToCloud();
      showToast(`🧢 ${matchName} の結果を登録しました`);
    }


    function renderClickableTeam(teamName, compact = false) {
      const raw = String(teamName || "");
      const safeTeam = escapeHtml(raw);
      const safeAttr = safeTeam.replace(/'/g, "\'");
      const key = getLeaderClubKey(raw);
      const themeCls = key && key !== "default" ? `tlink-${key}` : "";
      const compCls = compact ? "tlink-compact" : "";
      return `<button type="button" class="team-name-link ${themeCls} ${compCls}" onclick="event.stopPropagation(); openTeamProfileModal('${safeAttr}');" title="${safeTeam}のチーム詳細プロフィールを表示">${safeTeam}</button>`;
    }

    function renderClubLabel(teamName, isDarkBg = false, extraStyle = "", extraClass = "") {
      const raw = String(teamName || "");
      const safeTeam = escapeHtml(raw);
      if (!isDarkBg && TEAMS_9.includes(raw)) {
        return renderClickableTeam(raw, true);
      }
      const colorStyle = getClubRichColorStyle(teamName, isDarkBg);
      const cls = ["club-name-nowrap", extraClass].filter(Boolean).join(" ");
      return `<span class="${cls}" style="${colorStyle}${extraStyle ? (extraStyle.endsWith(";") ? extraStyle : extraStyle + ";") : ""}">${safeTeam}</span>`;
    }

    function getClubRichColorStyle(teamName, isDarkBg = false) {
      const norm = String(teamName || "").replace(/[0-9]/g, s => String.fromCharCode(s.charCodeAt(0) + 0xFEE0));
      if (norm.includes("磯城１団")) {
        // 緑（基本色より濃厚なフォレストグリーン系）
        return isDarkBg
          ? "color:#4ade80; font-weight:800;"
          : "color:#15803d; font-weight:800;";
      }
      if (norm.includes("大和高田２団")) {
        // 深緑（基本色よりさらに深く濃厚なダークグリーン系）
        return isDarkBg
          ? "color:#34d399; font-weight:900;"
          : "color:#022c22; font-weight:900;";
      }
      if (norm.includes("生駒２団")) {
        // オレンジ（基本色より濃厚なディープオレンジ系）
        return isDarkBg
          ? "color:#fb923c; font-weight:800;"
          : "color:#c2410c; font-weight:800;";
      }
      if (norm.includes("橿原５団")) {
        // 黄緑（基本色より濃厚なライム/オリーブグリーン系）
        return isDarkBg
          ? "color:#bef264; font-weight:800;"
          : "color:#4d7c0f; font-weight:800;";
      }
      if (norm.includes("橿原１団")) {
        // 青（基本色より濃厚なロイヤル/ディープブルー系）
        return isDarkBg
          ? "color:#60a5fa; font-weight:800;"
          : "color:#1e40af; font-weight:800;";
      }
      if (norm.includes("奈良４団")) {
        // 濃赤〜赤
        return isDarkBg
          ? "color:#f87171; font-weight:800;"
          : "color:#b91c1c; font-weight:800;";
      }
      return isDarkBg ? "color:#e2e8f0;" : "color:#334155;";
    }

    function getLeaderClubKey(teamName) {
      const norm = String(teamName || "").replace(/[0-9]/g, s => String.fromCharCode(s.charCodeAt(0) + 0xFEE0));
      if (norm.includes("磯城１団")) return "shiki1";
      if (norm.includes("大和高田２団")) return "takada2";
      if (norm.includes("生駒２団")) return "ikoma2";
      if (norm.includes("橿原５団")) return "kashihara5";
      if (norm.includes("橿原１団")) return "kashihara1";
      if (norm.includes("奈良４団")) return "nara4";
      return "default";
    }

    function getLeaderClubBadgeHtml(teamName) {
      const key = getLeaderClubKey(teamName);
      const labelMap = {
        shiki1: "🌿 磯城1団",
        takada2: "🌲 大和高田2団",
        ikoma2: "🧡 生駒2団",
        kashihara5: "🍀 橿原5団",
        kashihara1: "💙 橿原1団",
        nara4: "❤️ 奈良4団",
        default: "🧢 指導者"
      };
      return `<span class="leader-club-badge c-${key}">${labelMap[key] || labelMap.default}</span>`;
    }

    function renderLeaderRaceBoard() {
      const matchesEl = document.getElementById("leaderMatchesBoard");
      const rosterEl = document.getElementById("leaderRosterTableBody");
      const leaders = Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS;

      if (matchesEl) {
        matchesEl.innerHTML = getDynamicLeaderMatchNames().map(mName => {
          const rec = appState.leaderMatches && appState.leaderMatches[mName];
          const isFinal = mName.includes("決勝");
          const topPlacement = (rec && Array.isArray(rec.placements) && rec.placements.length > 0) ? rec.placements[0] : null;
          const topClubKey = topPlacement ? getLeaderClubKey(topPlacement.team) : "default";
          const cardThemeCls = topClubKey !== "default" ? `ltheme-${topClubKey}` : "";

          if (!rec || !Array.isArray(rec.placements) || rec.placements.length === 0) {
            return `
              <div class="leader-match-card ${isFinal ? "final-match" : ""}">
                <div class="leader-match-head">
                  <span class="leader-match-title">${isFinal ? "🏆 " : "🏁 "}${escapeHtml(mName)}</span>
                  <span class="leader-club-badge c-default">出走待機中</span>
                </div>
                <div class="col-sub-info">結果入力待ち</div>
              </div>
            `;
          }

          const itemsHtml = rec.placements.map(pl => {
            const cKey = getLeaderClubKey(pl.team);
            const rowCls = cKey !== "default" ? `row-${cKey}` : "";
            const medal = pl.rank === 1 ? "🥇 " : (pl.rank === 2 ? "🥈 " : (pl.rank === 3 ? "🥉 " : ""));
            return `
              <div class="leader-placement-row ${rowCls} ${pl.rank === 1 ? "is-top1" : ""}">
                <div style="display:flex; align-items:center; flex-wrap:wrap; gap:5px; min-width:0;">
                  <span>${medal}${pl.rank}位：${escapeHtml(pl.name)}</span>
                  <span style="font-size:0.8rem; opacity:0.88;">（${escapeHtml(pl.machine)}）</span>
                </div>
                <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                  ${getLeaderClubBadgeHtml(pl.team)}
                </div>
              </div>
            `;
          }).join("");

          return `
            <div class="leader-match-card ${cardThemeCls} ${isFinal ? "final-match" : ""}">
              <div class="leader-match-head">
                <span class="leader-match-title">${isFinal ? "🏆 " : "🏁 "}${escapeHtml(mName)}</span>
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  ${topPlacement ? getLeaderClubBadgeHtml(topPlacement.team) : ""}
                  <span class="col-sub-info" style="font-weight:800; color:#334155;">${escapeHtml(rec.time || "")}</span>
                </div>
              </div>
              ${rec.memo ? `<div class="hint" style="margin-top:0; margin-bottom:7px; font-weight:800; color:#1e293b;">${escapeHtml(rec.memo)}</div>` : ""}
              ${itemsHtml}
            </div>
          `;
        }).join("");
      }

      if (rosterEl) {
        rosterEl.innerHTML = leaders.map(l => {
          const cKey = getLeaderClubKey(l.team);
          const trCls = cKey !== "default" ? `lroster-club-${cKey}` : "";
          const gCls = typeof getGenderClass === "function" ? getGenderClass(l.gender) : "";
          const rawName = String(l.name || "");
          const len = Array.from(rawName.trim()).length;
          const lenCls = len >= 7 ? "char-len-7plus" : (len === 6 ? "char-len-6" : (len === 5 ? "char-len-5" : `char-len-${Math.max(1, len)}`));
          const safeCar = escapeHtml(l.carNo);
          const safeName = escapeHtml(rawName);
          return `
            <tr class="${trCls}">
              <td class="col-name-first">
                <button type="button" class="scout-name-link ${gCls} ${lenCls}" onclick="openLeaderProfileModal('${safeCar}')" title="${safeName}さんのプロフィールを見る">
                  <span class="div-mini-icon">🧢</span><span class="scout-name-text">${safeName}</span>
                </button>
              </td>
              <td class="lroster-wm-cell">
                <span class="rank-row-wm rank-row-wm-mobile wm-${cKey}" aria-hidden="true"></span>
                <div class="lroster-machine-main">${escapeHtml(l.machine)}</div>
                <div class="lroster-mobile-sub">
                  <span class="lroster-carno-chip">${safeCar}</span>
                  <span class="lroster-club-sub">${escapeHtml(l.team)}</span>
                </div>
              </td>
              <td class="lroster-wm-cell">
                <span class="rank-row-wm rank-row-wm-desktop wm-${cKey}" aria-hidden="true"></span>
                <div class="lroster-meta-row">
                  <span class="lroster-carno-chip">${safeCar}</span>
                  <span class="lroster-club-sub">${escapeHtml(l.team)}</span>
                </div>
              </td>
            </tr>
          `;
        }).join("");
      }
    }

    function registerRaceResult() {
      const raceId = getComposedRaceId();
      const presetStr = (document.getElementById("pointPresetSelect")?.value || "4,3,2,1");
      const ptsArr = presetStr.split(",").map(n => parseInt(n.trim(), 10) || 0);
      const rankIds = [
        document.getElementById("rank1Select")?.value || "",
        document.getElementById("rank2Select")?.value || "",
        document.getElementById("rank3Select")?.value || "",
        document.getElementById("rank4Select")?.value || ""
      ];

      const chosen = rankIds.filter(Boolean);
      if (chosen.length === 0) {
        showToast("少なくとも1台の順位を選択してください");
        return;
      }
      if (new Set(chosen).size !== chosen.length) {
        showToast("同じマシンが複数の順位に選ばれています");
        return;
      }

      const placements = [];
      rankIds.forEach((carNo, idx) => {
        if (!carNo) return;
        const p = appState.participants.find(x => x.carNo === carNo);
        const pt = ptsArr[idx] || 0;
        if (p) {
          p.racePoints = (Number(p.racePoints ?? p.points ?? 0) || 0) + pt;
          placements.push({ rank: idx + 1, carNo: p.carNo, name: p.name, machine: p.machine, team: p.team, pts: pt });
        }
      });

      const summary = placements.map(pl => `${pl.rank}位:${pl.name}（${pl.machine} +${pl.pts}pt）`).join(" / ");
      appState.history.unshift({
        id: Date.now() + Math.random(),
        raceId,
        time: new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
        summary,
        placements
      });

      ["rank1Select", "rank2Select", "rank3Select", "rank4Select"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });

      const raceAnnounceMin = document.getElementById("raceAnnounceMinutes")?.value || 3;
      triggerAnnounceBanner(raceId, raceAnnounceMin);
      renderAll();
      pushToCloud();
      showToast(`${raceId} の結果を登録しました`);
    }

    function deleteHistoryItem(histId) {
      if (!Array.isArray(appState.history)) return;
      const targetIdx = appState.history.findIndex(h => String(h.id) === String(histId));
      if (targetIdx === -1) return;
      const item = appState.history[targetIdx];

      if (item.category === "DESIGN" && Array.isArray(item.placements)) {
        item.placements.forEach(pl => {
          if (pl.carNo && (pl.pts || 0) > 0) {
            const p = appState.participants.find(x => x.carNo === pl.carNo);
            if (p) p.designPoints = Math.max(0, (Number(p.designPoints) || 0) - Number(pl.pts));
          }
        });
        if (Array.isArray(appState.designEntries)) {
          appState.designEntries = appState.designEntries.filter(d => d.time !== item.time || !item.raceId.includes(d.awardTitle));
        }
      } else if (item.category === "LEADER") {
        if (appState.leaderMatches) {
          Object.keys(appState.leaderMatches).forEach(mKey => {
            if (item.raceId && item.raceId.includes(mKey)) {
              delete appState.leaderMatches[mKey];
            }
          });
        }
        recomputeTeamLeaderBonusesFromMatches();
      } else if (Array.isArray(item.placements)) {
        item.placements.forEach(pl => {
          if (pl.carNo && (pl.pts || 0) > 0) {
            const p = appState.participants.find(x => x.carNo === pl.carNo);
            if (p) p.racePoints = Math.max(0, (Number(p.racePoints ?? p.points ?? 0) || 0) - Number(pl.pts));
          }
        });
      }

      appState.history.splice(targetIdx, 1);
      saveLocalState();
      renderAll();
      pushToCloud();
      showToast("履歴を削除し、ポイントを元に戻しました");
    }


    // =========================================================================
    // 本番直前CSV読み込み・チーム自動同期・均等配分レース展開＆刺客入力システム
    // =========================================================================
    function syncTeamsFromParticipants() {
      const seen = [];
      (appState.participants || []).forEach(p => {
        const t = String(p.team || "").trim();
        if (t && !seen.includes(t)) seen.push(t);
      });
      if (seen.length > 0) {
        TEAMS_9 = seen;
        appState.teams = [...seen];
      }
    }

    function updateDynamicCountLabels() {
      const teamCount = Array.isArray(TEAMS_9) ? TEAMS_9.length : 0;
      const scoutCount = Array.isArray(appState.participants) ? appState.participants.length : 0;
      const leaderCount = Array.isArray(appState.leaders) ? appState.leaders.length : 0;
      const totalCars = scoutCount + leaderCount;

      document.querySelectorAll(".js-team-count-num").forEach(el => { el.textContent = String(teamCount); });
      document.querySelectorAll(".js-leader-count-num").forEach(el => { el.textContent = String(leaderCount); });
      document.querySelectorAll(".js-total-cars-num").forEach(el => { el.textContent = String(totalCars); });
    }

    function parseCsvRowsRobust(rawText) {
      const text = String(rawText || "").replace(/^\uFEFF/, "");
      const rows = [];
      let row = [];
      let field = "";
      let inQuotes = false;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const next = text[i + 1];
        if (inQuotes) {
          if (ch === '"' && next === '"') {
            field += '"';
            i++;
          } else if (ch === '"') {
            inQuotes = false;
          } else {
            field += ch;
          }
        } else {
          if (ch === '"') {
            inQuotes = true;
          } else if (ch === ',' || ch === '\t') {
            row.push(field.trim());
            field = "";
          } else if (ch === '\r' && next === '\n') {
            row.push(field.trim());
            rows.push(row);
            row = [];
            field = "";
            i++;
          } else if (ch === '\n' || ch === '\r') {
            row.push(field.trim());
            rows.push(row);
            row = [];
            field = "";
          } else {
            field += ch;
          }
        }
      }
      if (field.length > 0 || row.length > 0) {
        row.push(field.trim());
        rows.push(row);
      }
      return rows.filter(r => r.some(c => c !== ""));
    }

    function decodeCsvArrayBuffer(buffer) {
      try {
        const decUtf8 = new TextDecoder("utf-8", { fatal: true });
        return decUtf8.decode(buffer);
      } catch (_) {
        try {
          const decSjis = new TextDecoder("shift-jis");
          return decSjis.decode(buffer);
        } catch (__) {
          return new TextDecoder("utf-8").decode(buffer);
        }
      }
    }

    function handleRosterCsvFileUpload(event, replaceAll = true) {
      const input = event?.target;
      const file = input && input.files && input.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onerror = () => {
        showToast("CSVファイルの読み込みに失敗しました");
        if (input) input.value = "";
      };
      reader.onload = () => {
        try {
          const text = decodeCsvArrayBuffer(reader.result);
          const ta = document.getElementById("rosterInput");
          if (ta) ta.value = text;

          const shouldResetScores = Boolean(document.getElementById("adminCsvResetScoresCheck")?.checked);
          const result = applyCsvTextToRoster(text, replaceAll, shouldResetScores);
          const sumBox = document.getElementById("adminCsvUploadSummary");
          if (result && sumBox) {
            sumBox.style.display = "block";
            sumBox.innerHTML = `
              <div>✅ <strong>${escapeHtml(file.name)}</strong> を読み込みました：スカウト <strong>${result.scoutCount}台</strong>（${escapeHtml(result.divSummary)}）／ 指導者 <strong>${result.leaderCount}台</strong> ／ 全 <strong>${result.teamCount}チーム</strong></div>
              <div style="margin-top:4px; font-size:0.78rem; color:#1e3a8a;">📊 自動展開されたレース構成：${escapeHtml(result.blueprintSummary || "")}</div>
              <div style="margin-top:8px;">
                <button type="button" class="btn-primary" style="padding:7px 14px; font-size:0.8rem;" onclick="simulateVirtualTournamentFromCurrentRoster()">🎲 このCSV名簿で仮想レースをシミュレーションする</button>
              </div>
            `;
          }
        } catch (err) {
          console.error("CSV import error:", err);
          showToast(`CSV解析エラー: ${err && err.message ? err.message : "形式を確認してください"}`);
        } finally {
          if (input) input.value = "";
        }
      };
      reader.readAsArrayBuffer(file);
    }
    window.handleRosterCsvFileUpload = handleRosterCsvFileUpload;

    function applyCsvTextToRoster(rawText, replaceAll = false, resetScores = false) {
      const rows = parseCsvRowsRobust(rawText);
      const parsedScouts = [];
      const parsedLeaders = [];

      rows.forEach((cols, rowIdx) => {
        if (cols.length < 5) return;
        const [carNo, divCol, machine, team, name, genderCol, introCol, photoCol] = cols;
        // ヘッダー行スキップ
        if (rowIdx === 0 && (carNo.includes("カーナンバー") || divCol === "部門" || name === "参加者名")) return;
        if (!carNo || !machine || !name) return;
        const divClean = divCol || (carNo.startsWith("指導者") ? "指導者" : "");
        const resolvedPhoto = String(photoCol || getDefaultPhotoByCarNo(carNo)).trim();
        if (divClean === "指導者" || carNo.startsWith("指導者")) {
          parsedLeaders.push({
            carNo,
            division: "指導者",
            machine,
            team: team || TEAMS_9[0] || "未分類",
            name,
            gender: genderCol || "",
            intro: introCol || `${team || ""}の指導者「${name}」の愛車「${machine}」です！`,
            photo: resolvedPhoto,
            photoUrl: resolvedPhoto
          });
        } else {
          parsedScouts.push({
            carNo,
            division: divClean || getParticipantDivision({ carNo }),
            machine,
            team: team || TEAMS_9[0] || "未分類",
            name,
            gender: genderCol || "",
            intro: introCol || `${team || ""}の${name}です！マシン「${machine}」で全力で走ります！`,
            photo: resolvedPhoto,
            photoUrl: resolvedPhoto,
            racePoints: 0,
            designPoints: 0
          });
        }
      });

      if (parsedScouts.length === 0 && parsedLeaders.length === 0) {
        showToast("有効な名簿行が見つかりませんでした");
        return null;
      }

      if (parsedScouts.length > 0) {
        if (replaceAll) {
          appState.participants = parsedScouts;
        } else {
          const map = new Map(appState.participants.map(p => [p.carNo, p]));
          parsedScouts.forEach(np => {
            const ex = map.get(np.carNo);
            map.set(np.carNo, ex ? {
              ...ex,
              ...np,
              racePoints: resetScores ? 0 : (ex.racePoints ?? ex.points ?? 0),
              designPoints: resetScores ? 0 : (ex.designPoints ?? 0),
              photo: np.photo || ex.photo || "",
              photoUrl: np.photoUrl || ex.photoUrl || ""
            } : np);
          });
          appState.participants = Array.from(map.values());
        }
      }

      if (parsedLeaders.length > 0) {
        if (replaceAll) {
          appState.leaders = parsedLeaders;
        } else {
          const lMap = new Map((appState.leaders || []).map(l => [l.carNo, l]));
          parsedLeaders.forEach(nl => {
            const exL = lMap.get(nl.carNo);
            lMap.set(nl.carNo, exL ? {
              ...exL,
              ...nl,
              photo: nl.photo || exL.photo || "",
              photoUrl: nl.photoUrl || exL.photoUrl || ""
            } : nl);
          });
          appState.leaders = Array.from(lMap.values());
        }
      }

      // チーム一覧＆出走人数をCSV実数へ自動同期
      syncTeamsFromParticipants();
      const newEntrants = {};
      TEAMS_9.forEach(t => {
        const cnt = appState.participants.filter(p => p.team === t).length;
        newEntrants[t] = Math.max(1, cnt);
      });
      appState.entrants = newEntrants;

      if (resetScores) {
        appState.participants.forEach(p => { p.racePoints = 0; p.designPoints = 0; });
        appState.history = [];
        appState.designEntries = [];
        appState.leaderMatches = {};
        appState.teamLeaderOshi = {};
        const zeroBonus = {};
        TEAMS_9.forEach(t => { zeroBonus[t] = 0; });
        appState.teamLeaderBonus = zeroBonus;
        appState.racePlans = {};
        appState.leaderRacePlans = {};
      }

      // ビューの絞り込み・ページを初期状態へ戻し、CSVの新構成を即座に表示
      selectedDivision = "";
      rankingCurrentPage = 1;
      entriesSelectedDivision = "";
      entriesCurrentPage = 1;
      const firstActiveDiv = ["ビーバー", "うさぎ", "しか", "くま"].find(d => appState.participants.some(p => matchesDivision(p, d))) || "ビーバー";
      wizardSelectedDivision = firstActiveDiv;
      wizardSelectedStage = "R1";
      leaderWizardSelectedStage = (appState.leaders || []).length <= 4 ? "FINAL" : "R1";
      document.querySelectorAll("#divisionFilterBar .div-chip").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-div") === "");
      });
      document.querySelectorAll("#entriesDivisionFilterBar .div-chip").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-ediv") === "");
      });

      lastRemoteUpdatedAt = Math.max(Date.now(), lastRemoteUpdatedAt + 1);
      renderSelectOptions();
      saveLocalState();
      renderAll();
      pushToCloud();

      const divCounts = ["ビーバー", "うさぎ", "しか", "くま"].map(d => {
        const c = appState.participants.filter(p => matchesDivision(p, d)).length;
        return `${d}:${c}台`;
      }).join(" / ");
      const divBpParts = ["ビーバー", "うさぎ", "しか", "くま"].map(d => {
        const bp = buildDivisionRaceBlueprint(d);
        if (!bp || bp.scoutCount === 0) return `${d}:0台`;
        return `${d}(第1R:${bp.r1Sizes.length}試合${bp.totalShikaku > 0 ? `/刺客${bp.totalShikaku}` : ""})`;
      });
      const lbp = buildLeaderTournamentBlueprint();
      const blueprintSummary = `${divBpParts.join("・")} ／ 指導者:${lbp.formatText}`;
      showToast(`📂 CSV反映完了（スカウト${appState.participants.length}台・指導者${(appState.leaders || []).length}台・${TEAMS_9.length}チーム）`);
      return {
        scoutCount: appState.participants.length,
        leaderCount: (appState.leaders || []).length,
        teamCount: TEAMS_9.length,
        divSummary: divCounts,
        blueprintSummary
      };
    }

    // 均等配分ヒート計算（例：10台→[4,3,3]、13台→[4,3,3,3]、18台→[4,4,4,3,3]、19台→[4,4,4,4,3]、5台→[3,2]）
    function calcBalancedHeatSizes(totalCount) {
      const n = Math.max(0, Number(totalCount) || 0);
      if (n === 0) return [];
      if (n <= 4) return [n];
      const heatCount = Math.ceil(n / 4);
      const base = Math.floor(n / heatCount);
      const rem = n % heatCount;
      const sizes = [];
      for (let i = 0; i < heatCount; i++) {
        sizes.push(i < rem ? base + 1 : base);
      }
      return sizes;
    }

    function toFullWidthHeatNum(num) {
      return String(num).padStart(3, "0").replace(/[0-9]/g, s => String.fromCharCode(s.charCodeAt(0) + 0xFEE0));
    }

    function getLatestDivisionHistoryByPrefix(prefix) {
      const hist = Array.isArray(appState.history) ? appState.history : [];
      const latestMap = new Map();
      // appState.history は先頭が最新なので、最初に見つかった1件のみを採用
      hist.forEach(h => {
        if (!h || !h.raceId) return;
        const rId = String(h.raceId);
        if (!rId.startsWith(prefix)) return;
        if (!latestMap.has(rId)) {
          latestMap.set(rId, h);
        }
      });
      return Array.from(latestMap.values()).sort((a, b) =>
        String(a.raceId).localeCompare(String(b.raceId), "ja", { numeric: true })
      );
    }

    function getShortHeatLabel(raceId, divName) {
      const s = String(raceId || "").replace(divName, "");
      return s || String(raceId || "");
    }

    function getDivisionStageQualifierDetails(divName, stageCode) {
      // 第1レースからの厳密な進出振り分け（刺客も含めた実際の着順1・2位=チャンピオン戦、3・4位=チャレンジ戦。ただし刺客はどちらにも進出しない）
      const divScouts = (appState.participants || []).filter(p => matchesDivision(p, divName));
      const scoutSet = new Set(divScouts.map(p => p.carNo));
      const leaderSet = new Set((Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS).map(l => l.carNo));

      const isScoutPlacement = (pl) => {
        if (!pl || !pl.carNo) return false;
        if (pl.isShikaku) return false;
        if (leaderSet.has(pl.carNo)) return false;
        return scoutSet.has(pl.carNo);
      };

      const targetList = [];
      const otherList = [];
      const targetMap = new Map();
      const otherMap = new Map();
      let excludedShikakuCount = 0;
      let registeredHeatCount = 0;

      const pushTarget = (info) => {
        if (!info || !info.carNo || targetMap.has(info.carNo)) return;
        targetMap.set(info.carNo, info);
        targetList.push(info);
      };
      const pushOther = (info) => {
        if (!info || !info.carNo || otherMap.has(info.carNo) || targetMap.has(info.carNo)) return;
        otherMap.set(info.carNo, info);
        otherList.push(info);
      };

      if (stageCode === "CHAMP_R1" || stageCode === "CHAL_R1") {
        const latestHeats = getLatestDivisionHistoryByPrefix(`${divName}第1レース`);
        registeredHeatCount = latestHeats.length;

        latestHeats.forEach(h => {
          const pls = (Array.isArray(h.placements) ? h.placements : [])
            .slice()
            .sort((a, b) => (Number(a.rank) || 99) - (Number(b.rank) || 99));

          // 刺客も含めた実着順（pl.rank）をそのまま使用（繰上なし）。刺客は進出対象外。
          pls.forEach((pl, idx) => {
            if (!pl || !pl.carNo) return;
            if (!isScoutPlacement(pl)) {
              if (pl.isShikaku || leaderSet.has(pl.carNo)) {
                excludedShikakuCount++;
              }
              return;
            }
            const rawRank = Number(pl.rank) || (idx + 1);
            const info = {
              carNo: pl.carNo,
              sourceRaceId: h.raceId,
              shortHeat: getShortHeatLabel(h.raceId, divName),
              rawRank,
              scoutRank: rawRank,
              isShikakuAdjusted: false
            };
            if (stageCode === "CHAMP_R1") {
              if (rawRank === 1 || rawRank === 2) pushTarget(info);
              else if (rawRank === 3 || rawRank === 4) pushOther(info);
            } else {
              if (rawRank === 3 || rawRank === 4) pushTarget(info);
              else if (rawRank === 1 || rawRank === 2) pushOther(info);
            }
          });
        });
      } else if (stageCode === "CHAMP_R2" || stageCode === "CHAL_R2") {
        const prefix = stageCode === "CHAMP_R2"
          ? `${divName}チャンピオン戦第1ラウンド`
          : `${divName}チャレンジ戦第1ラウンド`;
        const latestHeats = getLatestDivisionHistoryByPrefix(prefix);
        registeredHeatCount = latestHeats.length;

        const rank1s = [];
        const rank2s = [];
        const others = [];

        latestHeats.forEach(h => {
          const pls = (Array.isArray(h.placements) ? h.placements : [])
            .slice()
            .sort((a, b) => (Number(a.rank) || 99) - (Number(b.rank) || 99));

          pls.forEach((pl, idx) => {
            if (!isScoutPlacement(pl)) return;
            const rawRank = Number(pl.rank) || (idx + 1);
            const info = {
              carNo: pl.carNo,
              sourceRaceId: h.raceId,
              shortHeat: getShortHeatLabel(h.raceId, divName),
              rawRank,
              scoutRank: rawRank,
              isShikakuAdjusted: false
            };
            if (rawRank === 1) rank1s.push(info);
            else if (rawRank === 2) rank2s.push(info);
            else others.push(info);
          });
        });

        // 第1ラウンドの各組1位のみが第2ラウンドへ進出（2台〜4台・刺客なし）
        rank1s.forEach(pushTarget);
        rank2s.forEach(pushOther);
        others.forEach(pushOther);
      }

      return {
        targetList,
        otherList,
        targetMap,
        otherMap,
        excludedShikakuCount,
        registeredHeatCount
      };
    }

    function getDivisionStageQualifiersFromHistory(divName, stageCode) {
      return getDivisionStageQualifierDetails(divName, stageCode).targetList.map(x => x.carNo);
    }

    function buildDivisionRaceBlueprint(divName) {
      if (divName === "総合") {
        return {
          divName: "総合",
          scoutCount: 4,
          stages: {
            GRAND: {
              key: "GRAND",
              label: "🏆 総合チャンピオン戦（各部門優勝4台・一発勝負）",
              pts: [6, 5, 4, 3],
              allowShikaku: false,
              heats: [{
                heatKey: "総合|GRAND|1",
                raceId: "総合チャンピオン戦",
                scoutSlots: 4,
                shikakuSlots: 0
              }]
            }
          }
        };
      }

      const divScouts = (appState.participants || []).filter(p => matchesDivision(p, divName));
      const n = divScouts.length;
      const r1Sizes = calcBalancedHeatSizes(n);
      const r1Heats = r1Sizes.map((sz, i) => ({
        heatKey: `${divName}|R1|${i + 1}`,
        raceId: `${divName}第1レース${toFullWidthHeatNum(i + 1)}`,
        scoutSlots: sz,
        shikakuSlots: Math.max(0, 4 - sz)
      }));

      // 第1レース全試合が登録済みの場合は実進出台数（刺客は進出なし）で枠を確定、未完了時は予定台数を使用
      const registeredR1Count = getLatestDivisionHistoryByPrefix(`${divName}第1レース`).length;
      const allR1Done = r1Heats.length > 0 && registeredR1Count >= r1Heats.length;

      // チャンピオン戦進出予定数（第1レース1・2位のスカウト）
      const estChampCount = r1Sizes.reduce((acc, sz) => acc + Math.min(2, sz), 0);
      const actualChampCount = getDivisionStageQualifiersFromHistory(divName, "CHAMP_R1").length;
      const champCountForHeats = allR1Done ? actualChampCount : Math.max(estChampCount, actualChampCount);
      const champR1Sizes = calcBalancedHeatSizes(champCountForHeats);
      const champR1Heats = champR1Sizes.map((sz, i) => ({
        heatKey: `${divName}|CHAMP_R1|${i + 1}`,
        raceId: `${divName}チャンピオン戦第1ラウンド${toFullWidthHeatNum(i + 1)}`,
        scoutSlots: sz,
        shikakuSlots: 0
      }));
      const needChampR2 = champR1Sizes.length > 1;
      const champR2Slots = Math.min(4, Math.max(2, champR1Sizes.length));
      const champR2Heats = needChampR2 ? [{
        heatKey: `${divName}|CHAMP_R2|1`,
        raceId: `${divName}チャンピオン戦第2ラウンド００１`,
        scoutSlots: champR2Slots,
        shikakuSlots: 0
      }] : [];

      // チャレンジ戦進出予定数（第1レース3・4位のスカウト）
      const estChalCount = r1Sizes.reduce((acc, sz) => acc + Math.max(0, sz - 2), 0);
      const actualChalCount = getDivisionStageQualifiersFromHistory(divName, "CHAL_R1").length;
      const chalCountForHeats = allR1Done ? actualChalCount : Math.max(estChalCount, actualChalCount);
      const chalR1Sizes = calcBalancedHeatSizes(chalCountForHeats);
      const chalR1Heats = chalR1Sizes.map((sz, i) => ({
        heatKey: `${divName}|CHAL_R1|${i + 1}`,
        raceId: `${divName}チャレンジ戦第1ラウンド${toFullWidthHeatNum(i + 1)}`,
        scoutSlots: sz,
        shikakuSlots: 0
      }));
      const needChalR2 = chalR1Sizes.length > 1;
      const chalR2Slots = Math.min(4, Math.max(2, chalR1Sizes.length));
      const chalR2Heats = needChalR2 ? [{
        heatKey: `${divName}|CHAL_R2|1`,
        raceId: `${divName}チャレンジ戦第2ラウンド００１`,
        scoutSlots: chalR2Slots,
        shikakuSlots: 0
      }] : [];

      const totalShikaku = r1Heats.reduce((acc, h) => acc + h.shikakuSlots, 0);

      const stages = {
        R1: {
          key: "R1",
          label: `① 第1レース（${r1Heats.length}試合・刺客計${totalShikaku}台）`,
          pts: [4, 3, 2, 1],
          allowShikaku: true,
          heats: r1Heats
        },
        CHAMP_R1: {
          key: "CHAMP_R1",
          label: needChampR2 ? `② チャンピオン戦 第1R（${champR1Heats.length}試合）` : `② チャンピオン戦（決勝・1試合）`,
          pts: [6, 5, 4, 3],
          allowShikaku: false,
          heats: champR1Heats
        }
      };
      if (needChampR2) {
        stages.CHAMP_R2 = {
          key: "CHAMP_R2",
          label: `👑 チャンピオン戦 第2R（決勝・${champR2Slots}台）`,
          pts: [6, 5, 4, 3],
          allowShikaku: false,
          heats: champR2Heats
        };
      }
      if (chalR1Heats.length > 0) {
        stages.CHAL_R1 = {
          key: "CHAL_R1",
          label: needChalR2 ? `③ チャレンジ戦 第1R（${chalR1Heats.length}試合）` : `③ チャレンジ戦（決勝・1試合）`,
          pts: [4, 3, 2, 1],
          allowShikaku: false,
          heats: chalR1Heats
        };
      }
      if (needChalR2) {
        stages.CHAL_R2 = {
          key: "CHAL_R2",
          label: `🛡️ チャレンジ戦 第2R（決勝・${chalR2Slots}台）`,
          pts: [4, 3, 2, 1],
          allowShikaku: false,
          heats: chalR2Heats
        };
      }

      return {
        divName,
        scoutCount: n,
        r1Sizes,
        totalShikaku,
        estChampCount: champCountForHeats,
        champR1Sizes,
        needChampR2,
        champR2Slots,
        estChalCount: chalCountForHeats,
        chalR1Sizes,
        needChalR2,
        chalR2Slots,
        stages
      };
    }

    let wizardSelectedDivision = "ビーバー";
    let wizardSelectedStage = "R1";

    function selectWizardDivision(divName) {
      wizardSelectedDivision = divName;
      wizardSelectedStage = (divName === "総合") ? "GRAND" : "R1";
      renderRaceWizard();
      renderLeaderRaceWizard();
    }
    window.selectWizardDivision = selectWizardDivision;

    function selectWizardStage(stageKey) {
      wizardSelectedStage = stageKey;
      renderRaceWizard();
    }
    window.selectWizardStage = selectWizardStage;

    function ensureHeatPlan(heatDef) {
      if (!appState.racePlans || typeof appState.racePlans !== "object") appState.racePlans = {};
      const existing = appState.racePlans[heatDef.heatKey];
      const totalLanes = heatDef.scoutSlots + heatDef.shikakuSlots;
      if (!existing || !Array.isArray(existing.lanes) || existing.lanes.length !== totalLanes) {
        appState.racePlans[heatDef.heatKey] = {
          lanes: Array(totalLanes).fill(""),
          ranks: ["", "", "", ""]
        };
      }
      if (!Array.isArray(appState.racePlans[heatDef.heatKey].ranks)) {
        appState.racePlans[heatDef.heatKey].ranks = ["", "", "", ""];
      }
      return appState.racePlans[heatDef.heatKey];
    }

    function updateHeatLaneSelect(heatKey, laneIdx, value) {
      if (!appState.racePlans || !appState.racePlans[heatKey]) return;
      appState.racePlans[heatKey].lanes[laneIdx] = value || "";
      saveLocalState();
      renderRaceWizard();
    }
    window.updateHeatLaneSelect = updateHeatLaneSelect;

    function updateHeatRankSelect(heatKey, rankIdx, value) {
      if (!appState.racePlans || !appState.racePlans[heatKey]) return;
      appState.racePlans[heatKey].ranks[rankIdx] = value || "";
      saveLocalState();
    }
    window.updateHeatRankSelect = updateHeatRankSelect;

    function rollSingleShikaku(heatKey, laneIdx) {
      const leaders = Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS;
      if (leaders.length === 0) {
        showToast("指導者マシンが登録されていません");
        return;
      }
      const plan = appState.racePlans && appState.racePlans[heatKey];
      if (!plan) return;
      const usedInHeat = new Set(plan.lanes.filter((v, i) => i !== laneIdx && v));
      const candidates = leaders.filter(l => !usedInHeat.has(l.carNo));
      const pool = candidates.length > 0 ? candidates : leaders;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      plan.lanes[laneIdx] = chosen.carNo;
      saveLocalState();
      renderRaceWizard();
      showToast(`🥷 刺客マシンに [${chosen.carNo}] ${chosen.machine}（${chosen.name}）を抽選しました`);
    }
    window.rollSingleShikaku = rollSingleShikaku;

    function shuffleArrayCopy(arr) {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }

    function autoDrawWizardStage(shikakuOnly = false) {
      const bp = buildDivisionRaceBlueprint(wizardSelectedDivision);
      const stage = bp.stages[wizardSelectedStage];
      if (!stage) return;
      const leaders = shuffleArrayCopy(Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS);
      let leaderCursor = 0;

      if (wizardSelectedStage === "R1") {
        const divScouts = shuffleArrayCopy((appState.participants || []).filter(p => matchesDivision(p, wizardSelectedDivision)));
        let scoutCursor = 0;
        stage.heats.forEach(h => {
          const plan = ensureHeatPlan(h);
          if (!shikakuOnly) {
            for (let i = 0; i < h.scoutSlots; i++) {
              plan.lanes[i] = divScouts[scoutCursor] ? divScouts[scoutCursor].carNo : "";
              scoutCursor++;
            }
          }
          for (let j = 0; j < h.shikakuSlots; j++) {
            const lIdx = h.scoutSlots + j;
            const chosenLeader = leaders.length > 0 ? leaders[leaderCursor % leaders.length] : null;
            plan.lanes[lIdx] = chosenLeader ? chosenLeader.carNo : "";
            leaderCursor++;
          }
        });
        saveLocalState();
        renderRaceWizard();
        pushToCloud();
        showToast(shikakuOnly ? `🥷 ${wizardSelectedDivision}部門の刺客マシンを再抽選しました` : `🎲 ${wizardSelectedDivision}部門の第1レース出走車＆刺客マシンを一括抽選しました`);
      } else if (wizardSelectedStage === "GRAND") {
        const h = stage.heats[0];
        const plan = ensureHeatPlan(h);
        const winners = ["ビーバー", "うさぎ", "しか", "くま"].map(div => {
          const divScouts = (appState.participants || []).filter(p => matchesDivision(p, div));
          const scoutSet = new Set(divScouts.map(p => p.carNo));
          const c2List = getLatestDivisionHistoryByPrefix(`${div}チャンピオン戦第2ラウンド`);
          if (c2List.length > 0 && Array.isArray(c2List[0].placements)) {
            const top = c2List[0].placements.find(pl => pl.rank === 1 && scoutSet.has(pl.carNo));
            if (top) return top.carNo;
          }
          const c1List = getLatestDivisionHistoryByPrefix(`${div}チャンピオン戦第1ラウンド`);
          if (c1List.length > 0 && Array.isArray(c1List[0].placements)) {
            const top = c1List[0].placements.find(pl => pl.rank === 1 && scoutSet.has(pl.carNo));
            if (top) return top.carNo;
          }
          const sorted = [...divScouts].sort((a, b) => getTotalPoints(b) - getTotalPoints(a));
          return sorted[0] ? sorted[0].carNo : "";
        });
        for (let i = 0; i < 4; i++) plan.lanes[i] = winners[i] || "";
        plan.ranks = ["", "", "", ""];
        saveLocalState();
        renderRaceWizard();
        showToast("🏆 各部門の代表マシンを総合チャンピオン戦へ自動セットしました");
      } else {
        const detail = getDivisionStageQualifierDetails(wizardSelectedDivision, wizardSelectedStage);
        const quals = shuffleArrayCopy(detail.targetList.map(x => x.carNo));
        if (quals.length === 0) {
          showToast("前ラウンドの登録結果がまだありません（手動でプルダウン選択も可能です）");
          return;
        }
        let cursor = 0;
        stage.heats.forEach(h => {
          const plan = ensureHeatPlan(h);
          for (let i = 0; i < h.scoutSlots; i++) {
            plan.lanes[i] = quals[cursor] || "";
            cursor++;
          }
          plan.ranks = ["", "", "", ""];
        });
        saveLocalState();
        renderRaceWizard();
        pushToCloud();
        const stageName = wizardSelectedStage.startsWith("CHAMP") ? "チャンピオン戦" : "チャレンジ戦";
        const shikakuMsg = detail.excludedShikakuCount > 0 ? `（刺客${detail.excludedShikakuCount}台は進出対象外）` : "";
        showToast(`✨ ${stageName}進出スカウト ${quals.length}台を自動セットしました${shikakuMsg}`);
      }
    }
    window.autoDrawWizardStage = autoDrawWizardStage;

    function clearWizardStagePlans() {
      const bp = buildDivisionRaceBlueprint(wizardSelectedDivision);
      const stage = bp.stages[wizardSelectedStage];
      if (!stage) return;
      stage.heats.forEach(h => {
        const plan = ensureHeatPlan(h);
        plan.lanes = plan.lanes.map(() => "");
        plan.ranks = ["", "", "", ""];
      });
      saveLocalState();
      renderRaceWizard();
      showToast("このステージの出走枠・着順入力をクリアしました");
    }
    window.clearWizardStagePlans = clearWizardStagePlans;

    function registerHeatRaceResult(heatKey) {
      const bp = buildDivisionRaceBlueprint(wizardSelectedDivision);
      const stage = bp.stages[wizardSelectedStage];
      if (!stage) return;
      const heatDef = stage.heats.find(h => h.heatKey === heatKey);
      if (!heatDef) return;
      const plan = ensureHeatPlan(heatDef);

      const rankIds = (plan.ranks || ["", "", "", ""]).slice(0, 4);
      const chosen = rankIds.filter(Boolean);
      if (chosen.length === 0) {
        showToast("少なくとも1台の着順を選択してください");
        return;
      }
      if (new Set(chosen).size !== chosen.length) {
        showToast("同じマシンが複数の順位に選ばれています");
        return;
      }

      // 同じ raceId が既に登録済みの場合は、旧結果の得点を差し引いて履歴を上書き（仮入力のやり直しでもズレない）
      if (Array.isArray(appState.history)) {
        const prevRecords = appState.history.filter(h => h && h.raceId === heatDef.raceId);
        if (prevRecords.length > 0) {
          prevRecords.forEach(oldRec => {
            if (Array.isArray(oldRec.placements)) {
              oldRec.placements.forEach(oldPl => {
                if (oldPl && !oldPl.isShikaku && oldPl.carNo && (oldPl.pts || 0) > 0) {
                  const pOld = appState.participants.find(x => x.carNo === oldPl.carNo);
                  if (pOld) {
                    pOld.racePoints = Math.max(0, (Number(pOld.racePoints ?? pOld.points ?? 0) || 0) - Number(oldPl.pts));
                  }
                }
              });
            }
          });
          appState.history = appState.history.filter(h => !(h && h.raceId === heatDef.raceId));
        }
      }

      const ptsArr = stage.pts || [4, 3, 2, 1];
      const leaderPool = Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS;
      const placements = [];

      rankIds.forEach((carNo, idx) => {
        if (!carNo) return;
        const p = appState.participants.find(x => x.carNo === carNo);
        if (p) {
          const pt = ptsArr[idx] || 0;
          p.racePoints = (Number(p.racePoints ?? p.points ?? 0) || 0) + pt;
          placements.push({ rank: idx + 1, carNo: p.carNo, name: p.name, machine: p.machine, team: p.team, pts: pt });
        } else {
          const l = leaderPool.find(x => x.carNo === carNo);
          if (l) {
            placements.push({ rank: idx + 1, carNo: l.carNo, name: `🥷刺客:${l.name}`, machine: l.machine, team: l.team, pts: 0, isShikaku: true });
          }
        }
      });

      if (placements.length === 0) {
        showToast("有効なマシンが見つかりませんでした");
        return;
      }

      const summary = placements.map(pl =>
        pl.isShikaku
          ? `${pl.rank}位:${pl.name}（${pl.machine} 刺客・0pt）`
          : `${pl.rank}位:${pl.name}（${pl.machine} +${pl.pts}pt）`
      ).join(" / ");

      appState.history.unshift({
        id: Date.now() + Math.random(),
        raceId: heatDef.raceId,
        time: new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
        summary,
        placements
      });

      const announceMin = document.getElementById("raceAnnounceMinutes")?.value || 3;
      triggerAnnounceBanner(heatDef.raceId, announceMin);
      saveLocalState();
      renderAll();
      pushToCloud();
      showToast(`🏁 ${heatDef.raceId} の結果を登録しました！`);
    }
    window.registerHeatRaceResult = registerHeatRaceResult;

    function renderRaceWizard() {
      const divBar = document.getElementById("wizardDivisionBar");
      const sumBox = document.getElementById("racePlanSummaryBox");
      const stageTabsEl = document.getElementById("wizardStageTabs");
      const toolbarEl = document.getElementById("wizardToolbar");
      const containerEl = document.getElementById("wizardHeatsContainer");
      if (!divBar || !sumBox || !stageTabsEl || !toolbarEl || !containerEl) return;

      const divEmojis = { "ビーバー": "🦫", "うさぎ": "🐰", "しか": "🦌", "くま": "🐻" };
      divBar.querySelectorAll(".div-chip").forEach(btn => {
        const d = btn.getAttribute("data-wdiv");
        btn.classList.toggle("active", d === wizardSelectedDivision);
        if (d !== "総合") {
          const cnt = (appState.participants || []).filter(p => matchesDivision(p, d)).length;
          btn.textContent = `${divEmojis[d] || "🚗"} ${d}（${cnt}台）`;
        }
      });

      const bp = buildDivisionRaceBlueprint(wizardSelectedDivision);
      const stageKeys = Object.keys(bp.stages);
      if (!bp.stages[wizardSelectedStage]) {
        wizardSelectedStage = stageKeys[0] || "R1";
      }
      const activeStage = bp.stages[wizardSelectedStage];

      // 展開サマリー描画
      if (wizardSelectedDivision === "総合") {
        sumBox.innerHTML = `
          <div><strong>🏆 総合チャンピオン戦</strong>：ビーバー・うさぎ・しか・くまの各部門優勝4台による一発勝負（1位:6pt / 2位:5pt / 3位:4pt / 4位:3pt・刺客なし）</div>
        `;
      } else {
        const r1Detail = bp.r1Sizes.length > 0
          ? bp.r1Sizes.map((sz, i) => `第${i + 1}試合:${sz}台${sz < 4 ? `+🥷刺客${4 - sz}` : ""}`).join(" ／ ")
          : "エントリーなし";
        const champDetail = bp.estChampCount === 0
          ? "対象なし"
          : (bp.needChampR2
            ? `進出予定 ${bp.estChampCount}台 → 第1R ${bp.champR1Sizes.length}試合（${bp.champR1Sizes.join("/")}台）→ 第2R 決勝（1位のみ進出・${bp.champR2Slots}台・刺客なし）`
            : `進出予定 ${bp.estChampCount}台 → 第1R 1試合で優勝決定（刺客なし）`);
        const chalDetail = bp.estChalCount === 0
          ? "対象なし"
          : (bp.needChalR2
            ? `進出予定 ${bp.estChalCount}台 → 第1R ${bp.chalR1Sizes.length}試合（${bp.chalR1Sizes.join("/")}台）→ 第2R 決勝（1位のみ進出・${bp.chalR2Slots}台・刺客なし）`
            : `進出予定 ${bp.estChalCount}台 → 第1R 1試合で優勝決定（刺客なし）`);
        sumBox.innerHTML = `
          <div><strong>${divEmojis[wizardSelectedDivision] || "🚗"} ${escapeHtml(wizardSelectedDivision)}部門 自動レース展開（登録 ${bp.scoutCount}台）</strong></div>
          <div class="race-plan-summary-grid">
            <div class="race-plan-stage-box st-r1">
              <div class="race-plan-stage-title">① 第1レース（全${bp.r1Sizes.length}試合・刺客計${bp.totalShikaku}台）</div>
              <div class="race-plan-stage-desc">${escapeHtml(r1Detail)}</div>
            </div>
            <div class="race-plan-stage-box st-champ">
              <div class="race-plan-stage-title">👑 チャンピオン戦（1・2位進出）</div>
              <div class="race-plan-stage-desc">${escapeHtml(champDetail)}</div>
            </div>
            <div class="race-plan-stage-box st-chal">
              <div class="race-plan-stage-title">🛡️ チャレンジ戦（3・4位進出）</div>
              <div class="race-plan-stage-desc">${escapeHtml(chalDetail)}</div>
            </div>
          </div>
        `;
      }

      // ステージ切替タブ描画
      stageTabsEl.innerHTML = stageKeys.map(sk => {
        const st = bp.stages[sk];
        const clsExtra = sk.startsWith("CHAMP") ? "st-champ" : sk.startsWith("CHAL") ? "st-chal" : sk === "GRAND" ? "st-grand" : "";
        return `<button type="button" class="race-stage-tab ${clsExtra} ${sk === wizardSelectedStage ? "active" : ""}" onclick="selectWizardStage('${sk}')">${escapeHtml(st.label)}</button>`;
      }).join("");

      const isQualStage = (wizardSelectedStage !== "R1" && wizardSelectedStage !== "GRAND");
      const qualDetail = isQualStage
        ? getDivisionStageQualifierDetails(wizardSelectedDivision, wizardSelectedStage)
        : { targetList: [], otherList: [], targetMap: new Map(), otherMap: new Map(), excludedShikakuCount: 0, registeredHeatCount: 0 };

      // ツールバーボタン＋進出者確認パネル
      if (wizardSelectedStage === "R1") {
        toolbarEl.innerHTML = `
          <button type="button" class="btn-primary" onclick="autoDrawWizardStage(false)">🎲 出走車＆刺客マシンを一括自動抽選</button>
          ${bp.totalShikaku > 0 ? `<button type="button" class="btn-secondary" onclick="autoDrawWizardStage(true)">🥷 刺客マシンのみ再抽選</button>` : ""}
          <button type="button" class="btn-secondary" onclick="clearWizardStagePlans()">🧹 このステージをクリア</button>
        `;
      } else if (wizardSelectedStage === "GRAND") {
        toolbarEl.innerHTML = `
          <button type="button" class="btn-primary" onclick="autoDrawWizardStage(false)">🏆 各部門優勝4台を自動セット</button>
          <button type="button" class="btn-secondary" onclick="clearWizardStagePlans()">🧹 クリア</button>
        `;
      } else {
        const isChampStage = wizardSelectedStage.startsWith("CHAMP");
        const stageIcon = isChampStage ? "👑" : "🛡️";
        const stageLabel = isChampStage ? "チャンピオン戦" : "チャレンジ戦";
        const rankRuleLabel = wizardSelectedStage.endsWith("R1")
          ? (isChampStage ? "第1レース 1・2位（刺客込み着順／刺客は進出なし）" : "第1レース 3・4位（刺客込み着順／刺客は進出なし）")
          : `${stageLabel} 第1R 1位のみ進出（刺客なし）`;

        const qualChipsHtml = qualDetail.targetList.length > 0
          ? qualDetail.targetList.map(info => {
              const p = (appState.participants || []).find(x => x.carNo === info.carNo);
              const pLabel = p ? `${p.name}（${p.machine}）` : info.carNo;
              const adjText = "";
              return `<span class="qualifier-chip ${isChampStage ? "champ" : "chal"}">${stageIcon}${info.scoutRank}位通過 ${escapeHtml(pLabel)} [${escapeHtml(info.shortHeat)}${adjText}]</span>`;
            }).join("")
          : `<span class="col-sub-info">まだ前ラウンドの結果が登録されていません。第1レースを登録するとここに進出スカウトが自動表示されます。</span>`;

        const shikakuBadge = qualDetail.excludedShikakuCount > 0
          ? `<span class="heat-comp-pill has-shikaku" style="margin-left:6px;">🥷 刺客${qualDetail.excludedShikakuCount}台（着順反映済・進出なし）</span>`
          : "";

        toolbarEl.innerHTML = `
          <div style="width:100%; display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
            <button type="button" class="btn-primary" onclick="autoDrawWizardStage(false)">✨ 前ラウンド結果から進出車を自動セット（${stageIcon} ${qualDetail.targetList.length}台）</button>
            <button type="button" class="btn-secondary" onclick="clearWizardStagePlans()">🧹 クリア</button>
          </div>
          <div class="qualifier-status-panel ${isChampStage ? "st-champ" : "st-chal"}" style="width:100%; margin-bottom:0;">
            <div>
              <strong>${stageIcon} ${stageLabel} 進出確定スカウト（${rankRuleLabel}：${qualDetail.targetList.length}台）</strong>${shikakuBadge}
            </div>
            <div class="qualifier-chip-list">${qualChipsHtml}</div>
          </div>
        `;
      }

      if (!activeStage || activeStage.heats.length === 0) {
        containerEl.innerHTML = `<div class="col-sub-info" style="padding:10px;">このステージに該当するレースはありません。</div>`;
        return;
      }

      // 対象スカウト一覧と指導者一覧
      const scoutPool = (wizardSelectedDivision === "総合"
        ? (appState.participants || [])
        : (appState.participants || []).filter(p => matchesDivision(p, wizardSelectedDivision))
      ).slice().sort((a, b) => String(a.carNo).localeCompare(String(b.carNo), "ja", { numeric: true }));

      const leaderPool = (Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS)
        .slice().sort((a, b) => String(a.carNo).localeCompare(String(b.carNo), "ja", { numeric: true }));

      const assignedInStage = new Map();
      activeStage.heats.forEach(h => {
        const pl = ensureHeatPlan(h);
        pl.lanes.forEach(cNo => {
          if (cNo) assignedInStage.set(cNo, (assignedInStage.get(cNo) || 0) + 1);
        });
      });

      const histSet = new Set((appState.history || []).map(h => String(h.raceId || "")));
      const ptsLabel = activeStage.pts.join("/");

      // チャンピオン戦・チャレンジ戦用の明確なグループ分けプルダウン生成関数
      const buildScoutLaneOptions = (selectedVal) => {
        if (!isQualStage) {
          return `<option value="">-- スカウトを選択 --</option>` + scoutPool.map(p => {
            const sel = p.carNo === selectedVal ? " selected" : "";
            const isOtherUsed = (assignedInStage.get(p.carNo) || 0) > (p.carNo === selectedVal ? 1 : 0);
            const usedMark = isOtherUsed ? "【他枠割当済】" : "";
            return `<option value="${escapeHtml(p.carNo)}"${sel}>${usedMark}[${escapeHtml(p.carNo)}] ${escapeHtml(p.machine)}（${escapeHtml(p.name)} / ${escapeHtml(p.team)}）</option>`;
          }).join("");
        }

        const isChampStage = wizardSelectedStage.startsWith("CHAMP");
        const isR1Target = wizardSelectedStage.endsWith("R1");
        const targetGroupLabel = isR1Target
          ? (isChampStage
            ? `👑 チャンピオン戦 進出確定（第1レース 1・2位／刺客は進出なし：${qualDetail.targetList.length}台）`
            : `🛡️ チャレンジ戦 進出確定（第1レース 3・4位／刺客は進出なし：${qualDetail.targetList.length}台）`)
          : `🏆 ${isChampStage ? "チャンピオン戦" : "チャレンジ戦"} 決勝進出確定（第1R上位：${qualDetail.targetList.length}台）`;

        const otherGroupLabel = isR1Target
          ? (isChampStage
            ? `🛡️ チャレンジ戦 該当（第1レース 3・4位：${qualDetail.otherList.length}台）`
            : `👑 チャンピオン戦 該当（第1レース 1・2位：${qualDetail.otherList.length}台）`)
          : `📋 第1R 敗退・その他（${qualDetail.otherList.length}台）`;

        let htmlOpts = `<option value="">-- スカウトを選択 --</option>`;

        if (qualDetail.targetList.length > 0) {
          htmlOpts += `<optgroup label="${escapeHtml(targetGroupLabel)}">`;
          qualDetail.targetList.forEach(info => {
            const p = scoutPool.find(x => x.carNo === info.carNo);
            if (!p) return;
            const sel = p.carNo === selectedVal ? " selected" : "";
            const isOtherUsed = (assignedInStage.get(p.carNo) || 0) > (p.carNo === selectedVal ? 1 : 0);
            const usedMark = isOtherUsed ? "【他枠割当済】" : "";
            const icon = isChampStage ? "👑" : "🛡️";
            const adj = "";
            htmlOpts += `<option value="${escapeHtml(p.carNo)}"${sel}>${icon}${info.scoutRank}位通過(${escapeHtml(info.shortHeat)}${adj}) ${usedMark}[${escapeHtml(p.carNo)}] ${escapeHtml(p.machine)}（${escapeHtml(p.name)}）</option>`;
          });
          htmlOpts += `</optgroup>`;
        }

        if (qualDetail.otherList.length > 0) {
          htmlOpts += `<optgroup label="${escapeHtml(otherGroupLabel)}">`;
          qualDetail.otherList.forEach(info => {
            const p = scoutPool.find(x => x.carNo === info.carNo);
            if (!p) return;
            const sel = p.carNo === selectedVal ? " selected" : "";
            const isOtherUsed = (assignedInStage.get(p.carNo) || 0) > (p.carNo === selectedVal ? 1 : 0);
            const usedMark = isOtherUsed ? "【他枠割当済】" : "";
            const icon = isChampStage ? "🛡️" : "👑";
            htmlOpts += `<option value="${escapeHtml(p.carNo)}"${sel}>${icon}${info.scoutRank}位(${escapeHtml(info.shortHeat)}) ${usedMark}[${escapeHtml(p.carNo)}] ${escapeHtml(p.machine)}（${escapeHtml(p.name)}）</option>`;
          });
          htmlOpts += `</optgroup>`;
        }

        const remainingScouts = scoutPool.filter(p => !qualDetail.targetMap.has(p.carNo) && !qualDetail.otherMap.has(p.carNo));
        if (remainingScouts.length > 0) {
          htmlOpts += `<optgroup label="📋 第1レース未登録・その他のスカウト（${remainingScouts.length}台）">`;
          remainingScouts.forEach(p => {
            const sel = p.carNo === selectedVal ? " selected" : "";
            const isOtherUsed = (assignedInStage.get(p.carNo) || 0) > (p.carNo === selectedVal ? 1 : 0);
            const usedMark = isOtherUsed ? "【他枠割当済】" : "";
            htmlOpts += `<option value="${escapeHtml(p.carNo)}"${sel}>${usedMark}[${escapeHtml(p.carNo)}] ${escapeHtml(p.machine)}（${escapeHtml(p.name)} / ${escapeHtml(p.team)}）</option>`;
          });
          htmlOpts += `</optgroup>`;
        }

        return htmlOpts;
      };

      const buildLaneStatusBadge = (selectedVal) => {
        if (!isQualStage || !selectedVal) return "";
        const isChampStage = wizardSelectedStage.startsWith("CHAMP");
        const tInfo = qualDetail.targetMap.get(selectedVal);
        if (tInfo) {
          const cls = isChampStage ? "ok-champ" : "ok-chal";
          const icon = isChampStage ? "👑" : "🛡️";
          return `<span class="lane-qual-badge ${cls}">${icon} ${tInfo.scoutRank}位通過（${escapeHtml(tInfo.shortHeat)}）</span>`;
        }
        const oInfo = qualDetail.otherMap.get(selectedVal);
        if (oInfo) {
          const otherName = isChampStage ? "チャレンジ戦該当" : "チャンピオン戦該当";
          return `<span class="lane-qual-badge warn">⚠️ ${otherName}（${oInfo.scoutRank}位）</span>`;
        }
        return `<span class="lane-qual-badge warn">未登録車</span>`;
      };

      containerEl.innerHTML = activeStage.heats.map(h => {
        const plan = ensureHeatPlan(h);
        const isDone = histSet.has(h.raceId);
        const compText = h.shikakuSlots > 0
          ? `スカウト${h.scoutSlots}台 ＋ 🥷刺客${h.shikakuSlots}台`
          : `スカウト${h.scoutSlots}台（刺客なし）`;

        const lanesHtml = plan.lanes.map((val, lIdx) => {
          const isShikakuLane = lIdx >= h.scoutSlots;
          if (isShikakuLane) {
            const opts = `<option value="">-- 刺客マシン（指導者）を選択 --</option>` + leaderPool.map(l => {
              const sel = l.carNo === val ? " selected" : "";
              return `<option value="${escapeHtml(l.carNo)}"${sel}>🥷 [${escapeHtml(l.carNo)}] ${escapeHtml(l.machine)}（${escapeHtml(l.name)} / ${escapeHtml(l.team)}）</option>`;
            }).join("");
            return `
              <div class="race-lane-box is-shikaku">
                <div class="race-lane-label-row">
                  <span class="race-lane-badge shikaku">レーン${lIdx + 1}：🥷 刺客マシン（指導者）</span>
                  <button type="button" class="shikaku-mini-roll-btn" onclick="rollSingleShikaku('${escapeHtml(h.heatKey)}', ${lIdx})">🎲 抽選</button>
                </div>
                <select onchange="updateHeatLaneSelect('${escapeHtml(h.heatKey)}', ${lIdx}, this.value)">${opts}</select>
              </div>
            `;
          } else {
            const opts = buildScoutLaneOptions(val);
            const qualBadge = buildLaneStatusBadge(val);
            return `
              <div class="race-lane-box">
                <div class="race-lane-label-row">
                  <span class="race-lane-badge scout">レーン${lIdx + 1}：🚗 スカウト</span>
                  ${qualBadge}
                </div>
                <select onchange="updateHeatLaneSelect('${escapeHtml(h.heatKey)}', ${lIdx}, this.value)">${opts}</select>
              </div>
            `;
          }
        }).join("");

        const laneCars = plan.lanes.filter(Boolean);
        const buildRankOpts = (selectedVal) => {
          let htmlOpts = `<option value="">-- 選択なし --</option>`;
          if (laneCars.length > 0) {
            htmlOpts += `<optgroup label="🏁 このレースの出走車（優先選択）">`;
            laneCars.forEach(cNo => {
              const p = scoutPool.find(x => x.carNo === cNo) || (appState.participants || []).find(x => x.carNo === cNo);
              if (p) {
                htmlOpts += `<option value="${escapeHtml(p.carNo)}"${p.carNo === selectedVal ? " selected" : ""}>🚗 [${escapeHtml(p.carNo)}] ${escapeHtml(p.machine)}（${escapeHtml(p.name)}）</option>`;
              } else {
                const l = leaderPool.find(x => x.carNo === cNo);
                if (l) {
                  htmlOpts += `<option value="${escapeHtml(l.carNo)}"${l.carNo === selectedVal ? " selected" : ""}>🥷 刺客 [${escapeHtml(l.carNo)}] ${escapeHtml(l.machine)}（${escapeHtml(l.name)}・0pt）</option>`;
                }
              }
            });
            htmlOpts += `</optgroup>`;
          }
          if (isQualStage && qualDetail.targetList.length > 0) {
            const extraQuals = qualDetail.targetList.filter(info => !laneCars.includes(info.carNo));
            if (extraQuals.length > 0) {
              const isChampStage = wizardSelectedStage.startsWith("CHAMP");
              htmlOpts += `<optgroup label="${isChampStage ? "👑 チャンピオン戦 進出確定車" : "🛡️ チャレンジ戦 進出確定車"}">`;
              extraQuals.forEach(info => {
                const p = scoutPool.find(x => x.carNo === info.carNo);
                if (!p) return;
                htmlOpts += `<option value="${escapeHtml(p.carNo)}"${p.carNo === selectedVal ? " selected" : ""}>${isChampStage ? "👑" : "🛡️"}${info.scoutRank}位通過 [${escapeHtml(p.carNo)}] ${escapeHtml(p.machine)}（${escapeHtml(p.name)}）</option>`;
              });
              htmlOpts += `</optgroup>`;
            }
          }
          htmlOpts += `<optgroup label="📋 部門の全スカウトから選択">`;
          scoutPool.forEach(p => {
            if (laneCars.includes(p.carNo)) return;
            htmlOpts += `<option value="${escapeHtml(p.carNo)}"${p.carNo === selectedVal ? " selected" : ""}>[${escapeHtml(p.carNo)}] ${escapeHtml(p.machine)}（${escapeHtml(p.name)}）</option>`;
          });
          htmlOpts += `</optgroup>`;
          if (h.shikakuSlots > 0) {
            htmlOpts += `<optgroup label="🥷 刺客マシン（指導者・0pt）">`;
            leaderPool.forEach(l => {
              if (laneCars.includes(l.carNo)) return;
              htmlOpts += `<option value="${escapeHtml(l.carNo)}"${l.carNo === selectedVal ? " selected" : ""}>🥷 [${escapeHtml(l.carNo)}] ${escapeHtml(l.machine)}（${escapeHtml(l.name)}・0pt）</option>`;
            });
            htmlOpts += `</optgroup>`;
          }
          return htmlOpts;
        };

        const rankCount = h.scoutSlots + h.shikakuSlots;
        const ranksHtml = Array.from({ length: rankCount }, (_, rIdx) => {
          const rVal = (plan.ranks && plan.ranks[rIdx]) || "";
          const ptVal = activeStage.pts[rIdx] || 0;
          const medal = rIdx === 0 ? "🥇 " : rIdx === 1 ? "🥈 " : rIdx === 2 ? "🥉 " : "4️⃣ ";
          return `
            <div>
              <label style="font-size:0.78rem; margin-bottom:3px;">${medal}${rIdx + 1}位（スカウト +${ptVal}pt）</label>
              <select onchange="updateHeatRankSelect('${escapeHtml(h.heatKey)}', ${rIdx}, this.value)">${buildRankOpts(rVal)}</select>
            </div>
          `;
        }).join("");

        return `
          <div class="race-heat-card ${isDone ? "is-done" : ""}">
            <div class="race-heat-head">
              <div class="race-heat-title">
                <span>🏁 ${escapeHtml(h.raceId)}</span>
                <span class="heat-comp-pill ${h.shikakuSlots > 0 ? "has-shikaku" : ""}">${escapeHtml(compText)}</span>
              </div>
              <span class="heat-status-pill ${isDone ? "done" : ""}">${isDone ? "✅ 登録済" : "⬜ 未登録"}</span>
            </div>

            <div class="race-heat-block-title">
              <span>① 出走レーン設定（くじ引き結果を入力 or 自動抽選）</span>
              <span class="col-sub-info">配点: ${ptsLabel}pt</span>
            </div>
            <div class="race-lanes-grid">${lanesHtml}</div>

            <div class="race-ranks-box">
              <div class="race-heat-block-title" style="margin-bottom:6px;">
                <span>② 着順結果入力（1位〜${rankCount}位）</span>
                ${h.shikakuSlots > 0 ? `<span class="col-sub-info" style="color:#92400e;">※刺客マシンは0ptで履歴記録</span>` : ""}
              </div>
              <div class="race-ranks-grid">${ranksHtml}</div>
            </div>

            <div class="race-heat-footer">
              <button type="button" class="btn-rose" style="width:auto; flex:1 1 220px; padding:10px 14px; font-size:0.9rem;" onclick="registerHeatRaceResult('${escapeHtml(h.heatKey)}')">
                🏁 ${escapeHtml(h.raceId)} の結果を登録する
              </button>
            </div>
          </div>
        `;
      }).join("");
    }
    window.renderRaceWizard = renderRaceWizard;


    // =========================================================================
    // 指導者トーナメント自動展開（17台以上3ラウンド制対応）＆入力ウィザード
    // =========================================================================
    function buildLeaderTournamentBlueprint() {
      const leaders = Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS;
      const n = leaders.length;
      const stages = {};

      if (n <= 4) {
        stages.FINAL = {
          key: "FINAL",
          label: `🏆 決勝戦（一発勝負・${Math.max(1, n)}台）`,
          bonusNote: "1位:+5 / 2位:+3 / 3位:+2 / 4位:+1pt",
          heats: [{
            heatKey: "LEADER|FINAL|1",
            matchName: "指導者 決勝戦（一発勝負）",
            memo: "指導者最優秀車決定戦",
            slots: Math.max(1, n)
          }]
        };
        return {
          leaderCount: n,
          roundCount: 1,
          formatText: `決勝戦（${n}台・一発勝負）`,
          r1Sizes: [],
          r2Sizes: [],
          finalSlots: Math.max(1, n),
          stages
        };
      }

      const r1Sizes = calcBalancedHeatSizes(n);
      const r1Heats = r1Sizes.map((sz, i) => ({
        heatKey: `LEADER|R1|${i + 1}`,
        matchName: `指導者 第1レース 第${i + 1}試合`,
        memo: `第1レース 第${i + 1}組（${sz}台）`,
        slots: sz
      }));

      // 5〜16台：2ラウンド制（第1レース → 決勝戦）
      if (n <= 16) {
        const finalSlots = Math.min(4, Math.max(2, r1Heats.length <= 2 ? r1Heats.length * 2 : r1Heats.length));
        stages.R1 = {
          key: "R1",
          label: `① 第1レース（${r1Heats.length}試合・1位突破 +5pt）`,
          bonusNote: "1位突破:+5pt",
          heats: r1Heats
        };
        stages.FINAL = {
          key: "FINAL",
          label: `🏆 決勝戦（一発勝負・${finalSlots}台・順位加点）`,
          bonusNote: "1位:+5 / 2位:+3 / 3位:+2 / 4位:+1pt",
          heats: [{
            heatKey: "LEADER|FINAL|1",
            matchName: "指導者 決勝戦（一発勝負）",
            memo: "第1レース突破者による決勝戦",
            slots: finalSlots
          }]
        };
        return {
          leaderCount: n,
          roundCount: 2,
          formatText: `第1レース${r1Heats.length}試合 → 決勝戦（2ラウンド制）`,
          r1Sizes,
          r2Sizes: [],
          finalSlots,
          stages
        };
      }

      // 17台以上：3ラウンド制（第1レース → 第2レース（準決勝） → 決勝戦）
      const r2EntrantCount = r1Heats.length; // 第1レース各組1位が第2レースへ進出
      const r2Sizes = calcBalancedHeatSizes(r2EntrantCount);
      const r2Heats = r2Sizes.map((sz, i) => ({
        heatKey: `LEADER|R2|${i + 1}`,
        matchName: `指導者 第2レース（準決勝） 第${i + 1}試合`,
        memo: `第1レース1位突破者 準決勝 第${i + 1}試合（${sz}台）`,
        slots: sz
      }));
      const finalSlots = Math.min(4, Math.max(2, r2Heats.length <= 2 ? r2Heats.length * 2 : r2Heats.length));

      stages.R1 = {
        key: "R1",
        label: `① 第1レース（${r1Heats.length}試合・1位突破 +5pt）`,
        bonusNote: "1位突破:+5pt",
        heats: r1Heats
      };
      stages.R2 = {
        key: "R2",
        label: `② 第2レース（準決勝・${r2Heats.length}試合・順位加点）`,
        bonusNote: "1位:+5 / 2位:+3 / 3位:+2 / 4位:+1pt",
        heats: r2Heats
      };
      stages.FINAL = {
        key: "FINAL",
        label: `🏆 決勝戦（一発勝負・${finalSlots}台・順位加点）`,
        bonusNote: "1位:+5 / 2位:+3 / 3位:+2 / 4位:+1pt",
        heats: [{
          heatKey: "LEADER|FINAL|1",
          matchName: "指導者 決勝戦（一発勝負）",
          memo: "第2レース（準決勝）上位による決勝戦",
          slots: finalSlots
        }]
      };

      return {
        leaderCount: n,
        roundCount: 3,
        formatText: `第1レース${r1Heats.length}試合 → 第2レース（準決勝）${r2Heats.length}試合 → 決勝戦（3ラウンド制）`,
        r1Sizes,
        r2Sizes,
        finalSlots,
        stages
      };
    }

    function getDynamicLeaderMatchNames() {
      const bp = buildLeaderTournamentBlueprint();
      const names = [];
      Object.values(bp.stages).forEach(st => {
        st.heats.forEach(h => names.push(h.matchName));
      });
      return names;
    }

    function syncLeaderMatchSelectOptions() {
      const bp = buildLeaderTournamentBlueprint();
      document.querySelectorAll(".js-leader-format-text").forEach(el => {
        el.textContent = bp.formatText;
      });
      const sel = document.getElementById("leaderMatchSelect");
      if (!sel) return;
      const cur = sel.value;
      const opts = [];
      Object.values(bp.stages).forEach(st => {
        st.heats.forEach(h => {
          const prefix = h.matchName.includes("決勝") ? "🏆 " : "";
          opts.push(`<option value="${escapeHtml(h.matchName)}">${prefix}${escapeHtml(h.matchName)}（${h.slots}台）</option>`);
        });
      });
      sel.innerHTML = opts.join("");
      if (cur && Array.from(sel.options).some(o => o.value === cur)) {
        sel.value = cur;
      }
    }

    let leaderWizardSelectedStage = "R1";

    function selectLeaderWizardStage(stageKey) {
      leaderWizardSelectedStage = stageKey;
      renderLeaderRaceWizard();
    }
    window.selectLeaderWizardStage = selectLeaderWizardStage;

    function buildLeaderRacePlansFromMatches(matchesObj) {
      const plans = {};
      const bp = buildLeaderTournamentBlueprint();
      const srcMatches = matchesObj && typeof matchesObj === "object" ? matchesObj : {};
      Object.values(bp.stages).forEach(st => {
        st.heats.forEach(h => {
          const rec = srcMatches[h.matchName];
          const initLanes = Array(h.slots).fill("");
          const initRanks = ["", "", "", ""];
          if (rec) {
            const rankCars = Array.isArray(rec.ranks)
              ? rec.ranks
              : (Array.isArray(rec.placements) ? rec.placements.map(pl => pl.carNo) : []);
            rankCars.forEach((cNo, i) => {
              if (i < h.slots) initLanes[i] = cNo || "";
              if (i < 4) initRanks[i] = cNo || "";
            });
          }
          plans[h.heatKey] = {
            lanes: initLanes,
            ranks: initRanks
          };
        });
      });
      return plans;
    }

    function ensureLeaderHeatPlan(heatDef) {
      if (!appState.leaderRacePlans || typeof appState.leaderRacePlans !== "object") {
        appState.leaderRacePlans = {};
      }
      const existing = appState.leaderRacePlans[heatDef.heatKey];
      if (!existing || !Array.isArray(existing.lanes) || existing.lanes.length !== heatDef.slots) {
        // 既に登録済みの結果があれば初期反映しておく
        const rec = appState.leaderMatches && appState.leaderMatches[heatDef.matchName];
        const initLanes = Array(heatDef.slots).fill("");
        const initRanks = ["", "", "", ""];
        if (rec && Array.isArray(rec.ranks)) {
          rec.ranks.forEach((cNo, i) => {
            if (i < heatDef.slots) initLanes[i] = cNo || "";
            if (i < 4) initRanks[i] = cNo || "";
          });
        }
        appState.leaderRacePlans[heatDef.heatKey] = {
          lanes: initLanes,
          ranks: initRanks
        };
      }
      if (!Array.isArray(appState.leaderRacePlans[heatDef.heatKey].ranks)) {
        appState.leaderRacePlans[heatDef.heatKey].ranks = ["", "", "", ""];
      }
      return appState.leaderRacePlans[heatDef.heatKey];
    }

    function updateLeaderHeatLaneSelect(heatKey, laneIdx, value) {
      if (!appState.leaderRacePlans || !appState.leaderRacePlans[heatKey]) return;
      appState.leaderRacePlans[heatKey].lanes[laneIdx] = value || "";
      saveLocalState();
      renderLeaderRaceWizard();
    }
    window.updateLeaderHeatLaneSelect = updateLeaderHeatLaneSelect;

    function updateLeaderHeatRankSelect(heatKey, rankIdx, value) {
      if (!appState.leaderRacePlans || !appState.leaderRacePlans[heatKey]) return;
      appState.leaderRacePlans[heatKey].ranks[rankIdx] = value || "";
      saveLocalState();
    }
    window.updateLeaderHeatRankSelect = updateLeaderHeatRankSelect;

    function getLeaderStageQualifiersFromMatches(stageKey) {
      const bp = buildLeaderTournamentBlueprint();
      const matches = appState.leaderMatches || {};
      const picked = [];
      const addUnique = (cNo) => { if (cNo && !picked.includes(cNo)) picked.push(cNo); };

      if (stageKey === "R2" && bp.stages.R1) {
        bp.stages.R1.heats.forEach(h => {
          const rec = matches[h.matchName];
          if (rec && Array.isArray(rec.ranks) && rec.ranks[0]) addUnique(rec.ranks[0]);
        });
      } else if (stageKey === "FINAL") {
        const prevStage = bp.stages.R2 || bp.stages.R1;
        if (prevStage) {
          const rank1s = [];
          const rank2s = [];
          prevStage.heats.forEach(h => {
            const rec = matches[h.matchName];
            if (!rec || !Array.isArray(rec.ranks)) return;
            if (rec.ranks[0] && !rank1s.includes(rec.ranks[0])) rank1s.push(rec.ranks[0]);
            if (rec.ranks[1] && !rank2s.includes(rec.ranks[1])) rank2s.push(rec.ranks[1]);
          });
          rank1s.forEach(addUnique);
          if (picked.length < 4 && prevStage.heats.length <= 2) {
            rank2s.forEach(cNo => { if (picked.length < 4) addUnique(cNo); });
          }
        }
      }
      return picked;
    }

    function autoDrawLeaderWizardStage() {
      const bp = buildLeaderTournamentBlueprint();
      const stage = bp.stages[leaderWizardSelectedStage];
      if (!stage) return;

      if (leaderWizardSelectedStage === "R1") {
        const leaders = shuffleArrayCopy(Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS);
        let cursor = 0;
        stage.heats.forEach(h => {
          const plan = ensureLeaderHeatPlan(h);
          for (let i = 0; i < h.slots; i++) {
            plan.lanes[i] = leaders[cursor] ? leaders[cursor].carNo : "";
            cursor++;
          }
        });
        saveLocalState();
        renderLeaderRaceWizard();
        pushToCloud();
        showToast(`🎲 指導者 第1レース（${stage.heats.length}試合）の出走枠を一括自動抽選しました`);
      } else {
        const quals = shuffleArrayCopy(getLeaderStageQualifiersFromMatches(leaderWizardSelectedStage));
        if (quals.length === 0) {
          showToast("前ラウンドの登録結果がまだありません（手動で選択も可能です）");
          return;
        }
        let cursor = 0;
        stage.heats.forEach(h => {
          const plan = ensureLeaderHeatPlan(h);
          for (let i = 0; i < h.slots; i++) {
            plan.lanes[i] = quals[cursor] || "";
            cursor++;
          }
        });
        saveLocalState();
        renderLeaderRaceWizard();
        pushToCloud();
        showToast(`✨ 前ラウンド結果から進出指導者（${quals.length}台）を自動セットしました`);
      }
    }
    window.autoDrawLeaderWizardStage = autoDrawLeaderWizardStage;

    function clearLeaderWizardStagePlans() {
      const bp = buildLeaderTournamentBlueprint();
      const stage = bp.stages[leaderWizardSelectedStage];
      if (!stage) return;
      stage.heats.forEach(h => {
        const plan = ensureLeaderHeatPlan(h);
        plan.lanes = plan.lanes.map(() => "");
        plan.ranks = ["", "", "", ""];
      });
      saveLocalState();
      renderLeaderRaceWizard();
      showToast("このステージの指導者出走枠・着順入力をクリアしました");
    }
    window.clearLeaderWizardStagePlans = clearLeaderWizardStagePlans;

    function registerLeaderHeatResult(heatKey) {
      const bp = buildLeaderTournamentBlueprint();
      const stage = bp.stages[leaderWizardSelectedStage];
      if (!stage) return;
      const heatDef = stage.heats.find(h => h.heatKey === heatKey);
      if (!heatDef) return;
      const plan = ensureLeaderHeatPlan(heatDef);

      const rIds = (plan.ranks || ["", "", "", ""]).slice(0, 4);
      const chosen = rIds.filter(Boolean);
      if (chosen.length === 0) {
        showToast("少なくとも1台の指導者マシンを選択してください");
        return;
      }
      if (new Set(chosen).size !== chosen.length) {
        showToast("同じ指導者マシンが複数の順位に選ばれています");
        return;
      }

      const leaderPool = Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS;
      const placements = [];
      rIds.forEach((carNo, idx) => {
        if (!carNo) return;
        const l = leaderPool.find(x => x.carNo === carNo);
        if (l) {
          placements.push({ rank: idx + 1, carNo: l.carNo, name: l.name, machine: l.machine, team: l.team });
        }
      });

      if (!appState.leaderMatches) appState.leaderMatches = {};
      appState.leaderMatches[heatDef.matchName] = {
        matchName: heatDef.matchName,
        memo: heatDef.memo || "",
        ranks: rIds,
        placements,
        time: new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })
      };

      recomputeTeamLeaderBonusesFromMatches();

      const summary = placements.map(pl => `${pl.rank}位:${pl.name}（${pl.machine}／${pl.team}）`).join(" / ");
      appState.history.unshift({
        id: Date.now() + Math.random(),
        category: "LEADER",
        raceId: `🧢 ${heatDef.matchName}${heatDef.memo ? `（${heatDef.memo}）` : ""}`,
        time: new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
        summary,
        placements
      });

      const announceMin = document.getElementById("leaderAnnounceMinutes")?.value || 3;
      triggerAnnounceBanner(heatDef.matchName, announceMin);
      saveLocalState();
      renderAll();
      pushToCloud();
      showToast(`🧢 ${heatDef.matchName} の結果を登録し、チームボーナスを更新しました！`);
    }
    window.registerLeaderHeatResult = registerLeaderHeatResult;

    function renderLeaderRaceWizard() {
      syncLeaderMatchSelectOptions();

      const sumBox = document.getElementById("leaderPlanSummaryBox");
      const stageTabsEl = document.getElementById("leaderWizardStageTabs");
      const toolbarEl = document.getElementById("leaderWizardToolbar");
      const containerEl = document.getElementById("leaderWizardHeatsContainer");
      if (!sumBox || !stageTabsEl || !toolbarEl || !containerEl) return;

      const bp = buildLeaderTournamentBlueprint();
      const stageKeys = Object.keys(bp.stages);
      if (!bp.stages[leaderWizardSelectedStage]) {
        leaderWizardSelectedStage = stageKeys[0] || "R1";
      }
      const activeStage = bp.stages[leaderWizardSelectedStage];

      // 構成サマリー
      const r1Desc = bp.r1Sizes.length > 0
        ? `全${bp.r1Sizes.length}試合（${bp.r1Sizes.join("/")}台）｜1位突破 +5pt`
        : "不要（4台以下）";
      const r2Desc = bp.r2Sizes.length > 0
        ? `全${bp.r2Sizes.length}試合（${bp.r2Sizes.join("/")}台）｜順位 +5/+3/+2/+1pt`
        : "不要（16台以下のため2ラウンド制）";
      const finalDesc = `決勝1試合（${bp.finalSlots}台・一発勝負）｜順位 +5/+3/+2/+1pt（全勝最大 +${bp.roundCount === 3 ? 15 : bp.roundCount === 2 ? 10 : 5}pt）`;

      sumBox.innerHTML = `
        <div><strong>🧢 指導者トーナメント自動構成（登録 ${bp.leaderCount}台 ／ ${bp.roundCount}ラウンド制）</strong></div>
        <div class="race-plan-summary-grid">
          <div class="race-plan-stage-box st-r1">
            <div class="race-plan-stage-title">① 第1レース（1回戦）</div>
            <div class="race-plan-stage-desc">${escapeHtml(r1Desc)}</div>
          </div>
          <div class="race-plan-stage-box st-champ">
            <div class="race-plan-stage-title">② 第2レース（準決勝）</div>
            <div class="race-plan-stage-desc">${escapeHtml(r2Desc)}</div>
          </div>
          <div class="race-plan-stage-box st-chal">
            <div class="race-plan-stage-title">🏆 決勝戦（最優秀車決定）</div>
            <div class="race-plan-stage-desc">${escapeHtml(finalDesc)}</div>
          </div>
        </div>
      `;

      // ステージタブ
      stageTabsEl.innerHTML = stageKeys.map(sk => {
        const st = bp.stages[sk];
        const clsExtra = sk === "R2" ? "st-champ" : sk === "FINAL" ? "st-grand" : "";
        return `<button type="button" class="race-stage-tab ${clsExtra} ${sk === leaderWizardSelectedStage ? "active" : ""}" onclick="selectLeaderWizardStage('${sk}')">${escapeHtml(st.label)}</button>`;
      }).join("");

      // ツールバー
      if (leaderWizardSelectedStage === "R1") {
        toolbarEl.innerHTML = `
          <button type="button" class="btn-primary" onclick="autoDrawLeaderWizardStage()">🎲 指導者出走枠を一括自動抽選</button>
          <button type="button" class="btn-secondary" onclick="clearLeaderWizardStagePlans()">🧹 このステージをクリア</button>
        `;
      } else {
        const quals = getLeaderStageQualifiersFromMatches(leaderWizardSelectedStage);
        const btnLabel = leaderWizardSelectedStage === "FINAL"
          ? `🏆 前ラウンド上位を決勝戦へ自動セット（候補 ${quals.length}台）`
          : `✨ 第1レース1位突破車を自動セット（候補 ${quals.length}台）`;
        toolbarEl.innerHTML = `
          <button type="button" class="btn-primary" onclick="autoDrawLeaderWizardStage()">${escapeHtml(btnLabel)}</button>
          <button type="button" class="btn-secondary" onclick="clearLeaderWizardStagePlans()">🧹 クリア</button>
        `;
      }

      const leaderPool = (Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS)
        .slice().sort((a, b) => String(a.carNo).localeCompare(String(b.carNo), "ja", { numeric: true }));

      const assignedInStage = new Map();
      activeStage.heats.forEach(h => {
        const pl = ensureLeaderHeatPlan(h);
        pl.lanes.forEach(cNo => {
          if (cNo) assignedInStage.set(cNo, (assignedInStage.get(cNo) || 0) + 1);
        });
      });

      const qualifierSet = leaderWizardSelectedStage !== "R1"
        ? new Set(getLeaderStageQualifiersFromMatches(leaderWizardSelectedStage))
        : new Set();

      containerEl.innerHTML = activeStage.heats.map(h => {
        const plan = ensureLeaderHeatPlan(h);
        const rec = appState.leaderMatches && appState.leaderMatches[h.matchName];
        const isDone = Boolean(rec && Array.isArray(rec.placements) && rec.placements.length > 0);

        const lanesHtml = plan.lanes.map((val, lIdx) => {
          const opts = `<option value="">-- 指導者マシンを選択 --</option>` + leaderPool.map(l => {
            const sel = l.carNo === val ? " selected" : "";
            const isOtherUsed = (assignedInStage.get(l.carNo) || 0) > (l.carNo === val ? 1 : 0);
            const qualMark = qualifierSet.has(l.carNo) ? "★進出 " : "";
            const usedMark = isOtherUsed ? "【他枠割当済】" : "";
            return `<option value="${escapeHtml(l.carNo)}"${sel}>${qualMark}${usedMark}[${escapeHtml(l.carNo)}] ${escapeHtml(l.machine)}（${escapeHtml(l.name)} / ${escapeHtml(l.team)}）</option>`;
          }).join("");
          return `
            <div class="race-lane-box">
              <div class="race-lane-label-row">
                <span class="race-lane-badge scout">レーン${lIdx + 1}：🧢 指導者</span>
              </div>
              <select onchange="updateLeaderHeatLaneSelect('${escapeHtml(h.heatKey)}', ${lIdx}, this.value)">${opts}</select>
            </div>
          `;
        }).join("");

        const laneCars = plan.lanes.filter(Boolean);
        const buildRankOpts = (selectedVal) => {
          let htmlOpts = `<option value="">-- 選択なし --</option>`;
          if (laneCars.length > 0) {
            htmlOpts += `<optgroup label="🧢 この試合の出走指導者（優先選択）">`;
            laneCars.forEach(cNo => {
              const l = leaderPool.find(x => x.carNo === cNo);
              if (l) {
                htmlOpts += `<option value="${escapeHtml(l.carNo)}"${l.carNo === selectedVal ? " selected" : ""}>🧢 [${escapeHtml(l.carNo)}] ${escapeHtml(l.machine)}（${escapeHtml(l.name)} / ${escapeHtml(l.team)}）</option>`;
              }
            });
            htmlOpts += `</optgroup>`;
          }
          htmlOpts += `<optgroup label="📋 全指導者マシンから選択">`;
          leaderPool.forEach(l => {
            if (laneCars.includes(l.carNo)) return;
            htmlOpts += `<option value="${escapeHtml(l.carNo)}"${l.carNo === selectedVal ? " selected" : ""}>[${escapeHtml(l.carNo)}] ${escapeHtml(l.machine)}（${escapeHtml(l.name)} / ${escapeHtml(l.team)}）</option>`;
          });
          htmlOpts += `</optgroup>`;
          return htmlOpts;
        };

        const ranksHtml = Array.from({ length: h.slots }, (_, rIdx) => {
          const rVal = (plan.ranks && plan.ranks[rIdx]) || "";
          const bPt = getLeaderMatchBonusForRank(h.matchName, rIdx + 1);
          const medal = rIdx === 0 ? "🥇 " : rIdx === 1 ? "🥈 " : rIdx === 2 ? "🥉 " : "4️⃣ ";
          const ptBadge = bPt > 0 ? `（推しボーナス +${bPt}pt）` : `（ボーナスなし）`;
          return `
            <div>
              <label style="font-size:0.78rem; margin-bottom:3px;">${medal}${rIdx + 1}位${ptBadge}</label>
              <select onchange="updateLeaderHeatRankSelect('${escapeHtml(h.heatKey)}', ${rIdx}, this.value)">${buildRankOpts(rVal)}</select>
            </div>
          `;
        }).join("");

        return `
          <div class="race-heat-card ${isDone ? "is-done" : ""}">
            <div class="race-heat-head">
              <div class="race-heat-title">
                <span>${h.matchName.includes("決勝") ? "🏆" : "🧢"} ${escapeHtml(h.matchName)}</span>
                <span class="heat-comp-pill">${h.slots}台出走</span>
              </div>
              <span class="heat-status-pill ${isDone ? "done" : ""}">${isDone ? "✅ 登録済" : "⬜ 未登録"}</span>
            </div>

            <div class="race-heat-block-title">
              <span>① 出走レーン設定</span>
              <span class="col-sub-info">ボーナス: ${escapeHtml(activeStage.bonusNote)}</span>
            </div>
            <div class="race-lanes-grid">${lanesHtml}</div>

            <div class="race-ranks-box">
              <div class="race-heat-block-title" style="margin-bottom:6px;">
                <span>② 着順結果入力（1位〜${h.slots}位）</span>
              </div>
              <div class="race-ranks-grid">${ranksHtml}</div>
            </div>

            <div class="race-heat-footer">
              <button type="button" class="btn-primary" style="width:auto; flex:1 1 220px; padding:10px 14px; font-size:0.9rem;" onclick="registerLeaderHeatResult('${escapeHtml(h.heatKey)}')">
                🧢 ${escapeHtml(h.matchName)} の結果を登録する
              </button>
            </div>
          </div>
        `;
      }).join("");
    }
    window.renderLeaderRaceWizard = renderLeaderRaceWizard;


    function importRoster(replaceAll) {
      const raw = (document.getElementById("rosterInput")?.value || "").trim();
      if (!raw) {
        showToast("名簿データを入力してください");
        return;
      }
      applyCsvTextToRoster(raw, replaceAll, false);
    }

    function getSortedParticipants() {
      return [...appState.participants].sort((a, b) => {
        const diff = getTotalPoints(b) - getTotalPoints(a);
        if (diff !== 0) return diff;
        return String(a.carNo).localeCompare(String(b.carNo), "ja", { numeric: true });
      });
    }

    function buildCompetitionRankMap(sortedList) {
      const map = new Map();
      let prevPt = null;
      let currentRank = 0;
      (Array.isArray(sortedList) ? sortedList : []).forEach((p, i) => {
        const pt = getTotalPoints(p);
        if (prevPt === null || pt !== prevPt) {
          currentRank = i + 1;
          prevPt = pt;
        }
        map.set(p.carNo, currentRank);
      });
      return map;
    }

    function getTeamStatsSorted() {
      const stats = TEAMS_9.map(team => {
        const members = appState.participants.filter(p => p.team === team);
        const raceSum = members.reduce((acc, p) => acc + (Number(p.racePoints ?? p.points ?? 0) || 0), 0);
        const designSum = members.reduce((acc, p) => acc + (Number(p.designPoints ?? 0) || 0), 0);
        const leaderBonus = Number((appState.teamLeaderBonus && appState.teamLeaderBonus[team]) ?? 0) || 0;
        const total = raceSum + designSum + leaderBonus;
        const ent = Math.max(1, Number(appState.entrants[team] ?? DEFAULT_ENTRANTS[team] ?? 1) || 1);
        const avg = total / ent;
        return { team, raceSum, designSum, leaderBonus, total, entrants: ent, avg };
      });
      return stats.sort((a, b) => b.avg - a.avg || b.total - a.total);
    }

    const DEFAULT_ANNOUNCE_BANNER_MIN = 3;

    function getAnnounceBannerDurationMs() {
      const min = Math.max(1, Number(appState.announceDurationMin || DEFAULT_ANNOUNCE_BANNER_MIN) || DEFAULT_ANNOUNCE_BANNER_MIN);
      return min * 60 * 1000;
    }

    function isAnnounceBannerActive() {
      const shownAt = Number(appState.announceShownAtMs || 0);
      if (!shownAt) return false;
      return (Date.now() - shownAt) < getAnnounceBannerDurationMs();
    }

    function triggerAnnounceBanner(labelText, durationMin) {
      // 大会アナウンスバー削除済みのため安全に何もしない
      appState.announceShownAtMs = 0;
      appState.announceLabel = "";
    }

    function getPodiumMiniRaceCarSvgHtml() {
      return `<svg viewBox="0 0 64 48" width="52" height="39" role="img" aria-hidden="true">
        <defs>
          <linearGradient id="podiumCarBodyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ec4899" />
            <stop offset="55%" stop-color="#8b5cf6" />
            <stop offset="100%" stop-color="#2563eb" />
          </linearGradient>
        </defs>
        <line x1="4" y1="9" x2="17" y2="9" stroke="#f59e0b" stroke-width="2.2" stroke-linecap="round" />
        <line x1="2" y1="15" x2="13" y2="15" stroke="#ec4899" stroke-width="2" stroke-linecap="round" />
        <path d="M12 29 L22 18 L43 17 L56 23 L58 31 L11 32 Z" fill="url(#podiumCarBodyGrad)" stroke="#1e1b4b" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M25 18 L31 12 L42 12 L46 18 Z" fill="#fef08a" stroke="#1e1b4b" stroke-width="1.6" stroke-linejoin="round" />
        <line x1="15" y1="26" x2="54" y2="25" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.9" />
        <line x1="6" y1="35" x2="60" y2="35" stroke="#c084fc" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="6 4" />
        <circle cx="20" cy="34" r="6.8" fill="#1e293b" stroke="#f8fafc" stroke-width="1.6" />
        <circle cx="20" cy="34" r="2.6" fill="#facc15" />
        <circle cx="48" cy="34" r="6.8" fill="#1e293b" stroke="#f8fafc" stroke-width="1.6" />
        <circle cx="48" cy="34" r="2.6" fill="#facc15" />
      </svg>`;
    }

    function handleMiniPhotoError(imgEl, prepClass) {
      if (!imgEl || !imgEl.parentNode) return;
      const span = document.createElement("span");
      span.className = prepClass || "rank-mini-prep";
      span.title = "マシン写真準備中";
      span.setAttribute("aria-label", "マシン写真準備中");
      span.innerHTML = getPodiumMiniRaceCarSvgHtml();
      imgEl.parentNode.replaceChild(span, imgEl);
    }
    window.handleMiniPhotoError = handleMiniPhotoError;

    function renderPodiumMiniPhotoHtml(person) {
      const rawPhoto = typeof getPhotoPath === "function" ? getPhotoPath(person) : (person?.photo || person?.photoUrl || "");
      const photoUrl = (typeof isValidMachinePhotoUrl === "function" && isValidMachinePhotoUrl(rawPhoto)) ? rawPhoto : "";
      const safeAlt = escapeHtml(person?.machine || person?.name || "マシン写真");
      if (!photoUrl) {
        return `<span class="podium-mini-prep" title="マシン写真準備中" aria-label="マシン写真準備中">${getPodiumMiniRaceCarSvgHtml()}</span>`;
      }
      return `<img class="podium-mini-photo" src="${escapeHtml(photoUrl)}" alt="${safeAlt}" loading="lazy" onerror="handleMiniPhotoError(this, 'podium-mini-prep')" />`;
    }

    function renderTableMiniPhotoBtnHtml(person, isLeader = false) {
      const rawPhoto = typeof getPhotoPath === "function" ? getPhotoPath(person) : (person?.photo || person?.photoUrl || "");
      const photoUrl = (typeof isValidMachinePhotoUrl === "function" && isValidMachinePhotoUrl(rawPhoto)) ? rawPhoto : "";
      const safeCar = escapeHtml(person?.carNo || "");
      const safeAlt = escapeHtml(person?.machine || person?.name || "マシン写真");
      const safeTitle = escapeHtml(`${person?.name || ""}さんのマシン「${person?.machine || ""}」詳細を見る`);
      const onClickFn = isLeader ? `openLeaderProfileModal('${safeCar}')` : `openScoutProfileModal('${safeCar}')`;
      const innerHtml = photoUrl
        ? `<img class="rank-mini-photo" src="${escapeHtml(photoUrl)}" alt="${safeAlt}" loading="lazy" onerror="handleMiniPhotoError(this, 'rank-mini-prep')" />`
        : `<span class="rank-mini-prep" title="マシン写真準備中" aria-label="マシン写真準備中">${getPodiumMiniRaceCarSvgHtml()}</span>`;
      return `<button type="button" class="rank-mini-photo-btn" onclick="${onClickFn}" title="${safeTitle}" aria-label="${safeTitle}">${innerHtml}</button>`;
    }

    function getClubLogoFileByTeam(teamName) {
      const key = typeof getLeaderClubKey === "function" ? getLeaderClubKey(teamName) : "default";
      const map = {
        shiki1: "2logo.png",
        kashihara1: "3logo.png",
        ikoma2: "4logo.png",
        kashihara5: "5logo.png",
        takada2: "6logo.png",
        nara4: "7logo.png"
      };
      return map[key] || "";
    }

    function handleTeamEmblemError(imgEl, clubKey) {
      if (!imgEl || !imgEl.parentNode) return;
      const span = document.createElement("span");
      span.className = `podium-team-emblem-fallback c-${clubKey || "default"}`;
      span.textContent = "🚩";
      imgEl.replaceWith(span);
    }
    window.handleTeamEmblemError = handleTeamEmblemError;

    function getDesignAwardArtworkSvgHtml() {
      return `<svg viewBox="0 0 220 132" class="fv-design-svg" role="img" aria-hidden="true">
        <defs>
          <linearGradient id="fvCoolBody" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#38bdf8" />
            <stop offset="55%" stop-color="#2563eb" />
            <stop offset="100%" stop-color="#1e1b4b" />
          </linearGradient>
          <linearGradient id="fvCuteBody" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fbcfe8" />
            <stop offset="50%" stop-color="#f472b6" />
            <stop offset="100%" stop-color="#db2777" />
          </linearGradient>
          <linearGradient id="fvSpotCyan" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.42" />
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
          </linearGradient>
          <linearGradient id="fvSpotPink" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#f472b6" stop-opacity="0.42" />
            <stop offset="100%" stop-color="#f472b6" stop-opacity="0" />
          </linearGradient>
        </defs>
        <!-- Spotlights -->
        <polygon points="48,0 12,118 112,118" fill="url(#fvSpotCyan)" />
        <polygon points="172,0 108,118 208,118" fill="url(#fvSpotPink)" />
        <!-- Stage Pedestal -->
        <ellipse cx="64" cy="112" rx="48" ry="10" fill="rgba(56,189,248,0.22)" stroke="#38bdf8" stroke-width="1.2" />
        <ellipse cx="156" cy="112" rx="48" ry="10" fill="rgba(244,114,182,0.24)" stroke="#f472b6" stroke-width="1.2" />
        <!-- COOL Racer (Left) -->
        <g transform="translate(18, 56)">
          <line x1="-8" y1="16" x2="10" y2="16" stroke="#7dd3fc" stroke-width="2.4" stroke-linecap="round" />
          <line x1="-4" y1="24" x2="8" y2="24" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" />
          <path d="M12 40 L26 22 L62 18 L86 28 L90 42 L10 43 Z" fill="url(#fvCoolBody)" stroke="#e0f2fe" stroke-width="1.8" stroke-linejoin="round" />
          <path d="M32 21 L42 12 L59 12 L66 19 Z" fill="#fef08a" stroke="#0f172a" stroke-width="1.4" />
          <polygon points="10,25 18,14 23,25" fill="#06b6d4" stroke="#e0f2fe" stroke-width="1.2" />
          <circle cx="29" cy="43" r="9" fill="#0f172a" stroke="#7dd3fc" stroke-width="2.2" />
          <circle cx="29" cy="43" r="3.5" fill="#38bdf8" />
          <circle cx="72" cy="43" r="9" fill="#0f172a" stroke="#7dd3fc" stroke-width="2.2" />
          <circle cx="72" cy="43" r="3.5" fill="#38bdf8" />
        </g>
        <!-- CUTE Racer (Right) -->
        <g transform="translate(110, 56)">
          <path d="M10 41 C12 22, 30 14, 52 14 C72 14, 86 22, 88 41 Z" fill="url(#fvCuteBody)" stroke="#fff1f2" stroke-width="1.8" />
          <path d="M30 22 C35 15, 53 15, 60 22 Z" fill="#fef9c3" stroke="#be185d" stroke-width="1.3" />
          <path d="M47 5 L50 11 L56 12 L51 16 L52 22 L47 19 L42 22 L43 16 L38 12 L44 11 Z" fill="#fde047" stroke="#b45309" stroke-width="1" transform="translate(2, -4) scale(0.75)" />
          <circle cx="28" cy="43" r="9" fill="#4c1d95" stroke="#fbcfe8" stroke-width="2.2" />
          <circle cx="28" cy="43" r="3.8" fill="#fef08a" />
          <circle cx="70" cy="43" r="9" fill="#4c1d95" stroke="#fbcfe8" stroke-width="2.2" />
          <circle cx="70" cy="43" r="3.8" fill="#fef08a" />
        </g>
        <!-- Sparkles & Crown -->
        <path d="M110 14 L114 24 L124 28 L114 32 L110 42 L106 32 L96 28 L106 24 Z" fill="#fef08a" />
        <circle cx="26" cy="24" r="2.6" fill="#7dd3fc" />
        <circle cx="194" cy="26" r="2.8" fill="#fbcfe8" />
        <circle cx="152" cy="18" r="2.2" fill="#fde047" />
        <text x="64" y="47" text-anchor="middle" fill="#7dd3fc" font-size="11" font-weight="900" letter-spacing="1.5">COOL</text>
        <text x="156" y="47" text-anchor="middle" fill="#fbcfe8" font-size="11" font-weight="900" letter-spacing="1.5">CUTE</text>
      </svg>`;
    }

    function getEntriesCoverArtworkSvgHtml() {
      return `<svg viewBox="0 0 220 120" class="fv-entries-svg" role="img" aria-hidden="true">
        <defs>
          <linearGradient id="fvGateGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#fde047" />
            <stop offset="50%" stop-color="#f97316" />
            <stop offset="100%" stop-color="#ec4899" />
          </linearGradient>
        </defs>
        <!-- Checkered Starting Banner -->
        <rect x="16" y="10" width="188" height="14" rx="5" fill="#0f172a" stroke="#fde047" stroke-width="1.6" />
        <g fill="#ffffff">
          <rect x="24" y="12" width="10" height="5" /><rect x="44" y="12" width="10" height="5" /><rect x="64" y="12" width="10" height="5" />
          <rect x="84" y="12" width="10" height="5" /><rect x="104" y="12" width="10" height="5" /><rect x="124" y="12" width="10" height="5" />
          <rect x="144" y="12" width="10" height="5" /><rect x="164" y="12" width="10" height="5" /><rect x="184" y="12" width="10" height="5" />
          <rect x="34" y="17" width="10" height="5" /><rect x="54" y="17" width="10" height="5" /><rect x="74" y="17" width="10" height="5" />
          <rect x="94" y="17" width="10" height="5" /><rect x="114" y="17" width="10" height="5" /><rect x="134" y="17" width="10" height="5" />
          <rect x="154" y="17" width="10" height="5" /><rect x="174" y="17" width="10" height="5" />
        </g>
        <!-- 4 Track Lanes -->
        <path d="M22 108 L46 32 L174 32 L198 108 Z" fill="rgba(15,23,42,0.42)" stroke="rgba(255,255,255,0.22)" stroke-width="1.2" />
        <line x1="78" y1="32" x2="66" y2="108" stroke="rgba(255,255,255,0.2)" stroke-dasharray="4 3" />
        <line x1="110" y1="32" x2="110" y2="108" stroke="rgba(255,255,255,0.2)" stroke-dasharray="4 3" />
        <line x1="142" y1="32" x2="154" y2="108" stroke="rgba(255,255,255,0.2)" stroke-dasharray="4 3" />
        <!-- 4 Mini Derby Cars -->
        <g transform="translate(36, 66)">
          <rect x="0" y="6" width="26" height="30" rx="8" fill="#38bdf8" stroke="#ffffff" stroke-width="1.6" />
          <rect x="5" y="12" width="16" height="10" rx="3" fill="#fef08a" />
          <circle cx="0" cy="14" r="3.5" fill="#0f172a" /><circle cx="26" cy="14" r="3.5" fill="#0f172a" />
          <circle cx="0" cy="30" r="3.5" fill="#0f172a" /><circle cx="26" cy="30" r="3.5" fill="#0f172a" />
        </g>
        <g transform="translate(76, 54)">
          <rect x="0" y="6" width="26" height="30" rx="8" fill="#f43f5e" stroke="#ffffff" stroke-width="1.6" />
          <rect x="5" y="12" width="16" height="10" rx="3" fill="#fef08a" />
          <circle cx="0" cy="14" r="3.5" fill="#0f172a" /><circle cx="26" cy="14" r="3.5" fill="#0f172a" />
          <circle cx="0" cy="30" r="3.5" fill="#0f172a" /><circle cx="26" cy="30" r="3.5" fill="#0f172a" />
        </g>
        <g transform="translate(118, 60)">
          <rect x="0" y="6" width="26" height="30" rx="8" fill="#22c55e" stroke="#ffffff" stroke-width="1.6" />
          <rect x="5" y="12" width="16" height="10" rx="3" fill="#fef08a" />
          <circle cx="0" cy="14" r="3.5" fill="#0f172a" /><circle cx="26" cy="14" r="3.5" fill="#0f172a" />
          <circle cx="0" cy="30" r="3.5" fill="#0f172a" /><circle cx="26" cy="30" r="3.5" fill="#0f172a" />
        </g>
        <g transform="translate(158, 68)">
          <rect x="0" y="6" width="26" height="30" rx="8" fill="#f59e0b" stroke="#ffffff" stroke-width="1.6" />
          <rect x="5" y="12" width="16" height="10" rx="3" fill="#fef9c3" />
          <circle cx="0" cy="14" r="3.5" fill="#0f172a" /><circle cx="26" cy="14" r="3.5" fill="#0f172a" />
          <circle cx="0" cy="30" r="3.5" fill="#0f172a" /><circle cx="26" cy="30" r="3.5" fill="#0f172a" />
        </g>
        <rect x="50" y="102" width="120" height="5" rx="2.5" fill="url(#fvGateGrad)" opacity="0.9" />
      </svg>`;
    }

    function getLeaderExhibitionArtworkSvgHtml() {
      return `<svg viewBox="0 0 210 120" class="fv-leader-svg" role="img" aria-hidden="true">
        <defs>
          <linearGradient id="fvBossBody" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fde047" />
            <stop offset="50%" stop-color="#f59e0b" />
            <stop offset="100%" stop-color="#dc2626" />
          </linearGradient>
          <linearGradient id="fvFlame" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#fde047" stop-opacity="0" />
            <stop offset="55%" stop-color="#f97316" stop-opacity="0.95" />
            <stop offset="100%" stop-color="#fef08a" />
          </linearGradient>
        </defs>
        <!-- Speed Flame Trails -->
        <path d="M6 72 L56 64 L52 78 Z" fill="url(#fvFlame)" />
        <path d="M14 84 L58 78 L54 88 Z" fill="url(#fvFlame)" opacity="0.85" />
        <!-- Crown above car -->
        <g transform="translate(88, 12)">
          <path d="M4 24 L0 6 L12 14 L20 2 L28 14 L40 6 L36 24 Z" fill="#fde047" stroke="#78350f" stroke-width="1.8" stroke-linejoin="round" />
          <circle cx="20" cy="16" r="2.6" fill="#dc2626" />
        </g>
        <!-- Turbo Leader Car -->
        <g transform="translate(44, 38)">
          <path d="M10 48 L30 22 L92 18 L138 32 L144 48 L8 50 Z" fill="url(#fvBossBody)" stroke="#fef9c3" stroke-width="2" stroke-linejoin="round" />
          <path d="M42 22 L56 10 L86 10 L96 20 Z" fill="#0f172a" stroke="#fde047" stroke-width="1.6" />
          <polygon points="8,30 18,12 28,28" fill="#10b981" stroke="#ecfdf5" stroke-width="1.4" />
          <path d="M52 34 L120 34" stroke="#fef9c3" stroke-width="3" stroke-linecap="round" opacity="0.8" />
          <circle cx="38" cy="52" r="13" fill="#0f172a" stroke="#fde047" stroke-width="2.6" />
          <circle cx="38" cy="52" r="5" fill="#f59e0b" />
          <circle cx="116" cy="52" r="13" fill="#0f172a" stroke="#fde047" stroke-width="2.6" />
          <circle cx="116" cy="52" r="5" fill="#f59e0b" />
        </g>
        <!-- Sparkles -->
        <path d="M28 24 L31 30 L37 33 L31 36 L28 42 L25 36 L19 33 L25 30 Z" fill="#4ade80" />
        <path d="M186 24 L189 30 L195 33 L189 36 L186 42 L183 36 L177 33 L183 30 Z" fill="#fde047" />
        <text x="108" y="112" text-anchor="middle" fill="#a7f3d0" font-size="10.5" font-weight="900" letter-spacing="2">LEADER GRAND PRIX</text>
      </svg>`;
    }

    function renderHeroClickablePersonPill(name, carNo, gender = "", isLeaderHint = false) {
      const safeName = escapeHtml(name || "");
      const safeCar = escapeHtml(carNo || "");
      const found = carNo && typeof findPersonByCarNo === "function" ? findPersonByCarNo(carNo) : null;
      const isLeader = isLeaderHint || !!(found && found.isLeader) || String(carNo || "").startsWith("指導者");
      const resolvedGender = gender || (found && found.person ? found.person.gender : getGenderByCarNo(carNo));
      const norm = normalizeGender(resolvedGender);
      const gCls = norm === "girl" ? "gender-girl" : (norm === "boy" ? "gender-boy" : "");
      const divName = isLeader ? "指導者" : getParticipantDivision({ carNo });
      const iconHtml = isLeader ? `<span class="div-mini-icon">🧢</span>` : renderDivisionIconHtml(divName);
      if (!carNo) {
        return `<span class="fv-person-pill ${gCls}">${iconHtml}<span>${safeName}</span></span>`;
      }
      const clickCall = isLeader
        ? `openLeaderProfileModal('${safeCar}')`
        : `openScoutProfileModal('${safeCar}')`;
      return `<button type="button" class="fv-person-pill is-clickable ${gCls}" onclick="${clickCall}" title="${safeName}のプロフィールを見る">${iconHtml}<span>${safeName}</span></button>`;
    }

    function renderHeroRankingTop3(headingEl, podium) {
      const sorted = getSortedParticipants();
      const medals = ["🥇", "🥈", "🥉"];
      const rankTags = ["1ST", "2ND", "3RD"];
      const rankWms = ["01", "02", "03"];

      if (headingEl) {
        headingEl.innerHTML = `
          <span>🏆 ただいまの上位優秀者（総合スコアTOP3）</span>
          <span class="podium-heading-sub">レースpt＋デザイン賞反映（全4部門・<span class="js-team-count-num">${TEAMS_9.length}</span>チーム）</span>
        `;
      }
      podium.className = "podium-grid fv-showcase-fade";
      podium.innerHTML = [0, 1, 2].map(idx => {
        const p = sorted[idx];
        if (!p) return "";
        const tot = getTotalPoints(p);
        return `
          <div class="podium-card rank-${idx + 1}" data-rank-wm="${rankWms[idx]}" style="position:relative; overflow:hidden; margin-left:0;">
            ${idx === 0 ? '<span class="podium-shimmer-line" aria-hidden="true" style="position:absolute; inset:0; pointer-events:none;"></span>' : ''}
            <div style="display:flex; align-items:center; gap:10px; min-width:0; flex:1 1 auto; position:relative; z-index:2;">
              <div class="podium-medal-wrap">
                <span class="podium-medal">${medals[idx]}</span>
                <span class="podium-rank-tag">${rankTags[idx]}</span>
              </div>
              ${renderPodiumMiniPhotoHtml(p)}
              <div style="min-width:0;">
                <div class="podium-name"><span class="podium-name-row">${renderClickableName(p.name, p.carNo, p.gender)}</span></div>
                <div class="podium-meta"><span style="white-space:nowrap;">${escapeHtml(p.machine)}</span> <span style="color:#94a3b8;">／</span> ${renderClubLabel(p.team, false)}</div>
              </div>
            </div>
            <div class="podium-score"><span>${tot}</span><span class="podium-score-unit">pt</span></div>
          </div>
        `;
      }).join("");
    }

    function getTeamBattleIllustrationSvg() {
      return `
        <svg class="px-svg fv-tb-svg" viewBox="0 0 220 112" shape-rendering="crispEdges" aria-hidden="true">
          <!-- スタジアム背景＆ライト -->
          <rect x="0" y="0" width="220" height="84" fill="#0b132b"/>
          <rect x="0" y="64" width="220" height="20" fill="#132247"/>
          <rect x="0" y="84" width="220" height="28" fill="#1e293b"/>
          <rect x="0" y="84" width="220" height="2" fill="#38bdf8"/>
          <rect x="10" y="96" width="24" height="2" fill="#475569"/>
          <rect x="52" y="96" width="24" height="2" fill="#475569"/>
          <rect x="94" y="96" width="24" height="2" fill="#475569"/>
          <rect x="136" y="96" width="24" height="2" fill="#475569"/>
          <rect x="178" y="96" width="24" height="2" fill="#475569"/>

          <!-- キラキラ星＆紙吹雪 -->
          <g class="px-leader-spark-anim">
            <rect x="18" y="10" width="2" height="6" fill="#fef08a"/><rect x="16" y="12" width="6" height="2" fill="#fef08a"/>
            <rect x="196" y="12" width="2" height="6" fill="#38bdf8"/><rect x="194" y="14" width="6" height="2" fill="#38bdf8"/>
            <rect x="56" y="14" width="3" height="3" fill="#f472b6"/>
            <rect x="162" y="16" width="3" height="3" fill="#4ade80"/>
            <rect x="82" y="8" width="3" height="3" fill="#fb923c"/>
            <rect x="136" y="10" width="3" height="3" fill="#fde047"/>
          </g>

          <!-- 中央の優勝トロフィー＆光輪 -->
          <g class="tb-trophy-anim">
            <rect x="94" y="12" width="32" height="4" fill="#fef08a" opacity="0.25"/>
            <rect x="98" y="16" width="24" height="18" fill="#f59e0b"/>
            <rect x="100" y="14" width="20" height="4" fill="#fef08a"/>
            <rect x="102" y="18" width="6" height="10" fill="#fde047"/>
            <!-- トロフィー持ち手 -->
            <rect x="93" y="18" width="5" height="10" fill="#fbbf24"/>
            <rect x="95" y="20" width="3" height="6" fill="#0b132b"/>
            <rect x="122" y="18" width="5" height="10" fill="#fbbf24"/>
            <rect x="122" y="20" width="3" height="6" fill="#0b132b"/>
            <!-- 脚・台座 -->
            <rect x="106" y="34" width="8" height="7" fill="#d97706"/>
            <rect x="102" y="41" width="16" height="4" fill="#f59e0b"/>
            <rect x="98" y="45" width="24" height="6" fill="#78350f"/>
            <rect x="104" y="47" width="12" height="2" fill="#fef08a"/>
          </g>

          <!-- 左右のチームフラッグ（はためく演出） -->
          <g class="tb-flag-anim">
            <rect x="64" y="22" width="2" height="32" fill="#e2e8f0"/>
            <rect x="66" y="22" width="18" height="11" fill="#10b981"/>
            <rect x="68" y="25" width="10" height="4" fill="#fef08a"/>
            <rect x="154" y="22" width="2" height="32" fill="#e2e8f0"/>
            <rect x="136" y="22" width="18" height="11" fill="#f43f5e"/>
            <rect x="140" y="25" width="10" height="4" fill="#fef08a"/>
          </g>

          <!-- 力を合わせて応援・団結する4人のチームメンバー（ピクセル調） -->
          <!-- メンバー1（緑・ビーバー） -->
          <g class="tb-scout-1">
            <rect x="26" y="44" width="12" height="11" fill="#0f172a"/>
            <rect x="27" y="45" width="10" height="9" fill="#fed7aa"/>
            <rect x="27" y="44" width="10" height="3" fill="#10b981"/>
            <rect x="29" y="49" width="2" height="2" fill="#0f172a"/>
            <rect x="33" y="49" width="2" height="2" fill="#0f172a"/>
            <rect x="26" y="55" width="12" height="12" fill="#10b981"/>
            <rect x="29" y="55" width="6" height="3" fill="#fef08a"/>
            <rect x="23" y="50" width="3" height="8" fill="#fed7aa"/>
            <rect x="38" y="52" width="3" height="8" fill="#fed7aa"/>
            <rect x="27" y="67" width="4" height="7" fill="#1e293b"/>
            <rect x="33" y="67" width="4" height="7" fill="#1e293b"/>
          </g>

          <!-- メンバー2（ピンク・うさぎ） -->
          <g class="tb-scout-2">
            <rect x="52" y="48" width="12" height="11" fill="#0f172a"/>
            <rect x="53" y="49" width="10" height="9" fill="#fed7aa"/>
            <rect x="53" y="48" width="10" height="3" fill="#7c2d12"/>
            <rect x="55" y="53" width="2" height="2" fill="#0f172a"/>
            <rect x="59" y="53" width="2" height="2" fill="#0f172a"/>
            <rect x="52" y="59" width="12" height="12" fill="#ec4899"/>
            <rect x="55" y="59" width="6" height="3" fill="#ffffff"/>
            <rect x="49" y="55" width="3" height="7" fill="#fed7aa"/>
            <rect x="64" y="53" width="3" height="8" fill="#fed7aa"/>
            <rect x="53" y="71" width="4" height="6" fill="#1e293b"/>
            <rect x="59" y="71" width="4" height="6" fill="#1e293b"/>
          </g>

          <!-- メンバー3（ブルー・しか） -->
          <g class="tb-scout-3">
            <rect x="156" y="48" width="12" height="11" fill="#0f172a"/>
            <rect x="157" y="49" width="10" height="9" fill="#fed7aa"/>
            <rect x="157" y="48" width="10" height="3" fill="#2563eb"/>
            <rect x="159" y="53" width="2" height="2" fill="#0f172a"/>
            <rect x="163" y="53" width="2" height="2" fill="#0f172a"/>
            <rect x="156" y="59" width="12" height="12" fill="#2563eb"/>
            <rect x="159" y="59" width="6" height="3" fill="#fde047"/>
            <rect x="153" y="53" width="3" height="8" fill="#fed7aa"/>
            <rect x="168" y="55" width="3" height="7" fill="#fed7aa"/>
            <rect x="157" y="71" width="4" height="6" fill="#1e293b"/>
            <rect x="163" y="71" width="4" height="6" fill="#1e293b"/>
          </g>

          <!-- メンバー4（オレンジ・くま/指導者） -->
          <g class="tb-scout-4">
            <rect x="182" y="44" width="12" height="11" fill="#0f172a"/>
            <rect x="183" y="45" width="10" height="9" fill="#fed7aa"/>
            <rect x="180" y="43" width="16" height="3" fill="#92400e"/>
            <rect x="185" y="49" width="2" height="2" fill="#0f172a"/>
            <rect x="189" y="49" width="2" height="2" fill="#0f172a"/>
            <rect x="182" y="55" width="12" height="12" fill="#f97316"/>
            <rect x="185" y="55" width="6" height="3" fill="#fef08a"/>
            <rect x="179" y="52" width="3" height="8" fill="#fed7aa"/>
            <rect x="194" y="50" width="3" height="8" fill="#fed7aa"/>
            <rect x="183" y="67" width="4" height="7" fill="#1e293b"/>
            <rect x="189" y="67" width="4" height="7" fill="#1e293b"/>
          </g>

          <!-- 下段トラックを並走するチームマシン2台 -->
          <g class="tb-car-1">
            <rect x="26" y="88" width="10" height="2" fill="#fde047"/>
            <rect x="38" y="83" width="44" height="10" fill="#0f172a"/>
            <rect x="39" y="84" width="42" height="8" fill="#3b82f6"/>
            <rect x="45" y="79" width="22" height="5" fill="#60a5fa"/>
            <rect x="48" y="80" width="14" height="4" fill="#bae6fd"/>
            <rect x="40" y="87" width="40" height="2" fill="#fef08a"/>
            <rect x="44" y="90" width="9" height="9" fill="#020617"/><rect x="46" y="92" width="5" height="5" fill="#fde047"/>
            <rect x="68" y="90" width="9" height="9" fill="#020617"/><rect x="70" y="92" width="5" height="5" fill="#fde047"/>
          </g>

          <g class="tb-car-2">
            <rect x="116" y="88" width="10" height="2" fill="#38bdf8"/>
            <rect x="128" y="83" width="44" height="10" fill="#0f172a"/>
            <rect x="129" y="84" width="42" height="8" fill="#ec4899"/>
            <rect x="135" y="79" width="22" height="5" fill="#f9a8d4"/>
            <rect x="138" y="80" width="14" height="4" fill="#fdf2f8"/>
            <rect x="130" y="87" width="40" height="2" fill="#ffffff"/>
            <rect x="134" y="90" width="9" height="9" fill="#020617"/><rect x="136" y="92" width="5" height="5" fill="#38bdf8"/>
            <rect x="158" y="90" width="9" height="9" fill="#020617"/><rect x="160" y="92" width="5" height="5" fill="#38bdf8"/>
          </g>
        </svg>
      `;
    }

    function renderHeroTeamTop3(headingEl, podium) {
      if (headingEl) {
        headingEl.innerHTML = `
          <span>🚩 TEAM BATTLE 2027 ｜ チームバトル！！</span>
          <span class="podium-heading-sub">全<span class="js-team-count-num">${TEAMS_9.length}</span>チーム総力戦 ・ 1人平均点で勝負！</span>
        `;
      }
      podium.className = "hero-custom-showcase fv-showcase-fade";
      podium.innerHTML = `
        <div class="fv-teambattle-stage">
          <div class="fv-tb-copy">
            <span class="fv-tb-kicker">🔥 ALL FOR ONE, ONE FOR ALL</span>
            <h2 class="fv-tb-headline">
              仲間と力を合わせて優勝をつかめ！<em>チームバトル！！</em>
            </h2>
            <p class="fv-tb-sub">
              レースpt ＋ デザイン賞pt ＋ 推し指導者ボーナスを、チーム人数で割った<strong>「1人平均点」</strong>で勝負！全員の1点がチームの逆転優勝を呼び込みます！
            </p>
            <div class="fv-tb-chips">
              <span class="fv-tb-chip">🏎️ 全員のレースpt合計</span>
              <span class="fv-tb-chip is-gold">🎨 デザイン賞 ＋5pt</span>
              <span class="fv-tb-chip is-green">🧢 推し指導者ボーナス</span>
            </div>
          </div>
          <div class="fv-tb-artbox">
            ${getTeamBattleIllustrationSvg()}
          </div>
        </div>
      `;
    }

    function getPixelCoolCarSvg() {
      return `
        <svg class="px-svg" viewBox="0 0 64 44" width="110" height="76" shape-rendering="crispEdges" aria-hidden="true">
          <!-- ネオングリッド背景 -->
          <rect x="0" y="34" width="64" height="10" fill="#0f172a"/>
          <rect x="0" y="34" width="64" height="2" fill="#38bdf8" opacity="0.65"/>
          <rect x="4" y="38" width="12" height="2" fill="#0284c7"/>
          <rect x="24" y="38" width="14" height="2" fill="#0284c7"/>
          <rect x="46" y="38" width="12" height="2" fill="#0284c7"/>
          <!-- ピクセル稲妻＆星 -->
          <g class="px-spark-anim">
            <rect x="8" y="4" width="4" height="2" fill="#fde047"/>
            <rect x="6" y="6" width="4" height="2" fill="#fde047"/>
            <rect x="8" y="8" width="6" height="2" fill="#facc15"/>
            <rect x="10" y="10" width="4" height="2" fill="#facc15"/>
            <rect x="8" y="12" width="4" height="2" fill="#f59e0b"/>
          </g>
          <g class="px-spark-anim d2">
            <rect x="52" y="6" width="2" height="6" fill="#38bdf8"/>
            <rect x="50" y="8" width="6" height="2" fill="#38bdf8"/>
            <rect x="52" y="8" width="2" height="2" fill="#ffffff"/>
          </g>
          <!-- COOL ピクセルレーサー -->
          <g class="px-car-anim">
            <!-- スピードライン -->
            <rect x="2" y="20" width="8" height="2" fill="#38bdf8"/>
            <rect x="4" y="24" width="6" height="2" fill="#818cf8"/>
            <!-- リアウイング -->
            <rect x="12" y="12" width="4" height="8" fill="#0284c7"/>
            <rect x="10" y="10" width="10" height="3" fill="#38bdf8"/>
            <!-- ボディ本体 -->
            <rect x="14" y="18" width="32" height="10" fill="#1d4ed8"/>
            <rect x="20" y="14" width="18" height="4" fill="#3b82f6"/>
            <rect x="46" y="20" width="8" height="8" fill="#2563eb"/>
            <rect x="54" y="23" width="4" height="5" fill="#38bdf8"/>
            <!-- コクピット＆ネオンライン -->
            <rect x="24" y="15" width="10" height="4" fill="#bae6fd"/>
            <rect x="26" y="15" width="4" height="2" fill="#ffffff"/>
            <rect x="14" y="22" width="40" height="2" fill="#38bdf8"/>
            <rect x="14" y="26" width="42" height="2" fill="#0f172a"/>
            <!-- タイヤ -->
            <rect x="18" y="26" width="8" height="8" fill="#020617"/>
            <rect x="20" y="28" width="4" height="4" fill="#38bdf8"/>
            <rect x="42" y="26" width="8" height="8" fill="#020617"/>
            <rect x="44" y="28" width="4" height="4" fill="#38bdf8"/>
          </g>
        </svg>
      `;
    }

    function getPixelCuteCarSvg() {
      return `
        <svg class="px-svg" viewBox="0 0 64 44" width="110" height="76" shape-rendering="crispEdges" aria-hidden="true">
          <!-- ドットパステルロード -->
          <rect x="0" y="34" width="64" height="10" fill="#1f102e"/>
          <rect x="0" y="34" width="64" height="2" fill="#f472b6" opacity="0.7"/>
          <rect x="6" y="38" width="10" height="2" fill="#ec4899"/>
          <rect x="26" y="38" width="12" height="2" fill="#f9a8d4"/>
          <rect x="48" y="38" width="10" height="2" fill="#ec4899"/>
          <!-- ピクセルハート＆キラキラ -->
          <g class="px-spark-anim">
            <rect x="8" y="6" width="3" height="3" fill="#f472b6"/>
            <rect x="13" y="6" width="3" height="3" fill="#f472b6"/>
            <rect x="7" y="8" width="10" height="3" fill="#ec4899"/>
            <rect x="9" y="11" width="6" height="2" fill="#ec4899"/>
            <rect x="11" y="13" width="2" height="2" fill="#db2777"/>
          </g>
          <g class="px-spark-anim d2">
            <rect x="52" y="6" width="2" height="6" fill="#fef08a"/>
            <rect x="50" y="8" width="6" height="2" fill="#fef08a"/>
            <rect x="52" y="8" width="2" height="2" fill="#ffffff"/>
          </g>
          <!-- CUTE ピクセルカー（うさ耳リボン付き） -->
          <g class="px-car-anim">
            <!-- リボン・うさ耳デコ -->
            <rect x="24" y="8" width="4" height="6" fill="#fbcfe8"/>
            <rect x="34" y="8" width="4" height="6" fill="#fbcfe8"/>
            <rect x="28" y="11" width="6" height="3" fill="#fef08a"/>
            <!-- まるっこいボディ -->
            <rect x="16" y="16" width="30" height="12" fill="#ec4899"/>
            <rect x="20" y="13" width="22" height="4" fill="#f472b6"/>
            <rect x="12" y="20" width="6" height="8" fill="#db2777"/>
            <rect x="46" y="20" width="8" height="8" fill="#f472b6"/>
            <!-- ウィンドウ＆にっこり目 -->
            <rect x="22" y="15" width="16" height="5" fill="#fdf2f8"/>
            <rect x="47" y="22" width="2" height="2" fill="#1e1b4b"/>
            <rect x="49" y="24" width="3" height="2" fill="#fef08a"/>
            <rect x="16" y="23" width="28" height="2" fill="#fbcfe8"/>
            <!-- タイヤ -->
            <rect x="18" y="26" width="8" height="8" fill="#1e1b4b"/>
            <rect x="20" y="28" width="4" height="4" fill="#fef08a"/>
            <rect x="40" y="26" width="8" height="8" fill="#1e1b4b"/>
            <rect x="42" y="28" width="4" height="4" fill="#fef08a"/>
          </g>
        </svg>
      `;
    }

    function renderHeroDesignShowcase(headingEl, podium) {
      if (headingEl) {
        headingEl.innerHTML = `
          <span>🎨 DESIGN AWARD 2027 ｜ デザイン賞</span>
          <span class="podium-heading-sub">🗳️ 昼休み投票 → 表彰式で発表！</span>
        `;
      }
      const styleId = "pwd-design-award-self-contained-style";
      if (!document.getElementById(styleId)) {
        const st = document.createElement("style");
        st.id = styleId;
        st.textContent = `
          #topThreeShowcase .da-grid {
            display: grid !important;
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            gap: 12px !important;
            width: 100% !important;
            box-sizing: border-box !important;
          }
          #topThreeShowcase .da-card {
            display: grid !important;
            grid-template-columns: 96px minmax(0, 1fr) !important;
            align-items: center !important;
            gap: 12px !important;
            padding: 14px !important;
            border-radius: 16px !important;
            min-width: 0 !important;
            width: 100% !important;
            box-sizing: border-box !important;
            writing-mode: horizontal-tb !important;
            color: #f8fafc !important;
          }
          #topThreeShowcase .da-card.is-cool {
            background: linear-gradient(155deg, #0b1630 0%, #102a56 100%) !important;
            border: 2px solid #38bdf8 !important;
          }
          #topThreeShowcase .da-card.is-cute {
            background: linear-gradient(155deg, #270e2e 0%, #4b154d 100%) !important;
            border: 2px solid #f472b6 !important;
          }
          #topThreeShowcase .da-art {
            width: 96px !important;
            height: 76px !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            background: rgba(15, 23, 42, 0.55) !important;
            border-radius: 12px !important;
            overflow: hidden !important;
          }
          #topThreeShowcase .da-art svg {
            width: 88px !important;
            height: 62px !important;
            display: block !important;
          }
          #topThreeShowcase .da-body {
            min-width: 0 !important;
            display: flex !important;
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 4px !important;
            writing-mode: horizontal-tb !important;
          }
          #topThreeShowcase .da-tag {
            display: inline-block !important;
            font-size: 0.7rem !important;
            font-weight: 900 !important;
            letter-spacing: 0.04em !important;
            padding: 2px 8px !important;
            border-radius: 999px !important;
            white-space: nowrap !important;
          }
          #topThreeShowcase .da-card.is-cool .da-tag {
            background: rgba(56, 189, 248, 0.2) !important;
            color: #7dd3fc !important;
          }
          #topThreeShowcase .da-card.is-cute .da-tag {
            background: rgba(244, 114, 182, 0.22) !important;
            color: #f9a8d4 !important;
          }
          #topThreeShowcase .da-title {
            margin: 0 !important;
            font-size: 1.18rem !important;
            font-weight: 900 !important;
            line-height: 1.25 !important;
            color: #fef08a !important;
            white-space: nowrap !important;
          }
          #topThreeShowcase .da-desc {
            margin: 0 !important;
            font-size: 0.84rem !important;
            line-height: 1.5 !important;
            color: #e2e8f0 !important;
            white-space: normal !important;
            word-break: normal !important;
            overflow-wrap: break-word !important;
            writing-mode: horizontal-tb !important;
          }
          #topThreeShowcase .da-badges {
            display: flex !important;
            flex-wrap: wrap !important;
            gap: 6px !important;
            margin-top: 4px !important;
          }
          #topThreeShowcase .da-pill {
            display: inline-block !important;
            font-size: 0.74rem !important;
            font-weight: 800 !important;
            padding: 3px 9px !important;
            border-radius: 999px !important;
            background: rgba(254, 240, 138, 0.16) !important;
            border: 1px solid rgba(254, 240, 138, 0.45) !important;
            color: #fef08a !important;
            white-space: nowrap !important;
          }
          #topThreeShowcase .da-note {
            margin-top: 10px !important;
            padding: 10px 12px !important;
            border-radius: 12px !important;
            background: rgba(15, 23, 42, 0.82) !important;
            border: 1.5px dashed rgba(250, 204, 21, 0.55) !important;
            color: #f8fafc !important;
            font-size: 0.82rem !important;
            line-height: 1.55 !important;
            text-align: center !important;
          }
          @media (max-width: 768px) {
            #topThreeShowcase .da-grid {
              grid-template-columns: 1fr !important;
            }
          }
        `;
        document.head.appendChild(st);
      }
      podium.className = "hero-custom-showcase fv-showcase-fade";
      podium.innerHTML = `
        <div class="da-grid">
          <div class="da-card is-cool">
            <div class="da-art">${getPixelCoolCarSvg()}</div>
            <div class="da-body">
              <span class="da-tag">⚡ COOL AWARD</span>
              <h3 class="da-title">COOL賞</h3>
              <p class="da-desc">かっこいいフォルム・スピード感・工夫が光るマシンを選出！</p>
              <div class="da-badges">
                <span class="da-pill">4部門 各1台</span>
                <span class="da-pill">最優秀 +5pt</span>
              </div>
            </div>
          </div>
          <div class="da-card is-cute">
            <div class="da-art">${getPixelCuteCarSvg()}</div>
            <div class="da-body">
              <span class="da-tag">🎀 CUTE AWARD</span>
              <h3 class="da-title">CUTE賞</h3>
              <p class="da-desc">かわいいデコ・ユニークな発想・笑顔になるマシンを選出！</p>
              <div class="da-badges">
                <span class="da-pill">4部門 各1台</span>
                <span class="da-pill">最優秀 +5pt</span>
              </div>
            </div>
          </div>
        </div>
        <div class="da-note">
          🔒 デザイン賞の受賞マシンは大会最終盤の表彰式で発表します！昼休みの展示コーナーでお気に入りのマシンに投票しよう！
        </div>
      `;
    }

    function renderHeroEntriesCover(headingEl, podium) {
      const scouts = Array.isArray(appState.participants) ? appState.participants : [];
      const leaders = Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS;
      const totalCars = scouts.length + leaders.length;

      const divCounts = [
        { key: "ビーバー", icon: "🦫", count: scouts.filter(p => matchesDivision(p, "ビーバー")).length },
        { key: "うさぎ", icon: "🐰", count: scouts.filter(p => matchesDivision(p, "うさぎ")).length },
        { key: "しか", icon: "🦌", count: scouts.filter(p => matchesDivision(p, "しか")).length },
        { key: "くま", icon: "🐻", count: scouts.filter(p => matchesDivision(p, "くま")).length },
        { key: "指導者", icon: "🧢", count: leaders.length }
      ];

      if (headingEl) {
        headingEl.innerHTML = `
          <span>🏎️ PADDOCK &amp; ENTRY COVER ｜ エントリー車カタログ</span>
          <span class="podium-heading-sub">スカウト ${scouts.length}台 ＋ 指導者 ${leaders.length}台 ＝ 全 ${totalCars}台</span>
        `;
      }

      const chipsHtml = divCounts.map(d => {
        const isAct = entriesSelectedDivision === d.key ? "is-active" : "";
        return `<button type="button" class="fv-entry-chip ${isAct}" onclick="selectEntriesDivision('${d.key}')">${d.icon} ${d.key} <strong>${d.count}台</strong></button>`;
      }).join("");

      podium.className = "hero-custom-showcase fv-showcase-fade";
      podium.innerHTML = `
        <div class="fv-entries-stage">
          <div class="fv-entries-copy">
            <span class="fv-entries-kicker">🏁 2027 NARA PINEWOOD DERBY PADDOCK</span>
            <h2 class="fv-entries-headline">個性あふれる全 ${totalCars} 台のマシンが大集合！</h2>
            <p class="fv-entries-sub">
              名前や写真アイコンをタップすると、マシンのこだわりメッセージ・写真・戦績プロフィールが見られます。
            </p>
            <div class="fv-entries-chips">
              <button type="button" class="fv-entry-chip ${entriesSelectedDivision === "" ? "is-active" : ""}" onclick="selectEntriesDivision('')">✨ すべて <strong>${totalCars}台</strong></button>
              ${chipsHtml}
            </div>
          </div>
          <div class="fv-entries-art" aria-hidden="true">
            ${getEntriesCoverArtworkSvgHtml()}
          </div>
        </div>
      `;
    }

    function renderHeroLatestRaceResult(headingEl, podium) {
      if (headingEl) {
        headingEl.innerHTML = `
          <span>💥 最新結果ドーン！ ｜ LATEST RACE RESULT</span>
          <span class="podium-heading-sub">投影モード連動・直前レース速報</span>
        `;
      }
      const styleId = "pwd-result-blast-self-contained-style";
      if (!document.getElementById(styleId)) {
        const st = document.createElement("style");
        st.id = styleId;
        st.textContent = `
          #topThreeShowcase .rb-wrap,
          #topThreeShowcase .rb-wrap * {
            box-sizing: border-box !important;
            writing-mode: horizontal-tb !important;
            min-width: 0 !important;
          }
          #topThreeShowcase .rb-wrap {
            width: 100% !important;
            max-width: 100% !important;
            overflow: hidden !important;
            border-radius: 18px !important;
            padding: 14px !important;
            background: linear-gradient(155deg, #0b1024 0%, #1e153d 55%, #2b1236 100%) !important;
            border: 2px solid rgba(250, 204, 21, 0.72) !important;
            color: #f8fafc !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 12px !important;
          }
          #topThreeShowcase .rb-head {
            display: flex !important;
            flex-wrap: wrap !important;
            align-items: center !important;
            justify-content: space-between !important;
            gap: 8px !important;
            width: 100% !important;
          }
          #topThreeShowcase .rb-head-left {
            display: flex !important;
            flex-wrap: wrap !important;
            align-items: center !important;
            gap: 8px !important;
            flex: 1 1 auto !important;
          }
          #topThreeShowcase .rb-kicker {
            display: inline-block !important;
            padding: 3px 10px !important;
            border-radius: 999px !important;
            font-size: 0.74rem !important;
            font-weight: 900 !important;
            background: linear-gradient(90deg, #f59e0b, #fde047) !important;
            color: #1e1b4b !important;
            white-space: nowrap !important;
          }
          #topThreeShowcase .rb-race-title {
            margin: 0 !important;
            font-size: 1.05rem !important;
            font-weight: 900 !important;
            color: #ffffff !important;
            white-space: normal !important;
            word-break: normal !important;
          }
          #topThreeShowcase .rb-time {
            font-size: 0.8rem !important;
            font-weight: 800 !important;
            color: #fde047 !important;
            white-space: nowrap !important;
          }
          #topThreeShowcase .rb-hero {
            display: grid !important;
            grid-template-columns: 112px minmax(0, 1fr) auto !important;
            align-items: center !important;
            gap: 12px !important;
            padding: 12px !important;
            border-radius: 14px !important;
            background: rgba(15, 23, 42, 0.72) !important;
            border: 1.5px solid rgba(253, 224, 71, 0.45) !important;
            width: 100% !important;
          }
          #topThreeShowcase .rb-photo {
            width: 112px !important;
            height: 82px !important;
            border-radius: 10px !important;
            overflow: hidden !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            background: rgba(30, 41, 59, 0.85) !important;
          }
          #topThreeShowcase .rb-photo img,
          #topThreeShowcase .rb-photo > div {
            width: 100% !important;
            height: 100% !important;
            object-fit: cover !important;
          }
          #topThreeShowcase .rb-info {
            display: flex !important;
            flex-direction: column !important;
            gap: 4px !important;
          }
          #topThreeShowcase .rb-crown {
            font-size: 0.76rem !important;
            font-weight: 900 !important;
            color: #fde047 !important;
            white-space: nowrap !important;
          }
          #topThreeShowcase .rb-winner-name {
            font-size: 1.12rem !important;
            font-weight: 900 !important;
            color: #ffffff !important;
            display: flex !important;
            flex-wrap: wrap !important;
            gap: 6px !important;
          }
          #topThreeShowcase .rb-machine {
            font-size: 0.86rem !important;
            font-weight: 800 !important;
            color: #e2e8f0 !important;
            white-space: normal !important;
          }
          #topThreeShowcase .rb-team {
            font-size: 0.8rem !important;
            white-space: normal !important;
          }
          #topThreeShowcase .rb-pts-box {
            padding: 8px 12px !important;
            border-radius: 12px !important;
            background: linear-gradient(145deg, #f59e0b, #d97706) !important;
            color: #1e1b4b !important;
            text-align: center !important;
            white-space: nowrap !important;
            flex-shrink: 0 !important;
          }
          #topThreeShowcase .rb-pts-val {
            font-size: 1.18rem !important;
            font-weight: 900 !important;
            line-height: 1.1 !important;
          }
          #topThreeShowcase .rb-pts-sub {
            font-size: 0.68rem !important;
            font-weight: 900 !important;
            margin-top: 2px !important;
          }
          #topThreeShowcase .rb-runners {
            display: grid !important;
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
            gap: 8px !important;
            width: 100% !important;
          }
          #topThreeShowcase .rb-runner {
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            gap: 8px !important;
            padding: 8px 10px !important;
            border-radius: 12px !important;
            background: rgba(30, 41, 59, 0.78) !important;
            border: 1px solid rgba(148, 163, 184, 0.35) !important;
            width: 100% !important;
          }
          #topThreeShowcase .rb-runner-left {
            display: flex !important;
            align-items: center !important;
            gap: 8px !important;
            flex: 1 1 auto !important;
          }
          #topThreeShowcase .rb-runner-badge {
            font-size: 0.75rem !important;
            font-weight: 900 !important;
            color: #fde047 !important;
            white-space: nowrap !important;
          }
          #topThreeShowcase .rb-runner-thumb {
            width: 44px !important;
            height: 32px !important;
            border-radius: 6px !important;
            overflow: hidden !important;
            flex-shrink: 0 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            background: rgba(15, 23, 42, 0.7) !important;
          }
          #topThreeShowcase .rb-runner-thumb img,
          #topThreeShowcase .rb-runner-thumb svg {
            width: 100% !important;
            height: 100% !important;
            object-fit: cover !important;
          }
          #topThreeShowcase .rb-runner-name {
            font-size: 0.84rem !important;
            font-weight: 900 !important;
            color: #ffffff !important;
            white-space: nowrap !important;
          }
          #topThreeShowcase .rb-runner-meta {
            font-size: 0.72rem !important;
            color: #cbd5e1 !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
          }
          #topThreeShowcase .rb-runner-pts {
            font-size: 0.78rem !important;
            font-weight: 900 !important;
            color: #fde047 !important;
            white-space: nowrap !important;
          }
          @media (max-width: 768px) {
            #topThreeShowcase .rb-hero {
              grid-template-columns: 92px minmax(0, 1fr) !important;
            }
            #topThreeShowcase .rb-pts-box {
              grid-column: 1 / -1 !important;
              display: flex !important;
              align-items: center !important;
              justify-content: center !important;
              gap: 8px !important;
            }
            #topThreeShowcase .rb-runners {
              grid-template-columns: 1fr !important;
            }
          }
        `;
        document.head.appendChild(st);
      }

      const latest = (appState.history || [])[0];
      podium.className = "hero-custom-showcase fv-showcase-fade";

      if (!latest || !Array.isArray(latest.placements) || latest.placements.length === 0) {
        podium.innerHTML = `
          <div class="rb-wrap">
            <div class="rb-head">
              <span class="rb-kicker">🏁 READY FOR RACE RESULT</span>
              <span class="rb-time">待機中</span>
            </div>
            <h2 class="rb-race-title">レース結果 入力待機中</h2>
            <p class="rb-machine">結果が登録されると、ここに1位の選手がドーン！と表示されます。</p>
          </div>
        `;
        return;
      }

      const cat = classifyHistoryItem(latest);
      const meta = getHistoryMeta(cat);
      const sortedPls = latest.placements.slice().sort((a, b) => (Number(a.rank) || 99) - (Number(b.rank) || 99));
      const minRank = Number(sortedPls[0].rank) || 1;
      const winners = sortedPls.filter(pl => (Number(pl.rank) || 99) === minRank);
      const runners = sortedPls.filter(pl => (Number(pl.rank) || 99) !== minRank).slice(0, 3);

      const firstW = winners[0];
      const wFound = firstW && firstW.carNo ? findPersonByCarNo(firstW.carNo) : null;
      const wPerson = wFound ? wFound.person : firstW;

      const winnerNamesHtml = winners.map(w => {
        const pf = w.carNo ? findPersonByCarNo(w.carNo) : null;
        const g = pf && pf.person ? pf.person.gender : getGenderByCarNo(w.carNo);
        return renderProjNamePill(w.name, g, w.carNo);
      }).join(" & ");

      const winnerMachineText = winners.map(w => w.machine || "").filter(Boolean).join(" ／ ");
      const winnerTeamHtml = winners.length === 1
        ? renderClubLabel(firstW.team || (wPerson && wPerson.team) || "", true, "font-size:0.84rem;")
        : escapeHtml(winners.map(w => w.team || "").filter(Boolean).join(" ／ "));

      let ptsValText = "1ST!";
      let ptsSubText = "WINNER";
      if (cat === "DESIGN" && firstW.votes !== null && firstW.votes !== undefined) {
        ptsValText = `${firstW.votes}票`;
        ptsSubText = firstW.pts ? `最優秀 +${firstW.pts}pt` : "DESIGN WINNER";
      } else if (firstW.pts !== undefined && firstW.pts !== null && Number(firstW.pts) > 0) {
        ptsValText = `+${firstW.pts} pt`;
        ptsSubText = "GET POINTS!";
      } else if (cat === "LEADER") {
        ptsValText = "1位突破！";
        ptsSubText = "LEADER RACE";
      }

      const crownLabel = cat === "DESIGN"
        ? (winners.length > 1 ? "👑 同率 最優秀デザイン賞" : "👑 最優秀デザイン賞")
        : (winners.length > 1 ? "👑 同率 1ST PLACE" : "👑 1ST PLACE ・ WINNER!");

      const runnersHtml = runners.length > 0 ? `
        <div class="rb-runners">
          ${runners.map(pl => {
            const rk = Number(pl.rank) || 2;
            const medal = rk === 2 ? "🥈 2位" : (rk === 3 ? "🥉 3位" : `🏁 ${rk}位`);
            const pf = pl.carNo ? findPersonByCarNo(pl.carNo) : null;
            const pObj = pf ? pf.person : pl;
            const g = pObj ? (pObj.gender || getGenderByCarNo(pl.carNo)) : "";
            const imgHtml = resolveProjPersonPhotoHtml(pObj, "rb-runner-img", "rb-runner-prep", false);
            let rPts = "";
            if (cat === "DESIGN" && pl.votes !== null && pl.votes !== undefined) {
              rPts = `${pl.votes}票`;
            } else if (pl.pts !== undefined && pl.pts !== null && Number(pl.pts) > 0) {
              rPts = `+${pl.pts}pt`;
            }
            return `
              <div class="rb-runner">
                <div class="rb-runner-left">
                  <span class="rb-runner-badge">${medal}</span>
                  <div class="rb-runner-thumb">${imgHtml}</div>
                  <div style="min-width:0; flex:1 1 auto;">
                    <div class="rb-runner-name">${renderProjNamePill(pl.name, g, pl.carNo)}</div>
                    <div class="rb-runner-meta">${escapeHtml(pl.machine || "")}</div>
                  </div>
                </div>
                ${rPts ? `<div class="rb-runner-pts">${escapeHtml(rPts)}</div>` : ""}
              </div>
            `;
          }).join("")}
        </div>
      ` : "";

      podium.innerHTML = `
        <div class="rb-wrap">
          <div class="rb-head">
            <div class="rb-head-left">
              <span class="rb-kicker">💥 OFFICIAL RESULT</span>
              <h2 class="rb-race-title">${escapeHtml(latest.raceId)}</h2>
              <span class="pill-tag ${meta.badgeCls}">${meta.label}</span>
            </div>
            <span class="rb-time">${escapeHtml(latest.time || "")} 確定</span>
          </div>
          <div class="rb-hero">
            <div class="rb-photo">
              ${resolveProjPersonPhotoHtml(wPerson, "rb-winner-img", "rb-winner-prep", false)}
            </div>
            <div class="rb-info">
              <div class="rb-crown">${crownLabel}</div>
              <div class="rb-winner-name">${winnerNamesHtml}</div>
              <div class="rb-machine">🏎️ ${escapeHtml(winnerMachineText)}</div>
              <div class="rb-team">${winnerTeamHtml}</div>
            </div>
            <div class="rb-pts-box">
              <div class="rb-pts-val">${escapeHtml(ptsValText)}</div>
              <div class="rb-pts-sub">${escapeHtml(ptsSubText)}</div>
            </div>
          </div>
          ${runnersHtml}
        </div>
      `;
    }

    function getPixelLeaderCharacterSvg(cfg) {
      const sk = cfg.skin || "#fed7aa";
      const skS = cfg.skinShadow || "#f5b882";
      const hr = cfg.hair || "#3b2314";
      const hrH = cfg.hairHi || "#6b4226";
      const out = cfg.outfit || "#2563eb";
      const outD = cfg.outfitDark || "#1d4ed8";
      const acc = cfg.accent || "#facc15";
      const pants = cfg.pants || "#1e293b";
      const shoe = cfg.shoe || "#0f172a";
      const car = cfg.car || "#ef4444";
      const carD = cfg.carDark || "#b91c1c";
      const carH = cfg.carHi || "#fca5a5";
      const rim = cfg.rim || acc;
      const bgGlow = cfg.color || "#38bdf8";

      const backHair = cfg.backHair || "";
      const hatSvg = cfg.hatSvg || "";
      const faceExtra = cfg.faceExtra || "";
      const outfitExtra = cfg.outfitExtra || "";
      const propSvg = cfg.propSvg || "";
      const carExtra = cfg.carExtra || "";
      const skirtMode = !!cfg.skirt;

      const legsSvg = skirtMode
        ? `
          <!-- ドレス裾＆ブーツ -->
          <rect x="8" y="34" width="18" height="3" fill="${out}"/>
          <rect x="7" y="37" width="20" height="4" fill="${outD}"/>
          <rect x="8" y="39" width="18" height="2" fill="#ffffff" opacity="0.88"/>
          <rect x="11" y="41" width="4" height="3" fill="${shoe}"/>
          <rect x="19" y="41" width="4" height="3" fill="${shoe}"/>
        `
        : `
          <!-- パンツ＆ブーツ（陰影付き） -->
          <rect x="11" y="35" width="5" height="6" fill="${pants}"/>
          <rect x="18" y="35" width="5" height="6" fill="${pants}"/>
          <rect x="11" y="35" width="2" height="6" fill="#0f172a" opacity="0.28"/>
          <rect x="18" y="35" width="2" height="6" fill="#0f172a" opacity="0.28"/>
          <rect x="10" y="41" width="6" height="3" fill="${shoe}"/>
          <rect x="18" y="41" width="6" height="3" fill="${shoe}"/>
          <rect x="11" y="41" width="2" height="1" fill="#ffffff" opacity="0.35"/>
          <rect x="19" y="41" width="2" height="1" fill="#ffffff" opacity="0.35"/>
        `;

      return `
        <svg class="px-svg" viewBox="0 0 100 56" shape-rendering="crispEdges" aria-hidden="true">
          <!-- 背景の微細ドットスター＆路面 -->
          <rect x="2" y="46" width="96" height="8" fill="#0b1326"/>
          <rect x="2" y="45" width="96" height="2" fill="${bgGlow}" opacity="0.55"/>
          <rect x="8" y="49" width="12" height="2" fill="${bgGlow}" opacity="0.28"/>
          <rect x="30" y="49" width="16" height="2" fill="${bgGlow}" opacity="0.28"/>
          <rect x="56" y="49" width="16" height="2" fill="${bgGlow}" opacity="0.28"/>
          <rect x="80" y="49" width="12" height="2" fill="${bgGlow}" opacity="0.28"/>
          <g class="px-leader-spark-anim">
            <rect x="4" y="6" width="2" height="2" fill="#fef08a"/>
            <rect x="92" y="8" width="2" height="6" fill="${bgGlow}"/>
            <rect x="90" y="10" width="6" height="2" fill="${bgGlow}"/>
            <rect x="92" y="10" width="2" height="2" fill="#ffffff"/>
          </g>
          <!-- 接地シャドウ -->
          <rect x="8" y="44" width="18" height="2" fill="#020617" opacity="0.8"/>
          <rect x="40" y="44" width="52" height="2" fill="#020617" opacity="0.85"/>

          <!-- 16bit 微細ピクセル指導者キャラクター（左側） -->
          <g class="px-leader-char-anim">
            ${backHair}
            <!-- 頭部アウトライン -->
            <rect x="10" y="11" width="14" height="13" fill="#0f172a"/>
            <rect x="9" y="13" width="16" height="9" fill="#0f172a"/>
            <!-- 顔ベース＆陰影 -->
            <rect x="11" y="13" width="12" height="10" fill="${sk}"/>
            <rect x="10" y="15" width="14" height="6" fill="${sk}"/>
            <rect x="11" y="21" width="12" height="2" fill="${skS}"/>
            <!-- 頬のチーク -->
            <rect x="11" y="19" width="2" height="1" fill="#fb7185" opacity="0.55"/>
            <rect x="21" y="19" width="2" height="1" fill="#fb7185" opacity="0.55"/>
            <!-- 前髪（ハイライト付き） -->
            <rect x="10" y="11" width="14" height="4" fill="${hr}"/>
            <rect x="12" y="11" width="6" height="2" fill="${hrH}"/>
            <rect x="10" y="14" width="3" height="2" fill="${hr}"/>
            <rect x="21" y="14" width="3" height="2" fill="${hr}"/>
            <!-- 表情（瞳＋白ハイライト＋笑顔） -->
            <rect x="13" y="16" width="2" height="3" fill="#0f172a"/>
            <rect x="13" y="16" width="1" height="1" fill="#ffffff"/>
            <rect x="19" y="16" width="2" height="3" fill="#0f172a"/>
            <rect x="19" y="16" width="1" height="1" fill="#ffffff"/>
            <rect x="15" y="20" width="4" height="1" fill="#9a3412"/>
            ${faceExtra}
            ${hatSvg}
            <!-- 胴体＆腕アウトライン -->
            <rect x="9" y="24" width="16" height="12" fill="#0f172a"/>
            <rect x="6" y="25" width="4" height="9" fill="#0f172a"/>
            <rect x="24" y="25" width="4" height="9" fill="#0f172a"/>
            <!-- 衣装ベース＆陰影 -->
            <rect x="10" y="25" width="14" height="10" fill="${out}"/>
            <rect x="10" y="32" width="14" height="3" fill="${outD}"/>
            <rect x="11" y="25" width="12" height="2" fill="#ffffff" opacity="0.16"/>
            <!-- センター装飾・ベルト -->
            <rect x="15" y="25" width="4" height="6" fill="${acc}"/>
            <rect x="10" y="32" width="14" height="2" fill="#0f172a" opacity="0.45"/>
            <rect x="15" y="32" width="4" height="2" fill="${acc}"/>
            <!-- 腕＆手 -->
            <rect x="7" y="26" width="3" height="5" fill="${outD}"/>
            <rect x="7" y="31" width="3" height="2" fill="${sk}"/>
            <rect x="24" y="26" width="3" height="5" fill="${outD}"/>
            <rect x="24" y="31" width="3" height="2" fill="${sk}"/>
            ${outfitExtra}
            ${legsSvg}
            ${propSvg}
          </g>

          <!-- 16bit 微細ピクセル・パインウッドダービーマシン（右側） -->
          <g class="px-leader-car-anim">
            <!-- スピード軌跡＆排気エフェクト -->
            <rect x="33" y="31" width="5" height="2" fill="${acc}" opacity="0.8"/>
            <rect x="35" y="35" width="4" height="2" fill="${bgGlow}" opacity="0.75"/>
            ${carExtra}
            <!-- ボディ外枠（ダークアウトライン） -->
            <rect x="41" y="28" width="46" height="11" fill="#0f172a"/>
            <rect x="48" y="22" width="24" height="7" fill="#0f172a"/>
            <rect x="86" y="31" width="8" height="8" fill="#0f172a"/>
            <!-- 車体メイン（3トーン立体シェーディング） -->
            <rect x="42" y="29" width="44" height="9" fill="${car}"/>
            <rect x="42" y="29" width="44" height="2" fill="${carH}"/>
            <rect x="42" y="35" width="44" height="3" fill="${carD}"/>
            <!-- ノーズコーン -->
            <rect x="86" y="32" width="7" height="6" fill="${car}"/>
            <rect x="86" y="32" width="6" height="2" fill="${carH}"/>
            <rect x="91" y="34" width="2" height="3" fill="${acc}"/>
            <!-- キャノピー＆斜め光沢 -->
            <rect x="49" y="23" width="22" height="6" fill="${carH}"/>
            <rect x="52" y="24" width="16" height="5" fill="#0284c7"/>
            <rect x="53" y="24" width="13" height="3" fill="#bae6fd"/>
            <rect x="54" y="24" width="4" height="2" fill="#ffffff"/>
            <rect x="60" y="25" width="2" height="2" fill="#ffffff"/>
            <!-- サイドレーシングストライプ -->
            <rect x="43" y="32" width="44" height="2" fill="#ffffff" opacity="0.85"/>
            <rect x="43" y="34" width="42" height="1" fill="${acc}"/>
            <!-- 後輪（タイヤ＆アルミホイール陰影） -->
            <rect x="47" y="35" width="11" height="10" fill="#020617"/>
            <rect x="48" y="34" width="9" height="12" fill="#020617"/>
            <rect x="49" y="36" width="7" height="8" fill="#334155"/>
            <rect x="50" y="37" width="5" height="6" fill="${rim}"/>
            <rect x="52" y="39" width="2" height="2" fill="#ffffff"/>
            <!-- 前輪（タイヤ＆アルミホイール陰影） -->
            <rect x="73" y="35" width="11" height="10" fill="#020617"/>
            <rect x="74" y="34" width="9" height="12" fill="#020617"/>
            <rect x="75" y="36" width="7" height="8" fill="#334155"/>
            <rect x="76" y="37" width="5" height="6" fill="${rim}"/>
            <rect x="78" y="39" width="2" height="2" fill="#ffffff"/>
          </g>
        </svg>
      `;
    }

    const PIXEL_LEADER_ROSTER = [
      {
        color: "#3b82f6", delay: "0s",
        hair: "#7c2d12", hairHi: "#c2410c", outfit: "#2563eb", outfitDark: "#1e40af", accent: "#facc15", pants: "#1e293b", shoe: "#78350f",
        car: "#2563eb", carDark: "#1e3a8a", carHi: "#60a5fa", rim: "#facc15",
        backHair: '<rect x="7" y="25" width="4" height="12" fill="#dc2626"/><rect x="6" y="29" width="3" height="9" fill="#991b1b"/>',
        hatSvg: '<rect x="9" y="8" width="16" height="3" fill="#facc15"/><rect x="10" y="7" width="14" height="2" fill="#fef08a"/><rect x="16" y="8" width="2" height="3" fill="#ef4444"/>',
        propSvg: '<rect x="27" y="13" width="3" height="15" fill="#e2e8f0"/><rect x="28" y="12" width="1" height="15" fill="#ffffff"/><rect x="25" y="26" width="7" height="2" fill="#facc15"/><rect x="27" y="28" width="3" height="4" fill="#92400e"/>',
        carExtra: '<rect x="39" y="22" width="4" height="7" fill="#1d4ed8"/><rect x="37" y="20" width="10" height="3" fill="#facc15"/>'
      },
      {
        color: "#8b5cf6", delay: "0.12s",
        hair: "#64748b", hairHi: "#cbd5e1", outfit: "#4c1d95", outfitDark: "#3b0764", accent: "#fbbf24", pants: "#1e1b4b", shoe: "#0f172a",
        car: "#6d28d9", carDark: "#4c1d95", carHi: "#a78bfa", rim: "#fde047",
        hatSvg: '<rect x="6" y="8" width="22" height="3" fill="#1e1b4b"/><rect x="10" y="6" width="14" height="2" fill="#312e81"/><rect x="26" y="10" width="2" height="6" fill="#facc15"/>',
        faceExtra: '<rect x="12" y="16" width="4" height="3" fill="none" stroke="#e2e8f0" stroke-width="1"/><rect x="18" y="16" width="4" height="3" fill="none" stroke="#e2e8f0" stroke-width="1"/><rect x="16" y="17" width="2" height="1" fill="#e2e8f0"/>',
        outfitExtra: '<rect x="13" y="25" width="2" height="10" fill="#e11d48"/><rect x="19" y="25" width="2" height="10" fill="#e11d48"/>',
        propSvg: '<rect x="25" y="24" width="8" height="8" fill="#7c2d12"/><rect x="26" y="25" width="6" height="6" fill="#fef9c3"/><rect x="27" y="27" width="4" height="1" fill="#64748b"/><rect x="27" y="29" width="4" height="1" fill="#64748b"/>',
        carExtra: '<rect x="41" y="25" width="6" height="4" fill="#facc15"/>'
      },
      {
        color: "#ec4899", delay: "0.24s", skirt: true,
        hair: "#f59e0b", hairHi: "#fef08a", outfit: "#ec4899", outfitDark: "#be185d", accent: "#fef08a", shoe: "#be185d",
        car: "#ec4899", carDark: "#9d174d", carHi: "#f9a8d4", rim: "#fef08a",
        backHair: '<rect x="7" y="13" width="4" height="14" fill="#f59e0b"/><rect x="23" y="13" width="4" height="14" fill="#f59e0b"/><rect x="8" y="15" width="2" height="10" fill="#fde047"/><rect x="24" y="15" width="2" height="10" fill="#fde047"/>',
        hatSvg: '<rect x="11" y="6" width="12" height="5" fill="#facc15"/><rect x="11" y="4" width="2" height="3" fill="#fef08a"/><rect x="16" y="3" width="2" height="4" fill="#fef08a"/><rect x="21" y="4" width="2" height="3" fill="#fef08a"/><rect x="16" y="7" width="2" height="2" fill="#f43f5e"/>',
        outfitExtra: '<rect x="12" y="25" width="10" height="2" fill="#ffffff"/>',
        propSvg: '<rect x="28" y="20" width="2" height="13" fill="#facc15"/><rect x="26" y="16" width="6" height="4" fill="#f472b6"/><rect x="27" y="15" width="4" height="2" fill="#fbcfe8"/>',
        carExtra: '<rect x="40" y="23" width="7" height="5" fill="#f472b6"/><rect x="42" y="24" width="3" height="3" fill="#fef08a"/>'
      },
      {
        color: "#06b6d4", delay: "0.36s",
        hair: "#cbd5e1", hairHi: "#ffffff", outfit: "#f8fafc", outfitDark: "#cbd5e1", accent: "#06b6d4", pants: "#334155", shoe: "#0f172a",
        car: "#0891b2", carDark: "#155e75", carHi: "#67e8f9", rim: "#22d3ee",
        hatSvg: '<rect x="8" y="6" width="4" height="6" fill="#e2e8f0"/><rect x="12" y="4" width="5" height="7" fill="#ffffff"/><rect x="17" y="5" width="5" height="6" fill="#e2e8f0"/><rect x="22" y="7" width="4" height="5" fill="#cbd5e1"/>',
        faceExtra: '<rect x="11" y="15" width="5" height="4" fill="#22d3ee" opacity="0.55"/><rect x="18" y="15" width="5" height="4" fill="#22d3ee" opacity="0.55"/><rect x="12" y="16" width="2" height="1" fill="#ffffff"/><rect x="19" y="16" width="2" height="1" fill="#ffffff"/>',
        propSvg: '<rect x="26" y="22" width="6" height="8" fill="#e0f2fe"/><rect x="27" y="26" width="4" height="3" fill="#34d399"/><rect x="28" y="19" width="2" height="3" fill="#bae6fd"/><rect x="28" y="16" width="2" height="2" fill="#4ade80"/>',
        carExtra: '<rect x="40" y="24" width="6" height="4" fill="#22d3ee"/><rect x="42" y="22" width="2" height="2" fill="#a7f3d0"/>'
      },
      {
        color: "#10b981", delay: "0.48s",
        hair: "#451a03", hairHi: "#78350f", outfit: "#ca8a04", outfitDark: "#a16207", accent: "#10b981", pants: "#166534", shoe: "#451a03",
        car: "#059669", carDark: "#065f46", carHi: "#34d399", rim: "#fde047",
        hatSvg: '<rect x="6" y="9" width="22" height="3" fill="#78350f"/><rect x="10" y="5" width="14" height="4" fill="#92400e"/><rect x="10" y="8" width="14" height="1" fill="#10b981"/><rect x="12" y="5" width="4" height="2" fill="#b45309"/>',
        outfitExtra: '<rect x="12" y="25" width="10" height="3" fill="#10b981"/><rect x="15" y="28" width="4" height="3" fill="#059669"/><rect x="16" y="27" width="2" height="2" fill="#facc15"/>',
        propSvg: '<rect x="28" y="11" width="2" height="32" fill="#92400e"/><rect x="29" y="11" width="1" height="32" fill="#b45309"/><rect x="27" y="12" width="4" height="2" fill="#10b981"/>',
        carExtra: '<rect x="39" y="24" width="6" height="5" fill="#b45309"/><rect x="41" y="25" width="3" height="2" fill="#fde047"/>'
      },
      {
        color: "#ef4444", delay: "0.60s",
        hair: "#dc2626", hairHi: "#f87171", outfit: "#dc2626", outfitDark: "#991b1b", accent: "#ffffff", pants: "#dc2626", shoe: "#1e293b",
        car: "#ef4444", carDark: "#991b1b", carHi: "#f87171", rim: "#ffffff",
        hatSvg: '<rect x="9" y="8" width="16" height="14" fill="#dc2626"/><rect x="11" y="7" width="12" height="3" fill="#ef4444"/><rect x="15" y="7" width="4" height="6" fill="#ffffff"/><rect x="11" y="13" width="12" height="5" fill="#0ea5e9"/><rect x="12" y="14" width="4" height="2" fill="#e0f2fe"/>',
        outfitExtra: '<rect x="10" y="27" width="14" height="2" fill="#ffffff"/><rect x="12" y="27" width="2" height="2" fill="#0f172a"/><rect x="16" y="27" width="2" height="2" fill="#0f172a"/><rect x="20" y="27" width="2" height="2" fill="#0f172a"/>',
        propSvg: '<rect x="27" y="16" width="2" height="17" fill="#cbd5e1"/><rect x="29" y="16" width="8" height="6" fill="#ffffff"/><rect x="29" y="16" width="2" height="2" fill="#0f172a"/><rect x="33" y="16" width="2" height="2" fill="#0f172a"/><rect x="31" y="18" width="2" height="2" fill="#0f172a"/><rect x="35" y="18" width="2" height="2" fill="#0f172a"/><rect x="29" y="20" width="2" height="2" fill="#0f172a"/><rect x="33" y="20" width="2" height="2" fill="#0f172a"/>',
        carExtra: '<rect x="38" y="21" width="4" height="8" fill="#991b1b"/><rect x="36" y="19" width="10" height="3" fill="#ffffff"/>'
      },
      {
        color: "#f97316", delay: "0.72s",
        hair: "#1e293b", hairHi: "#475569", outfit: "#ffffff", outfitDark: "#e2e8f0", accent: "#ef4444", pants: "#1e293b", shoe: "#0f172a",
        car: "#ea580c", carDark: "#9a3412", carHi: "#fb923c", rim: "#fef08a",
        hatSvg: '<rect x="9" y="4" width="16" height="7" fill="#ffffff"/><rect x="11" y="2" width="12" height="4" fill="#f8fafc"/><rect x="12" y="5" width="2" height="4" fill="#cbd5e1"/><rect x="16" y="4" width="2" height="5" fill="#cbd5e1"/><rect x="20" y="5" width="2" height="4" fill="#cbd5e1"/><rect x="10" y="10" width="14" height="2" fill="#cbd5e1"/>',
        faceExtra: '<rect x="13" y="19" width="8" height="2" fill="#334155"/>',
        outfitExtra: '<rect x="13" y="26" width="2" height="2" fill="#64748b"/><rect x="19" y="26" width="2" height="2" fill="#64748b"/><rect x="13" y="29" width="2" height="2" fill="#64748b"/><rect x="19" y="29" width="2" height="2" fill="#64748b"/>',
        propSvg: '<rect x="25" y="28" width="11" height="3" fill="#334155"/><rect x="29" y="26" width="7" height="3" fill="#1e293b"/><rect x="30" y="25" width="5" height="2" fill="#facc15"/><rect x="31" y="22" width="2" height="2" fill="#ffffff" opacity="0.75"/>',
        carExtra: '<rect x="39" y="25" width="5" height="3" fill="#cbd5e1"/><rect x="37" y="23" width="3" height="2" fill="#ffffff" opacity="0.8"/>'
      },
      {
        color: "#a855f7", delay: "0.84s",
        hair: "#e2e8f0", hairHi: "#ffffff", outfit: "#6d28d9", outfitDark: "#4c1d95", accent: "#fde047", pants: "#3b0764", shoe: "#1e1b4b",
        car: "#9333ea", carDark: "#581c87", carHi: "#c084fc", rim: "#fde047",
        hatSvg: '<rect x="5" y="9" width="24" height="3" fill="#4c1d95"/><rect x="9" y="6" width="16" height="3" fill="#6d28d9"/><rect x="12" y="3" width="10" height="3" fill="#7c3aed"/><rect x="15" y="1" width="5" height="2" fill="#a855f7"/><rect x="10" y="8" width="14" height="2" fill="#facc15"/>',
        faceExtra: '<rect x="12" y="21" width="10" height="4" fill="#f8fafc"/><rect x="14" y="24" width="6" height="3" fill="#e2e8f0"/>',
        outfitExtra: '<rect x="12" y="29" width="2" height="2" fill="#fef08a"/><rect x="20" y="28" width="2" height="2" fill="#fef08a"/>',
        propSvg: '<rect x="28" y="15" width="2" height="25" fill="#92400e"/><rect x="26" y="11" width="6" height="5" fill="#facc15"/><rect x="28" y="12" width="2" height="3" fill="#ffffff"/>',
        carExtra: '<rect x="38" y="22" width="6" height="6" fill="#fde047"/><rect x="40" y="24" width="2" height="2" fill="#ffffff"/>'
      },
      {
        color: "#64748b", delay: "0.96s",
        hair: "#0f172a", hairHi: "#334155", outfit: "#1e293b", outfitDark: "#0f172a", accent: "#ef4444", pants: "#0f172a", shoe: "#020617",
        car: "#334155", carDark: "#0f172a", carHi: "#94a3b8", rim: "#ef4444",
        hatSvg: '<rect x="9" y="9" width="16" height="14" fill="#0f172a"/><rect x="11" y="14" width="12" height="4" fill="#fed7aa"/><rect x="13" y="15" width="2" height="2" fill="#0f172a"/><rect x="19" y="15" width="2" height="2" fill="#0f172a"/><rect x="9" y="11" width="16" height="2" fill="#ef4444"/><rect x="14" y="10" width="6" height="3" fill="#cbd5e1"/>',
        backHair: '<rect x="5" y="12" width="5" height="2" fill="#ef4444"/><rect x="4" y="14" width="4" height="2" fill="#dc2626"/>',
        propSvg: '<rect x="26" y="22" width="6" height="2" fill="#e2e8f0"/><rect x="28" y="20" width="2" height="6" fill="#e2e8f0"/><rect x="28" y="22" width="2" height="2" fill="#0f172a"/>',
        carExtra: '<rect x="39" y="23" width="5" height="5" fill="#ef4444"/><rect x="41" y="24" width="2" height="2" fill="#ffffff"/>'
      },
      {
        color: "#0ea5e9", delay: "1.08s",
        hair: "#78350f", hairHi: "#b45309", outfit: "#92400e", outfitDark: "#78350f", accent: "#fef08a", pants: "#1e3a8a", shoe: "#451a03",
        car: "#0284c7", carDark: "#0c4a6e", carHi: "#38bdf8", rim: "#fef08a",
        hatSvg: '<rect x="9" y="8" width="16" height="6" fill="#78350f"/><rect x="10" y="10" width="5" height="4" fill="#bae6fd"/><rect x="19" y="10" width="5" height="4" fill="#bae6fd"/><rect x="15" y="11" width="4" height="2" fill="#facc15"/><rect x="11" y="11" width="2" height="1" fill="#ffffff"/><rect x="20" y="11" width="2" height="1" fill="#ffffff"/>',
        outfitExtra: '<rect x="10" y="24" width="14" height="3" fill="#fef3c7"/><rect x="5" y="24" width="6" height="2" fill="#ffffff"/><rect x="3" y="25" width="4" height="2" fill="#e2e8f0"/>',
        propSvg: '<rect x="26" y="24" width="6" height="2" fill="#facc15"/><rect x="28" y="22" width="2" height="6" fill="#fde047"/>',
        carExtra: '<rect x="38" y="20" width="6" height="9" fill="#38bdf8"/><rect x="40" y="22" width="3" height="3" fill="#fef08a"/>'
      }
    ];

    function renderHeroLeaderShowcase(headingEl, podium) {
      const bp = buildLeaderTournamentBlueprint();
      if (headingEl) {
        headingEl.innerHTML = `
          <span>🧢 LEADER EXHIBITION ｜ 個性派指導者レース</span>
          <span class="podium-heading-sub">${escapeHtml(bp.formatText)}</span>
        `;
      }
      podium.className = "hero-custom-showcase fv-showcase-fade";
      podium.innerHTML = `
        <div class="px-leader-intro">
          🌟 各団の個性豊かな指導者たちが自慢のマシンでガチンコ対決！チームの「推し指導者」を応援してボーナスptを狙おう！
        </div>
        <div class="px-leader-grid">
          ${PIXEL_LEADER_ROSTER.map(ch => `
            <div class="px-leader-card" style="--px-col:${ch.color}; --px-del:${ch.delay};">
              <div class="px-leader-sprite-stage">${getPixelLeaderCharacterSvg(ch)}</div>
            </div>
          `).join("")}
        </div>
      `;
    }

    function renderHeroAnnounceShowcase(headingEl, podium) {
      if (headingEl) {
        headingEl.innerHTML = `
          <span>🎙️ 大会アナウンス ｜ 開催にあたり・保護者の皆さまへ</span>
          <span class="podium-heading-sub">2027奈良パインウッドダービー大会</span>
        `;
      }
      podium.className = "hero-custom-showcase fv-showcase-fade";
      podium.innerHTML = `
        <div class="fv-announce-banner-grid">
          <div class="fv-announce-chip-card">
            <div class="fv-announce-chip-title">🎙️ 大会長から一言：開催にあたり</div>
            <div class="fv-announce-chip-sub">大会開催のご挨拶を下のボードに掲載しています。</div>
          </div>
          <div class="fv-announce-chip-card is-parents">
            <div class="fv-announce-chip-title">👨‍👩‍👧‍👦 スカウト保護者の皆さまへ</div>
            <div class="fv-announce-chip-sub">子どもたちの成長とボーイスカウト活動・指導者としての関わり方をご案内しています。</div>
          </div>
        </div>
      `;
    }

    function renderTopThreeAndBanner() {
      const banner = document.getElementById("heroShowcaseBanner");
      const headingEl = document.getElementById("heroShowcaseHeading");
      const podium = document.getElementById("topThreeShowcase");
      if (!podium) return;

      const activeTab = getActiveTabName();
      if (banner) {
        banner.classList.remove(
          "banner-mode-ranking",
          "banner-mode-team",
          "banner-mode-design",
          "banner-mode-entries",
          "banner-mode-history",
          "banner-mode-leader",
          "banner-mode-announce",
          "banner-mode-input"
        );
        banner.classList.add(`banner-mode-${activeTab}`);
      }

      switch (activeTab) {
        case "team":
          renderHeroTeamTop3(headingEl, podium);
          break;
        case "design":
          renderHeroDesignShowcase(headingEl, podium);
          break;
        case "entries":
          renderHeroEntriesCover(headingEl, podium);
          break;
        case "history":
          renderHeroLatestRaceResult(headingEl, podium);
          break;
        case "leader":
          renderHeroLeaderShowcase(headingEl, podium);
          break;
        case "announce":
          renderHeroAnnounceShowcase(headingEl, podium);
          break;
        default:
          renderHeroRankingTop3(headingEl, podium);
          break;
      }
    }

    function renderIndividualRanking() {
      const sortedAll = getSortedParticipants();
      const rankMap = buildCompetitionRankMap(sortedAll);

      const filtered = sortedAll.filter(p => matchesDivision(p, selectedDivision));
      const isMobileScrollView = typeof window !== "undefined" && window.innerWidth <= 768;

      const totalFiltered = filtered.length;
      const mobileMaxItems = Math.min(50, totalFiltered);
      const totalPages = Math.max(1, Math.ceil(totalFiltered / RANKING_PAGE_SIZE));
      if (rankingCurrentPage > totalPages) rankingCurrentPage = totalPages;
      if (rankingCurrentPage < 1) rankingCurrentPage = 1;

      const startIdx = isMobileScrollView ? 0 : (rankingCurrentPage - 1) * RANKING_PAGE_SIZE;
      const endIdx = isMobileScrollView ? mobileMaxItems : Math.min(startIdx + RANKING_PAGE_SIZE, totalFiltered);
      const pageItems = filtered.slice(startIdx, endIdx);

      const badge = document.getElementById("entryCountBadge");
      if (badge) {
        const divLabel = selectedDivision ? `${selectedDivision}・` : "";
        if (totalFiltered === 0) {
          badge.textContent = `${divLabel}該当 0 / ${appState.participants.length} 台`;
        } else if (isMobileScrollView) {
          badge.textContent = `${divLabel}1〜${endIdx}位スクロール（全${totalFiltered}台）`;
        } else {
          badge.textContent = `${divLabel}${startIdx + 1}〜${endIdx}件目（全${totalFiltered}台）`;
        }
      }

      const renderPaginationHtml = (isBottom) => {
        if (totalFiltered === 0) {
          return `<span class="ranking-page-info">該当するマシンがありません</span>`;
        }
        const scrollFlag = isBottom ? "true" : "false";
        const pageTabsHtml = Array.from({ length: totalPages }, (_, i) => {
          const pNum = i + 1;
          const rangeStart = i * RANKING_PAGE_SIZE + 1;
          const rangeEnd = Math.min((i + 1) * RANKING_PAGE_SIZE, totalFiltered);
          const activeCls = pNum === rankingCurrentPage ? " active" : "";
          return `<button type="button" class="page-nav-btn${activeCls}" onclick="goRankingPage(${pNum}, ${scrollFlag})" title="${rangeStart}〜${rangeEnd}件目">${rangeStart}〜${rangeEnd}</button>`;
        }).join("");

        return `
          <div class="ranking-page-info">📄 ${startIdx + 1}〜${endIdx}人目 / 全${totalFiltered}人（${rankingCurrentPage}/${totalPages}ページ）</div>
          <div class="ranking-page-controls">
            <div class="ranking-page-tabs">${pageTabsHtml}</div>
          </div>
        `;
      };

      const topPager = document.getElementById("rankingPaginationTop");
      const bottomPager = document.getElementById("rankingPaginationBottom");
      if (topPager) topPager.innerHTML = renderPaginationHtml(false);
      if (bottomPager) bottomPager.innerHTML = renderPaginationHtml(true);

      const tbody = document.getElementById("individualTableBody");
      if (!tbody) return;
      if (pageItems.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:18px; color:#64748b; font-weight:800;">条件に一致する参加者がいません</td></tr>`;
        return;
      }
      const maxScore = Math.max(1, ...sortedAll.map(x => getTotalPoints(x)));
      tbody.innerHTML = pageItems.map(p => {
        const r = rankMap.get(p.carNo) || "-";
        const medal = r === 1 ? "🥇" : r === 2 ? "🥈" : r === 3 ? "🥉" : "";
        const topCls = r === 1 ? "is-top1" : r === 2 ? "is-top2" : r === 3 ? "is-top3" : "";
        const rowTopCls = r === 1 ? " rank-row-top1" : r === 2 ? " rank-row-top2" : r === 3 ? " rank-row-top3" : "";
        const clubKey = typeof getLeaderClubKey === "function" ? getLeaderClubKey(p.team) : "default";
        const racePt = Number(p.racePoints ?? p.points ?? 0) || 0;
        const designPt = Number(p.designPoints ?? 0) || 0;
        const totPt = racePt + designPt;
        const scorePct = totPt > 0 ? Math.max(10, Math.round((totPt / maxScore) * 100)) : 0;
        const designSpark = designPt > 0 ? `<span class="rank-design-spark" title="デザイン賞 +${designPt}pt含む">✨</span>` : "";
        const scoreTitle = designPt > 0 ? `レース ${racePt}pt ＋ デザイン賞 ${designPt}pt` : `レース ${racePt}pt`;
        return `
          <tr class="rank-row-club-${clubKey}${rowTopCls}">
            <td class="col-name-first">
              <span class="rank-row-wm rank-row-wm-mobile wm-${clubKey}" aria-hidden="true"></span>
              <div class="rank-first-cell-flex">
                ${renderTableMiniPhotoBtnHtml(p, false)}
                <div class="rank-first-cell-main">
                  <div>${renderClickableName(p.name, p.carNo, p.gender)}</div>
                  <div class="mobile-inline-meta">
                    <div class="mobile-inline-meta-machine"><span class="rank-machine-dot" aria-hidden="true"></span><span>${escapeHtml(p.machine)}</span></div>
                    <div class="mobile-inline-meta-sub"><span class="mobile-inline-meta-tag">${escapeHtml(p.carNo)}</span>${renderClickableTeam(p.team, true)}</div>
                  </div>
                </div>
              </div>
            </td>
            <td class="col-score-second"><span class="rank-score-pill" style="--score-pct:${scorePct}%;" title="${scoreTitle}">${designSpark}<span>${totPt}</span><span class="rank-score-unit">pt</span></span></td>
            <td><span class="rank-pos-badge ${topCls}">${medal}${r}<span class="rank-pos-unit">位</span></span></td>
            <td><span class="rank-machine-text"><span class="rank-machine-dot" aria-hidden="true"></span>${escapeHtml(p.machine)}</span></td>
            <td><span class="rank-carno-chip">${escapeHtml(p.carNo)}</span></td>
            <td class="col-sub-info rank-team-cell">
              <span class="rank-row-wm rank-row-wm-desktop wm-${clubKey}" aria-hidden="true"></span>
              <span>${renderClubLabel(p.team, false)}</span>
            </td>
          </tr>
        `;
      }).join("");
    }

    function renderTeamTable() {
      const grid = document.getElementById("teamCardsGrid");
      if (!grid) return;
      const stats = getTeamStatsSorted();
      const medals = ["🥇", "🥈", "🥉"];
      const rankTags = ["1ST", "2ND", "3RD"];

      grid.innerHTML = stats.map((s, idx) => {
        const r = idx + 1;
        const clubKey = typeof getLeaderClubKey === "function" ? getLeaderClubKey(s.team) : "default";
        const logoFile = getClubLogoFileByTeam(s.team);
        const emblemHtml = logoFile
          ? `<span class="podium-team-emblem c-${clubKey}"><img src="${logoFile}" alt="" onerror="handleTeamEmblemError(this,'${clubKey}')" /></span>`
          : `<span class="podium-team-emblem-fallback c-${clubKey}">🚩</span>`;
        const safeTeamAttr = escapeHtml(s.team).replace(/'/g, "\\'");
        const rankCls = r <= 3 ? `rank-${r}` : `rank-other tclub-${clubKey}`;
        const medalHtml = r <= 3 ? medals[r - 1] : `${r}`;
        const rankTag = r <= 3 ? rankTags[r - 1] : `${r}TH`;
        const rankWm = String(r).padStart(2, "0");

        return `
          <div class="podium-card podium-team-card ${rankCls}" data-rank-wm="${rankWm}" onclick="openTeamProfileModal('${safeTeamAttr}')">
            ${r === 1 ? '<span class="podium-shimmer-line" aria-hidden="true"></span>' : ''}
            <div style="display:flex; align-items:center; gap:9px; min-width:0;">
              <div class="podium-medal-wrap">
                <span class="podium-medal">${medalHtml}</span>
                <span class="podium-rank-tag">${rankTag}</span>
              </div>
              ${emblemHtml}
              <div style="min-width:0;">
                <div class="podium-name">${renderClickableTeam(s.team, false)}</div>
                <div class="podium-meta podium-team-breakdown">
                  <span>レース ${s.raceSum}</span><span>・デザイン ${s.designSum}</span><span>・指導者 +${s.leaderBonus}</span><span>（${s.entrants}人）</span>
                </div>
              </div>
            </div>
            <div class="podium-score is-team-avg"><span>${s.avg.toFixed(2)}</span><span class="podium-score-unit">pt</span></div>
          </div>
        `;
      }).join("");
    }

    let selectedHistoryFilter = "ALL";
    const HISTORY_PAGE_SIZE = 4;
    let historyCurrentPage = 1;

    function selectHistoryFilter(cat) {
      selectedHistoryFilter = cat;
      historyCurrentPage = 1;
      document.querySelectorAll("#historyFilterBar .div-chip").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-hcat") === cat);
      });
      renderHistory();
    }

    function goHistoryPage(pageNum, shouldScroll = false) {
      historyCurrentPage = Math.max(1, Number(pageNum) || 1);
      renderHistory();
      if (shouldScroll) {
        const sec = document.getElementById("tab-history");
        if (sec && typeof sec.scrollIntoView === "function") {
          sec.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    }
    window.goHistoryPage = goHistoryPage;

    function classifyHistoryItem(h) {
      if (h && h.category) return h.category;
      const rid = String((h && h.raceId) || "");
      if (rid.includes("デザイン") || rid.includes("COOL") || rid.includes("CUTE")) return "DESIGN";
      if (rid.includes("指導者")) return "LEADER";
      if (rid.includes("総合チャンピオン")) return "GRAND";
      if (rid.includes("チャンピオン戦")) return "CHAMP";
      if (rid.includes("チャレンジ戦")) return "CHAL";
      return "RACE1";
    }

    function getHistoryMeta(cat) {
      switch (cat) {
        case "CHAMP": return { cls: "hist-champ", badgeCls: "hist-badge-champ", label: "👑 チャンピオン戦" };
        case "CHAL": return { cls: "hist-chal", badgeCls: "hist-badge-chal", label: "🛡️ チャレンジ戦" };
        case "GRAND": return { cls: "hist-grand", badgeCls: "hist-badge-grand", label: "🏆 総合チャンピオン戦" };
        case "DESIGN": return { cls: "hist-design", badgeCls: "hist-badge-design", label: "🎨 デザイン賞" };
        case "LEADER": return { cls: "hist-leader", badgeCls: "hist-badge-leader", label: "🧢 指導者レース" };
        default: return { cls: "hist-race1", badgeCls: "hist-badge-race1", label: "🏎️ 第1レース" };
      }
    }

    function renderHistory() {
      const list = document.getElementById("raceHistoryList");
      if (!list) return;
      const topPager = document.getElementById("historyPaginationTop");
      const bottomPager = document.getElementById("historyPaginationBottom");
      const countBadge = document.getElementById("historyCountBadge");

      const items = Array.isArray(appState.history) ? appState.history : [];
      const filtered = selectedHistoryFilter === "ALL"
        ? items
        : items.filter(h => classifyHistoryItem(h) === selectedHistoryFilter);

      const totalFiltered = filtered.length;
      const totalPages = Math.max(1, Math.ceil(totalFiltered / HISTORY_PAGE_SIZE));
      if (historyCurrentPage > totalPages) historyCurrentPage = totalPages;
      if (historyCurrentPage < 1) historyCurrentPage = 1;

      if (totalFiltered === 0) {
        if (countBadge) countBadge.textContent = "0件";
        if (topPager) { topPager.innerHTML = ""; topPager.style.display = "none"; }
        if (bottomPager) { bottomPager.innerHTML = ""; bottomPager.style.display = "none"; }
        list.innerHTML = `<div class="col-sub-info">該当するレース・表彰履歴はまだありません。</div>`;
        return;
      }

      const startIdx = (historyCurrentPage - 1) * HISTORY_PAGE_SIZE;
      const endIdx = Math.min(startIdx + HISTORY_PAGE_SIZE, totalFiltered);
      const pageItems = filtered.slice(startIdx, endIdx);

      if (countBadge) {
        countBadge.textContent = `${startIdx + 1}〜${endIdx}件目 / 全${totalFiltered}件（4件毎）`;
      }

      const renderHistoryPagerHtml = (scrollFlag) => {
        const prevDisabled = historyCurrentPage <= 1 ? " disabled" : "";
        const nextDisabled = historyCurrentPage >= totalPages ? " disabled" : "";
        const tabsHtml = Array.from({ length: totalPages }, (_, i) => {
          const pNum = i + 1;
          const rStart = i * HISTORY_PAGE_SIZE + 1;
          const rEnd = Math.min((i + 1) * HISTORY_PAGE_SIZE, totalFiltered);
          const activeCls = pNum === historyCurrentPage ? " active" : "";
          return `<button type="button" class="page-nav-btn${activeCls}" onclick="goHistoryPage(${pNum}, ${scrollFlag})" title="${rStart}〜${rEnd}件目">${pNum}（${rStart}〜${rEnd}）</button>`;
        }).join("");

        return `
          <div class="ranking-page-info">📄 ${startIdx + 1}〜${endIdx}件目 / 全${totalFiltered}件（${historyCurrentPage}/${totalPages}ページ）</div>
          <div class="ranking-page-controls">
            <button type="button" class="page-nav-btn"${prevDisabled} onclick="goHistoryPage(${historyCurrentPage - 1}, ${scrollFlag})">◀ 前へ</button>
            <div class="ranking-page-tabs">${tabsHtml}</div>
            <button type="button" class="page-nav-btn"${nextDisabled} onclick="goHistoryPage(${historyCurrentPage + 1}, ${scrollFlag})">次へ ▶</button>
          </div>
        `;
      };

      if (topPager) {
        topPager.style.display = "";
        topPager.innerHTML = renderHistoryPagerHtml(false);
      }
      if (bottomPager) {
        bottomPager.style.display = "";
        bottomPager.innerHTML = renderHistoryPagerHtml(true);
      }

      list.innerHTML = pageItems.map(h => {
        const cat = classifyHistoryItem(h);
        const meta = getHistoryMeta(cat);
        let chipsHtml = "";
        if (Array.isArray(h.placements) && h.placements.length > 0) {
          chipsHtml = `<div class="hist-rank-chips">` + h.placements.map(pl => {
            const rCls = pl.rank === 1 ? "r1" : pl.rank === 2 ? "r2" : pl.rank === 3 ? "r3" : "";
            const pObj = appState.participants.find(x => x.carNo === pl.carNo);
            const nameNode = pObj ? renderClickableName(pl.name, pl.carNo, pObj.gender) : `<span>${escapeHtml(pl.name)}</span>`;
            const extraInfo = (pl.votes !== null && pl.votes !== undefined)
              ? ` [${pl.votes}票]${pl.pts ? ` +${pl.pts}pt` : ""}`
              : (pl.pts !== undefined ? ` +${pl.pts}pt` : "");
            const clubBadge = (cat === "LEADER" && pl.team) ? ` ${getLeaderClubBadgeHtml(pl.team)}` : "";
            return `<span class="hist-rank-pill ${rCls}">${pl.rank}位 ${nameNode}（${escapeHtml(pl.machine)}${escapeHtml(extraInfo)}）${clubBadge}</span>`;
          }).join("") + `</div>`;
        }
        return `
          <div class="history-card ${meta.cls}">
            <div class="history-top">
              <div style="display:flex; align-items:center; flex-wrap:wrap; gap:6px;">
                <span class="pill-tag ${meta.badgeCls}">${meta.label}</span>
                <span>${escapeHtml(h.raceId)}</span>
              </div>
              <div style="display:flex; align-items:center; gap:8px;">
                <span class="col-sub-info">${escapeHtml(h.time || "")}</span>
                <button type="button" class="history-del-btn" onclick="deleteHistoryItem('${escapeHtml(String(h.id))}')">削除</button>
              </div>
            </div>
            ${chipsHtml || `<div class="history-ranks">${escapeHtml(h.summary)}</div>`}
          </div>
        `;
      }).join("");
    }

    let projectorMode = false;
    let projCurrentView = "next";       // "next" | "result" | "cheer"
    let projAutoPlay = true;
    let projViewRemainSec = 12;
    let projResultHoldSec = 18;         // 結果ドーン！の自動表示時間
    let projNextHoldSec = 12;           // 次のレース案内の自動表示時間
    let projCheerHoldSec = 8;           // 応援ステージの自動表示時間
    let projTimerId = null;
    let projBottomMode = "individual";  // "individual" | "team"
    let projBottomRemainSec = 7;
    let projBottomTimerId = null;
    let projLastSeenHistoryId = null;
    let projLastSeenCheerId = null;
    let projManualNextHeatKey = "";
    let projCheerCursor = 0;
    let projBlastTimeoutId = null;

    function exitProjectorMode() {
      if (!projectorMode) return;
      projectorMode = false;
      document.body.classList.remove("projector-mode");
      document.body.classList.remove("swipe-returning");
      document.body.style.transform = "";
      document.body.style.opacity = "";
      const btn = document.getElementById("projectorModeBtn");
      if (btn) {
        btn.textContent = "📽️ 投影モード";
      }
      stopProjectorTimer();
      renderAll();
      showToast("通常画面に戻りました");
    }

    function initProjectorSwipeToExit() {
      // 投影モードの右スワイプ終了・左端離脱防止は統合コントローラ（setupUnifiedOverlaySwipeBack）で一括管理
    }

    function toggleProjectorMode() {
      projectorMode = !projectorMode;
      document.body.classList.toggle("projector-mode", projectorMode);
      const btn = document.getElementById("projectorModeBtn");
      if (btn) {
        btn.textContent = projectorMode ? "✖ 投影モード終了" : "📽️ 投影モード";
      }
      if (projectorMode) {
        if (typeof window.armOverlayHistoryGuard === "function") window.armOverlayHistoryGuard();
        // 現在の最新履歴ID・応援IDを記録（起動直後に古い結果で誤爆しないよう）
        const latestH = (appState.history || [])[0];
        projLastSeenHistoryId = latestH ? String(latestH.id || latestH.raceId || "") : "";
        const cheers = Array.isArray(appState.cheerMessages) ? appState.cheerMessages : [];
        projLastSeenCheerId = cheers.length > 0 ? String(cheers[cheers.length - 1].id || "") : "";

        projCurrentView = "next";
        projViewRemainSec = projNextHoldSec;
        projBottomMode = "individual";
        projBottomRemainSec = 7;
        renderProjectorDashboard();
        setProjectorView("next", false);
        startProjectorTimer();
        showToast("📽️ 投影モードを開始しました（次のレース案内＋結果ドーン演出）");
      } else {
        stopProjectorTimer();
        renderAll();
        showToast("通常画面に戻りました");
      }
    }

    function setProjectorView(viewName, triggerBlast = false) {
      const valid = ["next", "result", "cheer"].includes(viewName) ? viewName : "next";
      projCurrentView = valid;
      if (valid === "result") {
        projViewRemainSec = projResultHoldSec;
      } else if (valid === "cheer") {
        projViewRemainSec = projCheerHoldSec;
      } else {
        projViewRemainSec = projNextHoldSec;
      }

      const stage = document.getElementById("projMainStage");
      if (stage) {
        stage.classList.remove("mode-next", "mode-result", "mode-cheer");
        stage.classList.add(`mode-${valid}`);
      }

      ["next", "result", "cheer"].forEach(v => {
        const pane = document.getElementById(`projView-${v}`);
        if (pane) pane.classList.toggle("active", v === valid);
      });
      document.querySelectorAll("#projStagePills .proj-stage-pill").forEach(pill => {
        pill.classList.toggle("active", pill.getAttribute("data-pview") === valid);
      });

      if (valid === "cheer") {
        renderProjectorCheerStage();
      } else if (valid === "next") {
        renderProjectorNextRaceStage();
      } else if (valid === "result") {
        renderProjectorResultBlastStage();
        if (triggerBlast) {
          triggerProjectorResultBlastFx();
        }
      }
      updateProjectorCountdownLabel();
    }
    window.setProjectorView = setProjectorView;

    // 旧ボタン互換用（念のため残す）
    function goProjectorSlide(index) {
      const map = ["next", "result", "cheer"];
      setProjectorView(map[index] || "next", index === 1);
    }
    function stepProjectorSlide(delta) {
      const map = ["next", "result", "cheer"];
      const cur = Math.max(0, map.indexOf(projCurrentView));
      const next = map[(cur + delta + map.length) % map.length];
      setProjectorView(next, next === "result");
    }

    function triggerProjectorResultBlastFx() {
      const stage = document.getElementById("projMainStage");
      const confLayer = document.getElementById("projConfettiLayer");
      if (!stage) return;
      stage.classList.remove("is-blasting");
      void stage.offsetWidth;
      stage.classList.add("is-blasting");

      if (confLayer) {
        const colors = ["#fde047", "#f59e0b", "#f43f5e", "#38bdf8", "#4ade80", "#e879f9", "#ffffff"];
        const pieces = Array.from({ length: 28 }, (_, i) => {
          const left = Math.round((i / 28) * 96 + (Math.random() * 4));
          const dur = (2.1 + Math.random() * 1.6).toFixed(2);
          const delay = (Math.random() * 0.45).toFixed(2);
          const drift = Math.round((Math.random() - 0.5) * 180);
          const rot = Math.round(360 + Math.random() * 540);
          const bg = colors[i % colors.length];
          return `<span class="proj-confetti-piece" style="left:${left}%; background:${bg}; --cf-dur:${dur}s; --cf-delay:${delay}s; --cf-drift:${drift}px; --cf-rot:${rot}deg;"></span>`;
        }).join("");
        confLayer.innerHTML = pieces;
      }

      if (projBlastTimeoutId) clearTimeout(projBlastTimeoutId);
      projBlastTimeoutId = setTimeout(() => {
        if (stage) stage.classList.remove("is-blasting");
      }, 3600);
    }

    function toggleProjectorAutoPlay() {
      projAutoPlay = !projAutoPlay;
      const btn = document.getElementById("projPlayPauseBtn");
      if (btn) {
        btn.textContent = projAutoPlay ? "🔄 自動演出 ON" : "⏸ 画面固定中";
        btn.classList.toggle("is-auto-on", projAutoPlay);
      }
      if (projAutoPlay) {
        projViewRemainSec = projCurrentView === "result" ? projResultHoldSec : (projCurrentView === "cheer" ? projCheerHoldSec : projNextHoldSec);
        startProjectorTimer();
      } else {
        // 下段のTOP3交互切替だけは軽く止めず、メインだけ固定する
      }
      updateProjectorCountdownLabel();
    }

    function changeProjectorInterval() {
      updateProjectorCountdownLabel();
    }

    function updateProjectorCountdownLabel() {
      const lbl = document.getElementById("projCountdownLabel");
      if (!lbl) return;
      if (!projAutoPlay) {
        lbl.textContent = "画面固定";
        return;
      }
      if (projCurrentView === "result") {
        lbl.textContent = `結果演出 ${projViewRemainSec}秒`;
      } else if (projCurrentView === "cheer") {
        lbl.textContent = `応援表示 ${projViewRemainSec}秒`;
      } else {
        lbl.textContent = `次レース ${projViewRemainSec}秒`;
      }
    }

    function setProjectorBottomMode(mode) {
      projBottomMode = mode === "team" ? "team" : "individual";
      projBottomRemainSec = 7;
      renderProjectorBottomTop3();
    }
    window.setProjectorBottomMode = setProjectorBottomMode;

    function startProjectorTimer() {
      stopProjectorTimer();
      if (!projectorMode) return;
      projTimerId = setInterval(() => {
        if (!projectorMode) return;
        // 下段 TOP3 個人⇄チーム 交互切替（7秒ごと）
        projBottomRemainSec -= 1;
        if (projBottomRemainSec <= 0) {
          projBottomMode = projBottomMode === "individual" ? "team" : "individual";
          projBottomRemainSec = 7;
          renderProjectorBottomTop3();
        }

        // メインステージ自動切替
        if (!projAutoPlay) return;
        projViewRemainSec -= 1;
        if (projViewRemainSec <= 0) {
          if (projCurrentView === "result") {
            setProjectorView("next", false);
          } else if (projCurrentView === "next") {
            projCheerCursor += 1;
            setProjectorView("cheer", false);
          } else {
            setProjectorView("next", false);
          }
        } else {
          updateProjectorCountdownLabel();
        }
      }, 1000);
    }

    function stopProjectorTimer() {
      if (projTimerId) {
        clearInterval(projTimerId);
        projTimerId = null;
      }
      if (projBottomTimerId) {
        clearInterval(projBottomTimerId);
        projBottomTimerId = null;
      }
    }

    function handleProjectorRacePickChange() {
      const sel = document.getElementById("projNextRaceSelect");
      projManualNextHeatKey = sel ? sel.value : "";
      renderProjectorNextRaceStage();
    }
    window.handleProjectorRacePickChange = handleProjectorRacePickChange;

    // 進行順に沿って「未実施レース候補一覧」を構築
    function collectAllUpcomingProjectorHeats() {
      const list = [];
      const histIds = new Set((appState.history || []).map(h => String(h.raceId || "")));
      const divs = ["ビーバー", "うさぎ", "しか", "くま"];

      // 1. 各部門 第1レース
      divs.forEach(divName => {
        const bp = buildDivisionRaceBlueprint(divName);
        if (!bp || bp.scoutCount === 0 || !bp.stages.R1) return;
        bp.stages.R1.heats.forEach(h => {
          list.push({
            heatKey: h.heatKey,
            raceId: h.raceId,
            divName,
            stageLabel: `${divName}部門・第1レース`,
            isLeaderRace: false,
            isDone: histIds.has(h.raceId),
            scoutSlots: h.scoutSlots,
            shikakuSlots: h.shikakuSlots,
            plan: (appState.racePlans && appState.racePlans[h.heatKey]) || null
          });
        });
      });

      // 2. 各部門 チャレンジ戦・チャンピオン戦（R1 -> R2）
      ["CHAL_R1", "CHAMP_R1", "CHAL_R2", "CHAMP_R2"].forEach(stKey => {
        divs.forEach(divName => {
          const bp = buildDivisionRaceBlueprint(divName);
          if (!bp || bp.scoutCount === 0 || !bp.stages[stKey]) return;
          const stObj = bp.stages[stKey];
          stObj.heats.forEach(h => {
            list.push({
              heatKey: h.heatKey,
              raceId: h.raceId,
              divName,
              stageLabel: `${divName}部門・${stObj.label.replace(/^[①②③👑🛡️]\s*/, "")}`,
              isLeaderRace: false,
              isDone: histIds.has(h.raceId),
              scoutSlots: h.scoutSlots,
              shikakuSlots: h.shikakuSlots,
              plan: (appState.racePlans && appState.racePlans[h.heatKey]) || null
            });
          });
        });
      });

      // 3. 指導者エキシビションレース
      const lbp = buildLeaderTournamentBlueprint();
      if (lbp && lbp.stages) {
        Object.values(lbp.stages).forEach(stObj => {
          stObj.heats.forEach(h => {
            const done = Boolean(appState.leaderMatches && appState.leaderMatches[h.matchName] && Array.isArray(appState.leaderMatches[h.matchName].placements) && appState.leaderMatches[h.matchName].placements.length > 0);
            list.push({
              heatKey: h.heatKey,
              raceId: h.matchName,
              divName: "指導者",
              stageLabel: `🧢 指導者エキシビションレース`,
              isLeaderRace: true,
              isDone: done,
              scoutSlots: h.slots,
              shikakuSlots: 0,
              plan: (appState.leaderRacePlans && appState.leaderRacePlans[h.heatKey]) || null
            });
          });
        });
      }

      // 4. 総合チャンピオン戦
      const gbp = buildDivisionRaceBlueprint("総合");
      if (gbp && gbp.stages && gbp.stages.GRAND) {
        gbp.stages.GRAND.heats.forEach(h => {
          list.push({
            heatKey: h.heatKey,
            raceId: h.raceId,
            divName: "総合",
            stageLabel: "🏆 各部門優勝4台・総合チャンピオン戦",
            isLeaderRace: false,
            isDone: histIds.has(h.raceId),
            scoutSlots: 4,
            shikakuSlots: 0,
            plan: (appState.racePlans && appState.racePlans[h.heatKey]) || null
          });
        });
      }

      return list;
    }

    function syncProjectorNextRacePicker(allHeats) {
      const sel = document.getElementById("projNextRaceSelect");
      if (!sel) return;
      const unrun = allHeats.filter(h => !h.isDone);
      const prevVal = projManualNextHeatKey;
      const opts = [`<option value="">🚦 自動（次の未実施：${unrun[0] ? escapeHtml(unrun[0].raceId) : "全レース終了"}）</option>`];
      allHeats.forEach(h => {
        const mark = h.isDone ? "✓済 " : "▶ ";
        opts.push(`<option value="${escapeHtml(h.heatKey)}">${mark}${escapeHtml(h.raceId)}</option>`);
      });
      sel.innerHTML = opts.join("");
      sel.value = prevVal && allHeats.some(h => h.heatKey === prevVal) ? prevVal : "";
    }

    function buildProjFallbackIllustrationHtml(prepCls, showLabel = false) {
      const lbl = showLabel ? `<span class="proj-prep-label">マシン写真準備中</span>` : "";
      return `<div class="${prepCls || "proj-lane-prep"}">${getPodiumMiniRaceCarSvgHtml()}${lbl}</div>`;
    }

    function handleProjPhotoError(imgEl, prepCls, showLabel = false) {
      if (!imgEl || !imgEl.parentNode) return;
      const wrap = document.createElement("div");
      wrap.className = prepCls || "proj-lane-prep";
      wrap.innerHTML = getPodiumMiniRaceCarSvgHtml() + (showLabel ? `<span class="proj-prep-label">マシン写真準備中</span>` : "");
      imgEl.replaceWith(wrap);
    }
    window.handleProjPhotoError = handleProjPhotoError;

    function resolveProjPersonPhotoHtml(person, imgCls, prepCls, showLabel = false) {
      const rawPhoto = person && typeof getPhotoPath === "function" ? getPhotoPath(person) : (person?.photo || person?.photoUrl || "");
      const hasActual = person && typeof hasActualMachinePhotoData === "function"
        ? hasActualMachinePhotoData(person)
        : (typeof isValidMachinePhotoUrl === "function" && isValidMachinePhotoUrl(rawPhoto) && (String(rawPhoto).startsWith("data:image/") || String(rawPhoto).startsWith("blob:") || /^https?:\/\//i.test(String(rawPhoto))));
      if (hasActual && rawPhoto) {
        const safeCls = String(prepCls || "proj-lane-prep").replace(/[^a-zA-Z0-9_-]/g, "");
        return `<img class="${imgCls}" src="${escapeHtml(rawPhoto)}" alt="${escapeHtml(person?.machine || "")}" onerror="handleProjPhotoError(this,'${safeCls}',${showLabel ? "true" : "false"})" />`;
      }
      return buildProjFallbackIllustrationHtml(prepCls, showLabel);
    }

    function renderProjectorNextRaceStage() {
      const box = document.getElementById("projNextRaceStage");
      if (!box) return;
      const allHeats = collectAllUpcomingProjectorHeats();
      syncProjectorNextRacePicker(allHeats);

      const unrun = allHeats.filter(h => !h.isDone);
      let targetHeat = null;
      if (projManualNextHeatKey) {
        targetHeat = allHeats.find(h => h.heatKey === projManualNextHeatKey) || null;
      }
      if (!targetHeat) {
        targetHeat = unrun[0] || null;
      }

      if (!targetHeat) {
        box.innerHTML = `
          <div style="text-align:center; padding:34px 16px;">
            <span class="proj-next-kicker">🏁 ALL RACES FINISHED</span>
            <h2 class="proj-next-title" style="margin-top:12px;">全レースが終了しました！</h2>
            <p style="font-size:1.15rem; color:#cbd5e1; font-weight:800; margin-top:8px;">たくさんの熱い走りとご声援、ありがとうございました！表彰式をお楽しみに！</p>
          </div>
        `;
        return;
      }

      const totalLanes = Math.max(1, Math.min(4, (targetHeat.scoutSlots || 0) + (targetHeat.shikakuSlots || 0)));
      const lanes = (targetHeat.plan && Array.isArray(targetHeat.plan.lanes)) ? targetHeat.plan.lanes : [];
      const remainCount = unrun.length;
      const statusBadge = targetHeat.isDone
        ? `✓ 実施済み（再表示）`
        : `残り未実施 ${remainCount} 試合`;

      const laneCardsHtml = Array.from({ length: totalLanes }, (_, idx) => {
        const laneNo = idx + 1;
        const isShikakuSlot = !targetHeat.isLeaderRace && idx >= (targetHeat.scoutSlots || 4);
        const carNo = lanes[idx] || "";
        const found = carNo ? findPersonByCarNo(carNo) : null;
        const person = found ? found.person : null;
        const isShikaku = isShikakuSlot || (found && found.isLeader && !targetHeat.isLeaderRace);
        const slotTag = isShikaku
          ? `<span class="proj-lane-tag shikaku">⚡ 刺客マシン</span>`
          : (carNo ? `<span class="proj-lane-tag">${escapeHtml(carNo)}</span>` : `<span class="proj-lane-tag">待機中</span>`);

        if (!person) {
          return `
            <div class="proj-lane-card lane-${laneNo}${isShikaku ? " is-shikaku" : ""}">
              <div class="proj-lane-top">
                <span class="proj-lane-num">LANE ${laneNo}</span>
                ${slotTag}
              </div>
              <div class="proj-lane-empty">
                <div style="font-size:2rem;">${isShikaku ? "⚡" : "🏎️"}</div>
                <div>${isShikaku ? "刺客マシン 抽選中！" : "出走レーン 準備中"}</div>
                <div style="font-size:0.76rem; color:#64748b;">スタート台へ集合してください</div>
              </div>
            </div>
          `;
        }

        const namePill = renderProjNamePill(person.name, person.gender, person.carNo);
        return `
          <div class="proj-lane-card lane-${laneNo}${isShikaku ? " is-shikaku" : ""}">
            <div class="proj-lane-top">
              <span class="proj-lane-num">LANE ${laneNo}</span>
              ${slotTag}
            </div>
            <div class="proj-lane-media">
              ${resolveProjPersonPhotoHtml(person, "proj-lane-photo", "proj-lane-prep", true)}
            </div>
            <div class="proj-lane-body">
              <div class="proj-lane-name">${namePill}</div>
              <div class="proj-lane-machine">${escapeHtml(person.machine || "-")}</div>
              <div class="proj-lane-team">${renderClubLabel(person.team, true, "font-size:0.84rem;")}</div>
            </div>
          </div>
        `;
      }).join("");

      box.innerHTML = `
        <div class="proj-next-header">
          <div>
            <span class="proj-next-kicker">🚦 NEXT RACE ｜ まもなく出走！</span>
            <h2 class="proj-next-title">${escapeHtml(targetHeat.raceId)}</h2>
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
            <span class="proj-next-meta-pill">${escapeHtml(targetHeat.stageLabel)}</span>
            <span class="proj-next-meta-pill" style="color:#fde047; border-color:rgba(250,204,21,0.45);">${escapeHtml(statusBadge)}</span>
          </div>
        </div>
        <div class="proj-next-lanes-grid lanes-count-${totalLanes}">
          ${laneCardsHtml}
        </div>
      `;
    }

    function buildProjectorResultBlastHtml() {
      const latest = (appState.history || [])[0];
      if (!latest || !Array.isArray(latest.placements) || latest.placements.length === 0) {
        return `
          <div style="text-align:center; padding:42px 16px;">
            <span class="proj-result-kicker">🏁 READY FOR RACE RESULT</span>
            <h2 class="proj-result-race-title" style="margin-top:14px;">レース結果 入力待機中</h2>
            <p style="font-size:1.08rem; color:#cbd5e1; font-weight:800; margin-top:8px;">結果が登録されると、ここに1位の選手がドーン！と華やかに表示されます。</p>
          </div>
        `;
      }

      const cat = classifyHistoryItem(latest);
      const meta = getHistoryMeta(cat);
      const sortedPls = latest.placements.slice().sort((a, b) => (Number(a.rank) || 99) - (Number(b.rank) || 99));
      const minRank = Number(sortedPls[0].rank) || 1;
      const winners = sortedPls.filter(pl => (Number(pl.rank) || 99) === minRank);
      const runners = sortedPls.filter(pl => (Number(pl.rank) || 99) !== minRank).slice(0, 3);

      const firstW = winners[0];
      const wFound = firstW && firstW.carNo ? findPersonByCarNo(firstW.carNo) : null;
      const wPerson = wFound ? wFound.person : firstW;
      const wGender = wPerson ? (wPerson.gender || getGenderByCarNo(firstW.carNo)) : "";

      const winnerNamesHtml = winners.map(w => {
        const pf = w.carNo ? findPersonByCarNo(w.carNo) : null;
        const g = pf && pf.person ? pf.person.gender : getGenderByCarNo(w.carNo);
        return renderProjNamePill(w.name, g, w.carNo);
      }).join(" & ");

      const winnerMachineText = winners.map(w => w.machine || "").filter(Boolean).join(" ／ ");
      const winnerTeamHtml = winners.length === 1
        ? renderClubLabel(firstW.team || (wPerson && wPerson.team) || "", true, "font-size:0.98rem;")
        : escapeHtml(winners.map(w => w.team || "").filter(Boolean).join(" ／ "));

      let ptsValText = "1ST!";
      let ptsSubText = "WINNER";
      if (cat === "DESIGN" && firstW.votes !== null && firstW.votes !== undefined) {
        ptsValText = `${firstW.votes}票`;
        ptsSubText = firstW.pts ? `最優秀 +${firstW.pts}pt` : "DESIGN WINNER";
      } else if (firstW.pts !== undefined && firstW.pts !== null && Number(firstW.pts) > 0) {
        ptsValText = `+${firstW.pts} pt`;
        ptsSubText = "GET POINTS!";
      } else if (cat === "LEADER") {
        ptsValText = "1位突破！";
        ptsSubText = "LEADER RACE";
      }

      const crownLabel = cat === "DESIGN"
        ? (winners.length > 1 ? "👑 同率 最優秀デザイン賞" : "👑 最優秀デザイン賞")
        : (winners.length > 1 ? "👑 同率 1ST PLACE" : "👑 1ST PLACE ・ WINNER!");

      const runnersHtml = runners.length > 0 ? `
        <div class="proj-runners-row">
          ${runners.map(pl => {
            const rk = Number(pl.rank) || 2;
            const rCls = rk === 2 ? "r2" : (rk === 3 ? "r3" : "r4");
            const medal = rk === 2 ? "🥈 2位" : (rk === 3 ? "🥉 3位" : `🏁 ${rk}位`);
            const pf = pl.carNo ? findPersonByCarNo(pl.carNo) : null;
            const pObj = pf ? pf.person : pl;
            const g = pObj ? (pObj.gender || getGenderByCarNo(pl.carNo)) : "";
            const imgHtml = resolveProjPersonPhotoHtml(pObj, "proj-runner-mini-img", "proj-runner-mini-prep", false);
            let rPts = "";
            if (cat === "DESIGN" && pl.votes !== null && pl.votes !== undefined) {
              rPts = `${pl.votes}票`;
            } else if (pl.pts !== undefined && pl.pts !== null && Number(pl.pts) > 0) {
              rPts = `+${pl.pts}pt`;
            }
            return `
              <div class="proj-runner-card ${rCls}">
                <div class="proj-runner-left">
                  <span class="proj-runner-rank-badge">${medal}</span>
                  ${imgHtml}
                  <div style="min-width:0;">
                    <div class="proj-runner-name">${renderProjNamePill(pl.name, g, pl.carNo)}</div>
                    <div class="proj-runner-meta">${escapeHtml(pl.machine || "")}</div>
                  </div>
                </div>
                ${rPts ? `<div class="proj-runner-pts">${escapeHtml(rPts)}</div>` : ""}
              </div>
            `;
          }).join("")}
        </div>
      ` : "";

      return `
        <div class="proj-result-header">
          <div style="display:flex; align-items:center; flex-wrap:wrap; gap:10px;">
            <span class="proj-result-kicker">💥 OFFICIAL RESULT ｜ 結果発表！</span>
            <h2 class="proj-result-race-title">${escapeHtml(latest.raceId)}</h2>
            <span class="pill-tag ${meta.badgeCls}">${meta.label}</span>
          </div>
          <span style="font-size:0.9rem; color:#fde047; font-weight:900;">${escapeHtml(latest.time || "")} 確定</span>
        </div>

        <div class="proj-winner-hero">
          <div class="proj-winner-photo-frame">
            ${resolveProjPersonPhotoHtml(wPerson, "proj-lane-photo", "proj-lane-prep", true)}
          </div>
          <div class="proj-winner-info">
            <div class="proj-winner-crown-row">${crownLabel}</div>
            <div class="proj-winner-name">${winnerNamesHtml}</div>
            <div class="proj-winner-machine">🏎️ ${escapeHtml(winnerMachineText)}</div>
            <div class="proj-winner-team">${winnerTeamHtml}</div>
          </div>
          <div class="proj-winner-pts-box">
            <div class="proj-winner-pts-val">${escapeHtml(ptsValText)}</div>
            <div class="proj-winner-pts-sub">${escapeHtml(ptsSubText)}</div>
          </div>
        </div>

        ${runnersHtml}
      `;
    }

    
    function renderProjectorResultBlastStage() {
      const box = document.getElementById("projResultBlastStage");
      if (!box) return;
      box.innerHTML = buildProjectorResultBlastHtml();
    }

    function renderProjectorCheerStage() {
      const box = document.getElementById("projCheerFullStage");
      if (!box) return;
      const list = Array.isArray(appState.cheerMessages) ? appState.cheerMessages : [];
      if (list.length === 0) {
        box.innerHTML = `
          <span class="proj-cheer-kicker">💌 CHEER MESSAGE SPOTLIGHT</span>
          <div class="proj-cheer-big-msg">みんなの熱い応援メッセージを募集中！</div>
          <div class="proj-cheer-sender-row">📱 スマホの「💌 応援メッセージを送る」から会場スクリーンへリアルタイムに届きます！</div>
        `;
        return;
      }

      const idx = ((projCheerCursor % list.length) + list.length) % list.length;
      const current = list[idx];
      const others = list.filter((_, i) => i !== idx).slice(-3).reverse();

      const recentStripHtml = others.length > 0 ? `
        <div class="proj-cheer-recent-strip">
          ${others.map(c => `
            <div class="proj-cheer-mini-card">
              <div>「${escapeHtml(c.message || "")}」</div>
              <div class="proj-cheer-mini-from">💌 ${escapeHtml(c.sender || "応援サポーター")}${c.target ? ` → ${escapeHtml(c.target)}` : ""}</div>
            </div>
          `).join("")}
        </div>
      ` : "";

      box.innerHTML = `
        <span class="proj-cheer-kicker">💌 みんなの応援メッセージ（${idx + 1} / ${list.length}）</span>
        ${current.target ? `<div class="proj-cheer-target-pill">📣 ${escapeHtml(current.target)} へ！</div>` : ""}
        <div class="proj-cheer-big-msg">「${escapeHtml(current.message || "")}」</div>
        <div class="proj-cheer-sender-row">
          <span>💖 ${escapeHtml(current.sender || "応援サポーター")} より</span>
          ${current.createdAt ? `<span style="opacity:0.75; font-size:0.86rem;">（${escapeHtml(current.createdAt)}）</span>` : ""}
        </div>
        ${recentStripHtml}
      `;
    }

    function renderProjectorBottomTop3() {
      const body = document.getElementById("projBottomTop3Body");
      const pillInd = document.getElementById("projDockPillInd");
      const pillTeam = document.getElementById("projDockPillTeam");
      const indEl = document.getElementById("projDockIndicator");
      if (!body) return;

      const isInd = projBottomMode === "individual";
      if (pillInd) pillInd.classList.toggle("active", isInd);
      if (pillTeam) pillTeam.classList.toggle("active", !isInd);
      if (indEl) indEl.textContent = isInd ? "個人TOP3 表示中（次はチームTOP3）" : "チームTOP3 表示中（次は個人TOP3）";

      const medals = ["🥇", "🥈", "🥉"];

      if (isInd) {
        const sortedAll = getSortedParticipants();
        const rankMap = buildCompetitionRankMap(sortedAll);
        const top3 = sortedAll.slice(0, 3);
        body.innerHTML = `<div class="proj-dock-grid">` + top3.map((p, idx) => {
          const r = rankMap.get(p.carNo) || (idx + 1);
          const photoHtml = resolveProjPersonPhotoHtml(p, "proj-top3-photo", "proj-top3-prep", false);
          return `
            <div class="proj-top3-card rank-${idx + 1}">
              <div class="proj-top3-left">
                <span class="proj-top3-medal">${medals[idx] || `${r}位`}</span>
                ${photoHtml}
                <div style="min-width:0;">
                  <div class="proj-top3-name">${renderProjNamePill(p.name, p.gender, p.carNo)}</div>
                  <div class="proj-top3-sub">${escapeHtml(p.machine || "")} ／ ${renderClubLabel(p.team, true, "font-size:0.76rem;")}</div>
                </div>
              </div>
              <div class="proj-top3-score">${getTotalPoints(p)}<span style="font-size:0.78rem; margin-left:2px;">pt</span></div>
            </div>
          `;
        }).join("") + `</div>`;
      } else {
        const stats = getTeamStatsSorted().slice(0, 3);
        body.innerHTML = `<div class="proj-dock-grid">` + stats.map((s, idx) => {
          return `
            <div class="proj-top3-card rank-${idx + 1}">
              <div class="proj-top3-left">
                <span class="proj-top3-medal">${medals[idx] || `${idx + 1}位`}</span>
                <div style="min-width:0;">
                  <div class="proj-top3-name">${renderClubLabel(s.team, true, "font-size:1.06rem; font-weight:900;")}</div>
                  <div class="proj-top3-sub">総合 ${s.total}pt ÷ ${s.entrants}人（指導者+${s.leaderBonus}）</div>
                </div>
              </div>
              <div class="proj-top3-score is-team">${s.avg.toFixed(2)}<span style="font-size:0.74rem; margin-left:2px;">pt</span></div>
            </div>
          `;
        }).join("") + `</div>`;
      }
    }

    function renderProjectorDashboard() {
      if (!projectorMode) return;

      // 新しいレース結果（またはデザイン賞・指導者レース）の登録を検知したら即「ドーン！」演出へ自動割り込み
      const latestH = (appState.history || [])[0];
      const latestHId = latestH ? String(latestH.id || latestH.raceId || "") : "";
      const hasNewResult = Boolean(latestHId && latestHId !== projLastSeenHistoryId);

      // 新しい応援メッセージの到着を検知
      const cheers = Array.isArray(appState.cheerMessages) ? appState.cheerMessages : [];
      const latestC = cheers.length > 0 ? cheers[cheers.length - 1] : null;
      const latestCId = latestC ? String(latestC.id || "") : "";
      const hasNewCheer = Boolean(latestCId && latestCId !== projLastSeenCheerId);

      if (hasNewResult) {
        projLastSeenHistoryId = latestHId;
        if (latestCId) projLastSeenCheerId = latestCId;
        renderProjectorBottomTop3();
        setProjectorView("result", true);
        return;
      }

      if (hasNewCheer) {
        projLastSeenCheerId = latestCId;
        projCheerCursor = Math.max(0, cheers.length - 1);
        // 結果ドーン演出中でなければ、新着応援メッセージを全体表示へ割り込み
        if (projAutoPlay && projCurrentView !== "result") {
          renderProjectorBottomTop3();
          setProjectorView("cheer", false);
          return;
        }
      }

      // 通常再描画（現在表示中のメインビュー＋下段TOP3）
      if (projCurrentView === "next") {
        renderProjectorNextRaceStage();
      } else if (projCurrentView === "result") {
        renderProjectorResultBlastStage();
      } else {
        renderProjectorCheerStage();
      }
      renderProjectorBottomTop3();
      updateProjectorCountdownLabel();
    }

    function openFirebaseModal() {
      if (typeof window.armOverlayHistoryGuard === "function") window.armOverlayHistoryGuard();
      const u = document.getElementById("fbUrlInput");
      const r = document.getElementById("fbRoomInput");
      if (u) u.value = getFbUrl();
      if (r) r.value = getFbRoom();
      document.getElementById("firebaseModal")?.classList.add("open");
    }
    function closeFirebaseModal() {
      document.getElementById("firebaseModal")?.classList.remove("open");
    }
    function saveFirebaseConfig() {
      const u = (document.getElementById("fbUrlInput")?.value || "").trim().replace(/\/+$/, "");
      const r = (document.getElementById("fbRoomInput")?.value || "").trim();
      if (u) localStorage.setItem(STORAGE_FB_URL, u);
      if (r) localStorage.setItem(STORAGE_FB_ROOM, r);
      closeFirebaseModal();
      lastRemoteUpdatedAt = 0;
      startSyncLoop();
      showToast("接続先を更新しました");
    }

    function copyShareUrl() {
      const base = `${window.location.origin}${window.location.pathname}`;
      const url = `${base}?room=${encodeURIComponent(getFbRoom())}`;
      navigator.clipboard?.writeText(url).then(() => showToast("共有リンクをコピーしました")).catch(() => showToast(url));
    }

    function saveOperatorModalText() {}
    function clearOperatorModalText() {}
    function renderRuleModalNotice() {
      // 大会アナウンスモーダル文言編集機能は削除済み
    }
    function updateDataModeBadge() {
      const badge = document.getElementById("dataModeStatusBadge");
      if (!badge) return;
      const scoutCnt = (appState.participants || []).length;
      const leaderCnt = (appState.leaders || []).length;
      const hasAnyPoints = (appState.participants || []).some(p => (Number(p.racePoints) || 0) > 0 || (Number(p.designPoints) || 0) > 0);
      const hasHistory = Array.isArray(appState.history) && appState.history.length > 0;
      const hasDesign = Array.isArray(appState.designEntries) && appState.designEntries.length > 0;
      const hasLeaderMatches = appState.leaderMatches && Object.keys(appState.leaderMatches).length > 0;
      const hasLeaderBonus = appState.teamLeaderBonus && Object.values(appState.teamLeaderBonus).some(v => (Number(v) || 0) > 0);
      if (!hasAnyPoints && !hasHistory && !hasDesign && !hasLeaderMatches && !hasLeaderBonus) {
        badge.textContent = `🟢 本番待機中（名簿 ${scoutCnt}＋${leaderCnt}台・全0pt）`;
        badge.style.background = "#dcfce7";
        badge.style.color = "#166534";
      } else {
        badge.textContent = `🧪 シミュレーション／進行中（${scoutCnt}＋${leaderCnt}台）`;
        badge.style.background = "#fae8ff";
        badge.style.color = "#86198f";
      }
    }

    function resetAllViewFiltersForFreshDisplay() {
      selectedDivision = "";
      rankingCurrentPage = 1;
      selectedDesignCategory = "ALL";
      selectedHistoryFilter = "ALL";
      entriesSelectedDivision = "";
      entriesCurrentPage = 1;
      const firstActiveDiv = ["ビーバー", "うさぎ", "しか", "くま"].find(d => (appState.participants || []).some(p => matchesDivision(p, d))) || "ビーバー";
      wizardSelectedDivision = firstActiveDiv;
      wizardSelectedStage = "R1";
      const lCount = (appState.leaders || []).length;
      leaderWizardSelectedStage = lCount <= 4 ? "FINAL" : "R1";

      document.querySelectorAll("#divisionFilterBar .div-chip").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-div") === "");
      });
      document.querySelectorAll("#designCategoryFilterBar .div-chip").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-dcat") === "ALL");
      });
      document.querySelectorAll("#historyFilterBar .div-chip").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-hcat") === "ALL");
      });
      document.querySelectorAll("#entriesDivisionFilterBar .div-chip").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-ediv") === "");
      });
    }

    function simulateVirtualTournamentFromCurrentRoster(skipConfirm = false) {
      const currentScouts = Array.isArray(appState.participants) ? appState.participants : [];
      const currentLeaders = Array.isArray(appState.leaders) ? appState.leaders : [];
      if (currentScouts.length === 0) {
        showToast("シミュレーション対象のスカウト名簿がありません。先にCSVを読み込んでください。");
        return;
      }

      syncTeamsFromParticipants();

      if (!skipConfirm) {
        const msg = `現在読み込まれている名簿（スカウト ${currentScouts.length}台・指導者 ${currentLeaders.length}台・全 ${TEAMS_9.length}チーム）をもとに、参加台数に合わせた矛盾のない仮想レース・デザイン賞・指導者レースを自動シミュレーションしますか？\n（※名簿やマシン写真はそのまま保持され、成績・履歴のみ新しく展開されます）`;
        if (!confirm(msg)) return;
      }

      // 1. 現在の名簿・写真・チーム人数を保持したまま成績のみ0へ初期化
      const scoutMap = new Map();
      appState.participants = currentScouts.map(p => {
        const clean = {
          ...p,
          division: getParticipantDivision(p),
          racePoints: 0,
          designPoints: 0
        };
        scoutMap.set(clean.carNo, clean);
        return clean;
      });
      const leaderMap = new Map();
      appState.leaders = currentLeaders.map(l => {
        const cleanL = { ...l, division: "指導者" };
        leaderMap.set(cleanL.carNo, cleanL);
        return cleanL;
      });

      const nextEntrants = {};
      TEAMS_9.forEach(t => {
        const cnt = appState.participants.filter(p => p.team === t).length;
        const prev = Number(appState.entrants?.[t]);
        nextEntrants[t] = cnt > 0 ? cnt : Math.max(1, prev || 1);
      });
      appState.entrants = nextEntrants;
      appState.teams = [...TEAMS_9];
      appState.history = [];
      appState.designEntries = [];
      appState.leaderMatches = {};
      appState.teamLeaderOshi = {};
      appState.teamLeaderBonus = {};
      TEAMS_9.forEach(t => { appState.teamLeaderBonus[t] = 0; });
      appState.racePlans = {};
      appState.leaderRacePlans = {};

      // 仮想時刻カウンタ（10:15から進行）
      let simClockMin = 10 * 60 + 15;
      const takeSimTime = (stepMin = 2) => {
        const hh = String(Math.floor(simClockMin / 60) % 24).padStart(2, "0");
        const mm = String(simClockMin % 60).padStart(2, "0");
        simClockMin += stepMin;
        return `${hh}:${mm}`;
      };
      let simIdSeq = 1;
      const nextSimId = (prefix) => `${prefix}_${Date.now()}_${simIdSeq++}`;

      const recordSimulatedScoutHeat = (heatDef, lanesRaw, ptsArr, timeStr) => {
        const expectedLaneCount = Math.max(1, (heatDef.scoutSlots || 0) + (heatDef.shikakuSlots || 0));
        const lanes = Array.from({ length: expectedLaneCount }, (_, i) => lanesRaw[i] || "");
        const activeCars = lanes.filter(Boolean);
        if (activeCars.length === 0) return null;
        const shuffledRanks = shuffleArrayCopy(activeCars);
        const ranks = Array.from({ length: 4 }, (_, i) => shuffledRanks[i] || "");
        const placements = [];

        ranks.forEach((carNo, idx) => {
          if (!carNo) return;
          const p = scoutMap.get(carNo);
          if (p) {
            const pt = ptsArr[idx] || 0;
            p.racePoints = (Number(p.racePoints) || 0) + pt;
            placements.push({ rank: idx + 1, carNo: p.carNo, name: p.name, machine: p.machine, team: p.team, pts: pt });
          } else {
            const l = leaderMap.get(carNo);
            if (l) {
              placements.push({ rank: idx + 1, carNo: l.carNo, name: `🥷刺客:${l.name}`, machine: l.machine, team: l.team, pts: 0, isShikaku: true });
            }
          }
        });

        appState.racePlans[heatDef.heatKey] = { lanes, ranks };
        const summary = placements.map(pl =>
          pl.isShikaku
            ? `${pl.rank}位:${pl.name}（${pl.machine} 刺客・0pt）`
            : `${pl.rank}位:${pl.name}（${pl.machine} +${pl.pts}pt）`
        ).join(" / ");

        const rec = {
          id: nextSimId("sim_race"),
          raceId: heatDef.raceId,
          time: timeStr,
          summary,
          placements
        };
        appState.history.unshift(rec);
        return rec;
      };

      // 2. 全4部門のスカウトレースを実台数ベースで矛盾なくシミュレーション
      const shikakuPool = shuffleArrayCopy(appState.leaders.map(l => l.carNo));
      let shikakuCursor = 0;
      const divisionChampions = [];
      let totalScoutHeats = 0;

      ["ビーバー", "うさぎ", "しか", "くま"].forEach(divName => {
        const divScouts = appState.participants.filter(p => matchesDivision(p, divName));
        if (divScouts.length === 0) return;

        // 2-1. 第1レース（均等配分＋空き枠へ指導者から刺客投入）
        const bpR1 = buildDivisionRaceBlueprint(divName);
        const shuffledDivCars = shuffleArrayCopy(divScouts.map(p => p.carNo));
        let scoutCursor = 0;
        (bpR1.stages.R1?.heats || []).forEach(h => {
          const lanes = [];
          for (let i = 0; i < h.scoutSlots; i++) {
            lanes.push(shuffledDivCars[scoutCursor++] || "");
          }
          for (let j = 0; j < h.shikakuSlots; j++) {
            const shikakuCar = shikakuPool.length > 0 ? shikakuPool[shikakuCursor++ % shikakuPool.length] : "";
            lanes.push(shikakuCar);
          }
          if (recordSimulatedScoutHeat(h, lanes, [4, 3, 2, 1], takeSimTime(2))) {
            totalScoutHeats++;
          }
        });

        // 2-2. 第1レース結果からチャンピオン戦＆チャレンジ戦の正確なブループリントを再計算
        const bpPostR1 = buildDivisionRaceBlueprint(divName);
        let divChampionCarNo = "";

        // チャンピオン戦 第1R
        const champR1Stage = bpPostR1.stages.CHAMP_R1;
        const champR1Quals = shuffleArrayCopy(getDivisionStageQualifiersFromHistory(divName, "CHAMP_R1"));
        if (champR1Stage && champR1Stage.heats.length > 0 && champR1Quals.length > 0) {
          let cCursor = 0;
          let lastChampRec = null;
          champR1Stage.heats.forEach(h => {
            const lanes = [];
            for (let i = 0; i < h.scoutSlots; i++) {
              lanes.push(champR1Quals[cCursor++] || "");
            }
            const rec = recordSimulatedScoutHeat(h, lanes, [6, 5, 4, 3], takeSimTime(2));
            if (rec) {
              totalScoutHeats++;
              lastChampRec = rec;
            }
          });

          // チャンピオン戦 第2R（決勝）
          const champR2Stage = bpPostR1.stages.CHAMP_R2;
          if (champR2Stage && champR2Stage.heats.length > 0) {
            const champR2Quals = shuffleArrayCopy(getDivisionStageQualifiersFromHistory(divName, "CHAMP_R2"));
            const hFin = champR2Stage.heats[0];
            const lanes = champR2Quals.slice(0, hFin.scoutSlots);
            const recFin = recordSimulatedScoutHeat(hFin, lanes, [6, 5, 4, 3], takeSimTime(2));
            if (recFin) {
              totalScoutHeats++;
              const topScout = recFin.placements.find(pl => !pl.isShikaku);
              if (topScout) divChampionCarNo = topScout.carNo;
            }
          } else if (lastChampRec) {
            const topScout = lastChampRec.placements.find(pl => !pl.isShikaku);
            if (topScout) divChampionCarNo = topScout.carNo;
          }
        }

        // チャレンジ戦 第1R・第2R
        const chalR1Stage = bpPostR1.stages.CHAL_R1;
        const chalR1Quals = shuffleArrayCopy(getDivisionStageQualifiersFromHistory(divName, "CHAL_R1"));
        if (chalR1Stage && chalR1Stage.heats.length > 0 && chalR1Quals.length > 0) {
          let chCursor = 0;
          chalR1Stage.heats.forEach(h => {
            const lanes = [];
            for (let i = 0; i < h.scoutSlots; i++) {
              lanes.push(chalR1Quals[chCursor++] || "");
            }
            if (recordSimulatedScoutHeat(h, lanes, [4, 3, 2, 1], takeSimTime(2))) {
              totalScoutHeats++;
            }
          });

          const chalR2Stage = bpPostR1.stages.CHAL_R2;
          if (chalR2Stage && chalR2Stage.heats.length > 0) {
            const chalR2Quals = shuffleArrayCopy(getDivisionStageQualifiersFromHistory(divName, "CHAL_R2"));
            const hFin = chalR2Stage.heats[0];
            const lanes = chalR2Quals.slice(0, hFin.scoutSlots);
            if (recordSimulatedScoutHeat(hFin, lanes, [4, 3, 2, 1], takeSimTime(2))) {
              totalScoutHeats++;
            }
          }
        }

        if (!divChampionCarNo && divScouts.length > 0) {
          const topByPt = [...divScouts].sort((a, b) => (b.racePoints || 0) - (a.racePoints || 0))[0];
          if (topByPt) divChampionCarNo = topByPt.carNo;
        }
        if (divChampionCarNo) divisionChampions.push(divChampionCarNo);
      });

      // 3. 指導者トーナメント（台数に応じた1/2/3ラウンド制）＆各チーム推し指導者ボーナス
      simClockMin = Math.max(simClockMin, 12 * 60 + 50);
      let totalLeaderHeats = 0;
      if (appState.leaders.length > 0) {
        const oshiCounts = {};
        appState.leaders.forEach(l => { oshiCounts[l.carNo] = 0; });
        const shuffledLeadersForOshi = shuffleArrayCopy(appState.leaders);

        TEAMS_9.forEach(teamName => {
          const teamClubKey = typeof getLeaderClubKey === "function" ? getLeaderClubKey(teamName) : "default";
          const underCap = shuffledLeadersForOshi.filter(l => (oshiCounts[l.carNo] || 0) < 2);
          const pool = underCap.length > 0 ? underCap : shuffledLeadersForOshi;
          const sameClub = pool.filter(l => (typeof getLeaderClubKey === "function" ? getLeaderClubKey(l.team) : "default") === teamClubKey);
          const candidates = sameClub.length > 0 ? sameClub : pool;
          candidates.sort((a, b) => (oshiCounts[a.carNo] || 0) - (oshiCounts[b.carNo] || 0));
          const picked = candidates[0];
          if (picked) {
            appState.teamLeaderOshi[teamName] = picked.carNo;
            oshiCounts[picked.carNo] = (oshiCounts[picked.carNo] || 0) + 1;
          }
        });

        const lbp = buildLeaderTournamentBlueprint();
        const recordSimulatedLeaderHeat = (heatDef, lanesRaw, timeStr) => {
          const lanes = Array.from({ length: heatDef.slots }, (_, i) => lanesRaw[i] || "");
          const active = lanes.filter(Boolean);
          if (active.length === 0) return;
          const shuffledRanks = shuffleArrayCopy(active);
          const ranks = Array.from({ length: 4 }, (_, i) => shuffledRanks[i] || "");
          const placements = [];
          ranks.forEach((cNo, idx) => {
            if (!cNo) return;
            const l = leaderMap.get(cNo);
            if (l) {
              placements.push({ rank: idx + 1, carNo: l.carNo, name: l.name, machine: l.machine, team: l.team });
            }
          });
          appState.leaderMatches[heatDef.matchName] = {
            matchName: heatDef.matchName,
            memo: heatDef.memo || "",
            ranks,
            placements,
            time: timeStr
          };
          appState.leaderRacePlans[heatDef.heatKey] = { lanes, ranks };
          const summary = placements.map(pl => `${pl.rank}位:${pl.name}（${pl.machine}／${pl.team}）`).join(" / ");
          appState.history.unshift({
            id: nextSimId("sim_leader"),
            category: "LEADER",
            raceId: `🧢 ${heatDef.matchName}${heatDef.memo ? `（${heatDef.memo}）` : ""}`,
            time: timeStr,
            summary,
            placements
          });
          totalLeaderHeats++;
        };

        ["R1", "R2", "FINAL"].forEach(stKey => {
          const st = lbp.stages[stKey];
          if (!st || !Array.isArray(st.heats) || st.heats.length === 0) return;
          let pool = [];
          if (stKey === "R1") {
            pool = shuffleArrayCopy(appState.leaders.map(l => l.carNo));
          } else if (stKey === "R2") {
            pool = shuffleArrayCopy(getLeaderStageQualifiersFromMatches("R2"));
          } else {
            pool = (lbp.stages.R1 || lbp.stages.R2)
              ? shuffleArrayCopy(getLeaderStageQualifiersFromMatches("FINAL"))
              : shuffleArrayCopy(appState.leaders.map(l => l.carNo));
          }
          let cursor = 0;
          st.heats.forEach(h => {
            const lanes = [];
            for (let i = 0; i < h.slots; i++) {
              lanes.push(pool[cursor++] || "");
            }
            recordSimulatedLeaderHeat(h, lanes, takeSimTime(3));
          });
        });

        recomputeTeamLeaderBonusesFromMatches();
      }

      // 4. 総合チャンピオン戦（各部門優勝者による一発勝負）
      simClockMin = Math.max(simClockMin, 13 * 60 + 10);
      if (divisionChampions.length >= 2) {
        const bpGrand = buildDivisionRaceBlueprint("総合");
        const grandHeat = bpGrand.stages.GRAND.heats[0];
        if (recordSimulatedScoutHeat(grandHeat, divisionChampions.slice(0, 4), [6, 5, 4, 3], takeSimTime(3))) {
          totalScoutHeats++;
        }
      }

      // 5. デザイン賞（各部門 COOL賞 / CUTE賞：1位〜5位・得票数・1位+5pt）
      simClockMin = Math.max(simClockMin, 13 * 60 + 20);
      ["ビーバー", "うさぎ", "しか", "くま"].forEach(divName => {
        const divScouts = appState.participants.filter(p => matchesDivision(p, divName));
        if (divScouts.length === 0) return;

        let coolWinnerCarNo = "";
        ["COOL", "CUTE"].forEach(awardType => {
          let pool = shuffleArrayCopy(divScouts);
          if (awardType === "CUTE" && pool.length >= 2 && pool[0].carNo === coolWinnerCarNo) {
            const tmp = pool[0];
            pool[0] = pool[1];
            pool[1] = tmp;
          }
          const topList = pool.slice(0, Math.min(5, pool.length));
          if (awardType === "COOL" && topList[0]) coolWinnerCarNo = topList[0].carNo;

          const baseVotes = [18 + Math.floor(Math.random() * 5), 14 + Math.floor(Math.random() * 3), 10 + Math.floor(Math.random() * 3), 7 + Math.floor(Math.random() * 2), 4 + Math.floor(Math.random() * 2)];
          const bonusPt = 5;
          const rows = topList.map((p, idx) => {
            const isTop = idx === 0;
            if (isTop) {
              p.designPoints = (Number(p.designPoints) || 0) + bonusPt;
            }
            return {
              rank: idx + 1,
              carNo: p.carNo,
              name: p.name,
              machine: p.machine,
              team: p.team,
              division: divName,
              votes: baseVotes[idx] ?? Math.max(1, 5 - idx),
              bonusAwarded: isTop ? bonusPt : 0
            };
          });

          const awardTitle = `${divName} ${awardType}賞`;
          const timeStr = takeSimTime(2);
          appState.designEntries.push({
            id: nextSimId("sim_design"),
            time: timeStr,
            awardType,
            division: divName,
            awardTitle,
            bonusPt,
            placements: rows
          });

          const summaryText = rows.map(r => `${r.rank}位:${r.machine}（${r.name}）[${r.votes}票]${r.bonusAwarded ? `（+${r.bonusAwarded}pt）` : ""}`).join(" / ");
          appState.history.unshift({
            id: nextSimId("sim_design_hist"),
            category: "DESIGN",
            raceId: `🎨 ${awardTitle}（1〜${rows.length}位）`,
            time: timeStr,
            summary: summaryText,
            placements: rows.map(r => ({
              rank: r.rank,
              carNo: r.carNo,
              name: r.name,
              machine: r.machine,
              team: r.team,
              votes: r.votes,
              pts: r.bonusAwarded || 0
            }))
          });
        });
      });

      resetAllViewFiltersForFreshDisplay();
      lastRemoteUpdatedAt = Math.max(Date.now(), lastRemoteUpdatedAt + 1);
      saveLocalState();
      renderSelectOptions();
      renderAll();
      pushToCloud();
      showToast(`🎲 仮想シミュレーション完了！（スカウト${totalScoutHeats}試合・指導者${totalLeaderHeats}試合・デザイン賞を全画面へ展開）`);
    }
    window.simulateVirtualTournamentFromCurrentRoster = simulateVirtualTournamentFromCurrentRoster;

    // 旧関数名互換（動的シミュレーションへ接続）
    function restoreDefaultTestData() {
      simulateVirtualTournamentFromCurrentRoster(false);
    }
    window.restoreDefaultTestData = restoreDefaultTestData;

    function restoreBuiltInSampleRoster() {
      if (!confirm("CSV読み込み前の内蔵サンプル名簿（スカウト60台・指導者28台・11チーム）へ戻し、内蔵サンプルのテスト成績を復元しますか？")) return;
      const baseTestParticipants = (typeof DEFAULT_TEST_PARTICIPANTS !== "undefined" ? DEFAULT_TEST_PARTICIPANTS : DEFAULT_PARTICIPANTS);
      const currentMap = new Map((appState.participants || []).map(p => [p.carNo, p]));
      const restoredParticipants = JSON.parse(JSON.stringify(baseTestParticipants)).map(p => {
        const cur = currentMap.get(p.carNo);
        const rawPhoto = (cur && isValidMachinePhotoUrl(cur.photo || cur.photoUrl))
          ? String(cur.photo || cur.photoUrl).trim()
          : (isValidMachinePhotoUrl(p.photo || p.photoUrl || p.image) ? String(p.photo || p.photoUrl || p.image).trim() : getDefaultPhotoByCarNo(p.carNo));
        return {
          ...p,
          photo: rawPhoto,
          photoUrl: rawPhoto,
          racePoints: Number(p.racePoints ?? p.points ?? 0) || 0,
          designPoints: Number(p.designPoints ?? 0) || 0
        };
      });
      const currentLeaderMap = new Map((appState.leaders || []).map(l => [l.carNo, l]));
      const restoredLeaders = JSON.parse(JSON.stringify(DEFAULT_LEADERS)).map(l => {
        const cur = currentLeaderMap.get(l.carNo);
        const rawPhoto = (cur && isValidMachinePhotoUrl(cur.photo || cur.photoUrl))
          ? String(cur.photo || cur.photoUrl).trim()
          : (isValidMachinePhotoUrl(l.photo || l.photoUrl) ? String(l.photo || l.photoUrl).trim() : getDefaultPhotoByCarNo(l.carNo));
        return { ...l, photo: rawPhoto, photoUrl: rawPhoto };
      });
      appState = {
        participants: restoredParticipants,
        leaders: restoredLeaders,
        leaderMatches: JSON.parse(JSON.stringify(DEFAULT_TEST_LEADER_MATCHES)),
        entrants: JSON.parse(JSON.stringify(DEFAULT_ENTRANTS)),
        teamLeaderBonus: JSON.parse(JSON.stringify(DEFAULT_TEST_TEAM_LEADER_BONUS)),
        teamLeaderOshi: JSON.parse(JSON.stringify(DEFAULT_TEST_TEAM_LEADER_OSHI)),
        designEntries: JSON.parse(JSON.stringify(DEFAULT_TEST_DESIGN_ENTRIES)),
        history: JSON.parse(JSON.stringify(DEFAULT_TEST_HISTORY)),
        cheerMessages: cloneDefaultCheerMessages(),
        cheerDurationSec: 4,
        cheerAutoExpireSec: 0,
        modalText: "",
        modalUpdatedAt: "",
        announceShownAtMs: 0,
        announceDurationMin: 3,
        announceLabel: "",
        teams: [...DEFAULT_TEAMS_INITIAL],
        racePlans: JSON.parse(JSON.stringify(DEFAULT_TEST_RACE_PLANS)),
        leaderRacePlans: {}
      };
      TEAMS_9 = [...DEFAULT_TEAMS_INITIAL];
      appState.leaderRacePlans = buildLeaderRacePlansFromMatches(appState.leaderMatches);
      resetAllViewFiltersForFreshDisplay();
      const csvSumBox = document.getElementById("adminCsvUploadSummary");
      if (csvSumBox) {
        csvSumBox.style.display = "none";
        csvSumBox.innerHTML = "";
      }
      lastKnownCheerIds = new Set(appState.cheerMessages.map(m => m.id));
      cheerActiveId = appState.cheerMessages[0]?.id || null;
      cheerElapsedSec = 0;
      lastRemoteUpdatedAt = Math.max(Date.now(), lastRemoteUpdatedAt + 1);
      saveLocalState();
      renderSelectOptions();
      renderAll();
      pushToCloud();
      showToast("📦 内蔵サンプル名簿（60＋28台）へ戻しました");
    }
    window.restoreBuiltInSampleRoster = restoreBuiltInSampleRoster;

    function resetToCleanProductionState() {
      if (!confirm("【本番切り替え】個人得点・チーム成績・レース履歴・デザイン賞・指導者レース成績・指導者ボーナスをすべてリセットし、本番用の初期状態（全0pt・履歴空）にしますか？\n（※リハーサルに戻したい場合は「デフォルト（テストデータ）に戻す」からいつでも復元できます）")) return;
      const baseParticipants = (Array.isArray(appState.participants) && appState.participants.length > 0)
        ? appState.participants
        : DEFAULT_PARTICIPANTS;
      const cleanParticipants = baseParticipants.map(p => ({
        ...p,
        racePoints: 0,
        designPoints: 0
      }));
      const cleanLeaders = (Array.isArray(appState.leaders) && appState.leaders.length > 0)
        ? JSON.parse(JSON.stringify(appState.leaders))
        : JSON.parse(JSON.stringify(DEFAULT_LEADERS));
      const zeroBonus = {};
      TEAMS_9.forEach(t => { zeroBonus[t] = 0; });
      const preservedEntrants = (appState.entrants && Object.keys(appState.entrants).length > 0)
        ? JSON.parse(JSON.stringify(appState.entrants))
        : JSON.parse(JSON.stringify(DEFAULT_ENTRANTS));
      appState = {
        participants: cleanParticipants,
        leaders: cleanLeaders,
        leaderMatches: {},
        entrants: preservedEntrants,
        teamLeaderBonus: zeroBonus,
        teamLeaderOshi: {},
        designEntries: [],
        history: [],
        cheerMessages: cloneDefaultCheerMessages(),
        cheerDurationSec: appState.cheerDurationSec || 4,
        cheerAutoExpireSec: appState.cheerAutoExpireSec ?? 0,
        modalText: "",
        modalUpdatedAt: "",
        announceShownAtMs: 0,
        announceDurationMin: 3,
        announceLabel: "",
        teams: [...TEAMS_9],
        racePlans: {},
        leaderRacePlans: {}
      };
      resetAllViewFiltersForFreshDisplay();
      lastKnownCheerIds = new Set(appState.cheerMessages.map(m => m.id));
      cheerActiveId = appState.cheerMessages[0]?.id || null;
      cheerElapsedSec = 0;
      lastRemoteUpdatedAt = Math.max(Date.now(), lastRemoteUpdatedAt + 1);
      saveLocalState();
      renderSelectOptions();
      renderAll();
      pushToCloud();
      showToast("🧹 現在の名簿・写真を保持したまま全成績を本番用（全0pt）へリセットしました");
    }
    window.resetToCleanProductionState = resetToCleanProductionState;

    let entriesSelectedDivision = "";
    let entriesCurrentPage = 1;
    const ENTRIES_PAGE_SIZE = 20;

    function selectEntriesDivision(divName) {
      entriesSelectedDivision = divName || "";
      entriesCurrentPage = 1;
      renderEntriesRoster();
      if (typeof getActiveTabName === "function" && getActiveTabName() === "entries") {
        renderTopThreeAndBanner();
      }
    }
    window.selectEntriesDivision = selectEntriesDivision;

    function openEntriesForDivision(divName) {
      entriesSelectedDivision = divName || "";
      entriesCurrentPage = 1;
      switchTab("entries");
      renderEntriesRoster();
      const sec = document.getElementById("tab-entries");
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    window.openEntriesForDivision = openEntriesForDivision;

    function goEntriesPage(pageNum) {
      entriesCurrentPage = Math.max(1, Number(pageNum) || 1);
      renderEntriesRoster();
      const sec = document.getElementById("tab-entries");
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    window.goEntriesPage = goEntriesPage;

    function renderEntriesRoster() {
      const tbody = document.getElementById("entriesRosterTableBody");
      const badgeEl = document.getElementById("entriesCountBadge");
      const pagerEl = document.getElementById("entriesPaginationBottom");
      const filterBar = document.getElementById("entriesDivisionFilterBar");
      if (!tbody) return;

      const scouts = (Array.isArray(appState.participants) ? appState.participants : []).map(p => ({
        ...p,
        _isLeader: false,
        _div: getParticipantDivision(p)
      }));
      const leaders = (Array.isArray(appState.leaders) ? appState.leaders : DEFAULT_LEADERS).map(l => ({
        ...l,
        _isLeader: true,
        _div: "指導者"
      }));
      const allCars = [...scouts, ...leaders];

      if (filterBar) {
        const divCounts = {
          "": allCars.length,
          "ビーバー": scouts.filter(x => x._div === "ビーバー").length,
          "うさぎ": scouts.filter(x => x._div === "うさぎ").length,
          "しか": scouts.filter(x => x._div === "しか").length,
          "くま": scouts.filter(x => x._div === "くま").length,
          "指導者": leaders.length
        };
        const labelMap = {
          "": `すべて（${divCounts[""]}）`,
          "ビーバー": `🦫 ビーバー（${divCounts["ビーバー"]}）`,
          "うさぎ": `🐰 うさぎ（${divCounts["うさぎ"]}）`,
          "しか": `🦌 しか（${divCounts["しか"]}）`,
          "くま": `🐻 くま（${divCounts["くま"]}）`,
          "指導者": `🧢 指導者（${divCounts["指導者"]}）`
        };
        filterBar.querySelectorAll(".div-chip").forEach(btn => {
          const d = btn.getAttribute("data-ediv") || "";
          btn.classList.toggle("active", d === entriesSelectedDivision);
          if (labelMap[d]) btn.textContent = labelMap[d];
        });
      }

      const filtered = entriesSelectedDivision
        ? allCars.filter(item => item._div === entriesSelectedDivision)
        : allCars;

      const totalCount = filtered.length;
      const totalPages = Math.max(1, Math.ceil(totalCount / ENTRIES_PAGE_SIZE));
      if (entriesCurrentPage > totalPages) entriesCurrentPage = totalPages;
      const startIdx = (entriesCurrentPage - 1) * ENTRIES_PAGE_SIZE;
      const pageItems = filtered.slice(startIdx, startIdx + ENTRIES_PAGE_SIZE);

      if (badgeEl) {
        badgeEl.textContent = `表示 ${totalCount} 台`;
      }

      if (pageItems.length === 0) {
        tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; padding:18px; color:#64748b; font-weight:800;">該当するエントリー車がありません</td></tr>`;
      } else {
        tbody.innerHTML = pageItems.map(item => {
          const cKey = getLeaderClubKey(item.team);
          const trCls = cKey !== "default" ? `lroster-club-${cKey}` : "";
          const safeCar = escapeHtml(item.carNo || "");
          const safeName = escapeHtml(item.name || "");
          let nameBtnHtml = "";
          if (item._isLeader) {
            const gCls = typeof getGenderClass === "function" ? getGenderClass(item.gender) : "";
            const len = Array.from(String(item.name || "").trim()).length;
            const lenCls = len >= 7 ? "char-len-7plus" : (len === 6 ? "char-len-6" : (len === 5 ? "char-len-5" : `char-len-${Math.max(1, len)}`));
            nameBtnHtml = `<button type="button" class="scout-name-link ${gCls} ${lenCls}" onclick="openLeaderProfileModal('${safeCar}')" title="${safeName}さんのプロフィールを見る"><span class="div-mini-icon">🧢</span><span class="scout-name-text">${safeName}</span></button>`;
          } else {
            nameBtnHtml = renderClickableName(item.name, item.carNo, item.gender);
          }

          return `
            <tr class="${trCls}">
              <td class="col-name-first">
                <div class="rank-first-cell-flex">
                  ${renderTableMiniPhotoBtnHtml(item, item._isLeader)}
                  <div class="rank-first-cell-main">${nameBtnHtml}</div>
                </div>
              </td>
              <td class="lroster-wm-cell">
                <span class="rank-row-wm rank-row-wm-mobile wm-${cKey}" aria-hidden="true"></span>
                <div class="lroster-machine-main">${escapeHtml(item.machine || "")}</div>
                <div class="lroster-mobile-sub">
                  <span class="lroster-carno-chip">${safeCar}</span>
                  <span class="lroster-club-sub">${escapeHtml(item.team || "")}</span>
                </div>
              </td>
              <td class="lroster-wm-cell">
                <span class="rank-row-wm rank-row-wm-desktop wm-${cKey}" aria-hidden="true"></span>
                <div class="lroster-meta-row">
                  <span class="lroster-carno-chip">${safeCar}</span>
                  <span class="lroster-club-sub">${escapeHtml(item.team || "")}</span>
                </div>
              </td>
            </tr>
          `;
        }).join("");
      }

      if (pagerEl) {
        if (totalPages <= 1) {
          pagerEl.style.display = "none";
          pagerEl.innerHTML = "";
        } else {
          pagerEl.style.display = "flex";
          const endNo = Math.min(totalCount, startIdx + pageItems.length);
          let pageBtns = "";
          for (let p = 1; p <= totalPages; p++) {
            pageBtns += `<button type="button" class="page-nav-btn ${p === entriesCurrentPage ? "active" : ""}" onclick="goEntriesPage(${p})">${p}</button>`;
          }
          pagerEl.innerHTML = `
            <span class="ranking-page-info">${startIdx + 1}〜${endNo}台目 ／ 全${totalCount}台（${entriesCurrentPage}/${totalPages}ページ）</span>
            <div class="ranking-page-controls">
              <button type="button" class="page-nav-btn" onclick="goEntriesPage(${entriesCurrentPage - 1})" ${entriesCurrentPage <= 1 ? "disabled" : ""}>◀ 前へ</button>
              <div class="ranking-page-tabs">${pageBtns}</div>
              <button type="button" class="page-nav-btn" onclick="goEntriesPage(${entriesCurrentPage + 1})" ${entriesCurrentPage >= totalPages ? "disabled" : ""}>次へ ▶</button>
            </div>
          `;
        }
      }
    }
