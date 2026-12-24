/* 美術層：低解析度的軟體 3D 街景、程式產生的材質與角色、圖示。
   所有圖像都在執行時由程式畫出，沒有使用任何外部素材。
   座標單位是公尺：x 向東、y 向北、z 向上。 */
'use strict';
window.createArt=({hash,rng,TYPES,FONT})=>{
const FOV=Math.PI*.4,CAMH=1.6,NEAR=.35,FAR=150;
const SKY_H=128,SKY_W=1024;
const FOG=[128,128,117];
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const mkCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const pack=(r,g,b)=>(255<<24|b<<16|g<<8|r)>>>0;
const rgb=(c,m=1)=>`rgb(${c.map(v=>clamp(Math.round(v*m),0,255)).join(',')})`;
const hex=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
// 降低飽和度，讓招牌與車身融入灰暗的色調
const mute=(c,sat=.55,m=.8)=>{const g=c[0]*.3+c[1]*.59+c[2]*.11;return c.map(v=>(g+(v-g)*sat)*m)};

/* ---------- noise ---------- */
function vnoise(x,y,wrapX){
  const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
  const a=wrapX?((xi%wrapX)+wrapX)%wrapX:xi,b=wrapX?(a+1)%wrapX:xi+1;
  return(hash(a,yi)*(1-u)+hash(b,yi)*u)*(1-v)+(hash(a,yi+1)*(1-u)+hash(b,yi+1)*u)*v;
}
const fbm=(x,y,w)=>vnoise(x,y,w)*.55+vnoise(x*2,y*2,w&&w*2)*.3+vnoise(x*4,y*4,w&&w*4)*.15;

/* ---------- textures ---------- */
function fromCanvas(c,ppm){
  const w=c.width,h=c.height,d=new Uint32Array(c.getContext('2d').getImageData(0,0,w,h).data.buffer.slice(0));
  const t={w,h,d,ppm,mips:null};t.mips=[t];
  let m=t;
  while(m.w>3&&m.h>3&&t.mips.length<5){
    const W=m.w>>1,H=m.h>>1,o=new Uint32Array(W*H);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      let r=0,g=0,b=0,n=0;
      for(const i of[y*2*m.w+x*2,y*2*m.w+x*2+1,(y*2+1)*m.w+x*2,(y*2+1)*m.w+x*2+1]){const p=m.d[i];if(p>>>24<128)continue;r+=p&255;g+=p>>8&255;b+=p>>16&255;n++}
      o[y*W+x]=n>1?pack(r/n,g/n,b/n):0;
    }
    m={w:W,h:H,d:o,ppm:m.ppm/2};t.mips.push(m);
  }
  return t;
}
// 畫好底圖後加上顆粒、污漬與底部髒痕
function tex(wm,hm,ppm,seed,draw,{grain=.1,grime=.35}={}){
  const w=Math.max(1,Math.round(wm*ppm)),h=Math.max(1,Math.round(hm*ppm)),c=mkCanvas(w,h),g=c.getContext('2d',{willReadFrequently:true});
  draw(g,w,h,rng(seed*7919+13));
  const im=g.getImageData(0,0,w,h),d=im.data;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4;if(!d[i+3])continue;
    d[i+3]=d[i+3]<128?0:255;
    const streak=vnoise(x*.35+seed,y*.03),blot=fbm(x*.06+seed*3,y*.08);
    const low=Math.pow(y/h,5)*.35;
    const m=(1-grain/2+hash(x+seed*31,y)*grain)*(1-grime*Math.max(0,streak*.5+blot*.7-.42)-low*grime*1.6);
    d[i]*=m;d[i+1]*=m*.995;d[i+2]*=m*.97;
  }
  g.putImageData(im,0,0);
  return fromCanvas(c,ppm);
}
const cache=new Map();
const memo=(k,f)=>{let v=cache.get(k);if(!v){v=f();cache.set(k,v)}return v};

