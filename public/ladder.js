import { loadEdits } from './library.mjs';
import { computerWords } from './words.mjs';
import { buildLadderDictionary, findLadder, generatePuzzle, hasLadder, isLadderStep } from './ladder-rules.mjs?v=3';

const candidates = [
  ['cat', 'dog'], ['hit', 'cog'], ['sun', 'sky'],
  ['cold', 'warm'], ['head', 'tail'], ['game', 'word'],
  ['stone', 'money'], ['light', 'night'],
];
const get = id => document.getElementById(id);
const input = get('word');
const puzzle = get('puzzle');
const message = get('message');
const reset = get('reset');
const play = get('play');
const length = get('length');
const difficulty = get('difficulty');
const generate = get('generate');
const hint = get('hint');
const giveUp = get('give-up');
const undo = get('undo');
const customStart = get('custom-start');
const customTarget = get('custom-target');
const customCheck = get('custom-check');
const customStatus = get('custom-status');
let puzzles;
let dictionary;
let steps;
let target;
const extraPuzzles = new Map();
let revealing = false;
let round = 0;

function fillTiles(tiles, word, previous) {
  const changed = [...word].findIndex((letter, index) => previous && letter !== previous[index]);
  const description = changed >= 0 ? `, changed ${previous[changed]} to ${word[changed]}` : '';
  tiles.setAttribute('role', 'img');
  tiles.setAttribute('aria-label', word.toUpperCase() + description);
  tiles.replaceChildren(...[...word].map((letter, index) => {
    const tile = document.createElement('span');
    tile.textContent = letter;
    tile.setAttribute('aria-hidden', 'true');
    if (index === changed) tile.className = 'ladder-changed';
    return tile;
  }));
}

function render(climbed = false) {
  const current = steps.at(-1);
  const moves = steps.length - 1;
  const solved = current === target;
  const targetTiles = get('target');
  fillTiles(targetTiles, target, solved ? steps.at(-2) : undefined);
  const goal = targetTiles.parentElement;
  goal.classList.toggle('ladder-current', solved);
  goal.classList.toggle('ladder-climb', solved && climbed);
  get('target-label').textContent = solved ? (revealing ? 'Solution' : 'Reached') : 'Target';
  get('moves').textContent = `${moves} ${moves === 1 ? 'move' : 'moves'}`;
  const played = solved ? steps.slice(0, -1) : steps;
  get('steps').replaceChildren(...played.map((word, index) => {
    const item = document.createElement('li');
    item.className = 'ladder-rung';
    const tiles = document.createElement('strong');
    tiles.className = 'ladder-tiles';
    fillTiles(tiles, word, steps[index - 1]);
    item.append(tiles);
    if (index === 0 || (!solved && index === moves)) {
      const label = document.createElement('span');
      label.className = 'ladder-label';
      label.textContent = index === 0 ? 'Start' : 'Current';
      item.append(label);
    }
    if (!solved && index === moves) {
      item.classList.add('ladder-current');
      if (climbed) item.classList.add('ladder-climb');
    }
    return item;
  }).reverse());
  get('ladder-scroll').scrollTop = 0;
  input.disabled = play.disabled = hint.disabled = giveUp.disabled = solved || revealing;
  undo.disabled = moves === 0 || revealing;
}

function startPuzzle() {
  round++;
  revealing = false;
  const [start, end] = extraPuzzles.get(puzzle.value) ?? puzzles[puzzle.value];
  steps = [start];
  target = end;
  input.value = '';
  message.textContent = '';
  reset.disabled = false;
  render();
}

function playExtraPuzzle(type, pair) {
  extraPuzzles.set(type, pair);
  if (puzzle.disabled) puzzle.replaceChildren();
  const [start, end] = pair;
  const label = `${start.toUpperCase()} → ${end.toUpperCase()} (${type})`;
  const existing = [...puzzle.options].find(option => option.value === type);
  if (existing) existing.text = label;
  else puzzle.add(new Option(label, type), 0);
  puzzle.value = type;
  puzzle.disabled = false;
  startPuzzle();
  input.focus();
}

