(() => {
  'use strict';

  const STORAGE_KEY = 'wedding_album_prefs_v1';
  const DEFAULT_PREFS = {
    title: 'Our Wedding Album',
    subtitle: 'A Celebration of Love & Forever',
    date: 'Cherished Memories',
    theme: 'theme-maroon',
  };

  // State
  const photos = Array.isArray(window.WEDDING_PHOTOS) ? window.WEDDING_PHOTOS : [];
  let prefs = loadPrefs();
  let sheets = [];
  let photoToSheet = new Map();
  let currentSheet = 0;
  let animatingSheet = -1;
  let animTimer = null;
  let autoPlayTimer = null;
  let soundEnabled = true;
  let audioCtx = null;
  let masterGain = null;
  let musicTimer = null;
  let musicStarted = false;
  let padOscillators = [];
  let lightboxIndex = -1;
  const mobileQuery = window.matchMedia('(max-width: 767px)');
  let isMobileMode = mobileQuery.matches;

  // DOM
  const bookEl = document.getElementById('book');
  const pageIndicatorEl = document.getElementById('page-indicator');
  const pageSliderEl = document.getElementById('page-slider');
  const headerTitleEl = document.getElementById('header-title');
  const headerSubtitleEl = document.getElementById('header-subtitle');

  const btnPrevSide = document.getElementById('nav-prev-side');
  const btnNextSide = document.getElementById('nav-next-side');
  const btnFirst = document.getElementById('btn-first');
  const btnPrev = document.getElementById('btn-prev');
  const btnNext = document.getElementById('btn-next');
  const btnLast = document.getElementById('btn-last');

  const btnIndex = document.getElementById('btn-index');
  const btnAutoPlay = document.getElementById('btn-autoplay');
  const iconPlay = document.getElementById('icon-play');
  const iconPause = document.getElementById('icon-pause');
  const btnSound = document.getElementById('btn-sound');
  const iconSoundOn = document.getElementById('icon-sound-on');
  const iconSoundOff = document.getElementById('icon-sound-off');
  const btnFullscreen = document.getElementById('btn-fullscreen');

  // Gallery Drawer
  const galleryDrawer = document.getElementById('gallery-drawer');
  const galleryGrid = document.getElementById('gallery-grid');
  const galleryCount = document.getElementById('gallery-count');

  // Customize Modal
  const customizeModal = document.getElementById('customize-modal');
  const customizeForm = document.getElementById('customize-form');
  const inputTitle = document.getElementById('input-title');
  const inputSubtitle = document.getElementById('input-subtitle');
  const inputDate = document.getElementById('input-date');
  const swatches = Array.from(document.querySelectorAll('.swatch'));

  // Lightbox
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxMeta = document.getElementById('lightbox-meta');
  const lightboxOriginal = document.getElementById('lightbox-original');

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
    } catch (_) {}
    return { ...DEFAULT_PREFS };
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (_) {}
  }

  function applyPrefs() {
    document.body.classList.remove('theme-maroon', 'theme-ivory', 'theme-emerald', 'theme-midnight');
    document.body.classList.add(prefs.theme);

    headerTitleEl.textContent = prefs.title;
    headerSubtitleEl.textContent = prefs.subtitle;
    document.title = `${prefs.title} — Wedding Album`;

    const coverTitle = document.getElementById('cover-main-title');
    const coverKicker = document.getElementById('cover-kicker');
    const coverDate = document.getElementById('cover-date');
    const dedicationMeta = document.getElementById('dedication-meta');
    if (coverTitle) coverTitle.textContent = prefs.title;
    if (coverKicker) coverKicker.textContent = prefs.subtitle;
    if (coverDate) coverDate.textContent = prefs.date;
    if (dedicationMeta) dedicationMeta.textContent = `${prefs.title} • ${prefs.date}`;

    swatches.forEach((sw) => {
      sw.classList.toggle('active', sw.dataset.theme === prefs.theme);
    });
  }

  // Soothing ambient wedding harp/piano melody via Web Audio API
  const MELODY_CHORDS = [
    // Dmaj7 (D4, F#4, A4, C#5, E5)
    [293.66, 369.99, 440.0, 554.37, 659.25, 554.37, 440.0, 369.99],
    // Bm7 (B3, D4, F#4, A4, D5)
    [246.94, 293.66, 369.99, 440.0, 587.33, 440.0, 369.99, 293.66],
    // Gmaj7 (G3, B3, D4, F#4, A4)
    [196.0, 246.94, 293.66, 369.99, 440.0, 369.99, 293.66, 246.94],
    // A6 (A3, C#4, E4, F#4, A4)
    [220.0, 277.18, 329.63, 369.99, 440.0, 369.99, 329.63, 277.18],
  ];
  let melodyStep = 0;

  function initAudioEngine() {
    if (audioCtx) return true;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      audioCtx = new AudioContextClass();

      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(soundEnabled ? 0.5 : 0.0001, audioCtx.currentTime);
      masterGain.connect(audioCtx.destination);

      // Gentle warm delay/echo bus for lush ambient tail
      const delay = audioCtx.createDelay(1.0);
      delay.delayTime.value = 0.42;
      const feedback = audioCtx.createGain();
      feedback.gain.value = 0.34;
      const delayFilter = audioCtx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1400;

      delay.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delay);
      delayFilter.connect(masterGain);

      audioCtx._ambienceDry = masterGain;
      audioCtx._ambienceWet = delay;
      return true;
    } catch (_) {
      return false;
    }
  }

  function playSoftHarpNote(freq) {
    if (!audioCtx || !soundEnabled || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;

    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now); // soft octave shimmer

    const noteFilter = audioCtx.createBiquadFilter();
    noteFilter.type = 'lowpass';
    noteFilter.frequency.setValueAtTime(1800, now);
    noteFilter.frequency.exponentialRampToValueAtTime(520, now + 2.8);

    const noteGain = audioCtx.createGain();
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.linearRampToValueAtTime(0.11, now + 0.045);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);

    const shimmerGain = audioCtx.createGain();
    shimmerGain.gain.value = 0.18;

    osc1.connect(noteFilter);
    osc2.connect(shimmerGain);
    shimmerGain.connect(noteFilter);

    noteFilter.connect(noteGain);
    noteGain.connect(audioCtx._ambienceDry);
    noteGain.connect(audioCtx._ambienceWet);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 3.3);
    osc2.stop(now + 3.3);
  }

  function startWarmPad() {
    if (!audioCtx || padOscillators.length > 0) return;
    const padFreqs = [146.83, 220.0, 293.66]; // D3, A3, D4 warm drone
    padFreqs.forEach((f) => {
      const osc = audioCtx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = audioCtx.createGain();
      g.gain.value = 0.018;
      osc.connect(g);
      g.connect(masterGain);
      osc.start();
      padOscillators.push({ osc, gain: g });
    });
  }

  function startSoothingMusic() {
    if (!soundEnabled) return;
    if (!initAudioEngine()) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    if (musicStarted) return;
    musicStarted = true;
    startWarmPad();

    const tick = () => {
      if (soundEnabled && audioCtx && audioCtx.state === 'running') {
        const chordIdx = Math.floor(melodyStep / 8) % MELODY_CHORDS.length;
        const noteIdx = melodyStep % 8;
        playSoftHarpNote(MELODY_CHORDS[chordIdx][noteIdx]);
        melodyStep++;
      }
    };
    tick();
    musicTimer = setInterval(tick, 950);
  }

  function setMusicMuted(muted) {
    soundEnabled = !muted;
    btnSound.classList.toggle('active', soundEnabled);
    iconSoundOn.classList.toggle('hidden', !soundEnabled);
    iconSoundOff.classList.toggle('hidden', soundEnabled);

    if (soundEnabled) {
      startSoothingMusic();
      if (audioCtx && masterGain) {
        if (audioCtx.state === 'suspended') audioCtx.resume();
        masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
        masterGain.gain.linearRampToValueAtTime(0.5, audioCtx.currentTime + 0.4);
      }
    } else if (audioCtx && masterGain) {
      masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
      masterGain.gain.linearRampToValueAtTime(0.0001, audioCtx.currentTime + 0.35);
    }
  }

  // Compose photos into aesthetically balanced pages
  function composePages(photoList) {
    const pages = [];
    let i = 0;
    let patternStep = 0;

    while (i < photoList.length) {
      const remaining = photoList.length - i;
      const p1 = photoList[i];
      const p2 = photoList[i + 1];
      const p3 = photoList[i + 2];

      // Make first photo a hero single page, and occasionally feature hero single pages
      if (i === 0 || (patternStep % 5 === 0 && remaining >= 1)) {
        pages.push({ layout: 'layout-single', items: [{ photo: p1, index: i }] });
        i += 1;
      } else if (remaining >= 3 && patternStep % 3 === 1) {
        const layout = p1.orientation === 'portrait' ? 'layout-trio-left' : 'layout-trio-top';
        pages.push({
          layout,
          items: [
            { photo: p1, index: i },
            { photo: p2, index: i + 1 },
            { photo: p3, index: i + 2 },
          ],
        });
        i += 3;
      } else if (remaining >= 2) {
        const bothPortrait = p1.orientation === 'portrait' && p2.orientation === 'portrait';
        const layout = bothPortrait ? 'layout-duo-split' : 'layout-duo-stack';
        pages.push({
          layout,
          items: [
            { photo: p1, index: i },
            { photo: p2, index: i + 1 },
          ],
        });
        i += 2;
      } else {
        pages.push({ layout: 'layout-single', items: [{ photo: p1, index: i }] });
        i += 1;
      }
      patternStep++;
    }
    return pages;
  }

  function buildPhotoPageHtml(pageData, pageNum) {
    const slots = pageData.items
      .map(
        ({ photo, index }) => `
        <div class="photo-slot" data-photo-index="${index}">
          <img data-src="${photo.src}" alt="Wedding photo ${index + 1}" decoding="async" />
          <button class="photo-zoom-btn" type="button" data-zoom-index="${index}" title="View full photo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              <line x1="11" y1="8" x2="11" y2="14"></line>
              <line x1="8" y1="11" x2="14" y2="11"></line>
            </svg>
          </button>
        </div>`
      )
      .join('');

    return `
      <div class="page-inner">
        <div class="photo-grid ${pageData.layout}">
          ${slots}
        </div>
        <div class="page-footer">
          <span>❦</span>
          <span>${pageNum}</span>
        </div>
      </div>
    `;
  }

  function buildBook() {
    const pages = composePages(photos);
    const totalInteriorPages = pages.length;

    // Pair pages into physical double-sided sheets (or single pages on mobile)
    const sheetDefs = [];
    photoToSheet.clear();

    const coverPhoto = photos[0] ? photos[0].src : '';
    const coverHtml = `
      <div class="cover-face" style="width:100%;height:100%;">
        <div class="cover-frame">
          <div class="cover-top-ornament">❦ ❦ ❦</div>
          ${
            coverPhoto
              ? `<div class="cover-photo-medallion"><img src="${coverPhoto}" alt="Cover photo" /></div>`
              : ''
          }
          <div class="cover-titles">
            <div id="cover-kicker" class="cover-kicker"></div>
            <h1 id="cover-main-title" class="cover-main-title"></h1>
            <div id="cover-date" class="cover-date"></div>
          </div>
          <div class="cover-open-cta">Open Album →</div>
        </div>
      </div>
    `;
    const dedicationHtml = `
      <div class="dedication-page">
        <div class="dedication-box">
          <div class="brand-ornament" style="font-size:28px;">❦</div>
          <p class="dedication-quote">
            “Two souls, one heart — every photograph holds a moment we will treasure for all of eternity.”
          </p>
          <div class="dedication-divider"></div>
          <div id="dedication-meta" class="dedication-meta"></div>
          <div class="dedication-meta" style="margin-top:8px;opacity:0.7;">${photos.length} Photographs</div>
        </div>
      </div>
    `;
    const closingHtml = `
      <div class="dedication-page">
        <div class="dedication-box">
          <div class="brand-ornament" style="font-size:28px;">❦</div>
          <p class="dedication-quote">
            Thank you for sharing in our joy and celebrating the beginning of our forever.
          </p>
          <div class="dedication-divider"></div>
          <div class="dedication-meta">Forever &amp; Always</div>
        </div>
      </div>
    `;
    const backCoverHtml = `
      <div class="cover-face" style="width:100%;height:100%;">
        <div class="cover-frame" style="justify-content:center;gap:16px;">
          <div class="cover-top-ornament">❦</div>
          <div class="cover-kicker">Finis</div>
          <div class="cover-date">Crafted with Love</div>
        </div>
      </div>
    `;

    if (isMobileMode) {
      // Single-page stack for mobile viewports
      sheetDefs.push({ frontHtml: coverHtml, backHtml: '' });
      sheetDefs.push({ frontHtml: dedicationHtml, backHtml: '' });
      for (let p = 0; p < totalInteriorPages; p++) {
        const sheetIdx = sheetDefs.length;
        const page = pages[p];
        page.items.forEach(({ index }) => photoToSheet.set(index, sheetIdx));
        sheetDefs.push({ frontHtml: buildPhotoPageHtml(page, p + 1), backHtml: '' });
      }
      sheetDefs.push({ frontHtml: closingHtml, backHtml: '' });
      sheetDefs.push({ frontHtml: backCoverHtml, backHtml: '' });
    } else {
      // Sheet 0: Front Cover + Inside Front Dedication
      sheetDefs.push({
        frontType: 'cover',
        backType: 'dedication',
        frontHtml: coverHtml,
        backHtml: dedicationHtml,
      });

      // Interior sheets
      for (let p = 0; p < totalInteriorPages; p += 2) {
        const sheetIdx = sheetDefs.length;
        const frontPage = pages[p];
        const backPage = pages[p + 1] || null;

        frontPage.items.forEach(({ index }) => photoToSheet.set(index, sheetIdx));
        if (backPage) {
          backPage.items.forEach(({ index }) => photoToSheet.set(index, sheetIdx + 1));
        }

        sheetDefs.push({
          frontType: 'photo',
          backType: backPage ? 'photo' : 'closing',
          frontHtml: buildPhotoPageHtml(frontPage, p + 1),
          backHtml: backPage
            ? buildPhotoPageHtml(backPage, p + 2)
            : `
            <div class="dedication-page">
              <div class="dedication-box">
                <div class="brand-ornament" style="font-size:28px;">❦</div>
                <p class="dedication-quote">“And so begins our forever.”</p>
                <div class="dedication-divider"></div>
                <div class="dedication-meta">The End</div>
              </div>
            </div>`,
        });
      }

      // Final Sheet: Inside Back + Hardcover Back Cover
      sheetDefs.push({
        frontType: 'closing',
        backType: 'cover',
        frontHtml: closingHtml,
        backHtml: backCoverHtml,
      });
    }

    bookEl.innerHTML = '';
    sheets = sheetDefs.map((def, idx) => {
      const sheetEl = document.createElement('div');
      sheetEl.className = 'sheet';
      sheetEl.dataset.sheetIndex = String(idx);

      const frontEl = document.createElement('div');
      frontEl.className = 'sheet-face sheet-front';
      frontEl.innerHTML = def.frontHtml;

      const backEl = document.createElement('div');
      backEl.className = 'sheet-face sheet-back';
      backEl.innerHTML = def.backHtml;

      sheetEl.appendChild(frontEl);
      sheetEl.appendChild(backEl);
      attachSheetInteraction(sheetEl, idx);
      bookEl.appendChild(sheetEl);
      return sheetEl;
    });

    const maxSheet = isMobileMode ? sheets.length - 1 : sheets.length;
    pageSliderEl.min = '0';
    pageSliderEl.max = String(maxSheet);
    pageSliderEl.value = String(Math.min(currentSheet, maxSheet));

    applyPrefs();
    updateBookLayout(true);
    buildGalleryDrawer();
  }

  function lazyLoadNearbyImages() {
    const minIdx = Math.max(0, currentSheet - 6);
    const maxIdx = Math.min(sheets.length - 1, currentSheet + 6);
    for (let i = minIdx; i <= maxIdx; i++) {
      const imgs = sheets[i].querySelectorAll('img[data-src]');
      imgs.forEach((img) => {
        if (!img.getAttribute('src')) {
          img.setAttribute('src', img.dataset.src);
          if (typeof img.decode === 'function') {
            img.decode().catch(() => {});
          }
        }
      });
    }
  }

  function updateBookLayout(skipSound = false) {
    const total = sheets.length;
    const maxSheet = isMobileMode ? total - 1 : total;

    if (isMobileMode) {
      bookEl.dataset.state = 'open';
      if (currentSheet <= 0) pageIndicatorEl.textContent = 'Cover';
      else if (currentSheet === 1) pageIndicatorEl.textContent = 'Dedication';
      else if (currentSheet >= maxSheet) pageIndicatorEl.textContent = 'Back Cover';
      else pageIndicatorEl.textContent = `Page ${currentSheet - 1} / ${total - 4}`;

      sheets.forEach((sheet, i) => {
        const isFlipped = i < currentSheet;
        sheet.classList.toggle('flipped', isFlipped);
        sheet.style.transform = isFlipped ? 'rotateY(-115deg)' : 'rotateY(0deg)';
        sheet.style.opacity = isFlipped ? '0' : '1';
        sheet.style.pointerEvents = isFlipped ? 'none' : 'auto';
        sheet.style.zIndex = i === animatingSheet ? String(total + 25) : String(total - i);
      });
    } else {
      if (currentSheet <= 0) {
        bookEl.dataset.state = 'cover';
        pageIndicatorEl.textContent = 'Front Cover';
      } else if (currentSheet >= total) {
        bookEl.dataset.state = 'back';
        pageIndicatorEl.textContent = 'Back Cover';
      } else {
        bookEl.dataset.state = 'open';
        const leftPageNum = (currentSheet - 1) * 2;
        const rightPageNum = leftPageNum + 1;
        pageIndicatorEl.textContent =
          leftPageNum === 0
            ? `Page 1 • Dedication`
            : `Pages ${leftPageNum}–${rightPageNum} • Spread ${currentSheet} of ${total - 1}`;
      }

      sheets.forEach((sheet, i) => {
        const isFlipped = i < currentSheet;
        sheet.classList.toggle('flipped', isFlipped);
        sheet.style.transform = isFlipped ? 'rotateY(-180deg)' : 'rotateY(0deg)';
        sheet.style.opacity = '1';
        sheet.style.pointerEvents = 'auto';

        if (i === animatingSheet) {
          sheet.style.zIndex = String(total + 25);
        } else if (isFlipped) {
          sheet.style.zIndex = String(i + 1);
        } else {
          sheet.style.zIndex = String(total - i);
        }
      });
    }

    pageSliderEl.value = String(currentSheet);
    const atStart = currentSheet === 0;
    const atEnd = currentSheet >= maxSheet;
    btnPrevSide.disabled = atStart;
    btnPrev.disabled = atStart;
    btnFirst.disabled = atStart;
    btnNextSide.disabled = atEnd;
    btnNext.disabled = atEnd;
    btnLast.disabled = atEnd;

    lazyLoadNearbyImages();
    if (!skipSound && soundEnabled) {
      startSoothingMusic();
    }
  }

  function goToSheet(targetSheet, skipSound = false) {
    const maxSheet = isMobileMode ? sheets.length - 1 : sheets.length;
    const clamped = Math.max(0, Math.min(maxSheet, targetSheet));
    if (clamped === currentSheet) return;

    // Identify the sheet visually sweeping across
    animatingSheet = clamped > currentSheet ? currentSheet : clamped;
    currentSheet = clamped;
    updateBookLayout(skipSound);

    clearTimeout(animTimer);
    animTimer = setTimeout(() => {
      animatingSheet = -1;
      updateBookLayout(true);
    }, 1060);
  }

  function nextPage() {
    const maxSheet = isMobileMode ? sheets.length - 1 : sheets.length;
    if (currentSheet < maxSheet) {
      goToSheet(currentSheet + 1);
    }
  }

  function prevPage() {
    if (currentSheet > 0) {
      goToSheet(currentSheet - 1);
    }
  }

  // Interactive click & drag-to-flip on each sheet
  function attachSheetInteraction(sheetEl, sheetIdx) {
    let startX = 0;
    let startY = 0;
    let isDragging = false;
    let activeDrag = false;
    let pointerId = null;

    sheetEl.addEventListener('pointerdown', (e) => {
      // Ignore zoom button clicks
      if (e.target.closest('.photo-zoom-btn')) return;

      // Only allow dragging the topmost visible right sheet or topmost visible left sheet
      const isTopRight = sheetIdx === currentSheet;
      const isTopLeft = sheetIdx === currentSheet - 1;
      if (!isTopRight && !isTopLeft) return;

      startX = e.clientX;
      startY = e.clientY;
      isDragging = false;
      activeDrag = true;
      pointerId = e.pointerId;
      sheetEl.setPointerCapture(pointerId);
    });

    sheetEl.addEventListener('pointermove', (e) => {
      if (!activeDrag) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!isDragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        isDragging = true;
        sheetEl.classList.add('dragging');
        sheetEl.style.zIndex = String(sheets.length + 30);
      }

      if (isDragging) {
        const sheetWidth = sheetEl.getBoundingClientRect().width || 400;
        const isTopRight = sheetIdx === currentSheet;
        let angle;
        if (isMobileMode) {
          if (dx < 0) {
            const progress = Math.max(0, Math.min(1, -dx / sheetWidth));
            angle = -115 * progress;
            sheetEl.style.transform = `rotateY(${angle}deg)`;
            sheetEl.style.opacity = String(1 - progress * 0.65);
          } else {
            sheetEl.style.transform = 'rotateY(0deg)';
            sheetEl.style.opacity = '1';
          }
        } else {
          if (isTopRight) {
            const progress = Math.max(0, Math.min(1, -dx / sheetWidth));
            angle = -180 * progress;
          } else {
            const progress = Math.max(0, Math.min(1, dx / sheetWidth));
            angle = -180 * (1 - progress);
          }
          sheetEl.style.transform = `rotateY(${angle}deg)`;
        }
      }
    });

    const endDrag = (e) => {
      if (!activeDrag) return;
      activeDrag = false;
      try {
        sheetEl.releasePointerCapture(pointerId);
      } catch (_) {}

      const dx = e.clientX - startX;
      const rect = sheetEl.getBoundingClientRect();
      const sheetWidth = rect.width || 400;
      const isTopRight = sheetIdx === currentSheet;
      const isTopLeft = sheetIdx === currentSheet - 1;

      sheetEl.classList.remove('dragging');

      if (!isDragging) {
        if (isMobileMode) {
          const tapX = e.clientX - rect.left;
          if (tapX < sheetWidth * 0.25 && currentSheet > 0) prevPage();
          else nextPage();
        } else {
          if (isTopRight) nextPage();
          else if (isTopLeft) prevPage();
        }
        return;
      }

      if (isMobileMode) {
        if (-dx > sheetWidth * 0.2) nextPage();
        else if (dx > sheetWidth * 0.2) prevPage();
        else updateBookLayout(true);
      } else if (isTopRight) {
        if (-dx > sheetWidth * 0.28) nextPage();
        else updateBookLayout(true);
      } else if (isTopLeft) {
        if (dx > sheetWidth * 0.28) prevPage();
        else updateBookLayout(true);
      }
    };

    sheetEl.addEventListener('pointerup', endDrag);
    sheetEl.addEventListener('pointercancel', endDrag);

    // Double-click photo to open lightbox
    sheetEl.addEventListener('dblclick', (e) => {
      const slot = e.target.closest('.photo-slot');
      if (slot && slot.dataset.photoIndex !== undefined) {
        openLightbox(Number(slot.dataset.photoIndex));
      }
    });
  }

  // Delegate click for zoom buttons
  bookEl.addEventListener('click', (e) => {
    const zoomBtn = e.target.closest('.photo-zoom-btn');
    if (zoomBtn) {
      e.stopPropagation();
      openLightbox(Number(zoomBtn.dataset.zoomIndex));
    }
  });

  // Gallery Drawer
  function buildGalleryDrawer() {
    galleryCount.textContent = `${photos.length} Wedding Photographs`;
    const frag = document.createDocumentFragment();
    photos.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-thumb';
      btn.title = `Jump to photo ${idx + 1}`;
      btn.innerHTML = `
        <img src="${p.thumb}" loading="lazy" alt="Photo ${idx + 1}" />
        <span class="gallery-thumb-badge">#${idx + 1}</span>
      `;
      btn.addEventListener('click', () => {
        const target = photoToSheet.get(idx) ?? 1;
        closeGallery();
        goToSheet(target);
      });
      frag.appendChild(btn);
    });
    galleryGrid.innerHTML = '';
    galleryGrid.appendChild(frag);
  }

  function openGallery() {
    galleryDrawer.classList.remove('hidden');
    galleryDrawer.setAttribute('aria-hidden', 'false');
  }

  function closeGallery() {
    galleryDrawer.classList.add('hidden');
    galleryDrawer.setAttribute('aria-hidden', 'true');
  }

  // Customize Modal
  function openCustomize() {
    inputTitle.value = prefs.title;
    inputSubtitle.value = prefs.subtitle;
    inputDate.value = prefs.date;
    swatches.forEach((sw) => sw.classList.toggle('active', sw.dataset.theme === prefs.theme));
    customizeModal.classList.remove('hidden');
    customizeModal.setAttribute('aria-hidden', 'false');
  }

  function closeCustomize() {
    customizeModal.classList.add('hidden');
    customizeModal.setAttribute('aria-hidden', 'true');
  }

  // Lightbox
  function openLightbox(index) {
    if (index < 0 || index >= photos.length) return;
    lightboxIndex = index;
    const p = photos[index];
    lightboxImg.src = p.src;
    lightboxMeta.textContent = `Photo ${index + 1} of ${photos.length} (${p.name})${
      p.takenAt ? ` • ${p.takenAt}` : ''
    }`;
    lightboxOriginal.href = p.original;
    lightbox.classList.remove('hidden');
    lightbox.setAttribute('aria-hidden', 'false');
  }

  function closeLightbox() {
    lightbox.classList.add('hidden');
    lightbox.setAttribute('aria-hidden', 'true');
    lightboxImg.src = '';
  }

  // Auto-Play
  function toggleAutoPlay() {
    if (autoPlayTimer) {
      clearInterval(autoPlayTimer);
      autoPlayTimer = null;
      btnAutoPlay.classList.remove('active');
      iconPlay.classList.remove('hidden');
      iconPause.classList.add('hidden');
    } else {
      btnAutoPlay.classList.add('active');
      iconPlay.classList.add('hidden');
      iconPause.classList.remove('hidden');
      if (currentSheet >= sheets.length) goToSheet(0);
      autoPlayTimer = setInterval(() => {
        if (currentSheet < sheets.length) {
          nextPage();
        } else {
          toggleAutoPlay();
        }
      }, 3600);
    }
  }

  // Wire Controls
  btnPrevSide.addEventListener('click', prevPage);
  btnPrev.addEventListener('click', prevPage);
  btnNextSide.addEventListener('click', nextPage);
  btnNext.addEventListener('click', nextPage);
  btnFirst.addEventListener('click', () => goToSheet(0));
  btnLast.addEventListener('click', () => goToSheet(sheets.length));

  pageSliderEl.addEventListener('input', (e) => {
    goToSheet(Number(e.target.value), true);
  });

  btnIndex.addEventListener('click', openGallery);
  document.getElementById('btn-close-gallery').addEventListener('click', closeGallery);
  document.getElementById('gallery-backdrop').addEventListener('click', closeGallery);

  document.getElementById('btn-customize').addEventListener('click', openCustomize);
  document.getElementById('btn-customize-title').addEventListener('click', openCustomize);
  document.getElementById('btn-close-customize').addEventListener('click', closeCustomize);
  document.getElementById('customize-backdrop').addEventListener('click', closeCustomize);

  swatches.forEach((sw) => {
    sw.addEventListener('click', () => {
      prefs.theme = sw.dataset.theme;
      applyPrefs();
    });
  });

  customizeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    prefs.title = inputTitle.value.trim() || DEFAULT_PREFS.title;
    prefs.subtitle = inputSubtitle.value.trim() || DEFAULT_PREFS.subtitle;
    prefs.date = inputDate.value.trim() || DEFAULT_PREFS.date;
    savePrefs();
    applyPrefs();
    closeCustomize();
  });

  document.getElementById('btn-reset-customize').addEventListener('click', () => {
    prefs = { ...DEFAULT_PREFS };
    savePrefs();
    applyPrefs();
    closeCustomize();
  });

  btnAutoPlay.addEventListener('click', toggleAutoPlay);

  btnSound.addEventListener('click', () => {
    setMusicMuted(soundEnabled);
  });

  btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  });

  document.getElementById('lightbox-close').addEventListener('click', closeLightbox);
  document.getElementById('lightbox-backdrop').addEventListener('click', closeLightbox);
  document.getElementById('lightbox-prev').addEventListener('click', () => {
    openLightbox((lightboxIndex - 1 + photos.length) % photos.length);
  });
  document.getElementById('lightbox-next').addEventListener('click', () => {
    openLightbox((lightboxIndex + 1) % photos.length);
  });

  document.addEventListener('keydown', (e) => {
    if (!customizeModal.classList.contains('hidden')) {
      if (e.key === 'Escape') closeCustomize();
      return;
    }
    if (!lightbox.classList.contains('hidden')) {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowRight') openLightbox((lightboxIndex + 1) % photos.length);
      else if (e.key === 'ArrowLeft') openLightbox((lightboxIndex - 1 + photos.length) % photos.length);
      return;
    }
    if (!galleryDrawer.classList.contains('hidden')) {
      if (e.key === 'Escape') closeGallery();
      return;
    }

    if (e.key === 'ArrowRight' || e.key === ' ') {
      e.preventDefault();
      nextPage();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prevPage();
    } else if (e.key === 'Home') {
      goToSheet(0);
    } else if (e.key === 'End') {
      goToSheet(sheets.length);
    } else if (e.key.toLowerCase() === 'g') {
      openGallery();
    } else if (e.key.toLowerCase() === 'p') {
      toggleAutoPlay();
    } else if (e.key.toLowerCase() === 'm') {
      btnSound.click();
    } else if (e.key.toLowerCase() === 'f') {
      btnFullscreen.click();
    }
  });

  mobileQuery.addEventListener('change', (e) => {
    if (e.matches === isMobileMode || photos.length === 0) return;
    const oldMax = isMobileMode ? Math.max(1, sheets.length - 1) : Math.max(1, sheets.length);
    const ratio = currentSheet / oldMax;
    isMobileMode = e.matches;
    buildBook();
    const newMax = isMobileMode ? sheets.length - 1 : sheets.length;
    currentSheet = Math.round(ratio * newMax);
    updateBookLayout(true);
  });

  // Boot
  if (photos.length === 0) {
    bookEl.innerHTML =
      '<div style="color:#f3dc9a;text-align:center;margin:auto;padding:40px;">No photos found in photos-data.js</div>';
  } else {
    buildBook();
  }
})();
