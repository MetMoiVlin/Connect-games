export function buildLadderDictionary(words, { entries, settings }) {
  const isWord = word => /^[a-z]{2,}$/.test(word);
  const dictionary = new Set(words.toLowerCase().split(/\s+/).filter(isWord));
  for (const { word } of entries) {
    if (isWord(word)) dictionary.add(word);
  }
  for (const { word, allowed } of settings) {
    if (!isWord(word)) continue;
    if (allowed) dictionary.add(word);
    else dictionary.delete(word);
  }
  return dictionary;
}

export function isLadderStep(from, to) {
  if (from.length !== to.length) return false;
  let differences = 0;
  for (let index = 0; index < from.length; index++) {
    if (from[index] !== to[index]) differences++;
  }
  return differences === 1;
}

export function hasLadder(start, target, dictionary) {
  if (!dictionary.has(start) || !dictionary.has(target) || start.length !== target.length) return false;
  for (const [word] of reachableWords(start, dictionary)) {
    if (word === target) return true;
  }
  return false;
}

export function findLadder(start, target, dictionary) {
  if (!dictionary.has(start) || !dictionary.has(target) || start.length !== target.length) return null;
  const parents = new Map();
  for (const [word, , parent] of reachableWords(start, dictionary)) {
    parents.set(word, parent);
    if (word !== target) continue;
    const path = [];
    for (let step = target; step !== undefined; step = parents.get(step)) path.push(step);
    return path.reverse();
  }
  return null;
}

export function generatePuzzle(dictionary, familiarWords, length, moves, previous = [], presets = []) {
  const starts = [...new Set(familiarWords)].filter(word => word.length === length && dictionary.has(word));
  const targets = new Set(starts);
  for (let attempt = 0; attempt < 16 && starts.length; attempt++) {
    const index = Math.floor(Math.random() * starts.length);
    const [start] = starts.splice(index, 1);
    const choices = [];
    for (const [word, distance] of reachableWords(start, dictionary, moves)) {
      if (distance !== moves || !targets.has(word)) continue;
      if (previous.includes(start) && previous.includes(word)) continue;
      choices.push(word);
    }
    if (choices.length) return [start, choices[Math.floor(Math.random() * choices.length)]];
  }
  for (const [start, target] of presets) {
    if (start.length !== length || !dictionary.has(start) || (previous.includes(start) && previous.includes(target))) continue;
    for (const [word, distance] of reachableWords(start, dictionary, moves)) {
      if (word !== target) continue;
      if (distance === moves) return [start, target];
      break;
    }
  }
  return null;
}

function* reachableWords(start, dictionary, maxMoves = Infinity) {
  const visited = new Set([start]);
  const queue = [[start, 0]];
  for (const [word, distance, parent] of queue) {
    yield [word, distance, parent];
    if (distance === maxMoves) continue;
    for (let index = 0; index < word.length; index++) {
      const prefix = word.slice(0, index);
      const suffix = word.slice(index + 1);
      for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
        const next = prefix + letter + suffix;
        if (visited.has(next) || !dictionary.has(next)) continue;
        visited.add(next);
        queue.push([next, distance + 1, word]);
      }
    }
  }
}
