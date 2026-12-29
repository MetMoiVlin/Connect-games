import { createGame, playWord } from './rules.mjs';
import { computerWords } from './words.mjs';
import { loadEdits } from './library.mjs';
import { chooseBotWord } from './bot-policy.mjs?v=2';
const get = id => document.getElementById(id);
const input = get('word'), mode = get('mode'), level = get('level');
const topics = get('topics'), types = get('types');
const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
let vocabulary, cefrWords, capitals, fullDictionary, originalWords, edits = [], settings = [], dictionary = new Set(), botWords = new Set(), game, round = 0;
const familiarWords = new Set(computerWords);
let preferredBotWords = new Set(familiarWords);
let botWordLevels = new Map();
const linkMotions = new WeakMap();
let connectorFrame;
function updateConnectors() {
  const links = [...get('chain').children];
  links.forEach((link, index) => {
    const connector = link.querySelector('.live-connector');
    if (!connector || !links[index - 1]) return;
    const current = link.getBoundingClientRect();
    const previous = links[index - 1].getBoundingClientRect();
    const x1 = previous.left + previous.width / 2 - current.left - link.clientLeft;
    const y1 = previous.bottom - current.top - link.clientTop;
    const x2 = current.width / 2 - link.clientLeft;
    const ring = connector.querySelector('rect');
    if (ring) {
      const y2 = -link.clientTop;
      const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
      const length = Math.hypot(x2 - x1, y2 - y1) + 12;
      const angle = -Math.atan2(x2 - x1, y2 - y1) * 180 / Math.PI;
      ring.setAttribute('x', cx - 6);
      ring.setAttribute('y', cy - length / 2);
      ring.setAttribute('height', length);
      ring.setAttribute('transform', `rotate(${angle} ${cx} ${cy})`);
    }
  });
}
function followConnectors() {
  cancelAnimationFrame(connectorFrame);
  const until = performance.now() + 2200;
  function tick(now) {
    updateConnectors();
    if (now < until) connectorFrame = requestAnimationFrame(tick);
  }
  connectorFrame = requestAnimationFrame(tick);
}
window.addEventListener('resize', updateConnectors);
let soundEnabled = true, audioContext, soundTimer, victoryTimer;
try { soundEnabled = localStorage.getItem('connect-words-sound') !== 'off'; } catch {}
const soundToggle = get('sound-toggle');
function updateSoundToggle() {
  soundToggle.textContent = soundEnabled ? 'Sound on' : 'Sound off';
  soundToggle.setAttribute('aria-pressed', String(soundEnabled));
}
updateSoundToggle();
soundToggle.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  try { localStorage.setItem('connect-words-sound', soundEnabled ? 'on' : 'off'); } catch {}
  updateSoundToggle();
});
function prepareSound() {
  if (!soundEnabled) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audioContext ||= new Audio();
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
  } catch {}
}
function clink() {
  if (!soundEnabled || !audioContext || audioContext.state !== 'running') return;
  try {
    const t = audioContext.currentTime;
    for (const [freq, volume, duration] of [[1800,.035,.14],[2860,.027,.11],[4100,.015,.08],[5600,.01,.06]]) {
      const oscillator = audioContext.createOscillator(), gain = audioContext.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(freq, t);
      oscillator.frequency.exponentialRampToValueAtTime(freq * .97, t + duration);
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(t); oscillator.stop(t + duration);
    }
  } catch {}
}

