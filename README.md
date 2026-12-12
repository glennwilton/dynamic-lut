# Dynamic LUT · The optimisation I didn’t ship

**[Play with the bits](https://glennwilton.github.io/dynamic-lut/) · [Roll the colour cube](https://glennwilton.github.io/dynamic-lut/#cube) · [Read the decoder](lut.js)**

I used to program a Z80. I still catch myself counting bits. How many do I need for this address? What could I do with the ones left over?

While building [jsColorEngine](https://github.com/glennwilton/jsColorEngine), I wanted a finer grid in parts of a colour transform without paying for that resolution everywhere. I loved the way this solution came together. Then I measured it and kept the uniform kernel.

This is a standalone reconstruction of the experiment. You can open [index.html](index.html) directly. There are no dependencies, build steps or external assets for the demo.

[Walk through input 173 step by step](https://glennwilton.github.io/dynamic-lut/walkthrough.html) or open `walkthrough.html` offline.

## Try this first

Leave the slider at **173**. The white bracket covers 160 to 176. Watch the two underlined bits drop into **both** paths. Click **Split** and see one bit leave the fraction. Click **Merge** to restore it. Change the packing selector to compare the two representations. Click either swatch to change a sample.

With the dynamic preset, the calculation starts here.

```text
input                  1 0 1 0 1 1 0 1     173
virtual slot           1 0 1 0 1 1          43
remainder                      1 1 0 1      13
weight                         1 1 0 1 0 0 0 0   208
```

If I only kept the bottom two bits, I’d know where I was inside one tiny slot. I’d have lost which of four slots I was in. The trick is to read those two bits **again**, this time as part of the fraction.

## Start with 65 points and take some away

Split the byte domain into 64 virtual slots, each four codes wide. Merge aligned groups of 1, 2, 4 or 8 slots. Put the same packed word in every slot in a group. At runtime a single array read finds the physical interval, regardless of how many neighbours were merged.

| Slots | Width in codes | Field | Mask | Shift to /256 |
|---:|---:|:---:|:---:|---:|
| 1 | 4 | 000 | 00011 | 6 |
| 2 | 8 | 001 | 00111 | 5 |
| 4 | 16 | 011 | 01111 | 4 |
| 8 | 32 | 111 | 11111 | 3 |

The 32-bit version uses the upper 29 bits for a pre-scaled offset in array elements. The next sample is one stride away. The field below it is just `span - 1`.

```js
const word = table[x >>> 2];
const lower = word >>> 3, upper = lower + stride;
const mask = ((word & 7) << 2) | 3;
const weight = (x & mask) << (Math.clz32(mask) - 24);
```

At 173, table[43] contains 107. Shift right three places and you get sample 13. The field 011 becomes 01111. That mask retains 13, the distance from 160. Four left shifts give 208. We have expressed 13/16 exactly as 208/256.

Why subtract 24? A mask with four ones has 28 leading zeros in 32 bits. We want 8 − 4. Equivalently, in [WebAssembly](lookup.wat), use `6 - popcnt(word & 7)`. Both forms avoid a search, general division and data-dependent control flow in the decoder. This says nothing about a fixed number of CPU cycles. The 3D reference still compares weights to choose a tetrahedron.

For each 8-bit channel the same denominator lets us round once.

```js
const output = a + (((b - a) * weight + 128) >> 8);
```

### Two caveats worth a pencil and paper

* **Alignment matters.** A width of 16 starting at 4 fails at x = 5. Masking yields 5 when the distance is 1. The compiler rejects it. Repeatedly splitting aligned intervals in half always works.
* **256 is a guard sample.** The input is a byte in [0, 256). The last code is 255. If an application requires 255 to hit the exact final sample, it needs an endpoint convention of its own. The colour strip demonstrates integer channel interpolation in encoded RGB.

## Can the table fit in 64 bytes?

There are 65 possible points but only 64 possible *lower* indices. Six bits hold the index and two hold the exponent. The [compact variant](compact.js) trades the pre-scaled offset for a sample index.

```js
const entry = table[x >>> 2];
const lower = entry >>> 2, s = entry & 3;
const weight = (x & ((4 << s) - 1)) << (6 - s);
```

That’s 64 bytes per axis instead of 256, excluding the samples themselves. In 3D the stored offsets in the wider format save stride multiplications. A 64-byte array can still straddle a cache-line boundary.

## Reproduce the experiments

Use Node 18 or newer. The checked-in WASM module is built from [lookup.wat](lookup.wat) with WABT’s `wat2wasm lookup.wat -o lookup.wasm`.

```sh
node test.js
node bench.js
# Optional, with a separate jsColorEngine v1.7.4 checkout and its test profile
node accuracy.js ../jsColorEngine
```

[Tests](test.js) exercise every byte on 104 layouts through both decoders in JS and WASM, plus unequal fractions in all six tetrahedra and a four-channel affine transform. An earlier experimental accuracy script mixed up two tetrahedral edge orders. Equally spaced test fractions hid that error. This version sorts each fraction with its stride.

### What did the lookup cost?

[One small JS benchmark](bench.js), Node 24.16.0 on a Ryzen 7 7700X. Median of 11 timed passes after five warmups, each with 1,048,576 shuffled bytes and one interpolated channel.

| Method | Time per pass |
|---|---:|
| Fixed uniform 17 points | 1.130 ms |
| Dynamic 18 points, compact | 2.223 ms |
| Dynamic 18 points, packed offsets | 2.277 ms |
| Same dynamic grid, binary search | 15.450 ms |

The three dynamic paths return identical samples. The uniform row is a cost reference with different sampling. These are 1D JS timings. They don’t measure the WASM kernel, hardware latency or full ICC throughput. Avoiding binary search worked. A uniform grid already avoided it and didn’t have to wait for the offset read.

### Where did the extra points help?

[Placement experiment](accuracy.js) using all 16,777,216 RGB byte triples, sRGB → GRACoL2006 Coated1 v2, relative colorimetric, jsColorEngine 1.7.4. For each pixel take the largest absolute CMYK channel difference from the float pipeline and multiply by 255. This measures device-code error, not perceptual ΔE. To isolate placement, this test uses floating coordinates x/255, including both endpoints, independently of the byte decoder.

| Grid per axis | Samples | Mean error | Worst error |
|---|---:|---:|---:|
| Uniform 17 | 4,913 | 0.973 | 28.4 |
| Uniform 20 | 8,000 | **0.754** | 29.5 |
| 17 + three low-end splits | 8,000 | 0.834 | **17.1** |
| 17 + three high-end splits | 8,000 | 0.856 | 28.4 |
| Uniform 33 | 35,937 | 0.320 | 16.9 |

With the same 8,000 samples, uniform won on average and low-end refinement won on the worst pixel. That’s the result I’d take away from this one profile pair. The uniform 20-point control has 19 intervals and cannot be encoded as a uniform grid by this decoder.

## The rolling cube

Greys run diagonally through RGB space. Slide the red and green axes of each blue plane by minus its height, then recentre. For six-bit slot indices, `(r - b + 32) & 63` and `(g - b + 32) & 63` put every grey at (32, 32, b). The [rotatable sketch](https://glennwilton.github.io/dynamic-lut/#cube) uses nine positions for clarity. Modular addressing creates a seam between unrelated colours. This idea is illustrated separately and is not used to interpolate pixels.

## Where could this earn its keep?

I wanted throughput. The brute-force uniform WASM path won in my colour engine. A different constraint might change the result. These are ideas for experiments, not hardware performance claims.

| Target | Try | Measure |
|---|---|---|
| Microcontroller | A sensor curve with a sharp knee, at equal flash use | Worst error, cycles per sample, code size |
| FPGA | Pipeline the address ROM and sample ROM, compare both tags | Initiation interval, clock frequency, memory blocks and logic |
| GPU | Compare with hardware-filtered uniform textures on ramps and noise | Throughput, cache behaviour and error |
| Audio DSP | Concentrate samples around a waveshaper’s transition | Spectral artefacts and peak error at equal memory |

**[Tell me what you found](https://github.com/glennwilton/dynamic-lut/issues/new)**. A sketch, earlier paper, slower result or useful application is welcome. If you measured it, please include the target, grid, input distribution and what you compared against.

## Related work

I came to this through colour management. Several parts have a long history.

* [EP0497466B1](https://patents.google.com/patent/EP0497466B1/en) describes a high-bit colour address and low-bit interpolation, with precision changing across iterations.
* [US20010033288A1, paragraphs 69–76](https://patents.google.com/patent/US20010033288A1/en) describes additional tables holding lattice distances or positions for colour interpolation.
* [Lee, Cheung, Luk and Villasenor, 2009](https://www.doc.ic.ac.uk/~wl/papers/09/tvlsi09dul.pdf) use hierarchical segmentation with power-of-two widths for hardware function evaluation.
* [Nonuniform segmentation with address remapping](https://doi.org/10.1109/TVLSI.2012.2202295) explores the trade-off between table size and decoding hardware.
* [US20170061926A1, Fig. 23](https://patents.google.com/patent/US20170061926A1/en) describes separate one-dimensional sampling tables addressing a multidimensional colour LUT.

The part I wanted to preserve is how an aligned interval’s repeated offset and three low bits fit together. Those bits extend the remainder mask and determine the normalising shift. This is an implementation note, with no claim of priority or patent clearance.

[MIT licence](LICENSE) · Glenn Wilton
