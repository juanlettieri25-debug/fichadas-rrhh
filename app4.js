{
const {pad,dn,iso,dow,t2m,m2t,dur,REGLAS}=Motor;
const $=i=>document.getElementById(i),main=$('main'),dlg=$('dlg');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DS=['dom','lun','mar','mié','jue','vie','sáb'],DL=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'],ME=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const fc=n=>{const[,m,d]=iso(n).split('-');return d+'/'+m},fl=n=>{const x=new Date(n*864e5);return DL[dow(n)]+' '+x.getUTCDate()+' de '+ME[x.getUTCMonth()]};
const hoy=()=>{const d=new Date();return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5};
// Motivos de ausencia. j: justificada, d: se descuenta el día, c: pide comprobante. Son valores iniciales: RRHH los cambia en cada caso.
const MOT={
medica:{t:'Médica',j:1,d:0,c:1},conaviso:{t:'Faltó con aviso',j:0,d:1,c:0},ausente:{t:'Faltó sin aviso',j:0,d:1,c:0},vacaciones:{t:'Vacaciones',j:1,d:0,c:0},
permiso:{t:'Permiso personal',j:1,d:1,c:0},franco:{t:'Franco compensatorio',j:1,d:0,c:0},art:{t:'Accidente de trabajo (ART)',j:1,d:0,c:1},examen:{t:'Examen',j:1,d:0,c:1},
fallecimiento:{t:'Fallecimiento de familiar',j:1,d:0,c:1},nacimiento:{t:'Nacimiento',j:1,d:0,c:1},maternidad:{t:'Maternidad',j:1,d:0,c:1},matrimonio:{t:'Matrimonio',j:1,d:0,c:1},
mudanza:{t:'Mudanza u otra del convenio',j:1,d:0,c:1},sangre:{t:'Donación de sangre',j:1,d:0,c:1},judicial:{t:'Citación judicial',j:1,d:0,c:1},gremial:{t:'Gremial',j:1,d:0,c:1},
singoce:{t:'Licencia sin goce de sueldo',j:1,d:1,c:0},suspension:{t:'Suspensión',j:1,d:1,c:0},nocumple:{t:'Citación no cumplida',j:1,d:0,c:0},otro:{t:'Otro motivo',j:1,d:0,c:0}};
const FUERA=['franco','suspension','nocumple']; // no cuentan como jornada programada
const LIC=Object.fromEntries(Object.entries(MOT).map(([k,m])=>[k,m.t]));
const VISTAS=['inicio','insumos','tablero','dia','revisar','resumen','personas','reglas','usuarios','matriz','vacaciones'];
const S={per:null,dia:null,quien:null,q:'',sector:'',filtro:'',tipo:'',tdia:null,ext:false,lim:80,rg:'t',d1:null,d2:null,modo:'p',abre:'',inc:false};
const D={personas:new Map(),dias:new Map(),aj:new Map(),cfg:{...REGLAS},nom:{},mc:{},mt:{},mu:{},uu:{},ee:{},vv:{},todas:new Map(),ocultos:new Set(),md:{},hayNom:false,tr:id=>id,alias:{},carga:null,ok:{},base:new Map(),indi:new Map(),citas:new Map(),ex:new Map(),grupos:new Set(),dudas:{},hayDudas:false,an:{},ajDoc:new Map(),crudo:{dias:new Map(),ex:new Map(),citas:new Map(),aj:new Map()},ins:null,ent:new Map()};
let db=null,user=null,yo=null,bajar=null,ix=null,escribe=true,gente={},form=null,memo=new Map();

/* Guardado */
const guardar=async(op,path,data)=>{
  if(!db)throw new Error('No hay conexión con los datos compartidos.');
  const r=db.doc(path);
  for(let k=0;;k++)try{return await(op==='del'?r.delete():op==='upd'?r.update(data):r.set(data))}
  catch(e){if(k<5&&e&&(e.code==='unavailable'||e.code==='resource_exhausted'))await new Promise(o=>setTimeout(o,500*2**k+Math.random()*400));else throw e}
};
const sinRed=e=>/fetch|network|load failed/i.test((e&&e.message)||'')?'Se cortó la conexión. Lo que ya se había guardado quedó. Cuando vuelva internet, importá el mismo archivo otra vez: no se repite nada.':'';
const falla=e=>toast(sinRed(e)||(e&&e.code==='invalid_argument'?'No tenés permiso para modificar. Pedí acceso de edición.':e&&e.code==='quota_exceeded'?'El espacio de datos está lleno.':'No se pudo guardar: '+((e&&e.message)||'probá de nuevo')));
// Las personas importadas van en grupos de a muchas; las que se editan a mano, cada una en su documento
const grupo=id=>{let x=0;for(const c of id)x=(x*31+c.charCodeAt(0))%16;return'c'+x};
async function guardarPersonas(l,pr=()=>{}){const g={},s=[];for(const p of l)D.indi.has(p.id)?s.push(p):((g[grupo(p.id)]??={})[p.id]=p);
  let i=0;const t=Object.keys(g).length+s.length;for(const k in g){pr(++i,t);await guardar(D.grupos.has(k)?'upd':'set','padron/'+k,{p:g[k]})}for(const p of s){pr(++i,t);await guardar('set','personas/'+p.id,p)}}
let tt;function toast(t){const T=$('toast');T.popover='manual';T.style.cssText='margin:0;top:auto;right:auto;border:0';T.textContent=t;T.hidden=false;T.hidePopover();T.showPopover();clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,5000)}

/* Cálculo */
// Las marcas se guardan con el número que trajo el fichero. Acá se traducen al número actual de cada persona.
function traducir(){const an=D.an={};for(const p of D.todas.values())for(const x of p.ant||[])(an[x.id]??=[]).push({to:p.id,h:x.hasta});for(const o in D.uu)(an[o]??=[]).push({to:D.uu[o].to,h:D.uu[o].h,u:1});
  const q=(id,f)=>{const v=(an[id]||[]).filter(x=>!x.u&&x.h>=f).sort((a,b)=>a.h<b.h?-1:1)[0],k=v?v.to:id,w=D.uu[k];return w&&w.h>=f?w.to:k},hay=Object.keys(an).length;
  D.tr=q;const por=(m,junta)=>!hay?m:new Map([...m].map(([f,o])=>{const n={};for(const id in o){const k=q(id,f);n[k]=k in n?junta(n[k],o[id],k===id):o[id]}return[f,n]}));
  D.dias=por(D.crudo.dias,(a,b)=>[...new Set([...a,...b])].sort());D.ex=por(D.crudo.ex,(a,b)=>(a.at||'')>(b.at||'')?a:b);D.citas=por(D.crudo.citas,(a,b,act)=>act?b:a);
  D.aj=new Map();D.ajDoc=new Map();for(const[k,x]of D.crudo.aj){const c=x.id&&x.fecha?q(x.id,x.fecha)+'_'+x.fecha:k,y=D.aj.get(c);D.ajDoc.set(c,[...(D.ajDoc.get(c)||[]),k]);if(!y||(y.at||'')<=(x.at||''))D.aj.set(c,x)}
  // Vacaciones: cada día del rango, salvo que ese día tenga una corrección propia
  for(const[k,v]of Object.entries(D.vv)){const id=D.mu[v.id]||v.id;for(let n=dn(v.a),z=Math.min(dn(v.b),n+400);n<=z;n++){const f=iso(n),c=id+'_'+f;if(!D.aj.has(c))D.aj.set(c,{id,fecha:f,tipo:'vacaciones',just:true,desc:false,comp:'',nota:v.n,vistas:0,vac:k})}}
  // Eliminados: no se ve nada suyo hasta ese día. Si el ID ficha después, vuelve a aparecer con lo nuevo
  const E=D.ee,vivos=new Set();D.ocultos=new Set();D.personas=D.todas;if(!Object.keys(E).length)return;
  const saca=m=>new Map([...m].map(([f,o])=>{const n={};for(const id in o)if(!(E[id]&&f<=E[id].f))n[id]=o[id];return[f,n]}));D.dias=saca(D.dias);D.ex=saca(D.ex);D.citas=saca(D.citas);
  for(const x of D.dias.values())for(const id in x)if(E[id]&&x[id].length)vivos.add(id);for(const k of[...D.aj.keys()]){const i=k.lastIndexOf('_'),e=E[k.slice(0,i)];if(e&&k.slice(i+1)<=e.f)D.aj.delete(k)}
  for(const id in E)if(!vivos.has(id))D.ocultos.add(id);D.personas=new Map([...D.todas].filter(([id])=>!D.ocultos.has(id)))}
function recalcular(){traducir();memo=new Map();ix=Motor.indexar(D.dias,D.personas,D.cfg);
  if(S.dia==null)S.dia=ix.max>0?ix.max:hoy();if(!S.per)S.per=Motor.periodo(S.dia,D.cfg.corte)}
const dia=(id,n)=>{const k=id+'_'+n;let r=memo.get(k);if(!r){r=Motor.dia(D.personas.get(id),id,n,ix,D.cfg,D.aj.get(id+'_'+iso(n)),D.citas.get(iso(n))?.[id]);
    // Extras: valen cuando el jefe las autoriza; si después cambian los minutos, se vuelven a pedir
    {const p=D.personas.get(id);if(!p||!p.in||!p.out){r.nor=r.h;r.h50=r.h100=0}} // sin horario cargado no hay extras que calcular
    r.tot=r.h50+r.h100;const x=D.ex.get(iso(n))?.[id];r.au=!r.tot||NOSUMA.includes(r.est)?'':x&&x.no?'no':!D.cfg.autoriza||(x&&x.m>=r.tot)?'si':'pend';r.cita=D.citas.get(iso(n))?.[id];memo.set(k,r)}return r};
const val=r=>NOSUMA.includes(r.est)||r.au==='no'||r.au==='pend'?0:1; // ¿las extras de ese día suman?
const injust=r=>r.est==='ausente'||(r.est==='lic'&&r.aj.just===false);
const norm=x=>x&&x.tipo!=='horas'&&x.just===undefined?{...x,just:x.tipo!=='ausente'&&x.tipo!=='sinaviso',desc:!!(MOT[x.tipo]||{}).d}:x;
const activos=()=>[...D.personas.values()].filter(p=>p.activo!==false||S.per&&ix&&Object.keys(ix.por[p.id]||{}).some(n=>+n>=S.per.a&&+n<=S.per.b)).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
const visibles=()=>{const q=Motor.sin(S.q);return activos().filter(p=>(!S.sector||p.sector===S.sector)&&(!q||Motor.sin(p.nombre).includes(q)||p.id.startsWith(q)))};
function sueltos(){const o={};for(let n=S.per.a;n<=S.per.b;n++){const x=D.dias.get(iso(n));if(x)for(const id in x)if(!D.personas.has(id)&&x[id].length)(o[id]??=[]).push(n)}return Object.entries(o)}
// Lo que alguien de RRHH tiene que decidir. Los de NOSUMA no entran en los totales hasta resolverse.
const PEND=['sinsalida','sinentrada','ausente','largo','impar','otroturno','conflicto','temprano','antes'],NOSUMA=['largo','impar','otroturno','conflicto'];
function casos(){const c=[];
  for(const[id,ds]of sueltos())c.push({t:'id',id,ds,n:ds[ds.length-1]});
  for(const p of activos())for(let n=S.per.a;n<=S.per.b;n++){const r=dia(p.id,n);if(PEND.includes(r.est))c.push({t:r.est,id:p.id,n,r,p});else if(r.est==='lic'&&r.aj.comp==='pend')c.push({t:'comp',id:p.id,n,r,p})}
  return c.sort((a,b)=>(a.t==='id'?-1:0)-(b.t==='id'?-1:0)||b.n-a.n)}
function totales(p){const o={dias:0,nor:0,h50:0,h100:0,tn:0,tm:0,aus:0,vyc:0,pend:0,just:0,desc:0,sin:0};
  for(let n=S.per.a;n<=S.per.b;n++){const r=dia(p.id,n);if(!NOSUMA.includes(r.est)){if(r.h)o.dias++;o.nor+=r.nor;o.vyc+=r.vyc;if(val(r)){o.h50+=r.h50;o.h100+=r.h100}else if(r.au==='pend')o.sin+=r.tot}if(r.tarde){o.tn++;o.tm+=r.tarde}
    if(injust(r))o.aus++;else if(r.est==='lic'){if(!(r.aj.vac&&p.in&&!r.s))o.just++}if(r.aj&&r.aj.desc&&(r.est==='lic'||r.antes))o.desc+=r.est==='lic'?1:0;if(r.aj&&r.aj.desc&&r.antes)o.dm=(o.dm||0)+r.antes;if(PEND.includes(r.est))o.pend++}return o}

/* Piezas */
const EJE=1800,pc=m=>Math.max(0,Math.min(100,m/EJE*100)).toFixed(2)+'%';
const seg=(a,b,c)=>b>a?`<u class="${c}" style="left:${pc(a)};width:${((Math.min(b,EJE)-Math.max(a,0))/EJE*100).toFixed(2)}%"></u>`:'';
function tira(r){let h='';const s=r.s,X=r.h100&&!r.h50?'x c':'x';
  if(s)h+=`<s style="left:${pc(s.s)};width:${((Math.min(s.e,EJE)-s.s)/EJE*100).toFixed(2)}%"></s>`;
  if(r.in!=null&&r.out!=null){if(s&&!r.fer){h+=seg(r.in,Math.min(r.out,s.s),D.cfg.temprano?X:'')+seg(Math.max(r.in,s.s),Math.min(r.out,s.e),'')+seg(Math.max(r.in,s.e),r.out,r.h50+r.h100?X:'')}else h+=seg(r.in,r.out,X)}
  h+=r.ms.map(m=>`<i style="left:${pc(m)}"></i>`).join('');
  if(r.est==='sinsalida')h+=`<i class="q" style="left:${pc(s?s.e:r.in+540)}"></i>`;if(r.est==='sinentrada')h+=`<i class="q" style="left:${pc(s?s.s:r.out-540)}"></i>`;
  return`<span class="tira" aria-hidden="true">${h}</span>`}
function estado(r){
  const m={sinsalida:['Falta la salida',1],sinentrada:['Falta la entrada',1],ausente:['Ausente',1],largo:['Más de 14 h',1],impar:['Falta una marca',1],otroturno:['Hizo otro turno',1],conflicto:['Licencia con marcas',1],temprano:['Entró antes',1],antes:['Salió antes',1],franco:['No le toca'],feriado:['Feriado'],nada:['Sin datos'],turno:['En turno'],lic:[(LIC[r.aj&&r.aj.tipo]||'Licencia')+(r.aj&&r.aj.desc?', se descuenta':'')]}[r.est];
  if(m)return`<span class="${m[1]?'bad':'mute'}">${esc(m[0])}</span>`;
  const t=[];if(r.tarde)t.push(`<span class="bad">Tarde ${dur(r.tarde)}</span>`);if(r.antes)t.push(`<span class="bad">Salió ${dur(r.antes)} antes</span>`);if(r.antes&&r.aj&&r.aj.desc!=null)t.push(`<span class="mute">${r.aj.desc?'Se descuenta':'Autorizado'}</span>`);else if(r.aj)t.push('<span class="mute">Corregido</span>');if(r.cita)t.push('<span class="mute">Citado</span>');else if(dow(r.D)===6&&r.h&&!r.s&&D.cfg.citacion[D.personas.get(r.id)?.sector])t.push('<span class="bad">No estaba citado</span>');if(r.fer&&!t.length)t.push('<span class="mute">Feriado</span>');
  return t.join('<br>')||'<span class="mute">Completo</span>'}
function fila(r,p,porDia){
  const ex=[r.h50?dur(r.h50)+' al 50%':'',r.h100?dur(r.h100)+' al 100%':''].filter(Boolean).join('<br>')+(r.au==='pend'?'<br><span class="mute">sin autorizar</span>':r.au==='no'?'<br><span class="mute">rechazada</span>':'');
  const fal='<span class="bad">Falta</span>';
  return`<li><button class="fila g num" data-ed="${esc(r.id)}" data-n="${r.D}"><span class="p">${porDia?`<b>${DS[dow(r.D)]} ${fc(r.D)}</b><small>${r.fer?esc(r.fer):''}</small>`:`<b>${esc(p.nombre)}</b><small>ID ${esc(p.id)}${p.sector?', '+esc(p.sector):''}</small>`}</span>
<span class="hr mute">${r.s?m2t(r.s.s)+' a '+m2t(r.s.e):''}</span>
<span><span class="l">Entrada</span><span class="h">${r.in!=null?m2t(r.in):r.est==='sinentrada'?fal:'–'}</span></span><span><span class="l">Salida</span><span class="h">${r.out!=null?m2t(r.out):r.est==='sinsalida'?fal:'–'}</span></span>
<span class="t">${tira(r)}</span><span class="tr"><span class="l">Trabajó</span>${r.h?dur(r.h):'–'}</span><span class="ex"><span class="l">Extra</span>${ex||'–'}</span><span class="es">${estado(r)}</span></button></li>`}
const cab=t=>`<div class="g gh" aria-hidden="true"><span>${t}</span><span>Horario</span><span>Entrada</span><span>Salida</span><span class="eje">${[0,6,12,18,24,30].map((h,i)=>`<i style="left:${i===0?3:i===5?97:h/30*100}%">${pad(h%24)}</i>`).join('')}</span><span>Trabajó</span><span>Extra</span><span>Estado</span></div>`;

const mas=(n,d='')=>n>S.lim?`<${d||'p'}><button data-a="mas">Ver más (quedan ${n-S.lim})</button></${d||'p'}>`:'';

