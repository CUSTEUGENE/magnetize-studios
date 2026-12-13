// ===== Snavvo public site =====
let _u=0;const uid=()=>'a'+(++_u);
// Illustrated "photos" inside the keepsakes, drawn in the brand's three colours only.
function scene(i,id){i=i%6;
 if(i===0)return `<rect width="100" height="100" fill="#FFA124"/><circle cx="66" cy="40" r="13" fill="#FFF8EF"/><rect y="56" width="100" height="20" fill="#142D78"/><path d="M0 62h100M0 69h100" stroke="#FFF8EF" stroke-opacity=".55" stroke-dasharray="6 5"/><rect y="76" width="100" height="24" fill="#FFEBD1"/><path d="M22 76c2-10 6-14 10-16-6 6-7 10-7 16z" fill="#142D78"/><rect x="25" y="62" width="2.5" height="15" fill="#142D78"/>`;
 if(i===1)return `<rect width="100" height="100" fill="#FFEBD1"/><circle cx="76" cy="24" r="9" fill="#FFA124"/><path d="M-5 80L32 32l22 28 14-16 37 36z" fill="#4F6096"/><path d="M32 32l9 12-6-2-5 6-4-8z" fill="#FFF8EF"/><path d="M40 100L72 52l33 48z" fill="#142D78"/><rect y="86" width="100" height="14" fill="#FFA124"/>`;
 if(i===2)return `<rect width="100" height="100" fill="#142D78"/><circle cx="76" cy="22" r="8" fill="#FFF8EF"/><g fill="#0B1942"><rect x="6" y="52" width="14" height="48"/><rect x="22" y="38" width="12" height="62"/><rect x="36" y="58" width="16" height="42"/><rect x="54" y="30" width="10" height="70"/><path d="M54 30l5-10 5 10z"/><rect x="66" y="48" width="14" height="52"/><rect x="82" y="60" width="16" height="40"/></g><g fill="#FFA124">${[[9,58],[13,66],[25,44],[28,54],[25,64],[40,64],[46,72],[57,40],[57,52],[60,64],[70,54],[74,64],[86,66],[92,74]].map(([x,y])=>`<rect x="${x}" y="${y}" width="3" height="3"/>`).join('')}</g>`;
 if(i===3)return `<rect width="100" height="100" fill="#FFEBD1"/><circle cx="82" cy="18" r="22" fill="#FFF8EF"/><g><path d="M8 100c0-20 10-30 22-30s22 10 22 30z" fill="#FFA124"/><circle cx="30" cy="52" r="13" fill="#FFF8EF" stroke="#142D78" stroke-width="1.5"/><path d="M17 50c2-12 24-14 26 0-6-6-18-6-26 0z" fill="#142D78"/></g><g><path d="M48 100c0-24 12-36 26-36s26 12 26 36z" fill="#142D78"/><circle cx="74" cy="44" r="15" fill="#FFF8EF" stroke="#142D78" stroke-width="1.5"/><path d="M59 42c2-16 28-16 30 0-4-8-24-8-30 0z" fill="#142D78"/></g><g><path d="M34 100c0-14 7-20 15-20s15 6 15 20z" fill="#4F6096"/><circle cx="49" cy="70" r="9" fill="#FFF8EF" stroke="#142D78" stroke-width="1.5"/></g>`;
 if(i===4)return `<rect width="100" height="100" fill="#FFEBD1"/><ellipse cx="26" cy="40" rx="11" ry="20" fill="#FFA124" transform="rotate(-18 26 40)"/><ellipse cx="74" cy="40" rx="11" ry="20" fill="#FFA124" transform="rotate(18 74 40)"/><circle cx="50" cy="56" r="28" fill="#FFA124"/><ellipse cx="50" cy="68" rx="15" ry="11" fill="#FFF8EF"/><circle cx="40" cy="52" r="4" fill="#142D78"/><circle cx="60" cy="52" r="4" fill="#142D78"/><ellipse cx="50" cy="63" rx="5" ry="3.5" fill="#142D78"/><path d="M47 72q3 8 6 0" fill="#142D78"/>`;
 return `<rect width="100" height="100" fill="#FFF8EF"/>${[[22,30,'#FFA124'],[62,22,'#142D78'],[78,56,'#FFA124'],[36,64,'#142D78'],[56,80,'#FFA124'],[16,82,'#142D78']].map(([x,y,c])=>`<g transform="translate(${x} ${y})"><circle r="4" cx="0" cy="-6" fill="${c}"/><circle r="4" cx="6" cy="0" fill="${c}"/><circle r="4" cx="0" cy="6" fill="${c}"/><circle r="4" cx="-6" cy="0" fill="${c}"/><circle r="3" fill="#FFEBD1"/></g>`).join('')}`}
const ph=(i,shape,x,y,s)=>{const id=uid();const clip=shape==='sq'?`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s*.12}"/>`:`<circle cx="${x+s/2}" cy="${y+s/2}" r="${s/2}"/>`;
 return `<defs><clipPath id="${id}c">${clip}</clipPath></defs><g clip-path="url(#${id}c)"><g transform="translate(${x} ${y}) scale(${s/100})">${scene(i,id)}</g></g>`};
const ART={
 sq:i=>`<svg viewBox="0 0 120 120">${ph(i,'sq',6,6,108)}<rect x="6" y="6" width="108" height="108" rx="13" fill="none" stroke="#0B1942" stroke-opacity=".12" stroke-width="2"/><rect x="10" y="10" width="100" height="40" rx="10" fill="#FFF8EF" opacity=".12"/></svg>`,
 rd:i=>`<svg viewBox="0 0 120 120">${ph(i,'rd',6,6,108)}<circle cx="60" cy="60" r="53" fill="none" stroke="#0B1942" stroke-opacity=".12" stroke-width="2"/><ellipse cx="44" cy="30" rx="26" ry="12" fill="#FFF8EF" opacity=".18" transform="rotate(-25 44 30)"/></svg>`,
 badge:i=>`<svg viewBox="0 0 120 120"><rect x="88" y="22" width="30" height="4" rx="2" fill="#4F6096"/>${ph(i,'rd',6,6,108)}<circle cx="60" cy="60" r="53" fill="none" stroke="#DEDCDE" stroke-width="3"/><ellipse cx="42" cy="28" rx="28" ry="13" fill="#FFF8EF" opacity=".35" transform="rotate(-28 42 28)"/></svg>`,
 mirror:i=>{const id=uid();return `<svg viewBox="0 0 220 120"><defs><linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F1ECE8"/><stop offset=".5" stop-color="#DEDCDE"/><stop offset="1" stop-color="#F1ECE8"/></linearGradient></defs>${ph(i,'rd',6,8,104)}<circle cx="58" cy="60" r="52" fill="none" stroke="#DEDCDE" stroke-width="3"/><rect x="106" y="52" width="10" height="16" rx="3" fill="#4F6096"/><circle cx="164" cy="60" r="52" fill="#DEDCDE"/><circle cx="164" cy="60" r="46" fill="url(#${id}m)"/><path d="M140 40l30 -12M134 58l46 -22M150 84l34 -18" stroke="#FFF8EF" stroke-width="4" stroke-linecap="round" opacity=".7"/></svg>`},
 opener:i=>`<svg viewBox="0 0 120 160"><path d="M30 92h60v46a14 14 0 0 1-14 14H44a14 14 0 0 1-14-14z" fill="#4F6096"/><path d="M44 118h32v14a8 8 0 0 1-8 8H52a8 8 0 0 1-8-8z" fill="#F1ECE8"/><path d="M30 100h60" stroke="#4F6096" stroke-width="2"/>${ph(i,'rd',8,4,104)}<circle cx="60" cy="56" r="51" fill="none" stroke="#0B1942" stroke-opacity=".12" stroke-width="2"/></svg>`,
 key:i=>`<svg viewBox="0 0 120 170"><circle cx="60" cy="24" r="17" fill="none" stroke="#4F6096" stroke-width="5"/><g fill="none" stroke="#4F6096" stroke-width="4"><ellipse cx="60" cy="48" rx="5" ry="8"/><ellipse cx="60" cy="61" rx="5" ry="8"/></g><circle cx="60" cy="72" r="6" fill="none" stroke="#4F6096" stroke-width="4"/>${ph(i,'rd',14,74,92)}<circle cx="60" cy="120" r="45" fill="none" stroke="#0B1942" stroke-opacity=".12" stroke-width="2"/></svg>`,
 gallery:()=>`<svg viewBox="0 0 320 190"><rect x="2" y="2" width="316" height="186" rx="18" fill="#DEDCDE"/><rect x="2" y="2" width="316" height="186" rx="18" fill="none" stroke="#DEDCDE"/>${[['sq',0,18,18,70,-5],['rd',1,96,12,66,4],['sq',3,170,20,64,6],['rd',4,240,16,62,-6],['rd',2,30,104,66,6],['sq',5,108,98,72,-3],['sq',1,192,102,62,4],['rd',3,252,100,58,-4]].map(([s,i,x,y,w,r])=>`<g transform="rotate(${r} ${x+w/2} ${y+w/2})" filter="drop-shadow(0 4px 4px rgba(11,25,66,.18))">${ph(i,s,x,y,w)}</g>`).join('')}</svg>`,
 nfc:()=>`<svg viewBox="0 0 460 330"><rect x="210" y="10" width="180" height="310" rx="30" fill="#0B1942"/><rect x="220" y="24" width="160" height="282" rx="22" fill="#F1ECE8"/><rect x="270" y="30" width="60" height="8" rx="4" fill="#0B1942"/><text x="236" y="64" font-family="Figtree,sans-serif" font-weight="800" font-size="13" fill="#0B1942">Bali trip 2026</text><text x="236" y="80" font-family="Figtree,sans-serif" font-size="10" fill="#4F6096">248 photos · shared album</text>${[0,1,2,3,4,5,0,3,1].map((i,k)=>ph(i,'sq',236+(k%3)*44,92+Math.floor(k/3)*44,40)).join('')}<g transform="translate(40 120) rotate(-14)"><circle cx="70" cy="20" r="14" fill="none" stroke="#4F6096" stroke-width="5"/><ellipse cx="70" cy="42" rx="4" ry="7" fill="none" stroke="#4F6096" stroke-width="4"/>${ph(0,'rd',22,50,96)}<circle cx="70" cy="98" r="47" fill="none" stroke="#0B1942" stroke-opacity=".12" stroke-width="2"/></g><g fill="none" stroke="#FFA124" stroke-width="5" stroke-linecap="round"><path d="M170 150a40 40 0 0 1 0 56"/><path d="M186 136a62 62 0 0 1 0 84" opacity=".6"/><path d="M202 122a84 84 0 0 1 0 112" opacity=".3"/></g></svg>`};
// Product photo slots: drawn artwork for now. To use real photos, put files in static/assets/products/
// (e.g. key.jpg) and list them here, e.g. key:'/assets/products/key.jpg'. Empty means the drawing is shown.
const PRODUCT_PHOTOS={};
function renderSiteArt(){$$('#site [data-art]').forEach(el=>{if(el.dataset.done)return;const ph=el.dataset.photo&&PRODUCT_PHOTOS[el.dataset.photo];
 if(ph){el.classList.add('photo-slot');el.innerHTML=`<img src="${esc(ph)}" alt="" loading="lazy">`}else{const [k,i]=el.dataset.art.split(':');el.innerHTML=ART[k](+i||0)}el.dataset.done=1})}
