/**
 * Gives the rank of a name for the words of a search. A lower rank is a
 * better match:
 *
 * - 0: the name is one of the words.
 * - 1: the name starts with a word.
 * - 2: the name contains a word.
 * - 3: the name does not contain a word. The row matched in another column.
 *
 * The comparison ignores case.
 */
export function searchRank(name: string, words: Array<string>): number {
  const lowerName = name.toLowerCase();
  let rank = 3;
  for (const word of words) {
    const lowerWord = word.toLowerCase();
    if (lowerWord === "") continue;
    if (lowerName === lowerWord) return 0;
    if (lowerName.startsWith(lowerWord)) rank = Math.min(rank, 1);
    else if (lowerName.includes(lowerWord)) rank = Math.min(rank, 2);
  }
  return rank;
}