/* Vistas */
const vista=()=>{const h=location.hash.slice(1);return VISTAS.includes(h)?h:'inicio'};
let armada='';
function pintar(){
  if(!D.ok.personas||!D.ok.padron||!D.ok.dias||!ix)return;
  const v=vista();document.querySelectorAll('#nav a,#menu a').forEach(a=>{const on=a.hash==='#'+v;on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
  document.body.dataset.v=v;$('heroe').hidden=v!=='inicio';$('mas').classList.toggle('en',!['inicio','personas'].includes(v));$('perT').textContent=fc(S.per.a)+' al '+fc(S.per.b);
  const cs=casos();$('nRev').hidden=!cs.length;$('nRev').textContent=mil(cs.length);
  const demo=D.demo=[...D.personas.values()].some(p=>p.demo);
  $('aviso').hidden=!(demo||!escribe);$('btnEj').hidden=!demo||!escribe;
  $('avisoT').textContent=[demo?'Estás viendo datos de ejemplo. Cuando cargues tu bajada, se reemplazan por los tuyos.':'',escribe?'':'Estás en modo solo lectura: ves los cambios en el momento, sin modificar nada.'].filter(Boolean).join(' ');
  if(!D.personas.size&&!D.dias.size&&!['reglas','personas','inicio','insumos','usuarios','matriz','vacaciones'].includes(v)){armada='';main.innerHTML='<div class="vacio"><h2>Todavía no hay fichadas</h2><p>Bajá el archivo del fichero como siempre e importalo acá, o arrastralo a la pantalla. Se aceptan .dat, .txt, .csv y Excel.</p><button class="pri" data-a="cargar">Importar fichadas</button> <a href="#matriz">Importar primero la matriz</a></div>';return}
  ({vacaciones:vVacaciones,matriz:vMatriz,inicio:vInicio,insumos:vInsumos,tablero:()=>vTablero(cs),dia:vDia,revisar:()=>vRevisar(cs),resumen:vResumen,personas:vPersonas,reglas:vReglas,usuarios:()=>{if(armada!=='usuarios'){armada='usuarios';Nube.vista(main)}}})[v]();
}
// Arma el marco de la vista una sola vez para no perder el foco del buscador
function marco(k,html){if(armada!==k){main.innerHTML=html;armada=k;return true}return false}
const opSect=()=>'<option value="">Todos los sectores</option>'+[...new Set(activos().map(p=>p.sector).filter(Boolean))].sort().map(s=>`<option${s===S.sector?' selected':''}>${esc(s)}</option>`).join('');
const buscador=()=>`<input class="q" id="q" type="search" placeholder="Buscar nombre o ID" aria-label="Buscar nombre o ID" value="${esc(S.q)}"><select id="sector" aria-label="Sector">${opSect()}</select>`;

/* Inicio: la bajada adentro, y por cada persona su ID, entrada, salida y total de horas */
const hm=m=>Math.floor(m/60)+' h '+pad(Math.round(m%60)),bru=r=>r.in!=null&&r.out!=null?r.out-r.in:0;
const BOLSA=`<svg viewBox="0 0 400 300" aria-hidden="true"><g class="ve" stroke="#fff" stroke-width="13" stroke-linecap="round"><path d="M14 104h84M44 146h50M66 188h24"/></g><g class="cu" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M139 84 318 78q18 0 17 18l-10 168q-1 16-18 16H140q-18 0-16-18l14-164" fill="#fff"/><path d="M196 104V62q2-42 38-42t36 42v40" stroke="#231f1c" stroke-width="12"/><path d="M155 84 312 79q22 0 21 20l-9 160q-1 20-22 20H142q-21 0-19-21l13-155q2-19 19-19z" stroke="#231f1c" stroke-width="12"/><circle cx="196" cy="106" r="11" fill="#231f1c"/><circle cx="270" cy="104" r="11" fill="#231f1c"/><circle cx="232" cy="186" r="60" fill="#fff2de" stroke="#e82b2b" stroke-width="12"/><path d="M232 142v8M232 222v8M188 186h8M268 186h8" stroke="#231f1c" stroke-width="6"/><g class="ah" style="transform-origin:232px 186px"><path d="M232 186l20 14" stroke="#231f1c" stroke-width="9"/></g><g class="am" style="transform-origin:232px 186px"><path d="M232 186v-34" stroke="#231f1c" stroke-width="7"/></g></g></svg>`;
function rango(){
  if(S.rg==='f'&&S.d1!=null&&S.d2!=null)return[Math.min(S.d1,S.d2),Math.max(S.d1,S.d2)];
  if(S.rg==='t'&&ix.max>0)return[ix.min,ix.max];
  if(S.rg.startsWith('m')){const[y,m]=S.rg.slice(1).split('-').map(Number);return[Date.UTC(y,m-1,1)/864e5,Date.UTC(y,m,0)/864e5]}
  const act=Motor.periodo(ix.max>0?ix.max:hoy(),D.cfg.corte);
  if(S.rg==='p')return[act.a,act.b];if(S.rg==='p1'){const x=Motor.periodo(act.a-1,D.cfg.corte);return[x.a,x.b]}
  const c=D.carga;return c&&c.desde?[dn(c.desde),dn(c.hasta)]:[act.a,Math.max(act.a,Math.min(act.b,ix.max>0?ix.max:act.b))]}
function diasCon(){if(memo.dc)return memo.dc;const s=new Set();for(const[f,x]of D.dias)if(Object.keys(x).length){const n=dn(f);s.add(n-1).add(n).add(n+1)}for(const x of D.aj.values())if(x.fecha)s.add(dn(x.fecha));return memo.dc=[...s].sort((x,y)=>x-y)}
const guardados=()=>[...D.dias].filter(([,x])=>Object.keys(x).length).map(([f])=>f).sort();
const NM=k=>{const t=ME[+k.slice(5)-1]+' de '+k.slice(0,4);return t[0].toUpperCase()+t.slice(1)};
function ficha(id,a,b){const o={id,p:D.personas.get(id),l:[],m:0,f:0,d:0};
  for(const n of diasCon()){if(n<a)continue;if(n>b)break;const r=dia(id,n),li=r.est==='lic'||r.est==='conflicto';if(r.in==null&&r.out==null&&!li)continue;const h=li?0:bru(r),f=!li&&!h&&r.est!=='turno';o.l.push({n,r,h,li,f});o.m+=h;if(f)o.f++;if(!li)o.d++}
  o.nom=o.p?o.p.nombre:D.nom[id]?Motor.lindo(D.nom[id]):'';return o}
function fichas(){const[a,b]=rango(),ids=new Set();for(const[f,x]of D.dias){const n=dn(f);if(n>=a&&n<=b+1)for(const k in x)ids.add(k)}for(const[k,x]of D.aj){const n=dn(x.fecha);if(n>=a&&n<=b&&D.personas.has(x.id))ids.add(x.id)}
  return[...ids].map(i=>ficha(i,a,b)).filter(o=>o.l.length&&(!S.sector||o.p?.sector===S.sector)).sort((x,y)=>(x.nom||'~'+x.id).localeCompare(y.nom||'~'+y.id,'es'))}
const enTexto=(a,b)=>{const x=new Date(a*864e5),y=new Date(b*864e5);const z=x.getUTCFullYear()!==y.getUTCFullYear();return a===b?fl(a):`Del ${x.getUTCDate()}${!z&&x.getUTCMonth()===y.getUTCMonth()?'':' de '+ME[x.getUTCMonth()]+(z?' de '+x.getUTCFullYear():'')} al ${y.getUTCDate()} de ${ME[y.getUTCMonth()]}`};
const hora=(r,k)=>r[k]==null?null:m2t(r[k])+(r[k]>=1440&&k==='out'?'<small>del día siguiente</small>':'');
const juntaVac=l=>{const s=[];for(const x of l){const u=s[s.length-1],v=x.r.est==='lic'&&x.r.aj.vac;if(v&&u&&u.v===v&&u.z===x.n-1)u.z=x.n;else s.push(v?{...x,v,z:x.n}:x)}return s};
function filasDia(o,con){return juntaVac(o.l).map(({n,r,h,li,f,v,z})=>{const q=con?`<td class="num">${esc(o.id)}</td><td class="no2">${esc(o.nom||'Sin nombre')}</td>`:'',fa=k=>r[k]!=null?hora(r,k):f?`<button class="fa" data-comp="${esc(o.id)}" data-n="${n}">Completar</button>`:'<span class="mute">Todavía no</span>';
  if(v)return`<tr class="vac">${q}<td>${DL[dow(n)]} ${fc(n)}${z>n?` al ${DL[dow(z)].toLowerCase()} ${fc(z)}`:''}</td><td colspan="2"><b>Vacaciones</b></td><td class="hs">${pl(z-n+1,'día','días')}</td><td class="hs"><button class="ed" data-vac="${esc(v)}">Ver</button></td></tr>`;
  return`<tr>${q}<td>${DL[dow(n)]} ${fc(n)}</td>${li?`<td colspan="2" class="mute">${esc(LIC[r.aj&&r.aj.tipo]||'Licencia')}${r.est==='conflicto'?`<small>pero fichó ${r.ms.map(m2t).join(', ')}</small>`:''}</td>`:`<td class="num">${fa('in')}</td><td class="num">${fa('out')}</td>`}<td class="hs num">${h?hm(h):''}</td><td class="hs"><button class="ed" data-comp="${esc(o.id)}" data-n="${n}" aria-label="Corregir ${DL[dow(n)]} ${fc(n)} de ${esc(o.nom||o.id)}">Corregir</button></td></tr>`}).join('')}
function porMes(o){const g=new Map();for(const x of o.l){const k=iso(x.n).slice(0,7);g.has(k)?g.get(k).push(x):g.set(k,[x])}
  return g.size<2?filasDia(o):[...g].map(([k,l])=>`<tr class="mes"><th colspan="3" scope="colgroup">${NM(k)}<small>${pl(l.filter(x=>!x.li).length,'día','días')}</small></th><th class="hs num">${hm(l.reduce((s,x)=>s+x.h,0))}</th><th></th></tr>`+filasDia({...o,l})).join('')}
function vInicio(){
  if(S.sector&&!activos().some(p=>p.sector===S.sector))S.sector='';
  const L=fichas(),[a,b]=rango(),H=$('heroe'),c=S.carg,dis=escribe?'':' disabled',tm=L.reduce((s,o)=>s+o.m,0),ff=L.reduce((s,o)=>s+o.f,0),hay=D.dias.size>0;
  const izq=c?`<h1>${esc(c.t)}</h1><p>${esc(c.x||'')}</p><div class="avz"><i style="width:${Math.round((c.p||0)*100)}%"></i></div>`:!hay?`<h1>Importá las fichadas</h1><p>Elegí el archivo que bajaste, o arrastralo hasta la bolsa. La entrada, la salida y las horas de cada persona se completan solas.</p><div class="bts"><button class="bg" data-a="cargar"${dis}>Importar fichadas</button></div>`
   :`<h1>${enTexto(a,b)}</h1>${S.sector?`<p>${esc(S.sector)}</p>`:''}<p class="gua">${(g=>`${g===1?'1 día guardado':mil(g)+' días guardados'}${D.carga?.desde?'. Última bajada: '+enTexto(dn(D.carga.desde),dn(D.carga.hasta)).replace(/^D/,'d'):''}`)(guardados().length)}</p><div class="cif"><span><b>${mil(L.length)}</b>${L.length===1?'persona':'personas'}</span><span><b>${mil(Math.floor(tm/60))} h ${pad(tm%60)}</b>trabajadas en total</span></div><div class="bts"><button class="bg" data-a="cargar"${dis}>Importar fichadas</button><button class="bg osq" data-a="desc"${L.length?'':' disabled'}>Descargar</button></div>`;
  const k=(c?'c':'')+izq+JSON.stringify(G);if(H.dataset.k!==k){H.dataset.k=k;H.innerHTML=`<div class="her${c?' gira':''}"><div class="w num"><div aria-live="polite">${izq}</div><div class="lado"><button class="bolsa" data-a="cargar" aria-label="Cargar la bajada del fichero"${dis}${!c&&G.dib==='nada'?' hidden':''}>${c?BOLSA:(DIB[G.dib]||DIB.bolsa)[1]||BOLSA}</button>${c?'':recuadro()}</div></div></div>`}
  if(!hay){armada='';main.innerHTML='<ol class="pas"><li><b>Bajá las fichadas</b>Como siempre, desde el fichero. Sirve el Excel o el archivo de texto.</li><li><b>Importalas acá</b>Cada ID toma su nombre de la <a href="#matriz">Matriz</a>. Se toma la primera hora como entrada y la última como salida.</li><li><b>Descargá el total</b>En PDF o en Excel, de todos o de una sola persona.</li></ol>';return}
  const per=Motor.periodo(ix.max>0?ix.max:hoy(),D.cfg.corte),pa=Motor.periodo(per.a-1,D.cfg.corte);
  marco('inicio',`<div class="ctl"><input class="q" id="q" type="search" placeholder="Buscar por nombre o ID" aria-label="Buscar por nombre o ID" value="${esc(S.q)}"><select id="rg" aria-label="Qué fechas ver"></select><select id="sector" aria-label="Sector"></select><input type="date" id="d1" aria-label="Desde"><input type="date" id="d2" aria-label="Hasta"><button data-a="elim" class="eli">Eliminar gente</button><div class="dosb"><button data-modo="p">Por persona</button><button data-modo="d">Día por día</button></div></div><div id="ffa"></div><div id="cuerpo"></div>`);
  $('sector').innerHTML=opSect();$('sector').hidden=!activos().some(p=>p.sector);
  const ms=[...new Set(guardados().map(f=>f.slice(0,7)))].reverse();
  $('rg').innerHTML=[['t','Todo lo cargado'],['u','Última bajada'],['p','Del '+fc(per.a)+' al '+fc(per.b)],['p1','Del '+fc(pa.a)+' al '+fc(pa.b)],...(ms.length>1?ms.slice(0,24).map(k=>['m'+k,NM(k)]):[]),['f','Elegir fechas']].map(([v,t])=>`<option value="${v}"${S.rg===v?' selected':''}>${t}</option>`).join('');
  for(const[i,v]of[['d1',a],['d2',b]]){$(i).hidden=S.rg!=='f';if(document.activeElement!==$(i))$(i).value=iso(v)}
  main.querySelectorAll('[data-modo]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.modo===S.modo));
  const du=Object.entries(D.dudas).filter(([id,x])=>x.o&&x.o.length>1&&D.personas.has(id));if(!ff)S.inc=false;$('ffa').innerHTML=du.map(([id,x])=>`<div class="falt duda"><span><b>¿De quién es el ID ${esc(id)}?</b> Aparece con ${x.o.length===2?'dos':x.o.length} nombres distintos, y las horas se suman juntas.</span><div class="bts">${x.o.map((c,i)=>`<button data-a="esDe" data-id="${esc(id)}" data-i="${i}"${dis}><b>${esc(c.n)}</b><small>${esc(c.t)}</small></button>`).join('')}<button class="lk" data-a="ids" data-q="${esc(id)}">Cambiar IDs</button></div></div>`).join('')+(ff?`<div class="falt"><span><b>${pl(ff,'día quedó','días quedaron')} con una sola marca.</b> No suman horas hasta completarlos.</span><button data-a="inc">${S.inc?'Ver a todos':'Ver solo esos'}</button></div>`:'');
  const q=Motor.sin(S.q),V=L.filter(o=>(!q||Motor.sin(o.nom).includes(q)||o.id.startsWith(q))&&(!S.inc||o.f));
  if(S.modo==='d'){let T=[];for(const o of V){T.push({...o,l:S.inc?o.l.filter(x=>x.f):o.l});if(T.reduce((s,x)=>s+x.l.length,0)>S.lim*2)break}
    $('cuerpo').innerHTML=`<div class="scroll"><table class="tdi"><thead><tr><th>ID (legajo)</th><th>Nombre</th><th>Día</th><th>Entrada</th><th>Salida</th><th class="hs">Horas</th><th></th></tr></thead><tbody>${T.map(o=>filasDia(o,1)).join('')}</tbody></table></div>${T.length<V.length?'<p><button data-a="mas">Ver más personas</button></p>':''}`}
  else $('cuerpo').innerHTML=V.length?`<div class="cap" aria-hidden="true"><span>ID (legajo)</span><span>Nombre</span><span>Días</span><span>Total de horas</span></div><ul class="gente">${V.slice(0,S.lim).map(o=>{const ab=S.abre===o.id;return`<li><button class="pc" data-abre="${esc(o.id)}" aria-expanded="${ab}"><span class="id">${esc(o.id)}</span><span class="no">${esc(o.nom||'Sin nombre')}${o.f||o.p?.sector||diasV(o)?`<small>${[esc(o.p?.sector||''),(v=>v?pl(v,'día','días')+' de vacaciones':'')(diasV(o)),o.f?o.f===1?'falta una marca en 1 día':'falta una marca en '+o.f+' días':''].filter(Boolean).join(', ')}</small>`:''}</span><span class="di">${pl(o.d,'día','días')}</span><span class="to2">${o.m||!o.f?hm(o.m):'A completar'}</span></button>${ab?`<div class="det"><table class="tdi"><thead><tr><th>Día</th><th>Entrada</th><th>Salida</th><th class="hs">Horas</th><th></th></tr></thead><tbody>${porMes(o)}</tbody></table><div class="bts"><button data-a="desc" data-id="${esc(o.id)}">Descargar solo esta persona</button><button data-per="${esc(o.id)}">${o.p?'Editar persona':'Ponerle nombre'}</button></div></div>`:''}</li>`}).join('')}</ul>${mas(V.length)}`:'<p>Nadie coincide con esa búsqueda.</p>';
}
const avance=(t,x,p)=>{S.carg=t?{t,x,p}:null;if(vista()==='inicio'&&ix)vInicio()};
function dCompletar(id,n){const r=dia(id,n),nom=ficha(id,n,n).nom;form={k:'comp',id,n};
  abrir(esc(nom||'ID '+id),fl(n),`<p>${r.ms.length?'El fichero registró: <b class="num">'+r.ms.map(m2t).join(', ')+'</b>':'El fichero no registró marcas ese día.'}</p><div class="par"><label>Entrada<input type="time" id="q_in" value="${r.in!=null?m2t(r.in):''}"></label><label>Salida<input type="time" id="q_out" value="${r.out!=null?m2t(r.out):''}"></label></div><p class="bad" id="c_err" hidden></p>${D.personas.has(id)?`<p><button type="button" class="ed" data-ed="${esc(id)}" data-n="${n}" style="padding:0">No trabajó, o fue otra cosa</button></p>`:''}`,
  `${r.aj?'<button type="button" class="iz" data-a="quitarAj">Volver a lo que marcó</button>':''}<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="guardarComp"${escribe?'':' disabled'}>Guardar</button>`)}

/* Mi recuadro: cada usuario elige sus colores, el tamaño de la letra, el dibujo y su nota */
const COL={naranja:['Naranja','#f99d1c'],durazno:['Durazno','#ffb996','#9a3f14','#fff0e8','#f0dccf','#ffd8c2'],rosa:['Rosa','#f7a8c0','#9b2a55','#fdeef3','#efd5de','#fbd0de'],lavanda:['Lavanda','#c3b1ee','#5b3fa6','#f3effc','#ddd4ef','#dccff6'],agua:['Verde agua','#8fd3c0','#17695a','#e9f7f3','#cde5de','#bfe6da'],celeste:['Celeste','#9ccbee','#1f5f8f','#ebf5fc','#cfe2ef','#c5e1f5'],arena:['Arena','#dccbb2','#6b5235','#f7f2ea','#e6dccd','#eadcc6']};
const TAM={n:['Normal',1],g:['Grande',1.12],m:['Muy grande',1.25]},T1='#231f1c',tr=`fill="none" stroke="${T1}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"`;
const DIB={bolsa:['Bolsa con reloj',BOLSA],
mate:['Mate',`<svg viewBox="0 0 400 300" aria-hidden="true"><g class="cu"><path d="M168 78c-14-14 14-26 0-44M206 74c-14-14 14-26 0-44" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"/><path d="M128 128c-22 62-8 140 62 140s84-78 62-140z" fill="#fff"/><path d="M128 128c-22 62-8 140 62 140s84-78 62-140" ${tr}/><path d="M118 126h144" ${tr}/><path d="M140 112q50-26 100 0z" fill="#6f9a4a" stroke="${T1}" stroke-width="8" stroke-linejoin="round"/><path d="M214 108 262 38q8-12 22-8" ${tr}/><path d="M134 186q56 22 112 0" fill="none" stroke="#e82b2b" stroke-width="10" stroke-linecap="round"/></g></svg>`],
flores:['Flores',`<svg viewBox="0 0 400 300" aria-hidden="true"><g class="cu"><path d="M200 190V84M200 190q-8-56-62-74M200 190q8-56 62-74" fill="none" stroke="#4f7f3c" stroke-width="10" stroke-linecap="round"/>${[[200,64,'#e82b2b'],[132,100,'#fff'],[268,100,'#fff']].map(([x,y,c])=>[0,72,144,216,288].map(a=>`<circle cx="${(x+20*Math.sin(a*Math.PI/180)).toFixed(1)}" cy="${(y-20*Math.cos(a*Math.PI/180)).toFixed(1)}" r="16" fill="${c}" stroke="${T1}" stroke-width="6"/>`).join('')+`<circle cx="${x}" cy="${y}" r="11" fill="#ffd45e" stroke="${T1}" stroke-width="6"/>`).join('')}<path d="M152 184h96l-14 84h-68z" fill="#fff"/><path d="M152 184h96l-14 84h-68z" ${tr}/></g></svg>`],
gato:['Gatito',`<svg viewBox="0 0 400 300" aria-hidden="true"><g class="cu"><path d="M262 232c56 6 62-52 34-64" ${tr}/><path d="M146 268c-14-40-4-84 16-104h76c20 20 30 64 16 104z" fill="#fff"/><path d="M146 268c-14-40-4-84 16-104h76c20 20 30 64 16 104z" ${tr}/><path d="M138 62l8 30q-14 20-10 44 8 40 64 40t64-40q4-24-10-44l8-30-32 16q-30-10-60 0z" fill="#fff"/><path d="M138 62l8 30q-14 20-10 44 8 40 64 40t64-40q4-24-10-44l8-30-32 16q-30-10-60 0z" ${tr}/><circle cx="174" cy="122" r="7" fill="${T1}"/><circle cx="226" cy="122" r="7" fill="${T1}"/><path d="M192 140h16l-8 9z" fill="#e82b2b"/><path d="M200 149q-8 12-18 6M200 149q8 12 18 6" fill="none" stroke="${T1}" stroke-width="6" stroke-linecap="round"/><path d="M200 214v54" stroke="${T1}" stroke-width="8" stroke-linecap="round"/></g></svg>`],nada:['Sin dibujo','']};
let G={},miCta=null;
function vestir(g){const s=document.documentElement.style,c=COL[g.col],k=['--nar','--btn','--sello','--link','--card','--line','--elegido'];
  if(!c||g.col==='naranja')k.forEach(x=>s.removeProperty(x));else{const os=p=>`color-mix(in srgb,${c[1]} ${p}%,#1b1714)`,v={'--nar':c[1],'--btn':c[1],'--sello':c[1],'--link':`light-dark(${c[2]},color-mix(in srgb,${c[1]} 80%,#fff))`,'--card':`light-dark(${c[3]},${os(14)})`,'--line':`light-dark(${c[4]},${os(26)})`,'--elegido':`light-dark(${c[5]},${os(36)})`};for(const x in v)s.setProperty(x,v[x])}
  s.setProperty('--z',(TAM[g.tam]||TAM.n)[1])}
const recuadro=()=>!escribe?"":`<aside class="rec"><div><b>${esc('¡Hola'+(G.nom||miCta?.usuario?', '+(G.nom||miCta.usuario):'')+'!')}</b><p>${G.nota?esc(G.nota).replace(/\n/g,'<br>'):'Este recuadro es tuyo: dejá un recordatorio y elegí tus colores.'}</p></div><button data-a="gustos">Personalizar</button></aside>`;
function dGustos(){const g={col:'naranja',tam:'n',dib:'bolsa',nom:'',nota:'',...G},op=(n,l,f)=>`<div class="mues ${n}" role="radiogroup">${l.map(([k,t,x])=>`<label><input type="radio" name="g_${n}" value="${k}"${g[n]===k?' checked':''}>${f(t,x)}</label>`).join('')}</div>`;form={k:'gus'};
  abrir('Personalizar','Solo cambia para vos',`<div><b>Color</b>${op('col',Object.entries(COL).map(([k,v])=>[k,v[0],v[1]]),(t,x)=>`<i style="background:${x}"></i><span>${t}</span>`)}</div><div><b>Tamaño de la letra</b>${op('tam',Object.entries(TAM).map(([k,v])=>[k,v[0],v[1]]),(t,x)=>`<em style="font-size:${Math.round(20*x*x)}px">Aa</em><span>${t}</span>`)}</div><div><b>Dibujo</b>${op('dib',Object.entries(DIB).map(([k,v])=>[k,v[0],v[1]]),(t,x)=>`<u>${x}</u><span>${t}</span>`)}</div>
<label>¿Cómo querés que te salude?<input id="g_nom" maxlength="30" value="${esc(g.nom)}" placeholder="${esc(miCta?.usuario||'Tu nombre')}"></label><label>Mi recordatorio<textarea id="g_nota" maxlength="220" rows="3" placeholder="Por ejemplo: cerrar las horas el 25">${esc(g.nota)}</textarea></label>`,
  '<button type="button" class="iz" data-a="gusCero">Volver a lo original</button><button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="gusOk">Guardar</button>')}
const leerG=()=>({...Object.fromEntries(['col','tam','dib'].map(k=>[k,dlg.querySelector(`[name=g_${k}]:checked`)?.value])),nom:$('g_nom').value.trim(),nota:$('g_nota').value.trim()});

/* Insumos: cada sector tiene dos consumiciones por mes, y el día 1 vuelven a empezar */
const INS={items:['Yerba Mañanita','Café','Azúcar'],sectores:['Administración','Depósito','Fulfillment','Operaciones','Playón','Recursos Humanos','Seguridad','Sistemas'],cupo:2};
const icI=n=>{const s=Motor.sin(n),b=`fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`;return`<svg viewBox="0 0 32 32" aria-hidden="true" ${b}>${/cafe|te\b|mate cocido/.test(s)?'<path d="M6 12h17v8a7 7 0 0 1-7 7h-3a7 7 0 0 1-7-7zM23 14h2a3.5 3.5 0 0 1 0 7h-2M11 8V5M17 8V5"/>':/yerba|mate/.test(s)?'<path d="M7 13c-3 8 0 15 8 15s11-7 8-15zM5.500 13h19M18 12l5-9"/>':/azucar|edulcor/.test(s)?'<path d="M9 9h14l2 19H7zM9 9l2-5h10l2 5M13 18h6"/>':'<path d="M5 11 16 5l11 6v11l-11 6-11-6zM5 11l11 6 11-6M16 17v11"/>'}</svg>`};
const mesHoy=()=>iso(hoy()).slice(0,7),mesMas=(m,k)=>{const[y,x]=m.split('-').map(Number);return new Date(Date.UTC(y,x-1+k,1)).toISOString().slice(0,7)},mesTx=m=>ME[+m.slice(5)-1]+(m.slice(0,4)===mesHoy().slice(0,4)?'':' de '+m.slice(0,4));
const entregas=(m,s)=>Object.entries(D.ent.get(m)||{}).filter(([,e])=>!e.x&&(!s||e.s===s)).map(([k,e])=>({k,...e})).sort((a,b)=>a.f<b.f?-1:a.f>b.f?1:0);
const vuelve=m=>{const n=dn(mesMas(m,1)+'-01');return DL[dow(n)].toLowerCase()+' 1 de '+ME[+mesMas(m,1).slice(5)-1]};
function vInsumos(){const I=D.ins||INS,m=S.mes||mesHoy(),act=m===mesHoy(),fut=m>mesHoy(),T=entregas(m),dis=escribe?'':' disabled';
  marco('insumos','<div class="barra"><h2 id="i_t"></h2><button data-a="mesA" aria-label="Mes anterior">‹</button><button data-a="mesS" aria-label="Mes siguiente" id="i_s">›</button><input class="q" id="qs" type="search" placeholder="¿De qué sector viene?" aria-label="Buscar sector"><button data-a="insPdf">Descargar PDF</button><button data-a="insCfg">Cambiar insumos y sectores</button></div><p id="i_r"></p><ul class="secs" id="i_g"></ul>');
  $('i_t').textContent='Insumos de '+mesTx(m);$('i_s').disabled=act||fut;main.querySelector('[data-a=insCfg]').disabled=!escribe;main.querySelector('[data-a=insPdf]').hidden=!bajar;
  const c={};for(const e of T)c[e.i]=(c[e.i]||0)+1;$('i_r').innerHTML=T.length?'Entregado este mes: '+Object.entries(c).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<b>${esc(k)}</b> ${v}`).join(', ')+'.':`Cada sector elige ${+I.cupo} consumiciones para todo el mes.`;
  const q=Motor.sin(S.qs||''),L=[...new Set([...I.sectores,...T.map(e=>e.s)])].sort((a,b)=>a.localeCompare(b,'es')).filter(s=>Motor.sin(s).includes(q));
  $('i_g').innerHTML=L.map(s=>{const e=entregas(m,s),f=Math.max(0,I.cupo-e.length);
    return`<li class="${f?'':'lleno'}"><h3>${esc(s)}</h3><p>${!f?`Ya retiró ${I.cupo===1?'la suya':'las '+(+I.cupo)}.${act?` Le corresponde de nuevo el <b>${vuelve(m)}</b>.`:''}`:act?e.length?`Le queda${f>1?'n':''} <b>${f}</b> hasta fin de mes.`:`Tiene sus <b>${f}</b> para este mes.`:`No usó ${f}.`}</p><div class="lug">${e.map(x=>`<button class="lu si" data-ent="${esc(x.k)}"${dis}>${icI(x.i)}<b>${esc(x.i)}</b><small>${DS[dow(dn(x.f))]} ${fc(dn(x.f))}${x.q?', '+esc(x.q):''}</small></button>`).join('')}${Array.from({length:f},()=>act?`<button class="lu" data-dar="${esc(s)}"${dis}><b>Entregar</b></button>`:'<span class="lu no">Sin usar</span>').join('')}</div></li>`}).join('')||'<li><p>No hay ningún sector con ese nombre.</p></li>'}
function dDar(s){const I=D.ins||INS,e=entregas(mesHoy(),s),f=I.cupo-e.length;if(f<1)return toast(s+' ya retiró todo. Le corresponde de nuevo el '+vuelve(mesHoy())+'.');form={k:'dar',s,f};
  abrir('Entregar a '+esc(s),f===1?'Le queda 1 este mes':'Le quedan '+f+' este mes',`<div><b>¿Qué se lleva?</b><div class="ops its">${I.items.map((x,i)=>`<label><input type="checkbox" name="i_x" value="${i}">${icI(x)}<span>${esc(x)}</span></label>`).join('')}</div></div><div class="par"><label>¿Quién lo retira? (opcional)<input id="i_q" list="i_ql" maxlength="60"><datalist id="i_ql">${activos().map(p=>`<option value="${esc(p.nombre)}">`).join('')}</datalist></label><label>Día<input type="date" id="i_f" value="${iso(hoy())}" min="${mesHoy()}-01" max="${iso(hoy())}"></label></div><p class="bad" id="c_err" hidden></p>`,
  '<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="darOk">Marcar como entregado</button>')}
function dCfg(){const I=D.ins||INS;form={k:'icfg'};abrir('Insumos y sectores','Escribí uno por renglón',`<div class="par"><label>Insumos<textarea id="k_i" rows="9">${esc(I.items.join('\n'))}</textarea></label><label>Sectores<textarea id="k_s" rows="9">${esc(I.sectores.join('\n'))}</textarea></label></div><label>¿Cuántas consumiciones por mes tiene cada sector?<input type="number" id="k_c" min="1" max="20" value="${+I.cupo||2}"></label><p class="bad" id="c_err" hidden></p>`,'<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="cfgOk">Guardar</button>')}
async function insPdf(){await libPdf();const m=S.mes||mesHoy(),I=D.ins||INS,T=entregas(m),L=[...new Set([...I.sectores,...T.map(e=>e.s)])].sort((a,b)=>a.localeCompare(b,'es')),d=new jspdf.jsPDF({unit:'mm',format:'a4'}),tt='Insumos de '+mesTx(m)+(mesTx(m).includes(' de ')?'':' de '+m.slice(0,4));
  const cab=()=>{d.addImage(LOGO.papel,'PNG',14,10,22*LOGO.w/LOGO.h,22,'logo','FAST');d.setFont('helvetica','bold').setFontSize(14).setTextColor(35,31,28).text(tt,196,20,{align:'right'});d.setDrawColor(249,157,28).setLineWidth(.8).line(14,35,196,35)};
  d.autoTable({theme:'plain',margin:{top:40,left:14,right:14},didDrawPage:cab,styles:{font:'helvetica',fontSize:10.5,textColor:[35,31,28],lineColor:[236,223,205],lineWidth:{bottom:.2}},headStyles:{fillColor:[249,157,28],fontStyle:'bold'},head:[['Sector','Retiró','Le quedan']],body:L.map(s=>{const e=entregas(m,s);return[s,e.map(x=>x.i+', '+fc(dn(x.f))+(x.q?', '+x.q:'')).join('\n')||'Nada todavía',Math.max(0,I.cupo-e.length)]}),columnStyles:{0:{fontStyle:'bold',cellWidth:50},2:{cellWidth:26}}});
  await bajar.save({filename:tt+'.pdf',data:d.output('blob')})}

/* Descargas: PDF o Excel, de todos o de una persona */
function dDescargar(id){const[a,b]=rango(),o=id?ficha(id,a,b):null;form={k:'desc',id:id||''};
  abrir('Descargar',(o?esc(o.nom||'ID '+id)+', ':'')+enTexto(a,b).toLowerCase(),`${o?'':`<div class="ops" role="radiogroup" aria-label="Qué descargar"><label><input type="radio" name="q_q" value="t" checked><span>Total de horas<small>Un renglón por persona</small></span></label><label><input type="radio" name="q_q" value="d"><span>Detalle completo<small>Entrada y salida de cada día, con el total</small></span></label></div>`}<p class="nota">${o?'El PDF trae un lugar para la firma.':'El Excel trae las dos cosas, en dos hojas.'}</p>`,
  `<button type="button" data-a="bExcel"${bajar?'':' disabled'}>Descargar Excel</button><button type="button" class="pri" data-a="bPdf"${bajar?'':' disabled'}>Descargar PDF</button>`)}
const nomArch=(o)=>{const[a,b]=rango();return'Fichadas '+(o?(o.nom||'ID '+o.id).replace(/[^\p{L}\d ]/gu,'')+' ':S.sector?S.sector.replace(/[^\p{L}\d ]/gu,'')+' ':'')+fc(a).replace('/','-')+(a===b?'':' al '+fc(b).replace('/','-'))};
const diasV=o=>o.l.filter(x=>x.li&&x.r.aj?.tipo==='vacaciones').length;
const obs=o=>[o.f?'Falta una marca en '+pl(o.f,'día','días'):'',(v=>v?'Vacaciones: '+pl(v,'día','días'):'')(diasV(o))].filter(Boolean).join('. ');
const libPdf=async()=>{await lib('jspdf.js','jspdf');if(!jspdf.jsPDF.API.autoTable)await lib('autotable.js','_at')};
async function hacerPdf(que,id){await libPdf();
  const[a,b]=rango(),L=id?[ficha(id,a,b)]:fichas(),d=new jspdf.jsPDF({unit:'mm',format:'a4'}),W=210,al=22,an=al*LOGO.w/LOGO.h,tit=enTexto(a,b)+' de '+iso(b).slice(0,4)+(!id&&S.sector?', '+S.sector:'');
  const cab=()=>{d.addImage(LOGO.papel,'PNG',14,10,an,al,'logo','FAST');d.setFont('helvetica','bold').setFontSize(14).setTextColor(35,31,28).text(id?'Fichadas':que==='t'?'Total de horas':'Detalle de fichadas',W-14,18,{align:'right'});d.setFont('helvetica','normal').setFontSize(10.5).text(tit,W-14,24,{align:'right'});d.setDrawColor(249,157,28).setLineWidth(.8).line(14,35,W-14,35)};
  const est={theme:'plain',margin:{top:40,left:14,right:14,bottom:18},styles:{font:'helvetica',fontSize:10.5,textColor:[35,31,28],cellPadding:{top:1.9,bottom:1.9,left:2,right:2},lineColor:[236,223,205],lineWidth:{bottom:.2}},headStyles:{fillColor:[249,157,28],textColor:[35,31,28],fontStyle:'bold'},footStyles:{fillColor:[255,242,222],fontStyle:'bold'},showFoot:'lastPage',didDrawPage:cab};
  const tot=L.reduce((s,o)=>s+o.m,0),fila=x=>[DL[dow(x.n)]+' '+fc(x.n),...(x.li?[x.r.aj?.tipo==='vacaciones'?'Vacaciones':'Ausencia',''] :[x.r.in!=null?m2t(x.r.in):'Falta',x.r.out!=null?m2t(x.r.out):x.f?'Falta':'']),x.h?dur(x.h):''],der={halign:'right'};
  if(que==='t'&&!id)d.autoTable({...est,head:[['ID (legajo)','Nombre','Días',{content:'Total de horas',styles:der},'Observaciones']],body:L.map(o=>[o.id,o.nom||'Sin nombre',o.d,dur(o.m),obs(o)]),foot:[['',pl(L.length,'persona','personas'),'',dur(tot),'']],columnStyles:{0:{cellWidth:26},2:{cellWidth:16},3:{cellWidth:32,halign:'right',fontStyle:'bold'},4:{cellWidth:46,fontSize:9}},footStyles:{...est.footStyles,halign:'left'},didParseCell:c=>{if(c.section==='foot'&&c.column.index===3)c.cell.styles.halign='right'}});
  else{const bo=[];for(const o of L){if(!id)bo.push([{content:'ID '+o.id+'   '+(o.nom||'Sin nombre'),colSpan:3,styles:{fontStyle:'bold',fillColor:[255,242,222]}},{content:dur(o.m),styles:{halign:'right',fontStyle:'bold',fillColor:[255,242,222]}}]);for(const x of o.l)bo.push(fila(x))}
    if(id){d.setFont('helvetica','bold').setFontSize(15).text(L[0].nom||'Sin nombre',14,45);d.setFont('helvetica','normal').setFontSize(11).text('ID '+id+'   '+pl(L[0].d,'día fichado','días fichados'),14,51)}
    d.autoTable({...est,startY:id?56:40,head:[['Día','Entrada','Salida',{content:'Horas',styles:der}]],body:bo,foot:[[{content:id?'Total de horas':'Total general',colSpan:3},{content:dur(tot),styles:der}]],columnStyles:{3:{halign:'right'}},rowPageBreak:'avoid'});
    if(id){let y=d.lastAutoTable.finalY+28;if(y>275){d.addPage();cab();y=70}d.setDrawColor(35,31,28).setLineWidth(.3).line(14,y,84,y).line(120,y,196,y);d.setFontSize(10).text('Firma del empleado',14,y+5).text('Firma de Recursos Humanos',120,y+5)}}
  const N=d.getNumberOfPages();for(let i=1;i<=N;i++){d.setPage(i);d.setFont('helvetica','normal').setFontSize(9).setTextColor(100,90,80).text('Página '+i+' de '+N,W-14,289,{align:'right'}).text('Generado el '+new Date().toLocaleDateString('es-AR'),14,289)}
  await bajar.save({filename:nomArch(id&&L[0])+'.pdf',data:d.output('blob')})}
async function hacerExcel(id){await lib('libs/exceljs/4.4.0/exceljs.min.js','ExcelJS');
  const[a,b]=rango(),L=id?[ficha(id,a,b)]:fichas(),wb=new ExcelJS.Workbook(),F={name:'Arial',size:11},ln={style:'thin',color:{argb:'FFECDFCD'}},img=wb.addImage({base64:LOGO.papel,extension:'png'}),ni=o=>+o.id||o.id,H='[h]:mm';wb.calcProperties.fullCalcOnLoad=true;
  const hoja=(n,hs,an,fs,fm,tot)=>{const w=wb.addWorksheet(n,{views:[{state:'frozen',ySplit:6}],pageSetup:{paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,orientation:'portrait'}});w.addImage(img,{tl:{col:0,row:0},ext:{width:Math.round(84*LOGO.w/LOGO.h),height:84}});const t=w.getCell(5,1);t.value=enTexto(a,b)+' de '+iso(b).slice(0,4)+(!id&&S.sector?', '+S.sector:'');t.font={...F,bold:true,size:13};
    hs.forEach((x,j)=>{const c=w.getCell(6,j+1);c.value=x;c.font={...F,bold:true};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF99D1C'}};c.alignment={vertical:'middle'}});w.getRow(6).height=22;for(let i=1;i<5;i++)w.getRow(i).height=18;
    fs.forEach((f,i)=>f.forEach((x,j)=>{const c=w.getCell(7+i,j+1);c.value=x;c.font=F;c.border={bottom:ln};if(fm[j])c.numFmt=fm[j];if(j!==1)c.alignment={horizontal:'left'}}));
    const u=6+fs.length,c=w.getCell(u+1,tot),L2=String.fromCharCode(64+tot);w.getCell(u+1,2).value='TOTAL';c.value={formula:`SUM(${L2}7:${L2}${u})`,result:L.reduce((s,o)=>s+o.m,0)/1440};c.numFmt=H;c.alignment={horizontal:'left'};for(let j=1;j<=hs.length;j++){const q=w.getCell(u+1,j);q.font={...F,bold:true};q.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFF2DE'}}}
    an.forEach((x,j)=>w.getColumn(j+1).width=x);w.autoFilter={from:{row:6,column:1},to:{row:u,column:hs.length}}};
  if(!id)hoja('Totales',['ID (LEGAJO)','NOMBRE','DIAS','TOTAL DE HORAS','OBSERVACIONES'],[15,34,10,18,34],L.map(o=>[ni(o),o.nom||'Sin nombre',o.d,o.m/1440,obs(o)]),{3:H},4);
  hoja('Detalle',['ID (LEGAJO)','NOMBRE','DIA TRABAJADO','ENTRADA','SALIDA','HORAS','OBSERVACIONES'],[15,34,18,12,12,12,28],L.flatMap(o=>o.l.map(x=>[ni(o),o.nom||'Sin nombre',new Date(x.n*864e5),x.r.in!=null&&!x.li?((x.r.in+1440)%1440)/1440:null,x.r.out!=null&&!x.li?(x.r.out%1440)/1440:null,x.h?x.h/1440:null,x.li?LIC[x.r.aj&&x.r.aj.tipo]||'Licencia':x.f?(x.r.in==null?'Falta la entrada':'Falta la salida'):x.r.aj?'Corregido a mano':''])),{2:'ddd dd/mm/yyyy',3:'hh:mm',4:'hh:mm',5:H},6);
  await bajar.save({filename:nomArch(id&&L[0])+'.xlsx',data:new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})})}

/* Tarjeta del período: una columna por día, una fila por grupo de personas */
// v vinieron, x en franco o feriado, t tarde, f ausentes sin justificar, l con licencia, p programadas ya cumplidas,
// c con marcas, li listas para liquidar, y para dibujar: r por revisar, tc tarde sin nada pendiente
function cuenta(ps,n,todo){const o={v:0,x:0,t:0,tc:0,f:0,l:0,p:0,c:0,li:0,r:0,fu:0};
  for(const q of ps){const r=dia(q.id,n),tipo=r.est==='lic'?r.aj.tipo:'',m=r.ms.length>0||r.in!=null||r.out!=null,pe=PEND.includes(r.est);
    const prog=r.s&&!r.fer&&!FUERA.includes(tipo)&&r.est!=='nada',cum=prog&&n*1440+r.s.e<=ix.ultima;
    if(cum)o.p++;
    if(m&&r.est!=='turno'){o.c++;pe||o.li++}
    if(injust(r)){if(cum||todo)o.f++;else o.fu++}
    else if(tipo){if(cum)o.l++}
    else if(m){prog?o.v++:o.x++;if(pe)o.r++;if(r.tarde){o.t++;if(!pe)o.tc++}}}
  return o}
const suma=(ps,a,b,todo)=>{const T=cuenta([],a);for(let n=a;n<=b;n++){const o=cuenta(ps,n,todo);for(const k in o)T[k]+=o[k]}return T};
const pct=(x,y)=>y?(x/y*100).toLocaleString('es-AR',{maximumFractionDigits:1})+'%':'–';
const mil=n=>n.toLocaleString('es-AR',{useGrouping:'always'}),pl=(n,a,b)=>mil(n)+' '+(n===1?a:b);
function fraseDia(o,n){const fer=D.cfg.feriados[iso(n)],t=[];
  if(fer)t.push('feriado, '+fer);
  if(o.v+o.f+o.l)t.push(`${o.v===1?'vino':'vinieron'} ${o.v} de ${o.v+o.f+o.l}`);if(o.t)t.push(pl(o.t,'llegó tarde','llegaron tarde'));if(o.f)t.push(pl(o.f,'ausente sin justificar','ausentes sin justificar'));
  if(o.x)t.push(pl(o.x,'trabajó','trabajaron')+' en franco o feriado');if(o.l)t.push(pl(o.l,'ausente justificado','ausentes justificados'));if(o.r)t.push(o.r+' para revisar');
  return t.join(', ')||'sin fichadas'}
function tarjeta(fs,sel,todo,tit){ // fs: [{n:nombre, ps:personas}], la primera fila es el total
  const N=S.per.b-S.per.a+1,hay={};let h='',cel='';
  const foco=sel>=S.per.a&&sel<=S.per.b?sel:S.per.b;
  for(let i=0;i<N;i++){const n=S.per.a+i,w=dow(n),os=fs.map(f=>cuenta(f.ps,n,todo)),o=os[0];
    const don=fs.length>1?fs.slice(1).filter((f,j)=>os[j+1].f).map(f=>f.n).join(', '):'',tx=fl(n)+': '+fraseDia(o,n)+(don?'. Ausencias en '+don:'');
    h+=`<button class="dc${w===0||w===6?' fs':''}" style="grid-column:${i+2}" data-dia="${n}" data-tip="${esc(tx)}" aria-label="${esc(tx)}" aria-pressed="${n===sel}" tabindex="${n===foco?0:-1}"><small>${DL[w][0]}</small><b>${new Date(n*864e5).getUTCDate()}</b></button>`;
    os.forEach((o,j)=>{let c='',z=0;const p=(k,q)=>{if(q){z++;hay[k]=1;c+=`<i class="${k}" style="flex-grow:${q}"></i>`}};
      if(o.v+o.f+o.l){p('pf',o.f);p('pl',o.l);p('pr',Math.min(o.r,o.v));p('pt',o.tc);p('pv',Math.max(0,o.v-o.r-o.tc))}else if(o.x)p(o.r?'pr':'px',o.x);
      if(c)cel+=`<span class="ce${j&&z>3?' mu':''}" aria-hidden="true" style="grid-row:${j+2};grid-column:${i+2}">${c}</span>`})}
  const to=(r,c,t,k='')=>`<span class="to ${k}" style="grid-row:${r};grid-column:${N+2+c}">${t}</span>`;
  fs.forEach((f,j)=>{const T=suma(f.ps,S.per.a,S.per.b,todo),r=j+2,k=j?'':'gr';h+=`<span class="rl" style="grid-row:${r}"></span><span class="nm ${k}" style="grid-row:${r}">${esc(f.n)}</span>`+to(r,0,pct(T.li,T.c),k)+to(r,1,pct(T.f+T.l,T.p),k)+to(r,2,T.t,k)});
  const K={pv:'Llegó en hora',pt:'Llegó tarde',pr:'Para revisar',pf:'Ausente sin justificar',pl:'Ausente justificado',px:'Trabajó en franco o feriado'};
  return`<div class="tarj" role="group" aria-label="Tarjeta del período, un botón por día"><div class="tj" style="--n:${N};grid-template-rows:58px ${fs.length>1?'64px':'46px'} ${fs.length>1?`repeat(${fs.length-1},38px)`:''}"><span class="nm ti" style="grid-row:1">${tit}</span>${to(1,0,'Listo','ti')+to(1,1,'Ausentismo','ti')+to(1,2,'Tardanzas','ti')}${h}${cel}</div></div><p class="clave">${Object.keys(K).filter(k=>hay[k]).map(k=>`<span><i class="${k}"></i>${K[k]}</span>`).join('')}</p>`}
// Vuelve a dibujar sin perder el foco ni el desplazamiento de la tarjeta
function redibujar(el,html){
  const a=document.activeElement,t0=el.querySelector('.tarj'),x=t0?t0.scrollLeft:null,k=el.contains(a)?a.dataset.k||(a.matches('.dc')?'dc':''):'';
  el.innerHTML=html;const t=el.querySelector('.tarj'),b=t&&t.querySelector('.dc[aria-pressed=true]');
  if(t){const nom=t.querySelector('.nm').offsetWidth;t.scrollLeft=x??0;if(b&&(b.offsetLeft-t.scrollLeft<nom||b.offsetLeft+b.offsetWidth>t.scrollLeft+t.clientWidth))t.scrollLeft=b.offsetLeft-(t.clientWidth+nom)/2}
  if(k)(k==='dc'?b:el.querySelector(`[data-k="${k}"]:not(:disabled)`)||b)?.focus({preventScroll:true})}
function elegir(n){
  if(vista()==='tablero')S.tdia=n;else if(S.quien)return dCorregir(S.quien,n);else S.dia=n;
  pintar()}

function porHora(n){ // personas adentro a la mitad de cada hora, contra las que indica el horario
  const e=Array(33).fill(0),v=Array(33).fill(0);let sp=0;
  for(const p of activos()){const r=dia(p.id,n);let i=r.in,o=r.out;
    if(r.est==='turno')o=Math.max(i,ix.ultima-n*1440);else if((i==null)!==(o==null)){sp++;i=null}
    const s=r.s&&!r.fer&&(r.est!=='lic'||injust(r))?r.s:null;
    for(let h=0;h<33;h++){const m=h*60+30;if(s&&s.s<=m&&m<s.e)e[h]++;if(i!=null&&o!=null&&i<=m&&m<o)v[h]++}}
  let a=0,b=32;while(a<b&&!e[a]&&!v[a])a++;while(b>a&&!e[b]&&!v[b])b--;
  const M=Math.max(...e,...v);if(!M)return'<p class="mute">Ese día no trabajó nadie.</p>';
  const H=b-a+1,cada=H>16?3:2,paso=[1,2,3,5,10,20,25,50,100,200,250,500].find(x=>x*4>=M)||1000,tope=Math.ceil(M/paso)*paso,hh=h=>pad(h%24);let c='',x='',g='',tx=[];
  for(let y=paso;y<=tope;y+=paso)g+=`<span class="gl" style="bottom:${y/tope*100}%"><b>${y}</b></span>`;
  for(let h=a;h<=b;h++){const t=`De ${hh(h)} a ${hh(h+1)}: ${pl(v[h],'persona','personas')} adentro, ${e[h]} según horario`;tx.push(t);
    c+=`<span class="hc" data-tip="${t}">${e[h]?`<s style="height:${e[h]/tope*100}%"></s>`:''}${v[h]?`<u style="height:${v[h]/tope*100}%"></u>`:''}</span>`;x+=`<span>${(h-a)%cada?'':hh(h)}</span>`}
  return`<div class="ph" style="--h:${H}" role="img" aria-label="${tx.join('. ')}">${g}${c}</div><div class="eh num" style="--h:${H}" aria-hidden="true">${x}</div><p class="clave"><span><i class="k2"></i>Personas adentro</span><span><i class="k1"></i>Según horario</span>${sp?`<span>${sp===1?'No se cuenta 1 persona con una marca sin par.':`No se cuentan ${sp} personas con una marca sin par.`}</span>`:''}</p>`}

function vTablero(cs){armada='tablero';
  const ps=activos(),{a,b}=S.per,T=suma(ps,a,b);
  if(!T.c){main.innerHTML=`<div class="vacio"><h2>No hay fichadas en este período</h2><p>Del ${fc(a)} al ${fc(b)} todavía no se cargó nada. Elegí otro período con las flechas de arriba o cargá el archivo del fichero.</p><button class="pri" data-a="cargar">Importar fichadas</button></div>`;return}
  let sel=S.tdia;if(sel==null||sel<a||sel>b){sel=b;while(sel>a){const o=cuenta(ps,sel);if(o.v+o.x)break;sel--}}
  const nom=p=>p.sector||'Sin sector',sec=[...new Set(ps.map(nom))].sort((x,y)=>x.localeCompare(y,'es')).map(n=>({n,ps:ps.filter(p=>nom(p)===n)}));
  const tt=ps.map(p=>[p,totales(p)]),sm=(l,k)=>l.reduce((x,[,t])=>x+t[k],0);
  const X=sec.map(s=>{const l=tt.filter(([p])=>nom(p)===s.n);return{n:s.n,a:sm(l,'h50'),b:sm(l,'h100')}}),mx=Math.max(1,...X.map(x=>x.a+x.b)),h50=sm(tt,'h50'),h100=sm(tt,'h100'),muchas=tt.filter(([,t])=>t.h50+t.h100>1800).length;
  // Mismos días del período anterior, solo si ese período está cargado desde el principio
  const q=Motor.periodo(a-1,D.cfg.corte),fin=Math.min(q.b,q.a+Math.min(b,ix.max)-a);let A=null;
  if(ix.min<=q.a+2){A={a:0,b:0};for(const p of ps)for(let n=q.a;n<=fin;n++){const r=dia(p.id,n);if(val(r)){A.a+=r.h50;A.b+=r.h100}}}
  const fd=fraseDia(cuenta(ps,sel),sel),dato=(t,v,x,k='')=>`<section class="dato ${k}"><h3>${t}</h3>${v}<p>${x}</p></section>`;
  redibujar(main,`<div class="lema num"><section><h2><b>${pct(T.li,T.c)}</b>listo para liquidar</h2><p>${mil(T.li)} de ${mil(T.c)} jornadas con marcas no tienen nada pendiente. ${cs.length?`<a href="#revisar" data-cas>${cs.length===1?'Queda 1 caso':'Quedan '+mil(cs.length)+' casos'} para revisar</a>`:'No queda nada para revisar.'}</p></section>
${dato('Horas extra',`<b>${dur(h50)} <small>al 50%</small></b><b>${dur(h100)} <small>al 100%</small></b>`,`Equivalen al ${pct(h50+h100,sm(tt,'nor'))} de las horas normales.${sm(tt,'sin')?` <a href="#revisar" data-ext>${dur(sm(tt,'sin'))} sin autorizar</a>`:''}`,'dob')}
${dato('Ausentismo',`<b>${pct(T.f+T.l,T.p)}</b>`,`${pl(T.f,'ausencia','ausencias')} sin justificar y ${T.l} justificadas, en ${mil(T.p)} jornadas programadas.`)}
${dato('Más de 30 horas extra',`<b>${muchas} de ${ps.length}</b>`,`${muchas===1?'persona pasó':'personas pasaron'} ese límite en el período.`)}</div>
${tarjeta([{n:'Toda la empresa',ps},...(sec.length>1?sec:[])],sel,false,'Sector')}
${T.fu?`<p class="nota" style="margin:4px 0 0">${T.fu===1?'Falta contar 1 ausencia: esa jornada no había terminado':`Falta contar ${T.fu} ausencias: esas jornadas no habían terminado`} cuando se bajó el archivo.</p>`:''}
<div class="duo"><section><div class="tdia"><h3>${fl(sel)}</h3><button data-dia="${sel-1}" data-k="ant" aria-label="Día anterior"${sel<=a?' disabled':''}>‹</button><button data-dia="${sel+1}" data-k="sig" aria-label="Día siguiente"${sel>=b?' disabled':''}>›</button></div><p class="num">${esc(fd[0].toUpperCase()+fd.slice(1))}. <a href="#dia" data-ir="${sel}">Ver el día completo</a></p>${porHora(sel)}</section>
<section><h3>Horas extra por sector</h3><table class="xs num"><thead><tr><th class="name">Sector</th><th></th><th><i class="a50"></i>Al 50%</th><th><i class="a100"></i>Al 100%</th></tr></thead><tbody>${X.map(x=>`<tr><td class="name">${esc(x.n)}</td><td><span class="xb">${x.a?`<i class="a50" style="width:${x.a/mx*100}%"></i>`:''}${x.b?`<i class="a100" style="width:${x.b/mx*100}%"></i>`:''}</span></td><td>${dur(x.a)}</td><td>${dur(x.b)}</td></tr>`).join('')}</tbody><tfoot><tr><td class="name" colspan="2">Total</td><td>${dur(h50)}</td><td>${dur(h100)}</td></tr>${A?`<tr class="an"><td class="name" colspan="2">Mismos días del período anterior</td><td>${dur(A.a)}</td><td>${dur(A.b)}</td></tr>`:''}</tfoot></table></section></div>`)}

const CLAVE='<p class="clave"><span><i class="k1"></i>Horario</span><span><i class="k2"></i>Trabajó</span><span><i class="k3"></i>Extra al 50%</span><span><i class="k4"></i>Extra al 100%</span><span><i class="pf"></i>Falta la marca</span></p>';
function vDia(){
  if(S.quien&&D.personas.has(S.quien)){const p=D.personas.get(S.quien);armada='';let h='';const t=totales(p);
    for(let n=S.per.b;n>=S.per.a;n--){const r=dia(p.id,n);if(r.est!=='nada')h+=fila(r,p,1)}
    main.innerHTML=`<div class="barra"><h2>${esc(p.nombre)}</h2><button data-a="volver">Volver a todos</button></div><p class="num">ID ${esc(p.id)}, ${esc(p.sector||'sin sector')}. ${t.dias} días trabajados, ${dur(t.h50)} al 50% y ${dur(t.h100)} al 100% en el período.</p><div class="dtj" id="tjd"></div>${cab('Día')}<ul class="lista">${h}</ul>${CLAVE}`;redibujar($('tjd'),tarjeta([{n:'Sus días',ps:[p]}],null,true,''));return}
  marco('dia',`<div class="barra"><h2 id="tit"></h2><button data-a="ant" aria-label="Día anterior">‹</button><input type="date" id="fecha" aria-label="Día"><button data-a="sig" aria-label="Día siguiente">›</button>${buscador()}</div><div class="herr"><button data-a="citar">Citar personas</button><button data-a="corte">Hubo un corte de luz</button><span class="mute" id="nci"></span></div><div class="dtj" id="tjd"></div><div class="figs" id="figs"></div>${cab('Persona')}<ul class="lista" id="lis"></ul>${CLAVE}`);
  redibujar($('tjd'),tarjeta([{n:S.sector||(S.q?'Búsqueda':'Todos'),ps:visibles()}],S.dia,true,''));
  $('tit').textContent=fl(S.dia);{const k=Object.keys(D.citas.get(iso(S.dia))||{}).length;$('nci').textContent=k?pl(k,'persona citada','personas citadas'):''}main.querySelectorAll('.herr button').forEach(b=>b.disabled=!escribe);if(document.activeElement!==$('fecha'))$('fecha').value=iso(S.dia);
  const vs=visibles().map(p=>[dia(p.id,S.dia),p]);
  const F={fich:r=>r.in!=null||r.out!=null,tarde:r=>r.tarde>0,falta:r=>r.est==='sinsalida'||r.est==='sinentrada',aus:r=>r.est==='ausente'};
  const c=k=>vs.filter(x=>F[k](x[0])).length,b=(k,t,bad)=>`<button data-f="${k}" aria-pressed="${S.filtro===k}"><b class="num ${bad&&c(k)?'bad':''}">${c(k)}</b>${t}</button>`;
  $('figs').innerHTML=b('fich',c('fich')===1?'fichó':'ficharon')+b('tarde',c('tarde')===1?'llegó tarde':'llegaron tarde')+b('falta','con una marca sin par',1)+b('aus',c('aus')===1?'ausente':'ausentes',1);
  const l=(S.filtro?vs.filter(x=>F[S.filtro](x[0])):vs);
  $('lis').innerHTML=l.slice(0,S.lim).map(x=>fila(x[0],x[1])).join('')+mas(l.length,'li')||'<li class="mute" style="padding:20px 4px">Nadie coincide con este filtro.</li>';
}
const TIPOS={id:'IDs sin cargar',sinsalida:'Falta la salida',sinentrada:'Falta la entrada',ausente:'Ausentes',antes:'Salió antes',comp:'Falta el comprobante',otroturno:'Hizo otro turno',temprano:'Entró antes',largo:'Más de 14 h',impar:'Marcas impares',conflicto:'Licencia con marcas'};
// Turno conocido más parecido a lo que marcó; si ninguno se parece, lo redondea a media hora
function proximo(i,o){let b=null,d=1e9;for(const p of activos())if(p.in&&p.out){const x=Math.abs(t2m(p.in)-i%1440)+Math.abs(t2m(p.out)-o%1440);if(x<d){d=x;b=[p.in,p.out]}}const m=v=>m2t(Math.round(v/30)*30);return d<=90?b:[m(i),m(o)]}
const seg2=(cs,ne)=>`<div class="seg" role="tablist"><button role="tab" data-seg="0" aria-selected="${!S.ext}">Casos (${cs})</button><button role="tab" data-seg="1" aria-selected="${S.ext}">Autorizar extras (${ne})</button></div>`;
function pendExtras(){const o=[];for(const p of activos()){if(S.sector&&p.sector!==S.sector)continue;const ds=[];let m=0;for(let n=S.per.a;n<=S.per.b;n++){const r=dia(p.id,n);if(r.au==='pend'){ds.push(r);m+=r.tot}}if(ds.length)o.push({p,ds,m})}return o.sort((a,b)=>b.m-a.m)}
const jefe=s=>D.cfg.jefes[s]||'';
function vExtras(cs){const l=pendExtras(),tot=l.reduce((a,x)=>a+x.m,0),dis=escribe?'':' disabled';
  main.innerHTML=`<div class="barra"><h2>${l.length?dur(tot)+' extras sin autorizar':'No hay extras sin autorizar'}</h2><select id="sector" aria-label="Sector">${opSect()}</select></div>${seg2(cs.length,l.length)}
<p class="nota">No suman hasta que el jefe del sector las autorice.${S.sector&&jefe(S.sector)?' En '+esc(S.sector)+' autoriza '+esc(jefe(S.sector))+'.':''}</p>${l.length>1?`<p><button class="pri" data-a="autTodas"${dis}>Autorizar ${S.sector?'todo '+esc(S.sector):'todas'} (${l.length} personas, ${dur(tot)})</button></p>`:''}
<ul class="lista num">${l.slice(0,S.lim).map(x=>`<li class="caso ext"><span><b>${esc(x.p.nombre)}</b><span class="mute">${esc(x.p.sector||'Sin sector')}</span></span><span class="xd">${x.ds.map(r=>`<button data-ed="${esc(x.p.id)}" data-n="${r.D}" title="De ${m2t(r.in)} a ${m2t(r.out)}">${DS[dow(r.D)]} ${fc(r.D)}, <b>${dur(r.tot)}</b></button>`).join('')}</span><span class="acc"><b class="th">${dur(x.m)}</b><button class="pri" data-a="aut" data-id="${esc(x.p.id)}"${dis}>Autorizar</button><button data-a="noaut" data-id="${esc(x.p.id)}"${dis}>Rechazar</button></span></li>`).join('')}${mas(l.length,'li')}</ul>`}
// Un documento por día, para que dos jefes puedan autorizar a la vez sin pisarse
async function autorizar(l,no){const por={};for(const x of l)for(const r of x.ds)(por[iso(r.D)]??={})[x.p.id]={m:r.tot,at:new Date().toISOString(),by:yo||'',jefe:jefe(x.p.sector),no:!!no};
  let i=0,t=Object.keys(por);for(const f of t){if(t.length>3)toast('Guardando '+(++i)+' de '+t.length);await guardar(D.ex.has(f)?'upd':'set','extras/'+f,{a:por[f]})}toast(no?'Extras rechazadas.':'Extras autorizadas.')}
function vRevisar(cs){armada='';if(S.sector&&![...activos()].some(p=>p.sector===S.sector))S.sector='';
  if(S.ext)return vExtras(cs);const ne=pendExtras().length;if(S.sector)cs=cs.filter(c=>c.p?.sector===S.sector);
  const cu=k=>cs.filter(c=>c.t===k).length;if(S.tipo&&!cu(S.tipo))S.tipo='';
  const l=cs.filter(c=>!S.tipo||c.t===S.tipo),dis=escribe?'':' disabled';
  main.innerHTML=`<div class="barra"><h2>${cs.length?(cs.length===1?'Queda 1 caso':'Quedan '+cs.length+' casos')+' para revisar':'No quedan casos para revisar'}</h2><select id="sector" aria-label="Sector">${opSect()}</select></div>${seg2(cs.length,ne)}`+(cs.length?`<div class="chips"><button data-t="" aria-pressed="${!S.tipo}">Todos</button>${Object.keys(TIPOS).filter(cu).map(k=>`<button data-t="${k}" aria-pressed="${S.tipo===k}">${TIPOS[k]} (${cu(k)})</button>`).join('')}</div>`:'<p>El período está listo para descargar en <a href="#resumen">Resumen del período</a>.</p>')+'<ul class="lista num">'+l.slice(0,S.lim).map(c=>{
    if(c.t==='id')return`<li class="caso"><span>${fc(c.n)}</span><span><b>ID ${esc(c.id)}${D.nom[c.id]?', '+esc(D.nom[c.id]):''}</b>Fichó ${c.ds.length===1?'1 día':c.ds.length+' días'} y no está en la lista de personas.</span><span class="acc"><button class="pri" data-a="nueva" data-id="${esc(c.id)}"${dis}>Cargar persona</button></span></li>`;
    const r=c.r,s=r.s;let t='',a='';
    if(c.t==='sinsalida'){t=`Entró ${m2t(r.in)} y no marcó la salida.`;if(s)a=`<button class="pri" data-a="poner" data-id="${esc(c.id)}" data-n="${c.n}" data-in="${m2t(r.in)}" data-out="${m2t(s.e)}"${dis}>Poner salida ${m2t(s.e)}</button>`}
    if(c.t==='sinentrada'){t=`Salió ${m2t(r.out)} y no marcó la entrada.`;if(s)a=`<button class="pri" data-a="poner" data-id="${esc(c.id)}" data-n="${c.n}" data-in="${m2t(s.s)}" data-out="${m2t(r.out)}"${dis}>Poner entrada ${m2t(s.s)}</button>`}
    if(c.t==='ausente'){t='No tiene ninguna marca ese día.';a=`<select data-mot="${esc(c.id)}" data-n="${c.n}" aria-label="Motivo de la ausencia"${dis}><option value="">Elegir motivo</option>${Object.entries(LIC).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select>`;if(r.cita)t='Estaba citado y no tiene marcas.'}
    if(c.t==='comp'){t=`${esc(LIC[r.aj.tipo]||'Licencia')}: todavía no trajo el comprobante.`;a=`<button class="pri" data-a="compSi" data-id="${esc(c.id)}" data-n="${c.n}"${dis}>Lo trajo</button><button data-a="compNo" data-id="${esc(c.id)}" data-n="${c.n}"${dis}>No justificó</button>`}
    const bt=(x,tx,cl)=>`<button class="${cl||''}" data-a="poner" data-id="${esc(c.id)}" data-n="${c.n}" data-in="${m2t(r.in)}" data-out="${m2t(r.out)}" ${x}${dis}>${tx}</button>`;
    if(c.t==='largo'){t=`De ${m2t(r.in)} a ${m2t(r.out)} son ${dur(r.h)}. Puede faltar una marca en el medio.`;a=bt('data-msg="Jornada confirmada."','Está bien')}
    if(c.t==='impar'){t=`Tiene ${r.ms.length} marcas: ${r.ms.map(m2t).join(', ')}. Falta una de la pausa.`;a=bt('data-msg="Jornada confirmada."','Contar sin pausa')}
    if(c.t==='temprano'){t=`Entró ${m2t(r.in)}, ${dur(r.previa)} antes de su horario.${jefe(c.p.sector)?' Autoriza '+esc(jefe(c.p.sector))+'.':''}`;a=bt('data-temp="1" data-msg="Autorizado como extra."','Autorizar extra','pri')+bt('data-temp="0" data-msg="No se cuenta como extra."','No contar')}
    if(c.t==='antes'){t=`Salió ${m2t(r.out)}, ${dur(r.antes)} antes de su horario.${jefe(c.p.sector)?' Autoriza '+esc(jefe(c.p.sector))+'.':''}`;a=bt('data-desc="0" data-msg="Salida autorizada, sin descuento."','Autorizada','pri')+bt('data-desc="1" data-msg="Salida con descuento."','Se descuenta')}
    if(c.t==='otroturno'){const k=proximo(r.in,r.out);t=`Trabajó de ${m2t(r.in)} a ${m2t(r.out)} y su horario es ${m2t(s.s)} a ${m2t(s.e)}.`;a=bt(`data-tin="${k[0]}" data-tout="${k[1]}" data-msg="Turno del día cambiado."`,`Hizo el turno ${k[0]} a ${k[1]}`,'pri')}
    if(c.t==='conflicto')t=`Tiene cargado ${esc(LIC[r.aj.tipo]||'licencia')} pero fichó ${r.ms.map(m2t).join(', ')}.`;
    if(c.t==='conflicto'&&r.ms.length>1)a=`<button class="pri" data-a="poner" data-id="${esc(c.id)}" data-n="${c.n}" data-in="${m2t(r.ms[0])}" data-out="${m2t(r.ms[r.ms.length-1])}" data-msg="Cuenta como día trabajado."${dis}>Sí trabajó</button>`;
    return`<li class="caso"><span>${DS[dow(c.n)]} ${fc(c.n)}</span><span><b>${esc(c.p.nombre)}</b>${t}</span><span class="acc">${a}<button data-ed="${esc(c.id)}" data-n="${c.n}">Corregir</button></span></li>`}).join('')+mas(l.length,'li')+'</ul>'}

function vResumen(){
  marco('resumen',`<div class="barra"><h2>Resumen del período</h2>${buscador()}<button data-a="excel" id="btnX">Descargar resumen</button><button class="pri" data-a="impX">Completar el Excel de RRHH</button></div><p id="rp"></p><div class="scroll"><table id="rt" class="num"></table></div><div id="rm"></div><p class="nota">El Excel trae el resumen con las mismas cuatro columnas que usan hoy, el detalle día por día (ID, nombre, día trabajado, entrada, salida y horas) y, hasta 60 personas, una hoja por cada una.</p>`);
  const ps=visibles().map(p=>[p,totales(p)]),T={};for(const[,t]of ps)for(const k in t)T[k]=(T[k]||0)+t[k];
  $('rp').innerHTML=T.pend?`<span class="bad">${T.pend} días sin resolver.</span> Las horas dudosas no están sumadas. <a href="#revisar">Revisarlos</a>`:'Todos los días están resueltos.';
  $('btnX').hidden=!bajar;main.querySelector('[data-a=impX]').hidden=!bajar;
  $('rt').innerHTML=`<thead><tr><th class="name">Persona</th><th>Días</th><th>Normales</th><th>Al 50%</th><th>Al 100%</th><th>Viáticos y comidas</th><th>Extras sin autorizar</th><th>Tardanzas</th><th>Faltas injustif.</th><th>Justificadas</th><th>Días a descontar</th><th>Sin resolver</th></tr></thead><tbody>${ps.slice(0,S.lim).map(([p,t])=>`<tr><td class="name"><button data-ver="${esc(p.id)}">${esc(p.nombre)}</button></td><td>${t.dias}</td><td>${dur(t.nor)}</td><td><b>${dur(t.h50)}</b></td><td><b>${dur(t.h100)}</b></td><td>${t.vyc}</td><td>${dur(t.sin)}</td><td>${t.tn?t.tn+' ('+dur(t.tm)+')':'0'}</td><td>${t.aus}</td><td>${t.just}</td><td>${t.desc}</td><td class="${t.pend?'bad':''}">${t.pend}</td></tr>`).join('')}</tbody><tfoot><tr><td class="name">Total</td><td>${T.dias||0}</td><td>${dur(T.nor||0)}</td><td>${dur(T.h50||0)}</td><td>${dur(T.h100||0)}</td><td>${T.vyc||0}</td><td>${dur(T.sin||0)}</td><td>${T.tn||0}</td><td>${T.aus||0}</td><td>${T.just||0}</td><td>${T.desc||0}</td><td>${T.pend||0}</td></tr></tfoot>`;$('rm').innerHTML=mas(ps.length);
}
const txDias=p=>{const d=p.dias||'0111110';return d==='0111110'?'Lunes a viernes':d==='0111111'?'Lunes a sábado':d==='1111111'?'Todos los días':[1,2,3,4,5,6,0].filter(i=>d[i]==='1').map(i=>DS[i]).join(', ')};
function vPersonas(){
  marco('personas',`<div class="barra"><h2>Personas</h2>${buscador()}<button data-a="secs">Asignar sector</button><button data-a="ids">Cambiar IDs</button><button class="pri" data-a="nueva">Agregar persona</button></div><p id="ps"></p><div class="scroll"><table id="pt" class="num"></table></div><div id="pm"></div><p class="nota">Acá aparece quien ya fichó. La lista completa de IDs y nombres está en <a href="#matriz">Matriz</a>.</p>`);
  const q=Motor.sin(S.q),l=[...D.personas.values()].filter(p=>(!S.sector||p.sector===S.sector)&&(!q||Motor.sin(p.nombre).includes(q)||p.id.startsWith(q))).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
  {const T=[...D.personas.values()];$('pt').className='num'+(T.some(p=>p.sector)?'':' o3')+(T.some(p=>p.sin)||Object.values(D.cfg.citacion).some(Boolean)?'':' o6')+(T.some(p=>p.conv)?'':' o7')}
  $('pt').innerHTML=`<thead><tr><th class="name">Persona</th><th class="s">ID (legajo)</th><th class="s">Sector</th><th class="s">Horario</th><th class="s">Días</th><th class="s">Sábado</th><th class="s">Conv.</th></tr></thead><tbody>${l.slice(0,S.lim).map(p=>`<tr><td class="name"><button data-per="${esc(p.id)}">${esc(p.nombre)}</button>${p.activo===false?' <span class="mute">(baja)</span>':''}</td><td class="s">${esc(p.id)}</td><td class="s">${esc(p.sector)}</td><td class="s">${p.in&&p.out?esc(p.in)+' a '+esc(p.out)+(p.sug?' <span class="mute">sugerido</span>':''):'<span class="bad">Falta</span>'}</td><td class="s">${txDias(p)}</td><td class="s">${(p.dias||'')[6]==='1'&&p.sin&&p.sout?esc(p.sin)+' a '+esc(p.sout):D.cfg.citacion[p.sector]?'Citación':'–'}</td><td class="s">${esc(p.conv||'')}</td></tr>`).join('')||'<tr><td class="name" colspan="7">No hay personas cargadas.</td></tr>'}</tbody>`;main.querySelectorAll('[data-a=impP],[data-a=secs],[data-a=ids],.pri').forEach(b=>b.disabled=!escribe);$('pm').innerHTML=mas(l.length);const sg=[...D.personas.values()].filter(p=>p.sug).length;$('ps').innerHTML=sg?`${sg===1?'1 horario se calculó solo':sg+' horarios se calcularon solos'}, según lo que cada uno viene fichando. <button data-a="confSug"${escribe?'':' disabled'}>Están bien</button>`:''}
function vReglas(){
  const c=D.cfg,n=(k,t,s,x='')=>`<label class="reg" for="r_${k}"><span>${t}<small>${s}</small></span><input id="r_${k}" data-r="${k}" ${x||'type="number" min="0" max="120"'} value="${esc(c[k])}"></label>`,ck=(k,t,s)=>`<label class="reg" for="r_${k}"><span>${t}<small>${s}</small></span><input type="checkbox" id="r_${k}" data-r="${k}"${c[k]?' checked':''}></label>`;
  const h=`<div class="barra"><h2>Reglas</h2></div><div class="dos"><section><h3>Cómo se cuentan las horas</h3>
${n('tolerancia','Tolerancia de llegada (minutos)','Hasta este margen no cuenta como tarde.')}
${n('repetidas','Marcas repetidas (minutos)','Si alguien marca dos veces seguidas dentro de este margen, vale la primera.')}
${n('bloque','Redondeo de extras (minutos)','Las extras se cuentan en bloques completos, hacia abajo.')}
${n('sabado','Sábado al 100% desde','Antes de esa hora, las extras del sábado van al 50%.','type="time"')}
${n('vyc','Horas mínimas para viático y comida','Se suma 1 por día trabajado que llegue a este mínimo.','type="number" min="0" max="24"')}
${n('corte','Día de cierre del período','Con 25, el período va del 26 al 25.','type="number" min="1" max="31"')}
${ck('temprano','Contar como extra lo que entra antes','Apagado: si entra 04:40 y su horario es 05:00, cuenta desde las 05:00.')}
${ck('autoriza','Las extras necesitan autorización','Prendido: no suman hasta que el jefe del sector las autorice.')}
${ck('citaExtra','Contar la citación del sábado como extra','Apagado: las horas dentro de la citación son normales.')}
${ck('pausas','Descontar el almuerzo cuando marca salida y regreso','Hace falta que haya cuatro marcas en el día.')}</section>
<section><h3>Sectores</h3><p class="nota">Quién autoriza en cada uno, y si el sábado trabajan solo los citados.</p>${[...new Set([...D.personas.values()].map(p=>p.sector).filter(Boolean))].sort().map((s,i)=>`<div class="sec"><label for="j${i}">${esc(s)}</label><input id="j${i}" data-jefe="${esc(s)}" placeholder="Jefe que autoriza" value="${esc(c.jefes[s]||'')}"><label class="ck"><input type="checkbox" data-cit="${esc(s)}"${c.citacion[s]?' checked':''}>Sábado por citación</label></div>`).join('')||'<p class="nota">Todavía no hay sectores cargados.</p>'}
<div id="usu"></div>
<h3 style="margin-top:36px">Feriados</h3><p class="nota">Lo trabajado en feriado va al 100%.</p><div id="fers">${Object.keys(c.feriados).sort().map(f=>`<div class="fer"><span class="num">${fc(dn(f))}/${f.slice(0,4)}, ${esc(c.feriados[f])}</span><button data-qf="${esc(f)}" aria-label="Quitar ${esc(c.feriados[f])}">Quitar</button></div>`).join('')}</div>
<div class="par" style="margin-top:12px"><input type="date" id="ff" aria-label="Fecha del feriado"><input id="fn" placeholder="Nombre" aria-label="Nombre del feriado"></div><button data-a="addF" style="margin-top:8px">Agregar feriado</button>
<h3 class="solosis" style="margin-top:36px">Empezar con datos reales</h3><p class="nota solosis">Borra personas, fichadas y correcciones para todos los que usan el sistema. Las reglas quedan.</p><button data-a="vaciar" class="solosis">Vaciar el sistema</button></section></div>`;
  const a=document.activeElement;if(armada==='reglas'&&main.contains(a)&&a.matches('input'))return;main.innerHTML=h;armada='reglas';
  if(!escribe)main.querySelectorAll('input,button').forEach(e=>e.disabled=true);usuarios()}

/* Diálogos */
function abrir(tit,sub,cuerpo,pie){dlg.innerHTML=`<form method="dialog"><div class="dh"><h2>${tit}</h2>${sub?`<p>${sub}</p>`:''}</div><div class="db">${cuerpo}</div><div class="df">${pie}</div></form>`;if(!dlg.open)dlg.showModal()}
const cerrar=()=>{form=null;dlg.close()};
dlg.addEventListener('close',()=>{form=null;vestir(G)});
function dCorregir(id,n,v){
  const p=D.personas.get(id);if(!p)return;const r=dia(id,n),a=r.aj,tip=v?.c_tipo||(a?a.tipo:r.est==='ausente'?'medica':'horas');form={k:'corr',id,n};
  abrir(esc(p.nombre),`${fl(n)}${r.s?`, horario ${m2t(r.s.s)} a ${m2t(r.s.e)}`:', no le toca trabajar'}`,
  `${r.tot?`<p>Extra: <b class="num">${dur(r.tot)}</b>, ${{si:'autorizada',no:'rechazada',pend:'sin autorizar'}[r.au]||'no suma todavía'}. ${escribe&&r.au&&D.cfg.autoriza?`${r.au!=='si'?`<button type="button" data-a="aut1">Autorizar</button> `:''}${r.au!=='no'?`<button type="button" data-a="noaut1">Rechazar</button>`:''}`:''}</p>`:''}<p>${r.ms.length?'El fichero registró: <b class="num">'+r.ms.map(m2t).join(', ')+'</b>':'El fichero no registró marcas ese día.'}</p>
<label>Qué pasó<select id="c_tipo"><option value="horas">Trabajó: corregir entrada y salida</option>${Object.entries(MOT).map(([k,m])=>`<option value="${k}"${tip===k?' selected':''}>${m.t}</option>`).join('')}</select></label>
<div id="c_au" class="aus"${tip==='horas'?' hidden':''}><label class="ck" for="c_just"><input type="checkbox" id="c_just"${(v?v.c_just:a&&a.tipo!=='horas'?a.just:(MOT[tip]||{}).j)?' checked':''}>Está justificada</label><label class="ck" for="c_desc"><input type="checkbox" id="c_desc"${(v?v.c_desc:a&&a.tipo!=='horas'?a.desc:(MOT[tip]||{}).d)?' checked':''}>Se descuenta el día</label>
<label>Comprobante<select id="c_comp">${[['','No hace falta'],['pend','Falta que lo traiga'],['si','Lo presentó']].map(([k,t])=>`<option value="${k}"${(v?.c_comp??(a&&a.tipo!=='horas'?a.comp||'':(MOT[tip]||{}).c?'pend':''))===k?' selected':''}>${t}</option>`).join('')}</select></label>${!a?`<label>Hasta el día (si son varios)<input type="date" id="c_hasta" min="${iso(n)}" value="${v?.c_hasta??iso(n)}"></label>`:''}</div>
<div class="par" id="c_hs"${tip==='horas'?'':' hidden'}><label>Entrada<input type="time" id="c_in" value="${v?.c_in??(r.in!=null?m2t(r.in):r.s?m2t(r.s.s):'')}"></label><label>Salida<input type="time" id="c_out" value="${v?.c_out??(r.out!=null?m2t(r.out):r.s?m2t(r.s.e):'')}"></label></div>
<div id="c_ex"${tip==='horas'?'':' hidden'}><p class="nota">Turno de ese día, si hizo uno distinto al suyo</p><div class="par"><label>Desde<input type="time" id="c_tin" value="${v?.c_tin??(r.s?m2t(r.s.s):'')}"></label><label>Hasta<input type="time" id="c_tout" value="${v?.c_tout??(r.s?m2t(r.s.e):'')}"></label></div>
<label class="ck" for="c_temp" style="margin-top:12px"><input type="checkbox" id="c_temp"${(v?v.c_temp:a?.temp??D.cfg.temprano)?' checked':''}>Autorizar como extra lo trabajado antes del horario</label></div>
<label>Autorizó<input id="c_jefe" list="jfs" value="${esc(v?.c_jefe??a?.jefe??jefe(p.sector))}"><datalist id="jfs">${[...new Set(Object.values(D.cfg.jefes).filter(Boolean))].map(x=>`<option value="${esc(x)}">`).join('')}</datalist></label>
<label>Motivo o detalle<input id="c_nota" maxlength="200" placeholder="Por ejemplo: avisó su supervisor" value="${esc(v?.c_nota??a?.nota??'')}"></label>
${a?.vac?`<p class="nota" id="c_quien">Está de vacaciones del ${fa4(D.vv[a.vac].a)} al ${fa4(D.vv[a.vac].b)}. Lo que guardes acá vale solo para este día.</p>`:a?`<p class="nota" id="c_quien">Corregido el ${esc(new Date(a.at).toLocaleString('es-AR',{dateStyle:'short',timeStyle:'short'}))}${a.by&&gente[a.by]?' por '+esc(gente[a.by]):''}.</p>`:''}<p class="bad" id="c_err" hidden></p>`,
  `${a?'<button type="button" class="iz" data-a="quitarAj">Volver a lo que marcó</button>':''}<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="guardarAj"${escribe?'':' disabled'}>Guardar</button>`)}
function dPersona(id,v){
  const e=D.personas.get(id),sg=!e&&id?Motor.sugerir(id,D.dias):{in:'',out:'',dias:'0111110'},p=e||{id:id||'',nombre:D.nom[id]||'',sector:'',in:sg.in,out:sg.out,dias:sg.dias,sin:sg.sin||'',sout:sg.sout||''},g=(k,d)=>esc(v?v['p_'+k]??d:d);form={k:'per',id:id||''};
  abrir(e?'Editar persona':'Agregar persona',!e&&sg.in?'Ya tiene fichadas cargadas con este ID.':'',
  `<div class="par idn"><label>ID (legajo)<input id="p_id" inputmode="numeric" value="${g('id',p.id)}"${e?' readonly':''}></label><label>Apellido y nombre<input id="p_nombre" value="${g('nombre',p.nombre)}"></label></div>
<p class="nota">${e?((e.ant||[]).length?'Antes tuvo el ID '+esc([...new Set(e.ant.map(x=>x.id))].join(', '))+'. ':'')+`<button type="button" class="ed" data-a="ids" data-q="${esc(e.nombre)}" style="padding:0;min-height:0">Cambiar el ID</button> <button type="button" class="ed" data-a="vacN" data-id="${esc(e.id)}" style="padding:0;min-height:0;margin-left:18px">Cargar vacaciones</button>`:'Con el ID y el nombre alcanza. Sus fichadas se le asignan solas.'}</p><details${v?' open':''}><summary>Horario, sector y otros datos (opcional)</summary><div class="masd"><label>Sector<input id="p_sector" list="secs" value="${g('sector',p.sector||'')}"><datalist id="secs">${[...new Set(activos().map(x=>x.sector))].map(s=>`<option value="${esc(s)}">`).join('')}</datalist></label>
<div class="par"><label>Entrada<input type="time" id="p_in" value="${g('in',p.in||'')}"></label><label>Salida<input type="time" id="p_out" value="${g('out',p.out||'')}"></label></div>
<p class="nota">Si la salida es menor que la entrada, se toma como turno noche.</p>
${e?`<label>Si cambiás el horario, rige desde<input type="date" id="p_rige" value="${g('rige',iso(S.per.b+1))}"></label>`:''}
<div class="dias" role="group" aria-label="Días que trabaja">${[1,2,3,4,5,6,0].map(i=>`<label for="p_d${i}">${DS[i]}<input type="checkbox" id="p_d${i}"${(v?v['p_d'+i]:(p.dias||'0111110')[i]==='1')?' checked':''}></label>`).join('')}</div>
<div class="par"><label>Sábado, entrada<input type="time" id="p_sin" value="${g('sin',p.sin||'')}"></label><label>Sábado, salida<input type="time" id="p_sout" value="${g('sout',p.sout||'')}"></label></div>
<p class="nota" id="p_sem"></p><label class="ck" for="p_activo"><input type="checkbox" id="p_activo"${(v?v.p_activo:p.activo!==false)?' checked':''}>Trabaja actualmente</label><div class="par"><label>Convenio<input id="p_conv" value="${g('conv',p.conv||'')}" placeholder="Como en la Matriz"></label></div></div></details><p class="bad" id="c_err" hidden></p>`,
  `<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="guardarP"${escribe?'':' disabled'}>Guardar</button>`);semana()}
function semana(){if(!$('p_sem'))return;const v=k=>t2m($('p_'+k).value),a=v('in'),b=v('out');if(a==null||b==null)return $('p_sem').textContent='';const l=(x,y)=>(y-x+1440)%1440;let t=0;for(let i=0;i<7;i++)if($('p_d'+i).checked)t+=i===6&&v('sin')!=null&&v('sout')!=null?l(v('sin'),v('sout')):l(a,b);
  $('p_sem').innerHTML=`Suma ${dur(t)} por semana.`+(t>2880?' <span class="bad">Pasa las 48 horas legales: revisalo.</span>':'')}
dlg.addEventListener('input',semana);
const err=t=>{const e=$('c_err');e.textContent=t;e.hidden=false};
async function guardarAj(id,n,o){const k=id+'_'+iso(n);await guardar('set','ajustes/'+k,{id,fecha:iso(n),nota:'',vistas:dia(id,n).ms.length,...o,hist:[...((D.aj.get(k)||{}).hist||[]),...(D.aj.has(k)&&!D.aj.get(k).vac?[(({hist,...x})=>x)(D.aj.get(k))]:[])].slice(-20),at:new Date().toISOString(),by:yo||''})}

/* Lectura de archivos */
const lib=(src,g)=>window[g]?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('No se pudo cargar el lector de Excel. Revisá la conexión.'));document.head.append(s)});
async function rowsDe(f){
  const buf=await f.arrayBuffer(),u=new Uint8Array(buf);
  if((u[0]===0x50&&u[1]===0x4b)||(u[0]===0xd0&&u[1]===0xcf)){
    await lib('libs/xlsx/0.18.5/xlsx.full.min.js','XLSX');
    const wb=XLSX.read(buf,{cellNF:true}),libro=[];
    for(const nm of wb.SheetNames){const ws=wb.Sheets[nm],out=[];if(!ws['!ref'])continue;libro.push(out);const R=XLSX.utils.decode_range(ws['!ref']);
      for(let r=R.s.r;r<=R.e.r;r++){const x=[];for(let c=R.s.c;c<=R.e.c;c++){const q=ws[XLSX.utils.encode_cell({r,c})];let t='';
        if(q&&q.t==='n'&&q.z&&XLSX.SSF.is_date(q.z)){const d=XLSX.SSF.parse_date_code(q.v+1e-7),h=pad(d.H)+':'+pad(d.M)+':'+pad(Math.floor(d.S));t=q.v<1?h:d.y+'-'+pad(d.m)+'-'+pad(d.d)+(q.v%1||/h/i.test(q.z)?' '+h:'')}else if(q)t=String(q.v??'').trim();x.push(t)}
        if(x.some(Boolean))out.push(x)}}
    return libro}
  let t;if(u[0]===0xff&&u[1]===0xfe)t=new TextDecoder('utf-16le').decode(buf);else if(u[0]===0xfe&&u[1]===0xff)t=new TextDecoder('utf-16be').decode(buf);else try{t=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{t=new TextDecoder('windows-1252').decode(buf)}
  return[Motor.filas(t)]}
let pend=null;
// ¿Alguien conocido viene con otro número? Se lo busca por el nombre.
function cambiosId(L){const fe={},pr={},clv=s=>tok(s).sort().join(' ');for(const m of L.marcas){const x=fe[m.id]??=[m.d,m.d];if(m.d<x[0])x[0]=m.d;if(m.d>x[1])x[1]=m.d}
  for(const[f,o]of D.dias){const d=dn(f);for(const id in o)if(!(pr[id]<=d))pr[id]=d}
  const P=[...D.personas.values()],o=[];
  for(const a in L.nombres){const n=L.nombres[a],due=D.personas.get(a);if(!fe[a]||due&&igualN(due.nombre,n)||(D.an[a]||[]).some(x=>igualN(D.personas.get(x.to)?.nombre||'',n)))continue;
    let c=P.filter(p=>clv(p.nombre)===clv(n)),ex=c.length===1;if(!c.length)c=P.filter(p=>igualN(p.nombre,n)&&tok(p.nombre).length>1&&tok(n).length>1);if(c.length!==1)continue;if(D.nom[a]&&D.nom[c[0].id]||D.md[tok(n).sort().join('_')])continue; // la matriz tiene los dos: se resuelve ahí
    const p=c[0],viejo=fe[a][1]<pr[p.id],otro=!viejo&&fe[p.id]&&fe[p.id][1]>fe[a][0]&&Object.keys(L.varios[p.id]||{}).some(x=>igualN(x,p.nombre));
    o.push({p,a,d:fe[a][0],h:fe[a][1],viejo,seg:ex&&!otro,mot:otro?'Usó los dos números en los mismos días':ex?'':'En la bajada figura como '+Motor.lindo(n)})}
  for(const x of o)if(o.filter(y=>y.p===x.p).length>1){x.seg=false;x.mot=x.mot||'Aparece con más de un número nuevo'}
  return o.sort((x,y)=>x.p.nombre.localeCompare(y.p.nombre,'es'))}
function dCambio(cs,f,ej){form={k:'cam',cs,f,ej};const n=cs.filter(x=>x.seg).length;
  abrir(cs.length===1?'1 persona viene con otro número':cs.length+' personas vienen con otro número',esc(f.name),`<p>Las reconocí por el nombre. Se cambia <b>solo el número</b>: conservan sus horas, sus correcciones y todos sus datos.</p><div class="cits nus">${cs.map((x,i)=>`<label class="ck"><input type="checkbox" value="${i}"${x.seg?' checked':''}><span>${esc(x.p.nombre)}${x.mot?`<small>${esc(x.mot)}</small>`:''}</span><b class="num">${x.viejo?`${esc(x.a)}, número anterior`:`${esc(x.p.id)} → ${esc(x.a)}`}</b></label>`).join('')}</div>${n<cs.length?'<p class="nota">Los que quedaron sin tildar son dudosos: marcalos solo si estás segura de que es la misma persona.</p>':''}<p id="prog" class="nota" hidden></p>`,'<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="camOk">Cambiar y seguir</button>')}
// l: [{p:persona, a:número nuevo, d:desde qué día, viejo:es un número anterior}]
async function cambiarIds(l){
  const F=new Map(D.todas),toma=new Map(l.filter(x=>!x.viejo).map(x=>[x.a,x.d])),mov=l.filter(x=>!x.viejo),sale=new Set(mov.map(x=>x.p.id)),SIN='9999-12-31',at=new Date().toISOString(),pone=(p,id)=>[...(p.ant||[]).filter(y=>!(y.id===id&&y.hasta===SIN)),{id,hasta:toma.has(id)?iso(toma.get(id)-1):SIN,at,by:yo||''}];
  for(const a of toma.keys())if(D.ee[a]&&!D.todas.has(a))throw Error('El ID '+a+' es de alguien eliminado. Recuperalo antes, o usá otro número.');
  for(const[a,d]of toma){const o=F.get(a);if(o&&!sale.has(a)){mov.push({p:o,a:a+'-ant',d});sale.add(a)}}
  for(const x of mov)F.delete(x.p.id);
  for(const x of mov)F.set(x.a,{...x.p,id:x.a,ant:pone(x.p,x.p.id)});
  for(const x of l)if(x.viejo){const p=F.get(x.p.id);if(p)F.set(p.id,{...p,ant:[...(p.ant||[]),{id:x.a,hasta:D.todas.has(x.a)?iso(x.h):SIN,at,by:yo||''}]})}
  // un número que ahora usa otra persona deja de apuntar a quien lo tenía antes
  for(const[id,p]of F)if((p.ant||[]).some(y=>toma.has(y.id)&&y.hasta>=iso(toma.get(y.id))))F.set(id,{...p,ant:p.ant.map(y=>toma.has(y.id)&&y.hasta>=iso(toma.get(y.id))?{...y,hasta:iso(toma.get(y.id)-1)}:y)});
  const g={},ind=[];for(const k of D.grupos)g[k]={};for(const[id,p]of F)if(D.indi.has(id)&&!sale.has(id)&&!toma.has(id))ind.push(p);else(g[grupo(id)]??={})[id]=p;
  for(const k in g)await guardar('set','padron/'+k,{p:g[k]});for(const p of ind)if(p!==D.todas.get(p.id))await guardar('set','personas/'+p.id,p);for(const id of sale)if(D.indi.has(id))await guardar('del','personas/'+id);
  {const o={n:{},u:{},e:{},v:{}};for(const[k,w]of Object.entries(D.vv)){const x=mov.find(y=>y.p.id===w.id);if(x)o.v[k]=[x.a,w.a,w.b,w.n].join('|')}for(const x of mov)if(D.ee[x.p.id])o.e[x.p.id]='';for(const x of mov){const w=D.ee[x.p.id];if(w)o.e[x.a]=w.f+'|'+w.n;pasar(o,x.p.id,x.a);if(D.nom[x.p.id]&&!x.a.endsWith('-ant'))o.n[x.a]=x.p.nombre}for(const[a,d]of toma){const w=D.uu[a];if(w&&w.h===SIN){const m=mov.find(x=>x.p.id===w.to);o.u[a]=m&&m.a===a?'':(m?m.a:w.to)+'|'+iso(d-1)}}await guardarMat(o)}
  {const d={};for(const x of mov){const u=D.dudas[x.p.id];if(u){d[x.a]=u;if(!toma.has(x.p.id)&&!d[x.p.id])d[x.p.id]={o:[],r:u.r||[]};else if(toma.has(x.p.id)&&!d[x.p.id])d[x.p.id]={o:[],r:[]}}}if(Object.keys(d).length)await guardar('upd','config/dudas',{d})}
  for(let k=0;k<50&&!(mov.every(x=>D.todas.get(x.a)?.nombre===x.p.nombre)&&[...sale].every(id=>toma.has(id)||!D.todas.has(id)));k++)await new Promise(o=>setTimeout(o,120));recalcular();return mov}
const cerrarViejo=async l=>{const c=l.filter(x=>(D.an[x.id]||[]).some(y=>y.h>=iso(x.d)));if(!c.length)return;const o=[];for(const p of D.todas.values()){let t=false;const ant=(p.ant||[]).map(y=>{const x=c.find(z=>z.id===y.id);if(x&&y.hasta>=iso(x.d)){t=true;return{...y,hasta:iso(x.d-1)}}return y});if(t)o.push({...p,ant})}if(o.length)await guardarPersonas(o)};
/* Cambiar IDs a mano o desde un Excel con Nombre y Legajo */
function dIds(q){form={k:'ids'};const l=[...D.personas.values()].sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
  abrir('Cambiar IDs','Se cambia solo el número. Las horas y los datos quedan igual.',`<div class="par"><label>Buscar<input id="n_q" type="search" placeholder="Nombre o ID" value="${esc(q||'')}"></label><label>Se usan desde el día<input type="date" id="n_d" value="${iso(hoy())}"></label></div><div class="cits nid" id="n_l">${l.map(p=>`<div data-id="${esc(p.id)}" data-b="${esc(Motor.sin(p.nombre+' '+p.id))}"><span>${esc(p.nombre)}<small>Hoy: ${esc(p.id)}</small></span><input inputmode="numeric" placeholder="Nuevo" aria-label="ID nuevo de ${esc(p.nombre)}"></div>`).join('')}</div><p class="bad" id="c_err" hidden></p>`,'<button type="button" class="iz" data-a="idsX">Traer de un Excel</button><button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="idsOk">Guardar</button>');filtrarIds()}
const filtrarIds=()=>{const q=Motor.sin($('n_q').value);dlg.querySelectorAll('.nid>div').forEach(x=>x.hidden=!!q&&!x.dataset.b.includes(q))};
async function idsDeExcel(f){if(!f)return;try{const L=(await rowsDe(f)).flatMap(rs=>Motor.leerPersonas(rs)||[]);if(!L.length)return err('No encontré las columnas Nombre y Legajo (o ID) en ese archivo.');let ok=0;const no=[];
  dlg.querySelectorAll('.nid>div').forEach(x=>{const p=D.personas.get(x.dataset.id),c=L.filter(y=>igualN(y.nombre,p.nombre)),e=c.filter(y=>tok(y.nombre).length===tok(p.nombre).length),z=(e.length?e:c),u=new Set(z.map(y=>y.id));if(u.size===1){x.querySelector('input').value=[...u][0];ok++}else no.push(p.nombre)});
  toast(`Completé ${ok} de ${D.personas.size}. Revisalos y tocá Guardar.`);if(no.length)err('Sin número en el Excel: '+no.slice(0,6).join('; ')+(no.length>6?' y '+(no.length-6)+' más':'')+'.')}catch(e){err(e.message||'No se pudo leer el archivo.')}}
async function cargar(f,ej,visto){
  if(!f)return;if(vista()!=='inicio')location.hash='inicio';if(!escribe)return toast('Tu acceso es de solo lectura.');if(!D.ok.dias||!D.ok.personas)return toast('Todavía se están cargando los datos. Probá en unos segundos.');
  try{
    avance('Leyendo la bajada…',f.name,.05);await new Promise(k=>setTimeout(k,60));
    // Una hoja tipo "Resumen" (entrada y salida ya calculadas) se usa solo si no hay marcas crudas
    const H=await rowsDe(f),esRes=rs=>rs.slice(0,15).some(x=>{const t=x.map(Motor.sin);return t.includes('entrada')&&t.includes('salida')&&t.some(y=>/^horas|dia trab/.test(y))});
    let hs=H.map(rs=>({rs,L:Motor.leer(rs)})).filter(x=>x.L.marcas.length);const cr=hs.filter(x=>!esRes(x.rs));if(cr.length)hs=cr;
    const L={marcas:hs.flatMap(x=>x.L.marcas),nombres:Object.assign({},...hs.map(x=>x.L.nombres)),varios:Object.assign({},...hs.map(x=>x.L.varios)),malas:hs.reduce((a,x)=>a+x.L.malas,0),mdy:hs.some(x=>x.L.mdy)},pn=new Map();
    {const u={};for(const id in L.nombres){const x=reasignado(id,L.nombres[id]);if(x!==null&&!L.varios?.[id]){u[id]=x;D.nom[id]=L.nombres[id]}}if(Object.keys(u).length){await guardarMat({u,n:Object.fromEntries(Object.keys(u).map(k=>[k,L.nombres[k]]))});await esperaMat(()=>Object.keys(u).every(k=>!D.mu[k]))}}
    const fic=new Set();for(const m of L.marcas){const z=D.mu[m.id]||m.id;fic.add(z);if(!L.nombres[z]&&!D.personas.has(z)&&D.nom[z])L.nombres[z]=D.nom[z]}
    for(const rs of H)for(const p of Motor.leerPersonas(rs)||[])if(!D.personas.has(p.id))pn.set(p.id,p);
    for(const id in L.nombres)if(!D.personas.has(id)&&!pn.has(id)&&!(D.an[id]||[]).some(x=>igualN(D.personas.get(x.to)?.nombre||'',L.nombres[id])))pn.set(id,{id,nombre:Motor.lindo(L.nombres[id])});
    for(const[id,p]of[...pn])if(D.ocultos.has(id)&&D.todas.has(id)&&igualN(D.ee[id].n,p.nombre))pn.delete(id);
    if(!L.marcas.length){avance();if(pn.size)return importarP(f);abrir('No encontré fichadas',esc(f.name),'<p>El archivo no tiene renglones con ID, fecha y hora. Fijate que sea la bajada de marcaciones y no la lista de usuarios.</p>','<button type="button" class="pri" data-a="cerrar">Entendido</button>');return}
    {const o={n:{},c:{},t:{}};for(const[id,p]of pn){if(!fic.has(id)){if(!D.mu[id]&&D.nom[id]!==p.nombre)o.n[id]=p.nombre;if(p.conv&&p.conv!==D.mc[id])o.c[id]=p.conv;if(p.tn&&!D.mt[id])o.t[id]='N';pn.delete(id)}else{p.conv||=D.mc[id]||'';p.tn||=!!D.mt[id]}}await guardarMat(o)}
    let a=Infinity,b=-Infinity;for(const m of L.marcas){if(m.d<a)a=m.d;if(m.d>b)b=m.d}
    const lim=Math.min(b,hoy()+1),des=a;
    pend={L,pn,archivo:f.name,a,b,des};contar();
    const P=pend,ids=new Set(L.marcas.map(m=>m.id)),sin=[...ids].filter(i=>!D.todas.has(D.mu[i]||i)&&!D.ee[D.mu[i]||i]&&!pn.has(D.mu[i]||i)),raro=b>hoy()+1||b<hoy()-400||b-a>800;
    if(D.demo&&!ej){avance();return abrir('Tus primeras fichadas reales',esc(f.name),`<p>Encontré <b class="num">${mil(P.nuevas)}</b> fichadas de <b class="num">${ids.size}</b> personas.</p><p>Borro los datos de ejemplo y dejo solamente los tuyos.</p>`,'<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="soloMios">Dejar solo los míos</button>')}
    if(!visto&&!ej){const cs=cambiosId(L);if(cs.length){avance();return dCambio(cs,f,ej)}}
    if(!raro&&b-a<=70){if(P.nuevas||pn.size)return await guardarCarga();await guardar('set','config/carga',{archivo:f.name,nuevas:0,desde:iso(a),hasta:iso(b),at:new Date().toISOString(),by:yo||''});await guardarDudas(dudasDe(L,true));S.rg='t';avance();return toast('Esas fichadas ya estaban guardadas. No se repitió nada.')}
    avance();
    abrir(P.nuevas||pn.size||b-a>70?'Archivo leído':'Este archivo ya estaba cargado',esc(f.name),`<div class="cnt num"><span><b id="k_n"></b>fichadas nuevas</span><span><b id="k_p"></b>personas</span><span><b id="k_d"></b>días</span></div><p id="k_t"></p>
${b-a>70?`<label>Cargar desde<input type="date" id="k_des" min="${iso(a)}" max="${iso(b)}" value="${iso(des)}"></label><p class="nota">El archivo empieza el ${fc(a)}/${iso(a).slice(0,4)}. Se guarda completo. Si no hace falta tanto, cambiá la fecha.</p>`:''}${pn.size?`<p><b class="num">${pn.size}</b> personas nuevas salen de este mismo archivo. A cada una se le propone un horario según lo que viene fichando.</p>`:''}
${sin.length?`<p class="bad">${sin.length===1?'El ID '+esc(sin[0])+' no está':'Los IDs '+esc(sin.slice(0,12).join(', '))+(sin.length>12?' y '+(sin.length-12)+' más':'')+' no están'} en la lista de personas. Se guardan igual y quedan para revisar.</p>`:''}${raro?'<p class="bad">Hay fechas en el futuro o de hace mucho. Puede que el fichero haya perdido la hora por un corte de luz. Revisalo antes de seguir.</p>':''}${L.mdy?'<p>Las fechas de este archivo vienen como mes/día.</p>':''}${L.malas?`<p class="nota">${L.malas} renglones sin fecha u hora se saltearon.</p>`:''}<p id="prog" class="nota" hidden></p>`,
      P.nuevas||pn.size||b-a>70?'<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="confirmar">Completar entradas y salidas</button>':'<button type="button" class="pri" data-a="cerrar">Entendido</button>');verCuenta();
  }catch(e){avance();if(e&&e.code)falla(e);else toast(sinRed(e)||e.message||'No se pudo leer el archivo.')}}
function contar(){const P=pend,cam=P.cam=new Map(),ids=new Set();P.nuevas=0;P.rep=0;
  for(const m of P.L.marcas){if(m.d<P.des)continue;ids.add(m.id);const k=iso(m.d);let c=cam.get(k);if(!c)cam.set(k,c={});c[m.id]??=new Set(D.crudo.dias.get(k)?.[m.id]||[]);const t=m2t(m.m);if(c[m.id].has(t))P.rep++;else{c[m.id].add(t);P.nuevas++}}P.ids=ids.size;P.ds=[...cam.keys()].sort()}
function verCuenta(){const P=pend,z=P.ds;if(!$('k_n'))return;$('k_n').textContent=mil(P.nuevas);$('k_p').textContent=P.ids;$('k_d').textContent=z.length;
  $('k_t').textContent=(z.length===1?'Día '+fc(dn(z[0])):z.length?'Del '+fc(dn(z[0]))+' al '+fc(dn(z[z.length-1])):'')+'. '+(P.rep?mil(P.rep)+' ya estaban o venían repetidas y no se duplican.':'')}
// Mismo ID con dos nombres: se avisa y RRHH elige. Un nombre contenido en el otro cuenta como el mismo.
const tok=s=>Motor.sin(s).replace(/[^a-z0-9ñ ]/g,' ').split(/\s+/).filter(Boolean),igualN=(a,b)=>{const x=tok(a),y=tok(b);return x.every(t=>y.includes(t))||y.every(t=>x.includes(t))};
async function guardarDudas(f){const d={};for(const id in f){const o=[];for(const c of f[id])if(!o.some(x=>igualN(x.n,c.n)))o.push(c);const ya=D.dudas[id]?.r||[];if(o.length>1&&!o.every(c=>ya.some(n=>igualN(n,c.n))))d[id]={o,r:ya}}
  if(Object.keys(d).length)await guardar(D.hayDudas?'upd':'set','config/dudas',{d})}
const dudasDe=(L,per)=>{const f={};for(const id0 in L.varios){const z=(D.an[id0]||[]).find(x=>Object.keys(L.varios[id0]).some(n=>igualN(n,D.personas.get(x.to)?.nombre||''))),id=z?z.to:id0;f[id]=Object.entries(L.varios[id0]).sort((a,b)=>b[1]-a[1]).map(([n,c])=>({n:Motor.lindo(n),t:pl(c,'fichada','fichadas')+' en la bajada'}));const e=per&&D.personas.get(id);if(e&&!(D.an[id]||[]).some(x=>f[id].some(c=>igualN(c.n,D.personas.get(x.to)?.nombre||''))))f[id].push({n:e.nombre,t:'en la lista de personas'})}return f};
async function confirmar(b){b.disabled=true;cerrar();try{await guardarCarga()}catch(e){avance();falla(e)}}
async function guardarCarga(){
  const P=pend;P.antes=D.personas.size>0;const x=`${mil(P.nuevas)} fichadas de ${pl(P.ids,'persona','personas')}`,T0='Completando entradas y salidas…';avance(T0,x,.1);
  // Horario propuesto para quien no lo tiene, con lo que ya había más lo que trae el archivo
  const T=new Map(D.dias);for(const[k,c]of P.cam){const o={...(T.get(k)||{})};for(const id in c){const z=D.tr(id,k);o[z]=[...new Set([...(o[z]||[]),...c[id]])].sort()}T.set(k,o)}
  const l=[];for(const p of [...P.pn.values(),...[...D.personas.values()].filter(p=>!p.in||!p.out)]){const q={sector:'',sin:'',sout:'',activo:true,dias:'0111110',...p};if(!q.in||!q.out){const s=sugT(q.id,T,q.tn);if(s.in&&s.out)Object.assign(q,s,{sug:true})}if(P.pn.has(q.id)||q.sug)l.push(q)}
  await cerrarViejo([...P.pn.keys()].map(id=>({id,d:(u=>Math.min(...P.L.marcas.filter(m=>m.id===id&&(!u||m.d>dn(u))).map(m=>m.d)))(ultD(id))})).filter(z=>isFinite(z.d)));
  if(l.length)await guardarPersonas(l,(i,t)=>avance(T0,x,.1+.2*i/t));let i=0;
  for(const[k,c]of P.cam){const m={};let dif=false;const ya=D.crudo.dias.get(k);for(const id in c){const v=[...c[id]].sort();if(v.length!==(ya?.[id]||[]).length){m[id]=v;dif=true}}
    if(dif)await guardar(ya?'upd':'set','dias/'+k,{m});avance(T0,x,.3+.65*(++i)/P.cam.size)}
  await guardarDudas(dudasDe(P.L,P.antes));
  const nn=Object.entries(P.L.nombres).filter(([k])=>!D.personas.has(k)&&!P.pn.has(k));await guardarMat({n:Object.fromEntries(nn.filter(([k,v])=>D.nom[k]!==v&&!D.mu[k]))});
  await guardar('set','config/carga',{archivo:P.archivo,nuevas:P.nuevas,desde:P.ds[0],hasta:P.ds[P.ds.length-1],at:new Date().toISOString(),by:yo||''});
  const u=Math.max(dn(P.ds[P.ds.length-1]),ix&&ix.max>0?ix.max:-Infinity);S.dia=u;S.per=Motor.periodo(u,D.cfg.corte);S.quien=null;S.filtro='';S.tdia=null;S.rg='t';S.q='';S.abre='';S.inc=false;armada='';
  await new Promise(k=>setTimeout(k,250));recalcular();avance();pintar();{const g=guardados();toast('Listo, se sumó a lo que ya estaba. Tenés '+pl(g.length,'día guardado','días guardados')+', '+enTexto(dn(g[0]),dn(g[g.length-1])).replace(/^D/,'d')+'.')}}
async function soloMios(){ // cambia los datos de ejemplo por la primera bajada real
  const l=[...[...D.crudo.aj.keys()].map(k=>'ajustes/'+k),...[...D.dias.keys()].map(k=>'dias/'+k),...[...D.indi.keys()].map(k=>'personas/'+k),...[...D.grupos].map(k=>'padron/'+k),...[...D.ex.keys()].map(k=>'extras/'+k),...[...D.citas.keys()].map(k=>'citas/'+k),'config/nombres','config/alias','config/dudas'];let i=0;
  for(let j=0;j<l.length;j+=4){await Promise.all(l.slice(j,j+4).map(k=>guardar('del',k)));i=Math.min(l.length,j+4);avance('Quitando los datos de ejemplo…','',.1+.8*i/l.length)}
  await guardar('set','config/reglas',{...D.cfg,jefes:{},citacion:{}});
  for(let k=0;k<40&&(D.dias.size||D.personas.size);k++)await new Promise(o=>setTimeout(o,150));
  const P=pend;for(const id in P.L.nombres)if(!P.pn.has(id))P.pn.set(id,{id,nombre:Motor.lindo(P.L.nombres[id])});contar();await guardarCarga()}
/* Matriz: la lista de IDs y nombres. Al importar las fichadas, el sistema busca cada ID acá */
const SINF='9999-12-31'; // u: otro ID de la misma persona, 'principal' o 'principal|último día' si después se lo dieron a otro
function leerMatriz(x){const l=o=>Object.fromEntries(Object.entries(o||{}).filter(([,v])=>v));D.nom=l(x&&x.n);D.mc=l(x&&x.c);D.mt=l(x&&x.t);D.uu={};D.mu={};for(const[k,v]of Object.entries(l(x&&x.u))){const[to,h=SINF]=v.split('|');D.uu[k]={to,h};if(h===SINF)D.mu[k]=to}D.md=l(x&&x.d);D.vv={};for(const[k,v]of Object.entries(l(x&&x.v))){const[id,a,b,n='']=v.split('|');if(id&&a&&b)D.vv[k]={id,a,b,n}}D.ee={};for(const[k,v]of Object.entries(l(x&&x.e))){const i=v.indexOf('|');D.ee[k]=i<0?{f:v,n:''}:{f:v.slice(0,i),n:v.slice(i+1)}}D.hayNom=!!x}
const guardarMat=o=>{for(const k in o)if(!Object.keys(o[k]).length)delete o[k];return Object.keys(o).length?guardar(D.hayNom?'upd':'set','config/nombres',o):null};
const nomDe=id=>D.personas.get(id)?.nombre||(D.nom[id]?Motor.lindo(D.nom[id]):'');
// Un ID viejo deja de listarse, salvo que en la matriz ya sea de otra persona
const viejo=id=>D.mu[id]||!D.personas.has(id)&&(D.an[id]||[]).some(x=>igualN(D.personas.get(x.to)?.nombre||'',D.nom[id]||''));
const enMatriz=()=>{const o={};for(const a in D.mu)(o[D.mu[a]]??=[]).push(a);return[...new Set([...D.personas.keys(),...Object.keys(D.nom)])].filter(id=>!viejo(id)&&!(D.ocultos.has(id)&&igualN(D.ee[id].n,D.nom[id]||''))).map(id=>({id,nombre:nomDe(id),otros:o[id]||[],conv:D.personas.get(id)?.conv||D.mc[id]||'',tn:!!D.mt[id]}))};
const clvN=s=>tok(s).sort().join(' ');
const mismos=l=>{const g={};for(const x of l)if(x.nombre&&!(D.nom[x.id]&&!igualN(D.nom[x.id],x.nombre)))(g[clvN(x.nombre)]??=[]).push(x);return Object.entries(g).filter(([k,v])=>v.length>1&&!D.md[k.replace(/ /g,'_')])};
const pasar=(o,x,id)=>{for(const a in D.uu)if(D.uu[a].to===x&&a!==id)o.u[a]=id+(D.uu[a].h===SINF?'':'|'+D.uu[a].h)}; // lo que apuntaba a x ahora apunta a id
const ultD=id=>{let u='';for(const[f,x]of D.crudo.dias)if(x[id]?.length&&f>u)u=f;return u};
// El reloj le dio a otra persona un número que era el segundo de alguien: lo ya cargado queda con quien lo tenía
const reasignado=(id,n)=>D.mu[id]&&!igualN(nomDe(D.mu[id]),n)?(u=>u?D.mu[id]+'|'+u:'')(ultD(id)):null;
const libre=()=>{const nu=l=>l.filter(x=>/^\d{1,9}$/.test(x)).map(Number),u=new Set(nu([...Object.keys(D.uu),...Object.keys(D.an),...[...D.crudo.dias.values()].flatMap(Object.keys)]));let n=Math.max(0,...nu([...Object.keys(D.nom),...D.todas.keys(),...Object.keys(D.mu),...Object.keys(D.ee)]))+1;while(u.has(n))n++;return String(n)};
// Horario propuesto según lo que viene fichando. TN cuenta solo si la jornada de verdad cruza la medianoche
function sugT(id,T,tn){const s=Motor.sugerir(id,T,false),lar=s.in&&s.out?(Motor.t2m(s.out)-Motor.t2m(s.in)+1440)%1440:9999;return!tn||lar<=720?s:Motor.sugerir(id,T,true)}
// Quien ya fichó y recién ahora tiene nombre pasa a la lista de personas
async function sumarFichados(nombres){const con=new Set();for(const x of D.dias.values())for(const id in x)if(x[id].length)con.add(id);const l=[];
  for(const p of nombres)if(con.has(p.id)&&!D.personas.has(p.id)){const q={sector:'',in:'',out:'',sin:'',sout:'',dias:'0111110',activo:true,id:p.id,nombre:p.nombre,conv:p.conv||''},s=sugT(p.id,D.dias,p.tn);if(s.in&&s.out)Object.assign(q,s,{sug:true});l.push(q)}
  if(l.length)await guardarPersonas(l);return l.length}
function vMatriz(){
  marco('matriz','<div class="barra"><h2>Matriz</h2><button data-a="elim">Eliminar gente</button><button data-a="impP">Importar matriz</button><button class="pri" data-a="matN">Agregar</button></div><input class="q bus" id="q" type="search" placeholder="Buscar por nombre o ID" aria-label="Buscar por nombre o ID"><p id="mt"></p><div id="md"></div><div class="scroll"><table id="mx" class="num"></table></div><div id="mm"></div>');
  if(document.activeElement!==$('q'))$('q').value=S.q;const dis=escribe?'':' disabled';main.querySelectorAll('.barra button').forEach(b=>b.disabled=!escribe);
  const T=enMatriz(),q=Motor.sin(S.q),l=T.filter(p=>!q||Motor.sin(p.nombre).includes(q)||p.id.startsWith(q)||p.otros.some(x=>x.startsWith(q))).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es')||a.id.localeCompare(b.id)),ul={};
  for(const f of[...D.dias.keys()].sort()){const x=D.dias.get(f);for(const id in x)if(x[id].length)ul[id]=f}
  $('mt').innerHTML=T.length?`<b>${mil(T.length)}</b> personas. Al importar las fichadas, cada ID toma el nombre de esta lista. Próximo ID libre: <b>${libre()}</b>.`:'Importá la planilla con las columnas NOMBRE e ID. Después, al importar las fichadas, cada ID toma su nombre de esta lista.';
  $('md').innerHTML=mismos(T).map(([k,v])=>`<div class="falt duda"><span><b>${esc(v[0].nombre)} figura con ${v.length===2?'dos':v.length} IDs.</b> Si es una sola persona, elegí con cuál queda y sus horas se suman juntas.</span><div class="bts">${v.map(x=>`<button data-a="matU" data-k="${esc(k)}" data-id="${esc(x.id)}"${dis}><b>Queda ${esc(x.id)}</b></button>`).join('')}<button class="lk" data-a="matD" data-k="${esc(k)}"${dis}>Son personas distintas</button></div></div>`).join('');
  const ot=T.some(p=>p.otros.length);$('mx').hidden=!T.length;
  $('mx').innerHTML=`<thead><tr><th class="name">Apellido y nombre</th><th class="s">ID (legajo)</th>${ot?'<th class="s">También ficha con</th>':''}<th class="s">CONV</th><th class="s">TN</th><th class="s">Última fichada</th></tr></thead><tbody>${l.slice(0,S.lim).map(p=>`<tr><td class="name"><button data-mat="${esc(p.id)}">${esc(p.nombre||'Sin nombre')}</button></td><td class="s">${esc(p.id)}</td>${ot?`<td class="s">${esc(p.otros.join(', '))}</td>`:''}<td class="s">${esc(p.conv)}</td><td class="s">${p.tn?'N':''}</td><td class="s">${ul[p.id]?fc(dn(ul[p.id])):''}</td></tr>`).join('')||`<tr><td class="name">No hay nadie con ese nombre o ID.</td></tr>`}</tbody>`;
  $('mm').innerHTML=mas(l.length)}
function dMat(id){const p=id?enMatriz().find(x=>x.id===id):null,fi=p&&D.personas.has(p.id);form={k:'mat',id:p?p.id:''};
  abrir(p?'Editar en la matriz':'Agregar a la matriz','',`<div class="par idn"><label>ID (legajo)<input id="m_id" inputmode="numeric" value="${esc(p?p.id:libre())}"${p?' readonly':''}></label><label>Apellido y nombre<input id="m_nom" maxlength="100" value="${esc(p?p.nombre:'')}"></label></div>
<label>También ficha con otro ID (opcional)<input id="m_ot" inputmode="numeric" value="${esc(p?p.otros.join(', '):'')}" placeholder="Si tiene dos números, poné el otro acá"></label>
<div class="par"><label>CONV<input id="m_conv" maxlength="20" value="${esc(p?p.conv:'')}"></label><label class="ck" for="m_tn" style="align-self:end"><input type="checkbox" id="m_tn"${p&&p.tn?' checked':''}>TN, turno noche</label></div>
${fi?`<p class="nota">Ya tiene fichadas. <button type="button" class="ed" data-a="ids" data-q="${esc(p.nombre)}" style="padding:0;min-height:0">Cambiar el ID</button></p>`:''}<p class="bad" id="c_err" hidden></p>`,
  `${p?`<button type="button" class="iz" data-a="elim" data-id="${esc(p.id)}">Eliminar</button>`:''}<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="matOk"${escribe?'':' disabled'}>Guardar</button>`)}
async function matOk(b){
  const id=Motor.normId($('m_id').value),nombre=$('m_nom').value.replace(/\s+/g,' ').trim(),conv=$('m_conv').value.trim(),tn=$('m_tn').checked,ot=[...new Set($('m_ot').value.split(/[\s,;]+/).map(Motor.normId).filter(Boolean))],e=form.id?enMatriz().find(x=>x.id===form.id):null;
  if(!/^(?=.*\d)[A-Za-z0-9-]{1,40}$/.test(id))return err('Revisá el ID: tiene que tener números.');if(!nombre)return err('Falta el nombre.');
  if(!e&&D.ocultos.has(id)&&igualN(D.ee[id].n,D.nom[id]||''))return err('El ID '+id+' es de '+(D.ee[id].n||'alguien')+', que está eliminado. Se recupera desde Eliminar gente.');if(!e&&(nomDe(id)||D.mu[id]))return err('El ID '+id+' ya es de '+nomDe(D.mu[id]||id)+'.');if(ot.includes(id))return err('El otro ID tiene que ser distinto.');
  for(const x of ot){if(!/^(?=.*\d)[A-Za-z0-9-]{1,40}$/.test(x))return err('Revisá el otro ID.');const d=D.mu[x]&&D.mu[x]!==id?nomDe(D.mu[x]):!D.mu[x]&&nomDe(x),k=(D.an[x]||[]).find(y=>y.h===SINF&&y.to!==id&&!igualN(nomDe(y.to),nombre));if(d&&!igualN(d,nombre)||k)return err('El ID '+x+' es de '+(d||nomDe(k.to))+'.')}
  b.disabled=true;const o={n:{[id]:nombre},c:{},t:{},u:{}};if(conv!==(D.mc[id]||''))o.c[id]=conv;if(tn!==!!D.mt[id])o.t[id]=tn?'N':'';for(const x of e?e.otros:[])if(!ot.includes(x))o.u[x]='';for(const x of ot)if(D.mu[x]!==id){pasar(o,x,id);o.u[x]=id}
  try{await guardarMat(o);const p=D.personas.get(id);if(p&&(p.nombre!==nombre||(p.conv||'')!==conv))await guardarPersonas([{...p,nombre,conv}]);const un=await unir(id,ot);await esperaMat(()=>ot.every(x=>D.mu[x]===id)&&(!un||D.personas.has(id)));await sumarFichados([{id,nombre,conv,tn}]);cerrar();toast('Guardado.')}catch(x){b.disabled=false;falla(x)}}
const esperaMat=async f=>{for(let k=0;k<40&&!f();k++)await new Promise(o=>setTimeout(o,120));recalcular()};
// Si el otro número ya estaba como persona aparte, sus datos pasan al que queda
async function unir(id,ot){const v=ot.map(x=>D.personas.get(x)).filter(Boolean),l=v.map(p=>({...p,activo:false}));if(!v.length)return 0;const p=D.personas.get(id),w=v.find(x=>x.in&&x.out&&!x.sug)||v[0];
  if(!p)l.push({...w,id,ant:[]});else{const q={...p};if(!q.sector)q.sector=v.find(x=>x.sector)?.sector||'';if((!p.in||!p.out||p.sug)&&w.in&&w.out&&!w.sug)for(const k of['in','out','sin','sout','dias','sug','hist'])q[k]=w[k];if(JSON.stringify(q)!==JSON.stringify(p))l.push(JSON.parse(JSON.stringify(q)))}
  await guardarPersonas(l);return l.length}
async function matUnir(b,k,id){const g=mismos(enMatriz()).find(([x])=>x===k);if(!g)return;b.disabled=true;const ot=g[1].map(x=>x.id).filter(x=>x!==id),me=g[1].find(x=>x.id===id),o={n:{},u:{}};if(!D.nom[id])o.n[id]=me.nombre;for(const x of ot){pasar(o,x,id);o.u[x]=id}
  await guardarMat(o);const un=await unir(id,ot);await esperaMat(()=>ot.every(x=>D.mu[x]===id)&&(!un||D.personas.has(id)));await sumarFichados([me]);pintar();toast(me.nombre+' queda con el ID '+id+'.')}
async function importarP(f){
  if(!f)return;if(!D.ok.personas||!D.ok.config)return toast('Todavía se están cargando los datos. Probá en unos segundos.');
  try{const l=(await rowsDe(f)).flatMap(rs=>Motor.leerPersonas(rs)||[]);if(!l.length)return toast('No encontré las columnas NOMBRE e ID en ese archivo.');
    const o={n:{},c:{},t:{},u:{}},per=[],du={},vis={},cam=[];let nue=0;
    for(const p of l){if(!/^(?=.*\d)[A-Za-z0-9-]{1,40}$/.test(p.id))continue;const e=D.personas.get(p.id);p.nombre=p.nombre.replace(/\s+/g,' ').slice(0,100);if(D.ocultos.has(p.id)&&igualN(D.ee[p.id].n,p.nombre))continue;
      if(vis[p.id]&&!igualN(vis[p.id],p.nombre)){du[p.id]=[{n:vis[p.id],t:'en la matriz'},{n:p.nombre,t:'en la matriz, repetido'}];continue}
      if(!vis[p.id]&&!e&&!D.nom[p.id]&&!D.mu[p.id])nue++;vis[p.id]=p.nombre;
      if(D.nom[p.id]!==p.nombre)o.n[p.id]=p.nombre;if(p.conv!==undefined&&p.conv.slice(0,20)!==(D.mc[p.id]||''))o.c[p.id]=p.conv.slice(0,20);if(p.tn!==undefined&&p.tn!==!!D.mt[p.id])o.t[p.id]=p.tn?'N':'';
      const re=reasignado(p.id,p.nombre),otra=e&&!e.demo&&!igualN(e.nombre,p.nombre);if(re!==null){o.u[p.id]=re;cam.push(p.id)}
      if(otra)du[p.id]=[{n:e.nombre,t:'en las fichadas'},{n:p.nombre,t:'en la matriz'}];
      if(!otra&&(e||p.in&&p.out||p.sector)){const q={sector:'',in:'',out:'',sin:'',sout:'',dias:'0111110',activo:true,...(e||{}),id:p.id,nombre:e&&!e.demo?e.nombre:p.nombre};if(p.sector&&!q.sector)q.sector=p.sector;if(p.in&&p.out&&(!q.in||!q.out||q.sug)){q.in=p.in;q.out=p.out;q.sug=false}if(p.conv)q.conv=p.conv;if(!e||JSON.stringify(q)!==JSON.stringify(e))per.push(q)}}
    toast('Guardando la matriz…');await guardarMat(o);if(per.length)await guardarPersonas(per);await guardarDudas(du);await esperaMat(()=>Object.keys(vis).every(id=>D.nom[id])&&per.every(p=>D.personas.has(p.id))&&cam.every(id=>!D.mu[id]));
    await sumarFichados(l.filter(p=>vis[p.id]===p.nombre&&!D.mu[p.id]));toast(`Matriz al día: ${pl(Object.keys(vis).length,'ID leído','IDs leídos')}, ${pl(nue,'nuevo','nuevos')}.${cam.length?' Cambió de dueño: '+cam.slice(0,5).join(', ')+'. Lo ya cargado queda con quien lo tenía.':''}`)}catch(e){e&&e.code?falla(e):toast(e.message||'No se pudo leer el archivo.')}}
/* Eliminar gente: salen de Fichadas, Personas y Matriz. Las marcas quedan guardadas y se pueden recuperar.
   Se oculta hasta el día en que se eliminó: si ese ID vuelve a fichar después (o se lo dan a otro), lo nuevo se ve. */
const eliminables=()=>{const o=new Map(enMatriz().map(p=>[p.id,{id:p.id,nombre:p.nombre,otros:p.otros}])),ul={};
  for(const[f,x]of D.dias)for(const id in x)if(x[id].length&&!(ul[id]>f)){ul[id]=f;if(!o.has(id))o.set(id,{id,nombre:nomDe(id),otros:[]})}
  return[...o.values()].map(p=>({...p,ult:ul[p.id]||''})).sort((a,b)=>(a.nombre||'~').localeCompare(b.nombre||'~','es')||a.id.localeCompare(b.id))};
const elNom=p=>p.nombre||'Sin nombre',elUlt=p=>p.ult?'última fichada '+fc(dn(p.ult))+'/'+p.ult.slice(0,4):'sin fichadas';
function dElim(id){const L=eliminables(),n=Object.keys(D.ee).length;form={k:'elim',L,sel:new Set(id&&L.some(p=>p.id===id)?[id]:[])};
  if(form.sel.size)return elimSeguro();elimLista()}
function elimLista(){const n=Object.keys(D.ee).length;
  abrir('Eliminar gente','Buscá y marcá a quienes ya no trabajan.',`<label>Buscar por nombre o ID<input id="e_q" type="search" autocomplete="off" placeholder="Por ejemplo, Pérez o 19553"></label><div class="cits el" id="e_l"></div><p class="nota" id="e_t"></p>`,
  `${n?`<button type="button" class="iz" data-a="elimVer">Ver eliminados (${n})</button>`:''}<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="elimSeg" id="e_ok" disabled>Eliminar</button>`);elimFiltra()}
function elimFiltra(){const q=Motor.sin($('e_q').value).trim(),V=form.L.filter(p=>!q||Motor.sin(p.nombre).includes(q)||p.id.startsWith(q)||p.otros.some(x=>x.startsWith(q))),v=V.slice(0,100);
  $('e_l').innerHTML=v.map(p=>`<label class="ck"><input type="checkbox" data-el="${esc(p.id)}"${form.sel.has(p.id)?' checked':''}><span>${esc(elNom(p))}<small>ID ${esc(p.id)}, ${elUlt(p)}</small></span></label>`).join('')||'<p>No hay nadie con ese nombre o ID.</p>';elimCuenta(V.length-v.length)}
function elimCuenta(r){if(r!=null)form.r=r;const n=form.sel.size,o=form.L.filter(p=>form.sel.has(p.id)).slice(0,4).map(elNom);
  $('e_t').textContent=(n?(n===1?'Marcaste a ':'Marcaste a '+n+': ')+o.join('; ')+(n>4?' y más':'')+'. ':'')+(form.r>0?'Hay '+mil(form.r)+' más. Escribí el nombre para encontrarlos.':'');
  $('e_ok').disabled=!n||!escribe;$('e_ok').textContent=n>1?'Eliminar a '+n:'Eliminar'}
function elimSeguro(){const l=form.L.filter(p=>form.sel.has(p.id)),f=l.filter(p=>p.ult);
  abrir(l.length===1?'¿Eliminar a '+elNom(l[0])+'?':'¿Eliminar a '+l.length+' personas?','',`<div class="cits el">${l.map(p=>`<div class="ck"><span>${esc(elNom(p))}<small>ID ${esc(p.id)}, ${elUlt(p)}</small></span></div>`).join('')}</div><p>${l.length===1?'Sale':'Salen'} de Fichadas, Personas y Matriz.${f.length?' Sus horas dejan de aparecer en los totales y en las descargas: si falta liquidarlas, descargalas antes.':''}</p><p class="nota">Si fue un error, se recupera desde Eliminar gente, en Ver eliminados.</p>`,
  `<button type="button" class="iz" data-a="elimVolver">Volver</button><button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri elr" data-a="elimOk"${escribe?'':' disabled'}>Sí, eliminar</button>`)}
const elimTxt=l=>(l.length>5?l.length+' personas: ':'')+l.slice(0,5).map(p=>elNom(p)+' ('+p.id+')').join('; ')+(l.length>5?' y más':'');
async function elimOk(b){const l=form.L.filter(p=>form.sel.has(p.id));if(!l.length)return;b.disabled=true;const e={},h=iso(hoy());for(const p of l)e[p.id]=(p.ult>h?p.ult:h)+'|'+p.nombre.replace(/\|/g,' ');
  try{await guardarMat({e});db.avisar?.('eliminado',elimTxt(l));await esperaMat(()=>l.every(p=>D.ee[p.id]));if(l.some(p=>p.id===S.abre))S.abre='';cerrar();pintar();toast(l.length===1?elNom(l[0])+' ya no aparece en las listas.':l.length+' personas ya no aparecen en las listas.')}catch(x){b.disabled=false;falla(x)}}
function dElimVer(){const l=Object.entries(D.ee).map(([id,x])=>({id,...x})).sort((a,b)=>(a.n||'~').localeCompare(b.n||'~','es'));form={k:'elimv'};
  abrir('Eliminados','Al recuperar a alguien vuelven también todas sus fichadas.',l.length?`<div class="cits el">${l.map(p=>{const d=elimOtro(p.id);return`<div class="ck er"><span>${esc(p.n||'Sin nombre')}<small>ID ${esc(p.id)}, ${d?'ahora lo usa '+esc(d):'eliminado con datos hasta el '+fc(dn(p.f))+'/'+p.f.slice(0,4)}</small></span>${d?'':`<button type="button" data-a="elimRec" data-id="${esc(p.id)}"${escribe?'':' disabled'}>Recuperar</button>`}</div>`}).join('')}</div>`:'<p>No hay nadie eliminado.</p>',
  '<button type="button" class="iz" data-a="elim">Volver</button><button type="button" class="pri" data-a="cerrar">Listo</button>')}
// El ID ya es de otra persona: recuperar al anterior mezclaría las horas de los dos
const elimOtro=id=>{const n=nomDe(id),v=D.ee[id].n;return n&&v&&!igualN(n,v)?n:''};
async function elimRec(b,id){const p={id,nombre:D.ee[id].n};b.disabled=true;await guardarMat({e:{[id]:''}});db.avisar?.('recuperado',elimTxt([p]));await esperaMat(()=>!D.ee[id]);pintar();dElimVer();toast(elNom(p)+' volvió a las listas.')}
document.addEventListener('change',e=>{const c=e.target.dataset?.el;if(c&&form?.k==='elim'){e.target.checked?form.sel.add(c):form.sel.delete(c);elimCuenta()}});
/* Vacaciones: se cargan una vez con sus fechas y cada día figura solo, aunque las fichadas se importen después.
   Se guardan en config/nombres, v: 'ID|desde|hasta|detalle'. Una corrección hecha a mano en un día le gana. */
const vacs=()=>Object.entries(D.vv).map(([k,x])=>({k,...x,id:D.mu[x.id]||x.id})).filter(x=>!D.ocultos.has(x.id));
const largoV=x=>dn(x.b)-dn(x.a)+1,fa4=f=>fc(dn(f))+'/'+f.slice(0,4);
const reint=(id,b)=>{let n=dn(b)+1;const p=D.personas.get(id);if(p&&p.in)for(let i=0;i<10&&(!Motor.horario(p,n,D.cfg)||D.cfg.feriados[iso(n)]);i++)n++;return n};
const ficho=(id,a,b)=>{let c=0;for(const[f,x]of D.dias)if(f>=a&&f<=b&&x[id]?.length)c++;return c};
function vVacaciones(){
  marco('vacaciones','<div class="barra"><h2>Vacaciones</h2><button class="pri" data-a="vacN">Cargar vacaciones</button></div><input class="q bus" id="q" type="search" placeholder="Buscar por nombre o ID" aria-label="Buscar por nombre o ID"><p id="vt"></p><div class="scroll"><table id="vx" class="num"></table></div>');
  if(document.activeElement!==$('q'))$('q').value=S.q;main.querySelectorAll('.barra button').forEach(b=>b.disabled=!escribe);
  const h=iso(hoy()),q=Motor.sin(S.q),T=vacs().map(x=>({...x,nom:nomDe(x.id)||'Sin nombre',e:x.b<h?2:x.a>h?1:0})),ya=T.filter(x=>!x.e);$('q').hidden=!T.length;
  $('vt').innerHTML=!T.length?'Elegí a la persona y las fechas. Cuando importes sus fichadas, esos días van a figurar como vacaciones y no como ausencias.':ya.length?`<b>Hoy ${ya.length===1?'está de vacaciones':'están de vacaciones'}:</b> ${esc(ya.slice(0,8).map(x=>x.nom).join('; '))}${ya.length>8?' y '+(ya.length-8)+' más':''}.`:'Hoy no hay nadie de vacaciones.';
  const l=T.filter(x=>!q||Motor.sin(x.nom).includes(q)||x.id.startsWith(q)).sort((x,y)=>x.e-y.e||(x.e===2?(x.b<y.b?1:-1):x.a<y.a?-1:1));$('vx').hidden=!T.length;
  $('vx').innerHTML=`<thead><tr><th class="name">Apellido y nombre</th><th class="s">ID (legajo)</th><th class="s">Desde</th><th class="s">Hasta</th><th class="s">Días</th><th class="s">Vuelve</th><th class="s">Estado</th></tr></thead><tbody>${l.map(x=>`<tr><td class="name"><button data-vac="${esc(x.k)}">${esc(x.nom)}</button></td><td class="s">${esc(x.id)}</td><td class="s">${fa4(x.a)}</td><td class="s">${fa4(x.b)}</td><td class="s">${largoV(x)}</td><td class="s">${fa4(iso(reint(x.id,x.b)))}</td><td class="s">${['<b>De vacaciones</b>','Próximas','Terminadas'][x.e]}</td></tr>`).join('')||'<tr><td class="name">No hay vacaciones cargadas con ese nombre o ID.</td></tr>'}</tbody>`}
function dVac(k,id){const x=k?vacs().find(y=>y.k===k):null;if(k&&!x)return;const de=x?x.id:id||'';form={k:'vac',vk:k||'',id:de,L:de?[]:eliminables()};
  abrir(x?'Editar vacaciones':'Cargar vacaciones',x||de?esc((nomDe(de)||'Sin nombre')+', ID '+de):'Buscá a la persona y elegí las fechas.',
  `${de?'':'<label>Buscar por nombre o ID<input id="v_q" type="search" autocomplete="off" placeholder="Por ejemplo, Pérez o 19553"></label><div class="cits el vl" id="v_l" role="radiogroup" aria-label="Persona"></div>'}<div class="par"><label>Primer día<input type="date" id="v_a" value="${x?x.a:''}"></label><label>Último día<input type="date" id="v_b" value="${x?x.b:''}"></label></div><p id="v_t" role="status"></p><label>Detalle (opcional)<input id="v_n" maxlength="100" value="${esc(x?x.n:'')}" placeholder="Por ejemplo: período 2026"></label><p class="bad" id="c_err" hidden></p>`,
  `${x?`<button type="button" class="iz" data-a="vacX"${escribe?'':' disabled'}>Quitar</button>`:''}<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="vacOk"${escribe?'':' disabled'}>Guardar</button>`);if(!de)vacFiltra();vacTxt()}
function vacFiltra(){const q=Motor.sin($('v_q').value).trim(),V=form.L.filter(p=>p.id===form.id||q&&(Motor.sin(p.nombre).includes(q)||p.id.startsWith(q)||p.otros.some(x=>x.startsWith(q)))),v=V.slice(0,40);$('v_l').hidden=!v.length&&!q;
  $('v_l').innerHTML=v.map(p=>`<label class="ck"><input type="radio" name="v_p" data-vp="${esc(p.id)}"${p.id===form.id?' checked':''}><span>${esc(elNom(p))}<small>ID ${esc(p.id)}</small></span></label>`).join('')||'<p>No hay nadie con ese nombre o ID.</p>'}
function vacTxt(){$('c_err').hidden=true;const a=$('v_a').value,b=$('v_b').value,id=form.id;if(!a||!b||b<a||largoV({a,b})>400)return $('v_t').textContent='';const f=id?ficho(id,a,b):0;
  $('v_t').innerHTML=`<b>${pl(largoV({a,b}),'día corrido','días corridos')}.</b> Vuelve el ${fl(reint(id,b)).toLowerCase()}.${f?` <span class="bad">Ya tiene marcas en ${pl(f,'día','días')} de esas fechas: van a quedar en Para revisar.</span>`:''}`}
async function vacOk(b){const id=form.id,a=$('v_a').value,z=$('v_b').value,n=$('v_n').value.replace(/[|\s]+/g,' ').trim();
  if(!id)return err('Elegí a la persona.');if(!a||!z)return err('Completá el primer y el último día.');if(z<a)return err('El último día es anterior al primero.');if(largoV({a,b:z})>400)return err('Son más de 400 días. Revisá las fechas.');
  const o=vacs().find(x=>x.id===id&&x.k!==form.vk&&x.a<=z&&x.b>=a);if(o)return err('Ya tiene vacaciones del '+fa4(o.a)+' al '+fa4(o.b)+'. Tocá su nombre en la lista para cambiarlas.');
  b.disabled=true;const k=form.vk||'v'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),v=[id,a,z,n].join('|'),nom=nomDe(id);
  try{if(!D.todas.has(id))await guardarPersonas([{id,nombre:nom||'Sin nombre',sector:'',in:'',out:'',sin:'',sout:'',dias:'0111110',activo:true,conv:D.mc[id]||''}]);
    await guardarMat({v:{[k]:v}});db.avisar?.('vacaciones',(form.vk?'Cambió las vacaciones de ':'Cargó vacaciones de ')+(nom||'Sin nombre')+' ('+id+'), del '+fa4(a)+' al '+fa4(z));
    await esperaMat(()=>D.vv[k]&&D.vv[k].a===a&&D.vv[k].b===z&&D.vv[k].n===n&&D.todas.has(id));cerrar();pintar();toast((nom||'ID '+id)+': vacaciones del '+fc(dn(a))+' al '+fc(dn(z))+'.')}catch(x){b.disabled=false;falla(x)}}
async function vacX(b){const x=vacs().find(y=>y.k===form.vk);if(!x)return cerrar();b.disabled=true;try{await guardarMat({v:{[x.k]:''}});db.avisar?.('vacaciones','Quitó las vacaciones de '+(nomDe(x.id)||'Sin nombre')+' ('+x.id+'), del '+fa4(x.a)+' al '+fa4(x.b));await esperaMat(()=>!D.vv[x.k]);cerrar();pintar();toast('Vacaciones quitadas.')}catch(e){b.disabled=false;falla(e)}}
document.addEventListener('change',e=>{const c=e.target.dataset?.vp;if(c&&form?.k==='vac'){form.id=c;vacTxt()}});
const EJEMPLO=()=>{ // bajada tipo attlog.dat del 24/12, con un ID nuevo y una salida que falta
  const T={1004:['04:56:12','13:03:40'],1007:['05:03:51','14:47:09'],1009:['05:21:33','13:01:18'],1012:['04:58:02'],1015:['03:01:27','13:32:55'],1018:['05:00:10','13:00:48','13:01:30'],1021:['08:55:44','18:04:12'],1023:['09:02:19','18:00:37'],1026:['08:58:30','18:35:21'],1030:['13:01:05','21:06:44'],1033:['05:02:26','13:18:02'],1036:['12:55:10','21:02:19'],1044:['13:52:40','22:03:11'],1041:['05:58:49','21:55:37'],1077:['05:04:16','13:02:08']};
  const l=[];for(const id in T)for(const h of T[id])l.push([h,'     '+id+'\t2026-12-24 '+h+'\t1\t0\t1\t0']);l.sort((a,b)=>a[0]<b[0]?-1:1);
  return new File([l.map(x=>x[1]).join('\r\n')],'1_attlog.dat')};

/* Excel */
async function excel(b){
  const t0=b.textContent;b.disabled=true;b.textContent='Generando…';
  try{
    await lib('libs/exceljs/4.4.0/exceljs.min.js','ExcelJS');
    const wb=new ExcelJS.Workbook(),F={name:'Arial',size:10},ln={style:'thin',color:{argb:'FFE3D3BD'}},B={top:ln,left:ln,bottom:ln,right:ln};wb.calcProperties.fullCalcOnLoad=true;
    const rot='del '+fc(S.per.a).replace('/','-')+' al '+fc(S.per.b).replace('/','-'),dd=n=>new Date(n*864e5),H='[h]:mm:ss';
    const tit=(ws,k,hs)=>hs.forEach((h,j)=>{const c=ws.getCell(k,j+1);c.value=h;c.font={...F,bold:true,color:{argb:'FF231F1C'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF99D1C'}};c.border=B;c.alignment={horizontal:'center',vertical:'middle',wrapText:true}});
    const put=(ws,k,v,fm={})=>v.forEach((x,j)=>{const c=ws.getCell(k,j+1);c.value=x;c.font=F;c.border=B;c.alignment={horizontal:j?'center':'left'};if(fm[j])c.numFmt=fm[j]});
    const ps=visibles(),R=wb.addWorksheet('Resumen',{views:[{state:'frozen',ySplit:3}]});
    R.getCell('A1').value='Horas '+rot+' de '+iso(S.per.b).slice(0,4);R.getCell('A1').font={name:'Arial',size:13,bold:true};
    tit(R,3,['Apellido y nombre','HS AL 50%','HS AL 100%','VIATICOS Y COMIDAS']);
    let k=4;const S3=[0,0,0];for(const p of ps){const t=totales(p);S3[0]+=t.h50/1440;S3[1]+=t.h100/1440;S3[2]+=t.vyc;put(R,k++,[p.nombre,t.h50/1440,t.h100/1440,t.vyc],{1:H,2:H})}
    put(R,k,['TOTAL',...['B','C','D'].map((c,i)=>({formula:`SUM(${c}4:${c}${k-1})`,result:S3[i]}))],{1:H,2:H});for(let j=1;j<5;j++)R.getCell(k,j).font={...F,bold:true};
    const pn=ps.reduce((a,p)=>a+totales(p).pend,0);if(pn)R.getCell(k+2,1).value='Atención: quedan '+pn+' días sin resolver, no sumados.';
    [30,14,14,22].forEach((w,j)=>R.getColumn(j+1).width=w);
    // Detalle: arranca con las mismas columnas del Resumen que ya usa RRHH
    const X=wb.addWorksheet('Detalle',{views:[{state:'frozen',ySplit:1}]});tit(X,1,['ID','NOMBRE','DIA TRABAJADO','ENTRADA','SALIDA','HORAS','DIA','SECTOR','CONV','TARDE','HS AL 50%','HS AL 100%','EXTRAS','V Y C','ESTADO','JUSTIFICADA','SE DESCUENTA','COMPROBANTE','AUTORIZO','DETALLE']);
    const ET={ok:'Completo',sinsalida:'Falta la salida',sinentrada:'Falta la entrada',ausente:'Ausente, sin informar',largo:'Más de 14 h, sin sumar',impar:'Marcas impares, sin sumar',otroturno:'Hizo otro turno, sin sumar',conflicto:'Licencia con marcas, sin sumar',temprano:'Entró antes, sin autorizar',antes:'Salió antes, sin autorizar',franco:'No le toca',feriado:'Feriado',nada:'Sin datos',turno:'En turno'},et=r=>r.est==='lic'?LIC[r.aj.tipo]||'Licencia':ET[r.est],hh=m=>m==null?null:(((m%1440)+1440)%1440)/1440,sn=x=>x===undefined?'':x?'Sí':'No';
    k=2;const usados=new Set(['resumen','detalle']),hojas=ps.length<=60;
    for(const p of ps){let W=null,w=2;
      if(hojas){let nm=p.nombre.replace(/[\\\/?*\[\]:']/g,' ').slice(0,28).trim()||p.id,b0=nm,z=2;while(usados.has(nm.toLowerCase()))nm=b0+' '+z++;usados.add(nm.toLowerCase());W=wb.addWorksheet(nm,{views:[{state:'frozen',ySplit:1}]});tit(W,1,['FECHA','DIA','ENTRADA','SALIDA','HS TRABAJADAS','HS AL 50%','HS AL 100%','V Y C','ESTADO'])}
      for(let n=S.per.a;n<=S.per.b;n++){const r=dia(p.id,n),ns=NOSUMA.includes(r.est)?0:1,ve=val(r),a=r.aj||{},li=r.est==='lic';
        if(W)put(W,w++,[dd(n),DL[dow(n)],hh(r.in),hh(r.out),ns*r.h/1440,ve*r.h50/1440,ve*r.h100/1440,ns*r.vyc,et(r)],{0:'dd/mm/yyyy',2:'hh:mm',3:'hh:mm',4:H,5:H,6:H});
        if(r.est!=='nada'&&r.est!=='franco')put(X,k++,[+p.id||p.id,p.nombre,dd(n),hh(r.in),hh(r.out),ns*r.h/1440,DL[dow(n)],p.sector||'',p.conv||'',r.tarde/1440,r.h50/1440,r.h100/1440,{si:'Autorizadas',no:'Rechazadas',pend:'Sin autorizar'}[r.au]||'',ns*r.vyc,et(r),li?sn(a.just):'',li||a.desc!=null?sn(a.desc):'',{pend:'Falta',si:'Presentado'}[a.comp]||'',a.jefe||'',a.nota||''],{2:'dd/mm/yyyy',3:'hh:mm',4:'hh:mm',5:H,9:H,10:H,11:H})}
      if(!W)continue;const t=totales(p),u=w-1;put(W,w,['TOTAL','','','','HS TRABAJADAS','HS AL 50%','HS AL 100%','VIATICOS Y COMIDAS']);
      put(W,w+1,['','','','',...['E','F','G','H'].map((c,q)=>({formula:`SUM(${c}2:${c}${u})`,result:[0,t.h50/1440,t.h100/1440,t.vyc][q]}))],{4:H,5:H,6:H});
      for(const q of[w,w+1])for(let j=1;j<9;j++)W.getCell(q,j).font={...F,bold:true};[13,12,11,11,16,12,12,22,26].forEach((x,j)=>W.getColumn(j+1).width=x)}
    [9,30,16,11,11,10,12,16,8,9,12,12,14,8,28,12,14,14,20,34].forEach((x,j)=>X.getColumn(j+1).width=x);X.autoFilter='A1:T'+Math.max(2,k-1);
    await bajar.save({filename:'Horas '+rot+'.xlsx',data:new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})});toast('Excel descargado.');
  }catch(e){toast(e&&e.code==='declined'?'Descarga cancelada.':'No se pudo descargar: '+((e&&e.message)||''))}
  finally{b.disabled=false;b.textContent=t0}}

/* Poner el sector a muchas personas de una vez */
function dSector(){form={k:'sec'};const l=[...D.personas.values()].filter(p=>p.activo!==false).sort((a,b)=>(a.sector?1:0)-(b.sector?1:0)||a.nombre.localeCompare(b.nombre,'es'));
  abrir('Asignar sector','Primero aparecen los que no tienen',`<label>Sector<input id="e_s" list="e_ss" placeholder="Elegí uno o escribí uno nuevo"><datalist id="e_ss">${[...new Set(l.map(p=>p.sector).filter(Boolean))].map(s=>`<option value="${esc(s)}">`).join('')}</datalist></label><label>Buscar<input id="e_q" type="search" placeholder="Nombre, ID, convenio u horario"></label><div class="cits" id="e_l">${l.map(p=>`<label class="ck" data-b="${esc(Motor.sin([p.nombre,p.id,p.conv,p.in,p.sector].join(' ')))}"><input type="checkbox" value="${esc(p.id)}"><span>${esc(p.nombre)}<small>${[p.sector||'Sin sector',p.in&&p.in+' a '+p.out,p.conv].filter(Boolean).map(esc).join(', ')}</small></span></label>`).join('')}</div><p id="prog" class="nota" hidden></p>`,`<button type="button" class="iz" data-a="tildar">Marcar los que se ven</button><button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="guardarSec">Asignar</button>`)}
/* Citaciones: quién viene un día puntual y en qué horario */
function dCitar(){const n=S.dia,c=D.citas.get(iso(n))||{},sc=S.sector||Object.keys(D.cfg.citacion).find(k=>D.cfg.citacion[k])||'';form={k:'cita',n};
  abrir('Citar personas',fl(n),`<div class="par"><label>Entrada<input type="time" id="i_in" value="07:00"></label><label>Salida<input type="time" id="i_out" value="13:00"></label></div>
<label>Sector<select id="i_sec"><option value="">Todos</option>${[...new Set(activos().map(p=>p.sector).filter(Boolean))].sort().map(s=>`<option${s===sc?' selected':''}>${esc(s)}</option>`).join('')}</select></label>
<p class="nota">Marcá a cada uno. Si alguien viene en otro horario, cambiáselo en su renglón.</p><div class="cits" id="i_l">${activos().map(p=>{const x=c[p.id];return`<div class="cit" data-id="${esc(p.id)}" data-s="${esc(p.sector||'')}"><label class="ck"><input type="checkbox"${x?' checked':''}>${esc(p.nombre)}</label><input type="time" aria-label="Entrada de ${esc(p.nombre)}" value="${x?esc(x.in):''}"><input type="time" aria-label="Salida de ${esc(p.nombre)}" value="${x?esc(x.out):''}"></div>`}).join('')}</div>`,
  `<button type="button" class="iz" data-a="copiarCita">Copiar lista</button><button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="guardarCita">Guardar citación</button>`);filtrarCita()}
const filtrarCita=()=>{const s=$('i_sec').value;dlg.querySelectorAll('.cit').forEach(x=>x.hidden=!!s&&x.dataset.s!==s)};
function leerCita(){const o={};let mal='';dlg.querySelectorAll('.cit').forEach(x=>{const[a,b,c]=x.querySelectorAll('input');if(!a.checked)return;o[x.dataset.id]={in:b.value||$('i_in').value,out:c.value||$('i_out').value};if(!o[x.dataset.id].in||!o[x.dataset.id].out||o[x.dataset.id].in===o[x.dataset.id].out)mal=x.textContent.trim()});return{o,mal}}
/* Corte de luz: completa con su horario a todos los que quedaron sin marca */
function dCorte(v){form={k:'corte',n:S.dia};abrir('Hubo un corte de luz',fl(S.dia)+(S.sector?', '+esc(S.sector):''),`<div class="par"><label>Desde<input type="time" id="z_a" value="00:00"></label><label>Hasta<input type="time" id="z_b" value="23:59"></label></div><p class="nota">Aparecen los que tenían que entrar o salir en ese rato y no tienen la marca. Queda registrado como corte de luz.</p><div class="cits" id="z_l"></div>`,`<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="hacerCorte" id="z_ok">Completar</button>`);verCorte()}
function verCorte(){const a=t2m($('z_a').value)??0,b=t2m($('z_b').value)??1439,l=[];
  for(const p of activos()){if(S.sector&&p.sector!==S.sector)continue;const r=dia(p.id,S.dia),s=r.s;if(!s)continue;const e=s.s%1440,x=s.e%1440,ok=m=>m>=a&&m<=b;
    if(r.est==='sinsalida'&&ok(x))l.push([p,r,m2t(r.in),m2t(s.e),`entró ${m2t(r.in)}, falta la salida`,1]);else if(r.est==='sinentrada'&&ok(e))l.push([p,r,m2t(s.s),m2t(r.out),`salió ${m2t(r.out)}, falta la entrada`,1]);else if(r.est==='ausente'&&ok(e)&&ok(x))l.push([p,r,m2t(s.s),m2t(s.e),'sin ninguna marca',0])}
  $('z_l').innerHTML=l.map(([p,r,i,o,t,c])=>`<label class="ck"><input type="checkbox" data-id="${esc(p.id)}" data-in="${i}" data-out="${o}"${c?' checked':''}><span>${esc(p.nombre)}<small>${t}</small></span></label>`).join('')||'<p>Nadie quedó sin marca en ese rato.</p>';$('z_ok').disabled=!l.length}

/* Completar el Excel de RRHH */
let mx=null;const CDN='libs/';
const dEjemploX=()=>abrir('Completar el Excel de RRHH','Entrada y salida se escriben solas en tu planilla',`<p>Elegí el Excel que usan hoy. Se busca a cada persona por el nombre de su hoja, y cada día por la fecha. Las fórmulas, los colores y el resto de los datos quedan igual.</p><p class="nota">El archivo se procesa en esta computadora y no se guarda en el sistema.</p>`,'<button type="button" class="iz" data-a="ejX">Probar con un Excel de ejemplo</button><button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="elegirX">Elegir el Excel</button>');
async function machear(f){
  if(!f)return;try{const buf=await f.arrayBuffer(),u=new Uint8Array(buf);
    if(u[0]!==0x50||u[1]!==0x4b)return toast('Ese archivo es un Excel viejo o no es Excel. Abrilo y guardalo como .xlsx.');
    toast('Leyendo '+f.name+'…');await lib(CDN+'xlsx/0.18.5/xlsx.full.min.js','XLSX');await lib(CDN+'jszip/3.10.1/jszip.min.js','JSZip');
    const A=Macheo.analizar(buf,S.per,[...D.personas.values()],D.alias);$('toast').hidden=true;
    if(!A.hojas.length)return abrir('No reconocí las columnas',esc(f.name),'<p>Cada hoja necesita un encabezado con Fecha o Día, Entrada y Salida. Si tu planilla usa otros nombres, pasale una copia a Sistemas para agregarlos.</p>','<button type="button" class="pri" data-a="cerrar">Entendido</button>');
    mx={A,buf,archivo:f.name,pisar:false,red:false};dMacheo()
  }catch(e){toast('No se pudo leer el Excel: '+((e&&e.message)||''))}}
const NOV={sinsalida:'Falta la salida',sinentrada:'Falta la entrada',ausente:'Ausente'};
const horaX=(id,n)=>{const r=dia(id,n),h=mx.red?Macheo.redondear(r,D.cfg):r;return{in:h.in,out:h.out,obs:r.est==='lic'?LIC[r.aj.tipo]||'Licencia':NOV[r.est]||''}};
function dMacheo(){
  const g=[...mx.A.grupos.values()],du=g.filter(x=>x.seg<2),ps=[...D.personas.values()].sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
  abrir('Completar el Excel de RRHH',esc(mx.archivo)+', período '+fc(S.per.a)+' al '+fc(S.per.b),`<div class="cnt num"><span><b id="x_n"></b>horas para escribir</span><span><b id="x_p"></b>personas encontradas</span><span><b id="x_d"></b>celdas con otro valor</span></div>
${du.length?`<div><p><b>Confirmá quién es quién</b></p><p class="nota">Estos nombres del Excel no coinciden exacto con la lista. Queda guardado para la próxima.</p>${du.map(x=>`<label class="mx"><span>${esc(x.nombre)}</span><select data-mx="${esc(x.k)}"><option value="">No completar</option>${ps.map(p=>`<option value="${esc(p.id)}"${p.id===x.id?' selected':''}>${esc(p.nombre)}</option>`).join('')}</select></label>`).join('')}</div>`:''}
<div role="radiogroup" aria-label="Qué hora escribir"><label class="ck"><input type="radio" name="x_modo" value="0" checked>La hora exacta que marcó</label><label class="ck">
<input type="radio" name="x_modo" value="1">Redondeada a bloques de ${+D.cfg.bloque} minutos, como las extras</label></div>
<div id="x_dif"></div>${mx.A.salt.length?`<p class="nota">Hojas sin columnas de entrada y salida, quedan igual: ${esc(mx.A.salt.slice(0,8).join(', '))}${mx.A.salt.length>8?' y otras':''}.</p>`:''}`,
  `<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="bajarX" id="x_ok">Descargar completo</button>`);numX()}
function numX(){const p=mx.plan=Macheo.plan(mx.A,S.per,horaX,mx.pisar),g=[...mx.A.grupos.values()];
  $('x_n').textContent=p.nuevas+(mx.pisar?p.distintas:0);$('x_p').textContent=g.filter(x=>x.id).length+' de '+g.length;$('x_d').textContent=p.distintas;
  $('x_dif').innerHTML=p.distintas?`<label class="ck"><input type="checkbox" id="x_pisar"${mx.pisar?' checked':''}>Reemplazar las ${p.distintas} celdas que ya tenían otra hora</label><details><summary>Ver cuáles</summary><p class="nota num">${p.dif.slice(0,40).map(x=>`${esc(x.nombre)}, ${fc(x.d)}: dice ${esc(x.ya)}, marcó ${x.va}`).join('<br>')}</p></details>`:'';
  $('x_ok').disabled=!p.cel.length||!bajar}
async function bajarX(b){b.disabled=true;b.textContent='Escribiendo…';try{
  const o=await Macheo.escribir(mx.buf,mx.plan.cel),a={...D.alias};let c=0;for(const g of mx.A.grupos.values())if(g.id&&g.seg<2&&a[g.k]!==g.id){a[g.k]=g.id;c++}
  await bajar.save({filename:mx.archivo.replace(/\.(xlsx|xlsm)$/i,' completo.$1'),data:new Blob([o],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})});
  if(c&&escribe)await guardar('set','config/alias',{a});cerrar();toast('Excel completado y descargado.')
}catch(e){toast(e&&e.code==='declined'?'Descarga cancelada.':'No se pudo completar: '+((e&&e.message)||''));b.disabled=false;b.textContent='Descargar completo'}}
async function excelEjemplo(){ // planilla vacía con una hoja por persona y fórmulas, para mostrar el recorrido
  await lib(CDN+'exceljs/4.4.0/exceljs.min.js','ExcelJS');const wb=new ExcelJS.Workbook(),F='FFF4B183';
  for(const p of activos()){const nm=p.nombre.replace(',',''),w=wb.addWorksheet(p.id==='1009'?'Cáceres':nm);w.addRow(['FECHA','DIA','ENTRADA','SALIDA','HS TRABAJADAS','OBSERVACIONES']);w.getRow(1).font={bold:true};for(let c=1;c<7;c++){w.getCell(1,c).fill={type:'pattern',pattern:'solid',fgColor:{argb:F}};w.getColumn(c).width=c>4?18:12}
    for(let n=S.per.a,k=2;n<=S.per.b;n++,k++){w.getCell(k,1).value=new Date(n*864e5);w.getCell(k,1).numFmt='dd/mm/yyyy';w.getCell(k,2).value=DL[dow(n)];w.getCell(k,3).numFmt=w.getCell(k,4).numFmt='hh:mm';w.getCell(k,5).value={formula:`IF(OR(C${k}="",D${k}=""),0,MOD(D${k}-C${k},1))`,result:0};w.getCell(k,5).numFmt='[h]:mm'}
    const t=S.per.b-S.per.a+3;w.getCell(t,1).value='TOTAL';w.getCell(t,5).value={formula:`SUM(E2:E${t-1})`,result:0};w.getCell(t,5).numFmt='[h]:mm';w.getRow(t).font={bold:true}}
  return new File([await wb.xlsx.writeBuffer()],'Planilla de horas (ejemplo).xlsx')}

/* Eventos */
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.dia)return elegir(+d.dia);
  if(d.ed)return dCorregir(d.ed,+d.n);if(d.ver){S.quien=d.ver;armada='';location.hash='dia';return}if(d.per)return dPersona(d.per);if(d.mat)return dMat(d.mat);if(d.vac)return dVac(d.vac);
  if(d.dar)return dDar(d.dar);if(d.ent){const m=S.mes||mesHoy(),x=(D.ent.get(m)||{})[d.ent];form={k:'ent',m,id:d.ent};return abrir(esc(x.i)+' para '+esc(x.s),fl(dn(x.f))+(x.q?', lo retiró '+esc(x.q):''),'<p>Si se marcó por error, podés quitarlo y el sector recupera esa consumición.</p>','<button type="button" class="iz" data-a="entX">Quitar esta entrega</button><button type="button" class="pri" data-a="cerrar">Está bien</button>')}
  if(d.comp)return dCompletar(d.comp,+d.n);if(d.abre!=null){S.abre=S.abre===d.abre?'':d.abre;pintar();main.querySelector(`[data-abre="${CSS.escape(d.abre)}"]`)?.focus({preventScroll:true});return}
  if(d.modo){S.modo=d.modo;S.lim=80;return pintar()}
  if(d.seg!=null){S.ext=d.seg==='1';S.lim=80;return pintar()}
  if('f'in d){S.lim=80;S.filtro=S.filtro===d.f?'':d.f;return pintar()}if('t'in d){S.tipo=d.t;return pintar()}
  try{
    if(d.qf){const f={...D.cfg.feriados};delete f[d.qf];b.disabled=true;armada='';return await guardar('set','config/reglas',{...D.cfg,feriados:f})}
    switch(d.a){
      case'cargar':if(!S.carg)$('archivo').click();break;case'inc':S.inc=!S.inc;S.lim=80;pintar();break;case'desc':dDescargar(d.id);break;
      case'gustos':dGustos();break;case'gusCero':case'gusOk':{const g=d.a==='gusOk'?leerG():{};b.disabled=true;try{await guardar('set','data/users/'+yo+'/gustos',g);G=g;vestir(G);cerrar();pintar();toast(d.a==='gusOk'?'Listo, quedó a tu gusto.':'Volvió a lo original.')}catch(x){b.disabled=false;throw x}break}
      case'mesA':case'mesS':S.mes=mesMas(S.mes||mesHoy(),d.a==='mesA'?-1:1);pintar();break;case'insCfg':dCfg();break;case'insPdf':b.disabled=true;try{await insPdf();toast('Descarga lista.')}catch(x){toast(x&&x.code==='declined'?'Descarga cancelada.':'No se pudo descargar.')}b.disabled=false;break;
      case'darOk':{const{s}=form,I=D.ins||INS,l=[...dlg.querySelectorAll('[name=i_x]:checked')].map(x=>I.items[+x.value]),f=$('i_f').value,m=mesHoy(),q=$('i_q').value.trim();if(!l.length)return err('Elegí qué se lleva.');if(!f||f.slice(0,7)!==m||f>iso(hoy()))return err('Elegí un día de este mes, hasta hoy.');const u=I.cupo-entregas(m,s).length;if(l.length>u)return err(u<1?s+' ya retiró todo este mes.':'Solo le queda'+(u>1?'n '+u:' 1')+' este mes.');
        b.disabled=true;try{const e={};l.forEach((x,i)=>e['e'+Date.now().toString(36)+i+Math.random().toString(36).slice(2,6)]={s,i:x,f,q,by:yo||'',at:new Date().toISOString()});await guardar(D.ent.has(m)?'upd':'set','insumos/'+m,{e});cerrar();toast(s+': '+l.join(' y ')+(l.length>1?' entregados.':' entregado.'))}catch(x){b.disabled=false;throw x}break}
      case'entX':{const{m,id}=form;b.disabled=true;await guardar('upd','insumos/'+m,{e:{[id]:{x:true}}});cerrar();toast('Entrega quitada.');break}
      case'cfgOk':{const l=k=>[...new Set($(k).value.split('\n').map(x=>x.trim().slice(0,60)).filter(Boolean))],i=l('k_i'),s=l('k_s'),c=+$('k_c').value;if(!i.length||!s.length)return err('Tiene que quedar al menos un insumo y un sector.');if(!(c>=1&&c<=20))return err('La cantidad tiene que ser entre 1 y 20.');b.disabled=true;try{await guardar('set','config/insumos',{items:i,sectores:s,cupo:Math.round(c)});cerrar();toast('Guardado.')}catch(x){b.disabled=false;throw x}break}
      case'esDe':{const x=D.dudas[d.id],n=x.o[+d.i].n,p=D.personas.get(d.id)||{id:d.id,sector:'',in:'',out:'',sin:'',sout:'',dias:'0111110',activo:true};b.disabled=true;if(p.nombre!==n)await guardarPersonas([{...p,nombre:n}]);await guardar('upd','config/dudas',{d:{[d.id]:{o:[],r:[...(x.r||[]),...x.o.map(c=>c.n)]}}});toast('El ID '+d.id+' quedó a nombre de '+n+'.');break}
      case'ids':dIds(d.q);break;case'idsX':$('archivoL').click();break;
      case'camOk':{const{cs,f,ej}=form,l=[...dlg.querySelectorAll('.nus input:checked')].map(x=>cs[+x.value]);b.disabled=true;$('prog').hidden=false;$('prog').textContent='Cambiando los números…';try{if(l.length)await cambiarIds(l);cerrar();await cargar(f,ej,true)}catch(x){b.disabled=false;$('prog').hidden=true;throw x}break}
      case'idsOk':{const l=[],d0=$('n_d').value;if(!d0)return err('Elegí desde qué día se usan.');dlg.querySelectorAll('.nid>div').forEach(x=>{const a=Motor.normId(x.querySelector('input').value);if(a&&a!==x.dataset.id)l.push({p:D.personas.get(x.dataset.id),a,d:dn(d0)})});if(!l.length)return err('Todavía no escribiste ningún número nuevo.');
        const v=new Map();for(const x of l){if(v.has(x.a))return err(`Pusiste el ${x.a} a dos personas: ${v.get(x.a)} y ${x.p.nombre}.`);v.set(x.a,x.p.nombre);const o=D.personas.get(x.a);if(o&&!l.some(y=>y.p.id===o.id))return err(`El ${x.a} hoy es de ${o.nombre}. Ponele también un número nuevo a esa persona.`)}
        b.disabled=true;b.textContent='Cambiando…';try{await cambiarIds(l);cerrar();pintar();toast(pl(l.length,'número cambiado','números cambiados')+'.')}catch(x){b.disabled=false;b.textContent='Guardar';throw x}break}
      case'soloMios':cerrar();try{await soloMios()}catch(x){avance();throw x}break;
      case'bPdf':case'bExcel':{const id=form.id,q=dlg.querySelector('[name=q_q]:checked')?.value||'d',t=b.textContent;b.disabled=true;b.textContent='Preparando…';try{await(d.a==='bPdf'?hacerPdf(q,id):hacerExcel(id));cerrar();toast('Descarga lista.')}catch(x){b.disabled=false;b.textContent=t;toast(x&&x.code==='declined'?'Descarga cancelada.':'No se pudo descargar: '+((x&&x.message)||'probá de nuevo'))}break}
      case'guardarComp':{const{id,n}=form,i=$('q_in').value,o=$('q_out').value;if(!i||!o)return err('Completá la entrada y la salida.');if(i===o)return err('La entrada y la salida son iguales.');b.disabled=true;try{await guardarAj(id,n,{tipo:'horas',in:i,out:o,nota:'Completado a mano'});cerrar();toast('Guardado. Ya suma en el total.')}catch(x){b.disabled=false;throw x}break}case'mas':S.lim+=200;pintar();break;case'citar':dCitar();break;case'secs':dSector();break;case'tildar':{const v=[...dlg.querySelectorAll('#e_l label:not([hidden]) input')],t=v.some(x=>!x.checked);v.forEach(x=>x.checked=t);break}
      case'guardarSec':{const s=$('e_s').value.trim(),ids=[...dlg.querySelectorAll('#e_l input:checked')].map(x=>x.value);if(!s)return toast('Escribí el sector.');if(!ids.length)return toast('Marcá a quiénes.');b.disabled=true;try{await guardarPersonas(ids.map(i=>({...D.personas.get(i),sector:s})),(x,t)=>{$('prog').hidden=false;$('prog').textContent=`Guardando ${x} de ${t}`});cerrar();toast(pl(ids.length,'persona','personas')+' en '+s+'.')}catch(x){b.disabled=false;throw x}break}case'corte':dCorte();break;
      case'aut':case'noaut':{const x=pendExtras().find(x=>x.p.id===d.id);if(x){b.disabled=true;await autorizar([x],d.a==='noaut')}break}
      case'autTodas':b.disabled=true;await autorizar(pendExtras());break;
      case'aut1':case'noaut1':{const{id,n}=form;b.disabled=true;await autorizar([{p:D.personas.get(id),ds:[dia(id,n)]}],d.a==='noaut1');cerrar();break}
      case'compSi':case'compNo':{const a=D.aj.get(d.id+'_'+iso(+d.n));b.disabled=true;const{hist,at,by,id,fecha,...x}=a;await guardarAj(d.id,+d.n,d.a==='compSi'?{...x,comp:'si',just:true}:{...x,comp:'',just:false,desc:true});toast(d.a==='compSi'?'Comprobante recibido.':'Quedó sin justificar y se descuenta.');break}
      case'confSug':{b.disabled=true;await guardarPersonas([...D.personas.values()].filter(p=>p.sug).map(p=>({...p,sug:false})),(x,t)=>toast(`Guardando ${x} de ${t}`));toast('Horarios confirmados.');break}
      case'guardarCita':{const{o,mal}=leerCita();if(mal)return toast('Revisá el horario de '+mal+'.');b.disabled=true;try{await guardar('set','citas/'+iso(form.n),{p:o,at:new Date().toISOString(),by:yo||''});cerrar();toast(pl(Object.keys(o).length,'persona citada','personas citadas')+'.')}catch(x){b.disabled=false;throw x}break}
      case'copiarCita':{const{o}=leerCita(),t='Citados para el '+fl(form.n).toLowerCase()+':\n'+Object.entries(o).map(([k,x])=>'- '+D.personas.get(k).nombre+', de '+x.in+' a '+x.out).join('\n');try{await navigator.clipboard.writeText(t);toast('Lista copiada, lista para pegar.')}catch{toast('No se pudo copiar.')}break}
      case'hacerCorte':{const l=[...dlg.querySelectorAll('#z_l input:checked')],t=`Corte de luz de ${$('z_a').value} a ${$('z_b').value}`,n=form.n;if(!l.length)return;b.disabled=true;let i=0;try{for(const x of l){b.textContent=`Guardando ${++i} de ${l.length}`;await guardarAj(x.dataset.id,n,{tipo:'horas',in:x.dataset.in,out:x.dataset.out,nota:t})}cerrar();toast(pl(l.length,'persona completada','personas completadas')+' con su horario.')}catch(x){b.disabled=false;b.textContent='Completar';throw x}break}
      case'salir':try{sessionStorage.removeItem('fich')}catch{}location.reload();break;
      case'resetU':b.disabled=true;await guardar('del','usuarios/'+d.id);usuarios();toast('Listo. En el próximo ingreso arma usuario y contraseña de nuevo.');break;case'elim':dElim(d.id);break;case'vacN':dVac('',d.id);break;case'vacOk':await vacOk(b);break;case'vacX':await vacX(b);break;case'elimSeg':elimSeguro();break;case'elimVolver':elimLista();break;case'elimVer':dElimVer();break;case'elimOk':await elimOk(b);break;case'elimRec':await elimRec(b,d.id);break;case'impP':$('archivoP').click();break;case'matN':dMat();break;case'matOk':await matOk(b);break;case'matX':b.disabled=true;await guardarMat({n:{[form.id]:''},c:{[form.id]:''},t:{[form.id]:''},u:Object.fromEntries((enMatriz().find(x=>x.id===form.id)?.otros||[]).map(x=>[x,'']))});cerrar();toast('Quitado de la matriz.');break;case'matU':await matUnir(b,d.k,d.id);break;case'matD':b.disabled=true;await guardarMat({d:{[d.k.replace(/ /g,'_')]:1}});toast('Quedan como dos personas distintas.');break;case'impX':D.demo?dEjemploX():$('archivoX').click();break;case'elegirX':$('archivoX').click();break;case'ejX':b.disabled=true;b.textContent='Armando…';await machear(await excelEjemplo());break;case'bajarX':await bajarX(b);break;case'cerrar':cerrar();break;
      case'ant':case'sig':S.dia+=d.a==='ant'?-1:1;S.per=Motor.periodo(S.dia,D.cfg.corte);pintar();break;
      case'volver':S.quien=null;pintar();break;case'nueva':dPersona(d.id);break;case'excel':excel(b);break;case'confirmar':confirmar(b);break;
      case'poner':b.disabled=true;await guardarAj(d.id,+d.n,{tipo:'horas',in:d.in,out:d.out,nota:d.msg||'Completado con su horario',...(d.temp!=null?{temp:d.temp==='1'}:{}),...(d.tin?{tin:d.tin,tout:d.tout}:{}),...(d.desc!=null?{desc:d.desc==='1'}:{})});if(d.temp==='1'){D.aj.set(d.id+'_'+iso(+d.n),{id:d.id,tipo:'horas',in:d.in,out:d.out,temp:true});recalcular();const p=D.personas.get(d.id),r=dia(d.id,+d.n);if(r.au==='pend')await autorizar([{p,ds:[r]}])}toast(d.msg||'Completado con su horario.');break;
      case'guardarAj':{const{id,n}=form,tipo=$('c_tipo').value,o={tipo,nota:$('c_nota').value.trim()};if(tipo==='horas'){o.in=$('c_in').value;o.out=$('c_out').value;if(!o.in||!o.out)return err('Completá la entrada y la salida.');if(o.in===o.out)return err('La entrada y la salida son iguales.');o.temp=$('c_temp').checked;const a=$('c_tin').value,z=$('c_tout').value,q=Motor.horario(D.personas.get(id),n,D.cfg);if(a&&z&&a!==z&&!(q&&m2t(q.s)===a&&m2t(q.e)===z)){o.tin=a;o.tout=z}}o.jefe=$('c_jefe').value.trim();if(tipo==='horas'){if(!o.nota)return err('Escribí el motivo de la corrección.')}else{o.just=$('c_just').checked;o.desc=$('c_desc').checked;o.comp=$('c_comp').value;const h=$('c_hasta')?.value,z=h?dn(h):n;if(z-n>400||z<n)return err('Revisá la fecha final.');b.disabled=true;try{let k=0;for(let q=n;q<=z;q++){const x=dia(id,q);if(q>n&&(!x.s||x.fer||x.ms.length))continue;if(z>n)toast('Guardando '+(++k));await guardarAj(id,q,o)}cerrar();toast(k>1?k+' días registrados.':'Ausencia registrada.')}catch(x){b.disabled=false;throw x}break}b.disabled=true;try{await guardarAj(id,n,o);cerrar();toast('Corrección guardada.')}catch(x){b.disabled=false;throw x}break}
      case'quitarAj':{const{id,n}=form;{const w=D.aj.get(id+'_'+iso(n))?.vac;if(w)return dVac(w)}b.disabled=true;for(const k of D.ajDoc.get(id+'_'+iso(n))||[])await guardar('del','ajustes/'+k);cerrar();toast('Volvió a lo que marcó el fichero.');break}
      case'guardarP':{const id=Motor.normId($('p_id').value),v=k=>$('p_'+k).value.trim(),e0=D.personas.get(id);if(!id)return err('Falta el ID.');if(!form.id&&e0)return err('Ese ID ya es de '+e0.nombre+'.');if(!v('nombre'))return err('Falta el nombre.');if(!v('in')!==!v('out'))return err('Al horario le falta la entrada o la salida. Podés dejar las dos vacías.');
        b.disabled=true;const p={...(e0||{}),id,nombre:v('nombre'),sector:v('sector'),in:v('in'),out:v('out'),sin:v('sin'),sout:v('sout'),dias:[0,1,2,3,4,5,6].map(i=>$('p_d'+i).checked?'1':'0').join(''),activo:$('p_activo').checked,conv:v('conv'),sug:false};if(!p.in){const s=Motor.sugerir(id,D.dias);if(s.in&&s.out)Object.assign(p,s,{sug:true})}
        if(e0&&e0.in&&p.in&&['in','out','sin','sout','dias'].some(k=>(e0[k]||'')!==(p[k]||''))){const rg=v('rige');if(!rg)return err('Indicá desde qué día rige el horario nuevo.'),b.disabled=false;p.hist=[...(e0.hist||[]).filter(x=>x.hasta<rg),(v=>({hasta:iso(dn(rg)-1),in:v.in,out:v.out,sin:v.sin||'',sout:v.sout||'',dias:v.dias||'0111110'}))(Motor.turno(e0,dn(rg)-1))]}
        if(!e0){const f=[...D.dias].filter(([,m])=>m[id]?.length).map(x=>x[0]).sort()[0];if(f)p.desde=f}
        try{await guardar('set','personas/'+id,p);cerrar();toast('Persona guardada.')}catch(x){b.disabled=false;throw x}break}
      case'addF':{const f=$('ff').value,t=$('fn').value.trim();if(!f||!t)return toast('Elegí la fecha y escribí el nombre.');armada='';await guardar('set','config/reglas',{...D.cfg,feriados:{...D.cfg.feriados,[f]:t}});break}
      case'vaciar':form=null;abrir('Vaciar el sistema','',`<p>Se borran ${D.personas.size} personas, ${D.dias.size} días de fichadas y ${D.aj.size} correcciones, para todos. No se puede deshacer.</p><label>Escribí VACIAR para confirmar<input id="v_ok" autocomplete="off"></label><p class="bad" id="c_err" hidden></p><p id="prog" class="nota" hidden></p>`,'<button type="button" data-a="cerrar">Cancelar</button><button type="button" class="pri" data-a="vaciarSi">Vaciar</button>');break;
      case'vaciarSi':{if($('v_ok').value.trim().toUpperCase()!=='VACIAR')return err('Escribí VACIAR para confirmar.');b.disabled=true;const l=[...[...D.crudo.aj.keys()].map(k=>'ajustes/'+k),...[...D.dias.keys()].map(k=>'dias/'+k),...[...D.indi.keys()].map(k=>'personas/'+k),...[...D.grupos].map(k=>'padron/'+k),...[...D.ex.keys()].map(k=>'extras/'+k),...[...D.citas.keys()].map(k=>'citas/'+k),'config/nombres','config/carga','config/alias','config/dudas'];$('prog').hidden=false;let i=0;for(const x of l){$('prog').textContent='Borrando '+(++i)+' de '+l.length;await guardar('del',x)}cerrar();S.dia=S.per=null;recalcular();location.hash='inicio';pintar();toast('Sistema vacío. Ya podés cargar datos reales.');break}
    }
  }catch(x){b.disabled=false;falla(x)}
});
document.addEventListener('input',e=>{if(e.target.id==='e_q')return elimFiltra();if(e.target.id==='v_q')return vacFiltra();if(['v_a','v_b'].includes(e.target.id)){if(e.target.id==='v_a'&&!$('v_b').value)$('v_b').min=$('v_a').value;return vacTxt()}if(e.target.id==='n_q')filtrarIds();else if(e.target.id==='qs'){S.qs=e.target.value;pintar()}else if(e.target.id==='q'){S.q=e.target.value;S.lim=80;pintar()}else if(e.target.id==='e_q'){const q=Motor.sin(e.target.value);dlg.querySelectorAll('#e_l label').forEach(x=>x.hidden=!!q&&!x.dataset.b.includes(q))}else if(e.target.id==='z_a'||e.target.id==='z_b')verCorte();else if(e.target.id==='k_des'&&e.target.value){pend.des=dn(e.target.value);contar();verCuenta()}});
document.addEventListener('click',e=>{const a=e.target.closest('a[data-ext],a[data-cas]');if(a)S.ext='ext'in a.dataset},true);
document.addEventListener('change',async e=>{const t=e.target;try{
  if(t.id==='fecha'&&t.value){S.dia=dn(t.value);S.per=Motor.periodo(S.dia,D.cfg.corte);pintar()}
  else if(/^g_(col|tam|dib)$/.test(t.name||''))vestir(leerG());
  else if(t.name==='i_x'&&t.checked){const n=dlg.querySelectorAll('[name=i_x]:checked').length;if(n>form.f){t.checked=false;err(form.f===1?'Le queda 1 sola consumición este mes.':'Puede elegir hasta '+form.f+'.')}else $('c_err').hidden=true}
  else if(t.id==='rg'){if(t.value==='f'){[S.d1,S.d2]=rango()}S.rg=t.value;S.abre='';S.lim=80;pintar()}
  else if((t.id==='d1'||t.id==='d2')&&t.value){S[t.id]=dn(t.value);pintar()}
  else if(t.id==='i_sec')filtrarCita();
  else if(t.id==='sector'){S.lim=80;S.sector=t.value;pintar()}
  else if(t.dataset.mx!=null){const g=mx.A.grupos.get(t.dataset.mx);g.id=t.value;g.tocado=1;numX()}
  else if(t.name==='x_modo'){mx.red=t.value==='1';numX()}
  else if(t.id==='x_pisar'){mx.pisar=t.checked;numX()}
  else if(t.id==='c_tipo'){const h=t.value==='horas',m=MOT[t.value];$('c_hs').hidden=$('c_ex').hidden=!h;$('c_au').hidden=h;if(m){$('c_just').checked=m.j;$('c_desc').checked=m.d;$('c_comp').value=m.c?'pend':''}}
  else if(t.dataset.mot&&t.value){t.disabled=true;const m=MOT[t.value];await guardarAj(t.dataset.mot,+t.dataset.n,{tipo:t.value,just:m.j,desc:m.d,comp:m.c?'pend':''});toast(m.t+': '+(m.j?'justificada':'sin justificar')+(m.d?', se descuenta el día':'')+(m.c?'. Queda pendiente el comprobante.':'.'))}
  else if(t.dataset.jefe!=null){await guardar('set','config/reglas',{...D.cfg,jefes:{...D.cfg.jefes,[t.dataset.jefe]:t.value.trim()}});toast('Guardado.')}
  else if(t.dataset.cit!=null){await guardar('set','config/reglas',{...D.cfg,citacion:{...D.cfg.citacion,[t.dataset.cit]:t.checked}});toast('Guardado. Los sábados se recalcularon.')}
  else if(t.dataset.r){const k=t.dataset.r;let v=t.type==='checkbox'?t.checked:t.type==='number'?+t.value:t.value;if(t.type==='number'&&(t.value===''||v<+t.min||v>+t.max)||v===''){t.value=D.cfg[k];return toast('Ese valor no es válido.')}await guardar('set','config/reglas',{...D.cfg,[k]:v});D.cfg={...D.cfg,[k]:v};if(k==='corte'){S.per=null;recalcular();pintar()}toast('Regla guardada. Las horas se recalcularon.')}
}catch(x){t.disabled=false;if(t.dataset.mot)t.value='';if(t.dataset.r)t.type==='checkbox'?t.checked=!!D.cfg[t.dataset.r]:t.value=D.cfg[t.dataset.r];falla(x)}});
$('btnCargar').onclick=()=>$('archivo').click();$('btnEj').onclick=()=>cargar(EJEMPLO(),true);
$('archivo').onchange=e=>{cargar(e.target.files[0]);e.target.value=''};$('archivoL').onchange=e=>{idsDeExcel(e.target.files[0]);e.target.value=''};$('archivoX').onchange=e=>{machear(e.target.files[0]);e.target.value=''};$('archivoP').onchange=e=>{importarP(e.target.files[0]);e.target.value=''};
const mover=s=>{if(!S.per)return;S.per=Motor.periodo(s<0?S.per.a-1:S.per.b+1,D.cfg.corte);S.dia=Math.max(S.per.a,Math.min(S.per.b,ix.max>0?ix.max:S.per.b));pintar()};
$('perA').onclick=()=>mover(-1);$('perS').onclick=()=>mover(1);
let dg=0;addEventListener('dragenter',e=>{if(e.dataTransfer?.types.includes('Files')){dg++;document.body.classList.add('suelta')}});addEventListener('dragleave',()=>{if(--dg<=0){dg=0;document.body.classList.remove('suelta')}});
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();dg=0;document.body.classList.remove('suelta');cargar(e.dataTransfer.files[0])});
const barra=()=>$('mas').open=innerWidth>620&&!['inicio','personas'].includes(vista());barra();document.addEventListener('keydown',e=>{if(e.key==='Escape')$('mas').open=false});
addEventListener('hashchange',()=>{barra();armada='';S.lim=80;if(vista()!=='dia')S.quien=null;pintar();scrollTo(0,0)});

/* Tarjeta: flechas del teclado, enlace al día y cartel con el detalle */
document.addEventListener('keydown',e=>{const b=e.target.closest?.('.dc'),k={ArrowLeft:-1,ArrowRight:1}[e.key];if(!b||!k)return;const s=b.parentNode.querySelector(`.dc[data-dia="${+b.dataset.dia+k}"]`);if(!s)return;e.preventDefault();b.tabIndex=-1;s.tabIndex=0;s.focus();if(!S.quien)elegir(+s.dataset.dia)});
document.addEventListener('click',e=>{const a=e.target.closest('a[data-ir]');if(a){S.dia=+a.dataset.ir;S.quien=null;S.filtro='';armada=''}});
const tip=$('tip');document.addEventListener('pointermove',e=>{const t=e.pointerType==='mouse'&&e.target.closest?.('[data-tip]');tip.hidden=!t;if(!t)return;if(tip.textContent!==t.dataset.tip)tip.textContent=t.dataset.tip;
  const w=tip.offsetWidth,h=tip.offsetHeight;tip.style.left=Math.max(8,Math.min(innerWidth-w-8,e.clientX+14))+'px';tip.style.top=(e.clientY+h+24>innerHeight?e.clientY-h-12:e.clientY+18)+'px'});
document.addEventListener('scroll',()=>tip.hidden=true,true);

/* Ingreso: usuario, contraseña y código de 6 dígitos (Google Authenticator) */
const enc=s=>new TextEncoder().encode(s),hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''),deHex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16)),B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32=u=>{let b='',o='';for(const x of u)b+=x.toString(2).padStart(8,'0');for(let i=0;i<b.length;i+=5)o+=B32[parseInt(b.slice(i,i+5).padEnd(5,'0'),2)];return o};
const deB32=s=>{let b='';for(const c of s)b+=B32.indexOf(c).toString(2).padStart(5,'0');return Uint8Array.from(b.match(/.{8}/g),x=>parseInt(x,2))};
async function huella(clave,sal){const k=await crypto.subtle.importKey('raw',enc(clave),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:deHex(sal),iterations:210000},k,256))}
async function codigo(sec,paso){const k=await crypto.subtle.importKey('raw',deB32(sec),{name:'HMAC',hash:'SHA-1'},false,['sign']),m=new DataView(new ArrayBuffer(8));m.setUint32(0,Math.floor(paso/2**32));m.setUint32(4,paso>>>0);const s=new Uint8Array(await crypto.subtle.sign('HMAC',k,m.buffer)),o=s[19]&15;return String((((s[o]&127)<<24)|(s[o+1]<<16)|(s[o+2]<<8)|s[o+3])%1e6).padStart(6,'0')}
async function vale(sec,c){const p=Math.floor(Date.now()/30000);for(const d of[0,-1,1])if(await codigo(sec,p+d)===c)return true;return false}
const usr=s=>Motor.sin(s).replace(/\s+/g,' ');
let fallos=0,pausa=0;
function puerta(U){return new Promise(listo=>{
  const pf=$('pf'),pant=(html,fn)=>{pf.innerHTML=`<form autocomplete="on">${html}<p class="bad" id="g_err" role="alert" hidden></p><button class="pri" id="g_ok"></button></form>`;const f=pf.firstChild;$('g_ok').textContent=f.querySelector('[data-ok]').dataset.ok;f.querySelector('input')?.focus();
    f.onsubmit=async e=>{e.preventDefault();const m=t=>{$('g_err').textContent=t;$('g_err').hidden=false};if(Date.now()<pausa)return m('Demasiados intentos. Esperá un minuto.');$('g_ok').disabled=true;$('g_err').hidden=true;try{await fn(m)}catch(x){m('No se pudo continuar: '+(x&&x.code==='invalid_argument'?'tu acceso es de solo lectura. Pedí que te inviten como editor.':(x&&x.message)||'probá de nuevo.'))}if($('g_ok'))$('g_ok').disabled=false}};
  const mal=(m,t)=>{if(++fallos>=5){fallos=0;pausa=Date.now()+60000;t='Demasiados intentos. Esperá un minuto.'}m(t)};
  const entrar=()=>{try{sessionStorage.setItem('fich',yo+'|'+(Date.now()+36e6))}catch{}pf.innerHTML='';listo()};
  const COD='<label>Código de 6 dígitos<input class="cod" id="g_c" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label>',leer6=()=>$('g_c').value.replace(/\D/g,'');
  const pedirCodigo=u=>pant('<p data-ok="Entrar">Abrí Google Authenticator y escribí el código de Fichadas RRHH.</p>'+COD,async m=>{if(!await vale(u.sec,leer6()))return mal(m,'Ese código no es válido. Fijate que no haya cambiado.');entrar()});
  if(U)return pant('<label data-ok="Seguir">Usuario<input id="g_u" autocomplete="username" required></label><label>Contraseña<input id="g_p" type="password" autocomplete="current-password" required></label><p class="nota">Si la olvidaste, quien administra el sistema puede restablecerla desde Reglas.</p>',async m=>{if(usr($('g_u').value)!==usr(U.usuario)||await huella($('g_p').value,U.sal)!==U.hash)return mal(m,'Usuario o contraseña incorrectos.');fallos=0;pedirCodigo(U)});
  pant('<p data-ok="Seguir">Es tu primer ingreso. Elegí el usuario y la contraseña que quieras: no hace falta usar símbolos ni mayúsculas.</p><label>Usuario<input id="g_u" autocomplete="username" maxlength="60" required></label><label>Contraseña<input id="g_p" type="password" autocomplete="new-password" required></label><label>Repetí la contraseña<input id="g_p2" type="password" autocomplete="new-password" required></label>',async m=>{
    const nom=$('g_u').value.trim(),cl=$('g_p').value;if(!nom)return m('Escribí un usuario.');if(cl!==$('g_p2').value)return m('Las dos contraseñas no coinciden.');
    const sal=hex(crypto.getRandomValues(new Uint8Array(16))),u={usuario:nom,sal,hash:await huella(cl,sal),sec:b32(crypto.getRandomValues(new Uint8Array(20))),alta:new Date().toISOString()};
    const q=qrcode(0,'M');q.addData('otpauth://totp/'+encodeURIComponent('Fichadas RRHH:'+nom)+'?secret='+u.sec+'&issuer='+encodeURIComponent('Fichadas RRHH'),'Byte');q.make();
    pant(`<ol data-ok="Confirmar y entrar"><li>Abrí Google Authenticator en tu celular.</li><li>Tocá el signo más y escaneá este código.</li><li>Escribí los 6 dígitos que aparecen.</li></ol><div class="qr" role="img" aria-label="Código QR para Google Authenticator">${q.createSvgTag({cellSize:4,margin:0,scalable:true})}</div><details><summary>No puedo escanear</summary><p>Cargá esta clave a mano: <code>${u.sec.match(/.{1,4}/g).join(' ')}</code></p></details>`+COD,async m=>{if(!await vale(u.sec,leer6()))return mal(m,'Ese código no es válido. Esperá el siguiente y probá de nuevo.');await guardar('set','usuarios/'+yo,u);entrar()})})})}