function windowAt(g,x,y,w,h,r,frame='#8f8b80'){
  g.fillStyle=frame;g.fillRect(x-1,y-1,w+2,h+2);
  g.fillStyle='#1b1f20';g.fillRect(x,y,w,h);
  const k=r();
  if(k<.35){ // 釘上木板
    for(let i=0;i<3;i++){g.fillStyle=['#6d5b42','#7a674b','#5d4d38'][i];g.save();g.translate(x+w/2,y+h*(.2+i*.3));g.rotate((r()-.5)*.22);g.fillRect(-w/2-2,-1.5,w+4,3.6);g.fillStyle='#2b241a';g.fillRect(-w/2,0,1,1);g.fillRect(w/2-1,0,1,1);g.restore()}
  }else if(k<.65){ // 破窗
    g.fillStyle='#4b5555';g.beginPath();g.moveTo(x,y);g.lineTo(x+w*.7,y);g.lineTo(x+w*.4,y+h*.35);g.lineTo(x+w*.2,y+h*.3);g.lineTo(x,y+h*.8);g.fill();
    g.beginPath();g.moveTo(x+w,y+h);g.lineTo(x+w*.6,y+h);g.lineTo(x+w,y+h*.6);g.fill();
  }else{ // 窗簾與反光
    g.fillStyle='#57564c';g.fillRect(x,y,w*.28,h);g.fillRect(x+w*.74,y,w*.26,h);
    g.fillStyle='#3b4546';g.fillRect(x+w*.32,y+1,w*.12,h*.7);
  }
  g.fillStyle=frame;g.fillRect(x+w/2-.5,y,1,h);g.fillRect(x-2,y+h+1,w+4,1);
}
const SIDING=[[151,146,130],[128,137,132],[143,124,100],[122,128,140],[158,150,120],[120,104,92]];
function siding(g,w,h,c,step=3){
  g.fillStyle=rgb(c);g.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=step){g.fillStyle=rgb(c,.76);g.fillRect(0,y+step-1,w,1);g.fillStyle=rgb(c,1.07);g.fillRect(0,y,w,1)}
}
function bricks(g,w,h,c,r){
  g.fillStyle=rgb(c,.68);g.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=3)for(let x=-(y/3%2)*3;x<w;x+=6){g.fillStyle=rgb(c,.82+r()*.3);g.fillRect(x,y,5,2)}
}
const houseFront=(v,W,H,back)=>memo(`hf${v}${back}`,()=>tex(W,H,16,v+(back?50:1),(g,w,h,r)=>{
  siding(g,w,h,SIDING[v%6]);
  g.fillStyle='#5b574d';g.fillRect(0,h-5,w,5);
  const dx=Math.round(w*(.42+r()*.12));
  windowAt(g,Math.round(w*.12),12,24,18,r,'#b1ab9b');windowAt(g,Math.round(w*.72),12,24,18,r,'#b1ab9b');
  if(!back){g.fillStyle='#a39d8d';g.fillRect(dx-2,8,20,h-8);g.fillStyle=['#5c3329','#3f4a41','#4b4033'][v%3];g.fillRect(dx,10,16,h-13);g.fillStyle='#2a221c';g.fillRect(dx+3,13,4,9);g.fillRect(dx+9,13,4,9);g.fillStyle='#b69a55';g.fillRect(dx+13,28,2,2);
    if(r()<.5){g.fillStyle='#7c1f18';g.font='900 11px sans-serif';g.fillText('✕',dx+3,36)}}
  g.fillStyle='#c0b9a8';g.fillRect(0,0,2,h);g.fillRect(w-2,0,2,h);
}));
const houseSide=(v,W,H)=>memo(`hs${v}`,()=>tex(W,H,16,v+90,(g,w,h,r)=>{siding(g,w,h,SIDING[v%6].map(c=>c*.96));windowAt(g,Math.round(w*.4),h-37,22,18,r,'#b1ab9b');g.fillStyle='#5b574d';g.fillRect(0,h-5,w,5)}));
const ROOF=[[82,74,68],[70,76,78],[98,70,56]];
const roofTex=(v,W,H)=>memo(`rf${v}`,()=>tex(W,H,12,v+140,(g,w,h,r)=>{
  const c=ROOF[v%3];for(let y=0;y<h;y+=4)for(let x=-(y/4%2)*3;x<w;x+=6){g.fillStyle=rgb(c,.8+r()*.35);g.fillRect(x,y,6,4);g.fillStyle=rgb(c,.55);g.fillRect(x,y+3,6,1);g.fillRect(x+5,y,1,4)}
  for(let i=0;i<3;i++){g.fillStyle='#2c2722';g.fillRect(r()*w,r()*h,6+r()*14,4+r()*4)}
}));
const aptTex=(v,W,H)=>memo(`ap${v}${W}`,()=>tex(W,H,12,v+200,(g,w,h,r)=>{
  const c=[[138,96,78],[134,130,118],[120,124,120]][v%3];
  if(v%3)siding(g,w,h,c,12);else bricks(g,w,h,c,r);
  for(let fl=0;fl<3;fl++){const y=10+fl*36;for(let x=10;x<w-20;x+=34){windowAt(g,x,y,18,16,r,'#7d796d');
    if(r()<.3){g.fillStyle='#8b8a82';g.fillRect(x+3,y+18,11,7);g.fillStyle='#4a4a46';g.fillRect(x+5,y+20,7,4)} // 冷氣機
    if(r()<.12){g.fillStyle='rgba(20,17,15,.75)';g.beginPath();g.ellipse(x+9,y-4,13,10,0,0,7);g.fill()}}}
  g.fillStyle=rgb(c,.6);g.fillRect(0,0,w,4);
}));
const shopTex=(p,W,H,lo,side)=>memo(`sh${p.id}|${lo?1:0}|${side?1:0}`,()=>{
  const v=Math.floor(hash(p.id.length*13+p.id.charCodeAt(p.id.length-1),p.id.charCodeAt(1))*99);
  return tex(W,H,18,v+300,(g,w,h,r)=>{
    const base=[[134,128,114],[126,98,82],[116,120,116]][v%3];
    if(v%3===1)bricks(g,w,h,base,r);else siding(g,w,h,base,9);
    const sc=mute(hex(TYPES[p.t].c),.7,lo?.5:.86),sy=6,sh=27;
    g.fillStyle='#2a2723';g.fillRect(0,sy-2,w,sh+4);g.fillStyle=rgb(sc);g.fillRect(3,sy,w-6,sh);
    g.fillStyle=rgb(sc,.72);g.fillRect(3,sy+sh-3,w-6,3);g.fillStyle=rgb(sc,1.18);g.fillRect(3,sy,w-6,1);
    // 招牌文字
    const dark=p.t==='hosp'||p.t==='hard'||p.t==='fuel';
    let nm=p.name,fs=21;g.font=`900 ${fs}px ${FONT}`;
    while(fs>13&&g.measureText(nm).width>w-20){fs--;g.font=`900 ${fs}px ${FONT}`}
    while(nm.length>2&&g.measureText(nm+'…').width>w-20)nm=nm.slice(0,-1);
    g.textAlign='center';g.textBaseline='middle';g.fillStyle=dark?'#2b211a':'#ddd6c2';g.fillText(nm===p.name?nm:nm+'…',w/2,sy+sh/2);
    if(r()<.6){g.fillStyle='#262320';const x=r()*w;g.beginPath();g.moveTo(x,sy);g.lineTo(x+16,sy);g.lineTo(x+9,sy+11);g.lineTo(x+3,sy+8);g.fill()}
    // 店面
    const top=sy+sh+8,bh=h-top-7;
    if(!side){
      for(const[x0,x1]of[[.05,.38],[.62,.95]]){
        const x=w*x0,ww=w*(x1-x0);g.fillStyle='#4d4b45';g.fillRect(x-2,top-2,ww+4,bh+4);g.fillStyle='#14181a';g.fillRect(x,top,ww,bh);
        g.fillStyle='#23282a';for(let i=0;i<3;i++)g.fillRect(x+3,top+bh*(.35+i*.22),ww-6,2);
        g.fillStyle='#3c4749';g.beginPath();g.moveTo(x,top);g.lineTo(x+ww*.55,top);g.lineTo(x+ww*.4,top+bh*.3);g.lineTo(x+ww*.22,top+bh*.24);g.lineTo(x+ww*.1,top+bh*.65);g.lineTo(x,top+bh*.7);g.fill();
        if(r()<.65)for(let i=0;i<4;i++){g.save();g.translate(x+ww/2,top+bh*(.16+i*.24));g.rotate((r()-.5)*.12);g.fillStyle=['#6f5d44','#7d6a4e','#61513b','#75634a'][i];g.fillRect(-ww/2-3,-3.5,ww+6,7);g.fillStyle='#3a3023';g.fillRect(-ww/2-3,3,ww+6,1);g.restore()}
        else{g.fillStyle='#b8b09a';g.fillRect(x+ww*.6,top+bh*.3,9,12);g.fillStyle='#7f3a30';g.fillRect(x+ww*.6+1,top+bh*.3+2,7,3)}
        g.fillStyle='#4d4b45';g.fillRect(x+ww/2-1,top,2,bh);
      }
      const x=w*.43,ww=w*.14;g.fillStyle='#4d4b45';g.fillRect(x-2,top-2,ww+4,bh+9);g.fillStyle='#0c0e0e';g.fillRect(x,top,ww,bh+7);g.fillStyle='#2f3a3b';g.fillRect(x,top,ww*.42,bh+7);
      g.fillStyle='#8a2219';g.fillRect(x+2,top+bh*.45,3,2);g.fillRect(x+3,top+bh*.45,1,9);g.fillRect(x+6,top+bh*.5,2,2);
    }else{
      g.fillStyle='#3f4643';g.fillRect(w*.7,top+4,16,h-top-4);g.fillStyle='#55302a';g.fillRect(w*.7+12,top+24,2,2);
      g.save();g.translate(w*.3,top+bh*.6);g.rotate(-.06);g.fillStyle='#742a20';g.font=`900 17px ${FONT}`;g.fillText(lo?'空了':'別進來',0,0);g.restore();
    }
    if(lo){g.fillStyle='rgba(18,16,14,.35)';g.fillRect(0,0,w,h)}
  });
});
const flat=(c,k,o)=>memo(`fl${k||c}`,()=>tex(1,1,16,(c[0]+c[1]*3)|0,(g,w,h)=>{g.fillStyle=rgb(c);g.fillRect(0,0,w,h)},{grain:.16,grime:.3,...o}));
const CAR=[[112,52,44],[74,88,104],[142,138,126],[70,84,68],[128,108,66],[48,42,38]];
function carTex(v){return memo('car'+v,()=>{
  const c=CAR[v],burnt=v===5,glass=burnt?'#0f0e0d':'#28302f';
  return{
    side:tex(4.4,.72,20,v+400,(g,w,h,r)=>{g.fillStyle=rgb(c);g.fillRect(0,0,w,h);g.fillStyle=rgb(c,1.2);g.fillRect(0,1,w,1);g.fillStyle=rgb(c,.5);for(const x of[26,45,64])g.fillRect(x,1,1,h-3);g.fillRect(0,h-3,w,3);
      g.fillStyle='#8c897e';g.fillRect(41,5,3,1);g.fillRect(60,5,3,1);for(let i=0;i<(burnt?16:7);i++){g.fillStyle=burnt?'#6a4430':'#5a3826';g.fillRect(r()*w,h*.4+r()*h*.6,2+r()*6,1+r()*2)}
      g.fillStyle='#121110';g.beginPath();g.arc(15,h,8,0,7);g.arc(71,h,8,0,7);g.fill()}),
    end:tex(1.8,.72,20,v+420,(g,w,h)=>{g.fillStyle=rgb(c,.92);g.fillRect(0,0,w,h);g.fillStyle='#2b2a27';g.fillRect(0,h-5,w,4);g.fillStyle='#191817';g.fillRect(10,4,w-20,4);g.fillStyle=burnt?'#1c1a18':'#b9b4a0';g.fillRect(2,4,6,4);g.fillRect(w-8,4,6,4);g.fillStyle='#b5b09c';g.fillRect(w/2-5,h-5,10,3)}),
    cab:tex(2.5,.55,20,v+440,(g,w,h)=>{g.fillStyle=rgb(c);g.fillRect(0,0,w,h);g.fillStyle=glass;g.fillRect(4,2,w/2-6,h-3);g.fillRect(w/2+2,2,w/2-6,h-3);g.fillStyle='#4d5a59';g.fillRect(8,3,3,5)}),
    scr:tex(1.6,.55,20,v+460,(g,w,h)=>{g.fillStyle=rgb(c);g.fillRect(0,0,w,h);g.fillStyle=glass;g.fillRect(2,1,w-4,h-2);if(!burnt){g.fillStyle='#6d7875';g.fillRect(9,4,1,4);g.fillRect(7,5,6,1);g.fillRect(11,6,4,1);g.fillStyle='#6e1d17';g.fillRect(20,5,5,3)}}),
    top:tex(1.5,1.5,14,v+480,(g,w,h)=>{g.fillStyle=rgb(c,1.08);g.fillRect(0,0,w,h)})
  }})}

