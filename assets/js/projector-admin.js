function openScoutProfileModal(carNo) {
      if (!carNo) return;
      const modal = document.getElementById("scoutProfileModal");
      const box = document.getElementById("scoutProfileModalBox");
      if (!modal) return;
      if (box) {
        box.style.transform = "";
        box.style.opacity = "";
      }

      const wasAlreadyOpen = modal.classList.contains("open");
      currentProfileCarNo = carNo;

      const pIdx = appState.participants.findIndex(x => x.carNo === carNo);
      let person = null;
      let isLeader = false;

      if (pIdx !== -1) {
        person = appState.participants[pIdx];
      } else {
        const l = (appState.leaders || []).find(x => x.carNo === carNo);
        if (!l) return;
        person = l;
        isLeader = true;
      }

      if (box) {
        box.classList.remove(
          "group-theme-shiki1",
          "group-theme-kashihara1",
          "group-theme-kashihara5",
          "group-theme-ikoma2",
          "group-theme-takada2",
          "group-theme-nara4"
        );
        const rawTeam = String(person.team || "").replace(/[0-9]/g, s => String.fromCharCode(s.charCodeAt(0) + 0xFEE0));
        if (rawTeam.includes("磯城１団")) {
          box.classList.add("group-theme-shiki1");
        } else if (rawTeam.includes("橿原１団")) {
          box.classList.add("group-theme-kashihara1");
        } else if (rawTeam.includes("橿原５団")) {
          box.classList.add("group-theme-kashihara5");
        } else if (rawTeam.includes("生駒２団")) {
          box.classList.add("group-theme-ikoma2");
        } else if (rawTeam.includes("大和高田２団")) {
          box.classList.add("group-theme-takada2");
        } else if (rawTeam.includes("奈良４団")) {
          box.classList.add("group-theme-nara4");
        }
      }

      const divName = getParticipantDivision(person) || (isLeader ? "指導者" : "エントリー");
      const divBadge = document.getElementById("scoutProfileDivisionBadge");
      const carBadge = document.getElementById("scoutProfileCarBadge");
      const nameHeading = document.getElementById("scoutProfileNameHeading");
      const machineSub = document.getElementById("scoutProfileMachineSub");
      const roleTag = document.getElementById("scoutProfileRoleTag");
      const bioText = document.getElementById("scoutProfileBioText");

      if (divBadge) divBadge.textContent = `${getDivisionEmoji(divName) || "🚗"} ${divName}部門`;
      if (carBadge) carBadge.textContent = `🔢 ${person.carNo}`;
      if (nameHeading) nameHeading.textContent = person.name || "スカウト";
      if (machineSub) machineSub.innerHTML = `🏎️ マシン名：${escapeHtml(person.machine || "-")}`;
      if (bioText) {
        const defaultBio = isLeader
          ? `${person.team}の指導者「${person.name}」です！マシン「${person.machine}」でスカウトたちに負けない熱い走りを届けます！`
          : `${person.team}（${divName}部門）の${person.name}です！マシン「${person.machine}」と一緒にゴールをめざして全力で走ります！`;
        bioText.textContent = (person.intro && person.intro.trim()) ? person.intro.trim() : defaultBio;
        bioText.style.animation = "none";
        void bioText.offsetWidth;
        bioText.style.animation = "";
      }

      const photoStage = document.getElementById("scoutProfilePhotoStage");
      const photoStatus = document.getElementById("scoutProfilePhotoStatus");
      if (photoStage) {
        const rawP = getPhotoPath(person);
        const hasPhoto = isValidMachinePhotoUrl(rawP);
        photoStage.innerHTML = renderMachinePhotoStageHtml(person, false);
        const imgEl = photoStage.querySelector("img.machine-photo-img");
        const prepEl = photoStage.querySelector(".machine-prep-box");
        if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
          window.__verifiedMachinePhotos = window.__verifiedMachinePhotos || {};
          window.__verifiedMachinePhotos[rawP] = true;
          imgEl.style.display = "block";
          if (prepEl) prepEl.style.display = "none";
          if (photoStatus) photoStatus.textContent = "📸 マシン写真掲載中";
        } else if (photoStatus) {
          photoStatus.textContent = hasPhoto ? "📸 マシン写真確認中..." : "📷 マシン写真準備中";
        }
      }

      const totalValEl = document.getElementById("scoutProfileTotalPt");
      const breakdownEl = document.getElementById("scoutProfilePtBreakdown");
      const rankTextEl = document.getElementById("scoutProfileRankText");
      const divRankTextEl = document.getElementById("scoutProfileDivRankText");


      if (!isLeader) {
        const sortedAll = getSortedParticipants();
        const overallRankMap = buildCompetitionRankMap(sortedAll);
        const overallRank = overallRankMap.get(carNo) || (sortedAll.findIndex(x => x.carNo === carNo) + 1);
        const divList = sortedAll.filter(x => matchesDivision(x, divName));
        const divRankMap = buildCompetitionRankMap(divList);
        const divRank = divRankMap.get(carNo) || (divList.findIndex(x => x.carNo === carNo) + 1);
        const rp = Number(person.racePoints ?? person.points ?? 0) || 0;
        const dp = Number(person.designPoints ?? 0) || 0;
        const tot = rp + dp;

        if (totalValEl) totalValEl.textContent = `${tot} pt`;
        if (breakdownEl) breakdownEl.textContent = `レース ${rp}pt ＋ デザイン ${dp}pt`;
        if (rankTextEl) rankTextEl.textContent = `${overallRank} 位 / ${sortedAll.length}台`;
        if (divRankTextEl) divRankTextEl.textContent = `${divName}内: ${divRank}位 / ${divList.length}台`;
      } else {
        if (totalValEl) totalValEl.textContent = `エキシビション`;
        if (breakdownEl) breakdownEl.textContent = `スカウト総合スコア非連動`;
        if (rankTextEl) rankTextEl.textContent = `指導者部門`;
        if (divRankTextEl) divRankTextEl.textContent = `全${(appState.leaders || []).length}台参加`;
      }

      const awardsSection = document.getElementById("scoutProfileAwardsSection");
      const awardsList = document.getElementById("scoutProfileAwardsList");
      const awardsCount = document.getElementById("scoutProfileAwardsCount");
      const matchedAwards = [];
      (appState.designEntries || []).forEach(entry => {
        (entry.placements || []).forEach(pl => {
          if (pl.carNo === carNo) {
            matchedAwards.push({
              title: entry.awardTitle || `${entry.division} ${entry.awardType}賞`,
              rank: pl.rank,
              votes: pl.votes,
              bonus: pl.bonusAwarded || 0
            });
          }
        });
      });

      if (awardsSection && awardsList && awardsCount) {
        if (isLeader) {
          awardsSection.style.display = "none";
        } else {
          awardsSection.style.display = "block";
          awardsCount.textContent = `${matchedAwards.length}件`;
          if (matchedAwards.length === 0) {
            awardsList.innerHTML = `<div class="col-sub-info">まだデザイン賞の表彰記録はありません。</div>`;
          } else {
            awardsList.innerHTML = matchedAwards.map(aw => {
              const voteTxt = (aw.votes !== null && aw.votes !== undefined) ? `（${aw.votes}票）` : "";
              const bonusTxt = aw.bonus > 0 ? `<span class="scout-award-pill">👑 最優秀 +${aw.bonus}pt</span>` : "";
              return `<div class="scout-record-item"><div class="scout-record-head"><span>🎨 ${escapeHtml(aw.title)}：${aw.rank}位${escapeHtml(voteTxt)}</span>${bonusTxt}</div></div>`;
            }).join("");
          }
        }
      }

      const raceList = document.getElementById("scoutProfileRaceList");
      const raceCount = document.getElementById("scoutProfileRaceCount");
      const matchedRaces = [];

      if (!isLeader) {
        (appState.history || []).forEach(h => {
          if (h.category === "DESIGN" || h.category === "LEADER") return;
          if (!Array.isArray(h.placements)) return;
          const hit = h.placements.find(pl => pl.carNo === carNo);
          if (hit) {
            matchedRaces.push({
              raceId: h.raceId,
              time: h.time || "",
              rank: hit.rank,
              pts: hit.pts || 0
            });
          }
        });
      } else {
        Object.values(appState.leaderMatches || {}).forEach(m => {
          if (!m || !Array.isArray(m.placements)) return;
          const hit = m.placements.find(pl => pl.carNo === carNo);
          if (hit) {
            matchedRaces.push({
              raceId: m.matchName,
              time: m.time || "",
              rank: hit.rank,
              pts: null
            });
          }
        });
      }

      if (raceList && raceCount) {
        raceCount.textContent = `${matchedRaces.length}件`;
        if (matchedRaces.length === 0) {
          raceList.innerHTML = `<div class="col-sub-info">まだレース出走・着順記録はありません。</div>`;
        } else {
          raceList.innerHTML = matchedRaces.map(rc => {
            const ptBadge = (rc.pts !== null && rc.pts !== undefined) ? `<span class="pill-tag">+${rc.pts}pt</span>` : `<span class="pill-tag">エキシビション</span>`;
            return `<div class="scout-record-item"><div class="scout-record-head"><span>🏁 ${escapeHtml(rc.raceId)}</span><span>${ptBadge}</span></div><div class="scout-record-body">着順：<strong>${rc.rank}位</strong>${rc.time ? ` <span class="col-sub-info">（${escapeHtml(rc.time)}）</span>` : ""}</div></div>`;
          }).join("");
        }
      }

      if (typeof window.armOverlayHistoryGuard === "function") {
        window.armOverlayHistoryGuard();
      }
      pushedProfileHistoryState = false;

      modal.classList.add("open");
      if (box) box.scrollTop = 0;
    }

    function closeScoutProfileModal(fromPopState = false) {
      const modal = document.getElementById("scoutProfileModal");
      const box = document.getElementById("scoutProfileModalBox");
      if (!modal) return;
      modal.classList.remove("open");
      if (box) {
        box.style.transition = "";
        box.style.transform = "";
        box.style.opacity = "";
      }
      currentProfileCarNo = "";
      pushedProfileHistoryState = false;
    }

    function cheerForCurrentScout() {
      const carNo = currentProfileCarNo;
      if (!carNo) {
        closeScoutProfileModal();
        openCheerModal();
        return;
      }
      const p = appState.participants.find(x => x.carNo === carNo);
      const l = (appState.leaders || []).find(x => x.carNo === carNo);
      const targetObj = p || l;
      const targetLabel = targetObj ? `${targetObj.machine}（${targetObj.name}）` : carNo;
      closeScoutProfileModal();
      openCheerModal();
      const targetInp = document.getElementById("cheerTargetInput");
      if (targetInp && !targetInp.value.trim()) {
        targetInp.value = targetLabel;
      }
    }


    let currentProfileTeamName = "";
    let pushedTeamProfileHistoryState = false;

    const TEAM_PROFILE_DESCRIPTIONS = {
      "磯城1団ビーバー隊": "元気に楽しくビッグビーバー！磯城第1団ビーバー隊の仲良し5人チームです。小さな手でも最後まであきらめずにヤスリがけと色ぬりをがんばりました！",
      "橿原1団ビーバー隊": "元気いっぱい笑顔が自慢の橿原第1団ビーバー隊！おうちの人と一緒に心を込めて作った世界に1台だけのマシンでゴールをめざします！",
      "磯城1団カブ隊1組": "チームワーク抜群の磯城第1団カブ隊1組！うさぎ・しか・くま8人が力を合わせて、マシンの重心バランスと直進性をとことん研究しました！",
      "磯城1団カブ隊2組": "元気いっぱいチャレンジャー揃いの磯城第1団カブ隊2組！8人でおたがいのマシンを応援し合いながら、スピードもデザインも上位入賞をめざします！",
      "橿原1団カブ隊": "歴史と伝統のまちから参戦！橿原第1団カブ隊の精鋭7人チームです。空気抵抗と車軸のチューニングにこだわったマシンで勝負します！",
      "大和高田2団カブ隊": "いつも全力・笑顔がモットーの大和高田第2団カブ隊！工夫をこらしたオリジナルマシンで、一走一走ベストタイム更新に挑みます！",
      "生駒2団カブ隊1組": "生駒の山のように力強く駆け抜ける生駒第2団カブ隊1組！仲間と作戦会議を重ねて仕上げた自慢のマシンで上位をめざします！",
      "生駒2団カブ隊2組": "アイデアと団結力が自慢の生駒第2団カブ隊2組！うさぎ・しか・くま全員の力を合わせて、チーム平均スコアのトップをねらいます！",
      "奈良4団カブ隊1組": "新規参戦の奈良第4団カブ隊1組！うさぎ・しか・くま6人のチームワークと情熱の走りで、初出場から上位入賞をめざします！",
      "奈良4団カブ隊2組": "勢いあふれる奈良第4団カブ隊2組！5人それぞれが工夫を凝らした自信作のマシンで、一走一走全力で駆け抜けます！",
      "橿原5団カブ隊": "少数精鋭の誇りを胸に走る橿原第5団カブ隊！1台の走りに全力を込めて、会場がわくような熱いレースを届けます！"
    };

    function openTeamProfileModal(teamName) {
      if (!teamName) return;
      const modal = document.getElementById("teamProfileModal");
      const box = document.getElementById("teamProfileModalBox");
      if (!modal) return;

      // スカウト詳細モーダルが開いている場合は先に閉じる（履歴は重複積載しない）
      const scoutModal = document.getElementById("scoutProfileModal");
      const scoutWasOpen = !!(scoutModal && scoutModal.classList.contains("open"));
      if (scoutWasOpen) {
        scoutModal.classList.remove("open");
        currentProfileCarNo = "";
      }

      if (box) {
        box.style.transform = "";
        box.style.opacity = "";
        box.classList.remove(
          "group-theme-shiki1",
          "group-theme-kashihara1",
          "group-theme-kashihara5",
          "group-theme-ikoma2",
          "group-theme-takada2",
          "group-theme-nara4"
        );
        const key = getLeaderClubKey(teamName);
        if (key && key !== "default") {
          box.classList.add(`group-theme-${key}`);
        }
      }

      const wasAlreadyOpen = modal.classList.contains("open") || scoutWasOpen;
      currentProfileTeamName = teamName;

      const stats = getTeamStatsSorted();
      const rankIdx = stats.findIndex(x => x.team === teamName);
      const stat = rankIdx !== -1 ? stats[rankIdx] : {
        team: teamName,
        raceSum: 0,
        designSum: 0,
        leaderBonus: 0,
        total: 0,
        entrants: Math.max(1, Number(appState.entrants[teamName] ?? DEFAULT_ENTRANTS[teamName] ?? 1) || 1),
        avg: 0
      };
      const rankNum = rankIdx !== -1 ? rankIdx + 1 : "-";
      const medal = rankNum === 1 ? "🥇 " : rankNum === 2 ? "🥈 " : rankNum === 3 ? "🥉 " : "🚩 ";

      const rankBadge = document.getElementById("teamProfileRankBadge");
      const entBadge = document.getElementById("teamProfileEntrantsBadge");
      const nameHeading = document.getElementById("teamProfileNameHeading");
      const groupSub = document.getElementById("teamProfileGroupSub");
      const bioText = document.getElementById("teamProfileBioText");

      if (rankBadge) rankBadge.textContent = `${medal}現在 ${rankNum}位 / ${stats.length}チーム`;
      if (entBadge) entBadge.textContent = `👥 出走人数 ${stat.entrants}名`;
      if (nameHeading) nameHeading.textContent = teamName;
      if (groupSub) groupSub.textContent = `🏕️ 2027奈良パインウッドダービー 出場チーム`;
      if (bioText) {
        bioText.textContent = TEAM_PROFILE_DESCRIPTIONS[teamName] || `${teamName}のチーム詳細プロフィールです。メンバー全員のレースpt・デザイン賞pt・推し指導者ボーナスの合計を出走人数で割った平均スコアで競います！`;
        bioText.style.animation = "none";
        void bioText.offsetWidth;
        bioText.style.animation = "";
      }

      const avgEl = document.getElementById("teamProfileAvgPt");
      const formulaEl = document.getElementById("teamProfileFormulaNote");
      const totalEl = document.getElementById("teamProfileTotalPt");
      const breakdownEl = document.getElementById("teamProfileBreakdownNote");
      if (avgEl) avgEl.textContent = `${stat.avg.toFixed(2)} pt`;
      if (formulaEl) formulaEl.textContent = `総合 ${stat.total}pt ÷ ${stat.entrants}人`;
      if (totalEl) totalEl.textContent = `${stat.total} pt`;
      if (breakdownEl) breakdownEl.textContent = `レース ${stat.raceSum}pt ＋ デザイン ${stat.designSum}pt ＋ ボーナス +${stat.leaderBonus}pt`;

      // 推し指導者マシン情報
      const oshiCarNo = (appState.teamLeaderOshi && appState.teamLeaderOshi[teamName]) || "";
      const oshiLeader = (appState.leaders || []).find(l => l.carNo === oshiCarNo);
      const bonusBadge = document.getElementById("teamProfileBonusBadge");
      const oshiBox = document.getElementById("teamProfileOshiBox");
      if (bonusBadge) bonusBadge.textContent = `連動ボーナス +${stat.leaderBonus} pt`;
      if (oshiBox) {
        if (oshiLeader) {
          oshiBox.innerHTML = `
            <div class="team-oshi-banner">
              <div>
                <div style="font-size:0.76rem; font-weight:800; color:#6b21a8;">指名中の推し指導者PWC</div>
                <div style="margin-top:3px; display:flex; align-items:center; flex-wrap:wrap; gap:6px;">
                  <span style="font-weight:900; color:#1e1b4b;">🧢 ${escapeHtml(oshiLeader.name)}</span>
                  <span style="font-weight:900; color:#1e1b4b;">🏎️ ${escapeHtml(oshiLeader.machine)}</span>
                  <span class="pill-tag">${escapeHtml(oshiLeader.carNo)}</span>
                </div>
              </div>
              <div style="font-weight:900; color:#db2777; font-size:0.95rem;">獲得ボーナス: +${stat.leaderBonus} pt</div>
            </div>
          `;
        } else {
          oshiBox.innerHTML = `<div class="col-sub-info">推し指導者マシンは未指定です（現在のチームボーナス: +${stat.leaderBonus} pt）。</div>`;
        }
      }

      // 所属スカウト一覧（合計スコア順）
      const members = appState.participants
        .filter(p => p.team === teamName)
        .slice()
        .sort((a, b) => getTotalPoints(b) - getTotalPoints(a) || String(a.carNo).localeCompare(String(b.carNo), "ja"));
      const membersCountEl = document.getElementById("teamProfileMembersCount");
      const membersListEl = document.getElementById("teamProfileMembersList");
      if (membersCountEl) membersCountEl.textContent = `${members.length}名`;
      if (membersListEl) {
        if (members.length === 0) {
          membersListEl.innerHTML = `<div class="col-sub-info">登録されているスカウトはいません。</div>`;
        } else {
          membersListEl.innerHTML = members.map(m => {
            const mTot = getTotalPoints(m);
            const mDiv = getParticipantDivision(m);
            return `
              <div class="team-member-card">
                <div style="min-width:0; flex:1 1 auto;">
                  <div style="font-size:0.98rem; font-weight:900; color:#1e1b4b; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(m.name)}</div>
                  <div style="font-size:0.78rem; font-weight:800; color:#312e81; margin-top:3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">🏎️ ${escapeHtml(m.machine)}</div>
                  <div style="font-size:0.72rem; color:#64748b;">${escapeHtml(m.carNo)}（${escapeHtml(mDiv)}）</div>
                </div>
                <div style="font-size:1.02rem; font-weight:900; color:#db2777; white-space:nowrap;">${mTot} pt</div>
              </div>
            `;
          }).join("");
        }
      }

      // チームの最近の活躍履歴（所属スカウトの1〜3位入賞やデザイン賞）
      const memberCarSet = new Set(members.map(m => m.carNo));
      const teamActivities = [];
      (appState.history || []).forEach(h => {
        if (!Array.isArray(h.placements)) return;
        const hits = h.placements.filter(pl => memberCarSet.has(pl.carNo));
        hits.forEach(hit => {
          teamActivities.push({
            raceId: h.raceId,
            time: h.time || "",
            name: hit.name,
            machine: hit.machine,
            rank: hit.rank,
            pts: hit.pts,
            votes: hit.votes,
            category: h.category
          });
        });
      });

      const actCountEl = document.getElementById("teamProfileActivityCount");
      const actListEl = document.getElementById("teamProfileActivityList");
      if (actCountEl) actCountEl.textContent = `${teamActivities.length}件`;
      if (actListEl) {
        if (teamActivities.length === 0) {
          actListEl.innerHTML = `<div class="col-sub-info">まだレース・表彰の記録はありません。</div>`;
        } else {
          actListEl.innerHTML = teamActivities.slice(0, 12).map(act => {
            const extra = (act.votes !== null && act.votes !== undefined)
              ? `${act.votes}票${act.pts ? `（+${act.pts}pt）` : ""}`
              : (act.pts !== undefined ? `+${act.pts}pt` : "");
            return `
              <div class="scout-record-item">
                <div class="scout-record-head">
                  <span>${escapeHtml(act.raceId)}</span>
                  <span class="pill-tag">${act.rank}位 ${escapeHtml(extra)}</span>
                </div>
                <div class="scout-record-body">
                  <strong>${escapeHtml(act.name)}</strong>（${escapeHtml(act.machine)}）${act.time ? ` <span class="col-sub-info">・${escapeHtml(act.time)}</span>` : ""}
                </div>
              </div>
            `;
          }).join("");
        }
      }

      if (typeof window.armOverlayHistoryGuard === "function") {
        window.armOverlayHistoryGuard();
      }
      pushedProfileHistoryState = false;
      pushedTeamProfileHistoryState = false;

      modal.classList.add("open");
      if (box) box.scrollTop = 0;
      if (typeof fitScoutNameButtons === "function") {
        setTimeout(fitScoutNameButtons, 0);
      }
    }
    window.openTeamProfileModal = openTeamProfileModal;

    function closeTeamProfileModal(fromPopState = false) {
      const modal = document.getElementById("teamProfileModal");
      const box = document.getElementById("teamProfileModalBox");
      if (!modal) return;
      modal.classList.remove("open");
      if (box) {
        box.style.transition = "";
        box.style.transform = "";
        box.style.opacity = "";
      }
      currentProfileTeamName = "";
      pushedTeamProfileHistoryState = false;
    }
    window.closeTeamProfileModal = closeTeamProfileModal;

    function cheerForCurrentTeam() {
      const tName = currentProfileTeamName;
      closeTeamProfileModal();
      openCheerModal();
      const targetInp = document.getElementById("cheerTargetInput");
      if (targetInp && tName && !targetInp.value.trim()) {
        targetInp.value = tName;
      }
    }
    window.cheerForCurrentTeam = cheerForCurrentTeam;

    /* =====================================================================
       全プロフィール・全モーダル・投影モード統合：
       右スワイプで閉じる ＋ 左端エッジスワイプHP離脱防止ガード
       - 対象：スカウト詳細／指導者詳細／チーム詳細／ルールブック＆詳細サブモーダル／
         豆知識＆クイズ／応援投稿／TEST公開中ガイド／設定・パスコード／投影モード
       - 非passive touchstart（左端 <= 36px）＆ touchmove でブラウザ標準の戻るジェスチャーを抑制
       - 左端付近で縦スクロールしたい場合も手動フォールバックで滑らかに追従
       - OSレベルの戻る（popstate）が発動した場合も最前面モーダルを閉じてHP離脱を防止
       ===================================================================== */
    (function setupUnifiedOverlaySwipeBack() {
      const LEFT_EDGE_GUARD_PX = 36;
      const SWIPE_CLOSE_THRESHOLD = 64;
      const hintEl = document.getElementById("modalSwipeBackHint");

      function getTopActiveOverlay() {
        const subKeys = Array.isArray(window.RULE_SUBMODAL_KEYS)
          ? window.RULE_SUBMODAL_KEYS
          : ["race", "team", "leader", "flow"];
        for (let i = 0; i < subKeys.length; i++) {
          const el = document.getElementById("ruleSubModal-" + subKeys[i]);
          if (el && el.classList.contains("open")) {
            return {
              kind: "modal",
              id: el.id,
              modal: el,
              box: el.querySelector(".modal-box"),
              dragLabel: "→ 右スワイプでルール一覧へ",
              readyLabel: "🏁 離すとルール一覧へ戻る",
              close: () => {
                if (typeof window.closeRuleSubModal === "function") window.closeRuleSubModal();
                else el.classList.remove("open");
              }
            };
          }
        }

        const modalEntries = [
          { id: "adminPasscodeModal", close: () => closeAdminPasscodeModal() },
          { id: "firebaseModal", close: () => closeFirebaseModal() },
          { id: "cheerModal", close: () => closeCheerModal() },
          { id: "testGuideModal", close: () => closeTestGuideModal() },
          { id: "triviaQuizModal", close: () => closeTriviaQuizModal() },
          { id: "leaderProfileModal", close: (fromPop) => closeLeaderProfileModal(fromPop) },
          { id: "teamProfileModal", close: (fromPop) => closeTeamProfileModal(fromPop) },
          { id: "scoutProfileModal", close: (fromPop) => closeScoutProfileModal(fromPop) },
          { id: "ruleModal", close: () => closeRuleModal() }
        ];

        for (let i = 0; i < modalEntries.length; i++) {
          const item = modalEntries[i];
          const el = document.getElementById(item.id);
          if (el && el.classList.contains("open")) {
            return {
              kind: "modal",
              id: item.id,
              modal: el,
              box: el.querySelector(".modal-box"),
              dragLabel: "→ 右スワイプで閉じる",
              readyLabel: "🏁 離すと速報ボードへ戻る",
              close: item.close
            };
          }
        }

        if (typeof projectorMode !== "undefined" && projectorMode) {
          return {
            kind: "projector",
            id: "projectorMode",
            modal: document.body,
            box: null,
            dragLabel: "→ 右スワイプで通常モードへ",
            readyLabel: "🏁 離すと通常画面へ戻る",
            close: () => {
              if (typeof exitProjectorMode === "function") exitProjectorMode();
            }
          };
        }

        return null;
      }

      // モーダルの開閉を監視して History ガードを確実に張る
      function observeModalsForGuard() {
        if (typeof MutationObserver === "undefined") return;
        const observer = new MutationObserver((mutations) => {
          for (let i = 0; i < mutations.length; i++) {
            const target = mutations[i].target;
            if (target && target.classList && target.classList.contains("open")) {
              if (typeof window.armOverlayHistoryGuard === "function") {
                window.armOverlayHistoryGuard();
              }
              break;
            }
          }
        });
        document.querySelectorAll(".modal-backdrop").forEach((el) => {
          observer.observe(el, { attributes: true, attributeFilter: ["class"] });
        });
      }
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", observeModalsForGuard);
      } else {
        observeModalsForGuard();
      }

      // OS標準の左端エッジ戻る／Android戻るボタンを捕捉してHP離脱を防止
      window.addEventListener("popstate", () => {
        const active = getTopActiveOverlay();
        if (!active) return;
        active.close(true);
        // まだ下層に別のモーダルや投影モードが残っていれば、次の戻る操作も保護
        if (getTopActiveOverlay() && typeof window.armOverlayHistoryGuard === "function") {
          window.armOverlayHistoryGuard();
        }
      });

      function isHorizontallyScrollableLeft(el) {
        let cur = el;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          if (cur.id === "projSlideTabs") return true;
          const style = window.getComputedStyle(cur);
          const ox = style.overflowX;
          if ((ox === "auto" || ox === "scroll") && cur.scrollWidth > cur.clientWidth + 4 && cur.scrollLeft > 2) {
            return true;
          }
          cur = cur.parentElement;
        }
        return false;
      }

      function findScrollableContainer(el, boundary) {
        let cur = el;
        while (cur && cur !== document.documentElement) {
          const style = window.getComputedStyle(cur);
          const oy = style.overflowY;
          if ((oy === "auto" || oy === "scroll") && cur.scrollHeight > cur.clientHeight + 2) {
            return cur;
          }
          if (cur === boundary) break;
          cur = cur.parentElement;
        }
        return boundary || null;
      }

      let activeCtx = null;
      let startX = 0;
      let startY = 0;
      let lastY = 0;
      let tracking = false;
      let swipeMode = "";
      let edgePrevented = false;
      let scrollTarget = null;
      let startTarget = null;

      function resetHint() {
        if (!hintEl) return;
        hintEl.classList.remove("is-active", "is-ready");
        hintEl.style.transform = "translate3d(-125%, -50%, 0)";
      }

      function resetDragStyle(ctx) {
        if (!ctx) return;
        if (ctx.kind === "projector") {
          document.body.style.transform = "";
          document.body.style.opacity = "";
        } else if (ctx.box) {
          ctx.box.style.transition = "transform 0.2s ease, opacity 0.2s ease";
          ctx.box.style.transform = "";
          ctx.box.style.opacity = "";
        }
      }

      document.addEventListener("touchstart", (e) => {
        if (!e.touches || e.touches.length !== 1) {
          tracking = false;
          resetHint();
          return;
        }

        const ctx = getTopActiveOverlay();
        if (!ctx) {
          tracking = false;
          return;
        }

        if (typeof window.armOverlayHistoryGuard === "function") {
          window.armOverlayHistoryGuard();
        }

        const t = e.touches[0];
        const target = e.target;
        const sx = t.clientX;
        const sy = t.clientY;
        const inLeftEdge = sx <= LEFT_EDGE_GUARD_PX;

        // テキスト入力欄やセレクト操作中は左端極限（<=20px）以外を邪魔しない
        if (target && target.closest && target.closest("input, textarea, select") && sx > 20) {
          tracking = false;
          return;
        }
        // 横スクロール可能な内部領域（左にスクロール余白がある場合）は左端ゾーン以外で優先
        if (!inLeftEdge && isHorizontallyScrollableLeft(target)) {
          tracking = false;
          return;
        }

        activeCtx = ctx;
        startX = sx;
        startY = sy;
        lastY = sy;
        tracking = true;
        swipeMode = "";
        edgePrevented = false;
        startTarget = target;
        scrollTarget = findScrollableContainer(target, ctx.box || ctx.modal);

        // 左端付近のタッチでブラウザ標準の「エッジスワイプ戻る（HP離脱）」を最大限ブロック
        const isInteractive = !!(target && target.closest && target.closest("button, a, input, select, textarea, label"));
        if (inLeftEdge && !isInteractive && e.cancelable) {
          e.preventDefault();
          edgePrevented = true;
        }
      }, { passive: false });

      document.addEventListener("touchmove", (e) => {
        if (!tracking || !activeCtx || !e.touches || e.touches.length !== 1) return;
        const t = e.touches[0];
        const dx = t.clientX - startX;
        const dy = t.clientY - startY;
        const stepY = t.clientY - lastY;
        lastY = t.clientY;

        if (!swipeMode) {
          const horizTrigger = edgePrevented ? 8 : 12;
          const ratio = edgePrevented ? 1.12 : 1.25;
          if (dx > horizTrigger && dx > Math.abs(dy) * ratio) {
            swipeMode = "back";
          } else if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
            swipeMode = "scroll";
          } else if (dx < -14 && Math.abs(dx) > Math.abs(dy)) {
            tracking = false;
            return;
          }
        }

        if (swipeMode === "scroll") {
          // 左端preventDefault中に縦スクロール意図だった場合は手動で縦スクロールを補完
          if (edgePrevented && scrollTarget) {
            if (e.cancelable) e.preventDefault();
            scrollTarget.scrollTop -= stepY;
          }
          return;
        }

        if (swipeMode === "back" && dx > 0) {
          if (e.cancelable) e.preventDefault();
          if (activeCtx.kind === "projector") {
            const clamped = Math.min(dx, 140);
            document.body.style.transform = `translateX(${Math.round(clamped * 0.45)}px)`;
            document.body.style.opacity = String(Math.max(0.75, 1 - clamped / 420));
          } else if (activeCtx.box) {
            const clamped = Math.min(dx, 260);
            activeCtx.box.style.transition = "none";
            activeCtx.box.style.transform = `translateX(${clamped}px)`;
            activeCtx.box.style.opacity = String(Math.max(0.45, 1 - clamped / 420));
          }

          if (hintEl) {
            const progress = Math.min(1, Math.max(0, dx / (SWIPE_CLOSE_THRESHOLD + 8)));
            const shiftPct = -120 + progress * 120;
            hintEl.classList.add("is-active");
            hintEl.style.transform = `translate3d(${shiftPct.toFixed(1)}%, -50%, 0)`;
            if (dx >= SWIPE_CLOSE_THRESHOLD) {
              hintEl.classList.add("is-ready");
              hintEl.textContent = activeCtx.readyLabel || "🏁 離すと閉じる";
            } else {
              hintEl.classList.remove("is-ready");
              hintEl.textContent = activeCtx.dragLabel || "→ 右スワイプで閉じる";
            }
          }
        }
      }, { passive: false });

      function finishOverlayTouch(e) {
        if (!tracking) return;
        const ctx = activeCtx;
        const mode = swipeMode;
        const wasEdgePrevented = edgePrevented;
        const tappedTarget = startTarget;

        tracking = false;
        activeCtx = null;
        swipeMode = "";
        edgePrevented = false;
        scrollTarget = null;
        startTarget = null;
        resetHint();
        resetDragStyle(ctx);

        if (!ctx) return;
        const touch = (e.changedTouches && e.changedTouches[0]) || null;
        const endX = touch ? touch.clientX : startX;
        const endY = touch ? touch.clientY : startY;
        const dx = endX - startX;
        const dy = endY - startY;

        if (mode === "back" && dx >= SWIPE_CLOSE_THRESHOLD && dx > Math.abs(dy) * 1.15) {
          ctx.close(false);
          return;
        }
        // 左端の暗い背景（backdrop）を単純タップした場合も閉じる動作を維持
        if (wasEdgePrevented && ctx.kind === "modal" && tappedTarget === ctx.modal && Math.abs(dx) < 10 && Math.abs(dy) < 10) {
          ctx.close(false);
        }
      }

      document.addEventListener("touchend", finishOverlayTouch, { passive: true });
      document.addEventListener("touchcancel", () => {
        const ctx = activeCtx;
        tracking = false;
        activeCtx = null;
        swipeMode = "";
        edgePrevented = false;
        scrollTarget = null;
        startTarget = null;
        resetHint();
        resetDragStyle(ctx);
      }, { passive: true });
    })();

    let currentTriviaModalTab = "trivia";

    function openTriviaQuizModal(tabKey = "trivia") {
      const modal = document.getElementById("triviaQuizModal");
      if (!modal) return;
      if (typeof window.armOverlayHistoryGuard === "function") window.armOverlayHistoryGuard();
      switchTriviaModalTab(tabKey);
      modal.classList.add("open");
    }
    window.openTriviaQuizModal = openTriviaQuizModal;

    function closeTriviaQuizModal() {
      const modal = document.getElementById("triviaQuizModal");
      if (modal) modal.classList.remove("open");
    }
    window.closeTriviaQuizModal = closeTriviaQuizModal;

    function switchTriviaModalTab(tabKey) {
      currentTriviaModalTab = tabKey === "quiz" ? "quiz" : "trivia";
      ["trivia", "quiz"].forEach(k => {
        const btn = document.getElementById("triviaModalTabBtn-" + k);
        const pane = document.getElementById("triviaModalPane-" + k);
        if (btn) btn.classList.toggle("active", k === currentTriviaModalTab);
        if (pane) pane.classList.toggle("active", k === currentTriviaModalTab);
      });
      const body = document.getElementById("triviaModalBody");
      if (body) body.scrollTop = 0;
      const shortcutBtn = document.getElementById("triviaModalSwitchShortcutBtn");
      if (shortcutBtn) {
        shortcutBtn.textContent = currentTriviaModalTab === "trivia"
          ? "🎩 B-Pからの挑戦状へ"
          : "📚 豆知識（10選）を見る";
      }
      if (currentTriviaModalTab === "quiz") {
        renderBpQuiz();
      }
    }
    window.switchTriviaModalTab = switchTriviaModalTab;

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const m = document.getElementById("triviaQuizModal");
        if (m && m.classList.contains("open")) closeTriviaQuizModal();
      }
    });

    function switchBottomTab(bTabName) {
      if (bTabName === "trivia-quiz") {
        openTriviaQuizModal("trivia");
        return;
      }
      document.querySelectorAll(".bottom-tab-btn").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-btab") === bTabName);
      });
      document.querySelectorAll(".bottom-tab-panel").forEach(panel => {
        panel.classList.toggle("active", panel.id === "btab-" + bTabName);
      });
    }
    window.switchBottomTab = switchBottomTab;

    const BP_QUIZ_ITEMS = [
      {
        q: "人類で初めて月面を歩いた12人の宇宙飛行士のうち、ボーイスカウト経験者は何人いるでしょう？",
        cat: "世界のリーダーとスカウト",
        options: [
          "3人",
          "7人",
          "11人"
        ],
        answer: 2,
        explain: "B-Pより：「なんと12人中11人が元ボーイスカウトなんじゃ！日本の宇宙飛行士・野口聡一さんやビル・ゲイツもスカウト出身じゃよ。自然の中で培う挑戦心が世界へ羽ばたく力になるのじゃ！」"
      },
      {
        q: "ボーイスカウトを続けて最高位の「富士スカウト章」を取得すると、代表スカウトがお祝いで訪問する場所はどこでしょう？",
        cat: "スカウトの最高位",
        options: [
          "富士山の頂上",
          "内閣総理大臣官邸・皇室（表敬訪問）",
          "国会議事堂の屋上"
        ],
        answer: 1,
        explain: "B-Pより：「正解は内閣総理大臣官邸や皇室への表敬訪問じゃ！計画力・奉仕精神・やり抜く力の証として、大学の総合型選抜や就職活動でも高く評価される一生の誇りになるぞ！」"
      },
      {
        q: "世界的映画監督スティーブン・スピルバーグが、少年時代に映画制作を始めるきっかけになったボーイスカウトの活動はどれでしょう？",
        cat: "有名人とスカウト",
        options: [
          "「写真」の技能章（メリットバッジ）取得のために8ミリ映画を撮った",
          "キャンプファイヤーの司会を任された",
          "パインウッドダービーの実況中継をした"
        ],
        answer: 0,
        explain: "B-Pより：「スピルバーグ監督は12歳の時、ボーイスカウトの『写真』バッジを取るために初めて短い映画を撮影したのが原点なんじゃ！小さな挑戦が一生の夢につながる好例じゃな！」"
      },
      {
        q: "ボーイスカウトが首に巻いている「チーフ（ネッカチーフ）」は、災害時やけがの時に何の代わりとして使えるでしょう？",
        cat: "そなえよつねに・防災力",
        options: [
          "けがの手当に使う「三角巾」や止血帯",
          "料理のなべつかみ専用",
          "ただのおしゃれ用で実用性はない"
        ],
        answer: 0,
        explain: "B-Pより：「チーフはいざという時に三角巾として腕を吊ったり傷を守ったりできる万能アイテムじゃ！ロープワークや火おこしとあわせて、自分と家族を守る防災力が自然と身につくのじゃよ！」"
      },
      {
        q: "パインウッドダービーが1953年に生まれたきっかけを作ったのは誰でしょう？",
        cat: "パインウッドダービーの歴史",
        options: [
          "年齢制限で大型レースに出られなかった息子を喜ばせたかったカブ隊長のドン・マーフィーさん",
          "F1ドライバーが子どもの工作教室用に作ったキット",
          "イギリス王室のパレード用おもちゃ"
        ],
        answer: 0,
        explain: "B-Pより：「1953年、カリフォルニアのカブ隊長ドン・マーフィーさんが、息子さんのために木から削って走らせるレースを考えたのが始まりじゃ。おうちの人と一緒に工夫する心が大切なんじゃよ！」"
      },
      {
        q: "パインウッドダービーのマシンは、何の力で坂を下りて走るでしょう？",
        cat: "速さの科学",
        options: [
          "小さな乾電池とモーター",
          "スタート台の坂を下る「重力（位置エネルギー）」",
          "しっぽから出るジェット噴射"
        ],
        answer: 1,
        explain: "B-Pより：「動力は『重力』だけじゃ！規定の重さ（約141.7g以内）で重心バランスや車軸の摩擦を工夫するのは、まさに生きた理科・物理の探究なんじゃよ！」"
      },
      {
        q: "ボーイスカウト運動が始まった1907年、最初の実験キャンプが行われた場所はどこでしょう？",
        cat: "ボーイスカウトの原点",
        options: [
          "イギリスの「ブラウンシー島」",
          "アメリカの「グランドキャニオン」",
          "日本の「富士山ふもと」"
        ],
        answer: 0,
        explain: "B-Pより：「大正解じゃ！1907年、わしが20人の少年たちとイギリス南部の『ブラウンシー島』で開いた実験キャンプが、世界のボーイスカウト運動の出発点じゃよ！」"
      },
      {
        q: "1922年（大正11年）に誕生した「少年団日本連盟（現・ボーイスカウト日本連盟）」の初代総長は誰でしょう？",
        cat: "日本のスカウトの歴史",
        options: [
          "後藤新平（ごとう しんぺい）",
          "坂本龍馬（さかもと りょうま）",
          "徳川家康（とくがわ いえやす）"
        ],
        answer: 0,
        explain: "B-Pより：「よく知っておるのう！医師であり東京市長や鉄道院総裁などを務めた後藤新平氏が初代総長となり、日本のスカウト運動の礎を築いたのじゃ！」"
      },
      {
        q: "スカウト同士が出会ったとき、友情と勇気の証として交わす握手の作法はどちらの手でしょう？",
        cat: "スカウトの作法",
        options: [
          "左手（心臓に近く、盾を下ろして心を開く証）",
          "右手（どんな時も右手だけ）",
          "両手でハイタッチ"
        ],
        answer: 0,
        explain: "B-Pより：「左手の握手じゃ！かつて盾を持つ左手を差し出すことは『相手を信頼して心を開く』という勇気の証。世界中のスカウトに共通する誇りある挨拶なんじゃ！」"
      },
      {
        q: "2027年夏にポーランド・グダニスクで開かれる第26回世界スカウトジャンボリーのテーマはどれでしょう？",
        cat: "世界スカウトジャンボリー",
        options: [
          "Bravely（勇敢に）",
          "Slowly（ゆっくりと）",
          "Quietly（静かに）"
        ],
        answer: 0,
        explain: "B-Pより：「第26回世界スカウトジャンボリーのテーマは『Bravely（勇敢に）』じゃ！世界スカウト機構（WOSM）には176の国と地域が加盟し、6,000万人以上の仲間が活動しておる。世界ジャンボリーは150を超える国と地域から数万人が集う、世界最大級の国際青少年キャンプのひとつなんじゃ！」"
      }
    ];

    const bpQuizAnswers = {};

    function answerBpQuiz(qIdx, optIdx) {
      if (bpQuizAnswers[qIdx] !== undefined) return;
      bpQuizAnswers[qIdx] = optIdx;
      renderBpQuiz();
    }
    window.answerBpQuiz = answerBpQuiz;

    function resetBpQuiz() {
      Object.keys(bpQuizAnswers).forEach(k => delete bpQuizAnswers[k]);
      renderBpQuiz();
      showToast("クイズをリセットしました");
    }
    window.resetBpQuiz = resetBpQuiz;

    function renderBpQuiz() {
      const container = document.getElementById("bpQuizContainer");
      const progressEl = document.getElementById("bpQuizProgressText");
      if (!container) return;

      const totalQ = BP_QUIZ_ITEMS.length;
      const answeredCount = Object.keys(bpQuizAnswers).length;
      let correctCount = 0;
      Object.entries(bpQuizAnswers).forEach(([qIdx, chosenOpt]) => {
        if (BP_QUIZ_ITEMS[Number(qIdx)] && BP_QUIZ_ITEMS[Number(qIdx)].answer === chosenOpt) {
          correctCount += 1;
        }
      });

      if (progressEl) {
        progressEl.textContent = `📊 回答状況：${answeredCount} / ${totalQ}問 回答済み（正解 ${correctCount}問）`;
      }

      container.innerHTML = BP_QUIZ_ITEMS.map((item, idx) => {
        const chosen = bpQuizAnswers[idx];
        const isAnswered = chosen !== undefined;
        const isCorrect = isAnswered && chosen === item.answer;

        const optsHtml = item.options.map((optText, oIdx) => {
          let cls = "bp-opt-btn";
          if (isAnswered) {
            if (oIdx === item.answer) cls += " is-correct";
            else if (oIdx === chosen) cls += " is-wrong";
          }
          const prefix = ["ア", "イ", "ウ"][oIdx] || String(oIdx + 1);
          return `<button type="button" class="${cls}" ${isAnswered ? "disabled" : ""} onclick="answerBpQuiz(${idx}, ${oIdx})">${prefix}. ${escapeHtml(optText)}</button>`;
        }).join("");

        const verdictLabel = isAnswered
          ? (isCorrect ? "🎉 大正解！B-P卿も拍手じゃ！" : "💡 なるほど！解説をチェックしよう！")
          : "";

        return `
          <div class="bp-quiz-card">
            <div class="bp-quiz-qhead">
              <span class="bp-quiz-qnum">第${idx + 1}問 / 全${totalQ}問</span>
              <span class="bp-quiz-cat">${escapeHtml(item.cat)}</span>
            </div>
            <div class="bp-quiz-question">Q${idx + 1}. ${escapeHtml(item.q)}</div>
            <div class="bp-quiz-options">${optsHtml}</div>
            <div class="bp-quiz-explain ${isAnswered ? "show" : ""}">
              <div style="font-weight:900; margin-bottom:4px;">${verdictLabel}</div>
              <div>${escapeHtml(item.explain)}</div>
            </div>
          </div>
        `;
      }).join("");
    }

    // =========================================================================
    // 内蔵サンプルCSV取り込み・保存（テストガイド削除後も利用可能な独立機能）
    // =========================================================================
    function loadEmbeddedSampleCsvRoster(resetScores = true, closeGuideAfter = false) {
      if (typeof EMBEDDED_SAMPLE_ROSTER_CSV !== "string" || !EMBEDDED_SAMPLE_ROSTER_CSV.trim()) {
        showToast("内蔵サンプルCSVが見つかりません");
        return null;
      }
      const ta = document.getElementById("rosterInput");
      if (ta) ta.value = EMBEDDED_SAMPLE_ROSTER_CSV;

      const result = applyCsvTextToRoster(EMBEDDED_SAMPLE_ROSTER_CSV, true, resetScores);
      const sumBox = document.getElementById("adminCsvUploadSummary");
      if (result && sumBox) {
        sumBox.style.display = "block";
        sumBox.innerHTML = `
          <div>✅ <strong>内蔵サンプルCSV（${escapeHtml(EMBEDDED_SAMPLE_CSV_FILENAME)}）</strong> を取り込みました：スカウト <strong>${result.scoutCount}台</strong>（${escapeHtml(result.divSummary)}）／ 指導者 <strong>${result.leaderCount}台</strong> ／ 全 <strong>${result.teamCount}チーム</strong></div>
          <div style="margin-top:4px; font-size:0.78rem; color:#1e3a8a;">📊 自動展開されたレース構成：${escapeHtml(result.blueprintSummary || "")}</div>
          <div style="margin-top:8px;">
            <button type="button" class="btn-primary" style="padding:7px 14px; font-size:0.8rem;" onclick="simulateVirtualTournamentFromCurrentRoster()">🎲 この名簿で仮想レースをシミュレーションする</button>
          </div>
        `;
      }
      if (closeGuideAfter) {
        closeTestGuideModal();
      }
      return result;
    }
    window.loadEmbeddedSampleCsvRoster = loadEmbeddedSampleCsvRoster;

    function loadEmbeddedSampleCsvAndSimulate() {
      const res = loadEmbeddedSampleCsvRoster(true, false);
      if (!res) return;
      simulateVirtualTournamentFromCurrentRoster(true);
      closeTestGuideModal();
      switchTab("ranking");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    window.loadEmbeddedSampleCsvAndSimulate = loadEmbeddedSampleCsvAndSimulate;

    function downloadEmbeddedSampleCsv() {
      try {
        const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
        const blob = new Blob([bom, EMBEDDED_SAMPLE_ROSTER_CSV], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = EMBEDDED_SAMPLE_CSV_FILENAME;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(`💾 ${EMBEDDED_SAMPLE_CSV_FILENAME} を保存しました`);
      } catch (_) {
        showToast("サンプルCSVの保存に失敗しました");
      }
    }
    window.downloadEmbeddedSampleCsv = downloadEmbeddedSampleCsv;

    // =========================================================================
    // PRELAUNCH_TEST_GUIDE_MODULE（完全分離・null安全：ボタン/モーダル削除時も無エラー）
    // =========================================================================
    function initPrelaunchTestGuide() {
      const enabled = (typeof ENABLE_PRELAUNCH_TEST_GUIDE === "undefined") ? true : Boolean(ENABLE_PRELAUNCH_TEST_GUIDE);
      if (!enabled) {
        document.querySelectorAll('[data-prelaunch-only="true"]').forEach(el => {
          el.remove();
        });
      }
    }

    function openTestGuideModal(e) {
      if (e && e.preventDefault) e.preventDefault();
      const el = document.getElementById("testGuideModal");
      if (!el) return;
      if (typeof window.armOverlayHistoryGuard === "function") window.armOverlayHistoryGuard();
      el.classList.add("open");
      const body = el.querySelector(".test-guide-body");
      if (body) body.scrollTop = 0;
    }
    window.openTestGuideModal = openTestGuideModal;

    function closeTestGuideModal() {
      const el = document.getElementById("testGuideModal");
      if (el) el.classList.remove("open");
    }
    window.closeTestGuideModal = closeTestGuideModal;

    function resetScoresFromTestGuide() {
      closeTestGuideModal();
      resetToCleanProductionState();
    }
    window.resetScoresFromTestGuide = resetScoresFromTestGuide;

    function ensureDefaultPhotoCarSelected() {
      const sel = document.getElementById("photoCarSelect");
      if (!sel) return "";
      if (sel.value) return sel.value;
      const firstValid = Array.from(sel.options).find(opt => opt.value);
      if (firstValid) {
        sel.value = firstValid.value;
        if (typeof handlePhotoCarSelectChange === "function") {
          handlePhotoCarSelectChange();
        }
        return firstValid.value;
      }
      return "";
    }

    function triggerMachinePhotoPicker(mode = "camera") {
      const chosenCar = ensureDefaultPhotoCarSelected();
      if (!chosenCar) {
        showToast("対象マシンが見つかりません。先に名簿を読み込んでください。");
        return;
      }
      const inputId = mode === "library" ? "photoLibraryInput" : "photoCameraInput";
      const inp = document.getElementById(inputId);
      if (inp) {
        inp.value = "";
        inp.click();
      }
    }
    window.triggerMachinePhotoPicker = triggerMachinePhotoPicker;

    function previewSelectedPhotoCarProfile() {
      const sel = document.getElementById("photoCarSelect");
      const carNo = sel ? sel.value : "";
      if (!carNo) {
        showToast("確認するマシンを選択してください");
        return;
      }
      const found = typeof findPersonByCarNo === "function" ? findPersonByCarNo(carNo) : null;
      if (found && found.isLeader && typeof openLeaderProfileModal === "function") {
        openLeaderProfileModal(carNo);
      } else if (typeof openScoutProfileModal === "function") {
        openScoutProfileModal(carNo);
      }
    }
    window.previewSelectedPhotoCarProfile = previewSelectedPhotoCarProfile;

    function openAdminFromTestGuide(subTabKey = "setup") {
      closeTestGuideModal();
      const targetSub = subTabKey || "setup";
      const openWithSub = () => {
        actuallyOpenAdminInputTab();
        if (typeof switchAdminSubTab === "function") {
          switchAdminSubTab(targetSub);
        }
        if (targetSub === "photo") {
          ensureDefaultPhotoCarSelected();
        }
      };
      if (typeof isAdminPasscodeUnlocked === "function" && isAdminPasscodeUnlocked()) {
        openWithSub();
      } else if (typeof openAdminPasscodeModal === "function") {
        openAdminPasscodeModal(openWithSub);
      } else {
        openWithSub();
      }
    }
    window.openAdminFromTestGuide = openAdminFromTestGuide;

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const tg = document.getElementById("testGuideModal");
        if (tg && tg.classList.contains("open")) closeTestGuideModal();
      }
    });


    document.addEventListener("DOMContentLoaded", () => {
      initPrelaunchTestGuide();
      initProjectorSwipeToExit();
      loadLocalState();
      if (appState.leaderMatches && Object.keys(appState.leaderMatches).length > 0 && (!appState.leaderRacePlans || Object.keys(appState.leaderRacePlans).length === 0)) {
        appState.leaderRacePlans = buildLeaderRacePlansFromMatches(appState.leaderMatches);
      }
      renderSelectOptions();
      updateRacePreview();
      updateDesignAwardTitleDefault();
      renderBpQuiz();
      renderAll();
      startCheerQueueTimer();
      startSyncLoop();
    });