async function usuarios(){return;const el=$('usu');if(!el||!user||!db||!await user.isOwner())return;try{const l=(await db.collection('usuarios').get()).docs;if($('usu'))$('usu').innerHTML='<h3 style="margin-top:36px">Usuarios</h3><p class="nota">Si alguien pierde el celular o la contraseña, restablecé su ingreso.</p>'+l.map(d=>`<div class="fer"><span>${esc(d.data().usuario)}${d.id===yo?' (vos)':''}</span><button data-a="resetU" data-id="${esc(d.id)}">Restablecer</button></div>`).join('')}catch{}}

/* Arranque */
let cola;const cambio=()=>{clearTimeout(cola);cola=setTimeout(()=>{if(!D.ok.config||!D.ok.personas||!D.ok.padron||!D.ok.dias)return;recalcular();pintar();revivir()},30)};
let vivo=null;function revivir(){if(!vivo||!D.ok.personas||!D.ok.dias)return;const v=vivo;vivo=null;if(v.f?.k==='corr')dCorregir(v.f.id,v.f.n,v.v);if(v.f?.k==='per')dPersona(v.f.id,v.v);if(v.f?.k==='comp')dCompletar(v.f.id,v.f.n)}
async function iniciar(prev){
  if(prev&&prev.S){Object.assign(S,prev.S);vivo=prev}
  window.claude?.hot?.snapshot?.(()=>{const v={};if(form)dlg.querySelectorAll('input,select').forEach(i=>v[i.id]=i.type==='checkbox'?i.checked:i.value);return{S:{...S,carg:null},f:form,v}});
  const tope=t=>{$('pf').innerHTML=`<form><p>${t}</p></form>`};
  if(!window.claude?.use)return tope('No se pudo abrir el sistema. Recargá la página.');
  const lento=setTimeout(()=>tope('Está tardando más de lo normal. Se sigue intentando: si no abre en un minuto, revisá la conexión.'),10000);
  claude.use('downloads').then(x=>{bajar=x;pintar()}).catch(()=>{});
  [db,user]=await Promise.all([claude.use('db').catch(()=>null),claude.use('user').catch(()=>null)]);yo=user&&await user.id();
  if(!db||!yo){clearTimeout(lento);return tope('No se pudo abrir el sistema. Recargá la página.')}
  escribe=await user.can('data.write')!==false;
  let ses=false;try{const[u,t]=(sessionStorage.getItem('fich')||'').split('|');ses=u===yo&&+t>Date.now()}catch{}
  let U;for(let k=0;U===undefined;k++)try{const s=await db.doc('usuarios/'+yo).get();U=s.exists?s.data():null}catch(e){if(k>5){clearTimeout(lento);return tope('No se pudo abrir el sistema. Recargá la página.')}await new Promise(o=>setTimeout(o,800*(k+1)))}
  clearTimeout(lento);if((!ses||!U)&&(escribe||U))await puerta(U);miCta=U||(await db.doc('usuarios/'+yo).get().then(s=>s.data()).catch(()=>null));try{const g=await db.doc('data/users/'+yo+'/gustos').get();if(g.exists)G={...g.data()}}catch{}vestir(G);$('puerta').hidden=true;conectar()}
