const DAY=864e5,K='savora1',CATS=['Makan','Transport','Kuliah','Hiburan','Lainnya'];
const ymd=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const ago=n=>ymd(new Date(Date.now()-n*DAY)),today=ago(0);
const rp=n=>(n<0?'−':'')+'Rp'+Math.abs(Math.round(n)).toLocaleString('id-ID');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const tx=(n,amt,cat,note,type='keluar')=>({d:ago(n),amt,cat,note,type});
const seed=()=>({name:'Mahasiswa',theme:'system',monthly:1500000,saldo:850000,next:ago(-14),bills:150000,set:100000,goal:{name:'Laptop bekas',target:3000000,have:200000,due:ago(-168)},
budget:{Makan:600000,Transport:200000,Kuliah:150000,Hiburan:150000,Lainnya:100000},
tx:[tx(0,18000,'Makan','Nasi ayam'),tx(1,135000,'Hiburan','Nonton dan kopi'),tx(2,22000,'Transport','Ojek'),tx(3,25000,'Makan','Makan siang'),tx(9,20000,'Makan','Warteg'),tx(12,1500000,'Lainnya','Uang saku','masuk')]});
let S=seed(),tab='Home',msg='',ask=null,fc='',fd='',sub='add',prof=false;
const COL=['#27866B','#3B78B8','#7C5CB8','#C4544D','#A87415'];
try{S=JSON.parse(localStorage.getItem(K))||S}catch(e){}
S.theme=S.theme||'system';
const applyTheme=()=>{if(S.theme==='system')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=S.theme};
applyTheme();
const save=()=>{try{localStorage.setItem(K,JSON.stringify(S))}catch(e){}};

function calc(saldo,spent,have,bills,set,days){const free=saldo+spent-have-bills-set;return{free,days,limit:Math.max(0,Math.floor(free/days)),short:Math.max(0,-free)}}
// shortcut: kolom tidak boleh berisi koma atau titik koma; pakai parser CSV bila perlu
function parseCSV(text){return text.trim().split(/\r?\n/).map(l=>{const [d,type,cat,a,note='']=l.split(/[,;]/).map(s=>s.trim());
return /^\d{4}-\d\d-\d\d$/.test(d)&&['masuk','keluar','pindah'].includes(type)&&/^\d+$/.test(a)&&+a>0?{d,type,cat:CATS.includes(cat)?cat:'Lainnya',amt:+a,note,imp:true}:null})}
console.assert(calc(850000,0,200000,150000,100000,10).limit===40000&&parseCSV('2026-01-01,keluar,Makan,5000,x')[0].amt===5000&&parseCSV('a,b')[0]===null,'cek');

const now=()=>{const spent=S.tx.filter(t=>t.d===today&&t.type==='keluar'&&!t.imp).reduce((a,t)=>a+t.amt,0),days=Math.round((new Date(S.next)-new Date(today))/DAY);
return{spent,late:!(days>0),...calc(S.saldo,spent,S.goal.have,S.bills,S.set,Math.max(1,days))}};
const total=(type,n,cat,skip=0)=>S.tx.filter(t=>t.type===type&&(!cat||t.cat===cat)&&t.d>ago(n)&&t.d<=ago(skip)).reduce((a,t)=>a+t.amt,0);
const inp=(id,l,v,type='number')=>`<label>${l}<input id="${id}" type="${type}" ${type==='number'?'min="0" inputmode="numeric"':''} value="${esc(v)}"></label>`;
const opts=(a,sel)=>a.map(x=>`<option ${x===sel?'selected':''}>${x}</option>`).join('');
const bar=(v,max,l)=>`<progress class="${v>max?'x':v>=max*.8?'w':''}" max="${max||1}" value="${v}" aria-label="${esc(l)}"></progress>`;
const goalBar=()=>`<progress max="${S.goal.target||1}" value="${S.goal.have}" aria-label="Progres tabungan"></progress><div class="m">${rp(S.goal.have)} dari ${rp(S.goal.target)}</div>`;
const row=([t,i])=>`<div class="r"><div>${esc(t.note||t.cat)}<div class="m">${t.d} · ${t.type==='pindah'?'Pindah dana':t.cat}</div></div><span class="${t.type==='keluar'?'neg':''}">${t.type==='masuk'?'+':t.type==='keluar'?'−':''}${rp(t.amt)}</span><button data-a="del" data-i="${i}" aria-label="Hapus ${esc(t.note||t.cat)}">×</button></div>`;
const list=()=>S.tx.map((t,i)=>[t,i]).sort((a,b)=>b[0].d.localeCompare(a[0].d));
const insight=()=>{const top=CATS.map(c=>[c,total('keluar',7,c),total('keluar',14,c,7)]).sort((a,b)=>b[1]-a[1])[0];
return top[1]?`Pengeluaran terbesar 7 hari ini: ${top[0]} ${rp(top[1])}${top[2]?`, minggu sebelumnya ${rp(top[2])}`:''}.`:'Catat transaksi untuk melihat pola belanjamu.'};