function render(message = '', animateNew = false) {
  const last = game.chain.at(-1)?.word;
  const letter = last?.at(-1).toUpperCase();
  get('letter').textContent = letter || '✦';
  get('opening').hidden = Boolean(last);
  get('next-letter').hidden = !last;
  get('last-line').hidden = !last;
  get('required').textContent = letter || '';
  get('last').textContent = last || '';
  get('turn').textContent = game.finished ? 'Round complete' : game.mode === 'local' ? `Player ${game.player + 1}’s turn` : game.player ? 'Computer’s turn' : 'Your turn';
  const count = game.chain.length;
  get('score').textContent = `${count} ${count === 1 ? 'move' : 'moves'}`;
  get('depth').textContent = `Depth: ${count * 5} m`;
  const chain = get('chain');
  const existing = chain.children.length;
  if (existing > count) chain.replaceChildren();
  for (let index = chain.children.length; index < count; index++) {
    const { word, by } = game.chain[index];
    const item = document.createElement('li'), end = document.createElement('b');
    item.classList.add(by === 'Computer' || by === 'Player 2' ? 'chain-blue' : 'chain-silver');
    end.textContent = word.at(-1);
    item.append(word.slice(0, -1), end);
    item.setAttribute('aria-label', `${word}, ${by}`);
    if (index > 0) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.classList.add('live-connector');
      svg.setAttribute('aria-hidden', 'true');
      const ring = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      ring.setAttribute('class', 'connector-ring');
      ring.setAttribute('width', '12'); ring.setAttribute('height', '16');
      svg.append(ring);
      item.append(svg);
    }
    if (animateNew && index === count - 1) {
      chain.querySelector('.chain-latest')?.classList.remove('chain-latest');
      item.classList.add('chain-latest');
      item.classList.add('chain-arrival');
      item.addEventListener('animationend', event => {
        if (event.animationName !== 'link-catch') return;
        item.classList.remove('chain-arrival');
      });
      if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        [...chain.children].reverse().slice(0, 5).forEach((link, distance) => {
          linkMotions.get(link)?.cancel();
          const strength = Math.max(0.12, 1 - distance * 0.22);
          const motion = link.animate([
            { transform: 'translate(0, 0) rotate(0deg)' },
            { transform: `translateX(${4 * strength}px)`, offset: .22 },
            { transform: `translateX(${-2.5 * strength}px)`, offset: .50 },
            { transform: `translateX(${1 * strength}px)`, offset: .74 },
            { transform: 'translate(0, 0) rotate(0deg)' }
          ], { duration: 1250, delay: 380 + distance * 75, easing: 'ease-in-out' });
          linkMotions.set(link, motion);
        });
      }
      clearTimeout(soundTimer);
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      soundTimer = setTimeout(clink, reducedMotion ? 0 : 525);
    }
    chain.append(item);
    followConnectors();
    if (animateNew && index === count - 1) {
      get('shaft').style.setProperty('--wall-shift', `${-count * 32}px`);
      const scroller = get('shaft-scroll');
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      setTimeout(() => {
        if (item.isConnected) scroller.scrollTo({ top: scroller.scrollHeight, behavior: reducedMotion ? 'auto' : 'smooth' });
      }, reducedMotion ? 0 : 450);
    }
  }
  get('message').textContent = message;
  input.disabled = get('play').disabled = game.finished || (game.mode === 'solo' && game.player === 1);
}
function reset() {
  if (!vocabulary) return;
  round++;
  clearTimeout(soundTimer);
  clearTimeout(victoryTimer);
  cancelAnimationFrame(connectorFrame);
  get('victory').hidden = true;
  get('chain').replaceChildren();
  get('shaft').style.setProperty('--wall-shift', '0px');
  get('shaft-scroll').scrollTop = 0;
  const selectedTopics = [...topics.querySelectorAll('input:checked')].map(input => input.value);
  const selectedTypes = [...types.querySelectorAll('input:checked')].map(input => input.value);
  const capitalsSelected = selectedTopics.includes('capitals');
  const vocabularyTopics = selectedTopics.filter(name => name !== 'capitals');
  const capitalsOnly = capitalsSelected && !vocabularyTopics.length;
  level.disabled = capitalsOnly;
  get('topic-summary').textContent = selectedTopics.length ? `${selectedTopics.length} selected` : 'All topics';
  let computerLevelWords = null;
  botWordLevels = new Map();
  if (!selectedTopics.length && !selectedTypes.length && level.value === 'all') {
    dictionary = new Set(fullDictionary);
    for (const entry of edits) dictionary.add(entry.word);
  } else {
    const max = level.value === 'all' ? levels.length - 1 : levels.indexOf(level.value);
    const base = selectedTopics.length ? vocabulary : [...cefrWords, ...vocabulary];
    const relevantEdits = edits.filter(row => !selectedTopics.length || vocabularyTopics.includes(row.topic));
    const key = row => [row.word, row.topic || '', row.part_of_speech].join('|');
    const overridden = new Set(relevantEdits.map(key));
    const source = [...base.filter(row => !overridden.has(key(row))), ...relevantEdits];
    const rows = source.filter(row =>
      (!selectedTopics.length || vocabularyTopics.includes(row.topic)) &&
      (!selectedTypes.length || selectedTypes.includes(row.part_of_speech))
    );
    dictionary = new Set(rows.map(row => row.word.toLowerCase()).filter(word =>
      word.length >= 2 && /^[a-z]+(?:[ -][a-z]+)*$/.test(word)
    ));
    if (level.value !== 'all') {
      computerLevelWords = new Set(rows.filter(row => levels.indexOf(row.level) >= 0 && levels.indexOf(row.level) <= max).map(row => row.word.toLowerCase()));
      for (const row of rows) {
        const rank = levels.indexOf(row.level), word = row.word.toLowerCase();
        if (rank >= 0 && rank <= max && (!botWordLevels.has(word) || rank < botWordLevels.get(word))) botWordLevels.set(word, rank);
      }
    }
    if (capitalsSelected && (!selectedTypes.length || selectedTypes.includes('noun'))) {
      for (const capital of capitals) { dictionary.add(capital); computerLevelWords?.add(capital); }
    }
    if (!selectedTopics.length && !selectedTypes.length) for (const word of fullDictionary) dictionary.add(word);
  }
  for (const setting of settings) {
    if (setting.allowed && !selectedTopics.length && !selectedTypes.length && !originalWords.has(setting.word)) dictionary.add(setting.word);
    if (!setting.allowed) dictionary.delete(setting.word);
  }
  preferredBotWords = new Set(familiarWords);
  botWords = level.value === 'all' ? new Set([...dictionary].filter(word => familiarWords.has(word))) : new Set([...dictionary].filter(word => computerLevelWords?.has(word)));
  const relevantBotEdits = edits.filter(row =>
    (!selectedTopics.length || vocabularyTopics.includes(row.topic)) &&
    (!selectedTypes.length || selectedTypes.includes(row.part_of_speech)) &&
    (level.value === 'all' || (levels.indexOf(row.level) >= 0 && levels.indexOf(row.level) <= levels.indexOf(level.value)))
  );
  for (const word of new Set(relevantBotEdits.map(row => row.word))) {
    const allowed = relevantBotEdits.some(row => row.word === word && row.bot_allowed);
    if (allowed && dictionary.has(word) && (computerLevelWords === null || computerLevelWords.has(word))) { botWords.add(word); preferredBotWords.add(word); }
    else botWords.delete(word);
  }
  if (capitalsSelected && (!selectedTypes.length || selectedTypes.includes('noun'))) {
    for (const capital of capitals) if (dictionary.has(capital)) botWords.add(capital);
  }
  for (const setting of settings) {
    if (setting.bot_preference === 'block') botWords.delete(setting.word);
    if (setting.bot_preference === 'allow' && dictionary.has(setting.word) && (computerLevelWords === null || computerLevelWords.has(setting.word))) { botWords.add(setting.word); preferredBotWords.add(setting.word); }
  }
  game = createGame(mode.value);
  input.value = '';
  if (!dictionary.size) {
    game.finished = true;
    render('No playable words for this selection. Choose another topic or level.');
    return;
  }
  render(capitalsSelected ? 'Capital names do not have CEFR levels.' : '');
  input.focus();
}
get('form').addEventListener('submit', event => {
  event.preventDefault();
  const result = playWord(game, input.value, dictionary);
  if (result.error) { render(result.error); input.focus(); return; }
  prepareSound();
  game = result.game;
  input.value = '';
  render('', true);
  if (game.mode === 'local') { input.focus(); return; }
  const activeRound = round;
  setTimeout(() => {
    if (round !== activeRound) return;
    const required = game.chain.at(-1).word.at(-1);
    const choices = [...botWords].filter(word => word[0] === required && !game.used.has(word));
    if (!choices.length) {
      game = { ...game, finished: true };
      render('The computer ran out of eligible words. You win!');
      victoryTimer = setTimeout(() => {
        if (round !== activeRound) return;
        get('victory').hidden = false;
        get('victory-close').focus();
      }, 300);
      return;
    }
    const word = chooseBotWord({ choices, dictionary, used: game.used, preferred: preferredBotWords, wordLevels: botWordLevels, level: level.value });
    game = playWord(game, word, dictionary).game;
    render(`Computer played “${word}”.`, true);
    input.focus();
  }, 1400);
});
for (const control of [mode, level]) { control.disabled = true; control.addEventListener('change', reset); }
for (const group of [topics, types]) group.addEventListener('change', reset);
for (const control of document.querySelectorAll('.filters input')) control.disabled = true;
get('reset').addEventListener('click', reset);
get('victory-close').addEventListener('click', () => { get('victory').hidden = true; get('reset').focus(); });
input.disabled = get('play').disabled = true;
get('message').textContent = 'Loading word lists…';
Promise.all([...['vocabulary.json', 'countries.json', 'dictionary.txt', 'cefr-j.json'].map(async file => {
  const response = await fetch('./' + file);
  if (!response.ok) throw new Error(file);
  return file.endsWith('.json') ? response.json() : response.text();
}), loadEdits()]).then(([data, countries, words, cefr, savedLibrary]) => {
  vocabulary = data.data;
  cefrWords = cefr;
  edits = savedLibrary.entries;
  settings = savedLibrary.settings;
  capitals = [...new Set(countries.flatMap(country => country.capital || []).map(name => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')).filter(name => /^[a-z]+(?:[ -][a-z]+)*$/.test(name)))];
  fullDictionary = new Set(words.toLowerCase().split(/\s+/).filter(word => /^[a-z]{2,}$/.test(word)));
  originalWords = new Set([...fullDictionary, ...capitals, ...vocabulary.map(row => row.word.toLowerCase()), ...cefrWords.map(row => row.word.toLowerCase())]);
  for (const name of [...new Set([...vocabulary.map(row => row.topic), ...edits.map(row => row.topic).filter(Boolean)])].sort()) {
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = name;
    label.append(checkbox, ` ${name}`);
    topics.append(label);
  }
  for (const control of [mode, level, ...document.querySelectorAll('.filters input')]) control.disabled = false;
  reset();
}).catch(() => { get('message').textContent = 'Could not load the word lists. Reload to try again.'; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
let installPrompt;
const install = get('install');
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; install.hidden = false; });
install.addEventListener('click', async () => { if (!installPrompt) return; const event = installPrompt; installPrompt = undefined; install.hidden = true; await event.prompt(); });

