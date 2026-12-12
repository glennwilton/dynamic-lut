'use strict';
const assert = require('node:assert/strict');
const {compile, locate, cube, mix} = require('./lut');
const {compact, locate8} = require('./compact');
const fs = require('node:fs');
const wasm = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(__dirname + '/lookup.wasm'))).exports;

const maps = [1,2,4,8].map(s => Array(64/s).fill(s));
let seed = 3;
function split(width) {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return width === 1 || seed >>> 30 === 0 ? [width] : [...split(width/2),...split(width/2)];
}
for (let n=0;n<100;n++) maps.push(Array.from({length:8},()=>split(8)).flat());
for (const spans of maps) {
  const stride = 4097;
  const axis = compile(spans, stride), bytes = compact(axis);
  const view = new DataView(wasm.memory.buffer);
  axis.table.forEach((value,i)=>view.setUint32(i*4,value,true));
  for (let x=0;x<256;x++){
    const i = axis.points.findIndex(p=>p>x)-1;
    const w = (x-axis.points[i])*256/(axis.points[i+1]-axis.points[i]);
    assert.deepEqual(locate(axis,x),{low:i*stride, high:(i+1)*stride, weight:w});
    assert.deepEqual(wasm.locate(x),[i*stride,w]);
    assert.deepEqual(locate8(bytes,x),{low:i, high:i+1, weight:w});
    assert.equal(mix(222,13,w),Math.round(222+(13-222)*w/256));
  }
  new Uint8Array(wasm.memory.buffer).set(bytes);
  for (let x=0;x<256;x++){
    const {low,weight} = locate8(bytes,x);
    assert.deepEqual(wasm.locate8(x),[low,weight]);
  }
}
assert.throws(()=>compile([1,2,1,...Array(15).fill(4)]),/multiple/);
assert.throws(()=>compile([8]),/64/);
assert.throws(()=>compile(maps[0],2**24),/stride/);

// Unequal fractions are essential. Symmetric triples can hide a swapped edge.
const identity = cube([maps[2],maps[2],maps[2]], (x,y,z)=>[x,y,z]);
for(const pixel of [[14,6,2],[14,2,6],[6,2,14],[6,14,2],[2,14,6],[2,6,14]])
  assert.deepEqual(identity(pixel), pixel);

const sample=(x,y,z)=>[x,y,z,3*x-7*y+z+19];
const affine = cube(maps.slice(4,7),sample,4);
for(let x=0;x<256;x++)for(let y=0;y<256;y++){
  const p=[x,y,(17*x+3*y)&255];
  assert.deepEqual(affine(p),sample(...p));
}
console.log('Passed all 256 byte codes on', maps.length, 'grids in JS and WASM, plus 3D checks.');