const EYES='<circle cx="43" cy="76" r="6" fill="#202B27"/><circle cx="77" cy="76" r="6" fill="#202B27"/>';
const MOOD={senang:EYES+'<path d="M51 87Q60 97 69 87Z" fill="#202B27"/>',
waspada:EYES+'<path d="M35 68L48 64M85 68L72 64M52 93Q60 87 68 93" stroke="#202B27" stroke-width="3" stroke-linecap="round" fill="none"/>',
tercapai:'<path d="M36 78Q43 68 50 78M70 78Q77 68 84 78" stroke="#202B27" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M48 85Q60 101 72 85Z" fill="#202B27"/>'};
const savi=m=>`<svg class="savi" viewBox="0 0 120 120" role="img" aria-label="Savi: ${m}"><rect width="120" height="120" rx="30" fill="#DDF3E9"/><path d="M60 40V26" stroke="#1F735C" stroke-width="5" fill="none"/><path d="M60 29C46 32 35 25 34 12C48 9 60 16 60 29Z" fill="#48B08C"/><path d="M61 27C60 13 71 4 88 5C88 19 77 30 61 27Z" fill="#1F735C"/><rect x="14" y="38" width="92" height="68" rx="24" fill="#F0C266"/><path d="M14 62C14 47 24 38 38 38H82C96 38 106 47 106 62C78 54 42 54 14 62Z" fill="#D49B36"/><ellipse cx="30" cy="87" rx="7" ry="4" fill="#E58D87"/><ellipse cx="90" cy="87" rx="7" ry="4" fill="#E58D87"/>${MOOD[m]}</svg>`;
const mood=()=>S.goal.target&&S.goal.have>=S.goal.target?'tercapai':now().short||CATS.some(c=>total('keluar',30,c)>=S.budget[c]*.8&&S.budget[c])?'waspada':'senang';
const pct=(v,max)=>max?Math.round(v/max*100)+'%':'–';
const views={
Home(){const n=now(),used=CATS.reduce((a,c)=>a+total('keluar',30,c),0),max=CATS.reduce((a,c)=>a+S.budget[c],0);
return`<h1>Halo, ${esc(S.name)}</h1>
<div class="c hero">Total saldo<div class="big">${rp(S.saldo)}</div>${n.late?'Perbarui tanggal uang saku di Profile.':`Aman dibelanjakan hari ini: <b>${rp(n.limit-n.spent)}</b> · ${n.days} hari lagi`}${n.short?`<div>Kekurangan ${rp(n.short)}</div>`:''}</div>
<div class="c"><div class="r"><span>Pemasukan 30 hari</span><b>${rp(total('masuk',30))}</b></div><div class="r"><span>Pengeluaran 30 hari</span><b class="neg">${rp(total('keluar',30))}</b></div></div>
<div class="c"><div class="r"><h2>Anggaran bulan ini</h2><b>${pct(used,max)}</b></div>${bar(used,max,'Anggaran terpakai')}<div class="m">${rp(used)} dari ${rp(max)}</div></div>
<div class="c"><div class="r"><h2>${esc(S.goal.name)}</h2><b>${pct(S.goal.have,S.goal.target)}</b></div>${goalBar()}<p><button data-t="Savings">Atur tabungan</button></p></div>
<div class="c mint"><h2>AI Financial Insight</h2>${insight()}</div>
<div class="c"><h2>Transaksi terbaru</h2>${list().slice(0,3).map(row).join('')||'<p class="m">Belum ada.</p>'}<button data-t="Activity" data-s="hist">Lihat semua</button></div>`},
Activity(){const l=list().filter(([t])=>(!fc||t.cat===fc)&&(!fd||t.d>=fd));
return`<h1>Activity</h1><div class="seg">${[['add','Catat'],['hist','Riwayat']].map(([k,l])=>`<button data-s="${k}" aria-pressed="${sub===k}">${l}</button>`).join('')}</div>${sub==='add'?`<div class="c"><h2>Catat transaksi</h2>${inp('amt','Nominal (Rp)','')}<label>Jenis<select id="type"><option value="keluar">Pengeluaran</option><option value="masuk">Pemasukan</option><option value="pindah">Pindah dana</option></select></label><label>Kategori<select id="cat">${opts(CATS)}</select></label>${inp('note','Keterangan','','text')}<button class="p" data-a="add">Simpan</button></div>
<div class="c"><label>Import CSV: tanggal,jenis,kategori,nominal,keterangan<input id="csv" type="file" accept=".csv,text/csv"></label><div class="m">Contoh: ${today},keluar,Makan,15000,Kantin. Import tidak mengubah saldo.</div></div>`:`<div class="c"><label>Filter kategori<select id="fc"><option value="">Semua</option>${opts(CATS,fc)}</select></label>${inp('fd','Sejak tanggal',fd,'date')}${l.map(row).join('')||'<p class="m">Tidak ada transaksi.</p>'}</div>`}`},
AI(){const n=now();return`<h1>Savora AI</h1><div class="c"><h2>Boleh beli ini?</h2>${inp('item','Nama barang',ask?ask.item:'','text')}${inp('price','Harga (Rp)',ask?ask.price:'')}<button class="p" data-a="ask">Tanya Savora</button></div>
${ask?answer(n):''}<div class="c mint"><h2>Allowance Survival Planner</h2>${n.late?'Perbarui tanggal uang saku dulu.':`Belanja maksimal ${rp(n.limit)} per hari agar cukup ${n.days} hari.`}</div><div class="c mint"><h2>Pola belanja</h2>${insight()}</div><p class="m">Prototype: jawaban memakai aturan dan template, belum LLM.</p>`},
Budget(){return`<h1>Budget</h1><div class="c">${CATS.map((c,i)=>{const u=total('keluar',30,c),m=S.budget[c];return`<div class="cat" style="--k:${COL[i]}"><div class="r"><b><span class="dot"></span>${c}</b><b>${pct(u,m)}</b></div><progress max="${m||1}" value="${u}" aria-label="${c}"></progress><div class="m">${rp(u)} dari ${rp(m)}${u>m?' · <span class="neg">lewat batas</span>':''}</div>${inp('b_'+c,'Anggaran '+c,m)}</div>`}).join('')}<button class="p" data-a="budget">Simpan anggaran</button></div><button data-a="rec">Pakai saran alokasi (contoh)</button><p class="m">50% makan, 15% transport, 15% kuliah, 10% hiburan, 10% lainnya dari uang bulanan.</p>`},
Savings(){const g=S.goal,w=Math.ceil((new Date(g.due)-new Date(today))/(7*DAY));
return`<h1>Savings Planner</h1><div class="c">${goalBar()}<p>${g.have>=g.target?'Target tercapai.':w>0?`Sisihkan sekitar ${rp(Math.ceil((g.target-g.have)/w))} per minggu.`:'Tenggat sudah lewat.'}</p></div><div class="c">${inp('gn','Nama target',g.name,'text')}${inp('gt','Nominal target',g.target)}${inp('gh','Sudah terkumpul',g.have)}${inp('gd','Tenggat',g.due,'date')}<button class="p" data-a="goal">Simpan target</button></div>`},
}, profile=()=>{return`<div class="r"><h1 id="pt">Profile</h1><button data-a="close" aria-label="Tutup profil">×</button></div><div class="c"><h2>Tampilan</h2><label>Tema<select id="theme"><option value="system" ${S.theme==='system'?'selected':''}>Ikuti perangkat</option><option value="light" ${S.theme==='light'?'selected':''}>Terang</option><option value="dark" ${S.theme==='dark'?'selected':''}>Gelap</option></select></label></div><div class="c">${inp('name','Nama',S.name,'text')}${inp('monthly','Uang bulanan',S.monthly)}${inp('saldo','Saldo sekarang',S.saldo)}${inp('next','Uang saku berikutnya',S.next,'date')}${inp('bills','Tagihan belum dibayar',S.bills)}${inp('set','Sisihan tabungan periode ini',S.set)}<button class="p" data-a="prof">Simpan</button></div>
<div class="c"><h2>Privasi</h2><p class="m">Data hanya tersimpan di browser ini.</p><button data-a="reset">Hapus dan kembalikan data contoh</button></div><div class="c"><h2>E-wallet</h2><p class="m">DANA belum tersambung. Gunakan import CSV.</p></div>`};
function answer(n){const rest=n.free-ask.price,after=Math.max(0,Math.floor(rest/n.days));
return`<div class="c"><div class="r"><span>Batas harian sekarang</span><b>${rp(n.limit)}</b></div><div class="r"><span>Jika beli ${esc(ask.item||'barang ini')}</span><b class="${rest<0?'neg':''}">${rp(after)}</b></div>${rest<0?`Kurang ${rp(-rest)} tanpa memakai tabungan atau uang tagihan. Lebih aman ditunda.`:after<n.limit/2?'Bisa, tapi batas harianmu turun lebih dari setengah.':'Masih aman. Keputusan tetap di tanganmu.'}</div>`}