/* ---------- capsule sculptor: gives characters and plants a pre-rendered 3D look ---------- */
// part = [x0,y0,z0, x1,y1,z1, r0,r1, [r,g,b], roughness]
function sculpt(wm,hm,ppm,parts,seed,paint){
  const w=Math.round(wm*ppm),h=Math.round(hm*ppm),c=mkCanvas(w,h),g=c.getContext('2d',{willReadFrequently:true}),im=g.createImageData(w,h),d=im.data;
  const depth=new Float32Array(w*h).fill(-99);
  parts.forEach((p,pi)=>{
    const[x0,y0,z0,x1,y1,z1,r0,r1,col,rough=.12]=p,dx=x1-x0,dy=y1-y0,L=dx*dx+dy*dy||1e-9,R=Math.max(r0,r1);
    const ax=Math.max(0,Math.floor((Math.min(x0,x1)-R+wm/2)*ppm)),bx=Math.min(w-1,Math.ceil((Math.max(x0,x1)+R+wm/2)*ppm));
    const ay=Math.max(0,Math.floor((hm-Math.max(y0,y1)-R)*ppm)),by=Math.min(h-1,Math.ceil((hm-Math.min(y0,y1)+R)*ppm));
    for(let j=ay;j<=by;j++)for(let i=ax;i<=bx;i++){
      const X=(i+.5)/ppm-wm/2,Y=hm-(j+.5)/ppm,t=clamp(((X-x0)*dx+(Y-y0)*dy)/L,0,1),r=r0+(r1-r0)*t,ex=X-x0-dx*t,ey=Y-y0-dy*t,q=r*r-ex*ex-ey*ey;
      if(q<0)continue;
      const nz=Math.sqrt(q),z=z0+(z1-z0)*t+nz,k=j*w+i;if(z<=depth[k])continue;depth[k]=z;
      const lam=(-ex*.52+ey*.68+nz*.52)/r,n=hash(i+seed*17+pi*5,j+seed)-.5,fold=vnoise(i*.28+seed+pi*3,j*.2)-.5;
      const s=(.34+.72*Math.max(0,lam))*(1+n*rough*1.6+fold*rough*2.6);
      d[k*4]=col[0]*s;d[k*4+1]=col[1]*s;d[k*4+2]=col[2]*s;d[k*4+3]=255;
    }
  });
  g.putImageData(im,0,0);
  if(paint){g.globalCompositeOperation='source-atop';paint(g,(x,y)=>[(x+wm/2)*ppm,(hm-y)*ppm],ppm)}
  return{canvas:c,t:fromCanvas(c,ppm),w:wm,h:hm};
}
const SKIN=[[134,139,110],[124,124,104],[143,136,117]],HAIR=[[46,38,31],[72,57,41],[88,86,80]];
const TOP=[[104,58,50],[74,88,98],[126,120,102],[72,82,62],[92,78,66]],PANTS=[[58,66,80],[74,66,54],[50,50,50]];
function zombie(kind,look,fr){return memo(`z${kind}|${look}|${fr}`,()=>{
  const fat=kind==='腫脹者',run=kind==='跑者',ph=fr/4*Math.PI*2,sw=Math.sin(ph)*(run?.15:.09),li=Math.max(0,Math.cos(ph))*.08,lj=Math.max(0,-Math.cos(ph))*.08;
  const skin=SKIN[look%3],hair=HAIR[(look+1)%3],top=TOP[look%5],pants=PANTS[look%3],b=fat?1.55:1,lean=sw*.35+.03;
  const shoe=[38,33,29],P=[];
  const leg=(sx,lift,f)=>{P.push([sx*.1*b,.88,0,sx*.13*b,.47+lift,.06+f,.105*b,.08*b,pants,.16],[sx*.13*b,.47+lift,.06+f,sx*.13*b,.12+lift,f-.03,.078*b,.06*b,pants,.16],[sx*.13*b,.06+lift,f,sx*.15*b,.05+lift,f+.12,.065,.06,shoe])};
  leg(-1,li,sw);leg(1,lj,-sw);
  P.push([-.07*b+lean*.4,.92,0,.07*b+lean*.4,.92,0,.13*b,.13*b,pants,.14]);
  P.push([lean*.5,1.02,.02,lean,1.33,0,.17*b,.16*b,top,.2],[-.1*b+lean,1.36,0,.1*b+lean,1.36,0,.115*b,.115*b,top,.2]);
  if(fat)P.push([lean*.6,1.05,.12,lean*.6,1.14,.12,.25,.23,top,.2],[.02,.93,.17,.05,.95,.17,.16,.15,skin,.16]);
  const arm=(sx,up)=>{const hx=lean+sx*.21*b,ex=lean+sx*(.3*b+.02),ey=1.13+up*.5,hy=1.02+up*2.3,wx=lean+sx*(.25*b-.02);
    P.push([hx,1.37,0,ex,ey,.14,.075,.06,top,.2],[ex,ey,.14,wx,hy,.42,.052,.042,skin,.16],[wx,hy,.44,wx-sx*.01,hy-.09,.5,.045,.028,skin,.16]);
    for(const f of[-1,0,1])P.push([wx+f*.026,hy-.06,.5,wx+f*.034,hy-.16,.53,.014,.01,skin])};
  arm(-1,.1+sw*.25);arm(1,run?.13-sw*.25:-.04-sw*.2);
  const hx=lean*1.7+.015,hy=1.59;
  P.push([lean,1.43,0,hx,1.52,.02,.06,.055,skin],[hx,hy+.035,.01,hx,hy+.035,.01,.112,.112,skin,.16],[hx,hy-.04,.045,hx,hy-.055,.045,.078,.072,skin,.16],[hx,hy+.075,-.035,hx,hy+.08,-.035,.118,.112,hair,.4]);
  if(look%2)P.push([hx-.09,hy+.06,-.04,hx-.1,hy-.12,-.04,.05,.03,hair,.4],[hx+.09,hy+.06,-.04,hx+.1,hy-.1,-.04,.05,.03,hair,.4]);
  return sculpt(1.3,1.86,44,P,look*7+fr*0+(fat?3:0),(g,at,ppm)=>{
    const dot=(x,y,r,c)=>{const[a,q]=at(x,y);g.fillStyle=c;g.beginPath();g.arc(a,q,r*ppm,0,7);g.fill()},r=rng(look*31+5);
    dot(hx-.043,hy+.03,.027,'#24211b');dot(hx+.043,hy+.03,.027,'#24211b');dot(hx-.041,hy+.028,.012,'#c9c5a4');dot(hx+.045,hy+.028,.012,'#c9c5a4');
    {const[a,q]=at(hx,hy-.055);g.fillStyle='#2c0f0c';g.fillRect(a-1.8,q-1,3.8,2.8);g.fillStyle='#5f1712';g.fillRect(a-1.6,q+1.6,3.4,2);g.fillRect(a,q+3,1.2,3)}
    for(let i=0;i<9;i++)dot(lean+(r()-.5)*.3*b,1.05+r()*.36,.012+r()*.042,r()<.5?'rgba(84,18,14,.85)':'rgba(56,14,11,.8)');
    for(let i=0;i<5;i++)dot((r()-.5)*.36,.2+r()*.6,.012+r()*.03,'rgba(45,26,18,.7)');
    dot(lean+.09*b,1.18,.045,'#2a1512');
  });
})}
function plant(kind,v){return memo(`p${kind}${v}`,()=>{
  const r=rng(v*101+kind.length*7),P=[];
  if(kind==='tree'||kind==='dead'){
    const bark=[70,60,49];P.push([0,0,0,.05,2.4,0,.17,.12,bark,.4]);
    const tips=[];for(let i=0;i<7;i++){const a=(i-3)*.36+(r()-.5)*.2,l=1.4+r()*1.1,x=.05+Math.sin(a)*l,y=2.2+Math.cos(a)*l;P.push([.05,1.9+r()*.5,0,x,y,(r()-.5),.075,.03,bark,.4]);tips.push([x,y]);
      if(kind==='dead')for(let j=0;j<3;j++){const b=a+(r()-.5)*1.4;P.push([x,y,0,x+Math.sin(b)*.8,y+Math.cos(b)*.7,0,.028,.01,bark])}}
    if(kind==='tree'){const g=[[78,88,50],[88,86,48],[66,80,52]][v%3];for(let i=0;i<120;i++){const a=r()*6.28,q=Math.sqrt(r()),x=Math.cos(a)*q*1.9,y=4+Math.sin(a)*q*1.55,m=.75+r()*.45;P.push([x,y,Math.sqrt(1-q*q)*1.4*r(),x+.1,y-.05,0,.2+r()*.2,.2,g.map(c=>c*m),.75])}}
    return sculpt(4.8,6.1,18,P,v);
  }
  if(kind==='bush'){for(let i=0;i<46;i++){const a=r()*3.14,q=Math.sqrt(r()),x=Math.cos(a)*q*.8,m=.7+r()*.45;P.push([x,Math.sin(a)*q*.85+.1,r()*.4,x,.1,0,.13+r()*.1,.1,[74*m,84*m,50*m],.7])}return sculpt(2.1,1.2,24,P,v)}
  if(kind==='grass'){for(let i=0;i<34;i++){const x=(r()-.5)*.75,m=.8+r()*.6,l=.18+r()*.42;P.push([x,0,r()*.1,x+(r()-.5)*.3,l,r()*.1,.014,.007,(r()<.3?[124,112,70]:[92,100,58]).map(c=>c*m),.2])}return sculpt(1.1,.65,36,P,v)}
  if(kind==='trash'){const cs=[[44,45,46],[52,50,46],[112,92,66]];for(let i=0;i<5;i++){const x=(i-2)*.24+(r()-.5)*.1,R=.17+r()*.09;P.push([x,R*.8,r()*.2,x+.03,R*1.1,0,R,R*.8,cs[i%3===2&&v%2?2:i%2],.35],[x,R*1.7,.1,x+.02,R*2.2,.1,.03,.05,cs[0]])}return sculpt(1.7,.75,30,P,v)}
  if(kind==='pole'){const w=[84,72,58];P.push([0,0,0,0,7.6,0,.13,.1,w,.35],[-1,6.9,.1,1,6.9,.1,.06,.06,w,.35],[-.8,6.3,.1,.8,6.3,.1,.05,.05,w,.35],[.28,5.4,0,.28,5.9,0,.2,.2,[108,110,106],.2]);for(const x of[-.9,-.45,.45,.9])P.push([x,6.95,.1,x,7.12,.1,.05,.04,[126,130,124]]);return sculpt(2.3,7.8,16,P,v)}
  const m=[94,98,94];P.push([-.6,0,0,-.6,5.6,0,.07,.05,m,.25],[-.6,5.6,0,.35,5.9,0,.045,.04,m,.25],[.35,5.88,.05,.65,5.86,.05,.09,.07,[120,121,112],.2]);return sculpt(1.7,6.1,18,P,v); // lamp
})}

