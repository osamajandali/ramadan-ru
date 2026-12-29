// Хранится в браузере: пройденные уроки, место в каждом уроке (абзац и секунда аудио), скорость, тема
const DONE = 'ramadan1448.done';
const PLACE = 'ramadan1448.place';
const RATE = 'ramadan1448.rate';
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* хранилище недоступно: сайт работает без памяти */ } };
const read = () => new Set([get(DONE, [])].flat());
const places = () => get(PLACE, {});
const setPlace = (slug, patch) => { const p = places(); p[slug] = { ...p[slug], ...patch, at: Date.now() }; put(PLACE, p); };
const dropPlace = (slug) => { const p = places(); delete p[slug]; put(PLACE, p); };
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = document.documentElement;
const clock = (x) => { const s = Math.max(0, Math.floor(x)); const p = (n) => String(n).padStart(2, '0'); return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };

// Тема
const themeButton = $('.theme');
function paintTheme() {
  const dark = root.dataset.theme === 'dark';
  $('meta[name=theme-color]').content = dark ? '#020817' : '#f8f9fc';
  themeButton.setAttribute('aria-label', dark ? 'Включить светлую тему' : 'Включить тёмную тему');
}
themeButton.addEventListener('click', () => {
  const still = document.createElement('style');
  still.textContent = '*,*::before,*::after{transition:none!important}';
  document.head.append(still);
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch { /* тема сменится до перезагрузки */ }
  paintTheme();
  void document.body.offsetHeight;
  requestAnimationFrame(() => requestAnimationFrame(() => still.remove()));
});
paintTheme();

// Прогресс: карточки, счётчик, «Продолжить» и кнопка в конце урока
const cards = $$('[data-lesson]');
const share = (p, card) => Math.min(99, Math.round(100 * Math.max(p.read ?? 0, card.dataset.seconds ? (p.audio ?? 0) / card.dataset.seconds : 0)));
function render() {
  const done = read();
  const saved = places();
  $$('[data-toggle]').forEach((b) => {
    const on = done.has(b.dataset.toggle);
    b.classList.toggle('is-done', on);
    $('span', b).textContent = on ? 'Урок пройден' : 'Отметить пройденным';
  });
  if (!cards.length) return;
  for (const c of cards) {
    const id = c.dataset.lesson;
    const part = !done.has(id) && saved[id] ? share(saved[id], c) : 0;
    c.classList.toggle('done', done.has(id));
    $('.started', c).hidden = !part;
    $('.started', c).textContent = `Начат, ${part} %`;
  }
  const n = cards.filter((c) => done.has(c.dataset.lesson)).length;
  $('[data-done]').textContent = n;
  $('progress').value = n;
  const link = (c) => $('h5 a', c);
  const open = cards.filter((c) => !done.has(c.dataset.lesson) && link(c));
  const started = open.filter((c) => saved[c.dataset.lesson] && share(saved[c.dataset.lesson], c)).sort((a, b) => saved[b.dataset.lesson].at - saved[a.dataset.lesson].at)[0];
  const next = started ?? open[0];
  if (!n && !started) return;
  const name = next && `урок ${next.dataset.n}, «${link(next).textContent.replace(/[«»]/g, '')}»`;
  $$('[data-continue]').forEach((b) => {
    b.textContent = next ? 'Продолжить' : 'К первому уроку';
    b.href = next ? link(next).getAttribute('href') + (started ? '#resume' : '') : link(cards[0]).getAttribute('href');
  });
  $$('[data-continue-note]').forEach((e) => {
    e.hidden = false;
    e.textContent = started ? `Вы остановились: ${name}, ${share(saved[started.dataset.lesson], started)} %.` : next ? `Дальше: ${name}.` : 'Все уроки пройдены.';
  });
}
$$('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
  const done = read();
  const id = b.dataset.toggle;
  if (!done.delete(id)) { done.add(id); dropPlace(id); }
  put(DONE, [...done]);
  render();
}));
render();
addEventListener('storage', render);
addEventListener('pageshow', (e) => { if (e.persisted) render(); });

