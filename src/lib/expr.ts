/** Bezpieczny kalkulator wyrażeń dla pól liczbowych: + - * / ( ) i liczby dziesiętne. */
export function evalExpr(src: string): number {
  const s = src.replace(/,/g, '.').replace(/\s+/g, '');
  let i = 0;
  const num = (): number => {
    if (s[i] === '(') {
      i++;
      const v = sum();
      if (s[i++] !== ')') throw new Error('brak )');
      return v;
    }
    if (s[i] === '-') return i++, -num();
    if (s[i] === '+') return i++, num();
    const m = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(s.slice(i));
    if (!m) throw new Error('liczba');
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const prod = (): number => {
    let v = num();
    while (s[i] === '*' || s[i] === '/') v = s[i++] === '*' ? v * num() : v / num();
    return v;
  };
  const sum = (): number => {
    let v = prod();
    while (s[i] === '+' || s[i] === '-') v = s[i++] === '+' ? v + prod() : v - prod();
    return v;
  };
  const v = sum();
  if (i !== s.length) throw new Error('nieoczekiwany znak');
  return v;
}
