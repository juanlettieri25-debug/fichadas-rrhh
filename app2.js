/* Motor de fichadas: lee el archivo, arma entrada y salida, calcula horas. No toca la pantalla. */
const Motor=(()=>{
const pad=n=>String(n).padStart(2,'0');
const dn=iso=>{const[y,m,d]=iso.split('-').map(Number);return Date.UTC(y,m-1,d)/864e5};
const iso=n=>new Date(n*864e5).toISOString().slice(0,10);
const dow=n=>(((n+4)%7)+7)%7; // 0 = domingo
const t2m=t=>{const m=/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?\s*m)?/i.exec(t||'');return m?(m[3]?+m[1]%12+(/^p/i.test(m[3])?12:0):+m[1])*60+ +m[2]:null};
const m2t=m=>{m=((m%1440)+1440)%1440;return pad(Math.floor(m/60))+':'+pad(m%60)};
const dur=m=>{m=Math.round(m);return Math.floor(m/60)+':'+pad(m%60)};
const normId=s=>{s=String(s??'').trim().replace(/^(\d+)\.0+$/,'$1');return /^\d+$/.test(s)?s.replace(/^0+(?=\d)/,''):s.replace(/[^\w-]/g,'')};
const REGLAS={tolerancia:10,repetidas:5,bloque:15,sabado:'13:00',temprano:false,pausas:false,vyc:4,corte:25,feriados:{},autoriza:true,citaExtra:false,citacion:{},jefes:{}};

function filas(txt){
  const ls=txt.replace(/^\uFEFF/,'').split(/\r?\n/).filter(l=>l.trim());
  const c=ch=>ls.slice(0,30).reduce((a,l)=>a+l.split(ch).length-1,0);
  const best=['\t',';',',','|'].map(ch=>[c(ch),ch]).sort((a,b)=>b[0]-a[0])[0];
  const sep=best[0]>=Math.min(ls.length,30)*.6?best[1]:null;
  return ls.map(l=>(sep?l.match(new RegExp(`(?:^|\\${sep})(?:\\s*"(?:[^"]|"")*"\\s*|[^\\${sep}]*)`,'g')).map((x,i)=>i||x[0]===sep?x.replace(sep,''):x):l.trim().replace(/(\d)\s+([ap])\.?\s*m\.?(?=\s|$)/gi,'$1$2m').split(/\s+/)).map(x=>x.trim().replace(/^"(.*)"$/,'$1')));
}
const reF=/(?:^|\s)(\d{1,4})[-\/.](\d{1,2})[-\/.](\d{1,4})(?=$|[\sT,])/, reH=/(\d{1,2}):(\d{2})(?::\d{2})?(?:\.\d+)?\s*(?:([ap])\.?\s*m\.?)?/gi;
const sin=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const esId=h=>/^(id|pin|legajo|codigo|ac[- ]?no\.?|nro\.?|numero|no\.?|n[°º]\.?)$|legajo|\bid\b|enroll|user ?id|person ?id|ac-no|emp.*(no|cod)|(nro|numero|n[°º]).*(usuario|empleado|tarjeta)/.test(h);
const esNom=h=>/nombre|name|apellido|^empleado$/.test(h);
const colId=h=>{const c=h.map((x,j)=>j).filter(j=>(esId(h[j])||/^en ?no\.?$/.test(h[j]))&&!/disposit|equipo|terminal|maquina|device|mchn/.test(h[j]));return c.find(j=>/legajo|ac[- ]?no|^en ?no|enroll|^pin$|(user|person) ?id|\bid\b.*(usuario|empleado|persona)/.test(h[j]))??c.find(j=>/\bid\b|emp/.test(h[j]))??c[0]??-1};
function encabezado(rs,otro){
  for(let i=0;i<Math.min(15,rs.length);i++){const h=rs[i].map(sin),k=colId(h);if(k>=0&&h.some((x,j)=>j!==k&&otro.test(x))&&!h.some(x=>reF.test(x)))return{i,h,id:k,nom:h.findIndex((x,j)=>j!==k&&esNom(x))}}
  return null;
}
function leer(rs){
  const H=encabezado(rs,/fecha|hora|date|time|marca|fichada|entrada/);
  const fuera=H?H.h.map(x=>/total|trabaj|horas|extra|turno|horario|normal|excep|ausen|jornada|durac|descanso|retardo|tardan|\blate|early|absent|work|\bot\b|overtime|duty|real/.test(x)||/tarde/.test(x)&&!/^(entrada|salida|ingreso|egreso)/.test(x)):[];
  const crudas=[],nombres={},varios={};let malas=0;const ejemplo=[];
  rs.forEach((r,i)=>{
    if(H&&i<=H.i)return;r=r.map((c,j)=>/^[ap]\.?\s*m\.?$/i.test(r[j+1]||'')?c+' '+r[j+1]:c);
    let f=null;const hs=[];let kF=-1;
    r.forEach((c,j)=>{
      if(H&&(j===H.id||j===H.nom||fuera[j]))return;
      const a=reF.exec(c);let resto=c;
      if(a&&!f){f=a;kF=j;resto=c.slice(a.index+a[0].length)}
      if(/^[\sT,]*(\d{1,2}:\d{2}(:\d{2})?(\.\d+)?\s*([ap]\.?\s*m\.?)?[\s,;\-]*)+$/i.test(resto))for(const m of resto.matchAll(reH)){let h=+m[1];const ap=(m[3]||'').toLowerCase();if(ap==='p'&&h<12)h+=12;if(ap==='a'&&h===12)h=0;if(h<24&&+m[2]<60)hs.push(h*60+ +m[2])}
    });
    let id=H?r[H.id]:r.slice(0,kF<0?r.length:kF).find(c=>/^\d{1,12}$/.test(c));
    id=normId(id);
    if(!f||!hs.length||!id){malas++;return}
    if(H&&H.nom>=0&&r[H.nom]){const n=r[H.nom],v=varios[id]??={};v[n]=(v[n]||0)+hs.length;if(!nombres[id]||v[n]>v[nombres[id]])nombres[id]=n}
    crudas.push({id,a:f[1],b:f[2],c:f[3],hs});
    if(ejemplo.length<3)ejemplo.push(r.filter(Boolean).join('  '));
  });
  // Fechas en día/mes salvo que el archivo demuestre lo contrario
  const cortas=crudas.filter(x=>x.a.length<3);
  const yy=new Date().getFullYear()%100,ymd=cortas.length&&cortas.every(x=>x.c.length<3&&Math.abs(x.a-yy)<2)&&cortas.some(x=>Math.abs(x.c-yy)>1),mdy=!ymd&&!cortas.some(x=>+x.a>12)&&cortas.some(x=>+x.b>12);
  const marcas=[],par=H&&H.h.some(x=>/salida|egreso|\bout\b/.test(x));
  for(const x of crudas){let y,m,d;if(x.a.length>2){y=+x.a;m=+x.b;d=+x.c}else{y=+x.c;if(y<100)y+=2000;[d,m]=mdy?[+x.b,+x.a]:[+x.a,+x.b];if(ymd){y=2000+ +x.a;m=+x.b;d=+x.c}}
    const t=Date.UTC(y,m-1,d);if(m<1||m>12||d<1||new Date(t).getUTCDate()!==d||y<2000||y>2100){malas++;continue}
    let k=0,q=-1;for(const h of x.hs){if(par&&h<q)k=1;q=h;marcas.push({id:x.id,d:t/864e5+k,m:h})}}
  return{marcas,nombres,varios,malas,mdy,ejemplo};
}
const lindo=s=>(s=String(s).trim(),s===s.toUpperCase()?s.toLowerCase().replace(/(^|[\s,'-])(\p{L})/gu,(m,a,b)=>a+b.toUpperCase()):s);
function leerPersonas(rs){
  const H=encabezado(rs,/nombre|name|apellido|empleado/);if(!H)return null;
  const col=re=>H.h.findIndex(x=>re.test(x)),cS=col(/sector|area|depart/),cE=col(/entrada|ingreso|desde/),cX=col(/salida|egreso|hasta/),cC=col(/^conv/),cN=col(/^t\.?n\.?$|noche/);if(H.h.some(x=>/fecha|dia trab/.test(x)))return null;
  return rs.slice(H.i+1).map(r=>({id:normId(r[H.id]),nombre:lindo(String(r[H.nom]??'').trim()),conv:cC>=0?String(r[cC]??'').trim():undefined,tn:cN>=0?!!String(r[cN]??'').trim():undefined,sector:cS>=0?String(r[cS]??'').trim():'',in:cE>=0&&t2m(r[cE])!=null?m2t(t2m(r[cE])):'',out:cX>=0&&t2m(r[cX])!=null?m2t(t2m(r[cX])):''})).filter(p=>p.id&&p.nombre);
}

// Si cambió de turno, hist guarda los horarios anteriores con su último día
const turno=(p,n)=>{if(!p||!p.hist)return p;const f=iso(n),v=p.hist.filter(x=>x.hasta>=f).sort((a,b)=>a.hasta<b.hasta?-1:1)[0];return v?{...p,...v}:p};
function horario(p,n,cfg){
  p=turno(p,n);if(!p||!p.in||!p.out)return null;
  const w=dow(n);if(!(p.dias||'0111110').charAt(w).match(/1/))return null;
  let a=p.in,b=p.out;if(w===6&&p.sin&&p.sout){a=p.sin;b=p.sout}
  const s=t2m(a);let e=t2m(b);if(e<=s)e+=1440;return{s,e};
}
// La jornada empieza en la mitad del descanso entre dos turnos (04:00 si no tiene horario)
const inicio=p=>{if(!p||!p.in||!p.out)return 180;const a=t2m(p.in),d=((t2m(p.out)-a+1440)%1440)||1440;return Math.round(a-(1440-d)/2)};
// Límite entre la jornada anterior y la de D, también cuando cambia de turno de un día al otro
const limite=(p,D,v)=>{const ef=n=>{const q=turno(p,n);return q&&dow(n)===6&&q.sin&&q.sout&&(q.dias||'')[6]==='1'?{...q,in:q.sin,out:q.sout}:q},b=ef(D),a=ef(D-1);if(!b||!b.in||!b.out||!a||!a.in||!a.out)return inicio(b);if(t2m(b.out)>t2m(b.in)&&t2m(a.out)>t2m(a.in)&&t2m(b.in)>=90)return Math.min(180,t2m(b.in)-90);const s=t2m(b.in),i=t2m(a.in),e=i+(((t2m(a.out)-i+1440)%1440)||1440)-1440;return s>e?Math.round((s+e)/2):v.some(t=>Math.abs(t-(D-1)*1440-i)<=180)?e+120:inicio(b)};
// Reparte las marcas de cada ID en jornadas. Un turno noche queda entero en el día en que empezó.
function indexar(dias,personas,cfg){
  const abs={};let min=Infinity,max=-Infinity;const con=new Set();
  for(const[f,x]of dias){const d=dn(f);for(const id in x){for(const t of x[id]){const m=t2m(t);if(m==null)continue;(abs[id]??=[]).push(d*1440+m)}if(x[id].length){con.add(d);if(d<min)min=d;if(d>max)max=d}}}
  const por={},ult={};let ultima=-Infinity;
  for(const id in abs){
    const v=abs[id].sort((a,b)=>a-b),o=por[id]={},u=ult[id]={},p=personas.get(id);let aD=0;let ant=-1e9;
    for(const t of v){if(t>ultima)ultima=t;if(t-ant<cfg.repetidas){u[aD]=t-aD*1440;continue}ant=t;let D=Math.floor(t/1440);if(t<D*1440+limite(p,D,v))D--;else if(t>=(D+1)*1440+limite(p,D+1,v))D++;aD=D;u[D]=t-D*1440;(o[D]??=[]).push(t-D*1440)}
  }
  return{por,ult,min,max,con,ultima};
}
function repartir(a,b,D,cfg){ // minutos fuera de horario: 50% o 100% según el momento
  let h50=0,h100=0;const sab=t2m(cfg.sabado)??780;
  while(a<b){const k=Math.floor(a/1440),n=D+k,fin=Math.min(b,(k+1)*1440),w=dow(n);
    if(cfg.feriados[iso(n)]||w===0)h100+=fin-a;
    else if(w===6){const c=k*1440+sab;h50+=Math.max(0,Math.min(fin,c)-a);h100+=Math.max(0,fin-Math.max(a,c))}
    else h50+=fin-a;
    a=fin}
  return{h50,h100};
}
function dia(p,id,D,ix,cfg,aj,ci){ // ci: citación de ese día, con su propio horario
  p=turno(p,D);
  const hs=aj&&aj.tipo==='horas'; // una corrección puede traer el turno que hizo ese día (tin, tout)
  const s=hs&&aj.tin&&aj.tout?horario({in:aj.tin,out:aj.tout,dias:'1111111'},D,cfg):ci?horario({in:ci.in,out:ci.out,dias:'1111111'},D,cfg):p&&dow(D)===6&&cfg.citacion[p.sector]?null:horario(p,D,cfg);
  const fer=cfg.feriados[iso(D)]||'',ms=(ix.por[id]||{})[D]||[];
  const r={id,D,s,fer,ms,in:null,out:null,h:0,nor:0,h50:0,h100:0,tarde:0,antes:0,previa:0,vyc:0,est:'',aj};
  if(aj&&!hs){r.est=ms.length>(aj.vistas||0)?'conflicto':'lic';return r}
  if(hs){const b=s||(p&&p.in?horario({...p,dias:'1111111'},D,cfg):null),noche=b&&b.e>1440;let a=t2m(aj.in),o=t2m(aj.out);
    if(noche&&a!=null&&Math.abs(a+1440-b.s)<Math.abs(a-b.s))a+=1440;else if(b&&a!=null&&b.s+1440-a<=180)a-=1440;if(a!=null&&o!=null)while(o<=a)o+=1440;r.in=a;r.out=o}
  else if(ms.length>=2){r.in=ms[0];r.out=Math.max(ms[ms.length-1],ix.ult[id][D])}
  else if(ms.length===1){const c=s||(p&&p.in?horario({...p,dias:'1111111'},D,cfg):null);if(c&&ms[0]>(c.s+c.e)/2)r.out=Math.max(ms[0],ix.ult[id][D]);else r.in=ms[0]}
  if(r.in==null&&r.out==null){
    r.est=fer?'feriado':!s?'franco':!ix.con.has(D)||D>ix.max||(D*1440+s.s+60>ix.ultima)?'nada':p.desde&&iso(D)<p.desde?'nada':'ausente';return r}
  if(s&&r.in!=null&&!fer&&r.in>s.s+cfg.tolerancia)r.tarde=r.in-s.s;
  if(r.out==null){const e=s?s.e:r.in+540;r.est=D*1440+e+30>ix.ultima?'turno':'sinsalida';return r}
  if(r.in==null){r.est='sinentrada';return r}
  const temp=hs&&aj.temp!=null?aj.temp:cfg.temprano,a=s&&!temp?Math.max(r.in,Math.min(s.s,r.out)):r.in;
  if(s&&!temp&&r.in<s.s)r.previa=s.s-r.in;
  // Tramos trabajados: uno solo, o varios si se descuentan las pausas marcadas
  let tr=[[a,r.out]];if(!hs&&cfg.pausas&&ms.length>=4&&ms.length%2===0){tr=[];for(let i=0;i<ms.length;i+=2)tr.push([Math.max(a,ms[i]),i+2>=ms.length?r.out:ms[i+1]])}
  for(const[x,y]of tr){if(y<=x)continue;r.h+=y-x;const ex=[];
    if(s&&!(ci&&cfg.citaExtra)){const na=Math.max(x,s.s),nb=Math.min(y,s.e);
      if(nb>na){let f=0;for(let k=Math.floor(na/1440);k*1440<nb;k++)if(cfg.feriados[iso(D+k)])f+=Math.min(nb,(k+1)*1440)-Math.max(na,k*1440);r.nor+=nb-na-f;r.h100+=f}
      if(x<s.s)ex.push([x,Math.min(s.s,y)]);if(y>s.e)ex.push([Math.max(x,s.e),y])
    }else ex.push([x,y]);
    for(const[c,d]of ex){const q=repartir(c,d,D,cfg);r.h50+=q.h50;r.h100+=q.h100}}
  if(s&&!fer&&r.out<s.e-cfg.tolerancia)r.antes=s.e-r.out;
  // El redondeo mira el total de extras del día y después lo reparte entre 50% y 100%
  const B=Math.max(1,cfg.bloque),tot=Math.floor((r.h50+r.h100)/B)*B,m50=r.h50%B,m100=r.h100%B;r.h50-=m50;r.h100-=m100;
  if(r.h50+r.h100<tot){if(m100>=m50)r.h100+=B;else r.h50+=B}
  r.vyc=r.h>=cfg.vyc*60?1:0;r.est='ok';
  if(!hs){
    if(r.h>14*60)r.est='largo';
    else if(cfg.pausas&&ms.length>2&&ms.length%2)r.est='impar';
    else if(s&&!fer&&Math.abs(r.in-s.s)>=150&&Math.abs(r.out-s.e)>=120&&(r.in>s.s)===(r.out>s.e))r.est='otroturno';
    else if(r.previa>=30)r.est='temprano';
    else if(r.antes>=30)r.est='antes'}
  return r;
}
function periodo(D,corte){ // período que contiene a D: del día siguiente al corte hasta el corte
  const x=new Date(D*864e5);let y=x.getUTCFullYear(),m=x.getUTCMonth();if(x.getUTCDate()>corte)m++;
  const ult=(y,m)=>new Date(Date.UTC(y,m+1,0)).getUTCDate(),f=(y,m)=>Date.UTC(y,m,Math.min(corte,ult(y,m)))/864e5;
  const pm=new Date(Date.UTC(y,m-1,1));
  return{a:f(pm.getUTCFullYear(),pm.getUTCMonth())+1,b:f(new Date(Date.UTC(y,m,1)).getUTCFullYear(),new Date(Date.UTC(y,m,1)).getUTCMonth())};
}
function sugerir(id,dias,noche){ // horario probable según sus marcas de lunes a viernes, con 10 minutos de margen
  const e=[],x=[],se=[],sx=[],w=[0,0,0,0,0,0,0];
  for(const[f,o]of dias){const d=dow(dn(f)),v=(o[id]||[]).map(t2m).sort((a,b)=>a-b);if(!v.length)continue;w[d]++;
    if(noche){for(const t of v)t>=900?e.push(t):t<=720&&x.push(t)}
    else if(d===6){if(v.length>1&&v[v.length-1]-v[0]>120){se.push(v[0]);sx.push(v[v.length-1])}}
    else if(d>0&&d<6){if(v.length>1&&v[v.length-1]-v[0]>180){e.push(v[0]);x.push(v[v.length-1])}else if(v.length===1&&v[0]<780)e.push(v[0])}}
  const med=v=>{v.sort((a,b)=>a-b);return v[Math.floor(v.length/2)]};
  const ent=v=>v.length?m2t(Math.ceil((med(v)-10)/30)*30):'',sal=v=>v.length?m2t(Math.floor((med(v)+10)/30)*30):'';
  const o={in:ent(e),out:sal(x),sin:'',sout:'',dias:noche?'1111110':w[6]>0&&w[6]>=Math.max(...w)/2?'0111111':'0111110'};
  if(o.dias==='0111111'&&se.length){o.sin=ent(se);o.sout=sal(sx);if((o.sin===o.in&&o.sout===o.out)||o.sin>=o.sout)o.sin=o.sout=''}
  return o;
}
return{pad,dn,iso,dow,t2m,m2t,dur,normId,REGLAS,filas,leer,leerPersonas,lindo,horario,turno,indexar,dia,periodo,sugerir,sin};
})();
if(typeof module!=='undefined')module.exports=Motor;
