// ===== frame designer =====
const hooks=new Set(),imgCache={};
// Heavy design assets load on demand: the emoji artwork and the 24 decorative fonts (only Figtree and the brand
// heading face load with the page). The emoji file name and the designer font link are filled in by scripts/build.mjs.
const _ld={};
function loadOnce(key,make){return _ld[key]||(_ld[key]=new Promise((ok,no)=>{const el=make();el.onload=()=>ok();el.onerror=()=>{delete _ld[key];no(new Error('Could not load '+key))};document.head.appendChild(el)}))}
const needEmoji=()=>window.EMOJI_SVG?Promise.resolve():loadOnce('emoji',()=>{const s=document.createElement('script');s.src='%%EMOJI_URL%%';return s});
const needFonts=()=>loadOnce('fonts',()=>{const l=document.createElement('link');l.rel='stylesheet';l.href='%%DFONTS%%';return l});
function designAssets(d){const it=(d&&d.items)||[];return {em:it.some(i=>i.kind==='emoji'),fs:[...new Set(it.filter(i=>i.kind==='text'&&i.font&&i.font!=='Figtree').map(i=>i.font))]}}
function ensureDesignAssets(d){const {em,fs}=designAssets(d),ps=[];if(em&&!window.EMOJI_SVG)ps.push(needEmoji());
 if(fs.length)ps.push(needFonts().then(()=>document.fonts?Promise.all(fs.map(f=>{const x=FONTS.find(y=>y[0]===f);return document.fonts.load(`${x?x[1]:'400'} 40px "${f}"`)})):null));
 return Promise.all(ps).catch(()=>{})}
