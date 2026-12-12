'use strict';
// One byte per slot if we only need sample indices. 64 intervals means
// at most 64 LOWER indices. The upper guard index 64 is never stored.
function compact(axis) {
  return Uint8Array.from(axis.table, word => {
    const index = (word >>> 3) / axis.stride;
    const exponent = Math.log2((word & 7) + 1);
    return (index << 2) | exponent;
  });
}

function locate8(table, x) {
  const entry = table[x >>> 2];
  const low = entry >>> 2, s = entry & 3;
  return {low, high: low + 1, weight: (x & ((4 << s) - 1)) << (6 - s)};
}
if (typeof module !== 'undefined') module.exports = {compact, locate8};
