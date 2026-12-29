export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
// Weights keep every eligible word possible while increasingly preferring
// familiar words at beginner levels, and harder endings at advanced levels.
export function chooseBotWord({ choices, dictionary, used, preferred, wordLevels, level, random = Math.random }) {
  if (!choices.length) return null;
  const rank = LEVELS.indexOf(level);
  const difficulty = rank < 0 ? 0 : rank / 5;
  const counts = new Map();
  for (const word of dictionary) if (!used.has(word)) counts.set(word[0], (counts.get(word[0]) || 0) + 1);
  const weights = choices.map(word => {
    const options = Math.max(0, (counts.get(word.at(-1)) || 0) - (word[0] === word.at(-1) ? 1 : 0));
    const rarity = Math.min(4, Math.log10((dictionary.size + 1) / (options + 1)));
    const wordRank = wordLevels.get(word);
    const levelScore = rank > 0 && wordRank !== undefined ? wordRank : 0;
    const familiarity = preferred.has(word) ? (1 - difficulty) * 2 : 0;
    return Math.exp(familiarity + difficulty * 1.1 * rarity + 1.65 * levelScore);
  });
  let point = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let i = 0; i < choices.length; i++) { point -= weights[i]; if (point < 0) return choices[i]; }
  return choices.at(-1);
}