// Текущая неделя
const now = new Date();
const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
$$('.week').forEach((w) => {
  const on = w.dataset.start <= today && today <= w.dataset.end;
  w.classList.toggle('current', on);
  if (!on) return;
  const a = $('[data-this-week]');
  a.href = `#${w.id}`;
  a.textContent = `Сейчас: ${$('h4', w).textContent.toLowerCase()}`;
  a.hidden = false;
});

const summary = $('#summary');
const openSummary = () => { if (summary && location.hash === '#summary') { summary.open = true; (summary.closest('.materials li') ?? summary).scrollIntoView(); } };
openSummary();
addEventListener('hashchange', openSummary);

const lesson = $('.lesson-grid');
if (lesson) startLesson(lesson.dataset.slug);

function startLesson(slug) {
  const heads = $$('article > h2[id]');
  const text = $$('article > :is(h2, p, blockquote, ul):not(.cue)');
  const topLine = () => parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
  const sectionOf = (el) => heads.findLast((h) => h === el || h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);

  // Содержание: на широком экране стоит сбоку, на узком открывается панелью
  const toc = $('#toc');
  const list = $('ol', toc);
  const links = new Map($$('a', list).map((a) => [a.hash.slice(1), a]));
  const wide = matchMedia('(min-width:1001px)');
  const isOpen = () => toc.matches(':popover-open');
  const canPop = 'popover' in toc;
  const reveal = () => {
    const a = $('[aria-current]', list);
    const box = wide.matches ? list : toc;
    if (a) box.scrollTop += a.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2 + a.offsetHeight / 2;
  };
  list.addEventListener('click', (e) => { if (canPop && e.target.closest('a') && isOpen()) toc.hidePopover(); });
  toc.addEventListener('toggle', (e) => { if (e.newState === 'open') reveal(); });
  wide.addEventListener('change', () => { if (canPop && isOpen()) toc.hidePopover(); });

  let current = null;
  const mark = () => {
    const line = topLine() + 48;
    let cur = null;
    for (const h of heads) { if (h.getBoundingClientRect().top < line) cur = h; else break; }
    if (cur === current) return;
    if (current) links.get(current.id)?.removeAttribute('aria-current');
    if (cur) links.get(cur.id)?.setAttribute('aria-current', 'location');
    current = cur;
    if (wide.matches && !toc.matches(':hover')) reveal();
  };

  // Место чтения. Пока читатель не ответил на «Вы остановились…», прежнее место затирается, только если он ушёл дальше
  const offer = $('.resume');
  const saved = places()[slug];
  let guard = !read().has(slug) && saved?.block >= 2 ? saved.block : 0;
  const index = () => { const line = topLine() + 8; const i = text.findIndex((el) => el.getBoundingClientRect().bottom > line); return i < 0 ? text.length - 1 : i; };
  const keep = () => {
    if (read().has(slug)) return;
    const i = index();
    if (i < 2 || i < guard) return;
    guard = 0;
    setPlace(slug, { block: i, read: i / (text.length - 1), last: 'text' });
  };
  const goTo = (el) => {
    el.scrollIntoView({ block: 'start' });
    el.classList.add('here');
    setTimeout(() => { el.classList.add('fade'); el.classList.remove('here'); }, 900);
    setTimeout(() => el.classList.remove('fade'), 1800);
  };
  const accept = (el) => { guard = 0; offer.hidden = true; goTo(el); };
  if (guard) {
    const el = text[Math.min(guard, text.length - 1)];
    $('[data-resume-title]').textContent = `«${(sectionOf(el) ?? heads[0]).textContent.replace(/[«»]/g, '')}»`;
    offer.hidden = false;
    $('[data-resume]').addEventListener('click', () => accept(el));
    $('[data-restart]').addEventListener('click', () => { guard = 0; offer.hidden = true; setPlace(slug, { block: 0, read: 0 }); });
  }

  let ticking = false;
  let rest;
  let moved = false;
  addEventListener('scroll', () => {
    moved = true;
    clearTimeout(rest);
    rest = setTimeout(keep, 2000);
    if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; mark(); }); }
  }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && moved) keep(); });
  mark();

  const audio = startAudio(slug, heads, links);

  // Кнопка «Продолжить» на главной ведёт сюда с #resume: сразу к месту чтения или к разделу, который звучал
  if (location.hash === '#resume') {
    history.replaceState(null, '', location.pathname + location.search);
    const el = (saved?.last === 'audio' && audio?.heading()) || (guard ? text[Math.min(guard, text.length - 1)] : audio?.heading());
    if (el) document.fonts.ready.then(() => accept(el));
  }
}

