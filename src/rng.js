// Детерминированные генераторы случайных чисел (mulberry32).
// Отдельные потоки для текстур и для геометрии: экспорт сцены в Node (без canvas)
// должен получить ровно ту же геометрию, что и браузер, — от этого зависит запечённый свет.
function make(seed) {
  let s = seed;
  return () => {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export const rnd = make(7);      // геометрия
export const rndT = make(1007);  // процедурные текстуры
export const pick = (a, r = rnd) => a[Math.floor(r() * a.length)];