const designReady=d=>{const {em,fs}=designAssets(d);return (!em||!!window.EMOJI_SVG)&&(!fs.length||(!!_ld.fonts&&(!document.fonts||fs.every(f=>document.fonts.check(`40px "${f}"`)))))};
function getImg(src){if(!src)return null;let im=imgCache[src];if(!im){im=new Image();im.onload=()=>hooks.forEach(f=>{try{f()}catch(e){}});im.src=src;imgCache[src]=im}return im.complete&&im.naturalWidth?im:null}
const SW=['#c0392b','#e2432f','#f08a24','#d4a017','#f5c542','#f06292','#7e57c2','#1f3a68','#2f80ed','#3f8496','#7ccdc0','#2e7d32','#1b5e20','#8d5a3b','#111111','#8a8a8a','#ffffff','#f7efe1'];
const FONTS=[['Figtree', '800'], ['Montserrat', '800'], ['Poppins', '700'], ['Bebas Neue', '400'], ['Righteous', '400'], ['Abril Fatface', '400'], ['Playfair Display', '700'], ['Cinzel', '700'], ['Pacifico', '400'], ['Lobster', '400'], ['Dancing Script', '700'], ['Great Vibes', '400'], ['Satisfy', '400'], ['Caveat', '700'], ['Indie Flower', '400'], ['Shadows Into Light', '400'], ['Permanent Marker', '400'], ['Amatic SC', '700'], ['Fredoka', '600'], ['Baloo 2', '800'], ['Comfortaa', '700'], ['Luckiest Guy', '400'], ['ZCOOL KuaiLe', '400'], ['Noto Sans SC', '700']];
const EMO=[['Christmas','🎄🎅🤶🦌⛄❄️🎁🔔🕯️⭐🌟🍪🥛🧦🎀🛷🧣🧤✨🍬'],['Chinese New Year','🧧🏮🐉🐲🍊🎊🎆🎇🀄🥟🍜🐍🐴🐎🪭🏯💰🪙🍡'],['Party','🎉🎈🎂🍰🧁🥳🍾🥂🎵🎶🎤🪅🎯🏆🥇👑🎟️🪩'],['Love','❤️🧡💛💚💙💜🩷🤍💕💖💗💘💝💞💌😍'],['Wedding & baby','💍💐👰🤵👶🍼🧸🕊️💒🎀🌹🫶'],['Faces','😀😃😄😁😆😊😇🙂😉😋😎🤩🥰😘🤗🤭😜🤪😺👻'],['Animals','🐶🐱🐭🐹🐰🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐦🐤🦄🐝🦋🐢🐙🐬🐳🦈🐠🦖🦕'],['Food','🍓🍒🍉🍑🍍🥭🍌🍎🍦🍩🍫🍭🧋☕🍕🍔🍟🍣🍤🥐'],['Nature','🌸🌺🌻🌷🌼🍀🌈☀️🌙☁️🌊🌴🍁🍂🌵🌿🍄⛅'],['Fun & sport','⚽🏀🏸🎾🏓🎮🎨🎭🎬📸🎧🎸🎹🚀🛹🎳'],['Travel & SG','🇸🇬✈️🚗🚌🚲🏖️🏝️🎡🏠🎓💼📚🗺️🧳'],['Hands','👍👏🙌✌️🤞👌🙏💪👋🤙']].map(([n,t])=>[n,[...new Intl.Segmenter().segment(t)].map(x=>x.segment)]);
// EMOJI_SVG lives in src/emoji.js (about 330 KB) and is loaded the first time stickers or an emoji design are needed.
const _emc={};const emoSrc=e=>{const E=window.EMOJI_SVG;if(!E){needEmoji();return null}return _emc[e]||(_emc[e]=E[e]?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(E[e]):null)};
const EMOJI_FONT='"Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif';
const EL=[
 ['star','Star','<path d="M50 6l13 29 31 3-24 21 7 31-27-16-27 16 7-31L6 38l31-3z" fill="C"/>'],
 ['heart','Heart','<path d="M50 88S10 62 10 34a20 20 0 0 1 40-6 20 20 0 0 1 40 6c0 28-40 54-40 54z" fill="C"/>'],
 ['snow','Snowflake','<g stroke="C" stroke-width="7" stroke-linecap="round" fill="none"><path d="M50 8v84M14 29l72 42M14 71l72-42"/><path d="M40 14l10 10 10-10M40 86l10-10 10 10M17 42l14-3-4-13M83 58l-14 3 4 13M17 58l14 3-4 13M83 42l-14-3 4-13"/></g>'],
 ['tree','Christmas tree','<path d="M50 6L26 38h12L18 64h16L12 86h76L66 64h16L62 38h12z" fill="C"/><rect x="43" y="86" width="14" height="10" fill="#8d5a3b"/><circle cx="50" cy="8" r="5" fill="#f5c542"/>'],
 ['gift','Gift','<rect x="12" y="38" width="76" height="52" rx="4" fill="C"/><rect x="8" y="28" width="84" height="16" rx="3" fill="C"/><rect x="45" y="28" width="10" height="62" fill="#fff" opacity=".85"/><path d="M50 28c-8-14-26-16-24-4 2 8 24 4 24 4zm0 0c8-14 26-16 24-4-2 8-24 4-24 4z" fill="none" stroke="C" stroke-width="6"/>'],
 ['bauble','Bauble','<circle cx="50" cy="58" r="34" fill="C"/><rect x="42" y="14" width="16" height="12" rx="2" fill="#d4a017"/><path d="M26 52q24 14 48 0" stroke="#fff" stroke-width="5" fill="none" opacity=".7"/><circle cx="38" cy="44" r="6" fill="#fff" opacity=".45"/>'],
 ['cane','Candy cane','<path d="M60 92V34a16 16 0 0 0-32 0" fill="none" stroke="C" stroke-width="14" stroke-linecap="round"/><path d="M60 92V34a16 16 0 0 0-32 0" fill="none" stroke="#fff" stroke-width="14" stroke-dasharray="7 9" stroke-linecap="butt" opacity=".9"/>'],
 ['holly','Holly','<path d="M48 52C34 28 14 30 8 40c8 0 10 6 6 12 8-2 12 4 10 10 10-6 18-4 24-10zM52 52c14-24 34-22 40-12-8 0-10 6-6 12-8-2-12 4-10 10-10-6-18-4-24-10z" fill="C"/><circle cx="44" cy="58" r="8" fill="#e2432f"/><circle cx="56" cy="58" r="8" fill="#e2432f"/><circle cx="50" cy="68" r="8" fill="#c0392b"/>'],
 ['lantern','Lantern','<rect x="38" y="6" width="24" height="10" rx="2" fill="#d4a017"/><ellipse cx="50" cy="50" rx="36" ry="34" fill="C"/><path d="M50 16v68M30 22q-10 28 0 56M70 22q10 28 0 56" stroke="#d4a017" stroke-width="3" fill="none"/><rect x="38" y="82" width="24" height="8" rx="2" fill="#d4a017"/><path d="M50 90v8" stroke="#d4a017" stroke-width="4"/>'],
 ['orange','Mandarin','<circle cx="50" cy="56" r="36" fill="C"/><path d="M50 22c4-10 16-14 26-10-6 10-16 12-26 10z" fill="#2e7d32"/><circle cx="38" cy="46" r="6" fill="#fff" opacity=".35"/>'],
 ['cracker','Firecracker','<rect x="34" y="26" width="32" height="64" rx="5" fill="C"/><rect x="34" y="40" width="32" height="6" fill="#d4a017"/><rect x="34" y="70" width="32" height="6" fill="#d4a017"/><path d="M50 26q0-12 12-16" stroke="#555" stroke-width="3" fill="none"/><path d="M64 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#f5c542"/>'],
 ['fu','Fu (blessing)','<rect x="20" y="20" width="60" height="60" transform="rotate(45 50 50)" fill="C"/><text x="50" y="64" font-size="40" text-anchor="middle" fill="#d4a017" font-weight="700">福</text>'],
 ['cloud','Lucky cloud','<path d="M22 70a16 16 0 0 1 4-31 22 22 0 0 1 42-6 18 18 0 0 1 12 37z" fill="C"/><path d="M34 58q8-10 16 0t16 0" stroke="#fff" stroke-width="4" fill="none" opacity=".8"/>'],
 ['balloon','Balloon','<ellipse cx="50" cy="40" rx="28" ry="34" fill="C"/><path d="M46 74h8l-4 6z" fill="C"/><path d="M50 80q-8 8 0 16" stroke="#555" stroke-width="2" fill="none"/><ellipse cx="40" cy="28" rx="6" ry="9" fill="#fff" opacity=".4"/>'],
 ['sparkle','Sparkle','<path d="M50 4q6 40 46 46-40 6-46 46-6-40-46-46 40-6 46-46z" fill="C"/>'],
 ['flower','Flower','<g fill="C"><circle cx="50" cy="26" r="17"/><circle cx="73" cy="43" r="17"/><circle cx="64" cy="70" r="17"/><circle cx="36" cy="70" r="17"/><circle cx="27" cy="43" r="17"/></g><circle cx="50" cy="50" r="13" fill="#f5c542"/>'],
 ['crown','Crown','<path d="M10 74L16 26l20 22 14-32 14 32 20-22 6 48z" fill="C"/><rect x="10" y="76" width="80" height="12" rx="3" fill="C"/><circle cx="50" cy="56" r="6" fill="#fff" opacity=".7"/>'],
 ['note','Music note','<path d="M40 74V20l44-10v54" fill="none" stroke="C" stroke-width="8"/><ellipse cx="30" cy="76" rx="14" ry="11" fill="C"/><ellipse cx="74" cy="66" rx="14" ry="11" fill="C"/>'],
 ['paw','Paw','<g fill="C"><ellipse cx="50" cy="66" rx="22" ry="18"/><ellipse cx="24" cy="42" rx="9" ry="12"/><ellipse cx="40" cy="26" rx="9" ry="12"/><ellipse cx="60" cy="26" rx="9" ry="12"/><ellipse cx="76" cy="42" rx="9" ry="12"/></g>'],
 ['confetti','Confetti','<g fill="C"><rect x="12" y="14" width="10" height="5" transform="rotate(30 17 16)"/><circle cx="48" cy="12" r="4"/><rect x="74" y="20" width="12" height="5" transform="rotate(-25 80 22)"/><circle cx="28" cy="46" r="4"/><rect x="58" y="44" width="11" height="5" transform="rotate(50 63 46)"/><circle cx="84" cy="58" r="4"/><rect x="18" y="76" width="12" height="5" transform="rotate(-40 24 78)"/><circle cx="52" cy="80" r="4"/><rect x="72" y="84" width="10" height="5" transform="rotate(20 77 86)"/></g>'],
];
const elSrc=(id,c)=>{const e=EL.find(x=>x[0]===id);return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 100 100">${e[2].replace(/"C"/g,'"'+c+'"')}</svg>`)};
const blankDesign=()=>({layout:'none',pos:'bottom',thick:.08,bh:.24,color:'#c0392b',img:null,items:[],strokes:[]});
function designFor(ev){if(!ev||ev.banner===false)return null;if(!ev.design&&ev.frame){ev.design={...blankDesign(),layout:'banner',color:ev.color||'#3f8496',items:[{id:'t1',kind:'text',text:ev.frame,font:'Figtree',color:'#ffffff',x:.5,y:.9,size:.085,rot:0}]}}return ev.design||null}
function itemSrc(it){return it.kind==='el'?elSrc(it.ref,it.color):it.ref}
function renderDesign(ctx,sp,d,cx,cy,s){if(!d)return;if(!designReady(d)){const k='d'+JSON.stringify(designAssets(d));if(!_ld[k])_ld[k]=ensureDesignAssets(d).then(()=>hooks.forEach(f=>{try{f()}catch(e){}}))}const P=sp.print*s,F=sp.face*s,fx=cx-F/2,fy=cy-F/2;
 ctx.save();ctx.beginPath();shapePath(ctx,sp,sp.print,cx,cy,s);ctx.clip();
 if(d.img){const im=getImg(d.img);if(im){const k=F*1.06,r=Math.max(k/im.naturalWidth,k/im.naturalHeight),w=im.naturalWidth*r,h=im.naturalHeight*r;ctx.drawImage(im,cx-w/2,cy-h/2,w,h)}}
 if(d.layout==='border'){const inner=sp.face*(1-2*d.thick);ctx.beginPath();shapePath(ctx,sp,sp.print,cx,cy,s);shapePath(ctx,sp,inner,cx,cy,s);ctx.fillStyle=d.color;ctx.fill('evenodd');
  ctx.beginPath();shapePath(ctx,sp,inner,cx,cy,s);ctx.strokeStyle='rgba(255,255,255,.75)';ctx.lineWidth=F*.008;ctx.stroke()}
 if(d.layout==='banner'){const h=d.bh*F,bot=d.pos!=='top',y0=bot?cy+F/2-h:cy-P/2,y1=bot?cy+P/2:cy-F/2+h;ctx.fillStyle=d.color;ctx.fillRect(cx-P/2,y0,P,y1-y0);
  ctx.fillStyle='rgba(255,255,255,.75)';ctx.fillRect(cx-P/2,bot?y0:y1-F*.008,P,F*.008)}
 ctx.lineCap='round';ctx.lineJoin='round';(d.strokes||[]).forEach(k=>{if(k.pts.length<1)return;ctx.strokeStyle=k.color;ctx.lineWidth=k.size*F;ctx.beginPath();k.pts.forEach(([x,y],i)=>i?ctx.lineTo(fx+x*F,fy+y*F):ctx.moveTo(fx+x*F,fy+y*F));if(k.pts.length===1)ctx.lineTo(fx+k.pts[0][0]*F+.1,fy+k.pts[0][1]*F);ctx.stroke()});
 (d.items||[]).forEach(it=>{ctx.save();ctx.translate(fx+it.x*F,fy+it.y*F);ctx.rotate((it.rot||0)*Math.PI/180);
  if(it.kind==='text'){const f=FONTS.find(x=>x[0]===it.font)||FONTS[0];ctx.font=`${f[1]} ${it.size*F}px "${f[0]}",system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
   const lines=String(it.text||'').split('\n'),lh=it.size*F*1.15,w=Math.max(1,...lines.map(l=>ctx.measureText(l).width));it._w=w/F;it._h=lh*lines.length/F;
   ctx.shadowColor='rgba(0,0,0,.35)';ctx.shadowBlur=it.size*F*.12;ctx.fillStyle=it.color;lines.forEach((l,i)=>ctx.fillText(l,0,(i-(lines.length-1)/2)*lh))}
  else if(it.kind==='emoji'){const z=it.w*F,src=emoSrc(it.ref),im=src&&getImg(src);it._w=it.w;it._h=it.w;if(im)ctx.drawImage(im,-z/2,-z/2,z,z);else if(!src){ctx.font=`${z}px ${EMOJI_FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(it.ref,0,z*.06)}}
  else{const im=getImg(itemSrc(it)),w=it.w*F,ar=im?im.naturalHeight/im.naturalWidth:1,h=w*ar;it._w=it.w;it._h=it.w*ar;if(im)ctx.drawImage(im,-w/2,-h/2,w,h)}
  ctx.restore()});ctx.restore()}
function sampleBg(ctx,W){const gr=ctx.createLinearGradient(0,0,0,W);gr.addColorStop(0,'#cfe6ee');gr.addColorStop(1,'#f4e9dc');ctx.fillStyle=gr;ctx.fillRect(0,0,W,W);
 ctx.fillStyle='#b9cdd3';ctx.beginPath();ctx.ellipse(W/2,W*.98,W*.34,W*.26,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#e8c4a6';ctx.beginPath();ctx.arc(W/2,W*.47,W*.15,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#4a3a30';ctx.beginPath();ctx.arc(W/2,W*.42,W*.155,Math.PI,0);ctx.fill()}
function removeBg(src,tol,mode,cb){const im=new Image();im.onload=()=>{const k=Math.min(1,1000/Math.max(im.width,im.height)),W=Math.round(im.width*k),H=Math.round(im.height*k),c=document.createElement('canvas');c.width=W;c.height=H;
 const x=c.getContext('2d');x.drawImage(im,0,0,W,H);const D=x.getImageData(0,0,W,H),a=D.data;
 const dist=(i,r,g,b)=>Math.sqrt((a[i]-r)**2+(a[i+1]-g)**2+(a[i+2]-b)**2);
 if(mode==='white'){for(let i=0;i<a.length;i+=4){const d=dist(i,255,255,255);if(d<tol)a[i+3]=Math.min(a[i+3],Math.round(255*Math.max(0,(d-tol*.6)/(tol*.4))))}}
 else{const cs=[0,W-1,(H-1)*W,(H-1)*W+W-1].map(p=>p*4);const ref=[0,1,2].map(j=>cs.reduce((s,p)=>s+a[p+j],0)/4);
  const seen=new Uint8Array(W*H),q=[];for(let i=0;i<W;i++){q.push(i,(H-1)*W+i)}for(let j=0;j<H;j++){q.push(j*W,j*W+W-1)}
  while(q.length){const p=q.pop();if(seen[p])continue;seen[p]=1;const d=dist(p*4,...ref);if(d>=tol)continue;a[p*4+3]=Math.round(255*Math.max(0,(d-tol*.6)/(tol*.4)));
   const xx=p%W,yy=(p/W)|0;if(xx>0)q.push(p-1);if(xx<W-1)q.push(p+1);if(yy>0)q.push(p-W);if(yy<H-1)q.push(p+W)}}
 x.putImageData(D,0,0);cb(c.toDataURL('image/png'))};im.src=src}
function readFile(f,cb){if(!f)return;const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const k=Math.min(1,1400/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);cb(c.toDataURL('image/png'))};im.src=r.result};r.readAsDataURL(f)}

function hsv2rgb(h,s,v){const f=n=>{const k=(n+h/60)%6;return Math.round(255*(v-v*s*Math.max(0,Math.min(k,4-k,1))))};return [f(5),f(3),f(1)]}
const rgb2hex=([r,g,b])=>'#'+[r,g,b].map(x=>x.toString(16).padStart(2,'0')).join('');
function hex2hsv(hex){const n=parseInt(hex.slice(1),16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),dd=mx-mn;let h=0;if(dd){h=mx===r?((g-b)/dd)%6:mx===g?(b-r)/dd+2:(r-g)/dd+4;h=(h*60+360)%360}return [h,mx?dd/mx:0,mx]}
let DZ=null;
function openDesigner({design,specKey,lockSpec,bg,title,onSave,saveLabel}){if(!window.EMOJI_SVG||!_ld.fonts){toast('Opening the designer…','spark');Promise.all([needEmoji(),needFonts()]).then(()=>openDesigner({design,specKey,lockSpec,bg,title,onSave,saveLabel})).catch(()=>toast('The designer could not load. Check your connection.','x'));return}
 const d=JSON.parse(JSON.stringify(design||blankDesign()));let hsv=hex2hsv(design&&design.color||'#c0392b'),cmode='sw',curFont='Figtree',cat='Christmas',spk=specKey||'r70',sel=null,tab='layout',drawMode=false,brush=.02,col=d.color,drag=null;const hist=[];
 const root=$('#dz');root.classList.add('on');
 root.innerHTML=`<div class="dzin"><div class="dzhead"><div style="flex:1"><span class="kicker">Frame designer</span><h2>${esc(title)}</h2></div>${lockSpec?'':`<label class="fld" style="flex:none;min-width:170px">Preview on<select id="dzSpec">${Object.entries(SPECS).map(([k,v])=>`<option value="${k}"${k===spk?' selected':''}>${esc(v.name)}</option>`).join('')}</select></label>`}<button class="btn ghost" id="dzCancel">Cancel</button><button class="btn p" id="dzSave">${I('check')}${esc(saveLabel||'Save frame')}</button></div>
 <div class="dzbody"><nav class="dzrail" aria-label="Design tools">${[['layout','Layout','layout'],['colour','Colours','palette'],['text','Text','type'],['stickers','Stickers','smile'],['draw','Draw','pen'],['logo','Logo','tag'],['image','Border image','image']].map(([k,v,ic])=>`<button data-t="${k}">${I(ic)}<span>${v}</span></button>`).join('')}</nav>
 <div class="dzstage"><div class="dzc"><canvas id="dzc"></canvas></div><p class="tip" id="dzTip"></p><div id="dzSel"></div></div>
 <div id="dzPanel" class="dzpanel"></div></div></div>`;
 const cv=$('#dzc'),D=480;cv.width=cv.height=D*(window.devicePixelRatio>1?2:1);
 const sp=()=>SPECS[spk],S_=()=>D/sp().print,F=()=>sp().face*S_(),fx=()=>D/2-F()/2;
 function redraw(){if(!root.classList.contains('on'))return;const x=cv.getContext('2d'),k=cv.width/D;x.setTransform(k,0,0,k,0,0);x.clearRect(0,0,D,D);
  if(bg)bg(x,D,sp());else sampleBg(x,D);renderDesign(x,sp(),d,D/2,D/2,S_());
  x.beginPath();x.rect(0,0,D,D);shapePath(x,sp(),sp().print,D/2,D/2,S_());x.fillStyle='rgba(18,24,26,.84)';x.fill('evenodd');
  if(sp().face<sp().print){x.beginPath();shapePath(x,sp(),sp().print,D/2,D/2,S_());shapePath(x,sp(),sp().face,D/2,D/2,S_());x.fillStyle='rgba(255,255,255,.28)';x.fill('evenodd')}
  x.beginPath();shapePath(x,sp(),sp().safe,D/2,D/2,S_());x.setLineDash([6,5]);x.lineWidth=1.5;x.strokeStyle='#FFA124';x.stroke();x.setLineDash([]);
  if(sel){const f=F(),w=(sel._w||.2)*f,h=(sel._h||.2)*f;x.save();x.translate(fx()+sel.x*f,fx()+sel.y*f);x.rotate((sel.rot||0)*Math.PI/180);x.strokeStyle='#2f80ed';x.lineWidth=1.5;x.setLineDash([5,4]);x.strokeRect(-w/2-6,-h/2-6,w+12,h+12);x.setLineDash([]);
   x.beginPath();x.moveTo(0,-h/2-6);x.lineTo(0,-h/2-26);x.stroke();x.fillStyle='#fff';x.lineWidth=2.5;x.beginPath();x.arc(0,-h/2-34,10,0,Math.PI*2);x.fill();x.stroke();x.beginPath();x.arc(0,-h/2-34,4.5,-2.6,1.4);x.stroke();
   x.fillStyle='#2f80ed';x.beginPath();x.arc(w/2+6,h/2+6,10,0,Math.PI*2);x.fill();x.strokeStyle='#fff';x.lineWidth=2;x.beginPath();x.moveTo(w/2+2,h/2+2);x.lineTo(w/2+10,h/2+10);x.stroke();x.restore()}}
 hooks.add(redraw);
 const P=e=>{const r=cv.getBoundingClientRect(),px=(e.clientX-r.left)*D/r.width,py=(e.clientY-r.top)*D/r.height;return {px,py,nx:(px-fx())/F(),ny:(py-fx())/F()}};
 const loc=(it,px,py)=>{const f=F(),cx=fx()+it.x*f,cy=fx()+it.y*f,a=-(it.rot||0)*Math.PI/180,dx=px-cx,dy=py-cy;return [dx*Math.cos(a)-dy*Math.sin(a),dx*Math.sin(a)+dy*Math.cos(a),cx,cy]};
 const hit=(px,py)=>{for(let i=d.items.length-1;i>=0;i--){const it=d.items[i],f=F(),w=(it._w||.2)*f,h=(it._h||.2)*f,[lx,ly]=loc(it,px,py);if(Math.abs(lx)<=w/2+10&&Math.abs(ly)<=h/2+10)return it}return null};
 const pts=new Map(),ang=(a,b)=>Math.atan2(b.py-a.py,b.px-a.px)*180/Math.PI,snap=r=>{r=((r+540)%360)-180;for(const s of [-180,-90,-45,0,45,90,180])if(Math.abs(r-s)<4)return s;return r};
 const clampSize=(it,v)=>it.kind==='text'?Math.max(.02,Math.min(.5,v)):Math.max(.03,Math.min(1.4,v));
 const startGesture=()=>{const [a,b]=[...pts.values()],base={d0:Math.max(1,Math.hypot(a.px-b.px,a.py-b.py)),a0:ang(a,b),mx:(a.nx+b.nx)/2,my:(a.ny+b.ny)/2};
  if(sel)drag={mode:'gesture',t:'item',...base,w0:sel.w,s0:sel.size,r0:sel.rot||0,x0:sel.x,y0:sel.y};else if(d.layout==='banner'||d.layout==='border')drag={mode:'gesture',t:'frame',...base,bh0:d.bh,th0:d.thick};else drag={mode:'none'}};
 cv.onpointerdown=e=>{e.preventDefault();cv.setPointerCapture(e.pointerId);const p=P(e);pts.set(e.pointerId,p);
  if(pts.size===2){if(drawMode&&drag&&drag.mode==='draw'){const k=d.strokes[d.strokes.length-1];if(k&&k.pts.length<6)d.strokes.pop()}if(!sel&&drag&&drag.mode==='tap'&&drag.hit)sel=drag.hit;startGesture();renderSel();redraw();return}
  if(pts.size>2)return;
  if(drawMode){d.strokes.push({color:col,size:brush,pts:[[p.nx,p.ny]]});hist.push('stroke');drag={mode:'draw'};redraw();return}
  if(sel){const f=F(),w=(sel._w||.2)*f,h=(sel._h||.2)*f,[lx,ly,cx,cy]=loc(sel,p.px,p.py);
   if(Math.hypot(lx,ly+h/2+34)<18){drag={mode:'rotate',cx,cy,a0:Math.atan2(p.py-cy,p.px-cx)*180/Math.PI,r0:sel.rot||0};return}
   if(Math.hypot(lx-(w/2+6),ly-(h/2+6))<20){drag={mode:'scale',cx,cy,d0:Math.max(1,Math.hypot(p.px-cx,p.py-cy)),w0:sel.w,s0:sel.size};return}}
  const h=hit(p.px,p.py);if(h){sel=h;drag={mode:'move',ox:p.nx-sel.x,oy:p.ny-sel.y};buzz&&buzz(6)}else drag={mode:'tap',px:p.px,py:p.py};renderSel();redraw()};
 cv.onpointermove=e=>{if(!drag||!pts.has(e.pointerId))return;const p=P(e);pts.set(e.pointerId,p);
  if(drag.mode==='draw'){d.strokes[d.strokes.length-1].pts.push([p.nx,p.ny])}
  else if(drag.mode==='tap'){if(Math.hypot(p.px-drag.px,p.py-drag.py)>6)drag.mode='none'}
  else if(drag.mode==='move'&&sel){sel.x=p.nx-drag.ox;sel.y=p.ny-drag.oy}
  else if(drag.mode==='scale'&&sel){const r=Math.hypot(p.px-drag.cx,p.py-drag.cy)/drag.d0;if(sel.kind==='text')sel.size=clampSize(sel,drag.s0*r);else sel.w=clampSize(sel,drag.w0*r);syncSel()}
  else if(drag.mode==='rotate'&&sel){sel.rot=snap(drag.r0+Math.atan2(p.py-drag.cy,p.px-drag.cx)*180/Math.PI-drag.a0);syncSel()}
  else if(drag.mode==='gesture'&&pts.size===2){const [a,b]=[...pts.values()],r=Math.hypot(a.px-b.px,a.py-b.py)/drag.d0,da=ang(a,b)-drag.a0;
   if(drag.t==='item'&&sel){if(sel.kind==='text')sel.size=clampSize(sel,drag.s0*r);else sel.w=clampSize(sel,drag.w0*r);sel.rot=snap(drag.r0+da);sel.x=drag.x0+(a.nx+b.nx)/2-drag.mx;sel.y=drag.y0+(a.ny+b.ny)/2-drag.my;syncSel()}
   else if(drag.t==='frame'){if(d.layout==='banner')d.bh=Math.max(.12,Math.min(.5,drag.bh0*r));else d.thick=Math.max(.03,Math.min(.2,drag.th0*r));const sl=$('#dzBh')||$('#dzTh');if(sl)sl.value=d.layout==='banner'?d.bh:d.thick}}
  redraw()};
 cv.onpointerup=cv.onpointercancel=e=>{pts.delete(e.pointerId);
  if(drag&&drag.mode==='tap'&&!pts.size&&e.type==='pointerup'){sel=null;renderSel();redraw()}
  if(drag&&drag.mode==='gesture'&&pts.size===1&&sel){const q=[...pts.values()][0];drag={mode:'move',ox:q.nx-sel.x,oy:q.ny-sel.y}}else if(drag&&drag.mode==='gesture'&&pts.size===1)drag={mode:'none'};
  if(!pts.size)drag=null};
 cv.onwheel=e=>{if(!sel&&d.layout!=='banner')return;e.preventDefault();if(!sel){d.bh=Math.max(.12,Math.min(.5,d.bh*Math.exp(-e.deltaY*.004)));redraw();return}
  if(e.shiftKey||e.altKey)sel.rot=snap((sel.rot||0)+e.deltaY*.25);else{const k=Math.exp(-e.deltaY*(e.ctrlKey?.012:.003));if(sel.kind==='text')sel.size=clampSize(sel,sel.size*k);else sel.w=clampSize(sel,sel.w*k)}syncSel();redraw()};
 if(!root._nz){root._nz=1;['gesturestart','gesturechange'].forEach(t=>root.addEventListener(t,e=>e.preventDefault()))}
 function add(it){it.id=Math.random().toString(36).slice(2,8);if(it.kind==='emoji'||it.kind==='el'){it.x+=(Math.random()-.5)*.5;it.y+=Math.random()*.1}it.rot=0;d.items.push(it);hist.push('item');sel=it;drawMode=false;renderSel();renderPanel();redraw()}
 function syncSel(){const s=$('#dzSize'),r=$('#dzRot');if(s&&sel)s.value=sel.kind==='text'?sel.size:sel.w;if(r&&sel)r.value=Math.round(sel.rot||0)}
 function renderSel(){const box=$('#dzSel');if(!sel){box.innerHTML='';return}
  box.innerHTML=`<div class="selbar"><span class="chip">${sel.kind==='text'?'Text':sel.kind==='logo'?'Logo':sel.kind==='emoji'?'Emoji':'Sticker'}</span><label class="mini">${I('zoom')}<input type="range" id="dzSize" min="${sel.kind==='text'?.02:.04}" max="${sel.kind==='text'?.4:1.2}" step="0.005" value="${sel.kind==='text'?sel.size:sel.w}" aria-label="Size"></label><label class="mini">${I('rotate')}<input type="range" id="dzRot" min="-180" max="180" step="1" value="${sel.rot||0}" aria-label="Rotate"></label>
  <button class="ibtn" id="dzFront" title="Bring to front" aria-label="Bring to front">${I('layers')}</button><button class="ibtn" id="dzDup" title="Duplicate" aria-label="Duplicate">${I('copy')}</button><button class="ibtn danger" id="dzDel" title="Delete" aria-label="Delete">${I('trash')}</button></div>`;
  $('#dzSize').oninput=e=>{if(sel.kind==='text')sel.size=+e.target.value;else sel.w=+e.target.value;redraw()};$('#dzRot').oninput=e=>{sel.rot=+e.target.value;redraw()};
  $('#dzFront').onclick=()=>{d.items=d.items.filter(i=>i!==sel).concat(sel);redraw()};
  $('#dzDup').onclick=()=>{const c=JSON.parse(JSON.stringify(sel));c.x+=.06;c.y+=.06;add(c)};
  $('#dzDel').onclick=()=>{d.items=d.items.filter(i=>i!==sel);sel=null;renderSel();renderPanel();redraw()}}
 function renderPanel(){$$('.dzrail [data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===tab));const pn=$('#dzPanel');$('#dzTip').textContent=drawMode?'Draw mode: drag on the keepsake to draw. Switch it off to move items.':(matchMedia('(pointer:coarse)').matches?'Tap to select · drag to move · two fingers: pinch to resize, twist to rotate'+(d.layout==='banner'?' · pinch the banner to make it taller or shorter':''):'Click to select · drag to move · drag the corner handle to resize, the top handle to rotate · scroll to resize, Shift+scroll to rotate');
  if(tab==='layout'){pn.innerHTML=`<h3>Frame style</h3><div class="seg">${[['none','None'],['border','Full border'],['banner','Banner']].map(([k,v])=>`<button class="btn" data-l="${k}" aria-pressed="${d.layout===k}">${v}</button>`).join('')}</div>
   ${d.layout==='banner'?`<h3 style="margin-top:14px">Banner position</h3><div class="seg">${[['top','Top'],['bottom','Bottom']].map(([k,v])=>`<button class="btn" data-pos="${k}" aria-pressed="${d.pos===k}">${v}</button>`).join('')}</div><label style="margin-top:12px">Banner height<input type="range" id="dzBh" min=".12" max=".5" step=".01" value="${d.bh}"></label>`:''}
   ${d.layout==='border'?`<label style="margin-top:12px">Border thickness<input type="range" id="dzTh" min=".03" max=".2" step=".005" value="${d.thick}"></label>`:''}
   <p class="mut" style="margin-top:12px">Faces stay inside the orange line, so keep text and stickers near the edge.</p>`;
   $$('[data-l]').forEach(b=>b.onclick=()=>{d.layout=b.dataset.l;if(d.layout==='banner'&&!d.items.some(i=>i.kind==='text'))add({kind:'text',text:'Your text here',font:'Figtree',color:'#ffffff',x:.5,y:d.pos==='top'?.1:.9,size:.08});renderPanel();redraw()});
   $$('[data-pos]').forEach(b=>b.onclick=()=>{const old=d.pos;d.pos=b.dataset.pos;if(old!==d.pos)d.items.forEach(i=>{if(i.kind==='text'&&(old==='bottom'?i.y>.7:i.y<.3))i.y=1-i.y});renderPanel();redraw()});
   const bh=$('#dzBh');if(bh)bh.oninput=e=>{d.bh=+e.target.value;redraw()};const th=$('#dzTh');if(th)th.oninput=e=>{d.thick=+e.target.value;redraw()}}
  if(tab==='colour'){const target=sel?(sel.kind==='logo'||sel.kind==='emoji'?'drawing colour':'selected '+(sel.kind==='text'?'text':'sticker')):'border and banner';
   pn.innerHTML=`<h3>Colours</h3><p class="mut" style="margin:0 0 12px">Painting: <b>${target}</b>. Also sets your drawing colour.</p>
   <div class="seg"><button data-cm="sw" aria-pressed="${cmode==='sw'}">${I('grid')}Swatches</button><button data-cm="wh" aria-pressed="${cmode==='wh'}">${I('palette')}Colour wheel</button></div>
   ${cmode==='sw'?`<div class="sw" style="margin-top:14px">${SW.map(c=>`<button data-c="${c}" style="background:${c}" aria-label="${c}" aria-pressed="${c.toLowerCase()===col.toLowerCase()}"></button>`).join('')}</div>`
   :`<div class="wheel"><canvas id="whc" width="440" height="440" aria-label="Colour wheel"></canvas><span class="knob" id="knob"></span></div><label class="fld">Brightness<input type="range" id="whv" min="0" max="1" step="0.01" value="${hsv[2]}" class="bright"></label>`}
   <div class="hexrow"><span class="hexsw" id="hexsw" style="background:${col}"></span><label class="fld" style="flex:1;margin:0">Hex code<input id="hex" value="${col.toUpperCase()}" maxlength="7" spellcheck="false" autocomplete="off"></label><button class="btn" id="hexGo">Apply</button></div><p class="err" id="hexErr" style="min-height:0"></p>`;
   const paint=(c,full)=>{col=c;hsv=hex2hsv(c);if(sel){if(sel.kind!=='logo'&&sel.kind!=='emoji')sel.color=c}else d.color=c;if(full)renderPanel();else{$('#hexsw').style.background=c;const hx=$('#hex');if(document.activeElement!==hx)hx.value=c.toUpperCase();$('#hexErr').textContent=''}redraw()};
   $$('[data-cm]').forEach(b=>b.onclick=()=>{cmode=b.dataset.cm;renderPanel()});
   $$('[data-c]').forEach(b=>b.onclick=()=>paint(b.dataset.c,true));
   const tryHex=v=>{v=v.trim();if(!v.startsWith('#'))v='#'+v;if(/^#[0-9a-fA-F]{3}$/.test(v))v='#'+[...v.slice(1)].map(x=>x+x).join('');if(/^#[0-9a-fA-F]{6}$/.test(v)){paint(v.toLowerCase(),cmode==='sw');if(cmode==='wh')placeKnob();return true}return false};
   $('#hex').oninput=e=>{const v=e.target.value.trim();$('#hexsw').style.background=/^#?[0-9a-fA-F]{6}$/.test(v)?(v[0]==='#'?v:'#'+v):$('#hexsw').style.background;if(/^#?[0-9a-fA-F]{6}$/.test(v))tryHex(v)};
   $('#hex').onkeydown=e=>{if(e.key==='Enter'&&!tryHex(e.target.value))$('#hexErr').textContent='Use 6 characters, e.g. #3F8496'};
   $('#hexGo').onclick=()=>{if(!tryHex($('#hex').value))$('#hexErr').textContent='Use 6 characters, e.g. #3F8496'};
   if(cmode==='wh'){const wc=$('#whc'),W=wc.width,R=W/2;
    const paintWheel=()=>{const x=wc.getContext('2d'),img=x.createImageData(W,W),a=img.data;for(let yy=0;yy<W;yy++)for(let xx=0;xx<W;xx++){const dx=xx-R,dy=yy-R,r=Math.hypot(dx,dy);if(r>R)continue;const h=(Math.atan2(dy,dx)*180/Math.PI+360)%360,[rr,gg,bb]=hsv2rgb(h,r/R,hsv[2]),p=(yy*W+xx)*4;a[p]=rr;a[p+1]=gg;a[p+2]=bb;a[p+3]=r>R-1.5?Math.round(255*(R-r)/1.5):255}x.putImageData(img,0,0)};
    window.placeKnob=()=>{const k=$('#knob');if(!k)return;const ang=hsv[0]*Math.PI/180,r=hsv[1]*50;k.style.left=(50+Math.cos(ang)*r)+'%';k.style.top=(50+Math.sin(ang)*r)+'%';k.style.background=col};
    paintWheel();placeKnob();
    const pick=e=>{const b=wc.getBoundingClientRect(),dx=(e.clientX-b.left)/b.width*2-1,dy=(e.clientY-b.top)/b.height*2-1;hsv[0]=(Math.atan2(dy,dx)*180/Math.PI+360)%360;hsv[1]=Math.min(1,Math.hypot(dx,dy));if(hsv[2]<.15)hsv[2]=1,$('#whv').value=1,paintWheel();const c=rgb2hex(hsv2rgb(...hsv));const keep=[...hsv];paint(c,false);hsv=keep;placeKnob()};
    let dn=false;wc.onpointerdown=e=>{dn=true;wc.setPointerCapture(e.pointerId);pick(e)};wc.onpointermove=e=>{if(dn)pick(e)};wc.onpointerup=wc.onpointercancel=()=>dn=false;
    $('#whv').oninput=e=>{hsv[2]=+e.target.value;paintWheel();const keep=[...hsv];paint(rgb2hex(hsv2rgb(...hsv)),false);hsv=keep;placeKnob()}}
  }
  if(tab==='text'){const t=sel&&sel.kind==='text'?sel:null;pn.innerHTML=`<h3>${t?'Edit text':'Add text'}</h3><label>Text<textarea id="dzTx" rows="2" maxlength="60">${esc(t?t.text:'')}</textarea></label>
   <p class="mut" style="margin:10px 0 6px">Font (${FONTS.length} styles)</p><div class="fonts">${FONTS.map(f=>`<button data-f="${f[0]}" aria-pressed="${(t?t.font:curFont)===f[0]}" style="font-family:'${f[0]}',sans-serif;font-weight:${f[1]}">${f[0].includes('SC')||f[0].includes('ZCOOL')?'新年快乐':'Merry'}<small>${f[0]}</small></button>`).join('')}</div>
   ${t?'<p class="mut">Changes show live. Use Colours to recolour it.</p>':'<button class="btn p" id="dzAddT" style="margin-top:10px;width:100%">Add text</button>'}`;
   $$('[data-f]').forEach(b=>b.onclick=()=>{const f=b.dataset.f;curFont=f;if(t)t.font=f;document.fonts&&document.fonts.load(`20px "${f}"`,'Merry新年').then(redraw);renderPanel();redraw()});
   if(t){$('#dzTx').oninput=e=>{t.text=e.target.value;redraw()}}
   else $('#dzAddT').onclick=()=>{const tx=$('#dzTx').value.trim()||'Your text';const fo=curFont;add({kind:'text',text:tx,font:fo,color:d.layout==='banner'?'#ffffff':col,x:.5,y:d.layout==='banner'?(d.pos==='top'?d.bh/2:1-d.bh/2):.88,size:.08});document.fonts&&document.fonts.load(`20px "${fo}"`).then(redraw)}}
  if(tab==='stickers'){const total=EMO.reduce((n,c)=>n+c[1].length,0)+EL.length;pn.innerHTML=`<h3>Stickers & emoji <span class="mut">· ${total} to choose from</span></h3><div class="cats">${['Shapes',...EMO.map(c=>c[0])].map(c=>`<button class="btn sm" data-cat="${c}" aria-pressed="${c===cat}">${c}</button>`).join('')}</div>
   ${cat==='Shapes'?`<p class="mut">Shapes take the colour you pick in Colours.</p><div class="els">${EL.map(e=>`<button data-el="${e[0]}" title="${e[1]}" aria-label="${e[1]}"><img src="${elSrc(e[0],col==='#ffffff'?'#3f8496':col)}" alt=""></button>`).join('')}</div>`:`<div class="emos">${EMO.find(c=>c[0]===cat)[1].map(e=>`<button data-em="${e}" aria-label="${e}"><img src="${emoSrc(e)}" alt="" loading="lazy"></button>`).join('')}</div><p class="mut" style="font-size:12px;margin-top:10px">Emoji graphics: Twemoji, CC BY 4.0</p>`}`;
   $$('[data-cat]').forEach(b=>b.onclick=()=>{cat=b.dataset.cat;renderPanel()});
   $$('[data-el]').forEach(b=>b.onclick=()=>add({kind:'el',ref:b.dataset.el,color:col,x:.5,y:.2,w:.2}));
   $$('[data-em]').forEach(b=>b.onclick=()=>add({kind:'emoji',ref:b.dataset.em,x:.5,y:.2,w:.16}))}
  if(tab==='draw'){pn.innerHTML=`<h3>Draw</h3><button class="btn ${drawMode?'p':''}" id="dzDm" style="width:100%">${I('pen')}${drawMode?'Drawing is on (tap to stop)':'Start drawing'}</button>
   <label style="margin-top:10px">Brush size<input type="range" id="dzBr" min=".005" max=".06" step=".001" value="${brush}"></label><p class="mut">Brush colour: <span style="display:inline-block;width:16px;height:16px;border-radius:4px;vertical-align:-3px;background:${col};border:1px solid var(--line)"></span> (change in Colours)</p>
   <div class="row"><button class="btn" id="dzUndo">Undo last line</button><button class="btn" id="dzClr">Clear drawing</button></div>`;
   $('#dzDm').onclick=()=>{drawMode=!drawMode;sel=null;renderSel();renderPanel();redraw()};$('#dzBr').oninput=e=>brush=+e.target.value;
   $('#dzUndo').onclick=()=>{d.strokes.pop();redraw()};$('#dzClr').onclick=()=>{d.strokes=[];redraw()}}
  if(tab==='logo'){const l=sel&&sel.kind==='logo'?sel:null;pn.innerHTML=`<h3>Logo</h3><label class="drop sm">${I('upload')}<b>Upload a logo</b><span>PNG or JPG</span><input type="file" accept="image/*" id="dzLogo"></label>
   ${l?`<h3 style="margin-top:14px">Remove background</h3><p class="mut">Works best on logos with a plain background.</p><label>Strength<input type="range" id="dzTol" min="15" max="160" value="${l.tol||60}"></label><div class="row"><button class="btn p" id="dzRb">Remove background</button><button class="btn" id="dzRs">Restore original</button></div>`:'<p class="mut" style="margin-top:10px">After uploading, drag it into place and resize with the handle.</p>'}`;
   $('#dzLogo').onchange=e=>readFile(e.target.files[0],u=>add({kind:'logo',ref:u,orig:u,x:.5,y:.15,w:.3}));
   if(l){$('#dzTol').oninput=e=>l.tol=+e.target.value;$('#dzRb').onclick=()=>removeBg(l.orig,l.tol||60,'edges',u=>{l.ref=u;redraw();toast('Background removed.')});$('#dzRs').onclick=()=>{l.ref=l.orig;redraw()}}}
  if(tab==='image'){pn.innerHTML=`<h3>Border image</h3><p class="mut">Already have a Christmas or CNY frame? Upload it and it fills the front of the keepsake. A PNG with a see-through centre works best.</p>
   <label class="drop sm">${I('upload')}<b>Upload border image</b><span>PNG with a see-through centre works best</span><input type="file" accept="image/*" id="dzImg"></label>
   ${d.img?`<div class="row" style="margin-top:10px"><button class="btn" id="dzWh">Make white areas see-through</button><button class="btn" id="dzImgX">Remove image</button></div>`:''}`;
   $('#dzImg').onchange=e=>readFile(e.target.files[0],u=>{d.img=u;d.imgOrig=u;renderPanel();redraw()});
   if(d.img){$('#dzWh').onclick=()=>removeBg(d.imgOrig||d.img,70,'white',u=>{d.img=u;redraw();toast('White areas are now see-through.')});$('#dzImgX').onclick=()=>{d.img=null;d.imgOrig=null;renderPanel();redraw()}}}
 }
 $$('.dzrail [data-t]').forEach(b=>b.onclick=()=>{tab=b.dataset.t;if(tab!=='draw')drawMode=false;renderPanel();redraw()});
 const sel2=$('#dzSpec');if(sel2)sel2.onchange=e=>{spk=e.target.value;redraw()};
 const close=()=>{hooks.delete(redraw);root.classList.remove('on');root.innerHTML=''};
 $('#dzCancel').onclick=close;$('#dzSave').onclick=()=>{d.items.forEach(i=>{delete i._w;delete i._h});onSave(d.layout==='none'&&!d.items.length&&!d.strokes.length&&!d.img?null:d);close()};
 renderPanel();redraw();if(document.fonts)document.fonts.ready.then(redraw)}
function thumb(cv,sp,d){const x=cv.getContext('2d'),W=cv.width,s=W/sp.print;x.clearRect(0,0,W,W);x.save();x.beginPath();shapePath(x,sp,sp.print,W/2,W/2,s);x.clip();sampleBg(x,W);x.restore();renderDesign(x,sp,d,W/2,W/2,s)}