/* ---------- ground: painted from the real road network ---------- */
const pats=new Map();
function pattern(g,name,ppm){
  const k=name+ppm;let c=pats.get(k);
  if(!c){c=mkCanvas(128,128);const q=c.getContext('2d'),im=q.createImageData(128,128),d=im.data;
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){
      const n=fbm(x/16,y/16,8),h=hash(x+name.length*99,y),i=(y*128+x)*4;let col;
      if(name==='grass'){const dry=clamp((n-.42)*3,0,1);col=[80+dry*30,88+dry*10,48+dry*16].map(v=>v*(.8+h*.36))}
      else if(name==='walk')col=[126,123,112].map(v=>v*(.86+n*.12+h*.12));
      else col=[72,71,68].map(v=>v*(.76+n*.32+h*.16));
      d[i]=col[0];d[i+1]=col[1];d[i+2]=col[2];d[i+3]=255}
    q.putImageData(im,0,0);pats.set(k,c)}
  return g.createPattern(c,'repeat');
}
const segsNear=(roads,x,y,R)=>{const o=[];roads.forEach((r,ri)=>{for(let i=1;i<r.pts.length;i++){const[a,b]=r.pts[i-1],[c,d]=r.pts[i];if(segDist(x,y,a,b,c,d)<R)o.push({a,b,c,d,w:r.w,ri,i})}});return o};
function segDist(x,y,a,b,c,d){const dx=c-a,dy=d-b,t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(x-a-dx*t,y-b-dy*t)}
function paintGround(gx,gy,size,ppm,roads){
  const n=size*ppm,c=mkCanvas(n,n),g=c.getContext('2d',{willReadFrequently:true}),x0=gx-size/2,y1=gy+size/2,X=x=>(x-x0)*ppm,Y=y=>(y1-y)*ppm;
  // 讓紋理對齊世界座標，重畫時不會跳動
  const off=new DOMMatrix().translate(-((x0*ppm)%128),(y1*ppm)%128);
  const pat=k=>{const p=pattern(g,k,ppm);p.setTransform(off);return p};
  g.fillStyle=pat('grass');g.fillRect(0,0,n,n);
  const near=segsNear(roads,gx,gy,size*.75);
  g.lineCap='round';g.lineJoin='round';
  const stroke=(extra,style,f)=>{g.strokeStyle=style;for(const s of near){if(f&&!f(s))continue;g.lineWidth=(s.w+extra)*ppm;g.beginPath();g.moveTo(X(s.a),Y(s.b));g.lineTo(X(s.c),Y(s.d));g.stroke()}};
  stroke(5.4,'rgba(52,46,32,.5)');stroke(4.6,pat('walk'),s=>s.w>=7);stroke(.5,'#5d5b54',s=>s.w>=7);stroke(0,pat('road'));
  // 褪色的車道線
  for(const s of near){if(s.w<8)continue;const L=Math.hypot(s.c-s.a,s.d-s.b),ux=(s.c-s.a)/L,uy=(s.d-s.b)/L;
    for(let t=1.5;t<L;t+=5){const mx=s.a+ux*t,my=s.b+uy*t;if(Math.abs(mx-gx)>size*.6||Math.abs(my-gy)>size*.6)continue;
      if(near.some(o=>o.ri!==s.ri&&segDist(mx,my,o.a,o.b,o.c,o.d)<o.w/2+2))continue;
      g.strokeStyle=`rgba(170,146,78,${.35+hash(mx|0,my|0)*.45})`;g.lineWidth=.16*ppm;g.beginPath();g.moveTo(X(mx-ux*1.4),Y(my-uy*1.4));g.lineTo(X(mx+ux*1.4),Y(my+uy*1.4));g.stroke()}}
  // 裂縫、血跡、油漬、落葉
  const cell=7;
  for(let i=Math.floor(x0/cell);i<=(x0+size)/cell;i++)for(let j=Math.floor((y1-size)/cell);j<=y1/cell;j++){
    const h=hash(i,j+500),px=X((i+hash(j,i))*cell),py=Y((j+hash(i+3,j))*cell),r=rng(Math.floor(h*1e6));r();
    if(h<.3){g.strokeStyle='rgba(28,26,23,.5)';g.lineWidth=Math.max(1,.07*ppm);g.beginPath();let a=r()*7,x=px,y=py;g.moveTo(x,y);for(let q=0;q<5;q++){a+=(r()-.5)*1.5;x+=Math.cos(a)*ppm*.9;y+=Math.sin(a)*ppm*.9;g.lineTo(x,y)}g.stroke()}
    else if(h<.36){for(let q=0;q<9;q++){g.fillStyle=r()<.5?'rgba(74,16,12,.7)':'rgba(52,12,10,.65)';g.beginPath();g.ellipse(px+(r()-.5)*ppm*1.6,py+(r()-.5)*ppm*1.6,ppm*(.1+r()*.42),ppm*(.08+r()*.3),r()*3,0,7);g.fill()}}
    else if(h<.44){g.fillStyle='rgba(22,21,20,.35)';g.beginPath();g.ellipse(px,py,ppm*.8,ppm*.5,r()*3,0,7);g.fill()}
    else if(h<.62){for(let q=0;q<8;q++){g.fillStyle=r()<.3?'#a39c86':r()<.5?'#6f5a34':'#7a6a40';const z=Math.max(1,ppm*.16);g.fillRect(px+(r()-.5)*ppm*4,py+(r()-.5)*ppm*4,z,z)}}
  }
  return{canvas:c,gx,gy,size,ppm,n,x0,y1,d:null};
}

