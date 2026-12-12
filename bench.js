'use strict';
// Compare one-channel lookup plus interpolation. Each timed loop has
// its own direct call site. Each input byte is equally represented.
const {compile, locate, mix} = require('./lut');
const {compact, locate8} = require('./compact');
const {performance} = require('node:perf_hooks');
const input = new Uint8Array(1<<20);
const axis = compile([8,8,4,4,2,2,1,1,1,1,2,2,4,4,4,8,8]);
const small = compact(axis);
const f = x => Math.round(255*Math.pow(x/256, 0.45));
const samples = Uint8Array.from(axis.points, f);
const regular = Uint8Array.from({length:17},(_,i)=>f(i*16));
let seed = 319;
for(let i=0;i<input.length;i++) input[i]=i&255;
for(let i=input.length-1;i>0;i--){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const j=Math.floor(seed/2**32*(i+1));
  [input[i],input[j]]=[input[j],input[i]];
}
function packed(){
  let sum=0;
  for(let n=0;n<input.length;n++){
    const {low,high,weight}=locate(axis,input[n]);
    sum+=mix(samples[low],samples[high],weight);
  }
  return sum;
}
function byte(){
  let sum=0;
  for(let n=0;n<input.length;n++){
    const {low,high,weight}=locate8(small,input[n]);
    sum+=mix(samples[low],samples[high],weight);
  }
  return sum;
}
function uniform(){
  let sum=0;
  for(let n=0;n<input.length;n++){
    const x=input[n], i=x>>>4;
    sum+=mix(regular[i],regular[i+1],(x&15)<<4);
  }
  return sum;
}
function search(){
  let sum=0;
  for(let n=0;n<input.length;n++){
    const x=input[n];
    let i=0,j=samples.length-1;
    while(j-i>1){
      const mid=(i+j)>>>1;
      if(axis.points[mid]<=x) i=mid;
      else j=mid;
    }
    const w=(x-axis.points[i])*256/(axis.points[j]-axis.points[i]);
    sum+=mix(samples[i],samples[j],w);
  }
  return sum;
}
const tests=[packed,byte,uniform,search];
const times=tests.map(()=>[]);
const truth=search();
for(let r=0;r<16;r++)for(let i=0;i<tests.length;i++){
  const k=(r+i)%tests.length;
  const start=performance.now(), result=tests[k](), end=performance.now();
  if(tests[k]!==uniform && result!==truth) throw Error('checksum mismatch');
  if(r>=5) times[k].push(end-start);
}
console.log(process.version,require('node:os').cpus()[0].model);
tests.forEach((fn,k)=>console.log(fn.name, times[k].sort((a,b)=>a-b)[5].toFixed(3),'ms',fn()));
