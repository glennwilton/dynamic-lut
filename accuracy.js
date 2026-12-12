'use strict';
// Optional experiment. Supply a local jsColorEngine checkout with its test
// profile. No ICC files are distributed with this project.
const path = require('node:path');
if (!process.argv[2]) throw Error('Usage: node accuracy.js ../jsColorEngine');
const root=path.resolve(process.argv[2]);
const {Profile, Transform, eIntent, version}=require(root);
const profile=new Profile('file:'+path.join(root,'__tests__','GRACoL2006_Coated1v2.icc'));
if(!profile.loaded) throw Error('Missing GRACoL fixture');
const t=new Transform({dataFormat:'device',buildLut:false});
t.create('*sRGB',profile,eIntent.relative);
const convert=rgb=>t.transformArray(rgb,false,false,false,rgb.length/3,'float64');

// Isolate placement from packed addressing. Measure byte x at x/255,
// including white. Precompute fractional coordinates in float64.
function build(name, positions){
  const n=positions.length;
  const rgb=new Float64Array(n**3*3);
  let p=0;
  for(const x of positions)for(const y of positions)for(const z of positions){
    rgb[p++]=x; rgb[p++]=y; rgb[p++]=z;
  }
  const values=convert(rgb);
  const base=[], frac=[];
  for(let x=0;x<256;x++){
    let i=0;
    while(i<n-2 && positions[i+1]<=x/255) i++;
    base.push(i);
    frac.push((x/255-positions[i])/(positions[i+1]-positions[i]));
  }
  return {name,n,values,base,frac,total:0,worst:0};
}
const uniform=n=>Array.from({length:n},(_,i)=>i/(n-1));
const denser=[...uniform(17),1/32,3/32,5/32].sort((a,b)=>a-b);
const grids=[build('uniform 17',uniform(17)), build('uniform 20',uniform(20)),
  build('fine low',denser),build('fine high',denser.map(x=>1-x).reverse()),
  build('uniform 33',uniform(33))];
const plane=new Float64Array(65536*3);
for(let r=0;r<256;r++)for(let g=0;g<256;g++){
  const p=3*(r*256+g);
  plane[p]=r/255; plane[p+1]=g/255;
}
for(let b=0;b<256;b++){
  for(let p=2;p<plane.length;p+=3) plane[p]=b/255;
  const target=convert(plane);
  for(const grid of grids){
    const {base,frac,n,values}=grid;
    let p=0;
    for(let r=0;r<256;r++)for(let g=0;g<256;g++){
      let origin=4*((base[r]*n+base[g])*n+base[b]);
      let u=frac[r],v=frac[g],w=frac[b],i=n*n*4,j=n*4,k=4;
      if(u<v){ [u,v]=[v,u]; [i,j]=[j,i]; }
      if(v<w){ [v,w]=[w,v]; [j,k]=[k,j]; }
      if(u<v){ [u,v]=[v,u]; [i,j]=[j,i]; }
      let error=0;
      for(let c=origin;c<origin+4;c++){
        const value=(1-u)*values[c]+(u-v)*values[c+i]+(v-w)*values[c+i+j]+w*values[c+i+j+k];
        error=Math.max(error,Math.abs(value-target[p++])*255);
      }
      grid.total+=error;
      grid.worst=Math.max(error,grid.worst);
    }
  }
}
console.log('jsColorEngine',version,'sRGB to GRACoL, relative, all 256^3 colours');
console.table(grids.map(g=>({grid:g.name,samples:g.n**3,mean:(g.total/256**3).toFixed(3),max:g.worst.toFixed(1)})));