/* ---------- street props derived from the roads ---------- */
function makeProps(world,cx,cy,R){
  const{W}=world,segs=segsNear(W.roads,cx,cy,R+20),out=[],lots=[];
  const free=(x,y,m)=>segs.every(s=>segDist(x,y,s.a,s.b,s.c,s.d)>s.w/2+m);
  const clear=(x,y,m)=>W.pois.every(p=>Math.hypot(p.x-x,p.y-y)>m);
  for(const s of segs){
    const L=Math.hypot(s.c-s.a,s.d-s.b);if(L<4)continue;
    const ux=(s.c-s.a)/L,uy=(s.d-s.b)/L,seed=Math.floor(hash(Math.round(s.a),Math.round(s.b))*1e5)+s.i;
    for(let t=6,q=0;t<L;t+=6,q++){
      const mx=s.a+ux*t,my=s.b+uy*t;if(Math.hypot(mx-cx,my-cy)>R)continue;
      for(const sd of[-1,1]){
        const h=hash(seed+q*3,sd*7+q),h2=hash(q,seed+sd),nx=-uy*sd,ny=ux*sd,at=o=>[mx+nx*o,my+ny*o],ang=Math.atan2(uy,ux);
        if(s.w>=7&&q%3===0&&h<.82){
          const apt=h2<.28,w=apt?14:11.5,d=apt?10:8,[x,y]=at(s.w/2+(apt?4:7)+d/2);
          if(free(x,y,d/2+1.5)&&clear(x,y,17)&&lots.every(l=>Math.hypot(l.x-x,l.y-y)>13.5)){const o={t:apt?'apt':'house',x,y,w,d,h:apt?9:3,v:Math.floor(h*600)%6,a:sd>0?ang+Math.PI:ang,r:Math.hypot(w,d)/2};lots.push(o);out.push(o)}
        }
        if(s.w>=7&&q%5===2&&sd===(seed%2?1:-1)){const[x,y]=at(s.w/2+1.4);if(free(x,y,.6)&&clear(x,y,3))out.push({t:'pole',x,y,v:0})}
        else if(s.w>=7&&q%7===4&&h<.7){const[x,y]=at(s.w/2+.8);if(free(x,y,.4)&&clear(x,y,3))out.push({t:'lamp',x,y,v:0})}
        if(h2>.86&&s.w>=8){const[x,y]=at(s.w/2-1.3);if(clear(x,y,4))out.push({t:'car',x,y,v:Math.floor(h*600)%6,a:ang+(h-.5)*(h>.7?2.4:.35),r:2.3})}
        if(h>.55&&h<.72){const[x,y]=at(s.w/2+4.5+h2*3);if(free(x,y,2)&&clear(x,y,12)&&lots.every(l=>Math.hypot(l.x-x,l.y-y)>7.5))out.push({t:h2<.2?'dead':'tree',x,y,v:Math.floor(h2*90)%3})}
        if(h>.4&&h<.5){const[x,y]=at(s.w/2+3.4+h2*3);if(free(x,y,1)&&clear(x,y,10))out.push({t:'bush',x,y,v:Math.floor(h2*90)%2})}
        if(h>.9){const[x,y]=at(s.w/2+.9);if(free(x,y,.2))out.push({t:'trash',x,y,v:Math.floor(h2*90)%2})}
      }
    }
  }
  // 街區內部的樹
  const c=17;for(let i=Math.floor((cx-R)/c);i<=(cx+R)/c;i++)for(let j=Math.floor((cy-R)/c);j<=(cy+R)/c;j++){const h=hash(i+77,j);if(h>.42)continue;const x=(i+hash(j,i+4))*c,y=(j+hash(i+4,j))*c;
    if(free(x,y,4)&&clear(x,y,14)&&lots.every(l=>Math.hypot(l.x-x,l.y-y)>8))out.push({t:h<.05?'dead':h<.12?'bush':'tree',x,y,v:Math.floor(h*900)%2})}
  return out;
}
let street=null,mapGround=null;
function near(world){
  const{P,W}=world;
  if(!street||street.roads!==W.roads||street.nr!==W.roads.length||street.np!==W.pois.length||Math.hypot(P.x-street.gx,P.y-street.gy)>16){
    const gx=Math.round(P.x/8)*8,gy=Math.round(P.y/8)*8,ground=paintGround(gx,gy,176,4,W.roads);
    ground.d=new Uint32Array(ground.canvas.getContext('2d').getImageData(0,0,ground.n,ground.n).data.buffer);
    street={roads:W.roads,nr:W.roads.length,np:W.pois.length,gx,gy,ground,props:makeProps(world,gx,gy,125)};
  }
  return street;
}