function startAudio(slug, heads, links) {
  const dock = $('.dock');
  if (!dock) return null;
  const audio = $('audio', dock);
  const range = $('.seek input', dock);
  const play = $('.play', dock);
  const rate = $('.rate select', dock);
  const note = (name) => $$('[data-note]', dock).forEach((e) => { e.hidden = e.dataset.note !== name; });
  const cues = $$('[data-seek]').map((b) => ({ at: Number(b.dataset.seek), button: b, head: b.closest('.cue').previousElementSibling }));
  let length = Number(dock.dataset.duration) || 0;
  let pos = Math.min(places()[slug]?.audio ?? 0, length || Infinity);
  let scrubbing = false;
  let wanted = false;
  let cue = null;
  let stored = 0;
  const onAir = document.createElement('small');
  onAir.textContent = 'Сейчас звучит';

  new ResizeObserver(() => root.style.setProperty('--dock', `${dock.offsetHeight}px`)).observe(dock);
  audio.controls = false;

  const at = (t) => cues.findLast((c) => c.at <= t + 0.05) ?? cues[0];
  const paint = (t = pos) => {
    range.value = t;
    range.style.setProperty('--f', length ? t / length : 0);
    range.setAttribute('aria-valuetext', `${clock(t)} из ${clock(Math.round(length))}`);
    $('[data-time]', dock).textContent = clock(t);
  };
  const paintCue = () => {
    const next = at(pos);
    if (next !== cue) {
      cue = next;
      if (cue) {
        $('[data-section]', dock).textContent = cue.head.textContent;
        $('.playing', dock).href = `#${cue.head.id}`;
      }
      if (wanted) card();
    }
    const on = !audio.paused;
    if (on || pos) links.get(cue?.head.id)?.append(onAir); else onAir.remove();
    onAir.textContent = on ? 'Сейчас звучит' : 'Аудио остановлено здесь';
    cues.forEach((c) => {
      const active = on && c === cue;
      if (c.button.classList.contains('on') === active) return;
      c.button.classList.toggle('on', active);
      $('span', c.button).textContent = active ? 'Пауза' : 'Слушать';
      c.button.setAttribute('aria-label', active ? 'Пауза' : `Слушать с этого раздела: ${c.head.textContent}`);
    });
  };
  const store = () => { if (pos > 5) setPlace(slug, { audio: Math.round(pos), last: 'audio' }); };
  const seek = (t) => {
    pos = Math.max(0, Math.min(t, length ? length - 0.5 : t));
    if (audio.readyState) audio.currentTime = pos;
    paint();
    paintCue();
    if (wanted) store();
  };
  const start = () => {
    wanted = true;
    note();
    dock.classList.add('is-loading');
    audio.play().catch((e) => { if (e.name !== 'AbortError') fail(); });
  };
  const fail = () => { dock.classList.remove('is-loading'); if (wanted) note('error'); };

  const ready = () => {
    length = audio.duration;
    range.max = Math.floor(length);
    $('[data-total]', dock).textContent = clock(Math.round(length));
    if (pos) audio.currentTime = pos;
    paint();
  };
  audio.addEventListener('loadedmetadata', ready);
  // Аудио из кэша бывает готово раньше этого скрипта, и событие уже прошло
  if (audio.readyState) ready();
  audio.addEventListener('timeupdate', () => {
    if (!audio.readyState || !wanted) return;
    pos = audio.currentTime;
    if (!scrubbing) paint();
    paintCue();
    if (!audio.paused && Date.now() - stored > 5000) { stored = Date.now(); store(); }
  });
  const state = () => {
    const on = !audio.paused;
    dock.classList.toggle('is-playing', on);
    play.setAttribute('aria-label', on ? 'Пауза' : 'Слушать');
    if (!on) dock.classList.remove('is-loading');
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
    paintCue();
  };
  audio.addEventListener('play', state);
  audio.addEventListener('pause', () => { state(); if (!audio.ended) store(); });
  audio.addEventListener('waiting', () => dock.classList.add('is-loading'));
  audio.addEventListener('playing', () => dock.classList.remove('is-loading'));
  audio.addEventListener('error', fail);
  audio.addEventListener('ended', () => { pos = 0; setPlace(slug, { audio: 0 }); paint(length); note('ended'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && wanted) store(); });

  play.addEventListener('click', () => { if (audio.paused) start(); else audio.pause(); });
  $('[data-retry]', dock).addEventListener('click', () => { audio.load(); start(); });
  $$('[data-skip]', dock).forEach((b) => b.addEventListener('click', () => { wanted = true; seek(pos + Number(b.dataset.skip)); }));
  cues.forEach((c) => c.button.addEventListener('click', () => {
    if (c.button.classList.contains('on')) return audio.pause();
    if (c !== cue || !pos) seek(c.at);
    start();
  }));

  range.addEventListener('input', () => { scrubbing = true; paint(Number(range.value)); });
  range.addEventListener('change', () => { scrubbing = false; wanted = true; seek(Number(range.value)); });
  // iOS двигает ползунок, только если попасть точно в него; здесь работает касание в любом месте дорожки
  const fromTouch = (e) => { const r = range.getBoundingClientRect(); return length * Math.max(0, Math.min(1, (e.clientX - r.left - 7) / (r.width - 14))); };
  range.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { scrubbing = true; paint(fromTouch(e)); } });
  range.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch' && scrubbing) paint(fromTouch(e)); });
  range.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch' && scrubbing) { scrubbing = false; wanted = true; seek(fromTouch(e)); } });
  range.addEventListener('pointercancel', () => { scrubbing = false; paint(); });

  const setRate = (v) => { audio.defaultPlaybackRate = v; audio.playbackRate = v; };
  rate.value = String(get(RATE, 1));
  if (!rate.value) rate.value = '1';
  setRate(Number(rate.value));
  rate.addEventListener('change', () => { setRate(Number(rate.value)); put(RATE, Number(rate.value)); });

  // Экран блокировки и кнопки наушников
  function card() {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: cue ? cue.head.textContent : dock.dataset.title, artist: dock.dataset.title, album: $('.brand').textContent, artwork: [{ src: new URL(dock.dataset.cover, location.href).href, type: 'image/jpeg' }] });
  }
  if ('mediaSession' in navigator) {
    const step = (d) => { const c = cues[cues.indexOf(cue) + d]; if (c) seek(c.at); };
    const on = { play: start, pause: () => audio.pause(), seekbackward: () => seek(pos - 15), seekforward: () => seek(pos + 15), seekto: (e) => seek(e.seekTime), previoustrack: () => step(-1), nexttrack: () => step(1) };
    for (const [k, f] of Object.entries(on)) { try { navigator.mediaSession.setActionHandler(k, f); } catch { /* браузер не знает эту кнопку */ } }
    audio.addEventListener('play', card);
  }

  paint();
  paintCue();
  return { heading: () => (pos ? cue?.head : null) };
}