const SITE_PAGES=['home','act','story','shop','how','operators','login','account','info','track','rewards','quote'];
// Title, description and address for search engines and link previews come from src/pages.json (also used by the build).
function pageMeta(k,title){const m=SPM[k]||SPM.home,url=SITE_ORIGIN+m.path;document.title=title||m.title;
 const set=(sel,attr,v)=>{const e=document.head.querySelector(sel);if(e)e.setAttribute(attr,v)};
 set('meta[name="description"]','content',m.desc);set('link[rel="canonical"]','href',url);set('meta[property="og:title"]','content',title||m.title);set('meta[property="og:description"]','content',m.desc);set('meta[property="og:url"]','content',url)}
// Structured data for search engines, built from what is live (bundle prices, the FAQ text).
function setLD(obj){let e=document.getElementById('pageLD');if(!obj){if(e)e.remove();return}if(!e){e=document.createElement('script');e.type='application/ld+json';e.id='pageLD';document.head.appendChild(e)}e.textContent=JSON.stringify(obj)}
function shopLD(){const bs=liveBundles();if(!bs.length)return setLD(null);setLD({'@context':'https://schema.org','@graph':bs.map(b=>({'@type':'Product',name:`${b.name} · ${b.size} photo keepsake${b.size>1?'s':''}`,brand:{'@type':'Brand',name:'Snavvo'},description:`${b.size} photo keepsake${b.size>1?'s':''} made from your own photos, made in Singapore.`,image:SITE_ORIGIN+'/assets/og.png',offers:{'@type':'Offer',price:(+b.price).toFixed(2),priceCurrency:'SGD',availability:'https://schema.org/InStock',url:SITE_ORIGIN+'/shop'}}))})}
function faqLD(){const qs=$$('#sp-info details').map(d=>({q:(d.querySelector('summary')||{}).textContent||'',a:(d.querySelector('p')||{}).textContent||''})).filter(x=>x.q&&x.a);setLD(qs.length?{'@context':'https://schema.org','@type':'FAQPage',mainEntity:qs.map(x=>({'@type':'Question',name:x.q.trim(),acceptedAnswer:{'@type':'Answer',text:x.a.trim()}}))}:null)}
function showSite(pg,sub){if(pg==='info'&&!infoLive()){pg='home';sub=null}document.body.classList.add('sitemode');document.body.classList.remove('guestmode','preview','kiosk','fromsite','online','navopen','qtp');
 if(pg==='login'&&CLOUD.user){navTo('account');return}
 SITE_PAGES.forEach(k=>{const e=$('#sp-'+k);if(e)e.hidden=k!==pg});
 $$('[data-sl]').forEach(a=>a.classList.toggle('on',a.dataset.sl===pg));
 if(pg==='shop')renderShop();if(pg==='operators')renderOperators();if(pg==='act')renderPackages();if(pg==='how')renderHow();updCart();updSticky(pg);renderProof();$$('[data-nfcfee]').forEach(e=>e.textContent='+'+money(+shopR().nfcFee||10));if(pg==='login')renderLogin();if(pg==='account')renderAccount();if(pg==='track')renderTrack();if(pg==='quote')renderQuote();if(pg==='rewards')renderRewardsPage();if(pg==='info')renderInfo(sub);renderFootContact();
 track('page_view',{page:pg==='info'?sub:pg});renderSiteArt();pageMeta(pg==='info'?sub:pg==='act'?'activations':pg,pg==='info'?((INFO[sub]||{}).title||'Help')+' · Snavvo':null);if(pg==='shop')shopLD();else if(pg==='info'&&sub==='faq')faqLD();else setLD(null);window.scrollTo({top:0})}
// Private dispatch page (/track?t=<token>): the parcel photo, courier and tracking number for one order.
async function renderTrack(){const B=$('#trkBody'),t=new URLSearchParams(location.search).get('t')||'';
 const bad=()=>{B.innerHTML=`<h1>We could not find that page</h1><p class="mut">The link may be incomplete. Open the link in your dispatch email again, or sign in to see your orders.</p><div class="trkacts"><a class="sbtn teal" href="/account">My orders</a></div>`};
 if(!/^[a-f0-9]{32,64}$/.test(t)){bad();return}
 B.innerHTML='<p class="mut">Loading your tracking details…</p>';
 try{const r=await fetch('/api/track?t='+t,{cache:'no-store'});if(!r.ok){bad();return}const j=await r.json(),day=j.shippedAt?new Date(j.shippedAt).toLocaleDateString('en-SG',{day:'numeric',month:'long',year:'numeric'}):'';
  B.innerHTML=`<div><span class="kick">Order ${esc(j.ref)}</span><h1>Your order is completed and dispatched</h1><p class="mut" style="margin:6px 0 0">${j.keepsakes} keepsake${j.keepsakes===1?'':'s'}${day?` · sent on ${day}`:''}${j.gift?' · a gift':''}</p></div>
  <div class="trkcard"><span class="k">${j.untracked?'Sent by':'Courier'}</span><span class="v">${esc(j.courier||'Mail')}</span>
   ${j.untracked?`<p class="mut" style="margin:6px 0 0">This parcel went by untracked mail, so there is no tracking number. The photo below shows it when we posted it.</p>`
    :`<span class="k" style="margin-top:8px">Tracking number</span><div class="trkno"><span class="v" id="trkNo">${esc(j.no)}</span><button type="button" class="sbtn line sm" id="trkCopy">Copy</button></div>
     ${j.url?`<div class="trkacts" style="margin-top:10px"><a class="sbtn teal" href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">Track with ${esc(j.courier||'the courier')}</a></div>${j.filled?'':'<p class="mut" style="margin:6px 0 0;font-size:13px">Paste the tracking number on the courier\'s page to see where your parcel is.</p>'}`:'<p class="mut" style="margin:6px 0 0;font-size:13px">Enter this number on your courier\'s website to follow your parcel.</p>'}`}
  </div>
  ${j.photo?`<figure class="trkphoto"><img src="${esc(j.photo)}" alt="Photo of your parcel when we dispatched it"><figcaption>Photo taken when your order was dispatched.</figcaption></figure>`:j.photoPurged?'<p class="mut">The dispatch photo is removed 90 days after shipping. Your tracking details above stay here.</p>':''}
  <p class="mut" style="font-size:13px">Questions about your order? See <a href="/contact">Contact</a>.</p>`;
  const cp=$('#trkCopy');if(cp)cp.onclick=async()=>{try{await navigator.clipboard.writeText(j.no);cp.textContent='Copied'}catch{const n=$('#trkNo');if(n){const rg=document.createRange();rg.selectNodeContents(n);const se=getSelection();se.removeAllRanges();se.addRange(rg)}cp.textContent='Select and copy'}setTimeout(()=>{cp.textContent='Copy'},2000)}
 }catch{B.innerHTML=`<h1>We could not load this page</h1><p class="mut">Please check your connection and try again.</p><div class="trkacts"><button class="sbtn teal" onclick="renderTrack()">Try again</button></div>`}}