get('custom-form').addEventListener('submit', event => {
  event.preventDefault();
  if (customCheck.disabled) return;
  const start = customStart.value.trim().toLowerCase();
  const end = customTarget.value.trim().toLowerCase();
  if (!/^[a-z]{2,}$/.test(start) || !/^[a-z]{2,}$/.test(end)) {
    customStatus.textContent = 'Enter two words using letters A–Z.';
    return;
  }
  if (start === end || start.length !== end.length) {
    customStatus.textContent = 'Enter two different words of the same length.';
    return;
  }
  const missing = [start, end].filter(word => !dictionary.has(word));
  if (missing.length) {
    customStatus.textContent = `Unavailable in the dictionary: ${missing.map(word => word.toUpperCase()).join(', ')}.`;
    return;
  }
  const solution = findLadder(start, end, dictionary);
  if (!solution) {
    customStatus.textContent = 'No ladder connects those words in the current dictionary.';
    return;
  }
  const moves = solution.length - 1;
  customStatus.textContent = `Puzzle started. The shortest solution is ${moves} ${moves === 1 ? 'move' : 'moves'}.`;
  playExtraPuzzle('custom', [start, end]);
});
for (const field of [customStart, customTarget]) field.addEventListener('input', () => {
  customStatus.textContent = '';
});

undo.addEventListener('click', () => {
  const removed = steps.pop();
  input.value = '';
  render();
  message.textContent = `${removed.toUpperCase()} undone. Back to ${steps.at(-1).toUpperCase()}.`;
  input.focus();
});

hint.addEventListener('click', () => {
  const current = steps.at(-1);
  const path = findLadder(current, target, dictionary);
  if (!path || path.length < 2) return;
  const index = [...current].findIndex((letter, i) => letter !== path[1][i]);
  const tile = get('steps').querySelectorAll('.ladder-current .ladder-tiles span')[index];
  tile.classList.add('ladder-hint');
  message.textContent = `Try changing letter ${index + 1} (${current[index].toUpperCase()}).`;
});

giveUp.addEventListener('click', async () => {
  const solution = findLadder(steps[0], target, dictionary);
  if (!solution) {
    message.textContent = 'No solution is available for this puzzle.';
    return;
  }
  const thisRound = ++round;
  revealing = true;
  steps = [solution[0]];
  input.value = '';
  message.textContent = 'Revealing the shortest solution…';
  render();
  for (const word of solution.slice(1)) {
    await new Promise(resolve => setTimeout(resolve, 550));
    if (round !== thisRound) return;
    steps.push(word);
    render(true);
  }
  message.textContent = `Solution revealed in ${solution.length - 1} moves.`;
});

puzzle.addEventListener('change', startPuzzle);
reset.addEventListener('click', () => {
  startPuzzle();
  input.focus();
});
generate.addEventListener('click', () => {
  const previous = steps ? [steps[0], target] : [];
  const next = generatePuzzle(dictionary, computerWords, Number(length.value), Number(difficulty.value), previous, puzzles);
  if (!next) {
    message.textContent = 'No new puzzle found. Try again or choose another length or difficulty.';
    return;
  }
  playExtraPuzzle('generated', next);
  message.textContent = `New puzzle. The shortest solution is ${difficulty.value} moves.`;
});
get('form').addEventListener('submit', event => {
  event.preventDefault();
  if (play.disabled) return;
  const next = input.value.trim().toLowerCase();
  if (!isLadderStep(steps.at(-1), next)) {
    message.textContent = 'Change exactly one letter and keep the other letters in place.';
    return;
  }
  if (!dictionary.has(next)) {
    message.textContent = 'That word is unavailable in the dictionary.';
    return;
  }
  steps.push(next);
  input.value = '';
  render(true);
  message.textContent = next === target ? `You reached ${target.toUpperCase()}!` : `${next.toUpperCase()} accepted.`;
  if (next !== target) input.focus();
});

async function initialize() {
  const [response, library] = await Promise.all([fetch('./dictionary.txt'), loadEdits()]);
  if (!response.ok) throw new Error('Dictionary unavailable');
  dictionary = buildLadderDictionary(await response.text(), library);
  puzzles = candidates.filter(([start, end]) => hasLadder(start, end, dictionary));
  length.disabled = difficulty.disabled = generate.disabled = false;
  customStart.disabled = customTarget.disabled = customCheck.disabled = false;
  if (!puzzles.length) {
    puzzle.replaceChildren(new Option('No puzzles available'));
    message.textContent = 'No preset puzzles available. Try New Puzzle.';
    return;
  }
  puzzle.replaceChildren(...puzzles.map(([start, end], index) =>
    new Option(`${start.toUpperCase()} → ${end.toUpperCase()}`, index)));
  puzzle.disabled = reset.disabled = false;
  startPuzzle();
}

initialize().catch(() => {
  puzzle.replaceChildren(new Option('Dictionary unavailable'));
  message.textContent = 'Could not load the dictionary. Reload to try again.';
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
