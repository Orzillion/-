/* 설정·도구 접기 막대 + 경기 목록(최대 10경기: 대회명·팀 A/B) — 팀·대회명 한 번에 불러오기 */
(function () {
  'use strict';
  if (window.__matchListInit) return;
  window.__matchListInit = true;

  var LS_GAMES = 'matchListV1';
  var LS_FOLD = 'ctrlUtilRowsFolded';
  var MAX_GAMES = 10;

  function $(id) { return document.getElementById(id); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* noop */ } }

  /* 날짜·시간이 빠른 경기가 앞 · 시간 미정은 맨 뒤 · 같으면 등록 순서 유지 */
  function sortGames(arr) {
    return arr.map(function (g, i) { return { g: g, i: i }; }).sort(function (x, y) {
      var a = x.g.w || '', b = y.g.w || '';
      if (a && !b) return -1;
      if (!a && b) return 1;
      if (a !== b) return a < b ? -1 : 1;
      return x.i - y.i;
    }).map(function (o) { return o.g; });
  }
  function readGames() {
    try {
      var a = JSON.parse(lsGet(LS_GAMES) || '[]');
      if (!Array.isArray(a)) return [];
      return sortGames(a.slice(0, MAX_GAMES).map(function (g) {
        return { t: String((g && g.t) || ''), a: String((g && g.a) || ''), b: String((g && g.b) || ''), w: String((g && g.w) || ''), aId: String((g && g.aId) || ''), bId: String((g && g.bId) || ''), aLogo: String((g && g.aLogo) || ''), bLogo: String((g && g.bLogo) || '') };
      }));
    } catch (e) { return []; }
  }
  function writeGames(arr) { lsSet(LS_GAMES, JSON.stringify(sortGames(arr).slice(0, MAX_GAMES))); try { clearTimeout(writeGames._t); writeGames._t = setTimeout(function () { if (typeof syncPush === 'function' && alertMin()) syncPush(false); }, 800); } catch (e) { /* noop */ } }

  function logoSrcOfItem(it) {
    var d = (it && it.data) || {};
    var raw = String(d.logoUrl || '').trim();
    var id = String((it && it.id) || d.id || '').replace(/_clone.*$/, '');
    if (raw.indexOf('data:') === 0) return id ? '/api/teams/' + encodeURIComponent(id) + '/logo' : '';
    if (raw.indexOf('/api/teams/') === 0) return raw;
    if (id && (raw.indexOf('/team-logos/') === 0 || d.hasLogo === true)) return '/api/teams/' + encodeURIComponent(id) + '/logo';
    return raw;
  }
  function gameLogo(logo, id) {
    if (logo) return logo;
    if (id && String(id).indexOf('country:') === 0) return '/flags/rq/' + String(id).slice(8) + '.png';
    return id ? '/api/teams/' + encodeURIComponent(String(id).replace(/_clone.*$/, '')) + '/logo' : '';
  }
  function logoImg(url) {
    if (!url) return '';
    return '<img class="ml-lg" src="' + esc(url) + '" alt="" onerror="this.style.display=\'none\'">';
  }
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  function fmtWhen(w) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(w || ''));
    if (!m) return String(w || '');
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return m[1] + '.' + m[2] + '.' + m[3] + '(' + WD[d.getDay()] + ') ' + m[4] + ':' + m[5];
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- 저장된 팀(로스터 슬롯) 찾기 ---------- */
  function savedTeamNames() {
    var out = [];
    var max = (typeof SAVED_ROSTER_MAX !== 'undefined') ? SAVED_ROSTER_MAX : 200;
    for (var s = 1; s <= max; s++) {
      var raw = lsGet('savedRoster_' + s);
      if (!raw) continue;
      try {
        var d = JSON.parse(raw);
        if (d && d.name && out.indexOf(d.name) < 0) out.push(d.name);
      } catch (e) { /* noop */ }
    }
    return out;
  }
  function findSavedRoster(name) {
    var want = String(name || '').trim().toLowerCase();
    if (!want) return null;
    var max = (typeof SAVED_ROSTER_MAX !== 'undefined') ? SAVED_ROSTER_MAX : 200;
    for (var s = 1; s <= max; s++) {
      var raw = lsGet('savedRoster_' + s);
      if (!raw) continue;
      try {
        var d = JSON.parse(raw);
        if (d && String(d.name || '').trim().toLowerCase() === want) return d;
      } catch (e) { /* noop */ }
    }
    return null;
  }

  /* ---------- 경기 적용 ---------- */
  function cloudRow(id) {
    return window.ensureFirebaseTeamCache().then(function (teams) {
      var it = (teams || []).find(function (t) { return t && String(t.id) === String(id); });
      if (it && it.data) return it.data;
      if (typeof window.fetchFirebaseTeamById === 'function') return window.fetchFirebaseTeamById(id);
      return null;
    });
  }
  function applyTeamLocal(team, name) {
    name = String(name || '').trim();
    if (!name) return 'skip';
    var data = findSavedRoster(name);
    if (data && typeof setRosterDataFromSave === 'function') {
      setRosterDataFromSave(team, data);
      return 'roster';
    }
    var el = $(team === 'A' ? 'teamA' : 'teamB');
    if (el) el.value = name;
    lsSet(team === 'A' ? 'teamAName' : 'teamBName', name);
    try { if (typeof updateTeamDisplay === 'function') updateTeamDisplay(team); } catch (e1) { /* noop */ }
    try { if (typeof tryResolveEmblemFromDbAsync === 'function') tryResolveEmblemFromDbAsync(team, name, true); } catch (e2) { /* noop */ }
    try { if (typeof updateAll === 'function') updateAll(); } catch (e3) { /* noop */ }
    return 'name';
  }
  /* 클라우드 팀(id) → 로컬 저장 로스터 → 이름만, 순서로 시도 */
  function applyTeam(team, name, id) {
    if (id && String(id).indexOf('country:') === 0 && typeof window.applyCountryTeam === 'function') {
      try { window.applyCountryTeam(team, String(id).slice(8), name); return Promise.resolve('country'); } catch (eC) { return Promise.resolve(applyTeamLocal(team, name)); }
    }
    if (id && typeof window.ensureFirebaseTeamCache === 'function' && typeof window.applyTeamDataFromFirebase === 'function') {
      return cloudRow(id).then(function (row) {
        if (!row) return applyTeamLocal(team, name);
        return Promise.resolve(window.applyTeamDataFromFirebase(team, row)).then(function () { return 'cloud'; });
      }).catch(function () { return applyTeamLocal(team, name); });
    }
    return Promise.resolve(applyTeamLocal(team, name));
  }
  function applyGame(g) {
    var title = String(g.t || '').trim();
    if (title) {
      var ta = $('titleA');
      if (ta) {
        ta.value = title;
        try { if (typeof syncActiveTitle === 'function') syncActiveTitle(); } catch (e) { /* noop */ }
      }
    }
    try { if (lsGet('gameInProgress') !== 'true') lsSet('matchListNeedStart', '1'); else lsSet('matchListNeedStart', ''); } catch (eF) { /* noop */ }
    try { if (typeof window.prepareScheduledMatchOnBoard === 'function') window.prepareScheduledMatchOnBoard(title); } catch (eP) { /* noop */ }
    toast('불러오는 중…');
    /* 원정·홈 동시에 불러온다(순서대로 하면 클라우드 조회가 두 번 직렬로 걸림) */
    Promise.all([applyTeam('A', g.a, g.aId), applyTeam('B', g.b, g.bId)]).then(function (rs) {
      var ra = rs[0], rb = rs[1];
      try { if (typeof window.resetGameStateForNewGame === 'function') window.resetGameStateForNewGame(); } catch (eR) { /* noop */ }
      try { if (typeof window.updateAll === 'function') window.updateAll(); } catch (eU) { /* noop */ }
      var tag = function (r) { return r === 'cloud' ? '(클라우드)' : (r === 'country' ? '(국가대표)' : (r === 'roster' ? '(로스터)' : '')); };
      toast('불러옴 · ' + (g.a || '원정') + tag(ra) + ' vs ' + (g.b || '홈') + tag(rb));
    });
  }
  /* 진행 중인 경기가 있으면: 이전 팀 기록으로 경기종료(기존 경기종료 절차) → 끝나면 새 경기 불러오기 */
  function endRunningThenApply(g) {
    if (typeof window.endGame !== 'function') { applyGame(g); return; }
    toast('진행 중인 경기를 먼저 종료합니다…');
    try { window.endGame(); } catch (e) { toast('경기 종료를 시작하지 못했습니다'); return; }
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (lsGet('gameInProgress') !== 'true') {
        clearInterval(timer);
        setTimeout(function () { applyGame(g); }, 700);
      } else if (tries > 450) { /* 약 3분 — 경기종료를 취소했거나 끝나지 않음 */
        clearInterval(timer);
        toast('경기종료가 완료되지 않아 불러오기를 취소했습니다');
      }
    }, 400);
  }
  function confirmApply(g) {
    var running = lsGet('gameInProgress') === 'true';
    var msg = '"' + (g.a || '원정') + ' vs ' + (g.b || '홈') + '" 경기를 불러올까요?\n'
      + (running ? '진행 중인 경기가 있어, 먼저 현재 팀 기록으로 경기를 종료한 뒤 불러옵니다.\n' : '')
      + '팀·로스터·대회 이름이 바뀌고, 점수·카운트·주자가 모두 초기화되어 1회초로 이동합니다.';
    var go = function () { if (running) endRunningThenApply(g); else applyGame(g); };
    if (typeof showGameConfirmModal === 'function') {
      closeList();
      showGameConfirmModal({ message: msg, onConfirm: go });
    } else if (window.confirm(msg)) {
      go();
      closeList();
    }
  }

  /* ---------- 스타일 ---------- */
  function injectCss() {
    if ($('matchListCss')) return;
    var st = document.createElement('style');
    st.id = 'matchListCss';
    st.textContent = [
      '.ml-bar{display:flex;gap:6px;align-items:center;width:100%;margin:2px 0 3px}',
      '.ml-fold{flex:1;min-width:0;display:flex;align-items:center;gap:8px;height:34px;padding:0 10px;border-radius:8px;border:1px solid rgba(255,255,255,.28);background:#16233b;color:#fff;font-size:13px;font-weight:800;cursor:pointer;text-align:left}',
      '.ml-fold .ml-arr{display:inline-block;transition:transform .15s}',
      '.ml-fold.is-closed .ml-arr{transform:rotate(-90deg)}',
      '.ml-dots{margin-left:auto;display:flex;gap:5px;align-items:center}',
      '.ml-clock{margin-left:8px;font-size:12px;font-weight:900;color:#ffd23f;font-variant-numeric:tabular-nums;letter-spacing:.3px}',
      '.ml-dot{font-size:10px;padding:2px 6px;border-radius:999px;font-weight:800;color:#fff}',
      '.ml-dot.on{background:#dc2626}.ml-dot.bell{background:#ef4444}',
      '.ml-open{flex:none;height:34px;padding:0 10px;border-radius:8px;border:1.5px solid #ffd23f;background:#2a2410;color:#ffd23f;font-size:13px;font-weight:900;cursor:pointer;white-space:nowrap}',
      '.ml-folded,html body .row-title.row-first.row-settings-utils-top.ml-folded,html body .row-title.row-first.row-settings-utils-bottom.ml-folded{display:none !important;min-height:0 !important;height:0 !important;margin:0 !important;padding:0 !important;border:0 !important;overflow:hidden !important}',
      '#matchListModal{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.6);display:none;align-items:flex-end;justify-content:center}',
      '#matchListModal.show{display:flex}',
      '.ml-sheet{width:100%;max-width:430px;max-height:88vh;overflow:auto;background:#0f1a2e;color:#fff;border-radius:16px 16px 0 0;border:1px solid rgba(255,255,255,.18);padding:14px;-webkit-overflow-scrolling:touch}',
      '.ml-sheet h3{margin:0 0 4px;font-size:16px}',
      '.ml-sub{font-size:11px;color:#9fb3d1;margin-bottom:10px}',
      '.ml-x{float:right;background:none;border:0;color:#fff;font-size:20px;cursor:pointer}',
      '.ml-card{display:grid;grid-template-columns:26px minmax(0,1fr) auto auto;grid-template-rows:auto auto auto;column-gap:10px;row-gap:4px;align-items:center;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#16233b;margin-bottom:7px;cursor:pointer}',
      '.ml-no{grid-column:1;grid-row:1 / 4;width:26px;height:26px;border-radius:50%;background:#ffd23f;color:#111;font-weight:900;display:flex;align-items:center;justify-content:center;flex:none}',
      '.ml-body{display:contents}',
      '.ml-card>.ml-t{grid-column:2 / 5;grid-row:1}',
      '.ml-card>.ml-m{grid-column:2 / 5;grid-row:2;margin-top:0;min-width:0}',
      '.ml-card>.ml-when{grid-column:2;grid-row:3;min-width:0}',
      '.ml-card>.ml-edit{box-sizing:border-box;text-align:center}',
      '.ml-card>.ml-edit[data-e]{grid-column:4;grid-row:3;min-width:48px;padding:5px 10px}',
      '.ml-card>.ml-swap{grid-column:3;grid-row:3;padding:5px 8px;font-size:11px}',
      '.ml-t{font-size:11px;color:#ffe08a;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ml-m{font-size:15px;font-weight:900;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ml-m i{font-style:normal;color:#9fb3d1;font-size:11px;margin:0 6px}',
      '.ml-w{flex:none;font-size:10px;line-height:1.3;color:#9fb3d1;text-align:right}',
      '.ml-edit{flex:none;border:1px solid rgba(255,255,255,.3);background:transparent;color:#fff;border-radius:6px;font-size:11px;padding:4px 7px;cursor:pointer}',
      '.ml-whenrow{display:flex;align-items:center;gap:8px;margin-top:4px}',
      '.ml-whenrow .ml-swap{margin-left:auto;padding:3px 8px;font-size:11px}',
      '.ml-when{flex:1;min-width:0;font-size:12px;font-weight:800;color:#9fd0ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ml-when0{color:#6f86a8;font-weight:600}',
      '.ml-btns{flex:none;display:flex;gap:5px}',
      '.ml-swap{border-color:#6aa7ff;color:#cfe3ff;white-space:nowrap}',
      '.ml-empty{display:flex;border-style:dashed;color:#9fb3d1;justify-content:center;font-size:13px;cursor:default}',
      '.ml-form{display:none;margin:6px 0 10px;padding:10px;border-radius:10px;background:#0b1424;border:1px solid #ffd23f}',
      '.ml-form.show{display:block}',
      '.ml-form label{display:block;font-size:11px;color:#9fb3d1;margin:6px 0 2px}',
      '.ml-form input{width:100%;box-sizing:border-box;height:36px;border-radius:6px;border:1px solid rgba(255,255,255,.25);background:#16233b;color:#fff;padding:0 8px;font-size:16px}',
      '.ml-two{display:flex;gap:6px}',
      '.ml-fb{display:flex;gap:6px;margin-top:10px}',
      '.ml-fb button{flex:1;height:38px;border-radius:8px;border:0;font-weight:900;font-size:13px;cursor:pointer}',
      '.ml-ok{background:#ffd23f;color:#111}.ml-cancel{background:#2a3a58;color:#fff}.ml-del{background:#5a1f1f;color:#fff}',
      '.ml-add{width:100%;height:38px;border-radius:8px;border:1px dashed rgba(255,255,255,.35);background:transparent;color:#9fb3d1;font-weight:800;cursor:pointer}',
      '.ml-lg{width:22px;height:22px;object-fit:contain;border-radius:4px;vertical-align:middle;margin-right:5px;background:rgba(255,255,255,.08);flex:none}',
      '.ml-m .ml-lg{margin-right:4px}',
      '.ml-lg0{display:inline-block}',
      '.ml-form input[type=datetime-local]{min-height:38px;color-scheme:dark}',
      '.ml-pickrow{display:flex;gap:6px}.ml-pickrow input{flex:1;min-width:0}',
      '.ml-pick{flex:none;height:36px;padding:0 10px;border-radius:6px;border:1px solid #6aa7ff;background:#14315e;color:#cfe3ff;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap}',
      '#mlPicker{position:fixed;inset:0;z-index:100002;background:rgba(0,0,0,.6);display:none;align-items:flex-end;justify-content:center}',
      '#mlPicker.show{display:flex}',
      '.ml-psheet{width:100%;max-width:430px;height:78vh;background:#0f1a2e;color:#fff;border-radius:16px 16px 0 0;border:1px solid rgba(255,255,255,.18);padding:14px;display:flex;flex-direction:column}',
      '.ml-psheet h3{margin:0 0 8px;font-size:15px}',
      '.ml-psheet input{width:100%;box-sizing:border-box;height:38px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#16233b;color:#fff;padding:0 10px;font-size:16px;margin-bottom:8px}',
      '.ml-ptabs{display:flex;gap:6px;margin-bottom:8px}',
      '.ml-ptabs button{flex:1;height:34px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#16233b;color:#cfe3ff;font-weight:800;font-size:13px;cursor:pointer}',
      '.ml-ptabs button.on{background:#ffd23f;color:#111;border-color:#ffd23f}',
      '.ml-plist{flex:1;overflow:auto;-webkit-overflow-scrolling:touch}',
      '.ml-prow{display:flex;align-items:center;gap:8px;padding:11px 10px;border-bottom:1px solid rgba(255,255,255,.1);cursor:pointer}',
      '.ml-prow b{font-size:14px}.ml-prow span{margin-left:auto;font-size:11px;color:#9fb3d1}',
      '.ml-prow span.ml-mine{background:#ffd23f;color:#111;font-weight:900;padding:1px 7px;border-radius:999px;margin-left:0}',
      '.ml-prow b+span.ml-mine{margin-left:auto}',
      '.ml-pcats{display:flex;gap:6px;overflow-x:auto;-webkit-overflow-scrolling:touch;margin:8px 0;padding-bottom:2px}',
      '.ml-pcats button{flex:none;height:30px;padding:0 12px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:#16233b;color:#cfe3ff;font-weight:800;font-size:12px;cursor:pointer}',
      '.ml-pcats button.on{background:#ffd23f;color:#111;border-color:#ffd23f}',
      '.ml-pnm{display:none;gap:6px;margin:8px 0}',
      '.ml-pnm button{flex:1;height:32px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#16233b;color:#cfe3ff;font-weight:800;font-size:12px;cursor:pointer}',
      '.ml-pnm button.on{background:#6aa7ff;color:#08142a;border-color:#6aa7ff}',
      '.ml-pmsg{padding:20px;text-align:center;color:#9fb3d1;font-size:13px}',
      '#matchListToast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:#ffd23f;color:#111;font-weight:900;padding:9px 14px;border-radius:10px;font-size:13px;display:none;max-width:92vw;z-index:100001}'
    ].join('');
    document.head.appendChild(st);
  }

  function toast(msg) {
    var t = $('matchListToast');
    if (!t) { t = document.createElement('div'); t.id = 'matchListToast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.style.display = 'block';
    clearTimeout(toast._x);
    toast._x = setTimeout(function () { t.style.display = 'none'; }, 2200);
  }

  /* 길게 누르면(1초) 컨트롤러 새로고침 확인 — 알림함 버튼과 동일 동작 */
  function safeControllerReload() {
    try {
      if (window.AndroidLiveBridge) {
        try { if (typeof window.AndroidLiveBridge.setPreviewVisible === 'function') window.AndroidLiveBridge.setPreviewVisible(false); } catch (e1) { /* noop */ }
        try { if (typeof window.AndroidLiveBridge.clearNativeDialogCover === 'function') window.AndroidLiveBridge.clearNativeDialogCover(); } catch (e2) { /* noop */ }
      }
    } catch (e0) { /* noop */ }
    var href = '';
    try { href = String(window.location.href || '').split('#')[0]; } catch (eH) { href = ''; }
    var next = href.replace(/([?&])_r=\d+/g, '').replace(/[?&]$/, '');
    next += (next.indexOf('?') >= 0 ? '&' : '?') + '_r=' + Date.now();
    setTimeout(function () {
      try { window.location.replace(next); } catch (e3) { try { window.location.reload(); } catch (e4) { /* noop */ } }
    }, window.AndroidLiveBridge ? 150 : 0);
  }
  function askReload() {
    var p;
    try {
      if (typeof window.showAppConfirm === 'function') {
        p = window.showAppConfirm('컨트롤러를 다시 불러올까요?', '새로고침', { okText: '새로고침', cancelText: '취소', forceWeb: !!window.AndroidLiveBridge });
      } else if (typeof window.__nativeConfirm === 'function') {
        p = Promise.resolve(!!window.__nativeConfirm('컨트롤러를 다시 불러올까요?'));
      } else {
        p = Promise.resolve(window.confirm('컨트롤러를 다시 불러올까요?'));
      }
    } catch (e) { p = Promise.resolve(false); }
    Promise.resolve(p).then(function (ok) { if (ok) safeControllerReload(); });
  }
  function setupReloadHold(btn) {
    var HOLD_MS = 1000, MOVE_PX = 28;
    var timer = null, suppress = false, sx = 0, sy = 0, active = false;
    try { btn.style.touchAction = 'manipulation'; btn.style.webkitTouchCallout = 'none'; btn.style.webkitUserSelect = 'none'; btn.style.userSelect = 'none'; } catch (e) { /* noop */ }
    btn.addEventListener('click', function (e) {
      if (suppress) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      openList();
    });
    function cancel() { active = false; if (timer) { clearTimeout(timer); timer = null; } }
    btn.addEventListener('pointerdown', function (e) {
      if (active) return;
      active = true; sx = e.clientX; sy = e.clientY;
      timer = setTimeout(function () {
        timer = null; active = false; suppress = true;
        setTimeout(function () { suppress = false; }, 800);
        if (navigator.vibrate) { try { navigator.vibrate(60); } catch (eV) { /* noop */ } }
        askReload();
      }, HOLD_MS);
    }, { passive: true });
    btn.addEventListener('pointermove', function (e) {
      if (!active) return;
      if (Math.abs(e.clientX - sx) > MOVE_PX || Math.abs(e.clientY - sy) > MOVE_PX) cancel();
    }, { passive: true });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { btn.addEventListener(ev, cancel, { passive: true }); });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* ---------- 접기 막대 ---------- */
  function utilRows() {
    return [document.querySelector('.row-settings-utils-top'), document.querySelector('.row-settings-utils-bottom')]
      .filter(function (x) { return !!x; });
  }
  function applyFold(closed) {
    utilRows().forEach(function (r) { r.classList.toggle('ml-folded', !!closed); });
    var f = $('mlFold');
    if (f) f.classList.toggle('is-closed', !!closed);
  }
  function refreshClock() {
    var el = $('mlClock');
    if (!el) return;
    var run = lsGet('gameInProgress') === 'true';
    var ep = parseInt(lsGet('gameStartEpoch') || '', 10);
    if (!run) { el.style.display = 'none'; return; }
    var sec = (Number.isFinite(ep) && ep > 0) ? Math.max(0, Math.floor((Date.now() - ep) / 1000)) : 0;
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60;
    var pad = function (n) { return String(n).padStart(2, '0'); };
    el.textContent = '⏱ ' + pad(h) + ':' + pad(m) + ':' + pad(x);
    el.style.display = '';
  }
  function refreshDots() {
    var on = $('mlDotOn'), bell = $('mlDotBell');
    var lab = $('overlayCycleBtnLabel');
    var txt = lab ? String(lab.textContent || '').trim() : '';
    if (on) {
      var isOn = !!txt && txt.toUpperCase() !== 'OFF';
      on.style.display = isOn ? '' : 'none';
      on.textContent = '오버레이 ' + txt;
    }
    var badge = $('userBoardNotifyBadge');
    if (bell) {
      var vis = badge && badge.style.display !== 'none' && String(badge.textContent || '').trim() !== '';
      bell.style.display = vis ? '' : 'none';
      if (vis) bell.textContent = '알림 ' + String(badge.textContent).trim();
    }
  }
  function buildBar() {
    if ($('mlBar')) return;
    var top = document.querySelector('.row-settings-utils-top, .row-settings-utils-bottom');
    if (!top || !top.parentNode) return;
    var bar = document.createElement('div');
    bar.className = 'ml-bar';
    bar.id = 'mlBar';
    bar.innerHTML = '<button type="button" class="ml-fold" id="mlFold"><span class="ml-arr">▾</span> 설정 · 도구<span class="ml-clock" id="mlClock" style="display:none"></span>'
      + '<span class="ml-dots"><span class="ml-dot on" id="mlDotOn" style="display:none"></span><span class="ml-dot bell" id="mlDotBell" style="display:none"></span></span></button>'
      + '<button type="button" class="ml-open" id="mlOpen" title="경기 목록 · 길게 누르면 새로고침 선택">📋 경기 목록</button>';
    top.parentNode.insertBefore(bar, top);
    $('mlFold').addEventListener('click', function () {
      var closed = !(utilRows()[0] && utilRows()[0].classList.contains('ml-folded'));
      applyFold(closed);
      lsSet(LS_FOLD, closed ? '1' : '0');
    });
    setupReloadHold($('mlOpen'));
    applyFold(lsGet(LS_FOLD) === '1');
    refreshDots();
    refreshClock();
    setInterval(refreshDots, 1500);
    setInterval(refreshClock, 1000);
  }

  /* ---------- 경기 목록 창 ---------- */
  var editing = -1;
  function ensureModal() {
    if ($('matchListModal')) return;
    var m = document.createElement('div');
    m.id = 'matchListModal';
    m.innerHTML = '<div class="ml-sheet">'
      + '<button type="button" class="ml-x" id="mlClose">✕</button>'
      + '<h3>경기 목록</h3><div class="ml-sub">카드를 누르면 대회 이름과 팀이 한 번에 들어갑니다 · 최대 ' + MAX_GAMES + '경기<br>저장된 팀 이름이면 로스터·로고도 함께 불러옵니다</div>'
      + '<div id="mlAlertRow" style="display:flex;align-items:center;gap:8px;margin:8px 0 4px;font-size:12px;color:#cfe3ff">🔔 경기 시작 전 알림 (이 컨트롤러 화면에만)'
      + '<select id="mlAlertSel" style="margin-left:auto;height:30px;border-radius:6px;border:1px solid rgba(255,255,255,.3);background:#0f1b2e;color:#fff;font-size:12px;padding:0 6px">'
      + '<option value="0">끔</option><option value="10">10분 전</option><option value="30">30분 전</option><option value="60">1시간 전</option><option value="120">2시간 전</option></select></div>'
      + '<button type="button" id="mlPushBtn" style="display:none;width:100%;height:36px;margin:2px 0 6px;border-radius:8px;border:0;background:#ffd23f;color:#111;font-weight:900;font-size:13px;cursor:pointer">🔔 앱이 꺼져 있어도 알림 받기 (눌러서 허용)</button>'
      + '<div id="mlList"></div>'
      + '<div class="ml-form" id="mlForm">'
      + '<label>대회 이름 (직전 경기 대회명이 자동으로 들어갑니다)</label><input id="mlfT" list="mlTitles" autocomplete="off"><datalist id="mlTitles"></datalist>'
      + '<label>원정(A) 팀</label><div class="ml-pickrow"><input id="mlfA" autocomplete="off"><button type="button" class="ml-pick" data-side="A">☁ 팀 선택</button></div>'
      + '<label>홈(B) 팀</label><div class="ml-pickrow"><input id="mlfB" autocomplete="off"><button type="button" class="ml-pick" data-side="B">☁ 팀 선택</button></div>'
      + '<label>날짜·시간 (선택) — 눌러서 연·월·일·시간 선택</label><input id="mlfW" type="datetime-local">'
      + '<div class="ml-fb"><button type="button" class="ml-ok" id="mlSave">저장</button><button type="button" class="ml-del" id="mlDel">삭제</button><button type="button" class="ml-cancel" id="mlCancel">취소</button></div>'
      + '</div>'
      + '<button type="button" class="ml-add" id="mlAdd">＋ 경기 추가</button>'
      + '</div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) { if (e.target === m) closeList(); });
    $('mlClose').addEventListener('click', closeList);
    $('mlAdd').addEventListener('click', function () { openForm(-1); });
    var sel = $('mlAlertSel');
    if (sel) {
      sel.value = String(alertMin());
      sel.addEventListener('change', function () {
        lsSet(LS_ALERT, sel.value);
        if (+sel.value > 0) {
          toast('시작 ' + sel.options[sel.selectedIndex].text + ' 알림 설정');
          checkAlerts();
          subscribeInGesture().then(function () { return syncPush(false); }).then(function (r) {
            refreshPushBtn();
            if (r === 'ok') toast('앱이 꺼져 있어도 알림을 받습니다');
            else if (r === 'denied') toast('브라우저 알림 권한을 허용해야 앱이 꺼져 있을 때 받습니다');
            else if (r === 'unsupported') toast('이 기기는 꺼진 상태 알림을 지원하지 않습니다');
            else toast('꺼진 상태 알림 준비 실패 (서버 재시작 필요할 수 있음)');
          });
        } else { toast('경기 알림 끔'); syncPush(false).then(refreshPushBtn); }
      });
    }
    var pbtn = $('mlPushBtn');
    if (pbtn) {
      pbtn.addEventListener('click', function () {
        subscribeInGesture().then(function () { return syncPush(false); }).then(function (r) {
          refreshPushBtn();
          if (r === 'ok') toast('앱이 꺼져 있어도 알림을 받습니다');
          else if (r === 'denied') toast('알림 권한이 거부됨 — 설정 > 알림에서 이 앱을 허용하세요');
          else if (r === 'unsupported') toast('이 기기는 꺼진 상태 알림을 지원하지 않습니다 (아이폰은 홈 화면 앱에서만)');
          else toast('꺼진 상태 알림 준비 실패');
        });
      });
    }
    refreshPushBtn();
    $('mlCancel').addEventListener('click', function () { $('mlForm').classList.remove('show'); });
    $('mlSave').addEventListener('click', saveForm);
    $('mlForm').addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.ml-pick') : null;
      if (b) openPicker(b.getAttribute('data-side'));
    });
    $('mlfA').addEventListener('input', function () { $('mlfA').dataset.id = ''; $('mlfA').dataset.logo = ''; });
    $('mlfB').addEventListener('input', function () { $('mlfB').dataset.id = ''; $('mlfB').dataset.logo = ''; });
    $('mlDel').addEventListener('click', function () {
      var g = readGames();
      if (editing >= 0) { g.splice(editing, 1); writeGames(g); }
      $('mlForm').classList.remove('show');
      renderList();
    });
    $('mlList').addEventListener('click', function (e) {
      var sw = e.target && e.target.getAttribute && e.target.getAttribute('data-s');
      var games = readGames();
      if (sw !== null && sw !== undefined && sw !== '') {
        var gi = parseInt(sw, 10), gg = games[gi];
        if (gg) {
          games[gi] = { t: gg.t, w: gg.w, a: gg.b, b: gg.a, aId: gg.bId, bId: gg.aId, aLogo: gg.bLogo, bLogo: gg.aLogo };
          writeGames(games);
          renderList();
          toast('원정·홈을 바꿨습니다 · 원정 ' + (games[gi].a || '-') + ' / 홈 ' + (games[gi].b || '-'));
        }
        return;
      }
      var ed = e.target && e.target.getAttribute && e.target.getAttribute('data-e');
      if (ed !== null && ed !== undefined && ed !== '') { openForm(parseInt(ed, 10)); return; }
      var c = e.target.closest ? e.target.closest('.ml-card') : null;
      if (!c || c.classList.contains('ml-empty')) return;
      var i = parseInt(c.getAttribute('data-i'), 10);
      if (games[i]) confirmApply(games[i]);
    });
  }
  function renderList() {
    var games = readGames();
    var h = '';
    games.forEach(function (g, i) {
      h += '<div class="ml-card" data-i="' + i + '"><div class="ml-no">' + (i + 1) + '</div><div class="ml-t">' + esc(g.t || '(대회 이름 없음)') + '</div>'
        + '<div class="ml-m">' + logoImg(gameLogo(g.aLogo, g.aId)) + esc(g.a || '원정') + '<i>vs</i>' + logoImg(gameLogo(g.bLogo, g.bId)) + esc(g.b || '홈') + '</div>'
        + (g.w ? '<span class="ml-when">🕘 ' + esc(fmtWhen(g.w)) + '</span>' : '<span class="ml-when ml-when0">🕘 시간 미정</span>')
        + '<button type="button" class="ml-edit" data-e="' + i + '">수정</button>'
        + '<button type="button" class="ml-edit ml-swap" data-s="' + i + '" title="원정·홈 바꾸기" aria-label="원정·홈 바꾸기">⇄ 홈/원정 바꾸기</button></div>';
    });
    if (!games.length) h += '<div class="ml-card ml-empty">아래 “＋ 경기 추가”로 경기를 등록하세요</div>';
    $('mlList').innerHTML = h;
    $('mlAdd').style.display = games.length >= MAX_GAMES ? 'none' : 'block';
  }
  function openForm(i) {
    var all = readGames();
    var last = all.length ? all[all.length - 1] : null;
    var g = i >= 0 ? all[i] : { t: last ? last.t : '', a: '', b: '', w: last ? last.w : '', aId: '', bId: '', aLogo: '', bLogo: '' };
    if (!g) return;
    editing = i;
    var tl = $('mlTitles');
    if (tl) {
      var seen = {};
      tl.innerHTML = all.map(function (x) { return x.t; }).filter(function (t) { if (!t || seen[t]) return false; seen[t] = 1; return true; })
        .map(function (t) { return '<option value="' + esc(t) + '">'; }).join('');
    }
    $('mlfT').value = g.t; $('mlfA').value = g.a; $('mlfB').value = g.b; $('mlfW').value = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(g.w || '') ? String(g.w).slice(0, 16) : '';
    $('mlfA').dataset.id = g.aId || ''; $('mlfB').dataset.id = g.bId || ''; $('mlfA').dataset.logo = g.aLogo || ''; $('mlfB').dataset.logo = g.bLogo || '';
    $('mlDel').style.display = i >= 0 ? 'block' : 'none';
    $('mlForm').classList.add('show');
  }
  function saveForm() {
    var games = readGames();
    var g = { t: $('mlfT').value.trim(), a: $('mlfA').value.trim(), b: $('mlfB').value.trim(), w: $('mlfW').value.trim(), aId: $('mlfA').dataset.id || '', bId: $('mlfB').dataset.id || '', aLogo: $('mlfA').dataset.logo || '', bLogo: $('mlfB').dataset.logo || '' };
    if (!g.t && !g.a && !g.b) { toast('대회 이름이나 팀을 입력해 주세요'); return; }
    if (editing >= 0 && games[editing]) games[editing] = g;
    else if (games.length < MAX_GAMES) games.push(g);
    writeGames(games);
    $('mlForm').classList.remove('show');
    renderList();
    toast('저장됨');
  }
  function warmTeams() { try { if (typeof window.warmFirebaseTeamCache === 'function') window.warmFirebaseTeamCache(); } catch (e) { /* noop */ } }
  function openList() { warmTeams(); ensureModal(); renderList(); $('mlForm').classList.remove('show'); $('matchListModal').classList.add('show'); }
  function closeList() { var m = $('matchListModal'); if (m) m.classList.remove('show'); }


  /* 전체 클라우드 기본팀(공용) + 내팀(본인 계정)만 — 개인팀·다른 사람 팀은 제외 */
  function isMyTeamRow(d) {
    try { return typeof window.fbBelongsInMyTeamTab === 'function' && !!window.fbBelongsInMyTeamTab(d); } catch (e) { return false; }
  }
  function teamAllowed(d) {
    try {
      if (typeof window.fbIsPublicCatalogTeamData === 'function' && window.fbIsPublicCatalogTeamData(d)) return true;
    } catch (e) { /* noop */ }
    if (isMyTeamRow(d)) return true;
    return !!d && d.isPersonalTeam !== true && d.myTeam !== true && typeof window.fbIsPublicCatalogTeamData !== 'function';
  }
  /* ---------- 클라우드 팀 선택 ---------- */
  var pickSide = 'A';
  var pickTeams = null;
  var pickMode = 'cloud';
  var pickCat = '전체';
  var pickNm = 'ko';
  try { if (localStorage.getItem('matchListCountryNm') === 'en') pickNm = 'en'; } catch (eN) {}
  var PICK_CATS = ['전체', '초등', '리틀', '유소년', '중등', '고등', '대학', '일반', '기타', '내팀'];
  function lvlOf(it) {
    var l = '';
    try { l = typeof window.fbUiCategory === 'function' ? String(window.fbUiCategory(it.data.category, it.data.name) || '') : ''; } catch (e) { l = ''; }
    if (!l || l === '개인' || l === '내팀') l = String(it.data.category || it.data.folder || it.category || '');
    if (l === '개인' || l === '내팀') l = '';
    return l;
  }
  function ensurePicker() {
    if ($('mlPicker')) return;
    var d = document.createElement('div');
    d.id = 'mlPicker';
    d.innerHTML = '<div class="ml-psheet"><button type="button" class="ml-x" id="mlPClose">✕</button><h3 id="mlPTitle">팀 선택</h3>'
      + '<div class="ml-ptabs"><button type="button" data-m="cloud" class="on">☁ 클라우드 팀</button><button type="button" data-m="country">🌐 국가대표</button></div>'
      + '<input id="mlPQ" placeholder="팀 이름 검색" autocomplete="off"><div id="mlPCats" class="ml-pcats">' + PICK_CATS.map(function (c) { return '<button type="button" data-c="' + c + '"' + (c === '전체' ? ' class="on"' : '') + '>' + c + '</button>'; }).join('') + '</div><div id="mlPNm" class="ml-pnm"><button type="button" data-nm="ko">한글 이름 (대한민국)</button><button type="button" data-nm="en">영문 3글자 (KOR)</button></div><div id="mlPList" class="ml-plist"></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target === d) d.classList.remove('show'); });
    $('mlPClose').addEventListener('click', function () { d.classList.remove('show'); });
    $('mlPQ').addEventListener('input', paintPicker);
    $('mlPNm').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-nm]') : null;
      if (!b) return;
      pickNm = b.getAttribute('data-nm');
      try { localStorage.setItem('matchListCountryNm', pickNm); } catch (eS) {}
      paintPicker();
    });
    $('mlPCats').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-c]') : null;
      if (!b) return;
      pickCat = b.getAttribute('data-c');
      Array.prototype.forEach.call($('mlPCats').querySelectorAll('button'), function (x) { x.classList.toggle('on', x === b); });
      paintPicker();
    });
    d.querySelector('.ml-ptabs').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-m]') : null;
      if (!b) return;
      pickMode = b.getAttribute('data-m');
      Array.prototype.forEach.call(d.querySelectorAll('.ml-ptabs button'), function (x) { x.classList.toggle('on', x === b); });
      $('mlPQ').value = '';
      paintPicker();
    });
    $('mlPList').addEventListener('click', function (e) {
      var r = e.target.closest ? e.target.closest('.ml-prow') : null;
      if (!r) return;
      var el = $(pickSide === 'A' ? 'mlfA' : 'mlfB');
      el.value = r.getAttribute('data-n');
      el.dataset.id = r.getAttribute('data-id');
      el.dataset.logo = r.getAttribute('data-logo') || '';
      d.classList.remove('show');
    });
  }
  function paintPicker() {
    var q = String($('mlPQ').value || '').trim().toLowerCase();
    var list = $('mlPList');
    $('mlPCats').style.display = pickMode === 'country' ? 'none' : 'flex';
    $('mlPNm').style.display = pickMode === 'country' ? 'flex' : 'none';
    Array.prototype.forEach.call($('mlPNm').querySelectorAll('button'), function (x) { x.classList.toggle('on', x.getAttribute('data-nm') === pickNm); });
    if (pickMode === 'country') {
      var cs = (window.__COUNTRY_TEAMS || []).filter(function (c) {
        return !q || String(c[1]).toLowerCase().indexOf(q) >= 0 || String(c[0]).toLowerCase().indexOf(q) >= 0;
      });
      if (!cs.length) { list.innerHTML = '<div class="ml-pmsg">' + (window.__COUNTRY_TEAMS ? '검색 결과가 없습니다' : '국가 목록을 불러오지 못했습니다') + '</div>'; return; }
      list.innerHTML = cs.map(function (c) {
        var lg = '/flags/rq/' + c[0] + '.png';
        return '<div class="ml-prow" data-id="country:' + esc(c[0]) + '" data-n="' + esc(pickNm === 'en' ? c[0] : c[1]) + '" data-logo="' + esc(lg) + '">' + logoImg(lg) + '<b>' + esc(pickNm === 'en' ? c[0] : c[1]) + '</b><span>' + esc(pickNm === 'en' ? c[1] : c[0]) + '</span></div>';
      }).join('');
      return;
    }
    if (!pickTeams) { list.innerHTML = '<div class="ml-pmsg">팀 목록을 불러오는 중…</div>'; return; }
    var out = [];
    for (var i = 0; i < pickTeams.length && out.length < 60; i++) {
      var it = pickTeams[i];
      if (!it || !it.data || it._isClone || it._isRegionalDisplayClone) continue;
      if (!teamAllowed(it.data)) continue;
      var nm = String(it.data.name || '');
      if (!nm) continue;
      var hay = (nm + ' ' + String(it.data.regionalDisplayName || '') + ' ' + (Array.isArray(it.data.altNames) ? it.data.altNames.join(' ') : '')).toLowerCase();
      if (q && hay.indexOf(q) < 0) continue;
      if (pickCat === '내팀') { if (!isMyTeamRow(it.data)) continue; }
      else if (pickCat !== '전체' && lvlOf(it) !== pickCat) continue;
      out.push(it);
    }
    if (!out.length) { list.innerHTML = '<div class="ml-pmsg">' + (q ? '검색 결과가 없습니다' : '팀이 없습니다') + '</div>'; return; }
    list.innerHTML = out.map(function (it) {
      var mine = isMyTeamRow(it.data);
      var lvl = lvlOf(it);
      var lg = logoSrcOfItem(it);
      return '<div class="ml-prow" data-id="' + esc(it.id) + '" data-n="' + esc(it.data.name) + '" data-logo="' + esc(lg) + '">' + (logoImg(lg) || '<span class="ml-lg ml-lg0"></span>') + '<b>' + esc(it.data.name) + '</b>'
        + (lvl ? '<span>' + esc(lvl) + '</span>' : '') + (mine ? '<span class="ml-mine">내팀</span>' : '') + '</div>';
    }).join('');
  }
  function openPicker(side) {
    if (typeof window.ensureFirebaseTeamCache !== 'function') { toast('클라우드 팀 기능을 불러오지 못했습니다'); return; }
    ensurePicker();
    pickSide = side === 'B' ? 'B' : 'A';
    pickMode = 'cloud';
    pickCat = '전체';
    Array.prototype.forEach.call($('mlPCats').querySelectorAll('button'), function (x) { x.classList.toggle('on', x.getAttribute('data-c') === '전체'); });
    Array.prototype.forEach.call($('mlPicker').querySelectorAll('.ml-ptabs button'), function (x) { x.classList.toggle('on', x.getAttribute('data-m') === 'cloud'); });
    $('mlPTitle').textContent = (pickSide === 'A' ? '원정(A)' : '홈(B)') + ' 팀 선택 · 클라우드';
    $('mlPQ').value = '';
    $('mlPicker').classList.add('show');
    paintPicker();
    window.ensureFirebaseTeamCache().then(function (teams) {
      pickTeams = (teams || []).slice().sort(function (a, b) {
        return String((a.data && a.data.name) || '').localeCompare(String((b.data && b.data.name) || ''), 'ko');
      });
      paintPicker();
    }).catch(function () {
      $('mlPList').innerHTML = '<div class="ml-pmsg">팀 목록을 가져오지 못했습니다</div>';
    });
  }

  window.openMatchList = openList;

  /* 경기 목록으로 리셋한 뒤 첫 볼·스트라이크·아웃 입력: 경기 시작 전이면 안내 후 한 번 막는다 (이미 시작했으면 통과) */
  function showStartNotice() {
    var old = document.getElementById('mlStartNotice');
    if (old) old.remove();
    var d = document.createElement('div');
    d.id = 'mlStartNotice';
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:20px';
    d.innerHTML = '<div style="background:#0f1b2e;border:2px solid #ffd23f;border-radius:14px;padding:20px 18px;max-width:320px;width:100%;text-align:center;color:#fff;font-family:inherit">'
      + '<div style="font-size:16px;font-weight:900;line-height:1.5;margin-bottom:14px">⚾ 경기시작 버튼을 누르고<br>시작하세요</div>'
      + '<div style="display:flex;gap:10px;justify-content:center">'
      + '<button type="button" data-a="close" style="height:42px;padding:0 20px;border-radius:10px;border:1px solid rgba(255,255,255,.35);background:transparent;color:#fff;font-weight:800;font-size:14px;cursor:pointer">닫기</button>'
      + '<button type="button" data-a="start" style="height:42px;padding:0 24px;border-radius:10px;border:0;background:#ffd23f;color:#111;font-weight:900;font-size:15px;cursor:pointer">▶ 경기시작</button></div></div>';
    d.addEventListener('click', function (e) {
      var bt = e.target.closest ? e.target.closest('button[data-a]') : null;
      if (e.target === d || (bt && bt.getAttribute('data-a') === 'close')) { d.remove(); return; }
      if (bt && bt.getAttribute('data-a') === 'start') {
        d.remove();
        var sb = document.getElementById('gameStartBtn');
        if (sb && !sb.disabled) sb.click();
        else if (typeof window.startGame === 'function') window.startGame();
      }
    });
    document.body.appendChild(d);
  }
  function wrapOne(name) {
    var orig = window[name];
    if (typeof orig !== 'function') return false;
    if (orig.__mlWrapped) return true;
    var w = function () {
      try {
        if (lsGet('matchListNeedStart') === '1') {
          lsSet('matchListNeedStart', '');
          if (lsGet('gameInProgress') !== 'true') { showStartNotice(); return; }
        }
      } catch (e) { /* noop */ }
      return orig.apply(this, arguments);
    };
    w.__mlWrapped = true;
    window[name] = w;
    return true;
  }
  function wrapBso() {
    var a = wrapOne('toggleBSO');
    var b = wrapOne('toggleBase');
    return a && b;
  }
  function wrapBsoRetry(n) { if (!wrapBso() && n > 0) setTimeout(function () { wrapBsoRetry(n - 1); }, 700); }


  /* 경기 시작 전 알림 — 화면 안 배너 + 웹 푸시(이 기기에만, 앱이 꺼져 있어도) */
  var LS_ALERT = 'matchListAlertMin', LS_ALERTED = 'matchListAlerted';
  function alertMin() { var v = parseInt(lsGet(LS_ALERT) || '0', 10); return v > 0 ? v : 0; }
  function whenMs(w) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(w || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : 0;
  }
  function alertBeep() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      var c = new AC(), o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.15;
      o.connect(g); g.connect(c.destination); o.start();
      setTimeout(function () { try { o.stop(); c.close(); } catch (e) { /* noop */ } }, 450);
    } catch (e) { /* noop */ }
  }
  function showAlert(g, left) {
    var hm = String(g.w).slice(11, 16);
    var msg = (left > 0 ? '⏰ 경기 ' + left + '분 전' : '⏰ 경기 시작 시간') + ' · ' + (g.a || '원정') + ' vs ' + (g.b || '홈') + ' (' + hm + ')';
    var box = $('mlAlertBox');
    if (!box) {
      box = document.createElement('div'); box.id = 'mlAlertBox';
      box.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:2147483601;display:flex;flex-direction:column;gap:6px;pointer-events:none';
      document.body.appendChild(box);
    }
    var it = document.createElement('div');
    it.style.cssText = 'pointer-events:auto;background:#0f1b2e;border:2px solid #ffd23f;border-radius:12px;padding:10px 12px;color:#fff;font-size:13px;font-weight:800;display:flex;align-items:center;gap:8px;box-shadow:0 6px 18px rgba(0,0,0,.5)';
    it.innerHTML = '<span style="flex:1;line-height:1.4"></span><button type="button" data-a="open" style="height:32px;padding:0 12px;border-radius:8px;border:0;background:#ffd23f;color:#111;font-weight:900;cursor:pointer">경기목록</button><button type="button" data-a="x" style="height:32px;padding:0 10px;border-radius:8px;border:1px solid rgba(255,255,255,.35);background:transparent;color:#fff;cursor:pointer">✕</button>';
    it.firstChild.textContent = msg;
    it.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-a]') : null;
      if (!b) return;
      if (b.getAttribute('data-a') === 'open') openList();
      it.remove();
    });
    box.appendChild(it);
    setTimeout(function () { if (it.parentNode) it.remove(); }, 120000);
    alertBeep();
    try { if (window.Notification && Notification.permission === 'granted') new Notification('경기 알림', { body: msg }); } catch (e) { /* noop */ }
  }

  /* 웹 푸시 구독 — 앱이 꺼져 있어도 서버가 이 기기에만 알림을 보냄 (서버 재시작 후 동작) */
  function u8FromB64u(b) {
    var p = (b + '===='.slice(b.length % 4 || 4)).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(p), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function pushSupported() { return !!(navigator.serviceWorker && window.PushManager && window.Notification); }
  /* iOS(Safari/홈 화면 앱)는 pushManager.subscribe 를 사용자가 누른 그 순간에만 허용합니다.
     그래서 서비스워커 등록과 공개키를 미리 받아 두고, 누를 때 다른 비동기 작업 없이 바로 subscribe 합니다. */
  var pushReg = null, pushKey = null;
  function preparePush() {
    if (!pushSupported()) return;
    navigator.serviceWorker.ready.then(function (reg) { pushReg = reg; refreshPushBtn(); }).catch(function () {});
    fetch('/api/match-alert/key').then(function (r) { return r.json(); }).then(function (k) { if (k && k.publicKey) pushKey = k.publicKey; }).catch(function () {});
  }
  function subscribeInGesture() {
    if (!pushSupported()) return Promise.resolve(null);
    try {
      if (pushReg && pushKey) {
        return pushReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8FromB64u(pushKey) }).catch(function () { return null; });
      }
      if (Notification.permission === 'default') return Promise.resolve(Notification.requestPermission()).catch(function () { return null; });
    } catch (e) { /* noop */ }
    return Promise.resolve(null);
  }
  function refreshPushBtn() {
    var b = $('mlPushBtn'); if (!b) return;
    if (!pushSupported() || !alertMin() || !pushReg) { b.style.display = 'none'; return; }
    pushReg.pushManager.getSubscription().then(function (sub) {
      b.style.display = (sub && Notification.permission === 'granted') ? 'none' : 'block';
    }).catch(function () { b.style.display = 'block'; });
  }
  function syncPush(askPermission) {
    if (!pushSupported()) return Promise.resolve('unsupported');
    var min = alertMin();
    var games = readGames().map(function (g) { return { ts: whenMs(g.w), a: g.a, b: g.b }; }).filter(function (g) { return g.ts > 0; });
    return navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) {
        if (!min || !games.length) {
          if (!sub) return 'off';
          return fetch('/api/match-alert/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON(), min: 0, games: [] }) }).then(function () { return 'off'; });
        }
        var perm = Notification.permission === 'default' && askPermission ? Notification.requestPermission() : Promise.resolve(Notification.permission);
        return Promise.resolve(perm).then(function (pm) {
          if (pm !== 'granted') return 'denied';
          var getSub = sub ? Promise.resolve(sub) : fetch('/api/match-alert/key').then(function (r) { return r.json(); }).then(function (k) {
            if (!k || !k.publicKey) throw new Error('nokey');
            return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8FromB64u(k.publicKey) });
          });
          return getSub.then(function (s2) {
            return fetch('/api/match-alert/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: s2.toJSON(), min: min, games: games }) })
              .then(function (r) { return r.json(); }).then(function (j) { return j && j.success ? 'ok' : 'fail'; });
          });
        });
      });
    }).catch(function () { return 'fail'; });
  }

  function checkAlerts() {
    var min = alertMin(); if (!min) return;
    var now = Date.now(), done = {};
    try { done = JSON.parse(lsGet(LS_ALERTED) || '{}') || {}; } catch (e) { done = {}; }
    var changed = false;
    readGames().forEach(function (g) {
      var t = whenMs(g.w); if (!t) return;
      var key = g.w + '|' + g.a + '|' + g.b + '|' + min, diff = t - now;
      if (diff <= min * 60000 && diff > -5 * 60000 && !done[key]) {
        done[key] = now; changed = true;
        showAlert(g, Math.max(0, Math.ceil(diff / 60000)));
      }
    });
    Object.keys(done).forEach(function (k) { if (now - done[k] > 172800000) { delete done[k]; changed = true; } });
    if (changed) lsSet(LS_ALERTED, JSON.stringify(done));
  }

  function init() {
    injectCss();
    wrapBsoRetry(12);
    setTimeout(warmTeams, 2500);
    buildBar();
    if (!$('mlBar')) setTimeout(buildBar, 800);
    setInterval(checkAlerts, 20000);
    setTimeout(checkAlerts, 4000);
    preparePush();
    setTimeout(function () { if (alertMin()) syncPush(false); }, 6000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