function conectar(){
  const mal=()=>toast('Se perdió la conexión con los datos. Recargá la página.'),lento=setTimeout(()=>{if(!D.ok.dias)main.innerHTML='<div class="vacio"><h2>No se llega a los datos todavía</h2><p>Se sigue intentando. Revisá la conexión.</p></div>'},10000);
  const sub=(c,fn)=>db.collection(c).onSnapshot(s=>{fn(s.docs);if(!s.metadata.fromCache||s.docs.length)D.ok[c]=true;if(D.ok.dias)clearTimeout(lento);cambio()},mal);
  const junta=()=>D.personas=D.todas=new Map([...D.base,...D.indi]);
  sub('config',ds=>{for(const d of ds){const x=d.data();if(d.id==='reglas')D.cfg={...REGLAS,...x,feriados:{...(x.feriados||{})},citacion:{...(x.citacion||{})},jefes:{...(x.jefes||{})}};if(d.id==='nombres')leerMatriz(x);if(d.id==='alias')D.alias=x.a||{};if(d.id==='dudas'){D.dudas=x.d||{};D.hayDudas=true}if(d.id==='insumos')D.ins={...INS,...x};if(d.id==='carga')D.carga=x}if(!ds.some(d=>d.id==='carga'))D.carga=null;if(!ds.some(d=>d.id==='dudas')){D.dudas={};D.hayDudas=false}if(!ds.some(d=>d.id==='nombres'))leerMatriz(null);if(!ds.some(d=>d.id==='alias'))D.alias={}});
  sub('padron',ds=>{D.grupos=new Set(ds.map(d=>d.id));D.base=new Map(ds.flatMap(d=>Object.entries(d.data().p||{}).map(([k,p])=>[k,{...p,id:k}])));junta()});
  sub('personas',ds=>{D.indi=new Map(ds.map(d=>[d.id,{...d.data(),id:d.id}]));junta()});
  sub('dias',ds=>{D.crudo.dias=new Map(ds.map(d=>[d.id,d.data().m||{}]))});
  sub('insumos',ds=>{D.ent=new Map(ds.map(d=>[d.id,d.data().e||{}]))});
  sub('extras',ds=>{D.crudo.ex=new Map(ds.map(d=>[d.id,d.data().a||{}]))});
  sub('citas',ds=>{D.crudo.citas=new Map(ds.map(d=>[d.id,d.data().p||{}]))});
  sub('ajustes',async ds=>{D.crudo.aj=new Map(ds.map(d=>[d.id,norm(d.data())]));const ids=[...new Set(ds.map(d=>d.data().by).filter(x=>x&&!gente[x]))].slice(0,50);if(ids.length&&user)try{const p=await user.profiles(ids);for(const i of ids)gente[i]=p[i]?.name||''}catch{}});
}
Nube.entrar().then(()=>iniciar()).catch(e=>console.error(e));
}
