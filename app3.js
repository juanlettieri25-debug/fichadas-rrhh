/* Macheo con el Excel de RRHH: escribe solo entrada y salida dentro del archivo original.
   Se edita el XML de cada hoja, así fórmulas, colores, anchos y gráficos quedan como estaban. */
const Macheo=(()=>{
const M=Motor,sin=M.sin,NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const pal=s=>sin(s).replace(/[^a-z0-9ñ ]/g,' ').split(/\s+/).filter(Boolean);
// Empareja un nombre del Excel con una persona: exacto, probable (hay que confirmar) o ninguno
function emparejar(nombre,personas,alias={}){
  const a=pal(nombre),k=a.slice().sort().join(' ');if(!a.length)return{id:'',seg:0};
  if(alias[k]&&personas.some(p=>p.id===alias[k]))return{id:alias[k],seg:2};
  const ex=personas.filter(p=>pal(p.nombre).sort().join(' ')===k);if(ex.length===1)return{id:ex[0].id,seg:2};if(ex.length>1)return{id:'',seg:0};
  const pr=personas.filter(p=>{const b=pal(p.nombre),us=new Set();return a.every(x=>{const i=b.findIndex((y,j)=>!us.has(j)&&(y===x||(x.length>=3&&y.startsWith(x))||(y.length>=3&&x.startsWith(y))));if(i<0)return false;us.add(i);return true})});
  return pr.length===1?{id:pr[0].id,seg:1}:{id:'',seg:0};
}
const clave=n=>pal(n).sort().join(' ');
const COL={fecha:/^(fecha|date|dias?)$|fecha|^dia /,in:/entrada|ingreso|^entro$|hora (de )?ent/,out:/salida|egreso|^salio$|hora (de )?sal/,id:/^(id|legajo|nro\.? ?legajo|n[°º] ?legajo|pin)$|legajo/,nom:/nombre|apellido|empleado|persona/,obs:/observ|novedad|^estado$/};
const txt=c=>c?String(c.w??c.v??'').trim():'';
function fechaDe(c,per,wb1904){ // celda → número de día; acepta fecha, "24/12", "24/12/2026" o solo el día
  if(!c||c.v==null||c.v==='')return null;
  if(c.t==='d'){const d=c.v;return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5}
  if(c.t==='n'){if(c.v>=1&&c.v<=31&&Number.isInteger(c.v)&&!(c.z&&XLSX.SSF.is_date(c.z)&&c.v>31)){return enPer(c.v,null,per)}if(c.v>20000&&c.v<80000)return Math.floor(c.v)+(wb1904?1462:0)-25569;return null}
  const s=String(c.v).trim();let m=/(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);if(m)return Date.UTC(+m[1],m[2]-1,+m[3])/864e5;
  m=/(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?/.exec(s);if(m){if(m[3])return Date.UTC(+m[3]<100?2000+ +m[3]:+m[3],m[2]-1,+m[1])/864e5;return enPer(+m[1],+m[2],per)}
  m=/^\D*(\d{1,2})$/.exec(s);return m?enPer(+m[1],null,per):null}
function enPer(d,m,per){const v=[];for(let n=per.a;n<=per.b;n++){const x=new Date(n*864e5);if(x.getUTCDate()===d&&(m==null||x.getUTCMonth()+1===m))v.push(n)}return v.length===1?v[0]:null}
const minDe=c=>{if(!c||c.v==null||c.v==='')return null;if(c.t==='n'){const f=((c.v%1)+1)%1;return Math.round(f*1440)%1440}return M.t2m(String(c.v).trim())};

function analizar(buf,per,personas,alias){
  const wb=XLSX.read(buf,{cellNF:true,cellFormula:true}),w04=!!wb.Workbook?.WBProps?.date1904,hojas=[],salt=[];
  for(const nm of wb.SheetNames){
    const ws=wb.Sheets[nm];if(!ws['!ref'])continue;const R=XLSX.utils.decode_range(ws['!ref']),at=(r,c)=>c==null?undefined:ws[XLSX.utils.encode_cell({r,c})];
    let H=null;for(let r=R.s.r;r<=Math.min(R.e.r,R.s.r+25)&&!H;r++){const k={r};for(let c=R.s.c;c<=R.e.c;c++){const t=sin(txt(at(r,c)));if(!t)continue;if(/^fecha (de )?(ingreso|egreso|alta|baja|nac)/.test(t))continue;for(const q of['in','out','id','obs','fecha','nom'])if((k[q]==null||q==='fecha'&&/fecha/.test(t)&&!/fecha/.test(sin(txt(at(r,k.fecha)))))&&COL[q].test(t)){k[q]=c;break}}if(k.in!=null&&k.out!=null&&k.fecha!=null)H=k}
    if(!H){salt.push(nm);continue}
    const plana=H.id!=null||H.nom!=null,filas=[];let vacias=0,texto=0,nums=0;
    for(let r=H.r+1;r<=R.e.r;r++){
      if(sin(txt(at(r,R.s.c)))==='total'){if(plana)continue;break}if(!plana&&COL.in.test(sin(txt(at(r,H.in))))&&COL.out.test(sin(txt(at(r,H.out)))))break;
      const d=fechaDe(at(r,H.fecha),per,w04);if(d==null){if(++vacias>40)break;continue}vacias=0;
      const f={r,d,in:at(r,H.in),out:at(r,H.out),obs:at(r,H.obs)};
      for(const c of[f.in,f.out])if(c&&c.v!=null&&c.v!=='')c.t==='n'?nums++:minDe(c)!=null&&texto++;
      if(plana){f.id=M.normId(txt(at(r,H.id)));f.nom=txt(at(r,H.nom))}
      filas.push(f)}
    if(!filas.length){salt.push(nm);continue}
    let quien=nm;if(!plana&&!emparejar(nm,personas,alias).seg){for(let r=R.s.r;r<H.r;r++)for(let c=R.s.c;c<=R.e.c;c++){const t=txt(at(r,c)).replace(/^.*?(nombre|empleado|apellido)[^:]*:\s*/i,'');if(t&&emparejar(t,personas,alias).seg===2)quien=t}}
    const mg=ws['!merges']||[];hojas.push({tapada:(r,c)=>mg.some(m=>r>=m.s.r&&r<=m.e.r&&c>=m.s.c&&c<=m.e.c&&(r!==m.s.r||c!==m.s.c)),nm,H,plana,filas,texto:texto>nums,quien});
  }
  const grupos=new Map();
  for(const h of hojas){if(!h.plana){const k=clave(h.quien);if(!grupos.has(k))grupos.set(k,{k,nombre:h.quien,...emparejar(h.quien,personas,alias)});h.k=k}
    else for(const f of h.filas){const porId=f.id&&personas.some(p=>p.id===f.id);f.k=porId?'#'+f.id:clave((f.nom||'')+' '+(f.id||''));if(f.k&&!grupos.has(f.k)){const e=porId?{id:f.id,seg:2}:alias[f.k]?{id:alias[f.k],seg:2}:emparejar(f.nom||'',personas,alias);if(!porId&&f.id&&!alias[f.k])e.seg=Math.min(e.seg,1);grupos.set(f.k,{k:f.k,nombre:(f.nom||'')+(f.id?' ('+f.id+')':''),...e})}}}
  return{hojas,salt,grupos};
}
// Lista de celdas a escribir. hora(id,día) devuelve {in,out,obs} en minutos o null.
function plan(A,per,hora,pisar){
  const cel=[];let nuevas=0,igual=0,distintas=0,formulas=0;const dif=[];
  for(const h of A.hojas)for(const f of h.filas){
    if(f.d<per.a||f.d>per.b)continue;const g=A.grupos.get(h.plana?f.k:h.k);if(!g||!g.id)continue;const x=hora(g.id,f.d);if(!x)continue;
    for(const q of['in','out']){if(x[q]==null)continue;const c=f[q],v=((x[q]%1440)+1440)%1440;
      if(h.tapada(f.r,h.H[q]))continue;if(c&&(c.f||c.F)){formulas++;continue}const ya=minDe(c);
      if(c&&c.v!=null&&String(c.v).trim()!==''){if(ya===v){igual++;continue}distintas++;if(dif.length<200)dif.push({nombre:g.nombre,d:f.d,q,ya:txt(c),va:M.m2t(v)});if(!pisar)continue}else nuevas++;
      cel.push({hoja:h.nm,r:f.r,c:h.H[q],v,texto:h.texto})}
    if(x.obs&&h.H.obs!=null&&!(f.obs&&(f.obs.f||txt(f.obs))))cel.push({hoja:h.nm,r:f.r,c:h.H.obs,s:x.obs})}
  return{cel,nuevas,igual,distintas,formulas,dif};
}
async function escribir(buf,cel){
  const z=await JSZip.loadAsync(buf),P=new DOMParser(),S=new XMLSerializer();
  const leer=async p=>P.parseFromString(await z.file(p).async('string'),'application/xml'),guardar=(p,d)=>z.file(p,'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+S.serializeToString(d.documentElement));
  const wbx=await leer('xl/workbook.xml'),rel=await leer('xl/_rels/workbook.xml.rels'),sty=z.file('xl/styles.xml')?await leer('xl/styles.xml'):null,ruta={};
  const rels={};for(const r of rel.getElementsByTagName('*'))if(r.localName==='Relationship')rels[r.getAttribute('Id')]=r.getAttribute('Target');
  const tag=(d,n)=>[...d.getElementsByTagNameNS('*',n)];
  for(const s of tag(wbx,'sheet')){const t=rels[s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||s.getAttribute('r:id')];ruta[s.getAttribute('name')]=t.startsWith('/')?t.slice(1):'xl/'+t}
  // Estilo de hora: se clona el de la celda y solo se cambia el formato numérico si no era de hora
  const xfs=sty&&tag(sty,'cellXfs')[0],fm={};if(sty)for(const n of tag(sty,'numFmt'))fm[n.getAttribute('numFmtId')]=n.getAttribute('formatCode');const cache={};
  const conHora=s=>{if(!xfs)return s;s=s||'0';if(cache[s])return cache[s];const x=xfs.children[+s]||xfs.children[0],id=+x.getAttribute('numFmtId')||0;if((id>=18&&id<=22)||(id>=45&&id<=47)||/h/i.test((fm[id]||'').replace(/"[^"]*"|\[\$[^\]]*\]/g,'')))return cache[s]=s;const n=x.cloneNode(true);n.setAttribute('numFmtId','20');n.setAttribute('applyNumberFormat','1');xfs.appendChild(n);xfs.setAttribute('count',xfs.children.length);return cache[s]=String(xfs.children.length-1)};
  const por={};for(const c of cel)(por[c.hoja]??=[]).push(c);
  for(const nm in por){const p=ruta[nm],d=await leer(p),sd=tag(d,'sheetData')[0],rows=new Map([...sd.children].map(r=>[+r.getAttribute('r'),r])),pre=sd.prefix?sd.prefix+':':'';
    const ncol=ref=>{let n=0;for(const ch of ref.replace(/\d+/,''))n=n*26+ch.charCodeAt(0)-64;return n-1};
    for(const q of por[nm]){
      const R=q.r+1,ref=XLSX.utils.encode_cell({r:q.r,c:q.c});let row=rows.get(R);
      if(!row){row=d.createElementNS(NS,pre+'row');row.setAttribute('r',R);const sig=[...rows.keys()].filter(k=>k>R).sort((a,b)=>a-b)[0];sd.insertBefore(row,sig?rows.get(sig):null);rows.set(R,row)}
      let c=[...row.children].find(x=>x.getAttribute('r')===ref);
      if(!c){c=d.createElementNS(NS,pre+'c');c.setAttribute('r',ref);const arr=rows.get(R-1),up=arr&&[...arr.children].find(x=>x.getAttribute('r')===XLSX.utils.encode_cell({r:q.r-1,c:q.c}));if(up&&up.getAttribute('s'))c.setAttribute('s',up.getAttribute('s'));row.insertBefore(c,[...row.children].find(x=>ncol(x.getAttribute('r'))>q.c)||null)}
      while(c.firstChild)c.removeChild(c.firstChild);
      if(q.s!=null||q.texto){c.setAttribute('t','inlineStr');const i=d.createElementNS(NS,pre+'is'),t=d.createElementNS(NS,pre+'t');t.textContent=q.s??M.m2t(q.v);i.appendChild(t);c.appendChild(i)}
      else{c.removeAttribute('t');c.setAttribute('s',conHora(c.getAttribute('s')));const v=d.createElementNS(NS,pre+'v');v.textContent=String(q.v/1440);c.appendChild(v)}}
    guardar(p,d)}
  if(sty)guardar('xl/styles.xml',sty);
  let cp=tag(wbx,'calcPr')[0];if(!cp){cp=wbx.createElementNS(NS,'calcPr');const dn=tag(wbx,'definedNames')[0]||tag(wbx,'sheets')[0];dn.parentNode.insertBefore(cp,dn.nextSibling)}cp.setAttribute('fullCalcOnLoad','1');guardar('xl/workbook.xml',wbx);
  return z.generateAsync({type:'arraybuffer',compression:'DEFLATE'});
}
// Hora redondeada como se cuentan las extras: llegada a tiempo = su horario; tarde = bloque siguiente; salida = bloque anterior
function redondear(r,cfg){const B=Math.max(1,cfg.bloque),tp=r.aj&&r.aj.temp!=null?r.aj.temp:cfg.temprano;let i=r.in,o=r.out;if(i!=null)i=r.s&&i<=r.s.s+cfg.tolerancia&&(!tp||i>r.s.s-B)?r.s.s:Math.ceil(i/B)*B;if(o!=null)o=Math.floor(o/B)*B;return{in:i,out:o}}
return{emparejar,analizar,plan,escribir,redondear,clave};
})();
