// ===== Snavvo public site =====
let _u=0;const uid=()=>'a'+(++_u);
function scene(i,id){i=i%6;
 if(i===0)return `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb36b"/><stop offset="1" stop-color="#ff7a8a"/></linearGradient></defs><rect width="100" height="100" fill="url(#${id}s)"/><circle cx="66" cy="40" r="13" fill="#ffe08a"/><rect y="56" width="100" height="20" fill="#3aa6c7"/><path d="M0 62h100M0 69h100" stroke="#fff" stroke-opacity=".5" stroke-dasharray="6 5"/><rect y="76" width="100" height="24" fill="#f3d49a"/><path d="M22 76c2-10 6-14 10-16-6 6-7 10-7 16z" fill="#2e7d32"/><rect x="25" y="62" width="2.5" height="15" fill="#7a5230"/>`;
 if(i===1)return `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fcbef"/><stop offset="1" stop-color="#e8f6ff"/></linearGradient></defs><rect width="100" height="100" fill="url(#${id}s)"/><path d="M-5 80L32 32l22 28 14-16 37 36z" fill="#4f7d8a"/><path d="M32 32l9 12-6-2-5 6-4-8z" fill="#fff"/><path d="M40 100L72 52l33 48z" fill="#2f5f6d"/><rect y="86" width="100" height="14" fill="#7cb87a"/>`;
 if(i===2)return `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2a52"/><stop offset="1" stop-color="#4a3f7e"/></linearGradient></defs><rect width="100" height="100" fill="url(#${id}s)"/><circle cx="76" cy="22" r="8" fill="#fff3c4"/><g fill="#0f1730"><rect x="6" y="52" width="14" height="48"/><rect x="22" y="38" width="12" height="62"/><rect x="36" y="58" width="16" height="42"/><rect x="54" y="30" width="10" height="70"/><path d="M54 30l5-10 5 10z"/><rect x="66" y="48" width="14" height="52"/><rect x="82" y="60" width="16" height="40"/></g><g fill="#ffd36b">${[[9,58],[13,66],[25,44],[28,54],[25,64],[40,64],[46,72],[57,40],[57,52],[60,64],[70,54],[74,64],[86,66],[92,74]].map(([x,y])=>`<rect x="${x}" y="${y}" width="3" height="3"/>`).join('')}</g>`;
 if(i===3)return `<rect width="100" height="100" fill="#f7d6c8"/><circle cx="82" cy="18" r="22" fill="#fbe7de"/><g><path d="M8 100c0-20 10-30 22-30s22 10 22 30z" fill="#FFA124"/><circle cx="30" cy="52" r="13" fill="#8a5a44"/><path d="M17 50c2-12 24-14 26 0-6-6-18-6-26 0z" fill="#2b1d16"/></g><g><path d="M48 100c0-24 12-36 26-36s26 12 26 36z" fill="#e2432f"/><circle cx="74" cy="44" r="15" fill="#c48b6a"/><path d="M59 42c2-16 28-16 30 0-4-8-24-8-30 0z" fill="#3b2a20"/></g><g><path d="M34 100c0-14 7-20 15-20s15 6 15 20z" fill="#f5c542"/><circle cx="49" cy="70" r="9" fill="#e0a882"/></g>`;
 if(i===4)return `<rect width="100" height="100" fill="#ffe7a3"/><ellipse cx="26" cy="40" rx="11" ry="20" fill="#8a5a3a" transform="rotate(-18 26 40)"/><ellipse cx="74" cy="40" rx="11" ry="20" fill="#8a5a3a" transform="rotate(18 74 40)"/><circle cx="50" cy="56" r="28" fill="#c58b5a"/><ellipse cx="50" cy="68" rx="15" ry="11" fill="#f3d6b8"/><circle cx="40" cy="52" r="4" fill="#1b1b1b"/><circle cx="60" cy="52" r="4" fill="#1b1b1b"/><ellipse cx="50" cy="63" rx="5" ry="3.5" fill="#1b1b1b"/><path d="M47 72q3 8 6 0" fill="#f06292"/>`;
 return `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9f2dc"/><stop offset="1" stop-color="#9fd8a8"/></linearGradient></defs><rect width="100" height="100" fill="url(#${id}s)"/>${[[22,30,'#f06292'],[62,22,'#f5c542'],[78,56,'#e2432f'],[36,64,'#7e57c2'],[56,80,'#f06292'],[16,82,'#f5c542']].map(([x,y,c])=>`<g transform="translate(${x} ${y})"><circle r="4" cx="0" cy="-6" fill="${c}"/><circle r="4" cx="6" cy="0" fill="${c}"/><circle r="4" cx="0" cy="6" fill="${c}"/><circle r="4" cx="-6" cy="0" fill="${c}"/><circle r="3" fill="#fff3c4"/></g>`).join('')}`}
