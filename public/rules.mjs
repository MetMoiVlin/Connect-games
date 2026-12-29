export function createGame(mode = 'solo', starter = null) {
  const chain = starter ? [{ word: starter, by: 'Starter' }] : [];
  return { mode, player: 0, finished: false, chain, used: new Set(starter ? [starter] : []) };
}
export function playWord(game, value, dictionary) {
  if (game.finished) return { error: 'Start a new game to play again.' };
  const word = value.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!/^[a-z]+(?:[ -][a-z]+)*$/.test(word)) return { error: 'Use English letters, spaces or hyphens.' };
  const previous = game.chain.at(-1);
  if (previous && word[0] !== previous.word.at(-1)) {
    return { error: `Your word must start with ${previous.word.at(-1).toUpperCase()}.` };
  }
  if (game.used.has(word)) return { error: 'That word is already in this chain.' };
  if (!dictionary.has(word)) return { error: 'This word is not in the downloaded library for the selected filters.' };
  const by = game.mode === 'local' ? `Player ${game.player + 1}` : game.player ? 'Computer' : 'You';
  return { game: { ...game, player: 1 - game.player, chain: [...game.chain, { word, by }], used: new Set([...game.used, word]) } };
}