/* ---------- software renderer ---------- */
let LW=0,LH=0,low=null,lowG=null,img=null,buf=null,zb=null,f=1,hor=0,mid=0,cam=null;
const fogT=new Float32Array(1024);for(let i=0;i<1024;i++){const z=i/1024*FAR;fogT[i]=Math.min(.94,1-Math.exp(-Math.pow(z/88,1.6)))}
const DET=memoDet();
function memoDet(){const d=new Float32Array(4096);for(let y=0;y<64;y++)for(let x=0;x<64;x++)d[y*64+x]=.8+vnoise(x/3,y/3,0)*.2+hash(x+9,y+70)*.2;return d}
function size(Wd,Hd){
  const px=Wd>700?3:2,w=Math.ceil(Wd/px),h=Math.ceil(Hd/px);
  if(w!==LW||h!==LH){LW=w;LH=h;low=mkCanvas(w,h);lowG=low.getContext('2d');img=lowG.createImageData(w,h);buf=new Uint32Array(img.data.buffer);zb=new Float32Array(w*h)}
  f=Wd/2/Math.tan(FOV/2)/px;mid=Wd/2/px;hor=Math.round(Hd*.5)/px;return px;
}
const toCam=p=>{const dx=p[0]-cam.x,dy=p[1]-cam.y;return[dx*cam.s-dy*cam.c,p[2]-CAMH,dx*cam.c+dy*cam.s,p[3],p[4]]};
// 平面多邊形，含透視貼圖、深度測試與霧；mul 表示在地面上疊陰影
function poly(pts,t,light=1,mul=0){
  let v=[],inC=0;
  for(const p of pts){const q=toCam(p);v.push(q);if(q[2]>NEAR)inC++}
  if(!inC)return;
  if(inC<v.length){const o=[];for(let i=0;i<v.length;i++){const a=v[i],b=v[(i+1)%v.length],A=a[2]>NEAR,B=b[2]>NEAR;if(A)o.push(a);if(A!==B){const k=(NEAR-a[2])/(b[2]-a[2]);o.push(a.map((q,j)=>q+(b[j]-q)*k))}}v=o}
  let y0=1e9,y1=-1e9,x0=1e9,x1=-1e9,zs=0;
  const s=v.map(q=>{const i=1/q[2],x=mid+q[0]*f*i,y=hor-q[1]*f*i;if(y<y0)y0=y;if(y>y1)y1=y;if(x<x0)x0=x;if(x>x1)x1=x;zs+=q[2];return[x,y,i,q[3]*i,q[4]*i]});
  if(x1<0||x0>LW||y1<0||y0>LH)return;
  const zm=zs/v.length;if(zm>FAR)return;
  let best=0,G=null;
  for(let i=1;i<s.length-1;i++){const a=s[0],b=s[i],c=s[i+1],D=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);if(Math.abs(D)>best){best=Math.abs(D);G=[a,b,c,D]}}
  if(best<.05)return;
  const[a,b,c,D]=G,grad=j=>{const gx=((b[j]-a[j])*(c[1]-a[1])-(c[j]-a[j])*(b[1]-a[1]))/D,gy=((c[j]-a[j])*(b[0]-a[0])-(b[j]-a[j])*(c[0]-a[0]))/D;return[gx,gy,a[j]-gx*a[0]-gy*a[1]]};
  const gi=grad(2);let gu,gv,m,sc=1,mw,mh,md;
  if(!mul){gu=grad(3);gv=grad(4);const lv=clamp(Math.floor(Math.log2(t.ppm*zm/f)+.35),0,t.mips.length-1);m=t.mips[lv];sc=1/(1<<lv);mw=m.w;mh=m.h;md=m.d}
  const Y0=Math.max(0,Math.ceil(y0-.5)),Y1=Math.min(LH-1,Math.floor(y1-.5)),n=s.length;
  for(let y=Y0;y<=Y1;y++){
    const yc=y+.5;let l=1e9,r=-1e9;
    for(let i=0;i<n;i++){const p=s[i],q=s[(i+1)%n];if((p[1]<=yc)===(q[1]<=yc))continue;const x=p[0]+(q[0]-p[0])*(yc-p[1])/(q[1]-p[1]);if(x<l)l=x;if(x>r)r=x}
    const X0=Math.max(0,Math.ceil(l-.5)),X1=Math.min(LW-1,Math.ceil(r-.5)-1);
    let k=y*LW+X0,iz=gi[0]*(X0+.5)+gi[1]*yc+gi[2];
    if(mul){for(let x=X0;x<=X1;x++,k++){const p=buf[k];buf[k]=(255<<24|((p>>16&255)*mul)<<16|((p>>8&255)*mul)<<8|((p&255)*mul))>>>0}continue}
    let uz=gu[0]*(X0+.5)+gu[1]*yc+gu[2],vz=gv[0]*(X0+.5)+gv[1]*yc+gv[2];
    for(let x=X0;x<=X1;x++,k++,iz+=gi[0],uz+=gu[0],vz+=gv[0]){
      if(iz<=zb[k])continue;
      const z=1/iz;let u=uz*z*sc|0,w=vz*z*sc|0;u=u<0?0:u>=mw?mw-1:u;w=w<0?0:w>=mh?mh-1:w;
      const p=md[w*mw+u];if(p>>>24<128)continue;
      zb[k]=iz;const fg=fogT[Math.min(1023,z*(1024/FAR)|0)],e=light*(1-fg);
      buf[k]=(255<<24|Math.min(255,(p>>16&255)*e+FOG[2]*fg)<<16|Math.min(255,(p>>8&255)*e+FOG[1]*fg)<<8|Math.min(255,(p&255)*e+FOG[0]*fg))>>>0;
    }
  }
}
// 垂直牆面：從 (x0,y0) 到 (x1,y1)
const wall=(x0,y0,x1,y1,z0,z1,t,light)=>poly([[x0,y0,z1,0,0],[x1,y1,z1,t.w,0],[x1,y1,z0,t.w,t.h],[x0,y0,z0,0,t.h]],t,light);
const lit=a=>.72+.34*Math.max(0,Math.cos(a-2.2));
function frameOf(o){const c=Math.cos(o.a),s=Math.sin(o.a);return(u,v)=>[o.x+u*c-v*s,o.y+u*s+v*c]}
// a 為長邊方向；正面朝 -v
function box(o,w,d,z0,z1,tx){
  const T=frameOf(o),A=T(-w/2,-d/2),B=T(w/2,-d/2),C=T(w/2,d/2),E=T(-w/2,d/2),side=(p,q)=>(q[0]-p[0])*(cam.y-p[1])-(q[1]-p[1])*(cam.x-p[0])<0;
  if(side(A,B))wall(...A,...B,z0,z1,tx.f,lit(o.a-Math.PI/2));
  if(side(B,C))wall(...B,...C,z0,z1,tx.r||tx.s,lit(o.a));
  if(side(C,E))wall(...C,...E,z0,z1,tx.b||tx.f,lit(o.a+Math.PI/2));
  if(side(E,A))wall(...E,...A,z0,z1,tx.s,lit(o.a+Math.PI));
  if(tx.t&&z1<CAMH)poly([A,B,C,E].map((p,i)=>[p[0],p[1],z1,i%3?tx.t.w:0,i>1?tx.t.h:0]),tx.t,1.05);
}
const quadShadow=(o,w,d,m)=>{const T=frameOf(o);poly([T(-w/2,-d/2),T(w/2,-d/2),T(w/2,d/2),T(-w/2,d/2)].map(p=>[p[0],p[1],.01,0,0]),null,1,m)};
const disc=(x,y,r,m)=>{const p=[];for(let i=0;i<10;i++)p.push([x+Math.cos(i*.628)*r,y+Math.sin(i*.628)*r,.01,0,0]);poly(p,null,1,m)};
function sprite(sp,x,y,flip,light=1){const h=sp.w/2,rx=cam.s*h,ry=-cam.c*h,t=sp.t,a=flip?t.w:0,b=flip?0:t.w;poly([[x-rx,y-ry,sp.h,a,0],[x+rx,y+ry,sp.h,b,0],[x+rx,y+ry,0,b,t.h],[x-rx,y-ry,0,a,t.h]],t,light)}
function wheels(o,w,d,at,r){const T=frameOf(o),t=flat([27,26,25],'tyre');for(const u of at)for(const v of[-d/2-.02,d/2+.02]){const p=[];for(let i=0;i<9;i++){const a=i/9*6.283,q=T(u+Math.cos(a)*r,v);p.push([q[0],q[1],r+Math.sin(a)*r,8+Math.cos(a)*7,8+Math.sin(a)*7])}poly(p,t,.8)}}
function drawHouse(o){
  const{w,d,h,v}=o,rise=2.5,T=frameOf(o),st=houseSide(v,d,h+rise);
  box(o,w,d,0,h,{f:houseFront(v,w,h,0),b:houseFront(v,w,h,1),s:flat(SIDING[v%6],'sd'+v)});
  for(const e of[-1,1]){const A=T(e*(w/2+.01),-d/2),B=T(e*(w/2+.01),d/2),M=T(e*(w/2+.01),0);poly([[...A,0,0,st.h],[...A,h,0,rise*16],[...M,h+rise,st.w/2,0],[...B,h,st.w,rise*16],[...B,0,st.w,st.h]],st,lit(o.a+(e<0?Math.PI:0)))}
  const rt=roofTex(v,w+1,5),ov=.5,ez=h-ov*rise/(d/2);
  for(const e of[-1,1]){const p=[T(-w/2-ov,e*(d/2+ov)),T(w/2+ov,e*(d/2+ov)),T(w/2+ov,0),T(-w/2-ov,0)];poly([[...p[0],ez,0,rt.h],[...p[1],ez,rt.w,rt.h],[...p[2],h+rise,rt.w,0],[...p[3],h+rise,0,0]],rt,lit(o.a+e*Math.PI/2)*1.02)}
}
function drawCar(o){
  const t=carTex(o.v),T=frameOf(o);
  box(o,4.4,1.8,.28,.95,{f:t.side,s:t.end,t:t.top});
  const lo=[[-1.45,-.86],[1.05,-.86],[1.05,.86],[-1.45,.86]].map(p=>T(...p)),hi=[[-1,-.7],[.45,-.7],[.45,.7],[-1,.7]].map(p=>T(...p));
  for(let i=0;i<4;i++){const j=(i+1)%4,q=i%2?t.scr:t.cab;poly([[...hi[i],1.46,0,0],[...hi[j],1.46,q.w,0],[...lo[j],.95,q.w,q.h],[...lo[i],.95,0,q.h]],q,lit(o.a-Math.PI/2+i*Math.PI/2)*1.03)}
  poly(hi.map((p,i)=>[...p,1.46,i%3?t.top.w:0,i>1?t.top.h:0]),t.top,1.08);
  if(o.v!==5||o.x&1)wheels(o,4.4,1.8,[-1.42,1.35],.31);
}
const inside=(o,w,d,m)=>{const dx=cam.x-o.x,dy=cam.y-o.y,c=Math.cos(o.a),s=Math.sin(o.a);return Math.abs(dx*c+dy*s)<w/2+m&&Math.abs(-dx*s+dy*c)<d/2+m};