const ICON={Home:'M4 11l8-7 8 7v9H4z',Activity:'M5 7h14M5 12h14M5 17h9',AI:'M4 5h16v11H9l-5 4z',Budget:'M4 7h16v12H4zM4 11h16'};
function render(){applyTheme();logo.innerHTML=savi(mood());
ov.hidden=!prof;sheet.innerHTML=prof?profile():'';document.body.classList.toggle('profile-open',prof);top_.inert=app.inert=nav.inert=prof;
app.innerHTML=(msg?`<div class="c mint" role="status">${esc(msg)}</div>`:'')+views[tab]();
nav.innerHTML=Object.entries(ICON).map(([v,d])=>`<button data-t="${v}" ${v===tab?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${v==='AI'?'AI Assistant':v}</button>`).join('')}
const val=id=>document.getElementById(id).value,num=id=>Math.max(0,Math.round(+val(id)||0));
const flow=(t,s)=>{if(!t.imp)S.saldo+=s*(t.type==='masuk'?t.amt:t.type==='keluar'?-t.amt:0)};
let armed=false;
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.a;msg='';if(a!=='reset')armed=false;
if(b.dataset.t){tab=b.dataset.t;sub='add'}if(b.dataset.s)sub=b.dataset.s;
if(a==='prof-open')prof=true;if(a==='close')prof=false;
if(a==='add'){const t={d:today,amt:num('amt'),cat:val('cat'),note:val('note').trim(),type:val('type')};if(!t.amt){alertMsg('Isi nominal lebih dari 0.');return}S.tx.push(t);flow(t,1);msg='Transaksi tersimpan.'}
if(a==='del'){const [t]=S.tx.splice(+b.dataset.i,1);flow(t,-1)}
if(a==='budget'){CATS.forEach(c=>S.budget[c]=num('b_'+c));msg='Anggaran tersimpan.'}
if(a==='rec'){[.5,.15,.15,.1,.1].forEach((p,i)=>S.budget[CATS[i]]=Math.round(S.monthly*p));msg='Saran diterapkan. Kamu tetap bisa mengubahnya.'}
if(a==='goal'){S.goal={name:val('gn'),target:num('gt'),have:num('gh'),due:val('gd')};msg='Target tersimpan.'}
if(a==='prof'){if(!val('next'))return alertMsg('Isi tanggal uang saku berikutnya.');Object.assign(S,{name:val('name').trim()||'Mahasiswa',monthly:num('monthly'),saldo:num('saldo'),next:val('next'),bills:num('bills'),set:num('set')});msg='Profil tersimpan.';prof=false}
if(a==='reset'){if(armed){S=seed();ask=null;armed=false;msg='Data contoh dikembalikan.'}else{armed=true;msg='Ketuk sekali lagi untuk menghapus.'}}
if(a==='ask'){const price=num('price');if(!price)return alertMsg('Isi harga barang.');ask={item:val('item'),price}}
save();render();if(msg||b.dataset.t)scrollTo(0,0);
if(a==='prof-open')sheet.querySelector('button').focus();if(a==='close')me.focus();if(a==='reset'&&prof&&msg)alertMsg(msg)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&prof){prof=false;render();me.focus()}});
// pesan error tanpa render ulang, agar isian tidak hilang
function alertMsg(m){const box=prof?sheet:app;box.querySelector('[role=status]')?.remove();box.insertAdjacentHTML('afterbegin',`<div class="c mint" role="status">${m}</div>`);scrollTo(0,0)}
document.addEventListener('change',async e=>{const id=e.target.id;
if(id==='theme'){S.theme=e.target.value;applyTheme();save()}
if(id==='fc'){fc=e.target.value;render()}if(id==='fd'){fd=e.target.value;render()}
if(id==='csv'&&e.target.files[0]){try{const rows=parseCSV(await e.target.files[0].text()),ok=rows.filter(Boolean);
const add=ok.filter(r=>!S.tx.some(t=>t.d===r.d&&t.amt===r.amt&&t.note===r.note&&t.type===r.type));S.tx.push(...add);
msg=`${add.length} diimport, ${ok.length-add.length} duplikat dan ${rows.length-ok.length} baris tidak valid dilewati.`}catch(x){msg='File tidak bisa dibaca.'}save();render();scrollTo(0,0)}});
render();
