'use strict';
const space = $('#space');
let angle = -.53, tilt = .41, drag;
function lattice(){
  const width = space.clientWidth;
  if (!width) return;
  const dpr = Math.min(devicePixelRatio,2);
  space.width=space.height=width*dpr;
  const ctx=space.getContext('2d');
  ctx.scale(dpr,dpr);
  const t=Number($('#shear').value)/100;
  $('#pct').textContent=Math.round(100*t)+'%';
  const project=(x,y,z)=>{
    const a=x*Math.cos(angle)-y*Math.sin(angle);
    const b=x*Math.sin(angle)+y*Math.cos(angle);
    return [width*(.5+.072*a),width*(.5+.072*(b*Math.sin(tilt)-z*Math.cos(tilt))),
      b*Math.cos(tilt)+z*Math.sin(tilt)];
  };
  const dots=[], line=[];
  for(let b=0;b<9;b++) for(let r=0;r<9;r++) for(let g=0;g<9;g++){
    // A nine-position analogue of the 64-slot roll. Fade at the seam.
    const slide=v=>((v+t*(4-b)+9.5)%9)-4.5;
    const u=slide(r), v=slide(g), grey=r===b && g===b;
    const [x,y,d]=project(u,v,b-4);
    if(grey) line.push([x,y]);
    dots.push({x,y,d,grey,opacity:Math.min(1,(4.5-Math.max(Math.abs(u),Math.abs(v)))*2),
      fill:'rgb('+[r,g,b].map(n=>Math.round(40+26*n)).join(',')+')'});
  }
  ctx.strokeStyle='#fff';
  ctx.lineWidth=2;
  ctx.beginPath();
  line.forEach(([x,y])=>ctx.lineTo(x,y));
  ctx.stroke();
  dots.sort((a,b)=>a.grey-b.grey || a.d-b.d);
  for(const p of dots){
    ctx.globalAlpha=p.grey?1:p.opacity*(.58+.035*p.d);
    ctx.fillStyle=p.fill;
    ctx.beginPath();
    ctx.arc(p.x,p.y,width*(p.grey?.014:.006),0,Math.PI*2);
    ctx.fill();
    if(p.grey) ctx.stroke();
  }
}
space.onpointerdown=e=>{space.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]};
space.onpointermove=e=>{
  if(!drag) return;
  angle+=(e.clientX-drag[0])*.01;
  tilt=Math.max(-1.4,Math.min(1.4,tilt+(e.clientY-drag[1])*.01));
  drag=[e.clientX,e.clientY];
  lattice();
};
space.onlostpointercapture=()=>drag=null;
$('#shear').oninput=()=>{cancelAnimationFrame(rollFrame);lattice()};
$('#roll').onclick=()=>{
  cancelAnimationFrame(rollFrame);
  const from=Number($('#shear').value), target=from===100?0:100, start=performance.now();
  function move(now){
    const p=reduce.matches?1:Math.min(1,(now-start)/2100);
    $('#shear').value=from+(target-from)*p*p*(3-2*p);
    lattice();
    if(p<1) rollFrame=requestAnimationFrame(move);
  }
  rollFrame=requestAnimationFrame(move);
};
function show(){
  const tab=['#cube','#notes'].includes(location.hash)?location.hash:'#bits';
  stop();
  cancelAnimationFrame(rollFrame);
  document.querySelectorAll('main section').forEach(s=>s.hidden='#'+s.id!==tab);
  document.querySelectorAll('nav a').forEach(a=>{
    if(a.hash===tab) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
  if(tab==='#cube') lattice();
  window.scrollTo(0,0);
}
window.addEventListener('resize',lattice);
window.addEventListener('hashchange',show);
show();