// Private booking quote (/quote?t=<token>): the customer reads it, types their name to accept, then pays in full.
const QERR={QUOTE_CHANGED:'This quote was just updated. Please read it again before accepting.',QUOTE_EXPIRED:'This quote has expired. Please contact us for a new one.',QUOTE_CANCELLED:'This quote is no longer available. Please contact us.',NAME_REQUIRED:'Please type your full name.',AGREE_REQUIRED:'Please tick the box to agree to the terms.',NOT_FOUND:'We could not find this quote.'};
const qtDay=d=>d?new Date(d+'T12:00:00+08:00').toLocaleDateString('en-SG',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'';
const qtTime=(st,h)=>{if(!st)return '';const [H,M]=st.split(':').map(Number),f=m=>{m=((m%1440)+1440)%1440;const hh=Math.floor(m/60),mm=m%60;return `${hh%12||12}${mm?':'+String(mm).padStart(2,'0'):''}${hh<12?'am':'pm'}`};const a=H*60+M;return h?`${f(a)} to ${f(a+Math.round(h*60))}`:f(a)};
async function renderQuote(again){const B=$('#qtBody'),sp=new URLSearchParams(location.search),t=sp.get('t')||'';document.body.classList.add('qtp');
 const bad=(h,m)=>{B.innerHTML=`<h1>${h}</h1><p class="mut">${m}</p><div class="trkacts"><a class="sbtn teal" href="/events">Event packages</a><a class="sbtn line" href="/contact">Contact us</a></div>`};
 if(!/^[a-f0-9]{48}$/.test(t)){bad('We could not find this quote','The link may be incomplete. Open the link we sent you again, or contact us.');return}
 if(!(CLOUD&&CLOUD.on)){bad('We could not load this quote','Please try again in a moment.');return}
 if(!again)B.innerHTML='<p class="mut">Loading your quote…</p>';
 let j;try{j=await CLOUD.getQuote(t)}catch{B.innerHTML=`<h1>We could not load this quote</h1><p class="mut">Please check your connection and try again.</p><div class="trkacts"><button class="sbtn teal" type="button" id="qtRetry">Try again</button></div>`;$('#qtRetry').onclick=()=>renderQuote();return}
 if(!j){bad('We could not find this quote','The link may be incomplete or the quote was replaced. Open the latest link we sent you, or contact us.');return}
 const q=j.quote||{},st=j.status,sel=q.seller||{},paid=st==='paid',acc=st==='accepted',open=st==='sent'&&!j.expired,extra=Math.round((+q.blocks||0)*(+q.blockPrice||0)*100)/100,gst=Math.round((+q.total||0)*(+q.gstRate||0)/(100+(+q.gstRate||0))*100)/100;
 const back=sp.get('paid')==='1'&&!paid,when=a=>new Date(a).toLocaleString('en-SG',{day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit'});
 const banner=paid?`<div class="qtban ok">${I('check')}<span>Booking confirmed. Paid on ${esc(when(j.paidAt))}. We'll be in touch before your event.</span></div>`
  :back?`<div class="qtban">${I('clock')}<span>Thank you. We're confirming your payment; this page updates in a moment.</span></div>`
  :acc?`<div class="qtban">${I('check')}<span>Accepted by ${esc(j.accepted.name)} on ${esc(when(j.accepted.at))}. Pay below to reserve your date.</span></div>`
  :st==='cancelled'?`<div class="qtban">${I('x')}<span>This quote has been cancelled. Please contact us if you'd still like to book.</span></div>`
  :j.expired?`<div class="qtban">${I('clock')}<span>This quote expired on ${esc(qtDay(q.expires))}. Please contact us for a new quote.</span></div>`:'';
 B.innerHTML=`<div><span class="kick">Quotation ${esc(j.ref)}</span><h1>Your Snavvo live keepsake station</h1><p class="mut" style="margin:6px 0 0">Prepared for ${esc(q.name)}${open?` · valid until ${esc(qtDay(q.expires))}`:''}</p></div>${banner}
 <div class="trkcard qtev"><div><span>Date</span><b>${esc(qtDay(q.date))}</b></div><div><span>Time</span><b>${esc(qtTime(q.start,+q.hours))}</b></div>${q.venue?`<div><span>Venue</span><b>${esc(q.venue)}</b></div>`:''}</div>
 <table class="qttab"><thead><tr><th>Item</th><th class="n">Amount</th></tr></thead><tbody><tr><td>${esc(q.desc||'Live keepsake station')}<div class="mut" style="font-size:13px">${+q.comp||0} complimentary magnets</div></td><td class="n">${money(+q.price||0)}</td></tr>
  ${+q.blocks?`<tr><td>Extra magnets: ${+q.blocks} block${+q.blocks===1?'':'s'} of ${+q.blockSize||50} at ${money(+q.blockPrice||0)}</td><td class="n">${money(extra)}</td></tr>`:''}</tbody>
  <tfoot><tr><td>Total</td><td class="n">${money(+q.total||0)}</td></tr><tr class="g"><td colspan="2">Includes ${money(gst)} GST (${+q.gstRate||0}%)</td></tr></tfoot></table>
 ${(q.includes||[]).length?`<div class="trkcard"><h2>What's included</h2><ul class="qtinc">${q.includes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}
 ${q.note?`<div class="trkcard"><h2>A note from us</h2><p style="margin:0;white-space:pre-line">${esc(q.note)}</p></div>`:''}
 <div><h2>Booking terms</h2><ol class="qtterms">${(q.terms||[]).map(x=>{const k=x.indexOf(': ');return `<li>${k>0&&k<30?`<b>${esc(x.slice(0,k))}:</b> ${esc(x.slice(k+2))}`:esc(x)}</li>`}).join('')}</ol></div>
 ${open?`<form class="qtacc qtnp" id="qtAcc" novalidate><h2 style="margin:0">Accept this quote</h2>
  <label class="qtlbl" for="qtName">Your full name</label><input type="text" id="qtName" autocomplete="name" maxlength="100" required aria-describedby="qtSigHelp">
  <p class="mut" id="qtSigHelp" style="margin:-4px 0 0;font-size:13px">Typing your name here is your signature. As proof of acceptance we record your typed name, the time, your IP address and browser type. See our <a href="/privacy" target="_blank" rel="noopener">Privacy policy</a>.</p>
  <label class="qtchk"><input type="checkbox" id="qtAgree"><span>I have read and agree to the booking terms above, and I accept this quote for ${money(+q.total||0)}.</span></label>
  <p class="qterr" id="qtErr" role="alert"></p><button class="sbtn teal wide" type="submit">Accept quote ${I('right')}</button>
  <p class="mut" style="margin:0;font-size:13px">Next, you'll pay ${money(+q.total||0)} online. Your date is reserved once payment is received.</p></form>`:''}
 ${acc||paid?`<div class="trkcard"><span class="k">Accepted and signed</span><span class="qtsig">${esc(j.accepted.name)}</span><span class="mut" style="font-size:13px">${esc(when(j.accepted.at))} · quote version ${esc(String(j.accepted.version||'').slice(0,10))}</span></div>`:''}
 ${acc&&!back?`<div class="qtnp" style="display:grid;gap:8px"><button class="sbtn teal wide" type="button" id="qtPay">Pay ${money(+q.total||0)} to confirm</button><p class="qterr" id="qtPayErr" role="alert"></p></div>`:''}
 <div class="qtfrom"><b>${esc(sel.name||'Custominations Pte Ltd')}</b>${sel.uen?` · UEN ${esc(sel.uen)}`:''}${sel.gstNo?` · GST Reg. No. ${esc(sel.gstNo)}`:''}<br>${esc(sel.address||'')}<br>${sel.email?`<a href="mailto:${esc(sel.email)}">${esc(sel.email)}</a>`:''}${sel.phone?` · ${esc(sel.phone)}`:''}<br>Snavvo is a brand of Custominations Pte Ltd.</div>
 ${acc||paid?`<div class="trkacts qtnp"><button class="sbtn line" type="button" id="qtPrint">${I('download')}Save as PDF</button></div>`:''}`;
 const pr=$('#qtPrint');if(pr)pr.onclick=()=>window.print();
 const f=$('#qtAcc');if(f)f.onsubmit=async e=>{e.preventDefault();const n=$('#qtName').value.trim(),ag=$('#qtAgree').checked,er=$('#qtErr'),b=f.querySelector('[type=submit]');
  if(n.replace(/\s+/g,' ').length<3||!/\p{L}/u.test(n)){er.textContent=QERR.NAME_REQUIRED;$('#qtName').focus();return}if(!ag){er.textContent=QERR.AGREE_REQUIRED;$('#qtAgree').focus();return}
  er.textContent='';b.disabled=true;try{await CLOUD.acceptQuote(t,n,true,j.version);await renderQuote(true);const p=$('#qtPay');if(p)p.focus()}
  catch(x){const k=Object.keys(QERR).find(k=>String(x&&x.message).includes(k));er.textContent=k?QERR[k]:'Could not accept. Please check your connection and try again.';b.disabled=false;if(k==='QUOTE_CHANGED'||k==='QUOTE_EXPIRED'||k==='QUOTE_CANCELLED')setTimeout(()=>renderQuote(true),2500)}};
 const pb=$('#qtPay');if(pb)pb.onclick=async()=>{const er=$('#qtPayErr');pb.disabled=true;er.textContent='';try{const r=await fetch('/api/checkout',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'quote',token:t})}),d=await r.json().catch(()=>({}));
  if(r.ok&&d.url){location.href=d.url;return}er.textContent=r.status===501?"Online payment isn't switched on yet. We'll contact you with payment details to confirm your date.":(d.error||'Payment could not start. Please try again.');pb.disabled=false}catch{er.textContent='Payment could not start. Please check your connection and try again.';pb.disabled=false}};
 if(back){const n=(+B.dataset.polls||0)+1;B.dataset.polls=n;if(n<12)setTimeout(()=>{if(!$('#sp-quote').hidden)renderQuote(true)},2500)}}
// Public Rewards page (/rewards). Every number comes from Settings → Snavvo Rewards, so the page always matches checkout.
function rwStepText(x){return x.kind==='addon'?'A free add-on':`${money(+x.amount||0)} off${x.freeShip?' + free delivery':''}`}
function renderRewardsPage(){const B=$('#rwPage');if(!B)return;const R=rwR(),L=(R.ladder||[]).slice().sort((a,b)=>a.n-b.n),u=CLOUD.on&&CLOUD.user&&!CLOUD.customer.isGuest();let ref='';try{ref=localStorage.getItem('snv_ref')||''}catch(e){}
 if(!R.on){B.innerHTML=`<span class="kick">Snavvo Rewards</span><h1>Rewards are taking a short break</h1><p class="lead">Check back soon. Your orders still count.</p><div class="rwacts"><a class="sbtn teal" href="/shop">Shop keepsakes</a></div>`;return}
 B.innerHTML=`${ref?`<p class="rwnote">${I('gift')}<span><b>Your friend's code ${esc(ref)} is saved.</b> You get ${money(R.refGive)} off your first order from ${money(R.minSpend)}. It's filled in for you at checkout.</span></p>`:''}
 <span class="kick">Snavvo Rewards</span><h1>A little thank-you for every memory you keep</h1>
 <p class="lead rwlead">Rewards come automatically with your free account. Keep ordering, and share your code so friends start with a treat too.</p>
 <h2 style="margin-top:34px">Your loyalty ladder</h2>
 <ol class="rwladder">${L.map((x,i)=>`<li class="${i===L.length-1?'hi':''}"><span class="n">${ordN(x.n)} order</span><b>${rwStepText(x)}</b><small>${x.kind==='addon'?'One keychain or bottle opener upgrade on us':i===L.length-1?'Our biggest thank-you':'Taken off automatically at checkout'}</small></li>`).join('')}</ol>
 <p class="mut" style="margin:0">Paid Shop orders count. Rewards apply on orders from ${money(R.minSpend)} before delivery. If an order doesn't qualify, the reward waits for your next one that does.</p>
 <h2 style="margin-top:38px">Give ${money(R.refGive)}, get ${money(R.refGet)}</h2>
 <ol class="rwref"><li><b>Share your code</b><span class="mut">Find it in My account, with a link you can send on WhatsApp.</span></li><li><b>Your friend saves ${money(R.refGive)}</b><span class="mut">On their first Snavvo order from ${money(R.minSpend)}.</span></li><li><b>You get ${money(R.refGet)} credit</b><span class="mut">Once their order is paid and on its way. It comes off your next order automatically.</span></li></ol>
 <div class="rwacts">${u?`<a class="sbtn teal" href="/account">Get my referral code</a>`:`<a class="sbtn teal" href="/login">Create a free account</a>`}<a class="sbtn line" href="/shop">Shop keepsakes</a></div>
 <h2 style="margin-top:38px;font-size:20px">The fine print</h2>
 <ul class="rwfine"><li>Rewards and codes apply to Shop orders from ${money(R.minSpend)} (before delivery). Every order leaves at least S$1 to pay.</li>
  <li>Loyalty rewards and credits need a free Snavvo account. Guests can still use a friend's code or a promo code.</li>
  <li>One code per order. A promo code replaces loyalty rewards and credits on that order; they don't combine.</li>
  <li>Referral codes are for a friend's first order only. You can't use your own code, or a code from someone at the same email, mobile number or address.</li>
  <li>Referral credit is added when your friend's order is paid and dispatched. You can earn up to ${R.refCap} referral credits a year. Credits expire ${R.creditMonths} months after they are added.</li>
  <li>Rewards have no cash value and can't be exchanged or transferred. We may cancel rewards gained through misuse.</li></ul>`}
function hideSite(){document.body.classList.remove('sitemode');document.title='Snavvo'}
$$('#site [data-go]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();const t=$('#a-'+a.dataset.go);if(t)t.scrollIntoView({behavior:'smooth'})}));
$$('[name=qWho]').forEach(r=>r.onchange=()=>{const org=$('[name=qWho]:checked').value==='org';$('#corpBox').hidden=!org;$('#enqForm').hidden=org});
$('#enqForm').onsubmit=e=>{e.preventDefault();const c=$('#qContact').value.trim(),isMail=/@/.test(c),err=(m,f)=>{$('#qErr').textContent=m;if(f)$(f).focus()};
 const v={kind:'check-date',who:'private',date:$('#qDate').value,guests:+$('#qGuests').value||0,type:$('#qType').value,pkg:$('#qPkg').value,name:$('#qName').value.trim(),email:isMail?c:'',mobile:isMail?'':c,t:Date.now()};
 if(!v.date)return err('Please pick your event date.','#qDate');if(v.date<new Date(Date.now()+288e5).toISOString().slice(0,10))return err('That date has passed. Please pick a date from today.','#qDate');
 if(!v.guests)return err('Please add your guest count.','#qGuests');if(!v.name)return err('Please add your name.','#qName');
 if(isMail?!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c):!/^\+?[\d\s-]{8,}$/.test(c))return err('Please add an email or a mobile number so we can reply.','#qContact');
 $('#qErr').textContent='';const ok=()=>{$('#enqForm').style.display='none';const t=$('#enqThanks');t.classList.add('on');t.focus()};
 if(CLOUD&&CLOUD.on){const b=$('#enqForm button[type=submit]');if(b)b.disabled=true;CLOUD.enquiry(v).then(ok).catch(()=>{if(b)b.disabled=false;toast('Could not send. Please check your connection and try again.','x')});return}
 S.enquiries=S.enquiries||[];S.enquiries.push(v);save();ok()};

// /events: packages (event activations by Snavvo). From-prices; the quote confirms hours and keepsakes.
const PKGS=[{id:'essential',name:'Essential',from:688,hours:2,keep:100,features:['2 hours on site','Up to 100 keepsakes','Station, crew, set-up and pack-down','Guest ordering by QR code','Proof pack after the event']},
 {id:'signature',name:'Signature',from:1288,hours:3,keep:200,hot:true,features:['3 hours on site','Up to 200 keepsakes','Branded frame with your logo on every piece','Live pickup screen','Proof pack after the event']},
 {id:'premium',name:'Premium',from:2188,hours:4,keep:350,features:['4 hours on site','Up to 350 keepsakes','Branded frame with your logo','30 NFC keychains that open your event gallery','Proof pack after the event']}];
function renderPackages(){const g0=$('#pkgGrid');if(g0)g0.innerHTML=PKGS.map(p=>`<div class="plan${p.hot?' hot':''}">${p.hot?'<span class="flag">Most popular</span>':''}<h3>${p.name}</h3><div class="amt"><small>from</small> S$${p.from.toLocaleString('en-SG')}</div><p class="mut" style="margin:0">${p.hours} hours · up to ${p.keep} keepsakes</p><ul>${p.features.map(f=>`<li>${I('check')}${esc(f)}</li>`).join('')}</ul><a class="sbtn ${p.hot?'teal':'dark'} wide" href="/events" data-pkg="${p.name}">Check my date</a></div>`).join('');
 $$('#pkgGrid [data-pkg]').forEach(a=>a.onclick=e=>{e.preventDefault();const s0=$('#qPkg');if(s0)s0.value=a.dataset.pkg;const t=$('#a-quote');if(t)t.scrollIntoView({behavior:'smooth'});setTimeout(()=>{const d=$('#qDate');if(d)d.focus({preventScroll:true})},500)});
 const n=(shopR().whatsapp||'').replace(/[^\d]/g,'');$$('[data-wa]').forEach(wa=>{wa.hidden=!n;if(n)wa.href=`https://wa.me/${n}?text=${encodeURIComponent('Hi Snavvo, I would like to check a date for an event.')}`})}
function renderHow(){const R=shopR(),d=$('#howDlv');if(d)d.textContent=`Standard delivery is tracked and costs ${money(R.deliveryFee)}. Orders from ${money(R.freeOver)} ship free.${R.mailOn!==false?` A single keepsake can also go by untracked mail for ${money(R.mailFee)}.`:''}`}
// Cart count in the menu (this device's Shop cart) and the mobile sticky bar.
function cartPcs(){if(g.cart&&g.cart.length&&bmode())return g.cart.length;try{const c=JSON.parse(sessionStorage.getItem('snv_cart')||'null');return c&&c.cart?c.cart.length:0}catch(e){return 0}}
function updCart(){const n=cartPcs(),c=$('#cartCnt'),a=$('#navCart');if(c){c.hidden=!n;c.textContent=n}if(a){a.href=n?'/#order':'/shop';a.setAttribute('aria-label',n?`Cart, ${n} keepsake${n>1?'s':''}`:'Cart is empty')}}
function updSticky(pg){const t=$('#mbarTxt'),go=$('#mbarGo'),R=shopR(),bs=liveBundles();if(!t)return;const each=bs.length?Math.min(...bs.map(b=>b.price/b.size)):0;
 t.textContent=[each?`From ${money(Math.round(each*100)/100)}`:'',+R.freeOver?`Free delivery from ${money(R.freeOver)}`:''].filter(Boolean).join(' · ');
 pg=pg||curPage();const sel=(pg==='shop'||pg==='')&&typeof shopPick==='function'?shopPick():null;if(go)go.href=pg==='shop'&&sel?'/#bundle-'+sel.id:'/shop';
 const bar=$('#mbar');if(bar)bar.hidden=['login','account','track','quote'].includes(pg)}
// Star rating, reviews and events done: only real numbers entered in Settings → Checkout rules are shown.
function renderProof(){const P=(shopR().proof)||{},r=+P.rating,n=+P.reviews,ev=+P.events;
 $$('[data-proof]').forEach(el=>{const parts=[];if(r>0&&n>0)parts.push(`<span><span class="stars" aria-hidden="true">${I('star').repeat(Math.round(r))}</span>${r.toFixed(1)} from ${n} review${n>1?'s':''}</span>`);if(ev>0)parts.push(`<span>${I('heart')}${ev} event${ev>1?'s':''} done</span>`);el.innerHTML=parts.join('');el.hidden=!parts.length})}

// ===== Shop, Login, My account =====
const SHOP_ART={key:'key:1',sqm:'sq:2',rdm:'rd:1',bad:'badge:2',bot:'opener:0',mir:'mirror:3'};
const shopPrice=p=>{const o=S.outlets[0]||{prices:{}};return (o.prices||{})[p.id]??p.price};
// Bundle picture: a tray of up to 9 photo tiles.
function bundleArt(n){const k=Math.min(n,16),c=Math.ceil(Math.sqrt(k)),r=Math.ceil(k/c),gap=6,w=(120-gap*(c+1))/c,h=w,top=(120-(r*h+gap*(r-1)))/2;let out='';
 for(let t=0;t<k;t++){const row=Math.floor(t/c),inRow=row===r-1?k-row*c:c,left=(120-(inRow*w+gap*(inRow-1)))/2,x=left+(t-row*c)*(w+gap),y=top+row*(h+gap);out+=ph((t+n)%6,t%3===1?'rd':'sq',x,y,w)}
 return `<svg viewBox="0 0 120 120" aria-hidden="true">${out}</svg>`}
function prodLine(b){return b.prods.map(id=>PROD(id)).filter(p=>p&&!p.custom).map(p=>esc(p.name)).join(' · ')}
// The bundle picked on /shop (the "Most popular" one until the shopper picks another). Also used by the sticky bar.
let SHOP_SEL=null;
const shopDefault=()=>{const bs=liveBundles();return (bs.find(b=>b.featured)||bs.find(b=>b.size===9)||bs.find(b=>/most popular/i.test(b.badge||''))||bs[Math.floor(bs.length/2)]||{}).id||null};
const shopPick=()=>{const bs=liveBundles();return bs.find(b=>b.id===SHOP_SEL)||bs.find(b=>b.id===shopDefault())||null};
// Delivery line on each bundle card (amounts from Settings).
function dlvLine(b){const R=shopR(),fo=+R.freeOver||0;return (fo&&b.price>=fo?'<b>Free delivery</b>':`Delivery ${money(R.deliveryFee)}${fo?` · free from ${money(fo)}`:''}`)+(b.size===1&&R.mailOn!==false?` · or ${money(R.mailFee)} untracked mail`:'')}
function renderShop(){const ev=S.events.find(e=>e.type==='online'),bs=liveBundles(),base=bs[0];
 let held=null;try{held=JSON.parse(sessionStorage.getItem('snv_cart')||'null')}catch(e){}const hb=held&&held.bundle&&BUN(held.bundle);
 $('#shopResume').innerHTML=hb&&held.cart&&held.cart.length?`<div class="resume"><span>${I('cart')}<b>${held.cart.length} of ${hb.size}</b> photos in your ${esc(hb.name)}</span><a class="sbtn teal sm" href="#order">Continue ${I('right')}</a></div>`:'';
 $('#bundleGrid').innerHTML=bs.length?bs.map(b=>{const save=base&&b!==base&&base.price/base.size>b.price/b.size?Math.round((base.price/base.size-b.price/b.size)*b.size*100)/100:0;
  const on=b.id===(shopPick()||{}).id;
  return `<label class="bcard${on?' on':''}"><input type="radio" class="sr" name="bun" value="${esc(b.id)}" ${on?'checked':''}>${b.badge?`<span class="flag">${esc(b.badge)}</span>`:''}${on?`<span class="bchk" aria-hidden="true">${I('check')}</span>`:''}<div class="bart">${bundleArt(b.size)}</div>
  <div class="bnum"><b>${b.size}</b><span>keepsake${b.size>1?'s':''}</span></div><h3>${esc(b.name)}</h3><div class="bpr">${money(b.price)}</div>
  <span class="each">${eachL(b)} each${save?` · <em>save ${money(save)}</em>`:''}</span><span class="sz">${prodLine(b)}</span><span class="xtra">${I('plus')}Need more? Extras ${eachL(b)} each</span>
  <span class="dlv">${I('truck')}<span>${dlvLine(b)}</span></span></label>`}).join(''):`<div class="empty" style="grid-column:1/-1"><b>The shop is restocking.</b><p class="mut" style="margin:6px 0 0">Please check back soon.</p></div>`;
 {const sel=shopPick(),go=$('#bunGo');if(go){go.hidden=!sel;if(sel){go.href='/#bundle-'+sel.id;go.innerHTML=`Make yours with ${esc(sel.name)} · ${money(sel.price)} ${I('right')}`}}
  $$('#bundleGrid input[name=bun]').forEach(r=>r.onchange=()=>{SHOP_SEL=r.value;renderShop();updSticky();const n=$(`#bundleGrid input[value="${r.value}"]`);if(n)n.focus()});
  const ad=$('#addonNote'),R=shopR();if(ad)ad.innerHTML=`${I('plus')}<span><b>Add-ons:</b> keychain or bottle opener +${money(R.addonPiece)} a piece · NFC chip on a keychain +${money(R.nfcFee)}</span>`}
 $('#shopGrid').innerHTML=PRODUCTS.filter(p=>bs.some(b=>b.prods.includes(p.id))&&(!ev||prodOn(ev,p))).map(p=>`<article class="sitem"><div class="art" data-art="${SHOP_ART[p.id]||'sq:0'}" data-photo="${p.id}"></div><h3>${esc(p.name)}</h3><span class="sz">${esc(p.sub)}</span></article>`).join('')}

// /operators: software plans for vendors (Free, Event Pass, Pro). Prices from Settings → Pricing model.
let BILL='month';
function renderOperators(){const R=planR(),go=`<a class="sbtn dark wide" href="/admin">Open the operator portal</a>`,yr=R.yearlyOn!==false&&+R.yearly>0,save=yr?Math.round((+R.monthly*12-+R.yearly)*100)/100:0;
 $$('.bill [data-bill]').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.bill===BILL);b.onclick=()=>{BILL=b.dataset.bill;renderOperators()}});const bl=$('.bill');if(bl)bl.hidden=!yr||R.monthlyOn===false;if(!yr)BILL='month';
 const plans=[{id:'free',name:'Free',amt:`S$0 <small>+ ${money(R.freeFee)} a keepsake</small>`,blurb:`${+R.freeEvents||1} event a month. Pay only for the keepsakes you make.`,features:['Guest ordering by QR code','Standard crop and fit to every keepsake size','Photo quality checks','Print-ready PDF per order','Keepsake fees billed through Stripe']}];
 if(R.passesOn)plans.push({id:'pass',name:'Event Pass',amt:`${money(R.pass24)} <small>24 hours</small>`,amt2:`${money(R.pass48)} for 48 hours`,blurb:'Everything in Pro for one event. Ends on its own, no subscription, no keepsake fees.',features:['Unlimited events while it runs','Borders, banners and frame templates','Guest decorations: stickers, text, logo','Custom machine sizes','Download guest photos (single or ZIP)']});
 if(R.monthlyOn)plans.push({id:'pro',name:'Pro',hot:true,amt:BILL==='year'&&yr?`${money(R.yearly)} <small>/ year</small>`:`${money(R.monthly)} <small>/ month</small>`,amt2:BILL==='year'&&yr?(save>0?`Save ${money(save)} a year`:''):(yr?`or ${money(R.yearly)} a year`:''),blurb:'For regular vendors. Every day, every event, no keepsake fees. Cancel any time.',features:['Everything in Event Pass','Unlimited events, every day','No keepsake fees','Manage billing yourself']});
 $('#planGrid').innerHTML=plans.map(pl=>`<div class="plan${pl.hot?' hot':''}">${pl.hot?'<span class="flag">Best value</span>':''}<span class="tierb ${pl.id==='free'?'free':pl.id==='pro'?'pro':''}">${pl.name}</span>
  <div class="amt">${pl.amt}</div>${pl.amt2?`<div class="mut" style="margin-top:-6px;font-weight:700">${pl.amt2}</div>`:''}
  <p class="mut" style="margin:0">${esc(pl.blurb)}</p><ul>${pl.features.map(f=>`<li>${I('check')}${esc(f)}</li>`).join('')}</ul>${go}</div>`).join('');
 $('#planNote').innerHTML=`Plans are for businesses running Snavvo at their own events. Prices include GST. New to Snavvo? <a href="/events#a-quote">Talk to us</a> to set up your account.`;
 $$('[data-signup]').forEach(a=>a.onclick=()=>{setTimeout(()=>authTab('up'),0)});
 $$('[data-want]').forEach(b=>b.onclick=async()=>{if(!CLOUD.on){toast('Plans open on snavvo.com.','x');return}if(!CLOUD.user){sessionStorage.setItem('snv_next','operators');navTo('login');return}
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
 $('#inLink').onclick=async()=>{const m=$('#inMsg'),email=$('#inEmail').value.trim();if(!CLOUD.on)return off('#inMsg');if(!email){m.textContent='Enter your email above first.';return}
  m.classList.remove('ok');try{await CLOUD.customer.magicLink(email);m.classList.add('ok');m.textContent=`If ${email} has an account, a sign-in link is on its way. Open it on this device.`}catch(err){m.textContent=err.message}};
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
 ${rwRowsC(d).map(([l,a])=>`<tr><td>${esc(l)}</td><td>−${money(a)}</td></tr>`).join('')}<tr><td>Delivery</td><td>${+d.delivery_fee?money(d.delivery_fee):'Free'}</td></tr><tr class="tt"><td>Total${d.paid?' paid':''}</td><td>${money(total)}</td></tr>
 <tr class="gl"><td>Includes GST (${rate}%)</td><td>${money(gst)}</td></tr><tr class="gl"><td>Amount before GST</td><td>${money(total-gst)}</td></tr></table>
 ${f.address?`<div class="rc-addr"><b>Delivering to</b><br>${esc(f.name||'')}${f.phone?' · '+esc(f.phone):''}<br>${esc(f.address)}${f.unit?' '+esc(f.unit):''}<br>Singapore ${esc(f.postal||'')}${f.notes?`<br><span class="mut">Note: ${esc(f.notes)}</span>`:''}</div>`:''}
 <p class="rc-foot">Prices include GST. Powered by Custominations.</p>`}
// Order again: rebuilds a paid Shop order (same photos, keepsakes and bundle) as a new cart. Prices are worked out
// again at checkout, so a changed bundle price or delivery fee applies. Photos are fetched from the order's storage.
async function reorder(o,btn){const d=o.data||{},lab=btn.innerHTML;
 const hasCart=g.cart.length||(()=>{try{const c=JSON.parse(sessionStorage.getItem('snv_cart')||'null');return c&&c.cart&&c.cart.length}catch(e){return 0}})();
 if(hasCart&&btn.dataset.sure!=='1'){btn.dataset.sure='1';btn.innerHTML=`${I('repeat')}Replace my current cart?`;setTimeout(()=>{if(btn.isConnected){btn.dataset.sure='';btn.innerHTML=lab}},6000);return}
 btn.disabled=true;btn.innerHTML=`${I('repeat')}Getting your photos…`;
 try{const items=(d.items||[]).filter(i=>i.imgPath&&PROD(i.prod));
  const imgs=await Promise.all(items.map(i=>CLOUD.customer.photo(i.imgPath).catch(()=>null)));
  const cart=[];items.forEach((i,k)=>{if(imgs[k])cart.push({prod:i.prod,spec:i.spec||PROD(i.prod).spec,qty:Math.max(1,+i.qty||1),img:imgs[k]})});
  const missing=(d.items||[]).length-cart.length;
  if(!cart.length){toast('The photos from this order are no longer available. Pick a bundle to start again.','image');navTo('shop');return}
  const live=liveBundles(),n=cart.reduce((a,c)=>a+c.qty,0);
  let b=d.bundle&&BUN(d.bundle.id);if(!b||!b.active)b=live.filter(x=>x.size>=n).sort((x,y)=>x.size-y.size)[0]||live.slice().sort((x,y)=>y.size-x.size)[0];
  if(!b){toast('The Shop is closed right now. Please try again later.','x');return}
  const fit=cart.filter(c=>b.prods.includes(c.prod)),dropped=cart.length-fit.length;
  g.cart=fit;g.bundle=b.id;g.lastSlot=null;g.moreOk=fit.reduce((a,c)=>a+c.qty,0)>b.size;saveCart();await CARTDB.busy;
  const gone=missing+dropped;toast(gone?`Your order is back in the cart. ${gone} keepsake${gone>1?'s':''} could not be added again.`:'Your order is back in the cart. Check it over, then pay.','image');
  history.pushState(null,'','/#bundle-'+b.id);route()}
 catch(e){toast('Sorry, we could not load that order. Please try again.','x')}
 finally{if(btn.isConnected){btn.disabled=false;btn.innerHTML=lab;btn.dataset.sure=''}}}
function rwRowsC(d){const r=(d&&d.rewards)||{},out=[];if(r.reward)out.push([r.reward.kind==='addon'?`${ordN(r.reward.n)}-order reward: free add-on`:`${ordN(r.reward.n)}-order reward${r.reward.freeShip?' (+ free delivery)':''}`,+r.reward.amount]);if(r.credits)out.push(['Referral credit',+r.credits.amount]);if(r.referral)out.push([`Friend's code ${r.referral.code}`,+r.referral.amount]);if(r.coupon)out.push([`Code ${r.coupon.code} (${r.coupon.label})`,+r.coupon.amount]);return out.filter(x=>x[1]>0)}
function openReceipt(o){let w=$('#rcpt');if(!w){w=document.createElement('div');w.id='rcpt';w.className='rcpt-wrap';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');document.body.appendChild(w)}
 w.innerHTML=`<div class="rcpt">${receiptHTML(o)}<div class="rc-acts"><button class="sbtn line sm" id="rcPrint">${I('printer')}Print or save PDF</button><button class="sbtn dark sm" id="rcClose">Close</button></div></div>`;w.hidden=false;
 const close=()=>{w.hidden=true;document.body.classList.remove('printrc')};$('#rcClose').onclick=close;w.onclick=e=>{if(e.target===w)close()};
 $('#rcPrint').onclick=()=>{document.body.classList.add('printrc');setTimeout(()=>{window.print();setTimeout(()=>document.body.classList.remove('printrc'),500)},50)}}
async function payNow(id,btn){if(btn){btn.disabled=true;btn.textContent='Opening payment…'}try{location.href=await CLOUD.checkout({kind:'order',orderId:id})}catch(e){toast(e.code==='NOT_CONFIGURED'?'Online payment is not switched on yet. We will email you PayNow details.':e.message,'x');if(btn){btn.disabled=false;btn.textContent='Pay now'}}}
async function renderRwCard(){const C2=$('#rwCard');if(!C2||!CLOUD.myRewards)return;let r;try{r=await CLOUD.myRewards()}catch(e){C2.innerHTML=`<h2 class="rwh">Snavvo Rewards</h2><p class="mut" style="margin:0">We couldn't load your rewards just now. Please refresh the page.</p>`;return}
 if(!r||!r.member||!$('#rwCard'))return;const R={...rwR(),...(r.rules||{})},L=(R.ladder||[]).slice().sort((a,b)=>a.n-b.n),paid=+r.paidOrders||0,used=new Set(r.usedRewards||[]),top=Math.max(...L.map(x=>x.n),paid+1),ms=new Set(L.map(x=>x.n));
 const ready=L.filter(x=>x.n<=paid+1&&!used.has('L'+x.n)),next=L.find(x=>x.n>paid+1&&!used.has('L'+x.n)),link=`${location.origin}/shop?ref=${encodeURIComponent(r.code||'')}`;
 const msg=`Get ${money(R.refGive)} off your first Snavvo photo keepsakes with my code ${r.code}: ${link}`;
 C2.innerHTML=`<h2 class="rwh">Snavvo Rewards</h2>
  <ol class="rwprog" aria-label="${paid} paid order${paid===1?'':'s'} so far">${Array.from({length:Math.min(top,12)},(_,i)=>`<li class="${i<paid?'done':''}${ms.has(i+1)?' ms':''}" aria-hidden="true">${i+1}</li>`).join('')}</ol>
  <p class="rwstat">${I('spark')}<span>You have made <b>${paid} paid order${paid===1?'':'s'}</b>.${ready.length?` <b>Ready on your next order from ${money(R.minSpend)}:</b> ${rwStepText(ready[0])}${ready[0].kind==='addon'?' (add a keychain or bottle opener)':''}.`:next?` <b>${next.n-paid-1>0?next.n-paid-1+' more order'+(next.n-paid-1>1?'s':'')+' to go':'Next order'}</b> to unlock ${rwStepText(next)} on your ${ordN(next.n)} order.`:' You have unlocked every reward. Thank you!'}</span></p>
  ${+r.credit>0?`<p class="rwstat">${I('gift')}<span><b>${money(r.credit)} credit</b> comes off your next order from ${money(R.minSpend)}${r.creditExpires?`. Use it by ${new Date(r.creditExpires).toLocaleDateString('en-SG',{day:'numeric',month:'short',year:'numeric'})}`:''}.</span></p>`:''}
  <h3 style="margin:6px 0 0;font-size:16px">Give ${money(R.refGive)}, get ${money(R.refGet)}</h3>
  <div class="rwmycode"><code id="rwMy">${esc(r.code||'')}</code><button type="button" class="sbtn line sm" id="rwCopy">${I('copy')}Copy link</button><a class="sbtn teal sm" id="rwWa" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${I('chat')}Share on WhatsApp</a></div>
  <p class="mut" style="margin:0;font-size:14px">Friends get ${money(R.refGive)} off their first order from ${money(R.minSpend)}. You get ${money(R.refGet)} credit when it ships. ${+r.referralsThisYear} of ${R.refCap} referral credits earned this year${+r.referralsPending?` · ${r.referralsPending} on the way`:''}. <a href="/rewards">How it works</a></p>`;
 const cp=$('#rwCopy');if(cp)cp.onclick=async()=>{try{if(navigator.share&&matchMedia('(pointer:coarse)').matches){await navigator.share({title:'Snavvo',text:msg,url:link});return}await navigator.clipboard.writeText(link);cp.lastChild.textContent='Copied'}catch(e){if(e&&e.name==='AbortError')return;cp.lastChild.textContent='Copy failed'}setTimeout(()=>{if(cp.isConnected)cp.lastChild.textContent='Copy link'},2000)}}
async function renderAccount(){const box=$('#acctBody');
 if(!CLOUD.on){box.innerHTML=`<div class="empty"><h2>My account</h2><p class="mut">Accounts work on snavvo.com.</p></div>`;return}
 if(!CLOUD.user){navTo('login');return}
 const pf=CLOUD.profile||{},nm=pf.full_name||'',tier=CLOUD.tier(),op=CLOUD.isOperator(),guest=CLOUD.customer.isGuest();let gEmail='';try{gEmail=(JSON.parse(sessionStorage.getItem('snv_gmail')||'""')||'')}catch(e){}
 const paidBack=guest&&ACCT_FOCUS&&ACCT_FOCUS.mode!=='unpaid';
 box.innerHTML=`<div class="acct${paidBack?' paidback':''}"><div style="display:grid;gap:18px">
  ${guest?`<div class="acard" id="gaCard"><h1 id="gaH" tabindex="-1">Create your free account</h1><p class="mut" style="margin:0">You checked out as a guest, so your orders are saved on this device only. Guests need an account to:</p>
   <ul class="gwhy"><li>${I('clock')}<span><b>Track your order</b> while we make it</span></li><li>${I('truck')}<span><b>Track your shipping</b> once it is on its way</span></li><li>${I('download')}<span><b>Download your receipts</b> any time</span></li>${rwR().on?`<li>${I('gift')}<span><b>Earn Snavvo Rewards</b>: ${money(+(rwR().ladder[0]||{}).amount||5)} off your ${ordN(+(rwR().ladder[0]||{}).n||3)} order, and ${money(rwR().refGet)} for every friend you refer</span></li>`:''}</ul>
   <p class="mut" style="margin:0;font-size:14px">Free, on any phone or computer. Your orders so far move into it.</p>
   ${CLOUD.user.new_email?`<div class="afocus ok">${I('check')}<span>We sent a link to <b>${esc(CLOUD.user.new_email)}</b>. Open it to finish creating your account. Check your spam folder too.</span></div>`:''}
   <form id="gaForm" class="authform"><label class="sfld">Email<input id="gaEmail" type="email" autocomplete="email" value="${esc(CLOUD.user.new_email||gEmail||'')}" required></label><p class="mut" style="margin:0;font-size:13px">We'll email you a link to confirm. No password needed.</p><p class="authmsg" id="gaMsg" role="status"></p><button class="sbtn teal wide">${CLOUD.user.new_email?'Send the link again':'Create my account'}</button></form>
   <a class="linkbtn" href="/login" style="align-self:flex-start">I already have an account</a></div>`:`<div class="acard"><div class="avatar">${esc((nm||CLOUD.user.email||'?').trim()[0].toUpperCase())}</div><div><h1>${esc(nm||'Your account')}</h1><div class="mut">${esc(CLOUD.user.email)}</div></div>
   <form id="pfForm" class="authform"><label class="sfld">Name<input id="pfName" value="${esc(nm)}" autocomplete="name"></label><label class="sfld">Mobile<input id="pfPhone" value="${esc(pf.phone||'')}" inputmode="tel" autocomplete="tel"></label><p class="authmsg" id="pfMsg"></p><button class="sbtn line wide">Save details</button></form>
   <button class="linkbtn" id="soCust" style="align-self:flex-start">Sign out</button></div>`}
  ${(pf.delivery&&pf.delivery.address)?`<div class="acard"><h3>Delivery address</h3><p class="mut" style="margin:0">${esc(pf.delivery.name||'')}${pf.delivery.phone?' · '+esc(pf.delivery.phone):''}<br>${esc(pf.delivery.address)}${pf.delivery.unit?' '+esc(pf.delivery.unit):''}<br>Singapore ${esc(pf.delivery.postal||'')}</p><p class="mut" style="margin:0;font-size:13px">Used to fill in your next order. Change it at checkout.</p></div>`:''}
  ${!guest&&rwR().on?`<div class="acard rwcard" id="rwCard" aria-live="polite"><h2 class="rwh">Snavvo Rewards</h2><p class="mut" style="margin:0">Loading your rewards…</p></div>`:''}
  <div class="acard" id="dataCard"><h3>Your data</h3><p class="mut" style="margin:0">Download a copy of what Snavvo holds about you${op?'':', or delete your account'}. See our <a href="/privacy">Privacy policy</a>.</p>
   <div style="display:flex;flex-wrap:wrap;gap:8px"><button class="sbtn line sm" type="button" id="dlData">${I('download')}Download my data</button>${op?'':`<button class="sbtn line sm" type="button" id="delAcct">${I('trash')}Delete my account</button>`}</div>${op?'<p class="mut" style="margin:0;font-size:13px">Staff logins are removed by your HQ admin.</p>':''}<p class="authmsg" id="dataMsg" role="status"></p></div>
  ${op?`<div class="acard"><h3>Operator</h3><p class="mut" style="margin:0">You also have access to the Snavvo operator portal.</p><a class="sbtn dark wide" href="/admin">Open operator portal ${I('right')}</a></div>`:''}
 </div><div class="acard ocard"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2>My orders</h2><a class="sbtn teal sm" href="/shop">New order ${I('plus')}</a></div><div id="acctFocus"></div><div class="olist" id="olist"><p class="mut">Loading your orders…</p></div></div></div>`;
 const so=$('#soCust');if(so)so.onclick=()=>CLOUD.signOut();
 const dd=$('#dlData');if(dd)dd.onclick=async()=>{const m=$('#dataMsg');dd.disabled=true;m.classList.remove('ok');try{const j=await CLOUD.customer.exportData();await download(`snavvo_my_data_${new Date().toLocaleDateString('en-CA')}.json`,new Blob([JSON.stringify(j,null,2)],{type:'application/json'}));m.classList.add('ok');m.textContent='Your data file is downloaded. Photos of past orders are not included; email us if you need them.'}catch(e){m.textContent='Could not prepare your data. Please try again.'}finally{dd.disabled=false}};
 const da=$('#delAcct');if(da)da.onclick=async()=>{const m=$('#dataMsg');m.classList.remove('ok');const typed=await confirmDelete({n:1,label:'your account',text:'This permanently deletes your Snavvo account, saved details, rewards and order photos. Order records we must keep for tax (order number, items and amount) are kept without your contact details. This can\'t be undone.'});if(typed!=='DELETE')return;
  da.disabled=true;m.textContent='Deleting…';try{await CLOUD.customer.deleteAccount(typed);await CLOUD.signOut()}catch(e){da.disabled=false;m.textContent=e.message||'Could not delete your account. Please try again.'}};if($('#rwCard'))renderRwCard();
 const ga=$('#gaForm');if(ga)ga.onsubmit=async e=>{e.preventDefault();const m=$('#gaMsg'),em=$('#gaEmail').value.trim();m.classList.remove('ok');const bt=ga.querySelector('.sbtn'),busy=(f,on,l)=>{bt.disabled=on;if(l)bt.textContent=l};busy(ga,true,'Sending…');
  try{await CLOUD.customer.linkEmail(em);m.classList.add('ok');m.textContent=`Almost done. Open the link we sent to ${em} to finish creating your account.`;busy(ga,false,'Send the link again')}catch(err){busy(ga,false,'Save my account');m.textContent=err.message}};
 if($('#pfForm'))$('#pfForm').onsubmit=async e=>{e.preventDefault();const m=$('#pfMsg');try{await CLOUD.customer.save({full_name:$('#pfName').value.trim(),phone:$('#pfPhone').value.trim()});m.classList.add('ok');m.textContent='Saved.'}catch(err){m.classList.remove('ok');m.textContent=err.message}};
 try{let os=await CLOUD.customer.orders();const L=$('#olist');if(!L)return;
  const draw=()=>{L.innerHTML=os.length?os.map(o=>{const d=o.data||{},[lab,cls]=OST(o),n=(d.items||[]).reduce((a,i)=>a+(+i.qty||0),0),path=((d.items||[])[0]||{}).imgPath,shop=o.data&&d.fulfil&&d.fulfil.method==='delivery';
   return `<div class="orow${ACCT_FOCUS&&ACCT_FOCUS.id===o.id?' focus':''}"><div class="th">${path?`<img alt="" data-ph="${esc(path)}">`:''}</div><div><b>${esc(o.ref)}</b><small>${new Date(o.created_at).toLocaleDateString('en-SG',{day:'numeric',month:'short',year:'numeric'})} · ${d.bundle?esc(d.bundle.name)+' · ':''}${n} keepsake${n===1?'':'s'}${d.total?` · ${money(d.total)}`:''}${shop?(d.gift?' · Gift for '+esc((d.fulfil||{}).name||''):' · Delivery'):''}</small>${shop&&d.ship&&(d.ship.no||d.ship.token)?`<div class="oship">${I('truck')}<span>Shipped with <b>${esc(d.ship.courier||'')}</b>${d.ship.no?' · '+esc(d.ship.no):' · untracked mail'}${/^https:\/\//i.test(d.ship.url||'')?` · <a href="${esc(d.ship.url)}" target="_blank" rel="noopener">Track parcel</a>`:''}${/^[a-f0-9]{32,64}$/.test(d.ship.token||'')?` · <a href="/track?t=${esc(d.ship.token)}">Dispatch photo</a>`:''}</span></div>`:''}
    ${shop?`<div class="oacts"><button class="linkbtn" data-rc="${esc(o.id)}">${I('tag')}${d.paid?'Receipt':'Order summary'}</button>${!d.paid&&o.status==='new'?`<button class="sbtn teal sm" data-pn="${esc(o.id)}">Pay now</button>`:''}${d.paid&&(d.items||[]).some(i=>i.imgPath)?`<button class="linkbtn" data-ro="${esc(o.id)}">${I('repeat')}Order again</button>`:''}</div>`:''}</div><span class="ost ${cls}">${esc(lab)}</span></div>`}).join('')
   :`<div class="empty"><p style="margin:0 0 12px"><b>No orders yet.</b></p><a class="sbtn teal" href="/shop">Make your first keepsake</a></div>`;
   $$('#olist [data-ph]').forEach(img=>CLOUD.customer.photo(img.dataset.ph).then(u=>{if(u)img.src=u}).catch(()=>{}));
   $$('#olist [data-rc]').forEach(b=>b.onclick=()=>{const o=os.find(x=>x.id===b.dataset.rc);if(o)openReceipt(o)});
   $$('#olist [data-pn]').forEach(b=>b.onclick=()=>payNow(b.dataset.pn,b));
   $$('#olist [data-ro]').forEach(b=>b.onclick=()=>{const o=os.find(x=>x.id===b.dataset.ro);if(o)reorder(o,b)})};
  draw();
  // Back from Stripe: confirm the payment (the webhook may take a few seconds), then show the receipt.
  const F=ACCT_FOCUS,fb=$('#acctFocus');if(F&&fb){const o=os.find(x=>x.id===F.id);history.replaceState(null,'','/account');
   if(F.mode==='unpaid'){fb.innerHTML=o&&!(o.data||{}).paid?`<div class="afocus warn">${I('lock')}<span><b>Payment not completed.</b> Your order ${esc(o.ref)} is saved. Pay whenever you're ready.</span><button class="sbtn teal sm" id="fbPay">Pay now</button></div>`:'';const fp=$('#fbPay');if(fp)fp.onclick=()=>payNow(F.id,fp);ACCT_FOCUS=null}
   else{cartClear();fb.innerHTML=`<div class="afocus">${I('spark')}<span><b>Confirming your payment…</b> This takes a few seconds.</span></div>`;
    for(let k=0;k<12;k++){const cur=os.find(x=>x.id===F.id);if(cur&&(cur.data||{}).paid)break;await new Promise(r=>setTimeout(r,2500));if(!$('#acctFocus'))return;os=await CLOUD.customer.orders().catch(()=>os);draw()}
    const cur=os.find(x=>x.id===F.id),ok=cur&&(cur.data||{}).paid;ACCT_FOCUS=null;draw();if(ok)track('payment_succeeded',{total:+((cur.data||{}).total||cur.total||0)});
    const gNow=CLOUD.customer.isGuest(),gAsk=gNow?`<span class="gask">Create your free account to track your order and shipping and download your receipts any time.</span><button class="sbtn teal sm" id="fbAcct">Create my account</button>`:'';
    fb.innerHTML=ok?`<div class="afocus ok">${I('check')}<span><b>Payment received. Thank you!</b> Order ${esc(cur.ref)} is confirmed and a receipt is on its way to your email.</span><button class="sbtn line sm" id="fbRc">View receipt</button>${gAsk}</div>`
     :`<div class="afocus">${I('spark')}<span><b>Thanks! We're confirming your payment.</b> PayNow can take a few minutes. This page updates when it's done.</span>${gAsk}</div>`;
    const fr=$('#fbRc');if(fr){fr.onclick=()=>openReceipt(cur);if(!gNow)openReceipt(cur)}
    // Guests: the account prompt comes straight after payment (not before, and not at checkout).
    const fa=$('#fbAcct');if(fa){fa.onclick=()=>{const c=$('#gaCard');if(c)c.scrollIntoView({behavior:'smooth',block:'start'});const i=$('#gaEmail');if(i)setTimeout(()=>i.focus({preventScroll:true}),300)}}}}}
 catch(e){const L=$('#olist');if(L)L.innerHTML='<p class="mut">Could not load your orders. Please refresh.</p>'}}

// account link + mobile menu
function updAcctLinks(){const u=CLOUD.user,gu=u&&CLOUD.customer.isGuest();[$('#navAcct'),...$$('[data-acct-link]')].forEach(a=>{if(!a)return;const t=gu?'My orders':u?'My account':'Login';if(a.id==='navAcct')a.setAttribute('aria-label',t);else a.textContent=t;a.href=u?'/account':'/login';if(a.dataset.sl!==undefined)a.dataset.sl=u?'account':'login'});
 if(document.body.classList.contains('sitemode')){const pg=curPage();if(pg==='account'&&!$('#sp-account').hidden)renderAccount();if(pg==='operators')renderOperators()}}
window.addEventListener('snv-auth',updAcctLinks);setTimeout(updAcctLinks,0);
$('#menuBtn').onclick=()=>{const o=document.body.classList.toggle('navopen');$('#menuBtn').setAttribute('aria-expanded',o)};
$$('#snavLinks a').forEach(a=>a.addEventListener('click',()=>{document.body.classList.remove('navopen');$('#menuBtn').setAttribute('aria-expanded','false')}));

// ===== Help pages: Delivery, Reprints, Terms of sale, Contact, FAQ =====
// Approved by Eugene on 10 Dec 2026 (no cancellations or refunds after payment). Set INFO_LIVE=false to hide the pages again.
const INFO_LIVE=true;const infoLive=()=>INFO_LIVE||/[?&]preview=1\b/.test(location.search);
const infoVals=()=>{const R=shopR(),d=+R.dispatchDays||0;return {R,d,dd:d?`${d} working day${d>1?'s':''}`:'a few working days',fee:money(+R.deliveryFee||0),free:money(+R.freeOver||0),gst:+R.gstRate||0,seller:R.seller||'Custominations Pte. Ltd.'}};
const waLink=n=>'https://wa.me/'+String(n).replace(/[^\d]/g,'');
// Privacy settings shown on /privacy and /vendor-terms. Keep in step with api/cleanup.js (RETAIN) and the 7-day event clean-up.
const PRIVACY={updated:'13 December 2026',dpoName:'Eugene, Founder',dpoEmail:'eugene@custominations.com',eventDays:7,shopPhotoDays:90,dispatchDays:90,enquiryMonths:12,quoteMonths:12,recordYears:5,inactiveYears:3,analyticsDays:90,vendorTermsVersion:'2026-12-13'};
const INFO={
 delivery:{title:'Delivery',body:()=>{const v=infoVals();return `<p class="lead">We deliver Shop orders to any address in Singapore. Online orders are not available for pickup.</p>
  <h2>When it ships</h2><p>We print, press and pack every keepsake to order, then dispatch it within ${v.dd} of payment. Working days are Monday to Friday, excluding Singapore public holidays. For orders of more than 30 pieces we will tell you if we need longer.</p>
  <h2>Delivery fee</h2><ul><li>Orders under ${v.free}: ${v.fee}</li><li>Orders of ${v.free} and above: free</li></ul><p>The fee is shown at checkout before you pay.</p>
  <h2>Tracking your order</h2><p>Your order and its status are in <a href="/account">My account</a>. We email your receipt as soon as your order is paid.</p>
  <h2>Changing the address</h2><p>Contact us before your order is dispatched and we will update it. If a parcel comes back to us because the address was wrong or nobody could receive it, we may charge the delivery fee again to resend it.</p>`}},
 reprints:{title:'Reprints',body:()=>`<p class="lead">Every keepsake is made to order with your own photo, so all sales are final. Once you have paid, orders cannot be cancelled or refunded. If something is wrong with what we made, we will reprint it.</p>
  <h2>Damaged or faulty pieces</h2><p>If a piece arrives damaged, misprinted or faulty, tell us within 7 days of delivery and send a photo of it. We will reprint it and deliver it again at no cost to you.</p>
  <h2>What we cannot reprint for free</h2><ul><li>Photos that were blurry, dark or low resolution when uploaded. The editor warns you before you add a low-quality photo.</li><li>Faces or details placed outside the safe line in the editor.</li><li>Small colour differences between your screen and the printed piece.</li></ul>`},
 terms:{title:'Terms of sale',body:()=>{const v=infoVals(),R=v.R;return `<p class="lead">These terms apply when you buy keepsakes from the Snavvo online Shop. Event orders made at a booth or station follow the event organiser's arrangements.</p>
  <h2>Who you are buying from</h2><p>Snavvo is run by ${esc(v.seller)}${R.uen?`, UEN ${esc(R.uen)}`:''}, a company registered in Singapore${R.address?`, at ${esc(R.address)}`:''}.</p>
  <h2>Prices and payment</h2><p>Prices are in Singapore dollars${v.gst?` and include GST at ${v.gst}%`:''}. Bundle prices and the price of extra pieces are shown before you pay. You pay online by card or PayNow through Stripe; we never see or store your card details. We start making your order once payment is received. All sales are final: paid orders cannot be cancelled or refunded.</p>
  <h2>Your photos</h2><p>By uploading a photo you confirm that you have the right to use it and that it does not break the law or anyone else's rights. We may refuse to print a photo that is offensive, unlawful or uses someone else's brand. If we do, we will ask you for another photo.</p>
  <h2>The products</h2><p>Sizes are listed on the Shop page and may vary by about 1 mm. Colours can look slightly different in print than on a screen. Magnets, badges and keychains contain small parts and are not toys: keep them away from young children.</p>
  <h2>Delivery and reprints</h2><p>See <a href="/delivery">Delivery</a> and <a href="/reprints">Reprints</a>.</p>
  <h2>Privacy</h2><p>We handle your photos and details as set out in our <a href="/privacy">Privacy policy</a>, under Singapore's Personal Data Protection Act. Your orders are visible to you and to the Snavvo staff who make and deliver them.</p>
  <h2>Liability</h2><p>If something goes wrong, our responsibility is limited to reprinting the affected pieces. Nothing in these terms limits your rights under Singapore law.</p>
  <h2>Governing law</h2><p>These terms are governed by the laws of Singapore.</p>`}},
 privacy:{title:'Privacy policy',body:()=>{const v=infoVals(),R=v.R,co=esc(v.seller),dpo=esc(PRIVACY.dpoEmail),row=(...c)=>`<tr>${c.map(x=>`<td>${x}</td>`).join('')}</tr>`;return `<p class="lead">This policy explains what personal data Snavvo collects, why, who sees it, how long we keep it and how you can control it. It follows Singapore's Personal Data Protection Act 2012 (PDPA). Last updated ${PRIVACY.updated}.</p>
  <h2>Who we are</h2><p>Snavvo is run by ${co}${R.uen?`, UEN ${esc(R.uen)}`:''}${R.address?`, ${esc(R.address)}`:''}, Singapore. Our Data Protection Officer is ${esc(PRIVACY.dpoName)}. Email <a href="mailto:${dpo}">${dpo}</a> with any question, request or complaint about your personal data.</p>
  <h2>What we collect</h2><ul>
   <li><b>At events:</b> the photo you upload, your name and mobile number, your consent, and for children under 13 the name of the parent or guardian who consented.</li>
   <li><b>In the online Shop:</b> your photos, name, email, mobile number and delivery address, and for gifts the recipient's name, address and your gift note. Payment is made through Stripe: we never see or store card details.</li>
   <li><b>With a Snavvo account:</b> your email, name, order history, referral code and rewards.</li>
   <li><b>Enquiries and quotes:</b> your name, contact details and event details. When you accept a quote we record your typed name, the time, your IP address and browser type, as proof of acceptance.</li>
   <li><b>Dispatch:</b> a photo of your parcel when it is sent, which may show the address label.</li>
   <li><b>Site visits:</b> pages visited and errors, linked only to a random code for that browser tab. No cookies, no names, no tracking across other sites. Browsers that send Do Not Track or Global Privacy Control are not counted.</li></ul>
  <h2>Why we use it</h2><ul>
   <li>To make, hand over and deliver your keepsakes, and to send receipts and shipping updates.</li>
   <li>To reprint and support your order, and to answer your questions.</li>
   <li>At live keepsake stations booked by an organiser: to give the organiser a copy of each keepsake photo as a record of their event.</li>
   <li>At events run by another business using Snavvo (a vendor): to run that vendor's event. The vendor decides how guests' data is used at its own event and is responsible for it; we handle it on the vendor's behalf.</li>
   <li>To run rewards and referrals for account holders.</li>
   <li>To email offers and news, only if you ticked the box to receive them. Every email has a way to stop them.</li>
   <li>To keep the site working and secure, and to fix errors.</li>
   <li>To keep the order and payment records that tax and accounting law require.</li></ul>
  <h2>Who sees it</h2><p>Your data is seen by Snavvo staff who make and deliver your order, by the event organiser or vendor for their own event as described above, and by these service providers, only to provide their service to us:</p>
  <div class="scroll"><table class="ptab"><thead><tr><th>Provider</th><th>What they do</th><th>Where</th></tr></thead><tbody>
   ${row('Supabase','Database, sign-in and photo storage','Japan (Tokyo)')}${row('Vercel','Website hosting','United States and worldwide edge network')}${row('Stripe','Card and PayNow payments','United States and Singapore')}${row('Resend','Order and shipping emails','United States')}${row('Courier or postal service','Delivering your parcel','Singapore')}</tbody></table></div>
  <p>We do not sell your personal data, and we do not share it for other companies' marketing. We may disclose it where the law requires.</p>
  <h2>Data stored outside Singapore</h2><p>Some providers above store or process data in Japan and the United States. We use providers that are bound by written agreements to protect your data to a standard comparable to the PDPA.</p>
  <h2>Children</h2><p>If the person in a keepsake photo is under 13, a parent or guardian must give consent and enter their name. Young people aged 13 to 17 may consent for themselves. Event organisers and vendors running children's events must also make sure parents are informed.</p>
  <h2>How long we keep it</h2><div class="scroll"><table class="ptab"><thead><tr><th>Data</th><th>Deleted</th></tr></thead><tbody>
   ${row('Event photos and the guest’s mobile number',`${PRIVACY.eventDays} days after the event ends (walk-in orders: ${PRIVACY.eventDays} days after the order)`)}${row('Photos uploaded for an order that was never placed','After 1 day')}${row('Shop order photos',`${PRIVACY.shopPhotoDays} days after delivery`)}${row('Parcel photos taken at dispatch',`${PRIVACY.dispatchDays} days after dispatch`)}${row('Enquiries',`${PRIVACY.enquiryMonths} months after we receive them`)}${row('Quotes that were not accepted',`${PRIVACY.quoteMonths} months after they were sent`)}${row('Order records, receipts and paid bookings',`${PRIVACY.recordYears} years, as tax and accounting law requires`)}${row('Snavvo accounts',`After ${PRIVACY.inactiveYears} years without a sign-in. We email you 30 days before.`)}${row('Guest checkout sessions (no account)','After 1 year without use')}${row('Site visit records',`${PRIVACY.analyticsDays} days`)}</tbody></table></div>
  <h2>Your choices and rights</h2><ul>
   <li><b>See your data:</b> signed in, use <a href="/account">My account</a> → Download my data. Otherwise email our Data Protection Officer.</li>
   <li><b>Correct it:</b> email us before your order is dispatched and we will fix it.</li>
   <li><b>Withdraw consent or delete:</b> use My account → Delete my account, or email us. We stop using your data for that purpose and delete what we don't need to keep by law. Withdrawing consent before your order is made means we can't make it.</li>
   <li><b>Stop marketing emails:</b> use the link in any email, or email us.</li></ul>
  <p>We reply to requests within 30 days. If we need longer, we will tell you why and when to expect an answer.</p>
  <form class="card preq" id="privReq"><h2 style="margin-top:0">Make a data request</h2><p class="mut" style="margin-top:0">For event guests and anyone without an account. We reply by email within 30 days.</p>
   <label class="fld">Your name<input id="prName" maxlength="100" required autocomplete="name"></label>
   <label class="fld">Email or mobile we can reply to<input id="prContact" maxlength="120" required></label>
   <label class="fld">Request<select id="prType"><option value="access">Send me a copy of my data</option><option value="correct">Correct my data</option><option value="delete">Delete my data or withdraw consent</option><option value="other">Other question or complaint</option></select></label>
   <label class="fld">Details: event name and date, or order number<textarea id="prMsg" rows="3" maxlength="1000"></textarea></label>
   <button class="sbtn dark" type="submit">Send request</button><p class="mut" id="prOut" role="status" style="margin:10px 0 0"></p></form>
  <h2>How we protect it</h2><p>Data is encrypted in transit, access is limited by role and checked by the database, admin accounts need two-step sign-in, photos are private and every export and deletion is logged. If a data breach is likely to cause you significant harm, we will tell you and the Personal Data Protection Commission as the law requires.</p>
  <h2>Complaints</h2><p>Please contact our Data Protection Officer first at <a href="mailto:${dpo}">${dpo}</a>. You may also contact the <a href="https://www.pdpc.gov.sg" target="_blank" rel="noopener">Personal Data Protection Commission</a>.</p>
  <h2>Changes</h2><p>We will update this page if our practices change, and show the date at the top.</p>`}},
 vendorterms:{title:'Vendor data terms',body:()=>{const v=infoVals(),co=esc(v.seller),dpo=esc(PRIVACY.dpoEmail);return `<p class="lead">These terms apply to businesses (vendors) that run Snavvo at their own events. They set out who is responsible for guests' personal data. Version ${PRIVACY.vendorTermsVersion}.</p>
  <h2>Roles</h2><p>For guests at your events, <b>you are the organisation</b> that collects their personal data under the PDPA, and ${co} processes it on your behalf as your data intermediary. For the Snavvo Shop and our own events, ${co} is the organisation responsible.</p>
  <h2>What we do for you</h2><ul><li>Store guests' photos, names and mobile numbers securely in Snavvo, and use them only to run your events and make keepsakes.</li><li>Delete guests' photos and mobile numbers ${PRIVACY.eventDays} days after each event ends.</li><li>Keep your guests' data separate from other vendors'. Other vendors can't see it.</li><li>Tell you without undue delay if we find a data breach affecting your guests, and help you assess and report it.</li><li>Use service providers listed in our <a href="/privacy">Privacy policy</a>, bound by written agreements to protect the data.</li></ul>
  <h2>What you agree to do</h2><ul><li>Appoint your own Data Protection Officer and handle your guests' questions and requests. Forward any we receive to you, and we forward any we receive about your events.</li><li>Tell guests at your booth how their data is used (Snavvo shows a consent notice before every upload), and get a parent's or guardian's consent for children under 13.</li><li>Use photos and contact details you download from Snavvo only for your event, keep them secure, and delete them when no longer needed, at the latest ${PRIVACY.eventDays} days after the event unless the guest agrees otherwise.</li><li>Give staff logins only to people who need them, require two-step sign-in for owners, and remove staff who leave.</li><li>Tell us within 24 hours if you suspect a login, device or download has been misused.</li></ul>
  <h2>Ending</h2><p>If you stop using Snavvo, guests' data from your events is deleted on the usual schedule. Order and billing records are kept for ${PRIVACY.recordYears} years as tax law requires.</p>
  <h2>Contact</h2><p>Data questions: <a href="mailto:${dpo}">${dpo}</a>.</p>`}},
 contact:{title:'Contact us',body:()=>{const R=shopR(),bits=[];
  if(R.whatsapp)bits.push(`<div><b>WhatsApp</b><br><a href="${waLink(R.whatsapp)}" target="_blank" rel="noopener">${esc(R.whatsapp)}</a></div>`);
  if(R.email)bits.push(`<div><b>Email</b><br><a href="mailto:${esc(R.email)}">${esc(R.email)}</a></div>`);
  if(R.address)bits.push(`<div><b>Address</b><br>${esc(R.address)}</div>`);
  return `<p class="lead">Questions about an order, a reprint or a bulk order? Message or email us and we will get back to you.</p>
  ${bits.length?`<div class="card">${bits.join('')}</div>`:`<div class="card"><p style="margin:0">Contact details are being updated. Please check back shortly.</p></div>`}
  <p>For your order, have your order number ready (it starts with SNV). You can find it in <a href="/account">My account</a>.</p>
  <p>Planning an event? See <a href="/events">Event activations</a> and send us your date.</p>
  <p class="mut" style="font-size:14px">${esc(shopR().seller||'Custominations Pte. Ltd.')}${R.uen?` · UEN ${esc(R.uen)}`:''} · Singapore</p>`}},
 faq:{title:'Questions and answers',body:()=>{const v=infoVals(),q=(a,b)=>`<details><summary>${a}</summary><p>${b}</p></details>`;return `<p class="lead">Quick answers about ordering online. Can't find yours? <a href="/contact">Contact us</a>.</p><div class="faq">
  ${q('What sizes are the keepsakes?','Keychains are 37 mm round. Square magnets have a 51 mm front. Round magnets, button badges, pocket mirrors and bottle openers have a 58 mm front.')}
  ${q('Can I mix different keepsakes in one bundle?','Yes. You choose the keepsake for each photo as you go, and the bundle price stays the same.')}
  ${q('How long does delivery take?',`We dispatch within ${v.dd} of payment, anywhere in Singapore. Delivery is ${v.fee}, or free on orders of ${v.free} and above.`)}
  ${q('Can I collect my order instead?','Online orders are delivered only. At our events, keepsakes are made on the spot and you collect them at the booth.')}
  ${q('Do you deliver outside Singapore?','Not at the moment.')}
  ${q('Which photos print best?','Clear, well-lit photos straight from your phone camera work best. Keep faces inside the orange line in the editor. We warn you if a photo is too small or blurry to print well.')}
  ${q('Something arrived damaged. What now?','Tell us within 7 days of delivery with a photo of the piece, and we will reprint and redeliver it free. See Reprints.')}
  ${q('Can I cancel my order or get a refund?','No. Every keepsake is made to order with your photo, so all sales are final once you have paid. If a piece arrives damaged or faulty, we reprint it free.')}
  ${q('What happens to my photos?','We use them only to make and deliver your order, and only you can see your orders. Event photos are deleted 7 days after the event ends.')}
  ${q('Can you make keepsakes for my company or event?','Yes. For 50 or more pieces, branded pieces or a live station at your event, see Event activations or contact us.')}
  ${q('Is paying online safe?','Payments go through Stripe, a global payment provider. We never see or store your card details.')}
  </div>`}}};
function renderInfo(k){const p=INFO[k]||INFO.faq,box=$('#infoBody');if(!box)return;
 box.innerHTML=`${INFO_LIVE?'':'<div class="prevbar"><b>Preview.</b> This page is waiting for approval and is not linked anywhere on the site yet.</div>'}<span class="kick">Help</span><h1>${p.title}</h1>${p.body()}
 <nav class="infonav" aria-label="Help pages">${Object.entries(INFO).map(([id,x])=>`<a href="${SITE_PATH[id]}"${id===k?' class="on" aria-current="page"':''}>${x.title}</a>`).join('')}</nav>`;if(k==='privacy')wirePrivReq()}
// Data requests from /privacy (event guests and anyone without an account) arrive in HQ → Enquiries, marked as data requests.
function wirePrivReq(){const f=$('#privReq');if(!f)return;f.onsubmit=e=>{e.preventDefault();const o=$('#prOut'),name=$('#prName').value.trim(),c=$('#prContact').value.trim(),isMail=/@/.test(c);
 if(name.length<2){o.textContent='Please add your name.';return}if(isMail?!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c):!/^\+?[\d\s-]{8,}$/.test(c)){o.textContent='Please add an email or mobile number we can reply to.';return}
 const v={kind:'privacy',req:$('#prType').value,name,email:isMail?c:'',mobile:isMail?'':c,msg:$('#prMsg').value.trim().slice(0,1000),t:Date.now()},b=f.querySelector('button[type=submit]'),done=()=>{f.reset();o.textContent='Thank you. We have your request and will reply within 30 days.'};
 if(CLOUD&&CLOUD.on){b.disabled=true;CLOUD.enquiry(v).then(done).catch(()=>{o.textContent='Could not send. Please email '+PRIVACY.dpoEmail+' instead.'}).finally(()=>{b.disabled=false});return}
 S.enquiries=S.enquiries||[];S.enquiries.push(v);save();done()}}
function renderFootContact(){const fh=$('#footHelp'),fc=$('#footContact'),R=shopR();if(fh)fh.innerHTML=INFO_LIVE?Object.entries(INFO).map(([id,x])=>`<a href="${SITE_PATH[id]}">${x.title}</a>`).join(''):'';
 if(fc)fc.innerHTML=[R.whatsapp&&`WhatsApp <a href="${waLink(R.whatsapp)}" target="_blank" rel="noopener">${esc(R.whatsapp)}</a>`,R.email&&`<a href="mailto:${esc(R.email)}">${esc(R.email)}</a>`,R.uen&&`UEN ${esc(R.uen)}`].filter(Boolean).join(' · ')}
