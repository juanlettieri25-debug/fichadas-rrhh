/* Conexión de Fichadas RRHH con su base de datos: ingreso, permisos y cambios en vivo.
   Acá no hay datos ni claves secretas. La clave de abajo es pública: sin usuario habilitado y código de 6 dígitos, la base no muestra nada. */
const Nube = (() => {
  if (top !== self) { document.documentElement.innerHTML = ''; throw new Error('Esta página no se abre dentro de otra.'); }
  const URL_ = 'https://abwksrzvppgwpbraqgys.supabase.co', LLAVE = 'sb_publishable_HPyiSZC3LTfayRG-9G74og_UQ29q-sy', HORAS = 36e6, QUIETO = 36e5;
  const sb = supabase.createClient(URL_, LLAVE, { auth: { storage: sessionStorage, storageKey: 'fich-sesion', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), espera = ms => new Promise(o => setTimeout(o, ms));
  const norma = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
  const correo = async s => 'u' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('fichadas:' + norma(s))))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32) + '@fichadas.invalid';
  let yo = null, rol = null, nombre = '', gente = new Map();
  sb.auth.onAuthStateChange((e, s) => { if (e === 'SIGNED_OUT' && rol) salir('Se cerró la sesión. Entrá de nuevo.'); if (s) setTimeout(() => sb.realtime.setAuth(s.access_token), 0); });

  /* ---------- Ingreso ---------- */
  const marca = {
    ok() { try { const [u, t] = (sessionStorage.getItem('fich') || '').split('|'); return u === yo && +t > Date.now(); } catch { return false; } },
    poner(n) { try { if (n) sessionStorage.setItem('fich', yo + '|' + (Date.now() + HORAS)); } catch { } },
    sacar() { try { sessionStorage.removeItem('fich'); } catch { } }
  };
  const avisoDe = e => {
    const c = e?.code || '', m = e?.message || '';
    if (c === 'invalid_credentials') return 'Usuario o contraseña incorrectos.';
    if (c === 'mfa_verification_failed' || c === 'mfa_challenge_expired') return 'Ese código no es válido. Esperá el siguiente y probá de nuevo.';
    if (/rate_limit/.test(c) || e?.status === 429) return 'Demasiados intentos. Esperá unos minutos.';
    if (e?.name === 'AuthRetryableFetchError' || /fetch/i.test(m)) return 'No hay conexión. Revisá internet y probá de nuevo.';
    return e?.claro ? m : 'No se pudo continuar. Probá de nuevo.';
  };
  const claro = t => Object.assign(new Error(t), { claro: true });
  const va = r => { if (r.error) throw r.error; return r.data; };
  function pant(html, boton, fn) {
    const pf = $('pf');
    pf.innerHTML = `<form autocomplete="on">${html}<p class="bad" id="g_err" role="alert" hidden></p>${boton ? `<button class="pri" id="g_ok">${boton}</button>` : ''}</form>`;
    const f = pf.firstChild; f.querySelector('input')?.focus();
    f.onsubmit = async e => {
      e.preventDefault(); const b = $('g_ok'), er = $('g_err'); if (!b || b.disabled) return; b.disabled = true; er.hidden = true;
      try { await fn(); } catch (x) { if (er.isConnected) { er.textContent = avisoDe(x); er.hidden = false; } else console.error(x); }
      b.disabled = false;
    };
    return f;
  }
  const COD = '<label>Código de 6 dígitos<input class="cod" id="g_c" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label>';
  const leer6 = () => { const c = $('g_c').value.replace(/\D/g, ''); if (c.length !== 6) throw claro('El código tiene 6 números.'); return c; };
  const verificar = async factorId => { va(await sb.auth.mfa.challengeAndVerify({ factorId, code: leer6() })); const { data } = await sb.auth.getSession(); await sb.realtime.setAuth(data.session.access_token); };

  function ingreso(listo, aviso) {
    pant((aviso ? `<p role="status"><b>${esc(aviso)}</b></p>` : '') + '<label>Usuario<input id="g_u" autocomplete="username" maxlength="60" required></label><label>Contraseña<input id="g_p" type="password" autocomplete="current-password" maxlength="72" required></label><p class="nota">Tu usuario te lo da el área de Sistemas. Si olvidaste la contraseña o cambiaste de celular, pediles una nueva.</p>', 'Seguir', async () => {
      const u = $('g_u').value; va(await sb.auth.signInWithPassword({ email: await correo(u), password: $('g_p').value })); await segundo(listo, u.trim());
    });
  }
  async function segundo(listo, usuario) {
    const f = va(await sb.auth.mfa.listFactors()), ok = f.totp.find(x => x.status === 'verified');
    if (ok) return void pant('<p>Abrí Google Authenticator y escribí el código de Fichadas RRHH.</p>' + COD, 'Entrar', async () => { await verificar(ok.id); await habilitado(listo, true); });
    for (const x of f.all) if (x.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: x.id });
    const n = va(await sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'Fichadas RRHH', friendlyName: 'Celular' })), sec = n.totp.secret;
    const q = qrcode(0, 'M'); q.addData('otpauth://totp/' + encodeURIComponent('Fichadas RRHH:' + usuario) + '?secret=' + sec + '&issuer=' + encodeURIComponent('Fichadas RRHH'), 'Byte'); q.make();
    pant(`<ol><li>Abrí Google Authenticator en tu celular.</li><li>Tocá el signo más y escaneá este código.</li><li>Escribí los 6 números que aparecen.</li></ol><div class="qr" role="img" aria-label="Código QR para Google Authenticator">${q.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div><details><summary>No puedo escanear</summary><p>Cargá esta clave a mano: <code>${esc(sec.match(/.{1,4}/g).join(' '))}</code></p></details>` + COD, 'Confirmar y entrar', async () => { await verificar(n.id); await habilitado(listo, true); });
  }
  async function habilitado(listo, nuevo) {
    yo = (await sb.auth.getSession()).data.session.user.id;
    const x = va(await sb.rpc(nuevo ? 'fichadas_entrar' : 'fichadas_rol'));
    if (x !== 'sistemas' && x !== 'rrhh') { await sb.auth.signOut({ scope: 'local' }); marca.sacar(); return ingreso(listo, x === 'vencido' ? 'La contraseña que te dieron venció. Pedile una nueva a Sistemas.' : 'Ese usuario ya no está habilitado.'); }
    rol = x; document.documentElement.dataset.rol = rol; marca.poner(nuevo); $('pf').innerHTML = '<form><p>Abriendo…</p></form>'; listo();
  }
  async function salir(porque) { try { porque && sessionStorage.setItem('fich-aviso', porque); } catch { } rol = null; marca.sacar(); await sb.auth.signOut({ scope: 'local' }).catch(() => { }); location.reload(); }
  async function entrar() {
    if (/^#llave=/.test(location.hash)) history.replaceState(null, '', location.pathname);
    let aviso = ''; try { aviso = sessionStorage.getItem('fich-aviso') || ''; sessionStorage.removeItem('fich-aviso'); } catch { }
    await new Promise(async listo => {
      const s = (await sb.auth.getSession()).data.session; yo = s?.user.id || null;
      if (s && marca.ok() && (await sb.auth.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel === 'aal2') { try { return await habilitado(listo); } catch { } }
      if (s) await sb.auth.signOut({ scope: 'local' }); marca.sacar(); ingreso(listo, aviso);
    });
    for (let k = 0; ; k++) try { await Promise.all([traer(true), traerGente()]); break; } catch (e) { if (k > 4) { $('pf').innerHTML = '<form><p>No se llega a los datos. Revisá internet y recargá la página.</p></form>'; throw e; } await espera(1000 * (k + 1)); }
    enVivo();
    // Si nadie toca la pantalla durante una hora, se cierra sola
    let toque = Date.now(); for (const e of ['pointerdown', 'keydown', 'wheel']) addEventListener(e, () => toque = Date.now(), { passive: true, capture: true });
    setInterval(() => { if (Date.now() - toque > QUIETO || !marca.ok()) salir('Se cerró la sesión por seguridad. Entrá de nuevo.'); }, 20000);
  }

  /* ---------- Datos: una copia en memoria que se mantiene al día ---------- */
  const docs = new Map(), subs = []; let hasta = null, tanda = null; const sucias = new Set();
  const col = r => r.slice(0, r.lastIndexOf('/'));
  const foto = c => ({ docs: [...docs].filter(([r, x]) => !x.b && col(r) === c).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([r, x]) => ({ id: r.slice(c.length + 1), exists: true, data: () => x.d, metadata: { fromCache: false } })), metadata: { fromCache: false } });
  const avisar = c => { sucias.add(c); tanda ??= setTimeout(() => { tanda = null; const l = [...sucias]; sucias.clear(); for (const [q, f] of subs) if (l.includes(q)) f(foto(q)); }, 30); };
  function anotar(x) { const v = docs.get(x.ruta); if (x.cambio && (!hasta || x.cambio > hasta)) hasta = x.cambio; if (v && v.v >= x.version) return; docs.set(x.ruta, { d: x.datos, b: x.borrado, v: x.version }); avisar(col(x.ruta)); }
  async function traer(todo) {
    const desde = !todo && hasta ? new Date(Date.parse(hasta) - 60000).toISOString() : null;
    for (let i = 0; ; i += 500) { let q = sb.from('fichadas_docs').select('ruta,datos,version,borrado,cambio').order('ruta').range(i, i + 499); if (desde) q = q.gt('cambio', desde); const l = va(await q); l.forEach(anotar); if (l.length < 500) return; }
  }
  async function traerGente() {
    const l = va(await sb.from('fichadas_personal').select('uid,usuario,rol,alta,activado,ultimo,vence').order('alta')); gente = new Map(l.map(x => [x.uid, x])); nombre = gente.get(yo)?.usuario || nombre;
    const r = gente.get(yo)?.rol; if (rol && r !== rol && r !== undefined || rol && !gente.has(yo)) return location.reload();
    if ($('nu_l')) lista();
  }
  function enVivo() {
    let mal = 0; const pill = $('sinred');
    const pasar = async () => { try { await Promise.all([traer(), traerGente()]); mal = 0; } catch { mal++; } pill.hidden = !mal; };
    sb.channel('fichadas').on('postgres_changes', { event: '*', schema: 'public', table: 'fichadas_docs' }, p => p.new?.datos ? anotar(p.new) : pasar())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fichadas_personal' }, () => traerGente().catch(() => { })).subscribe(s => s === 'SUBSCRIBED' && pasar());
    setInterval(() => document.hidden || pasar(), 15000); addEventListener('online', pasar); document.addEventListener('visibilitychange', () => document.hidden || pasar());
  }
  const unir = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? unir(o[k], b[k]) : b[k]; return o; };
  async function escribir(op, ruta, datos) {
    if (ruta.startsWith('usuarios/')) return;
    datos = datos && JSON.parse(JSON.stringify(datos)); const v = docs.get(ruta), r = await sb.rpc('fichadas_guardar', { op, ruta, datos: datos ?? null });
    if (r.error) throw { code: ['42501', '22023', 'P0002'].includes(r.error.code) ? 'invalid_argument' : 'unavailable', message: r.error.code === '42501' ? 'Eso lo puede hacer solo Sistemas.' : 'No se pudo guardar. Revisá internet y probá de nuevo.' };
    if (ruta.startsWith('dias/') && op !== 'del' || op === 'upd' && (!v || v.v !== r.data - 1)) { const x = va(await sb.from('fichadas_docs').select('ruta,datos,version,borrado,cambio').eq('ruta', ruta).single()); return anotar(x); }
    anotar({ ruta, datos: op === 'del' ? {} : op === 'upd' ? unir(v.d, datos) : datos, borrado: op === 'del', version: r.data });
  }
  const db = {
    avisar: (hecho, archivo) => sb.rpc('fichadas_avisar', { hecho, archivo }).then(() => { }, () => { }),
    collection: c => ({ get: async () => foto(c), onSnapshot: f => { subs.push([c, f]); setTimeout(() => f(foto(c)), 0); } }),
    doc: r => ({ get: async () => { if (r === 'usuarios/' + yo) return { exists: true, data: () => ({ usuario: nombre }) }; const x = docs.get(r); return { exists: !!x && !x.b, data: () => x?.d }; }, set: d => escribir('set', r, d), update: d => escribir('upd', r, d), delete: () => escribir('del', r) })
  };
  const user = { id: async () => yo, isOwner: async () => false, can: async () => !!rol, profiles: async l => Object.fromEntries(l.map(i => [i, { name: gente.get(i)?.usuario || '' }])) };
  const downloads = { save: async ({ filename, data }) => { const a = document.createElement('a'), u = URL.createObjectURL(data); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); sb.rpc('fichadas_avisar', { hecho: 'descarga', archivo: filename }).then(() => { }, () => { }); } };

  /* ---------- Usuarios e historial ---------- */
  const ALC = { leer: 'solo leer', cargar: 'leer y cargar fichadas', mandar: 'solo mandar fichadas' }, API = URL_ + '/functions/v1/fichadas-api';
  const ROL = { sistemas: 'Sistemas', rrhh: 'Recursos Humanos' }, TZ = { timeZone: 'America/Argentina/Buenos_Aires' };
  const f1 = t => new Date(t).toLocaleDateString('es-AR', { ...TZ, weekday: 'long', day: 'numeric', month: 'long' }), h1 = t => new Date(t).toLocaleTimeString('es-AR', { ...TZ, hour: '2-digit', minute: '2-digit', hour12: false }), corta = f => (f || '').split('-').reverse().slice(0, 2).join('/');
  const PAL = 'mate luna tren rio sol pan flor nube faro lago nido pato roca vela miel hoja casa puma gato mapa tiza cobre trigo arena cerro delta fuego globo hielo isla jarra limon mango nieve olivo perla queso radio sauce tango uva viento yerba zorro barco campo dado eco fruta grillo horno iman jugo kiwi lana menta norte onda pino quena remo silla tela'.split(' ');
  const sugerir = () => { const a = crypto.getRandomValues(new Uint32Array(4)); return [0, 1, 2].map(i => PAL[a[i] % PAL.length]).join('-') + '-' + (100 + a[3] % 900); };
  async function pedir(o) {
    const { data } = await sb.auth.getSession(); let r;
    try { r = await fetch(URL_ + '/functions/v1/fichadas-alta', { method: 'POST', headers: { 'content-type': 'application/json', apikey: LLAVE, authorization: 'Bearer ' + data.session.access_token }, body: JSON.stringify(o) }); } catch { throw claro('No hay conexión. Probá de nuevo.'); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw claro(j.error || 'No se pudo completar. Probá de nuevo.'); await traerGente().catch(() => { }); historial();
  }
  function lista() {
    const el = $('nu_l'); if (!el || el.contains(document.activeElement) && document.activeElement.tagName === 'SELECT' || el.querySelector('[data-seguro]')) return;
    el.innerHTML = [...gente.values()].map(x => `<li><span class="nn"><b>${esc(x.usuario)}</b><small>${x.activado ? 'Último ingreso: ' + esc(f1(x.ultimo || x.activado)) + ', ' + h1(x.ultimo || x.activado) : Date.parse(x.vence) < Date.now() ? 'No entró a tiempo: dale una contraseña nueva' : 'Todavía no entró'}</small></span>${x.uid === yo ? `<span>${ROL[x.rol]} (vos)</span>` : `<select aria-label="Rango de ${esc(x.usuario)}" data-nrol="${esc(x.uid)}">${Object.entries(ROL).map(([k, t]) => `<option value="${k}"${k === x.rol ? ' selected' : ''}>${t}</option>`).join('')}</select><button type="button" data-nblan="${esc(x.uid)}">Nueva contraseña</button><button type="button" data-nquita="${esc(x.uid)}">Quitar</button>`}</li>`).join('');
  }
  const ficha = (tit, usuario, clave) => { const t = `Fichadas RRHH\nEnlace: ${location.origin + location.pathname}\nUsuario: ${usuario}\nContraseña: ${clave}`; const el = $('nu_d'); el.hidden = false; el.innerHTML = `<b>${esc(tit)}</b><p>Pasale estos datos. Cuando entre, va a escanear el código QR con Google Authenticator. Tiene 7 días para entrar por primera vez.</p><pre></pre><button type="button" id="nu_c">Copiar</button>`; el.querySelector('pre').textContent = t; $('nu_c').onclick = async () => { try { await navigator.clipboard.writeText(t); $('nu_c').textContent = 'Copiado'; } catch { getSelection().selectAllChildren(el.querySelector('pre')); } }; el.scrollIntoView({ block: 'nearest' }); };
  const enviar = (f, er, fn) => f.onsubmit = async e => { e.preventDefault(); const b = f.querySelector('.pri'); if (b.disabled) return; b.disabled = true; er.textContent = ''; try { await fn(); } catch (x) { er.textContent = avisoDe(x); } b.disabled = false; };
  const personaDe = id => { for (const [r, x] of docs) if (!x.b && (r === 'personas/' + id && x.d.nombre || r.startsWith('padron/') && x.d.p?.[id]?.nombre)) return r.startsWith('padron/') ? x.d.p[id].nombre : x.d.nombre; return 'ID ' + id; };
  const pl = (n, a, b) => n + ' ' + (n === 1 ? a : b);
  const DICE = {
    primer_ingreso: () => 'Entró por primera vez y vinculó su celular', ingreso: () => 'Entró al sistema', clave: () => 'Cambió su contraseña',
    marcas: d => 'Sumó ' + pl(+d.nuevas || 0, 'fichada', 'fichadas') + ' del ' + (d.ids || []).map(corta).join(', '),
    carga: d => `Cargó la bajada ${d.archivo || ''}, del ${corta(d.desde)} al ${corta(d.hasta)}: ` + (+d.nuevas ? pl(+d.nuevas, 'fichada nueva', 'fichadas nuevas') : 'ya estaba todo guardado'),
    vacaciones: d => d.archivo || 'Cambió vacaciones',
    eliminado: d => 'Eliminó de las listas a ' + (d.archivo || ''), recuperado: d => 'Recuperó a ' + (d.archivo || ''),
    descarga: d => 'Descargó ' + (d.archivo || 'un archivo'),
    correccion: d => `Corrigió a ${personaDe(d.id)} el ${corta(d.fecha)}` + (d.in || d.out ? `: ${d.in || 'sin entrada'} a ${d.out || 'sin salida'}` : ''), correccion_quitada: d => `Quitó la corrección de ${personaDe(d.id)} del ${corta(d.fecha)}`,
    personas: d => { const l = d.ids || []; return l.length > 3 ? `Agregó o cambió datos de ${l.length} personas` : 'Agregó o cambió datos de ' + l.map(personaDe).join('; '); },
    reglas: () => 'Cambió las reglas o la lista de insumos', insumos: () => 'Registró entregas de insumos', extras: d => 'Resolvió horas extra del ' + (d.ids || []).map(corta).join(', '), citas: d => 'Armó la citación del ' + (d.ids || []).map(corta).join(', '), borrado: d => `Borró ${pl((d.ids || []).length, 'registro', 'registros')} del sistema`,
    clave_nueva: d => `Creó la clave de integración ${d.nombre} (${ALC[d.alcance]})`, clave_quitada: d => `Anuló la clave de integración ${d.nombre}`, api_carga: d => 'Mandó ' + pl(+d.nuevas || 0, 'fichada nueva', 'fichadas nuevas'),
    usuario_nuevo: d => `Creó el usuario ${d.usuario} (${ROL[d.rol]})`, usuario_rol: d => `Pasó a ${d.usuario} a ${ROL[d.rol]}`, usuario_blanqueado: d => `Le dio una contraseña nueva a ${d.usuario}`, usuario_quitado: d => `Quitó el usuario ${d.usuario}`
  };
  let vuelta = 0;
  async function historial(antes) {
    const el = $('nh_l'); if (!el) return; const v = ++vuelta, r = await sb.rpc('fichadas_historial', { antes: antes || null, quien: $('nh_q').value || null, hecho: $('nh_h').value || null });
    if (v !== vuelta || !el.isConnected) return; if (r.error) { el.innerHTML = '<p>No se pudo leer el historial. Probá de nuevo.</p>'; return; }
    if (!antes) { el.innerHTML = ''; el.dataset.dia = ''; }
    let h = ''; for (const x of r.data) { const d = f1(x.cuando); if (d !== el.dataset.dia) { h += `<h4>${esc(d[0].toUpperCase() + d.slice(1))}</h4>`; el.dataset.dia = d; } h += `<div class="nh"><time>${h1(x.cuando)}</time><b>${esc(x.usuario)}</b><span>${esc((DICE[x.que] || (() => x.que))(x.det || {}))}</span></div>`; }
    el.insertAdjacentHTML('beforeend', h || (antes ? '' : '<p>Todavía no hay nada para mostrar.</p>')); $('nh_m').hidden = r.data.length < 40; $('nh_m').onclick = () => historial(r.data.at(-1).n);
  }
  const claveHtml = t => `<section>${t ? '<h3>Mi contraseña</h3>' : ''}<form id="nc_f"><div class="nf"><label>Contraseña actual<input id="nc_a" type="password" autocomplete="current-password" maxlength="72" required></label><label>Contraseña nueva<input id="nc_n" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></label><label>Repetí la nueva<input id="nc_r" type="password" autocomplete="new-password" maxlength="72" required></label></div><p class="nota">8 letras o números como mínimo. No hacen falta símbolos.</p><button class="pri">Cambiar</button><p id="nc_e" role="status"></p></form></section>`;
  async function claves() {
    const r = await sb.rpc('fichadas_claves'), el = $('nk_l'); if (!el) return;
    el.innerHTML = r.error ? '<li>No se pudieron leer las claves.</li>' : r.data.map(x => `<li><span class="nn"><b>${esc(x.nombre)}</b><small>${{ cargar: 'Lee y carga fichadas', mandar: 'Solo manda fichadas' }[x.alcance] || 'Solo lee'}. Creada por ${esc(x.creador || 'alguien que ya no está')}. ${x.ultima ? 'Último uso: ' + esc(f1(x.ultima)) + ', ' + h1(x.ultima) : 'Todavía sin uso'}</small></span><button type="button" data-nk="${esc(x.id)}">Anular</button></li>`).join('') || '<li>No hay ninguna clave: la API está cerrada.</li>';
  }
  function copia() {
    const o = {}; for (const [r, x] of [...docs].sort((a, b) => a[0] < b[0] ? -1 : 1)) if (!x.b && !r.startsWith('data/')) o[r] = x.d;
    const f = new Date().toLocaleDateString('sv-SE', TZ); downloads.save({ filename: `Copia Fichadas RRHH ${f}.json`, data: new Blob([JSON.stringify({ sistema: 'Fichadas RRHH', hecha: new Date().toISOString(), docs: o })], { type: 'application/json' }) });
  }
  function vista(m) {
    const jefe = rol === 'sistemas';
    m.innerHTML = `<div class="barra"><h2>${jefe ? 'Usuarios e historial' : 'Mi contraseña'}</h2></div>` + (jefe ? `<section><h3>Usuarios</h3><p class="nota">Solo Sistemas puede crear usuarios, dar contraseñas nuevas y ver el historial. Recursos Humanos usa todo lo demás.</p><ul class="nu" id="nu_l"></ul><p id="nu_e" role="status"></p><div class="nd" id="nu_d" hidden></div><h3>Crear un usuario</h3><form id="nu_f"><div class="nf"><label>Usuario<input id="nu_u" autocomplete="off" maxlength="60" placeholder="Por ejemplo, Laura" required></label><label>Contraseña para el primer ingreso<input id="nu_p" autocomplete="off" minlength="8" maxlength="72" required></label><label>Rango<select id="nu_g"><option value="rrhh">Recursos Humanos</option><option value="sistemas">Sistemas</option></select></label></div><button class="pri">Crear usuario</button><p id="nu_x" role="status"></p></form></section><section><h3>Historial</h3><div class="nf"><label>Quién<select id="nh_q"></select></label><label>Qué<select id="nh_h"><option value="">Todo</option><option value="carga">Bajadas cargadas</option><option value="descarga">Descargas</option><option value="correccion">Correcciones</option><option value="vacaciones">Vacaciones</option><option value="eliminado">Eliminados</option><option value="ingreso">Ingresos</option><option value="api_carga">Integraciones</option></select></label></div><div id="nh_l"></div><button type="button" id="nh_m" hidden>Ver más</button></section><section><h3>Integraciones (API)</h3><p class="nota">Para conectar otro sistema con las fichadas. Cada sistema lleva su propia clave, y la podés anular cuando quieras. Dirección: <b class="dir">${esc(API)}</b></p><ul class="nu" id="nk_l"></ul><div class="nd" id="nk_d" hidden></div><form id="nk_f"><div class="nf"><label>¿Para qué sistema es?<input id="nk_n" autocomplete="off" maxlength="60" placeholder="Por ejemplo, Entregar" required></label><label>¿Qué puede hacer?<select id="nk_g"><option value="leer">Solo leer</option><option value="cargar">Leer y cargar fichadas</option><option value="mandar">Solo mandar (para Iniciar)</option></select></label></div><button class="pri">Crear clave</button><p id="nk_e" role="status"></p></form></section><section><h3>Copia de seguridad</h3><p class="nota">Baja todas las fichadas, personas, correcciones y reglas en un archivo. Tiene datos de empleados: guardalo en un lugar privado.</p><button type="button" id="nb">Descargar copia de los datos</button></section>` : '') + claveHtml(jefe);
    enviar($('nc_f'), $('nc_e'), async () => {
      const n = $('nc_n').value; if (n !== $('nc_r').value) throw claro('Las dos contraseñas nuevas no coinciden.'); if (n === $('nc_a').value) throw claro('La nueva tiene que ser distinta de la actual.');
      const aparte = supabase.createClient(URL_, LLAVE, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'fich-aparte' } }), k = await aparte.auth.signInWithPassword({ email: await correo(nombre), password: $('nc_a').value });
      if (k.error) throw k.error.code === 'invalid_credentials' ? claro('La contraseña actual no es esa.') : k.error; await aparte.auth.signOut({ scope: 'local' });
      const u = await sb.auth.updateUser({ password: n }); if (u.error) throw u.error.code === 'weak_password' ? claro('Esa contraseña es muy fácil de adivinar. Probá con otra.') : u.error;
      sb.rpc('fichadas_avisar', { hecho: 'clave' }).then(() => { }, () => { }); $('nc_f').reset(); $('nc_e').textContent = 'Listo, contraseña cambiada.';
    });
    if (!jefe) return;
    claves(); $('nb').onclick = copia;
    enviar($('nk_f'), $('nk_e'), async () => {
      const n = $('nk_n').value.trim(); if (!n) throw claro('Escribí para qué sistema es.'); const r = await sb.rpc('fichadas_clave_nueva', { nombre: n, alcance: $('nk_g').value }); if (r.error) throw claro(r.error.message === 'lleno' ? 'Ya hay 20 claves. Anulá alguna antes.' : 'No se pudo crear la clave. Probá de nuevo.');
      const el = $('nk_d'); el.hidden = false; el.innerHTML = `<b>Clave de ${esc(n)}</b><p>Copiala ahora: no se vuelve a mostrar. ${$('nk_g').value === 'mandar' ? 'Quien la tenga puede mandar fichadas' : 'Quien la tenga puede ver los datos'}, así que no la mandes por chat ni la pongas en una página web.</p><pre></pre><button type="button">Copiar</button>`; el.querySelector('pre').textContent = r.data; const b = el.querySelector('button'); b.onclick = async () => { try { await navigator.clipboard.writeText(r.data); b.textContent = 'Copiada'; } catch { getSelection().selectAllChildren(el.querySelector('pre')); } }; $('nk_n').value = ''; claves(); historial();
    });
    $('nk_l').onclick = async e => { const b = e.target.closest('[data-nk]'); if (!b) return; if (!b.dataset.seguro) { b.dataset.seguro = 1; b.textContent = '¿Seguro? Anular'; return; } b.disabled = true; const r = await sb.rpc('fichadas_clave_quitar', { cual: b.dataset.nk }); $('nk_e').textContent = r.error ? 'No se pudo anular. Probá de nuevo.' : 'Clave anulada.'; $('nk_d').hidden = true; claves(); historial(); };
    $('nu_p').value = sugerir(); lista(); $('nh_q').innerHTML = '<option value="">Todos</option>' + [...gente.values()].map(x => `<option value="${esc(x.uid)}">${esc(x.usuario)}</option>`).join(''); $('nh_q').onchange = $('nh_h').onchange = () => historial(); historial();
    enviar($('nu_f'), $('nu_x'), async () => { const usuario = $('nu_u').value.trim(), clave = $('nu_p').value; await pedir({ accion: 'crear', usuario, clave, rol: $('nu_g').value }); ficha('Usuario creado', usuario, clave); $('nu_u').value = ''; $('nu_p').value = sugerir(); });
    const di = t => { if ($('nu_e')) $('nu_e').textContent = t; };
    $('nu_l').onchange = async e => { const s = e.target.closest('[data-nrol]'); if (!s) return; e.stopPropagation(); s.blur(); try { await pedir({ accion: 'rol', quien: s.dataset.nrol, rol: s.value }); di('Rango cambiado.'); } catch (x) { lista(); di(avisoDe(x)); } };
    $('nu_l').onclick = async e => {
      const b = e.target.closest('[data-nblan],[data-nquita]'); if (!b) return; const q = b.dataset.nblan || b.dataset.nquita, x = gente.get(q);
      if (!b.dataset.seguro) { const t = b.textContent; b.dataset.seguro = 1; b.textContent = b.dataset.nquita ? '¿Seguro? Quitar' : '¿Seguro? Va a volver a escanear el QR'; setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.seguro; b.textContent = t; } }, 6000); return; }
      b.disabled = true; try { if (b.dataset.nquita) { const k = ((await sb.rpc('fichadas_claves')).data || []).filter(c => c.por === q); await pedir({ accion: 'quitar', quien: q }); di('Usuario quitado.' + (k.length ? ' Había creado ' + pl(k.length, 'clave', 'claves') + ' de integración (' + k.map(c => c.nombre).join(', ') + '): si las conocía, anulalas más abajo.' : '')); claves(); } else { const clave = sugerir(); await pedir({ accion: 'blanquear', quien: q, clave }); ficha('Contraseña nueva', x.usuario, clave); } } catch (y) { di(avisoDe(y)); } delete b.dataset.seguro; b.disabled = false; lista();
    };
  }
  window.claude = { use: async n => ({ db, user, downloads })[n] ?? null };
  return { entrar, vista };
})();
