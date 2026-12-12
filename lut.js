// MIT · Glenn Wilton · CommonJS or a plain script, no build required.
const DynamicLUT = (() => {
  'use strict';
  // 64 virtual slots of four codes each. The right guard sample is at 256.
  function compile(spans, stride = 1) {
    if (!Number.isSafeInteger(stride) || stride < 1 || spans.length * stride >= 2 ** 29)
      throw new RangeError('Invalid stride or offset exceeds 29 bits');
    const table = new Uint32Array(64);
    const points = [0];
    let slot = 0;
    for (const [i, span] of spans.entries()) {
      if (![1, 2, 4, 8].includes(span) || slot % span)
        throw new RangeError('Each span must start on a multiple of its width (1, 2, 4 or 8)');
      // span - 1 is already the unary field 000, 001, 011 or 111.
      table.fill((i * stride << 3) | (span - 1), slot, slot + span);
      slot += span;
      points.push(slot * 4);
    }
    if (slot !== 64) throw new RangeError('Spans must cover 64 slots');
    return {table, stride, points, spans: [...spans]};
  }

  // Hot path. Caller supplies a byte (0..255). No per-sample search or divide.
  function locate(axis, x) {
    const packed = axis.table[x >>> 2];
    const low = packed >>> 3;
    const tag = packed & 7;
    const mask = (tag << 2) | 3;
    const shift = Math.clz32(mask) - 24; // 8 minus the mask width
    const weight = (x & mask) << shift;
    return {low, high: low + axis.stride, weight};
  }

  function trace(axis, x) {
    if (!Number.isInteger(x) || x < 0 || x > 255) throw new RangeError('Expected an input byte');
    const slot = x >>> 2, packed = axis.table[slot], tag = packed & 7;
    const width = (tag + 1) << 2, remainder = x & (width - 1);
    return {...locate(axis, x), x, slot, packed, tag, width, remainder,
      start: x - remainder, end: x - remainder + width, bits: Math.log2(width)};
  }

  function mix(a, b, w) {
    return a + (((b - a) * w + 128) >> 8);
  }

  // Four corners along the path from 000 to 111. Sort each weight
  // together with its axis stride so all six tetrahedra use one formula.
  function tetra(axes, values, pixel, channels = 3) {
    const [r, g, b] = axes.map((axis, i) => locate(axis, pixel[i]));
    const base = r.low + g.low + b.low;
    let u = r.weight, v = g.weight, w = b.weight;
    let i = axes[0].stride, j = axes[1].stride, k = axes[2].stride;
    if (u < v) { [u,v] = [v,u]; [i,j] = [j,i]; }
    if (v < w) { [v,w] = [w,v]; [j,k] = [k,j]; }
    if (u < v) { [u,v] = [v,u]; [i,j] = [j,i]; }
    return Array.from({length: channels}, (_, c) => {
      const p = base + c;
      return ((256-u)*values[p] + (u-v)*values[p+i] +
        (v-w)*values[p+i+j] + w*values[p+i+j+k]) / 256;
    });
  }

  function cube(maps, sample, channels = 3) {
    const nz = maps[2].length + 1, ny = maps[1].length + 1;
    const strides = [ny*nz*channels, nz*channels, channels];
    const axes = maps.map((spans, i) => compile(spans, strides[i]));
    const values = new Float64Array((maps[0].length + 1)*strides[0]);
    let p = 0;
    for (const x of axes[0].points) for (const y of axes[1].points)
      for (const z of axes[2].points) {
        const row = sample(x, y, z);
        if (row.length !== channels) throw new RangeError('Wrong sample length');
        values.set(row, p);
        p += channels;
      }
    return pixel => tetra(axes, values, pixel, channels);
  }
  return {compile, locate, trace, mix, cube, tetra};
})();
if (typeof module !== 'undefined') module.exports = DynamicLUT;
