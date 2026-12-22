/* Culture of Your Life — Smooth Twisting S-Curve Timeline, Birthday Highlighter & Editorial Reader */
(function () {
  'use strict';

  const EVENTS = (window.COYL_EVENTS || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const CAT_LABELS = { meme: 'Meme', world: 'World', media: 'Music & Film', tech: 'Tech & Games' };
  const DECADE_NOTES = {
    1980: 'Arcades, VHS & The Cold War Thaw',
    1990: 'Dial-Up, Grunge & The Early Web',
    2000: 'Pocket Tech, Viral Video & Web 2.0',
    2010: 'Smartphones, Streams & Peak Meme Culture',
    2020: 'Lockdowns, Deep Space & The AI Wave'
  };

  const $ = (id) => document.getElementById(id);
  const introEl = $('intro');
  const topbarEl = $('topbar');
  const appEl = $('app');
  const scrubberEl = $('scrubber');
  const stageEl = $('stage');
  const listEl = $('timelineList');
  const ribbonSvg = $('ribbonSvg');
  const ribbonTrack = $('ribbonTrack');
  const ribbonProgress = $('ribbonProgress');
  const ribbonNodes = $('ribbonNodes');
  const ribbonStylus = $('ribbonStylus');

  const prologueKicker = $('prologueKicker');
  const prologueTitle = $('prologueTitle');
  const prologueMeta = $('prologueMeta');
  const prologueActions = $('prologueActions');
  const bdayChipBtn = $('bdayChipBtn');
  const filterBdayBtn = $('filterBdayBtn');
  const filterBar = $('filterBar');

  const readerBackdrop = $('readerBackdrop');
  const readerEl = $('reader');
  const readerScroll = $('readerScroll');
  const readerDate = $('readerDate');
  const readerBadges = $('readerBadges');
  const readerTitle = $('readerTitle');
  const readerHook = $('readerHook');
  const readerImg = $('readerImg');
  const readerCaption = $('readerCaption');
  const readerBody = $('readerBody');
  const readerPrev = $('readerPrev');
  const readerNext = $('readerNext');
  const readerIdx = $('readerIdx');

  const bdayModal = $('bdayModal');

  const STORAGE_KEY = 'coyl:birthday';
  let birthday = null; // { y, m, d }
  let activeFilter = 'all';
  let visibleEvents = [];
  let activeReaderIndex = -1;
  let matchCursor = -1;
  let ribbonLength = 0;
  let rafId = 0;

  // ------------------------------------------------------------------ Birthday Selects
  function populateDateSelects(daySel, yearSel) {
    for (let d = 1; d <= 31; d++) {
      const opt = document.createElement('option');
      opt.value = String(d);
      opt.textContent = String(d);
      daySel.appendChild(opt);
    }
    for (let y = 2026; y >= 1940; y--) {
      const opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = String(y);
      yearSel.appendChild(opt);
    }
  }
  populateDateSelects($('bDay'), $('bYear'));
  populateDateSelects($('mDay'), $('mYear'));

  function clampDayToMonth(mSel, dSel, ySel) {
    const m = parseInt(mSel.value, 10) || 1;
    const y = parseInt(ySel.value, 10) || 2000;
    const maxD = new Date(y, m, 0).getDate();
    if (parseInt(dSel.value, 10) > maxD) dSel.value = String(maxD);
  }
  ['bMonth', 'bYear'].forEach((id) => $(id).addEventListener('change', () => clampDayToMonth($('bMonth'), $('bDay'), $('bYear'))));
  ['mMonth', 'mYear'].forEach((id) => $(id).addEventListener('change', () => clampDayToMonth($('mMonth'), $('mDay'), $('mYear'))));

  function loadSavedBirthday() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.y && parsed.m && parsed.d) return parsed;
    } catch (e) {}
    return null;
  }
  function saveBirthday(b) {
    try {
      if (b) localStorage.setItem(STORAGE_KEY, JSON.stringify(b));
      else localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
  }

  function syncFormValues(b) {
    if (!b) return;
    $('bMonth').value = String(b.m);
    $('bDay').value = String(b.d);
    $('bYear').value = String(b.y);
    $('mMonth').value = String(b.m);
    $('mDay').value = String(b.d);
    $('mYear').value = String(b.y);
  }

  // ------------------------------------------------------------------ Birthday Math
  function formatDateLong(ev) {
    return MONTHS[ev.month - 1] + ' ' + ev.day + ', ' + ev.year;
  }
  function formatDateStamp(ev) {
    const dd = String(ev.day).padStart(2, '0');
    return MONTHS_SHORT[ev.month - 1].toUpperCase() + ' ' + dd + ' · ' + ev.year;
  }
  function ordinal(n) {
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return n + 'th';
    switch (n % 10) {
      case 1: return n + 'st';
      case 2: return n + 'nd';
      case 3: return n + 'rd';
      default: return n + 'th';
    }
  }

  // Compute relationship between an event and the user's birthday
  function birthdayRelation(ev, b) {
    if (!b) return null;
    const evD = new Date(ev.year, ev.month - 1, ev.day);
    const bD = new Date(b.y, b.m - 1, b.d);
    const exactDay = ev.month === b.m && ev.day === b.d;
    const sameBirthYear = ev.year === b.y;
    const sameMonth = ev.month === b.m;

    // Proximity in calendar days within the year (for "Birthday Week")
    const d1 = new Date(2000, ev.month - 1, ev.day);
    const d2 = new Date(2000, b.m - 1, b.d);
    const diffDays = Math.abs(Math.round((d1 - d2) / 86400000));
    const nearDay = Math.min(diffDays, 366 - diffDays) <= 3;

    let age = ev.year - b.y;
    if (ev.month < b.m || (ev.month === b.m && ev.day < b.d)) age--;

    const preBirth = evD < bD;
    let tier = 'none'; // 'exact' | 'birthyear' | 'month' | 'none'
    let label = '';

    if (exactDay) {
      tier = 'exact';
      if (sameBirthYear) label = '✦ The exact day you were born';
      else if (age > 0) label = '✦ On your ' + ordinal(age) + ' birthday';
      else label = '✦ On your birthday · ' + Math.abs(ev.year - b.y) + ' yrs before you';
    } else if (sameBirthYear) {
      tier = 'birthyear';
      label = sameMonth ? '✦ Your birth month & year' : '✦ Born this year';
    } else if (nearDay && !preBirth) {
      tier = 'exact';
      label = '✦ Your ' + ordinal(Math.max(0, ev.year - b.y)) + ' birthday week';
    } else if (sameMonth && !preBirth) {
      tier = 'month';
      label = 'Birthday month · Age ' + Math.max(0, ev.year - b.y);
    }

    let ageStamp = '';
    if (preBirth) {
      const daysBefore = Math.max(1, Math.round((bD - evD) / 86400000));
      if (daysBefore < 45) {
        ageStamp = daysBefore + (daysBefore === 1 ? ' day before you' : ' days before you');
      } else if (daysBefore < 340) {
        const mos = Math.max(1, Math.round(daysBefore / 30.4375));
        ageStamp = mos + (mos === 1 ? ' mo before you' : ' mos before you');
      } else {
        const yrs = Math.max(1, Math.round(daysBefore / 365.25));
        ageStamp = yrs + (yrs === 1 ? ' yr before you' : ' yrs before you');
      }
    } else {
      ageStamp = age === 0 ? 'Age 0' : 'Age ' + age;
    }

    return {
      age,
      preBirth,
      exactDay,
      nearDay,
      sameBirthYear,
      sameMonth,
      tier,
      label,
      ageStamp,
      isHighlight: tier !== 'none'
    };
  }

  // ------------------------------------------------------------------ Timeline Rendering
  function getFilteredEvents() {
    if (activeFilter === 'all') return EVENTS;
    if (activeFilter === 'birthdays' && birthday) {
      return EVENTS.filter((ev) => {
        const rel = birthdayRelation(ev, birthday);
        return rel && rel.isHighlight;
      });
    }
    return EVENTS.filter((ev) => ev.category === activeFilter);
  }

  function updatePrologue() {
    if (!birthday) {
      prologueKicker.textContent = 'ARCHIVE · 1980 — 2026';
      prologueTitle.innerHTML = 'The open timeline of <em>modern</em> culture.';
      prologueMeta.textContent = visibleEvents.length + ' defining moments across memes, music, cinema, technology, and world history. Tap any card to read the full archival blurb.';
      prologueActions.hidden = true;
      bdayChipBtn.textContent = 'Set birthday';
      bdayChipBtn.classList.remove('has-bday');
      filterBdayBtn.hidden = true;
      if (activeFilter === 'birthdays') activeFilter = 'all';
    } else {
      const bStr = MONTHS[birthday.m - 1] + ' ' + birthday.d + ', ' + birthday.y;
      const highlights = EVENTS.filter((ev) => {
        const r = birthdayRelation(ev, birthday);
        return r && r.isHighlight;
      });
      const exactCount = highlights.filter((ev) => birthdayRelation(ev, birthday).tier === 'exact').length;
      const livedCount = EVENTS.filter((ev) => !birthdayRelation(ev, birthday).preBirth).length;
      prologueKicker.textContent = 'PERSONAL ARCHIVE · BORN ' + MONTHS_SHORT[birthday.m - 1].toUpperCase() + ' ' + birthday.d + ', ' + birthday.y;
      prologueTitle.innerHTML = 'The culture of <em>your</em> life.';
      prologueMeta.textContent =
        livedCount + ' milestones unfolded during your lifetime, with ' +
        highlights.length + ' birthday highlights' +
        (exactCount ? ' (including ' + exactCount + ' right on your birthday or birthday week)' : '') +
        ' illuminated along the curve.';
      prologueActions.hidden = false;
      bdayChipBtn.textContent = MONTHS_SHORT[birthday.m - 1] + ' ' + birthday.d + ', ' + birthday.y;
      bdayChipBtn.classList.add('has-bday');
      filterBdayBtn.hidden = false;
    }

    // Sync active filter pill styles
    filterBar.querySelectorAll('.f-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.filter === activeFilter);
    });
  }

  function renderTimeline() {
    visibleEvents = getFilteredEvents();
    updatePrologue();
    listEl.innerHTML = '';
    matchCursor = -1;

    if (!visibleEvents.length) {
      const empty = document.createElement('p');
      empty.className = 'empty-state';
      empty.textContent = 'No moments match this filter yet — try switching back to All.';
      listEl.appendChild(empty);
      buildRibbon();
      return;
    }

    let lastDecade = -1;
    let birthMarkerInserted = false;
    const birthDateStr = birthday
      ? (birthday.y + '-' + String(birthday.m).padStart(2, '0') + '-' + String(birthday.d).padStart(2, '0'))
      : null;

    visibleEvents.forEach((ev, idx) => {
      const dec = Math.floor(ev.year / 10) * 10;
      if (dec !== lastDecade) {
        lastDecade = dec;
        const decRow = document.createElement('div');
        decRow.className = 'decade-row';
        decRow.dataset.decade = String(dec);
        decRow.innerHTML =
          '<div class="decade-pill">' +
            '<span class="decade-num">' + dec + 's</span>' +
            '<span class="decade-lbl">' + (DECADE_NOTES[dec] || '') + '</span>' +
          '</div>';
        listEl.appendChild(decRow);
      }

      // Insert "You Were Born Here" marker directly in chronological sequence
      if (birthday && !birthMarkerInserted && ev.date >= birthDateStr) {
        birthMarkerInserted = true;
        listEl.appendChild(makeBirthMarker());
      }

      const rel = birthdayRelation(ev, birthday);
      const side = idx % 2 === 0 ? 'side-left' : 'side-right';

      const row = document.createElement('article');
      row.className = 'ev-row ' + side + (rel && rel.preBirth ? ' is-prebirth' : '');
      row.setAttribute('role', 'listitem');
      row.dataset.index = String(idx);
      row.dataset.year = String(ev.year);
      if (rel && rel.isHighlight) row.dataset.highlight = rel.tier;

      const anchor = document.createElement('div');
      anchor.className = 'ev-anchor';
      anchor.dataset.tier = rel ? rel.tier : 'none';

      const card = document.createElement('button');
      card.type = 'button';
      card.dataset.id = ev.id;
      card.className = 'ev-card' +
        (rel && rel.tier === 'exact' ? ' is-bday-exact' :
         rel && rel.tier === 'birthyear' ? ' is-birth-year' :
         rel && rel.tier === 'month' ? ' is-bday-month' : '');
      card.addEventListener('click', () => openReader(idx));

      const ribbonTag = (rel && rel.label)
        ? '<span class="ev-bday-ribbon ' + rel.tier + '">' + rel.label + '</span>'
        : '';

      const ageHtml = rel
        ? '<span class="ev-age' + (rel.preBirth ? ' is-before' : '') + '">' + rel.ageStamp + '</span>'
        : '';

      card.innerHTML =
        '<div class="ev-photo-wrap">' +
          '<img class="ev-photo" src="' + ev.photo + '" alt="' + escapeHtml(ev.title) + '" loading="lazy" decoding="async" />' +
          ribbonTag +
        '</div>' +
        '<div class="ev-body">' +
          '<div class="ev-meta">' +
            '<span class="ev-meta-left"><span>' + formatDateStamp(ev) + '</span><span>·</span><span class="ev-cat">' + (CAT_LABELS[ev.category] || ev.category) + '</span></span>' +
            ageHtml +
          '</div>' +
          '<h3 class="ev-title">' + escapeHtml(ev.title) + '</h3>' +
          '<p class="ev-hook">' + escapeHtml(ev.hook) + '</p>' +
          '<span class="ev-read">Read archival note &rarr;</span>' +
        '</div>';

      row.appendChild(anchor);
      row.appendChild(card);
      listEl.appendChild(row);
    });

    if (birthday && !birthMarkerInserted) {
      listEl.appendChild(makeBirthMarker());
    }

    // Build smooth twisting SVG curve after layout settles
    requestAnimationFrame(() => {
      buildRibbon();
      updateScrollEffects();
    });
  }

  function makeBirthMarker() {
    const wrap = document.createElement('div');
    wrap.className = 'birth-marker';
    wrap.id = 'birthMarker';
    wrap.innerHTML =
      '<div class="birth-seal">' +
        '<strong>You arrived</strong>' +
        '<span>' + MONTHS[birthday.m - 1] + ' ' + birthday.d + ', ' + birthday.y + '</span>' +
      '</div>';
    return wrap;
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ------------------------------------------------------------------ Smooth Twisting S-Curve SVG
  function buildRibbon() {
    const stageRect = stageEl.getBoundingClientRect();
    const w = stageEl.clientWidth;
    const h = stageEl.scrollHeight;
    if (!w || !h) return;

    ribbonSvg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    ribbonSvg.style.width = w + 'px';
    ribbonSvg.style.height = h + 'px';

    const anchors = [...listEl.querySelectorAll('.ev-anchor')];
    ribbonNodes.innerHTML = '';

    if (anchors.length < 1) {
      ribbonTrack.setAttribute('d', '');
      ribbonProgress.setAttribute('d', '');
      ribbonStylus.style.opacity = '0';
      return;
    }

    const pts = anchors.map((a) => {
      const r = a.getBoundingClientRect();
      return {
        x: (r.left - stageRect.left) + r.width / 2,
        y: (r.top - stageRect.top) + r.height / 2,
        tier: a.dataset.tier || 'none'
      };
    });

    // Smooth lead-in from top center (or left-spine on mobile) into first anchor
    const mob = window.innerWidth <= 780;
    const startX = mob ? pts[0].x : w / 2;
    const startY = Math.max(0, pts[0].y - 54);
    const endX = mob ? pts[pts.length - 1].x : w / 2;
    const endY = Math.min(h - 10, pts[pts.length - 1].y + 64);

    const allPts = [{ x: startX, y: startY }, ...pts, { x: endX, y: endY }];

    // Build graceful vertical S-curve cubic Bézier segments through every anchor
    let d = 'M ' + allPts[0].x.toFixed(1) + ' ' + allPts[0].y.toFixed(1);
    for (let i = 0; i < allPts.length - 1; i++) {
      const p0 = allPts[i];
      const p1 = allPts[i + 1];
      const dy = (p1.y - p0.y) * 0.52;
      const c1x = p0.x;
      const c1y = p0.y + dy;
      const c2x = p1.x;
      const c2y = p1.y - dy;
      d += ' C ' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ', ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ', ' + p1.x.toFixed(1) + ' ' + p1.y.toFixed(1);
    }

    ribbonTrack.setAttribute('d', d);
    ribbonProgress.setAttribute('d', d);
    ribbonLength = ribbonTrack.getTotalLength();
    ribbonProgress.style.strokeDasharray = String(ribbonLength);
    ribbonStylus.style.opacity = '1';

    // Draw crisp archival node dots on every event point along the curve
    const NS = 'http://www.w3.org/2000/svg';
    pts.forEach((pt) => {
      if (pt.tier === 'exact' || pt.tier === 'birthyear') {
        const halo = document.createElementNS(NS, 'circle');
        halo.setAttribute('cx', pt.x.toFixed(1));
        halo.setAttribute('cy', pt.y.toFixed(1));
        halo.setAttribute('r', '13');
        halo.setAttribute('class', 'node-halo');
        ribbonNodes.appendChild(halo);
      }
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('cx', pt.x.toFixed(1));
      dot.setAttribute('cy', pt.y.toFixed(1));
      dot.setAttribute('r', pt.tier === 'exact' || pt.tier === 'birthyear' ? '6' : '4.5');
      dot.setAttribute('class', 'node-dot' + (pt.tier === 'exact' || pt.tier === 'birthyear' ? ' is-exact' : pt.tier === 'month' ? ' is-year' : ''));
      ribbonNodes.appendChild(dot);
    });

    updateScrollEffects();
  }

  function updateScrollEffects() {
    if (!ribbonLength) return;
    const stageRect = stageEl.getBoundingClientRect();
    const viewAnchor = window.innerHeight * 0.42;
    const progressPx = viewAnchor - stageRect.top;
    const ratio = Math.max(0, Math.min(1, progressPx / Math.max(1, stageEl.scrollHeight - 60)));
    const drawn = ribbonLength * ratio;
    ribbonProgress.style.strokeDashoffset = String(Math.max(0, ribbonLength - drawn));

    const pt = ribbonTrack.getPointAtLength(drawn);
    ribbonStylus.setAttribute('cx', pt.x.toFixed(1));
    ribbonStylus.setAttribute('cy', pt.y.toFixed(1));

    // Update active decade scrubber dot
    const decRows = [...listEl.querySelectorAll('.decade-row')];
    let currentDec = decRows.length ? decRows[0].dataset.decade : '1980';
    for (let i = 0; i < decRows.length; i++) {
      if (decRows[i].getBoundingClientRect().top <= window.innerHeight * 0.45) {
        currentDec = decRows[i].dataset.decade;
      }
    }
    scrubberEl.querySelectorAll('.sc-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.decade === currentDec);
    });
  }

  function onScroll() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      updateScrollEffects();
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => {
    clearTimeout(buildRibbon._t);
    buildRibbon._t = setTimeout(buildRibbon, 120);
  });

  // ------------------------------------------------------------------ Editorial Reader Sheet
  function openReader(index) {
    if (index < 0 || index >= visibleEvents.length) return;
    activeReaderIndex = index;
    const ev = visibleEvents[index];
    const rel = birthdayRelation(ev, birthday);

    readerDate.textContent = formatDateLong(ev);
    readerBadges.innerHTML = '';

    const catBadge = document.createElement('span');
    catBadge.className = 'r-badge';
    catBadge.textContent = CAT_LABELS[ev.category] || ev.category;
    readerBadges.appendChild(catBadge);

    if (rel) {
      const ageBadge = document.createElement('span');
      ageBadge.className = 'r-badge is-age';
      ageBadge.textContent = rel.ageStamp;
      readerBadges.appendChild(ageBadge);
      if (rel.label) {
        const bBadge = document.createElement('span');
        bBadge.className = 'r-badge is-bday';
        bBadge.textContent = rel.label.replace(/^✦\s*/, '');
        readerBadges.appendChild(bBadge);
      }
    }

    readerTitle.textContent = ev.title;
    readerHook.textContent = ev.hook;
    readerImg.src = ev.photo;
    readerImg.alt = ev.title;
    readerCaption.textContent = ev.caption || '';

    readerBody.innerHTML = '';
    (ev.blurb || []).forEach((para) => {
      const p = document.createElement('p');
      p.textContent = para;
      readerBody.appendChild(p);
    });

    readerIdx.textContent = (index + 1) + ' / ' + visibleEvents.length;
    readerPrev.disabled = index <= 0;
    readerNext.disabled = index >= visibleEvents.length - 1;

    readerBackdrop.hidden = false;
    readerEl.hidden = false;
    document.body.classList.add('reader-open');
    readerScroll.scrollTop = 0;
  }

  function closeReader() {
    readerBackdrop.hidden = true;
    readerEl.hidden = true;
    document.body.classList.remove('reader-open');
    activeReaderIndex = -1;
  }

  $('readerClose').addEventListener('click', closeReader);
  readerBackdrop.addEventListener('click', closeReader);
  readerPrev.addEventListener('click', () => { if (activeReaderIndex > 0) openReader(activeReaderIndex - 1); });
  readerNext.addEventListener('click', () => { if (activeReaderIndex < visibleEvents.length - 1) openReader(activeReaderIndex + 1); });

  document.addEventListener('keydown', (e) => {
    if (!bdayModal.hidden && e.key === 'Escape') { bdayModal.hidden = true; return; }
    if (readerEl.hidden) return;
    if (e.key === 'Escape') closeReader();
    else if (e.key === 'ArrowLeft' && activeReaderIndex > 0) openReader(activeReaderIndex - 1);
    else if (e.key === 'ArrowRight' && activeReaderIndex < visibleEvents.length - 1) openReader(activeReaderIndex + 1);
  });

  // ------------------------------------------------------------------ Navigation & Entry Flows
  function enterTimeline(withBirthday, scrollToBirth) {
    if (withBirthday !== undefined) {
      birthday = withBirthday;
      saveBirthday(birthday);
      if (birthday) syncFormValues(birthday);
    }
    introEl.classList.add('is-leaving');
    document.body.classList.remove('is-intro');
    topbarEl.hidden = false;
    appEl.hidden = false;
    scrubberEl.hidden = false;
    renderTimeline();

    requestAnimationFrame(() => {
      buildRibbon();
      if (scrollToBirth && birthday) {
        jumpToBirth(true);
      } else {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      updateScrollEffects();
    });
  }

  function jumpToBirth(instant) {
    const marker = $('birthMarker');
    if (marker) {
      const rect = marker.getBoundingClientRect();
      const targetY = Math.max(0, window.scrollY + rect.top - Math.round(window.innerHeight * 0.32));
      window.scrollTo({ top: targetY, behavior: instant ? 'instant' : 'smooth' });
      updateScrollEffects();
    }
  }

  function jumpToNextHighlight() {
    const rows = [...listEl.querySelectorAll('.ev-row[data-highlight]')];
    if (!rows.length) return;
    matchCursor = (matchCursor + 1) % rows.length;
    rows[matchCursor].scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  $('bdayForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const m = parseInt($('bMonth').value, 10);
    const d = parseInt($('bDay').value, 10);
    const y = parseInt($('bYear').value, 10);
    if (!m || !d || !y) return;
    activeFilter = 'all';
    enterTimeline({ y, m, d }, true);
  });

  $('openTimelineBtn').addEventListener('click', () => {
    activeFilter = 'all';
    enterTimeline(null, false);
  });

  $('brandBtn').addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  $('bdayChipBtn').addEventListener('click', () => {
    if (birthday) syncFormValues(birthday);
    bdayModal.hidden = false;
  });
  $('bmClose').addEventListener('click', () => { bdayModal.hidden = true; });
  bdayModal.addEventListener('click', (e) => { if (e.target === bdayModal) bdayModal.hidden = true; });

  $('modalBdayForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const m = parseInt($('mMonth').value, 10);
    const d = parseInt($('mDay').value, 10);
    const y = parseInt($('mYear').value, 10);
    if (!m || !d || !y) return;
    birthday = { y, m, d };
    saveBirthday(birthday);
    syncFormValues(birthday);
    bdayModal.hidden = true;
    renderTimeline();
    setTimeout(() => jumpToBirth(false), 180);
  });

  function clearBirthday() {
    birthday = null;
    saveBirthday(null);
    if (activeFilter === 'birthdays') activeFilter = 'all';
    bdayModal.hidden = true;
    renderTimeline();
  }
  $('bmClear').addEventListener('click', clearBirthday);
  $('clearBdayBtn').addEventListener('click', clearBirthday);
  $('jumpBirthBtn').addEventListener('click', () => jumpToBirth(false));
  $('nextMatchBtn').addEventListener('click', jumpToNextHighlight);

  // Category filters
  filterBar.querySelectorAll('.f-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter;
      renderTimeline();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Edge decade scrubber
  scrubberEl.querySelectorAll('.sc-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = listEl.querySelector('.decade-row[data-decade="' + btn.dataset.decade + '"]');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  // Pre-fill saved birthday in intro form if returning visitor (still lets them choose!)
  const saved = loadSavedBirthday();
  if (saved) syncFormValues(saved);
})();
