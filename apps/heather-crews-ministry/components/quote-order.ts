/** The order a rotation shows `count` items in: each once, shuffled. When
 * `notFirst` is given, that item does not come first, so a new round never
 * repeats the item the last round ended on. */
export function shuffledOrder(
  count: number,
  random: () => number = Math.random,
  notFirst?: number,
): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  for (let index = count - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [order[index], order[other]] = [order[other]!, order[index]!];
  }
  if (count > 1 && order[0] === notFirst) {
    [order[0], order[1]] = [order[1]!, order[0]!];
  }
  return order;
}
