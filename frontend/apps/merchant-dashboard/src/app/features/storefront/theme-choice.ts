/** "1 sklep", "3 sklepy", "12 sklepów". */
export function storesLabel(n: number): string {
  const word = n === 1 ? 'sklep' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'sklepy' : 'sklepów';
  return `${n} ${word}`;
}
