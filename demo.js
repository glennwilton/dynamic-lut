'use strict';
const $ = s => document.querySelector(s);
const {compile, trace, mix} = DynamicLUT;
const mint = '#6ce6cc', amber = '#ffb572';
const bits = (n,k) => n.toString(2).padStart(k,'0');
const hex = c => '#' + c.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
const palette = [[19,39,96],[55,90,211],[24,193,213],[94,221,157],[247,226,102],[255,150,74],[243,76,122],[162,91,234],[64,53,151]];
function original(x){
  const i = Math.min(x >> 5,7);
  return palette[i].map((v,c)=>mix(v,palette[i+1][c],(x-i*32)*8));
}
let axis, shortTable, colours, frame, rollFrame, last = 0;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const byte = () => Number($('#x').value);
const current = () => trace(axis,byte());
function grid(){
  const value = $('#preset').value;
  axis = compile(value === 'dynamic' ? [8,8,4,4,2,2,1,1,1,1,2,2,4,4,4,8,8] : Array(64/+value).fill(+value));
  colours = axis.points.map(original);
  updateRail();
}
function updateRail(){
  shortTable=compact(axis);
  $('#spectrum').style.background = 'linear-gradient(90deg,' +
    axis.points.map((p,i)=>hex(colours[i])+' '+p/256*100+'%').join(',')+')';
  $('#marks').innerHTML = axis.points.slice(1,-1).map(x=>'<i style="left:'+x/256*100+'%"></i>').join('');
  $('#count').textContent = colours.length+' points';
  draw(true);
}
function partner(t){
  const span = axis.spans[t.low];
  // Aligned pairs always start at an even multiple of the child width.
  const other = t.low + (t.start & t.width ? -1 : 1);
  return span < 8 && axis.spans[other] === span ? Math.min(t.low,other) : -1;
}
function edit(split){
  stop();
  const t = current(), spans = [...axis.spans], size = spans[t.low];
  if (split && size>1){
    spans.splice(t.low,1,size/2,size/2);
    colours.splice(t.high,0,colours[t.low].map((a,i)=>mix(a,colours[t.high][i],128)));
  } else if (!split && partner(t)>=0) {
    const first = partner(t);
    spans.splice(first,2,size*2);
    colours.splice(first+1,1);
  } else return;
  axis = compile(spans);
  $('#preset').value='custom';
  updateRail();
}
function diagram(t,animate){
  const binary = bits(t.x,8);
  const label = (x,y,text,colour='#abb3c5',size=16) =>
    '<text x="'+x+'" y="'+y+'" fill="'+colour+'" font-size="'+size+'">'+text+'</text>';
  const tile = (x,y,v,c,w) => '<rect x="'+(x-w/2)+'" y="'+(y-w/2)+'" width="'+w+'" height="'+w+
    '" rx="7" fill="#1b202a" stroke="'+c+'"/><rect x="'+(x-w/2)+'" y="'+(y-w/2)+'" width="'+w+'" height="'+w+
    '" rx="7" fill="'+c+'" opacity=".09"/>'+label(x,y+w*.18,v,c,w*.54);
  let wires='', top='', bottom='', drops='';
  for (let i=0;i<8;i++){
    const x=90+60*i;
    const shared=i<6 && i>=8-t.bits;
    top+=tile(x,43,binary[i],i<6?mint:amber,46);
    if(shared) top+='<rect x="'+(x-13)+'" y="60" width="26" height="4" rx="2" fill="'+amber+'"/>';
    function route(to,c,delay){
      const path='M'+x+' 67 C'+x+' 140 '+to+' 118 '+to+' 190';
      wires+='<path d="'+path+'" fill="none" stroke="'+c+'" stroke-opacity=".43" stroke-width="2"/>';
      bottom+=tile(to,207,binary[i],c,34);
      if(animate && !reduce.matches) {
        drops+='<g opacity="0">'+tile(0,0,binary[i],c,26)+
          '<animateMotion path="'+path+'" begin="'+delay+'s" dur=".55s"/>'+
          '<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.08;.93;1" begin="'+delay+'s" dur=".55s"/></g>';
      }
    }
    if(i<6) route(55+40*i,mint,i*.045);
    if(i>=8-t.bits) route(448+(i-(7-(t.bits-1)/2))*40,amber,.32+(7-i)*.04);
  }
  const svg = $('#diagram');
  svg.innerHTML=wires+top+bottom+label(155,254,'SLOT  '+t.slot+' → '+t.packed,mint,19)+
    label(448,254,'FRACTION  '+t.remainder+' / '+t.width,amber,19)+
    label(155,279,'top six bits')+label(448,279,'bottom '+t.bits+' bits')+drops;
  if (animate && svg.setCurrentTime) svg.setCurrentTime(0);
}
function paint(el,rgb){
  el.style.background=hex(rgb);
  el.style.color=rgb.reduce((s,v,i)=>s+v*[.299,.587,.114][i],0)>147?'#11151b':'#fff';
}
function draw(animate=false){
  const t=current(), small=$('#packing').value==='8';
  if(small) Object.assign(t, locate8(shortTable,t.x), {packed:shortTable[t.slot]});
  const a=colours[t.low], b=colours[t.high], w=t.weight;
  const result=a.map((v,i)=>mix(v,b[i],w));
  $('#decimal').textContent=t.x;
  const tag=small?t.bits-2:t.tag, field=small?2:3;
  $('#bracket').style.left=t.start/256*100+'%';
  $('#bracket').style.width=t.width/256*100+'%';
  $('#split').disabled=t.width===4;
  $('#merge').disabled=partner(t)<0;
  diagram(t,animate);
  $('#address').textContent=t.x+' >>> 2 = '+t.slot;
  $('#offset').textContent=t.packed+' >>> '+field+' = '+t.low;
  $('#mask').textContent=t.x+' & '+(t.width-1)+' = '+t.remainder;
  $('#weight').textContent=t.remainder+' << '+(8-t.bits)+' = '+w;
  $('#packedLabel').textContent='Table['+t.slot+'] = '+t.packed+' · '+(small?'64':'256')+' bytes per axis';
  $('#word').innerHTML=bits(t.low,small?6:29)+'<span class="b">'+bits(tag,field)+'</span>';
  $('#explain').textContent='The top '+(small?6:29)+' bits select sample '+t.low+'. '+
    (small?'The last two bits store '+tag+'. (4 << '+tag+') − 1 gives ': 'Append 11 to '+bits(tag,3)+' to get ')+
    'mask '+bits(t.width-1,5)+'. The low '+t.bits+
    ' input bits give the distance from '+t.start+'. '+(t.bits>2?(t.bits-2)+(t.bits===3?' bit feeds':' bits feed')+' both paths.':'No shared bits here.');
  for(const [id,index,pos] of [['left',t.low,t.start],['right',t.high,t.end]]){
    const el=$('#'+id), colour=colours[index];
    paint(el,colour);
    el.querySelector('input').value=hex(colour);
    el.querySelector('span').innerHTML='S'+index+' · x='+pos+'<br>'+hex(colour);
  }
  const percent=v=>Number((v*100/256).toFixed(2))+'%';
  $('#ratio').innerHTML='<span class="a">A · '+percent(256-w)+'</span><span class="b">B · '+percent(w)+'</span>';
  $('.meter div').style.width=(256-w)/256*100+'%';
  paint($('#result'),result);
  $('#result strong').textContent=hex(result);
  $('#result span').textContent='rgb('+result.join(', ')+')';
  $('#scale').innerHTML=bits(w,8).split('').map((v,i)=>
    '<span class="'+(i<t.bits?'b':'zero')+'">'+v+'</span>').join('');
  if(animate && !reduce.matches) $('#scale').getAnimations({subtree:true}).forEach(a=>{a.currentTime=0; a.play()});
  const c=$('#channel').selectedIndex;
  $('#math').textContent=a[c]+' + (('+ (b[c]-a[c])+' × '+w+' + 128) >> 8) = '+result[c];
  $('#division').textContent=t.remainder+' / '+t.width+' = '+w+' / 256. Add 128 for rounding, then shift right 8 bits to divide by 256.';
}
function stop(){
  cancelAnimationFrame(frame);
  frame=null;
  $('#play').textContent='▶  Play';
}
$('#play').onclick=()=>{
  if(frame) return stop();
  $('#play').textContent='Ⅱ  Pause';
  const tick=now=>{
    if(now-last>850){
      $('#x').value=(byte()+7)%256;
      draw(true);
      last=now;
    }
    frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
};
$('#replay').onclick=()=>{stop();draw(true)};
$('#x').oninput=()=>{stop();draw(true)};
$('#preset').onchange=()=>{stop();grid()};
$('#split').onclick=()=>edit(true);
$('#merge').onclick=()=>edit(false);
$('#channel').onchange=()=>draw();
$('#packing').onchange=()=>{stop();draw(true)};
for(const [id,key] of [['left','low'],['right','high']]){
  const input=$('#'+id+' input');
  input.onclick=stop;
  input.oninput=()=>{
    colours[current()[key]]=input.value.slice(1).match(/../g).map(v=>parseInt(v,16));
    updateRail();
  };
}
grid();

// Back from the walkthrough can restore native controls after scripts run.
// Keep the diagram and edited grid in step with those controls.
function saveView(){
  history.replaceState({spans:axis.spans,colours,x:byte(),grid:$('#preset').value,
    packing:$('#packing').value,channel:$('#channel').selectedIndex},'');
}
document.querySelectorAll('a[href="walkthrough.html"]').forEach(a=>a.addEventListener('click',saveView));
window.addEventListener('pageshow',()=>{
  const state=history.state;
  if(!state?.spans) return;
  requestAnimationFrame(()=>{
    axis=compile(state.spans);
    colours=state.colours;
    $('#x').value=state.x;
    $('#preset').value=state.grid;
    $('#packing').value=state.packing;
    $('#channel').selectedIndex=state.channel;
    updateRail();
  });
});