const ph=(i,shape,x,y,s)=>{const id=uid();const clip=shape==='sq'?`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s*.12}"/>`:`<circle cx="${x+s/2}" cy="${y+s/2}" r="${s/2}"/>`;
 return `<defs><clipPath id="${id}c">${clip}</clipPath></defs><g clip-path="url(#${id}c)"><g transform="translate(${x} ${y}) scale(${s/100})">${scene(i,id)}</g></g>`};
const ART={
 sq:i=>`<svg viewBox="0 0 120 120">${ph(i,'sq',6,6,108)}<rect x="6" y="6" width="108" height="108" rx="13" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="2"/><rect x="10" y="10" width="100" height="40" rx="10" fill="#fff" opacity=".12"/></svg>`,
 rd:i=>`<svg viewBox="0 0 120 120">${ph(i,'rd',6,6,108)}<circle cx="60" cy="60" r="53" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="2"/><ellipse cx="44" cy="30" rx="26" ry="12" fill="#fff" opacity=".18" transform="rotate(-25 44 30)"/></svg>`,
 badge:i=>`<svg viewBox="0 0 120 120"><rect x="88" y="22" width="30" height="4" rx="2" fill="#9aa5a8"/>${ph(i,'rd',6,6,108)}<circle cx="60" cy="60" r="53" fill="none" stroke="#c9d1d3" stroke-width="3"/><ellipse cx="42" cy="28" rx="28" ry="13" fill="#fff" opacity=".35" transform="rotate(-28 42 28)"/></svg>`,
 mirror:i=>{const id=uid();return `<svg viewBox="0 0 220 120"><defs><linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f7f8"/><stop offset=".5" stop-color="#bfcbcf"/><stop offset="1" stop-color="#eef2f3"/></linearGradient></defs>${ph(i,'rd',6,8,104)}<circle cx="58" cy="60" r="52" fill="none" stroke="#d3dadc" stroke-width="3"/><rect x="106" y="52" width="10" height="16" rx="3" fill="#b7c2c5"/><circle cx="164" cy="60" r="52" fill="#d3dadc"/><circle cx="164" cy="60" r="46" fill="url(#${id}m)"/><path d="M140 40l30 -12M134 58l46 -22M150 84l34 -18" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/></svg>`},
 opener:i=>`<svg viewBox="0 0 120 160"><path d="M30 92h60v46a14 14 0 0 1-14 14H44a14 14 0 0 1-14-14z" fill="#b9c4c7"/><path d="M44 118h32v14a8 8 0 0 1-8 8H52a8 8 0 0 1-8-8z" fill="#f2f5f5"/><path d="M30 100h60" stroke="#8d9a9e" stroke-width="2"/>${ph(i,'rd',8,4,104)}<circle cx="60" cy="56" r="51" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="2"/></svg>`,
 key:i=>`<svg viewBox="0 0 120 170"><circle cx="60" cy="24" r="17" fill="none" stroke="#a9b4b7" stroke-width="5"/><g fill="none" stroke="#a9b4b7" stroke-width="4"><ellipse cx="60" cy="48" rx="5" ry="8"/><ellipse cx="60" cy="61" rx="5" ry="8"/></g><circle cx="60" cy="72" r="6" fill="none" stroke="#a9b4b7" stroke-width="4"/>${ph(i,'rd',14,74,92)}<circle cx="60" cy="120" r="45" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="2"/></svg>`,
 gallery:()=>`<svg viewBox="0 0 320 190"><rect x="2" y="2" width="316" height="186" rx="18" fill="#e9eff0"/><rect x="2" y="2" width="316" height="186" rx="18" fill="none" stroke="#d6dfe0"/>${[['sq',0,18,18,70,-5],['rd',1,96,12,66,4],['sq',3,170,20,64,6],['rd',4,240,16,62,-6],['rd',2,30,104,66,6],['sq',5,108,98,72,-3],['sq',1,192,102,62,4],['rd',3,252,100,58,-4]].map(([s,i,x,y,w,r])=>`<g transform="rotate(${r} ${x+w/2} ${y+w/2})" filter="drop-shadow(0 4px 4px rgba(0,0,0,.18))">${ph(i,s,x,y,w)}</g>`).join('')}</svg>`,
 nfc:()=>`<svg viewBox="0 0 460 330"><rect x="210" y="10" width="180" height="310" rx="30" fill="#14191b"/><rect x="220" y="24" width="160" height="282" rx="22" fill="#f4f7f7"/><rect x="270" y="30" width="60" height="8" rx="4" fill="#14191b"/><text x="236" y="64" font-family="Figtree,sans-serif" font-weight="800" font-size="13" fill="#14191b">Bali trip 2026</text><text x="236" y="80" font-family="Figtree,sans-serif" font-size="10" fill="#7b8588">248 photos · shared album</text>${[0,1,2,3,4,5,0,3,1].map((i,k)=>ph(i,'sq',236+(k%3)*44,92+Math.floor(k/3)*44,40)).join('')}<g transform="translate(40 120) rotate(-14)"><circle cx="70" cy="20" r="14" fill="none" stroke="#a9b4b7" stroke-width="5"/><ellipse cx="70" cy="42" rx="4" ry="7" fill="none" stroke="#a9b4b7" stroke-width="4"/>${ph(0,'rd',22,50,96)}<circle cx="70" cy="98" r="47" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="2"/></g><g fill="none" stroke="#FFA124" stroke-width="5" stroke-linecap="round"><path d="M170 150a40 40 0 0 1 0 56"/><path d="M186 136a62 62 0 0 1 0 84" opacity=".6"/><path d="M202 122a84 84 0 0 1 0 112" opacity=".3"/></g></svg>`};