let sky=null;
function makeSky(region){
  const c=mkCanvas(SKY_W,SKY_H),g=c.getContext('2d',{willReadFrequently:true}),im=g.createImageData(SKY_W,SKY_H),d=im.data;
  for(let y=0;y<SKY_H;y++)for(let x=0;x<SKY_W;x++){
    const e=1-y/SKY_H,n=fbm(x/64,(1-e)*9+Math.pow(1-e,3)*8+region*5,16),t=Math.pow(1-e,1.5),i=(y*SKY_W+x)*4,m=(n-.5)*54*(.35+e*.65);
    d[i]=82+t*(FOG[0]-82)+m;d[i+1]=87+t*(FOG[1]-87)+m;d[i+2]=87+t*(FOG[2]-87)+m*.95;d[i+3]=255}
  g.putImageData(im,0,0);
  const r=rng(region*17+3),B=SKY_H;
  // 遠方黑煙
  for(let q=0;q<2;q++){const sx=SKY_W*(.18+q*.45+r()*.15);for(let i=0;i<90;i++){const u=i/90;g.fillStyle=`rgba(50,48,45,${.13*(1-u*.8)})`;g.beginPath();g.arc(sx+u*u*70+Math.sin(u*9)*5*u+(r()-.5)*9*u,B-6-u*95,2.5+u*15,0,7);g.fill()}}
  for(let i=0;i<34;i++){const x=r()*SKY_W,w=9+r()*20,h=7+r()*17;g.fillStyle=r()<.5?'#6f7069':'#676861';g.fillRect(x,B-h,w,h);g.fillStyle='#5b5c56';for(let a=x+2;a<x+w-2;a+=4)for(let b=B-h+3;b<B-4;b+=4)if(r()<.6)g.fillRect(a,b,1.5,1.5)}
  {const x=SKY_W*.42;g.strokeStyle='#5f615b';g.lineWidth=1.4;g.beginPath();g.moveTo(x-6,B);g.lineTo(x-4,B-26);g.moveTo(x+6,B);g.lineTo(x+4,B-26);g.moveTo(x-6,B-8);g.lineTo(x+5,B-17);g.stroke();g.fillStyle='#686a64';g.beginPath();g.ellipse(x,B-31,10,7,0,0,7);g.fill()} // 水塔
  for(let x=-6;x<SKY_W+6;x+=3){const h=3+vnoise(x/14,region+2)*7+r()*2.5;g.fillStyle=r()<.5?'#5e6354':'#666a5a';g.beginPath();g.arc(x,B-h+3,3.6,0,7);g.fill();g.fillRect(x-3,B-h+3,7,h)}
  return{region,d:new Uint32Array(g.getImageData(0,0,SKY_W,SKY_H).data.buffer)};
}
function backdrop(gr,region){
  if(!sky||sky.region!==region)sky=makeSky(region);
  const H=Math.ceil(hor);
  for(let x=0;x<LW;x++){
    const a=cam.a-Math.atan((x+.5-mid)/f);let u=Math.floor(a/6.283185*SKY_W)%SKY_W;if(u<0)u+=SKY_W;
    for(let y=0;y<H&&y<LH;y++){const v=SKY_H-1-Math.floor((hor-y)/f*112);buf[y*LW+x]=sky.d[(v<0?0:v>SKY_H-1?SKY_H-1:v)*SKY_W+u]}
  }
  zb.fill(0);
  const{d,n,ppm,x0,y1}=gr,far=[78,82,56];
  for(let y=H;y<LH;y++){
    const z=CAMH*f/(y+.5-hor);if(z<=0)continue;const iz=1/z,fg=z>=FAR?.94:fogT[z*(1024/FAR)|0],e=1-fg,k=z/f;
    let wx=cam.x+cam.c*z+cam.s*(.5-mid)*k,wy=cam.y+cam.s*z-cam.c*(.5-mid)*k;const sx=cam.s*k,sy=-cam.c*k,det=z<26;
    let o=y*LW;
    for(let x=0;x<LW;x++,o++,wx+=sx,wy+=sy){
      const u=(wx-x0)*ppm|0,v=(y1-wy)*ppm|0;let r,g,b;
      if(u>=0&&v>=0&&u<n&&v<n){const p=d[v*n+u];r=p&255;g=p>>8&255;b=p>>16&255}else{r=far[0];g=far[1];b=far[2]}
      const m=det?DET[(wy*20&63)<<6|wx*20&63]*e:e*.9;
      buf[o]=(255<<24|(b*m+FOG[2]*fg)<<16|(g*m+FOG[1]*fg)<<8|(r*m+FOG[0]*fg))>>>0;zb[o]=iz*.98;
    }
  }
}
const seedOf=z=>z.look??(z.look=Math.floor(Math.random()*15));
/* 畫第一人稱街景。world:{P,W,region,Wd,Hd,looted(p),horde,tick} */
function scene(cx,world){
  const{P,W,Wd,Hd,region,horde,tick}=world,px=size(Wd,Hd),st=near(world);
  cam={x:P.x,y:P.y,a:P.vdir,c:Math.cos(P.vdir),s:Math.sin(P.vdir)};
  backdrop(st.ground,region);
  const vis=(x,y,r)=>{const dx=x-cam.x,dy=y-cam.y,z=dx*cam.c+dy*cam.s,q=dx*cam.s-dy*cam.c;return z>-r&&z<FAR&&Math.abs(q)<Math.max(0,z)*.78+r*1.7};
  const props=st.props.filter(o=>vis(o.x,o.y,o.r||2.5));
  const shops=W.pois.filter(p=>Math.hypot(p.x-P.x,p.y-P.y)<FAR).map(p=>{
    // 店面正對玩家並保持距離，站在店裡時也看得到
    let dx=p.x-P.x,dy=p.y-P.y,D=Math.hypot(dx,dy);if(D<1){dx=cam.c;dy=cam.s;D=1}
    const q=Math.max(D,15),x=P.x+dx/D*q,y=P.y+dy/D*q,base=hash(p.id.charCodeAt(p.id.length-1),p.id.length)*.9-.45;
    return{p,x,y,a:Math.atan2(dy,dx)-Math.PI/2+base,r:10};
  }).filter(o=>vis(o.x,o.y,10));
  for(const o of props){if(o.t==='car')quadShadow(o,4.7,2.2,.5);else if(o.t==='house')quadShadow(o,o.w+1.6,o.d+2,.68);else if(o.t==='apt')quadShadow(o,o.w+2,o.d+2,.6);else if(o.t==='tree')disc(o.x,o.y,1.9,.66);else if(o.t!=='grass')disc(o.x,o.y,.45,.65)}
  for(const o of shops)quadShadow(o,17.5,11.5,.62);
  for(const z of W.zombies)if(vis(z.x,z.y,1))disc(z.x,z.y,.42,.55);
  for(const o of shops){const lo=world.looted(o.p);box(o,16,10,0,4.6,{f:shopTex(o.p,16,4.6,lo,0),s:shopTex(o.p,10,4.6,lo,1)})}
  for(const o of props){
    if(o.t==='house'||o.t==='apt'){if(inside(o,o.w,o.d,1.2))continue;o.t==='house'?drawHouse(o):box(o,o.w,o.d,0,o.h,{f:aptTex(o.v,o.w,o.h),s:aptTex(o.v,o.d,o.h)})}
    else if(o.t==='car'){if(!inside(o,4.4,1.8,.5))drawCar(o)}
    else if(Math.hypot(o.x-P.x,o.y-P.y)>1.3)sprite(plant(o.t,o.v),o.x,o.y,o.x&1);
  }
  // 近處的長草
  const g=st.ground,c=1.5,ci=Math.floor(P.x/c),cj=Math.floor(P.y/c);
  for(let i=ci-11;i<=ci+11;i++)for(let j=cj-11;j<=cj+11;j++){const h=hash(i+31,j);if(h>.55)continue;const x=(i+hash(j,i))*c,y=(j+hash(i,j+9))*c;if(!vis(x,y,.6))continue;
    const D=Math.hypot(x-P.x,y-P.y);if(D<1.2||D>16)continue;const q=g.d[((g.y1-y)*g.ppm|0)*g.n+((x-g.x0)*g.ppm|0)];if((q>>8&255)<(q&255)||(q>>16&255)>(q>>8&255)*.78)continue;sprite(plant('grass',Math.floor(h*50)%4),x,y,i&1,.95)}
  for(const z of W.zombies)if(vis(z.x,z.y,1))sprite(zombie(z.k.n,seedOf(z),Math.floor(((z.ph/6.283%1)+1)%1*4)),z.x,z.y,z.look&1);
  if(horde)for(let i=0;i<11;i++){const zz=2.7+(i%4)*1.25+hash(i,3)*.7,off=(hash(i,9)-.5)*1.5*zz,x=P.x+cam.c*zz+cam.s*off,y=P.y+cam.s*zz-cam.c*off;disc(x,y,.42,.6);sprite(zombie(['遊蕩者','跑者','腫脹者'][i%3],i*2,Math.floor(tick*3+i)%4),x,y,i&1)}
  lowG.putImageData(img,0,0);
  cx.imageSmoothingEnabled=false;cx.drawImage(low,0,0,LW*px,LH*px);cx.imageSmoothingEnabled=true;
}

