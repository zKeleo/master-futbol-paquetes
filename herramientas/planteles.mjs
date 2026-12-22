/* Junta los planteles desde GitHub, sin que nadie tenga que descargar nada.
   Wikipedia (en, es): plantel de cada club y ficha de cada jugador. Wikidata (dominio público): nacimiento y altura de los
   que no tienen ficha. Usa las API públicas, de a un pedido por vez y con pausas.
   planteles/pedir.txt dice los países (URU,ENG) o TODOS. Deja planteles/planteles.json y planteles/informe.txt */
import fs from 'node:fs';
const SOLO=(process.env.PAISES||'').replace('TODOS','').split(',').map(s=>s.trim()).filter(Boolean),UA='MasterFutbol/1.0 (https://github.com/zKeleo/master-futbol-paquetes)';
const espera=ms=>new Promise(r=>setTimeout(r,ms)),PAUSA=250,T0=Date.now(),LOG=[];
const dice=t=>{const l=`${Math.round((Date.now()-T0)/1000)}s ${t}`;LOG.push(l);console.log(l);};
let pedidos=0;
async function trae(url,op={}){
  for(let i=0;i<7;i++){
    try{pedidos++;const r=await fetch(url,{...op,headers:{'user-agent':UA,...(op.headers||{})},signal:AbortSignal.timeout(90000)});
      if(r.status===429||r.status>=500){dice(`${r.status} en ${new URL(url).host}, espero`);await espera(Math.max(5000,1000*(+r.headers.get('retry-after')||0))*(i+1));continue;}
      if(!r.ok)throw new Error('estado '+r.status);
      const j=await r.json();if(j.error&&j.error.code==='maxlag'){await espera(5000);continue;}await espera(PAUSA);return j;}
    catch(e){dice(`fallo ${e.message}`);await espera(3000*(i+1));}
  }
  throw new Error('no responde '+new URL(url).host);
}
const api=(w,p)=>trae(`https://${w}.wikipedia.org/w/api.php?${new URLSearchParams({format:'json',formatversion:'2',maxlag:'5',...p})}`);
const trozos=(a,n)=>Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,i*n+n));
// {título pedido: {t:título final, x:texto, q:número de Wikidata}}
async function textos(w,ts,sec0){
  const o={};
  for(const g of trozos(ts,sec0?50:12)){
    let c={};const pg={},qs={},m={};
    do{const j=await api(w,{action:'query',prop:'revisions|pageprops',ppprop:'wikibase_item',rvprop:'content',rvslots:'main',redirects:'1',titles:g.join('|'),...(sec0?{rvsection:'0'}:{}),...c});
      for(const k of['normalized','redirects'])for(const r of j.query&&j.query[k]||[])m[r.from]=r.to;
      for(const p of j.query&&j.query.pages||[]){if(p.revisions)pg[p.title]=p.revisions[0].slots.main.content;if(p.pageprops&&p.pageprops.wikibase_item)qs[p.title]=p.pageprops.wikibase_item;}
      c=j.continue||null;
    }while(c);
    for(const t of g){let f=t;for(let i=0;i<4&&m[f];i++)f=m[f];if(pg[f])o[t]={t:f,x:pg[f],q:qs[f]||null};}
  }
  return o;
}
const limpio=s=>String(s||'').replace(/<!--[\s\S]*?-->/g,'').replace(/<ref[^>]*\/>/g,'').replace(/<ref[\s\S]*?<\/ref>/g,'').replace(/\{\{(?:nowrap|small|nobr)\|([^{}]*)\}\}/gi,'$1').replace(/'''?/g,'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').trim();
// parte una plantilla en sus parámetros, sin cortar adentro de [[ ]] ni {{ }}
function param(t){const o={},ps=[];let n=0,a='';for(let i=0;i<t.length;i++){const d=t.substr(i,2);if(d==='[['||d==='{{'){n++;a+=d;i++;continue;}if(d===']]'||d==='}}'){n--;a+=d;i++;continue;}if(t[i]==='|'&&!n){ps.push(a);a='';}else a+=t[i];}ps.push(a);
  ps.slice(1).forEach((p,i)=>{const e=p.indexOf('=');if(e>0)o[p.slice(0,e).trim().toLowerCase()]=p.slice(e+1).trim();else o[i+1]=p.trim();});return o;}
function plantillas(x,re){const o=[];let m;re.lastIndex=0;while((m=re.exec(x))){let n=0,i=m.index;for(;i<x.length;i++){const d=x.substr(i,2);if(d==='{{'){n++;i++;}else if(d==='}}'){n--;i++;if(!n)break;}}o.push(x.slice(m.index+2,i-1));re.lastIndex=i;}return o;}
const FUERA=/loan|cedid|pr[ée]stamo|reserve|academy|youth|under|u-?\s?\d\d|sub-?\s?\d\d|former|notable|women|femenin|retired|staff|b team|juvenil|dorsales|hist[oó]ric|captain|capitan|award|record|other players|dual|player of|transfer|altas|bajas|out\b/i;
const PRE=/\{\{\s*(?:fs player|fs2 player|football squad player2?|jugador de f[uú]tbol con esquema|jugador de f[uú]tbol|jugador)\s*\|/gi;
const POS={gk:'P',por:'P',arq:'P',df:'D',def:'D',cb:'D',lb:'D',rb:'D',mf:'M',med:'M',cen:'M',vol:'M',fw:'A',del:'A',st:'A',dl:'A'};
function plantelDe(x){
  x=x.replace(/<!--[\s\S]*?-->/g,'');const sec=[];let u=0,ti='';const re=/^(={2,5})\s*(.+?)\s*\1\s*$/gm;let m,niv=[];
  const cierra=f=>{const c=x.slice(u,f);if(PRE.test(c)){PRE.lastIndex=0;sec.push([niv.filter(Boolean).join(' / '),c]);}PRE.lastIndex=0;};
  while((m=re.exec(x))){cierra(m.index);u=re.lastIndex;niv.length=m[1].length-1;niv[m[1].length-2]=m[2];}cierra(x.length);
  let js=[];const vis=new Set();
  for(const[h,c]of sec){if(FUERA.test(h.split(' / ').pop()))continue;
    // dentro de la sección, lo que viene después de "cedidos" en negrita no cuenta
    const corte=c.search(/'''[^'\n]*(?:out on loan|on loan|cedidos)[^'\n]*'''/i),cc=corte>200?c.slice(0,corte):c;
    for(const t of plantillas(cc,PRE)){const p=param(t),nm=p.name||p.nombre||'';if(!nm)continue;
      const l=/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/.exec(nm),il=/\{\{ill\|([^|}]+)/i.exec(nm),first=p.first||'',last=p.last||'';
      const n=limpio(l?(l[2]||l[1]).replace(/ \(.*\)$/,''):il?il[1]:nm).replace(/\{\{[\s\S]*?\}\}/g,'').trim();if(!n||n.length>50||vis.has(n))continue;
      const o=limpio(p.other||p.otro||'');if(/\bloan(ed)? (to|out)|cedido a\b/i.test(o))continue;vis.add(n);
      const ed=/\{\{\s*edad\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(\d{4})/i.exec(p.edad||p.age||'');js.push({n,...(ed?{f:[+ed[3],+ed[2],+ed[1]].join('-')}:{}),a:l?l[1].trim():null,d:parseInt(p.no||p.num||'')||null,p:POS[(p.pos||'').toLowerCase().slice(0,3).trim()]||POS[(p.pos||'').toLowerCase().slice(0,2)]||null,c:limpio(p.nat||p.nac||'').slice(0,30)||null});}
    if(js.length>=16)break;}
  return js.slice(0,45);
}
const PEN={URU:'Uruguay',ARG:'Argentin',BRA:'Brazil|Brasil',PAR:'Paragua',CHI:'Chile',COL:'Colombia',ECU:'Ecuador|Ecuatorian',PER:'Peru|Perú',BOL:'Bolivia',VEN:'Venezuela|Venezolan',ENG:'England|English|Inglaterra|Wales|Welsh',SCO:'Scot|Escocia',ESP:'Spain|Spanish|Españ',ITA:'Ital',GER:'German|Aleman',FRA:'France|French|Franc|Monaco|Mónaco',POR:'Portug',NED:'Netherlands|Dutch|Países Bajos|Neerland',BEL:'Belgi|Bélgica|Belga',TUR:'Turk|Türk|Turqu|Turco',GRE:'Greece|Greek|Grecia|Grieg',SUI:'Switzerland|Swiss|Suiza|Liechtenstein',AUT:'Austria',DEN:'Denmark|Danish|Dinamarca|Danés',NOR:'Norw|Norueg',SWE:'Swed|Suecia|Suec',POL:'Poland|Polish|Polonia|Polac',CZE:'Czech|Chec',CRO:'Croatia|Croacia|Croat',SRB:'Serbia',UKR:'Ukrain|Ucrani',ROU:'Romania|Ruman',MEX:'Mexic|México',USA:'United States|American|Estados Unidos|U\\.S\\.|USL|MLS|Major League',CAN:'Canad',CRC:'Costa Ric',GUA:'Guatemal',HON:'Hondur',SLV:'Salvador',PAN:'Panam',NCA:'Nicaragu',JAM:'Jamaic',KSA:'Saudi|Arabia',JPN:'Japan|Japón|Japon',KOR:'Korea|Corea',AUS:'Australia',NZL:'New Zealand|Nueva Zelanda',CHN:'China|Chinese|Chin',QAT:'Qatar|Catar',UAE:'Emirat|UAE',IRN:'Iran|Irán',UZB:'Uzbek',THA:'Thai|Tailand',IND:'India',EGY:'Egypt|Egip',MAR:'Morocc|Marruec|Marroqu',ALG:'Algeria|Argelia|Argelin',TUN:'Tunis|Túnez|Tunec',RSA:'South Africa|Sudáfrica|Sudafrican',NGA:'Nigeria',GHA:'Ghan',CIV:'Ivor|Ivoir|Marfil|Marfile',SEN:'Senegal',COD:'Congo'};
const base=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ø/g,'o').replace(/ı/g,'i').replace(/ł/g,'l').toLowerCase();
const PAL=new Set(['club','football','futbol','sporting','sport','deportivo','deportes','atletico','united','city','athletic','futebol','esporte','clube','association','calcio','spor','kulubu','soccer','fussball','verein','union','real','racing','nacional','sociedad','social','association','society','limited']);
// el artículo tiene que ser del club y del país que buscamos
const pal=s=>base(s).split(/[^a-z0-9]+/).filter(w=>w.length>2&&!['del','los','las','the','and'].includes(w));
const igual=(a,b)=>a===b||(a.length>5&&b.length>5&&a.slice(0,6)===b.slice(0,6));
const suyos=x=>[...x.slice(0,3500).matchAll(/\|\s*(?:clubname|fullname|full ?name|short ?name|nombre completo|nombre|nickname)\s*=([^\n|]*)/gi)].map(m=>m[1]).join(' ');
function puntaje(c,t,x){
  const mio=pal(c.n),todo=[...new Set(pal(c.n+' '+(c.completo||'')))],su=pal(t+' '+suyos(x||''));let q=0;
  for(const w of new Set(pal(t)))q+=todo.some(m=>igual(m,w))?(PAL.has(w)?1:3):(PAL.has(w)?-.5:-1.5);
  for(const w of new Set(mio))q+=su.some(m=>igual(m,w))?(PAL.has(w)?1:3):(PAL.has(w)?-1:-3);
  if(base(t)===base(c.completo)||base(t)===base(c.n))q+=4;return q;
}
function sirve(c,t,x){
  if(/women|femenin|season|temporada|reserves|academy|\(basketball|\(futsal/i.test(t))return false;
  const k=x.indexOf('\n=='),lead=x.slice(0,k>0?Math.min(k,12000):6000);if(/ is an? [^.]{0,90}women'?s/i.test(lead))return false;
  const cat=(x.match(/\[\[(?:Category|Categoría):[^\]]*/gi)||[]).join(' ');
  const re=PEN[c.p]?new RegExp(PEN[c.p],'i'):c.pais?new RegExp(c.pais.slice(0,5),'i'):null;if(re&&!re.test(lead)&&!re.test(cat))return false;
  return puntaje(c,t,x)>0;
}
const esClub=x=>/\{\{\s*(?:infobox[ _]football[ _]club|football club infobox|ficha de equipo de f[uú]tbol|ficha de club deportivo)/i.test(x);
const num=s=>{const m=/\d+/.exec(limpio(s).replace(/[,.](?=\d{3})/g,''));return m?+m[0]:0;};
function fichaJug(x){
  x=x.replace(/<!--[\s\S]*?-->/g,'');
  const t=plantillas(x,/\{\{\s*infobox[ _](?:football|soccer)[ _](?:biography|player)[^|]*\|/gi)[0];if(!t)return null;const p=param(t),o={};
  const b=/\{\{\s*birth[ -]?(?:date|based)[^|}]*((?:\|[^|}]*)+)/i.exec(p.birth_date||p.dateofbirth||'');if(b){const v=b[1].split('|').map(s=>s.trim()).filter(s=>/^\d+$/.test(s));if(v[0]&&v[0].length===4)o.f=[+v[0],+v[1]||1,+v[2]||1].join('-');}
  o.q=limpio((p.position||'').replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g,'$2')).slice(0,60);
  const h=/(\d)\.(\d\d)\s*m?/.exec(p.height||'')||/\|m=(\d)\.(\d+)/.exec(p.height||'');if(h)o.h=+(h[1]+h[2].padEnd(2,'0'));
  // el club de hoy es el que tiene los años abiertos (2025–); si está cedido, ese es el de la cesión
  let c=0,g=0,uc=0,ug=0,un='',ua=null,ab=-1;for(let i=1;i<30;i++){if(p['clubs'+i]==null&&p['caps'+i]==null)continue;const a=num(p['caps'+i]),z=num(p['goals'+i]);c+=a;g+=z;
    if(!(a||p['clubs'+i]))continue;const nm=limpio((p['clubs'+i]||'').replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g,'$2')),ys=limpio(p['years'+i]||''),d=+(/\d{4}/.exec(ys)||[0])[0],abierto=/\d{4}\s*(?:[–—-]|&ndash;)\s*(?:present|presente|act)?\s*$/i.test(ys)||/\{\{\s*(?:0|spaces)/.test(ys)&&!/\d{4}.*\d{4}/.test(ys);
    const v=abierto?(/→|loan/i.test(p['clubs'+i])?2:1)*10000+d:d;if(v>=ab){ab=v;uc=a;ug=z;un=nm;ua=d||null;}}
  o.k=[c,g];o.u=[uc,ug,un.slice(0,40),ua];let s=0,sg=0,jv=0;for(const k in p){const m=/^national_?team(\d*)$/.exec(k);if(!m)continue;const nt=limpio(p[k]);if(!nt)continue;const cp=num(p['nationalcaps'+m[1]]||p['national_caps'+m[1]]),gl=num(p['nationalgoals'+m[1]]||p['national_goals'+m[1]]);
    if(/\bU-?\s?\d\d|under-?\s?\d\d|olymp|ol[ií]mp| B\b(?!\])|sub-?\s?\d\d|youth/i.test(nt))jv+=cp;else{s+=cp;sg+=gl;}}
  if(jv)o.sj=jv;
  if(s)o.s=[s,sg];return o;
}

// títulos puestos a mano, para los clubes que no se encuentran por el nombre
const TIT=JSON.parse(fs.readFileSync('planteles/titulos.json','utf8')),ANTES=fs.existsSync('planteles/planteles.json')?JSON.parse(fs.readFileSync('planteles/planteles.json','utf8')).clubes:{};
const clubes=JSON.parse(fs.readFileSync('para-planteles.json','utf8')).clubes.filter(c=>SOLO[0]==='TITULOS'?TIT[c.id]:!SOLO.length||SOLO.includes(c.p));
const P={},D=new Map();
// un artículo es de un solo club: si dos lo piden, se lo queda el que más se le parece
function anota(c,w,r){const js=plantelDe(r.x),a=P[c.id],q=puntaje(c,r.t,r.x),k=w+':'+r.t,d=D.get(k);if(d&&d.id!==c.id){if(d.q>=q)return;delete P[d.id];}
  if(a&&js.length<=a.j.length)return;if(a&&a.t)D.delete(a.w+':'+a.t);
  const y=[...r.x.matchAll(/(?:as of|updated|last update|actualizad[oa]|a fecha de|plantel \w+|squad for|temporada)[^\n]{0,45}?(20[12]\d)/gi)].map(m=>+m[1]);
  D.set(k,{id:c.id,q});P[c.id]={w,t:r.t,q,wd:r.q||(a&&a.wd)||null,j:js,y:y.length?Math.max(...y):null,x0:js.length?null:r.x};}
const chico=c=>!P[c.id]||P[c.id].j.length<16;
async function pasada(w,tit){const l=clubes.filter(chico);let k=0;
  for(const g of trozos(l,12)){const T={};g.forEach(c=>{const t=tit(c);if(t)T[c.id]=t.replace(/[|#<>\[\]{}]/g,' ').trim();});const r=await textos(w,[...new Set(Object.values(T))]);
    for(const c of g){const x=r[T[c.id]];if(x&&esClub(x.x)&&sirve(c,x.t,x.x))anota(c,w,x);}k+=g.length;if(k%240===0)dice(`clubes ${w}: ${k} de ${l.length}`);}}
async function busca(w){const l=clubes.filter(chico);let k=0;
  for(const c of l){k++;let j;try{j=await api(w,{action:'query',generator:'search',gsrsearch:`${c.completo||c.n} ${w==='en'?'football club '+((PEN[c.p]||c.pais||'').split('|')[0]):'club de fútbol '+(c.pais||'')}`,gsrlimit:'3',prop:'revisions|pageprops',ppprop:'wikibase_item',rvprop:'content',rvslots:'main'});}catch(e){continue;}
    for(const p of(j.query&&j.query.pages||[]).sort((a,b)=>a.index-b.index)){const x=p.revisions&&p.revisions[0].slots.main.content;if(!x||!esClub(x)||!sirve(c,p.title,x))continue;anota(c,w,{t:p.title,x,q:p.pageprops&&p.pageprops.wikibase_item});if(!chico(c))break;}
    if(k%50===0)dice(`busco los que faltan ${w}: ${k} de ${l.length}`);}}
// Wikidata: los futbolistas que pasaron por cada club, con nacimiento
const MUESTRA=[];
async function wikidata(){
  const con=clubes.filter(c=>P[c.id].wd),W={};let k=0;
  for(const g of trozos(con,8)){
    const q=`SELECT ?c ?p ?n ?f ?h WHERE{VALUES ?c{${g.map(c=>'wd:'+P[c.id].wd).join(' ')}} ?p p:P54/ps:P54 ?c; p:P569/psv:P569 ?b. ?b wikibase:timeValue ?f; wikibase:timePrecision ?z. FILTER(?z>=9 && ?f>"1984-01-01T00:00:00Z"^^xsd:dateTime) ?p rdfs:label ?n. FILTER(LANG(?n) IN("en","es","mul")) OPTIONAL{?p wdt:P2048 ?h}}`;
    try{const j=await trae('https://query.wikidata.org/sparql',{method:'POST',headers:{accept:'application/sparql-results+json','content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({query:q})});
      for(const b of j.results.bindings){const c=b.c.value.split('/').pop(),n=base(b.n.value).replace(/ \(.*/,'').trim(),o=W[c]=W[c]||{};(o[n]=o[n]||{})[b.p.value.split('/').pop()]={f:b.f.value.slice(0,10).split('-').map(Number).join('-'),h:b.h?+b.h.value:null};}
    }catch(e){dice('wikidata: '+e.message);}
    k+=g.length;if(k%160===0)dice(`wikidata: ${k} de ${con.length} clubes`);await espera(600);}
  return W;
}
// cuánta gente leyó la ficha de cada jugador en los últimos tres meses: es la mejor señal pública de quién está de moda
async function vistas(F){
  const V=new Map(),d=new Date(),mes=n=>new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+n,1)).toISOString().slice(0,10).replace(/-/g,''),peso=k=>{const f=F.get(k),s=f.s||[0,0],q=f.k||[0,0];return s[0]*6+q[0]+q[1]*1.5+(f.sj||0)*3;},ks=[...F.keys()].filter(k=>F.get(k)).sort((a,b)=>peso(a)-peso(b)),hasta=Date.now()+35*60e3;let n=0,mal=0; // primero los que más importan; a los 35 minutos corta con lo que haya
  dice(`vistas: hay ${ks.length} para pedir`);
  const uno=async()=>{while(ks.length&&Date.now()<hasta){const k=ks.pop(),w=k.slice(0,2),t=k.slice(3);for(let i=0;i<4;i++){
      try{pedidos++;const r=await fetch(`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${w}.wikipedia/all-access/user/${encodeURIComponent(t.replace(/ /g,'_'))}/monthly/${mes(-3)}/${mes(0)}`,{headers:{'user-agent':UA},signal:AbortSignal.timeout(30000)});
        if(r.status===404)break;if(!r.ok){await espera(r.status===429?8000*(i+1):2000);if(i===3)mal++;continue;}
        const j=await r.json();V.set(k,(j.items||[]).reduce((a,b)=>a+b.views,0));break;}catch(e){await espera(1500);if(i===3)mal++;}}
    await espera(60);if(++n%2500===0)dice(`vistas: ${n}, sin dato ${mal}`);}};
  await Promise.all(Array.from({length:6},uno));dice(`vistas: ${V.size} listas, ${mal} fallaron`);return V;
}
// PAISES=COMPLETAR: a los clubes cuyo plantel salió del artículo en español (que no trae partidos ni goles) les busca la ficha de cada jugador en inglés
async function completar(){
  const l=Object.values(ANTES).filter(c=>c.w==='es'&&c.t&&c.j.length&&!c.j.some(j=>j.k)),A=new Map(),EN={};let k=0,n=0;dice(`completar: ${l.length} clubes`);
  for(const g of trozos(l,12)){const r=await textos('es',g.map(c=>c.t));for(const c of g){const x=r[c.t];if(!x)continue;for(const j of plantelDe(x.x))if(j.a)A.set(c.t+'|'+base(j.n).trim(),j.a);}}
  const ts=[...new Set(A.values())];dice(`completar: ${ts.length} artículos en español`);
  for(const g of trozos(ts,50)){try{const j=await api('es',{action:'query',prop:'langlinks',lllang:'en',lllimit:'500',redirects:'1',titles:g.join('|')});const q=j.query||{},de={};for(const x of[...(q.normalized||[]),...(q.redirects||[])])de[x.to]=[...(de[x.to]||[]),x.from,...(de[x.from]||[])];
      for(const p of q.pages||[])if(p.langlinks&&p.langlinks[0])for(const t of[p.title,...(de[p.title]||[])])EN[t]=p.langlinks[0].title;}catch(e){dice('langlinks '+e.message);}}
  const te=[...new Set(ts.map(t=>EN[t]).filter(Boolean))],F={};dice(`completar: ${te.length} fichas en inglés`);
  for(const g of trozos(te,50)){const r=await textos('en',g,true);for(const t of g){try{F[t]=r[t]?fichaJug(r[t].x):null;}catch(e){}}k+=g.length;if(k%1000===0)dice(`fichas ${k}`);}
  for(const c of l)for(const j of c.j){const f=F[EN[A.get(c.t+'|'+base(j.n).trim())]];if(!f||(j.f&&f.f&&j.f.slice(0,4)!==f.f.slice(0,4)))continue;for(const x in f)if(j[x]==null)j[x]=f[x];n++;}
  dice(`completar: ${n} jugadores`);const o=JSON.parse(fs.readFileSync('planteles/planteles.json','utf8'));o.clubes=ANTES;fs.writeFileSync('planteles/planteles.json',JSON.stringify(o));fs.writeFileSync('planteles/informe-completar.txt',LOG.join('\n'));
}
async function main(){
  if(SOLO[0]==='COMPLETAR')return completar();
  dice(`${clubes.length} clubes`);
  {const l=clubes.filter(c=>TIT[c.id]);if(l.length){const r=await textos('en',l.map(c=>TIT[c.id]));for(const c of l){const x=r[TIT[c.id]];if(x)anota(c,'en',x);else dice('sin título: '+TIT[c.id]);}}}
  if(SOLO[0]!=='TITULOS'){await pasada('en',c=>c.w||c.completo||c.n);await pasada('en',c=>/\bF\.?C\.?\b|club/i.test(c.n)?c.n:c.n+' FC');await pasada('es',c=>c.completo||c.n);
  await busca('en');await busca('es');}
  for(const c of clubes)P[c.id]=P[c.id]||{w:null,t:null,j:[]};
  // el artículo en español suele traer la fecha de nacimiento al lado de cada jugador
  const E={};{const l=clubes.filter(c=>P[c.id].w==='en'),es={};for(const g of trozos(l,50)){const j=await api('en',{action:'query',prop:'langlinks',lllang:'es',lllimit:'500',titles:g.map(c=>P[c.id].t).join('|')});for(const p of j.query&&j.query.pages||[])if(p.langlinks&&p.langlinks[0])es[p.title]=p.langlinks[0].title;}
    const T=l.filter(c=>es[P[c.id].t]);let k=0;for(const g of trozos(T,12)){const r=await textos('es',g.map(c=>es[P[c.id].t]));for(const c of g){const x=r[es[P[c.id].t]];if(!x)continue;const js=plantelDe(x.x),m=E[c.id]={};for(const j of js)if(j.f)m[base(j.n).trim()]=j.f;}k+=g.length;if(k%240===0)dice(`artículos en español: ${k} de ${T.length}`);}}
  const F=new Map();for(const w of['en','es']){const ts=[...new Set(clubes.flatMap(c=>P[c.id].w===w?P[c.id].j.filter(j=>j.a).map(j=>j.a):[]))];let k=0;
    for(const g of trozos(ts,50)){const r=await textos(w,g,true);for(const t of g){let v=null;try{v=r[t]?fichaJug(r[t].x):null;}catch(e){}if(MUESTRA.length<25&&r[t]&&!v&&/infobox/i.test(r[t].x))MUESTRA.push('## '+t+'\n'+r[t].x.slice(Math.max(0,r[t].x.search(/infobox/i)-60),r[t].x.search(/infobox/i)+260));F.set(w+':'+t,v);}k+=g.length;if(k%2500===0)dice(`jugadores ${w}: ${k} de ${ts.length}`);}}
  const W=process.env.CON_WIKIDATA?await wikidata():{};
  const pais={};for(const c of clubes){const o=W[P[c.id].wd];if(!o)continue;const m=pais[c.p]=pais[c.p]||{};for(const n in o)m[n]={...(m[n]||{}),...o[n]};}
  const uno=o=>{const v=Object.values(o||{});return v.length===1?v[0]:null;};
  const VI=await vistas(F);let nj=0,nf=0,nw=0,ne=0;const out={formato:'planteles',fecha:new Date().toISOString().slice(0,10),fuente:'Wikipedia (CC BY-SA 4.0) y Wikidata (CC0)',clubes:{}},porP={};
  for(const c of clubes){const p=P[c.id],js=p.j.map(j=>{const f=p.w&&j.a?F.get(p.w+':'+j.a):null,o={n:j.n,d:j.d,p:j.p,c:j.c,...(j.f?{f:j.f}:{}),...(f||{})};nj++;if(p.w&&j.a){const v=VI.get(p.w+':'+j.a);if(v)o.v=v;}
      if(!o.f){const e=(E[c.id]||{})[base(j.n).trim()];if(e){o.f=e;ne++;}}
      if(!o.f){const n=base(j.n).trim(),x=uno((W[p.wd]||{})[n])||(n.includes(' ')?uno((pais[c.p]||{})[n]):null);if(x){o.f=x.f;if(!o.h&&x.h)o.h=Math.round(x.h>3?x.h:x.h*100);o.wd=1;nw++;}}
      if(!o.f){const a=((ANTES[c.id]||{}).j||[]).find(x=>x.n===j.n&&x.f);if(a){o.f=a.f;if(!o.h&&a.h)o.h=a.h;}}
      if(o.f)nf++;return o;});
    out.clubes[c.id]={n:c.n,w:p.w,t:p.t,y:p.y||undefined,j:js};const r=porP[c.p]=porP[c.p]||[0,0,0,0,[]];r[0]++;if(js.length>=16)r[1]++;else r[4].push(c.n+(p.t?` (${js.length}, ${p.t})`:' (sin artículo)'));r[2]+=js.length;r[3]+=js.filter(j=>j.f).length;}
  dice(`Listo: ${clubes.filter(c=>P[c.id].j.length>=16).length} de ${clubes.length} clubes, ${nj} jugadores, ${nf} con nacimiento (${nw} por Wikidata, ${ne} por el artículo en español), ${pedidos} pedidos`);
  const raro=clubes.filter(c=>P[c.id].t&&!base(P[c.id].t).includes(base(c.n).split(' ').pop())).map(c=>`${c.p} ${c.n} -> ${P[c.id].t}`),an={};for(const c of clubes)an[P[c.id].y||'?']=(an[P[c.id].y||'?']||0)+1;
  // de los que tienen artículo pero no se les leyó el plantel, un pedazo para ver cómo está escrito
  const vacios=clubes.filter(c=>P[c.id].x0).slice(0,60).map(c=>{const x=P[c.id].x0,i=x.search(/^=+\s*(?:current squad|first[- ]team|squad|players|plantilla|plantel|jugadores)/im);return`--- ${c.n} (${P[c.id].t})\n${i<0?'(sin sección de plantel)':x.slice(i,i+500)}`;});
  // lo que no se pidió queda como estaba; un plantel nuevo vacío no pisa uno que ya había
  for(const k in ANTES)if(!out.clubes[k]||out.clubes[k].j.length<ANTES[k].j.length*.6)out.clubes[k]=ANTES[k];
  fs.writeFileSync('planteles/planteles.json',JSON.stringify(out));
  fs.writeFileSync('planteles/informe.txt',[...LOG,'',...Object.entries(porP).map(([p,r])=>`${p}: ${r[1]}/${r[0]} clubes, ${r[2]} jugadores, ${r[3]} con nacimiento${r[4].length?'. Faltan: '+r[4].join(', '):''}`),'','Años: '+JSON.stringify(an),'','Nombre distinto:',...raro,'','Muestra:',...MUESTRA,'','Vacíos:',...vacios].join('\n'));
}
main().catch(e=>{dice('CORTADO '+e.stack);fs.writeFileSync('planteles/informe.txt',LOG.join('\n'));});