function renderSiteArt(){$$('#site [data-art]').forEach(el=>{if(el.dataset.done)return;const [k,i]=el.dataset.art.split(':');el.innerHTML=ART[k](+i||0);el.dataset.done=1})}
const SITE_PAGES=['home','act','story','shop','pricing','login','account'];
const SITE_TITLES={act:'Event activations · Snavvo',story:'Our story · Snavvo',shop:'Shop · Snavvo',pricing:'Pricing · Snavvo',login:'Login · Snavvo',account:'My account · Snavvo'};
function showSite(pg){document.body.classList.add('sitemode');document.body.classList.remove('guestmode','preview','kiosk','fromsite','online','navopen');
 if(pg==='login'&&CLOUD.user){location.hash='account';return}
 SITE_PAGES.forEach(k=>{const e=$('#sp-'+k);if(e)e.hidden=k!==pg});
 $$('[data-sl]').forEach(a=>a.classList.toggle('on',a.dataset.sl===pg));
 if(pg==='shop')renderShop();if(pg==='pricing')renderPricing();if(pg==='login')renderLogin();if(pg==='account')renderAccount();
 renderSiteArt();document.title=SITE_TITLES[pg]||'Snavvo · Snap it. Keep it.';window.scrollTo({top:0})}
function hideSite(){document.body.classList.remove('sitemode');document.title='Snavvo'}
$$('#site [data-go]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();const t=$('#a-'+a.dataset.go);if(t)t.scrollIntoView({behavior:'smooth'})}));
$('#enqForm').onsubmit=e=>{e.preventDefault();const v={name:$('#qName').value.trim(),company:$('#qCo').value.trim(),email:$('#qEmail').value.trim(),mobile:$('#qMob').value.trim(),type:$('#qType').value,date:$('#qDate').value,guests:+$('#qGuests').value||0,hours:+$('#qHours').value||0,msg:$('#qMsg').value.trim(),t:Date.now()};
 if(!v.name)return $('#qErr').textContent='Please add your name.';if(!v.email&&!v.mobile)return $('#qErr').textContent='Please add an email or mobile so we can reply.';
 const ok=()=>{$('#enqForm').style.display='none';$('#enqThanks').classList.add('on')};
 if(CLOUD&&CLOUD.on){const b=$('#enqForm button');if(b)b.disabled=true;CLOUD.enquiry(v).then(ok).catch(()=>{if(b)b.disabled=false;toast('Could not send. Please check your connection and try again.','x')});return}
 S.enquiries=S.enquiries||[];S.enquiries.push(v);save();ok()};

// ===== Shop, Pricing, Login, My account =====
const SHOP_ART={key:'key:1',sqm:'sq:2',rdm:'rd:1',bad:'badge:2',bot:'opener:0',mir:'mirror:3'};
const shopPrice=p=>{const o=S.outlets[0]||{prices:{}};return (o.prices||{})[p.id]??p.price};
// Bundle picture: a tray of up to 9 photo tiles.
function bundleArt(n){const k=Math.min(n,9),c=Math.ceil(Math.sqrt(k)),r=Math.ceil(k/c),gap=6,w=(120-gap*(c+1))/c,h=w,top=(120-(r*h+gap*(r-1)))/2;let out='';
 for(let t=0;t<k;t++){const row=Math.floor(t/c),inRow=row===r-1?k-row*c:c,left=(120-(inRow*w+gap*(inRow-1)))/2,x=left+(t-row*c)*(w+gap),y=top+row*(h+gap);out+=ph((t+n)%6,t%3===1?'rd':'sq',x,y,w)}
 return `<svg viewBox="0 0 120 120" aria-hidden="true">${out}${n>9?`<g transform="translate(96 96)"><circle r="20" fill="#1C1B3A"/><text y="6" text-anchor="middle" font-family="Figtree,sans-serif" font-weight="800" font-size="16" fill="#fff">+${n-9}</text></g>`:''}</svg>`}
function prodLine(b){const ps=b.prods.map(id=>PROD(id)).filter(p=>p&&!p.custom),round=ps.filter(p=>p.spec==='r70').sort((a,b)=>['rdm','bad','mir','bot'].indexOf(a.id)-['rdm','bad','mir','bot'].indexOf(b.id)),rest=ps.filter(p=>p.spec!=='r70');
 const r=round.length>1?`Big round as ${round.map(p=>({rdm:'magnet',bad:'badge',mir:'mirror',bot:'opener'})[p.id]||p.name.toLowerCase()).join(', ').replace(/, ([^,]*)$/,' or $1')}`:round.map(p=>p.name);return [...rest.map(p=>p.name),...[].concat(r)].map(esc).join(' · ')}
function renderShop(){const ev=S.events.find(e=>e.type==='online'),bs=liveBundles(),base=bs[0];
 let held=null;try{held=JSON.parse(sessionStorage.getItem('snv_cart')||'null')}catch(e){}const hb=held&&held.bundle&&BUN(held.bundle);
 $('#shopResume').innerHTML=hb&&held.cart&&held.cart.length?`<div class="resume"><span>${I('cart')}<b>${held.cart.length} of ${hb.size}</b> photos in your ${esc(hb.name)}</span><a class="sbtn teal sm" href="#order">Continue ${I('right')}</a></div>`:'';
 $('#bundleGrid').innerHTML=bs.length?bs.map(b=>{const save=base&&b!==base&&base.price/base.size>b.price/b.size?Math.round((base.price/base.size-b.price/b.size)*b.size*100)/100:0;
  return `<article class="bcard${b.badge?' hot':''}">${b.badge?`<span class="flag">${esc(b.badge)}</span>`:''}<div class="bart">${bundleArt(b.size)}</div>
  <div class="bnum"><b>${b.size}</b><span>keepsake${b.size>1?'s':''}</span></div><h3>${esc(b.name)}</h3><div class="bpr">${money(b.price)}</div>
  <span class="each">${eachL(b)} each${save?` · <em>save ${money(save)}</em>`:''}</span><span class="sz">${prodLine(b)}</span><span class="xtra">${I('plus')}Need more? Extras ${eachL(b)} each</span>
  <a class="sbtn dark" href="#bundle-${esc(b.id)}">Choose ${b.size} ${I('right')}</a></article>`}).join(''):`<div class="empty" style="grid-column:1/-1"><b>The shop is restocking.</b><p class="mut" style="margin:6px 0 0">Please check back soon.</p></div>`;
 $('#shopGrid').innerHTML=PRODUCTS.filter(p=>bs.some(b=>b.prods.includes(p.id))&&(!ev||prodOn(ev,p))).map(p=>`<article class="sitem"><div class="art" data-art="${SHOP_ART[p.id]||'sq:0'}"></div><h3>${esc(p.name)}</h3><span class="sz">${esc(p.sub)}</span></article>`).join('')}

// Plans. price:null shows "Coming soon" until a price is set.
const PLANS=[
 {id:'free',name:'Free',price:0,blurb:'For ordering your own keepsakes.',features:['Order any keepsake online','Photo editor with borders, text and stickers','Track every order','Collect or get it delivered']},
 {id:'basic',name:'Basic',price:null,blurb:'For regulars, families and gifting.',features:['Everything in Free','Save designs and re-order in one tap','Premium borders and fonts','NFC keychain gallery link']},
 {id:'pro',name:'Pro',price:null,hot:true,blurb:'Everything unlocked, for hosts and small businesses.',features:['Everything in Basic','Your own event page and QR code','Guest gallery and proof-pack download','Your logo on frames','Bulk orders']}];
function renderPricing(){const R=planR(),days=Math.max(1,Math.ceil(+R.monthly/Math.max(1,+R.pass24))),go=`<a class="sbtn dark wide" href="/admin">Open the operator portal</a>`;
 const plans=[{id:'free',name:'Free',amt:'S$0 <small>always</small>',blurb:'Run your booth with the essentials.',features:['Guest ordering by QR code','Standard crop and fit to every keepsake size','Photo quality checks','Print-ready PDF per order']}];
 if(R.passesOn)plans.push({id:'pass',name:'Event pass',amt:`${money(R.pass24)} <small>24 hours</small>`,amt2:`${money(R.pass48)} for 48 hours`,blurb:'Full Pro for one event. Ends on its own, no subscription.',features:['Everything in Free','Borders, banners and frame templates','Guest decorations: stickers, text, logo','Custom machine sizes','Download guest photos (single or ZIP)']});
 if(R.monthlyOn)plans.push({id:'pro',name:'Pro monthly',hot:true,amt:`${money(R.monthly)} <small>/ month</small>`,blurb:`Best value from ${days} event days a month. Cancel any time.`,features:['Everything in the event pass','Every day, every event','Manage billing yourself']});
 $('#planGrid').innerHTML=plans.map(pl=>`<div class="plan${pl.hot?' hot':''}">${pl.hot?'<span class="flag">Best value</span>':''}<span class="tierb ${pl.id==='free'?'free':pl.id==='pro'?'pro':''}">${pl.name}</span>
  <div class="amt">${pl.amt}</div>${pl.amt2?`<div class="mut" style="margin-top:-6px;font-weight:700">or ${pl.amt2}</div>`:''}
  <p class="mut" style="margin:0">${esc(pl.blurb)}</p><ul>${pl.features.map(f=>`<li>${I('check')}${esc(f)}</li>`).join('')}</ul>${go}</div>`).join('');
 $('#planNote').innerHTML=`Plans are for businesses running Snavvo at their events. Prices include GST. New to Snavvo? <a href="#activations">Talk to us</a> to set up your account.`;
 $('#priceTable').innerHTML=liveBundles().map(b=>`<div><span><b>${esc(b.name)}</b><span>${b.size} keepsake${b.size>1?'s':''} · ${eachL(b)} each · extras ${eachL(b)} each</span></span><em>${money(b.price)}</em></div>`).join('')||'<div><span>Bundles are being updated. Please check back soon.</span></div>';
 {const SR=shopR();$('#priceTable').insertAdjacentHTML('beforeend',`<div><span><b>Delivery</b><span>Free on orders from ${money(SR.freeOver)}</span></span><em>${+SR.deliveryFee?money(SR.deliveryFee):'Free'}</em></div>`)}
 $$('[data-signup]').forEach(a=>a.onclick=()=>{setTimeout(()=>authTab('up'),0)});
 $$('[data-want]').forEach(b=>b.onclick=async()=>{if(!CLOUD.on){toast('Plans open on snavvo.com.','x');return}if(!CLOUD.user){sessionStorage.setItem('snv_next','pricing');location.hash='login';return}
  b.disabled=true;try{await CLOUD.customer.planInterest(b.dataset.want);b.textContent='Thanks! We will email you';toast('Noted. We will email you when it launches.','check')}catch(e){b.disabled=false;toast('Could not save. Please try again.','x')}})}

function authTab(t){const sent=t==='sent';$$('.authtabs [data-at]').forEach(b=>b.setAttribute('aria-selected',b.dataset.at===t));$('#fIn').hidden=t!=='in';$('#fUp').hidden=t!=='up';$('#fSent').hidden=!sent;$('.authtabs').hidden=sent}
function afterLogin(){const nx=sessionStorage.getItem('snv_next');sessionStorage.removeItem('snv_next');let cart=null;try{cart=sessionStorage.getItem('snv_cart')}catch(e){}location.hash=cart?'order':nx||'account'}
function renderLogin(){authTab('in');$$('.authmsg').forEach(m=>{m.textContent='';m.classList.remove('ok')});let cart=null;try{cart=sessionStorage.getItem('snv_cart')}catch(e){}
 if(cart)$('#inMsg').textContent='Sign in or create a free account to finish your order.',$('#inMsg').classList.add('ok')}
(function wireAuth(){
 $$('[data-at]').forEach(b=>b.onclick=()=>authTab(b.dataset.at));
 const off=m=>{$(m).textContent='Accounts work on snavvo.com.';return true};
 const busy=(f,on,label)=>{const b=f.querySelector('.sbtn');b.disabled=on;if(label)b.textContent=label};
 $('#fIn').onsubmit=async e=>{e.preventDefault();if(!CLOUD.on)return off('#inMsg');const f=e.target,m=$('#inMsg');m.classList.remove('ok');busy(f,true,'Signing in…');
  try{await CLOUD.customer.signIn($('#inEmail').value.trim(),$('#inPass').value);busy(f,false,'Sign in');afterLogin()}
  catch(err){busy(f,false,'Sign in');if(err.message==='NOT_CONFIRMED'){showSent($('#inEmail').value.trim(),'Your email is not verified yet. Click the link we sent you, or resend it below.');return}m.textContent=err.message}};
 $('#fUp').onsubmit=async e=>{e.preventDefault();if(!CLOUD.on)return off('#upMsg');const f=e.target,m=$('#upMsg'),email=$('#upEmail').value.trim();
  if($('#upPass').value.length<8){m.textContent='Use a password with at least 8 characters.';return}busy(f,true,'Creating…');
  try{const r=await CLOUD.customer.signUp($('#upName').value.trim(),email,$('#upPass').value);busy(f,false,'Create account');if(r==='signed-in')return afterLogin();
   showSent(email,`We sent a verification link to ${email}. Click it to activate your account, then you're signed in.`)}catch(err){busy(f,false,'Create account');m.textContent=err.message}};
 $('#inForgot').onclick=async()=>{const m=$('#inMsg'),email=$('#inEmail').value.trim();if(!CLOUD.on)return off('#inMsg');if(!email){m.textContent='Enter your email above first.';return}
  await CLOUD.customer.reset(email).catch(()=>{});m.classList.add('ok');m.textContent='If that email has an account, a reset link is on its way.'};
 function showSent(email,txt){authTab('sent');$('#sentTxt').textContent=txt;$('#resendBtn').onclick=async()=>{const m=$('#sentMsg');try{await CLOUD.customer.resend(email);m.classList.add('ok');m.textContent='Sent again. Check your inbox and spam folder.'}catch(err){m.classList.remove('ok');m.textContent=err.message}}}
})();

const OST=o=>{const d=o.data||{},del=d.fulfil&&d.fulfil.method==='delivery';
 if(o.status==='new')return d.paid||d.pay!=='paynow'?['Received','']:['Awaiting payment','pay'];
 return ({printing:['Printing',''],ready:[del?'Packed, shipping soon':'Ready to collect','ready'],collected:[del?'Shipped':'Collected','collected']})[o.status]||[o.status,''];};
// ===== Receipts and payment (Shop) =====
let ACCT_FOCUS=null;
function receiptHTML(o){const d=o.data||{},f=d.fulfil||{},b=d.bundle||{},R=shopR(),n=(d.items||[]).reduce((a,i)=>a+(+i.qty||0),0),rate=d.gst_rate??R.gstRate,total=+d.total||0,gst=d.gst??gstOf(total,rate),counts={};
 (d.items||[]).forEach(i=>{counts[i.pname]=(counts[i.pname]||0)+(+i.qty||0)});const when=new Date(d.paidAt||o.created_at);
 return `<div class="rc-head"><img src="${LOGO}" alt="Snavvo"><div><b>${d.paid?(R.gstNo?'Tax invoice / receipt':'Receipt'):'Order summary'}</b><span>${esc(R.seller)}${R.gstNo?` · GST Reg. No. ${esc(R.gstNo)}`:''}</span></div></div>
 <div class="rc-meta"><div><span>Order</span><b>${esc(o.ref)}</b></div><div><span>${d.paid?'Paid':'Placed'}</span><b>${when.toLocaleString('en-SG',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</b></div><div><span>Status</span><b>${d.paid?'Paid'+(d.pay==='stripe'?' online':''):'Payment due'}</b></div></div>
 <table class="rc-t"><tr><td>${esc(b.name||'Keepsakes')}${b.extra?` + ${b.extra} extra`:''} · ${n} keepsake${n===1?'':'s'}${Object.entries(counts).map(([k,v])=>`<small>${v} × ${esc(k)}</small>`).join('')}</td><td>${money(d.sub)}</td></tr>
 <tr><td>Delivery</td><td>${+d.delivery_fee?money(d.delivery_fee):'Free'}</td></tr><tr class="tt"><td>Total${d.paid?' paid':''}</td><td>${money(total)}</td></tr>
 <tr class="gl"><td>Includes GST (${rate}%)</td><td>${money(gst)}</td></tr><tr class="gl"><td>Amount before GST</td><td>${money(total-gst)}</td></tr></table>
 ${f.address?`<div class="rc-addr"><b>Delivering to</b><br>${esc(f.name||'')}${f.phone?' · '+esc(f.phone):''}<br>${esc(f.address)}${f.unit?' '+esc(f.unit):''}<br>Singapore ${esc(f.postal||'')}${f.notes?`<br><span class="mut">Note: ${esc(f.notes)}</span>`:''}</div>`:''}
 <p class="rc-foot">Prices include GST. Powered by Custominations.</p>`}
function openReceipt(o){let w=$('#rcpt');if(!w){w=document.createElement('div');w.id='rcpt';w.className='rcpt-wrap';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');document.body.appendChild(w)}
 w.innerHTML=`<div class="rcpt">${receiptHTML(o)}<div class="rc-acts"><button class="sbtn line sm" id="rcPrint">${I('printer')}Print or save PDF</button><button class="sbtn dark sm" id="rcClose">Close</button></div></div>`;w.hidden=false;
 const close=()=>{w.hidden=true;document.body.classList.remove('printrc')};$('#rcClose').onclick=close;w.onclick=e=>{if(e.target===w)close()};
 $('#rcPrint').onclick=()=>{document.body.classList.add('printrc');setTimeout(()=>{window.print();setTimeout(()=>document.body.classList.remove('printrc'),500)},50)}}
async function payNow(id,btn){if(btn){btn.disabled=true;btn.textContent='Opening payment…'}try{location.href=await CLOUD.checkout({kind:'order',orderId:id})}catch(e){toast(e.code==='NOT_CONFIGURED'?'Online payment is not switched on yet. We will email you PayNow details.':e.message,'x');if(btn){btn.disabled=false;btn.textContent='Pay now'}}}
async function renderAccount(){const box=$('#acctBody');
 if(!CLOUD.on){box.innerHTML=`<div class="empty"><h2>My account</h2><p class="mut">Accounts work on snavvo.com.</p></div>`;return}
 if(!CLOUD.user){location.hash='login';return}
 const pf=CLOUD.profile||{},nm=pf.full_name||'',tier=CLOUD.tier(),op=CLOUD.isOperator();
 box.innerHTML=`<div class="acct"><div style="display:grid;gap:18px">
  <div class="acard"><div class="avatar">${esc((nm||CLOUD.user.email||'?').trim()[0].toUpperCase())}</div><div><h2>${esc(nm||'Your account')}</h2><div class="mut">${esc(CLOUD.user.email)}</div></div>
   <form id="pfForm" class="authform"><label class="sfld">Name<input id="pfName" value="${esc(nm)}" autocomplete="name"></label><label class="sfld">Mobile<input id="pfPhone" value="${esc(pf.phone||'')}" inputmode="tel" autocomplete="tel"></label><p class="authmsg" id="pfMsg"></p><button class="sbtn line wide">Save details</button></form>
   <button class="linkbtn" id="soCust" style="align-self:flex-start">Sign out</button></div>
  ${(pf.delivery&&pf.delivery.address)?`<div class="acard"><h3>Delivery address</h3><p class="mut" style="margin:0">${esc(pf.delivery.name||'')}${pf.delivery.phone?' · '+esc(pf.delivery.phone):''}<br>${esc(pf.delivery.address)}${pf.delivery.unit?' '+esc(pf.delivery.unit):''}<br>Singapore ${esc(pf.delivery.postal||'')}</p><p class="mut" style="margin:0;font-size:13px">Used to fill in your next order. Change it at checkout.</p></div>`:''}
  ${op?`<div class="acard"><h3>Operator</h3><p class="mut" style="margin:0">You also have access to the Snavvo operator portal.</p><a class="sbtn dark wide" href="/admin">Open operator portal ${I('right')}</a></div>`:''}
 </div><div class="acard"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2>My orders</h2><a class="sbtn teal sm" href="#shop">New order ${I('plus')}</a></div><div id="acctFocus"></div><div class="olist" id="olist"><p class="mut">Loading your orders…</p></div></div></div>`;
 $('#soCust').onclick=()=>CLOUD.signOut();
 $('#pfForm').onsubmit=async e=>{e.preventDefault();const m=$('#pfMsg');try{await CLOUD.customer.save({full_name:$('#pfName').value.trim(),phone:$('#pfPhone').value.trim()});m.classList.add('ok');m.textContent='Saved.'}catch(err){m.classList.remove('ok');m.textContent=err.message}};
 try{let os=await CLOUD.customer.orders();const L=$('#olist');if(!L)return;
  const draw=()=>{L.innerHTML=os.length?os.map(o=>{const d=o.data||{},[lab,cls]=OST(o),n=(d.items||[]).reduce((a,i)=>a+(+i.qty||0),0),path=((d.items||[])[0]||{}).imgPath,shop=o.data&&d.fulfil&&d.fulfil.method==='delivery';
   return `<div class="orow${ACCT_FOCUS&&ACCT_FOCUS.id===o.id?' focus':''}"><div class="th">${path?`<img alt="" data-ph="${esc(path)}">`:''}</div><div><b>${esc(o.ref)}</b><small>${new Date(o.created_at).toLocaleDateString('en-SG',{day:'numeric',month:'short',year:'numeric'})} · ${d.bundle?esc(d.bundle.name)+' · ':''}${n} keepsake${n===1?'':'s'}${d.total?` · ${money(d.total)}`:''}${shop?' · Delivery':''}</small>
    ${shop?`<div class="oacts"><button class="linkbtn" data-rc="${esc(o.id)}">${I('tag')}${d.paid?'Receipt':'Order summary'}</button>${!d.paid&&o.status==='new'?`<button class="sbtn teal sm" data-pn="${esc(o.id)}">Pay now</button>`:''}</div>`:''}</div><span class="ost ${cls}">${esc(lab)}</span></div>`}).join('')
   :`<div class="empty"><p style="margin:0 0 12px"><b>No orders yet.</b></p><a class="sbtn dark" href="#shop">Make your first keepsake</a></div>`;
   $$('#olist [data-ph]').forEach(img=>CLOUD.customer.photo(img.dataset.ph).then(u=>{if(u)img.src=u}).catch(()=>{}));
   $$('#olist [data-rc]').forEach(b=>b.onclick=()=>{const o=os.find(x=>x.id===b.dataset.rc);if(o)openReceipt(o)});
   $$('#olist [data-pn]').forEach(b=>b.onclick=()=>payNow(b.dataset.pn,b))};
  draw();
  // Back from Stripe: confirm the payment (the webhook may take a few seconds), then show the receipt.
  const F=ACCT_FOCUS,fb=$('#acctFocus');if(F&&fb){const o=os.find(x=>x.id===F.id);history.replaceState(null,'',location.pathname+'#account');
   if(F.mode==='unpaid'){fb.innerHTML=o&&!(o.data||{}).paid?`<div class="afocus warn">${I('lock')}<span><b>Payment not completed.</b> Your order ${esc(o.ref)} is saved. Pay whenever you're ready.</span><button class="sbtn teal sm" id="fbPay">Pay now</button></div>`:'';const fp=$('#fbPay');if(fp)fp.onclick=()=>payNow(F.id,fp);ACCT_FOCUS=null}
   else{try{sessionStorage.removeItem('snv_cart')}catch(e){}fb.innerHTML=`<div class="afocus">${I('spark')}<span><b>Confirming your payment…</b> This takes a few seconds.</span></div>`;
    for(let k=0;k<12;k++){const cur=os.find(x=>x.id===F.id);if(cur&&(cur.data||{}).paid)break;await new Promise(r=>setTimeout(r,2500));if(!$('#acctFocus'))return;os=await CLOUD.customer.orders().catch(()=>os);draw()}
    const cur=os.find(x=>x.id===F.id),ok=cur&&(cur.data||{}).paid;ACCT_FOCUS=null;draw();
    fb.innerHTML=ok?`<div class="afocus ok">${I('check')}<span><b>Payment received. Thank you!</b> Order ${esc(cur.ref)} is confirmed and a receipt is on its way to your email.</span><button class="sbtn line sm" id="fbRc">View receipt</button></div>`
     :`<div class="afocus">${I('spark')}<span><b>Thanks! We're confirming your payment.</b> PayNow can take a few minutes. This page updates when it's done.</span></div>`;
    const fr=$('#fbRc');if(fr){fr.onclick=()=>openReceipt(cur);openReceipt(cur)}}}}
 catch(e){const L=$('#olist');if(L)L.innerHTML='<p class="mut">Could not load your orders. Please refresh.</p>'}}

// account link + mobile menu
function updAcctLinks(){const u=CLOUD.user;[$('#navAcct'),...$$('[data-acct-link]')].forEach(a=>{if(!a)return;a.textContent=u?'My account':'Login';a.href=u?'#account':'#login';if(a.dataset.sl!==undefined)a.dataset.sl=u?'account':'login'});
 if(document.body.classList.contains('sitemode')){const pg=location.hash.slice(1);if(pg==='account'&&!$('#sp-account').hidden)renderAccount();if(pg==='pricing')renderPricing()}}
window.addEventListener('snv-auth',updAcctLinks);setTimeout(updAcctLinks,0);
$('#menuBtn').onclick=()=>{const o=document.body.classList.toggle('navopen');$('#menuBtn').setAttribute('aria-expanded',o)};
$$('#snavLinks a').forEach(a=>a.addEventListener('click',()=>{document.body.classList.remove('navopen');$('#menuBtn').setAttribute('aria-expanded','false')}));