/* ---------- top-down map ---------- */
const topCar=v=>memo('tc'+v,()=>{const c=mkCanvas(22,10),g=c.getContext('2d'),q=CAR[v];g.fillStyle=rgb(q);g.fillRect(0,0,22,10);g.fillStyle='#22282a';g.fillRect(5,1,11,8);g.fillStyle=rgb(q,1.15);g.fillRect(7,1,6,8);return c});
function crown(v){return memo('cr'+v,()=>{const r=rng(v+60),P=[];for(let i=0;i<70;i++){const a=r()*6.28,q=Math.sqrt(r())*1.65,m=.75+r()*.4;P.push([Math.cos(a)*q,2.2+Math.sin(a)*q,2-q,Math.cos(a)*q,2.2+Math.sin(a)*q,2-q,.4,.4,[72*m,82*m,48*m],.7])}return sculpt(4.4,4.4,8,P,v).canvas})}
function map(cx,world){
  const{P,W,Wd,Hd,k}=world,need=Math.max(Wd,Hd)/k;
  let m=mapGround;
  if(!m||m.roads!==W.roads||m.nr!==W.roads.length||m.np!==W.pois.length||m.size<need+40||Math.hypot(P.x-m.gx,P.y-m.gy)>20){
    const gx=Math.round(P.x/8)*8,gy=Math.round(P.y/8)*8,sz=Math.ceil((need+60)/20)*20,ppm=Math.min(3,1600/sz);
    m=mapGround=paintGround(gx,gy,sz,ppm,W.roads);m.roads=W.roads;m.nr=W.roads.length;m.np=W.pois.length;
    const g=m.canvas.getContext('2d'),props=makeProps(world,gx,gy,sz*.72);
    const put=(o,fn)=>{g.save();g.translate((o.x-m.x0)*ppm,(m.y1-o.y)*ppm);if(o.a!=null)g.rotate(-o.a);g.scale(ppm,ppm);fn();g.restore()};
    const block=(w,d,c,ridge)=>{g.fillStyle='rgba(15,14,11,.4)';g.fillRect(-w/2+1.2,-d/2+1.2,w,d);g.fillStyle=rgb(c,1.1);g.fillRect(-w/2,-d/2,w,d/2);g.fillStyle=rgb(c,ridge?.76:1.1);g.fillRect(-w/2,0,w,d/2);g.strokeStyle='rgba(20,18,15,.6)';g.lineWidth=.35;g.strokeRect(-w/2,-d/2,w,d)};
    for(const o of props)if(o.t==='house')put(o,()=>block(o.w+1,o.d+1,ROOF[o.v%3],1));
      else if(o.t==='apt')put(o,()=>{block(o.w,o.d,[104,102,94]);g.fillStyle='#4c4a44';g.fillRect(-3,-2,3,2.4);g.fillRect(2,1,2,2)});
      else if(o.t==='car')put(o,()=>g.drawImage(topCar(o.v),-2.2,-1,4.4,2));
    for(const p of W.pois)put({x:p.x,y:p.y,a:0},()=>block(16,11,[96,92,82]));
    for(const o of props)if(o.t==='tree'||o.t==='bush'){const s=o.t==='tree'?5.4:2.2;put({x:o.x,y:o.y},()=>{g.fillStyle='rgba(15,14,11,.3)';g.beginPath();g.ellipse(.8,.8,s*.42,s*.42,0,0,7);g.fill();g.drawImage(crown(o.v),-s/2,-s/2,s,s)})}
  }
  cx.imageSmoothingEnabled=false;
  cx.drawImage(m.canvas,(m.x0-P.x)*k+Wd/2,Hd/2-(m.y1-P.y)*k,m.size*k,m.size*k);
  cx.imageSmoothingEnabled=true;
  // 視野以外比較暗
  const R=Math.max(Wd,Hd),a=-P.dir,h=1.15;cx.fillStyle='rgba(12,12,10,.42)';cx.beginPath();cx.moveTo(Wd/2,Hd/2);cx.arc(Wd/2,Hd/2,R,a+h,a-h+Math.PI*2);cx.closePath();cx.fill();
}

/* ---------- 把向量圖轉成同樣的粗顆粒質感 ---------- */
let pxC=null,grain=null;
function pixelate(cx,cv,x,y,w,h){
  const px=w>700?3:2,W=Math.ceil(w/px),H=Math.ceil(h/px),d=cv.width/cv.clientWidth;
  if(!pxC)pxC=mkCanvas(W,H);if(pxC.width!==W||pxC.height<H){pxC.width=W;pxC.height=H}
  if(!grain){grain=mkCanvas(128,128);const g=grain.getContext('2d'),im=g.createImageData(128,128);for(let i=0;i<16384;i++){const X=i%128,Y=i>>7,v=(hash(X,Y+900)*.6+fbm(X/16,Y/16,8)*.9-.75);im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=v>0?150:0;im.data[i*4+3]=Math.abs(v)*50}g.putImageData(im,0,0)}
  const g=pxC.getContext('2d');g.globalCompositeOperation='copy';g.imageSmoothingEnabled=true;g.drawImage(cv,x*d,y*d,w*d,h*d,0,0,W,H);
  g.globalCompositeOperation='source-over';g.fillStyle=g.createPattern(grain,'repeat');g.fillRect(0,0,W,H);
  cx.imageSmoothingEnabled=false;cx.drawImage(pxC,0,0,W,H,x,y,W*px,H*px);cx.imageSmoothingEnabled=true;
}

/* ---------- icons ---------- */
const ICONS={
  hp:['#8e2f27',g=>{g.fillRect(3,4,4,5);g.fillRect(9,4,4,5);g.fillRect(4,3,2,1);g.fillRect(10,3,2,1);g.fillRect(4,6,8,5);g.fillRect(6,11,4,1);g.fillRect(7,12,2,1);g.fillStyle='#c4655a';g.fillRect(4,5,2,2)}],
  food:['#8b8a82',g=>{g.fillRect(4,3,8,11);g.fillStyle='#b9b7ab';g.fillRect(4,2,8,2);g.fillStyle='#8a4a32';g.fillRect(4,6,8,5);g.fillStyle='#d2c49a';g.fillRect(6,7,4,2)}],
  water:['#5d7f8d',g=>{g.fillRect(5,5,6,9);g.fillRect(6,3,4,2);g.fillStyle='#c4c1b2';g.fillRect(6,1,4,2);g.fillStyle='#9dbac2';g.fillRect(6,6,1,7);g.fillStyle='#d8d5c6';g.fillRect(5,8,6,2)}],
  fuel:['#93402f',g=>{g.fillRect(3,5,10,9);g.fillRect(5,3,5,2);g.fillStyle='#22201d';g.fillRect(6,4,3,1);g.fillRect(11,2,2,3);g.fillStyle='#6b2a1f';for(let i=0;i<6;i++){g.fillRect(5+i,7+i,1,1);g.fillRect(10-i,7+i,1,1)}}],
  ammo:['#b0893e',g=>{for(const x of[3,7,11]){g.fillStyle='#b0893e';g.fillRect(x,6,3,8);g.fillStyle='#8a5a3a';g.fillRect(x,3,3,3);g.fillRect(x+1,2,1,1);g.fillStyle='#d9bb74';g.fillRect(x,7,1,6)}}],
  med:['#cfc9b8',g=>{g.fillRect(2,4,12,10);g.fillStyle='#8d887a';g.fillRect(6,2,4,2);g.fillStyle='#9a2f26';g.fillRect(7,6,2,6);g.fillRect(5,8,6,2)}],
  parts:['#8c8f8c',g=>{g.fillRect(3,3,10,10);g.fillStyle='#5f625f';for(const[x,y]of[[2,6],[13,6],[6,2],[6,13]])g.fillRect(x,y,x%6?1:4,y%6&&y!==2&&y!==13?1:y===6?4:1);g.fillStyle='#24221f';g.fillRect(6,6,4,4)}],
  rv:['#b8af97',g=>{g.fillRect(1,4,14,8);g.fillStyle='#74402b';g.fillRect(1,8,14,2);g.fillStyle='#2a3335';g.fillRect(3,5,3,2);g.fillRect(7,5,3,2);g.fillRect(12,5,3,3);g.fillStyle='#151413';g.fillRect(3,11,3,3);g.fillRect(10,11,3,3)}],
  search:['#a8a493',g=>{g.fillRect(4,2,5,1);g.fillRect(4,8,5,1);g.fillRect(3,3,1,5);g.fillRect(9,3,1,5);g.fillStyle='#55686c';g.fillRect(4,3,5,5);g.fillStyle='#7a5a3a';for(let i=0;i<5;i++)g.fillRect(9+i,8+i,2,2)}],
  eye:['#c4bfac',g=>{g.fillRect(3,6,10,4);g.fillRect(5,5,6,6);g.fillStyle='#4a6a58';g.fillRect(6,5,4,6);g.fillStyle='#151413';g.fillRect(7,7,2,2)}],
  steps:['#6d5943',g=>{g.fillRect(4,2,5,8);g.fillRect(4,9,9,4);g.fillStyle='#2a2521';g.fillRect(4,13,9,1);g.fillStyle='#a99a7c';g.fillRect(7,4,2,1);g.fillRect(7,6,2,1)}],
  panic:['#c9c4b0',g=>{g.fillRect(4,2,8,10);g.fillRect(5,12,6,2);g.fillStyle='#1d1a17';g.fillRect(5,5,2,3);g.fillRect(9,5,2,3);g.fillRect(6,10,4,3)}]
};
const icons={};
function icon(n){if(!icons[n]){const c=mkCanvas(16,16),g=c.getContext('2d');g.fillStyle=ICONS[n][0];ICONS[n][1](g);icons[n]=c.toDataURL()}return icons[n]}

function flush(){cache.forEach((v,k)=>{if(k.startsWith('sh'))cache.delete(k)})}
return{FOV,CAMH,scene,map,icon,flush,pixelate};
};
