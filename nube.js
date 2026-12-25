/* Conexión de Fichadas RRHH con su base de datos: ingreso, permisos y cambios en vivo.
   Acá no hay datos ni claves secretas. La clave de abajo es pública: sin usuario habilitado y código de 6 dígitos, la base no muestra nada. */
const Nube = (() => {
  const URL_ = 'https://abwksrzvppgwpbraqgys.supabase.co', LLAVE = 'sb_publishable_HPyiSZC3LTfayRG-9G74og_UQ29q-sy', HORAS = 36e6;
  const sb = supabase.createClient(URL_, LLAVE, { auth: { storage: sessionStorage, storageKey: 'fich-sesion', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), espera = ms => new Promise(o => setTimeout(o, ms));
  const norma = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
  const correo = async s => 'u' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('fichadas:' + norma(s))))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32) + '@fichadas.invalid';
  let yo = null, rol = null, nombre = '', gente = new Map();
  sb.auth.onAuthStateChange((e, s) => { if (s) setTimeout(() => sb.realtime.setAuth(s.access_token), 0); });

  /* ---------- Ingreso ---------- */
  const marca = {
    ok() { try { const [u, t] = (sessionStorage.getItem('fich') || '').split('|'); return u === yo && +t > Date.now(); } catch { return false; } },
    poner() { try { sessionStorage.setItem('fich', yo + '|' + (Date.now() + HORAS)); } catch { } },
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
  const vuelve = '<p><button type="button" class="lk" id="g_alt"></button></p>';
  const verificar = async factorId => { va(await sb.auth.mfa.challengeAndVerify({ factorId, code: leer6() })); const { data } = await sb.auth.getSession(); await sb.realtime.setAuth(data.session.access_token); };

  function ingreso(listo) {
    pant('<label>Usuario<input id="g_u" autocomplete="username" maxlength="60" required></label><label>Contraseña<input id="g_p" type="password" autocomplete="current-password" required></label>' + vuelve, 'Seguir', async () => {
      const u = $('g_u').value; va(await sb.auth.signInWithPassword({ email: await correo(u), password: $('g_p').value })); await segundo(listo, u.trim());
    });
    $('g_alt').textContent = 'Es mi primer ingreso'; $('g_alt').onclick = () => alta(listo);
  }
  function alta(listo, llave) {
    pant(`<p>${llave ? 'Vas a crear el usuario que administra el sistema.' : 'Es tu primer ingreso.'} Elegí tu usuario y una contraseña de 6 letras o números como mínimo. No hacen falta símbolos ni mayúsculas.</p><label>Usuario<input id="g_u" autocomplete="username" maxlength="60" required></label><label>Contraseña<input id="g_p" type="password" autocomplete="new-password" minlength="6" maxlength="72" required></label><label>Repetí la contraseña<input id="g_p2" type="password" autocomplete="new-password" required></label>` + vuelve, 'Seguir', async () => {
      const usuario = $('g_u').value.trim(), clave = $('g_p').value;
      if (!norma(usuario)) throw claro('Escribí un usuario.'); if (clave !== $('g_p2').value) throw claro('Las dos contraseñas no coinciden.');
      const r = await fetch(URL_ + '/functions/v1/fichadas-alta', { method: 'POST', headers: { 'content-type': 'application/json', apikey: LLAVE }, body: JSON.stringify({ usuario, clave, llave }) }), j = await r.json().catch(() => ({}));
      if (!r.ok) throw claro(j.error || 'No se pudo crear el usuario. Probá de nuevo.');
      va(await sb.auth.signInWithPassword({ email: await correo(usuario), password: clave })); await segundo(listo, usuario);
    });
    $('g_alt').textContent = 'Ya tengo usuario'; $('g_alt').onclick = () => ingreso(listo);
  }
  async function segundo(listo, usuario) {
    const f = va(await sb.auth.mfa.listFactors()), ok = f.totp.find(x => x.status === 'verified');
    if (ok) return void pant('<p>Abrí Google Authenticator y escribí el código de Fichadas RRHH.</p>' + COD, 'Entrar', async () => { await verificar(ok.id); await habilitado(listo); });
    for (const x of f.all) if (x.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: x.id });
    const n = va(await sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'Fichadas RRHH', friendlyName: 'Celular' })), sec = n.totp.secret;
    const q = qrcode(0, 'M'); q.addData('otpauth://totp/' + encodeURIComponent('Fichadas RRHH:' + usuario) + '?secret=' + sec + '&issuer=' + encodeURIComponent('Fichadas RRHH'), 'Byte'); q.make();
    pant(`<ol><li>Abrí Google Authenticator en tu celular.</li><li>Tocá el signo más y escaneá este código.</li><li>Escribí los 6 números que aparecen.</li></ol><div class="qr" role="img" aria-label="Código QR para Google Authenticator">${q.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div><details><summary>No puedo escanear</summary><p>Cargá esta clave a mano: <code>${esc(sec.match(/.{1,4}/g).join(' '))}</code></p></details>` + COD, 'Confirmar y entrar', async () => { await verificar(n.id); await habilitado(listo); });
  }
  async function habilitado(listo) {
    yo = (await sb.auth.getSession()).data.session.user.id;
    for (let dicho = false; ;) {
      const r = await sb.rpc('fichadas_rol');
      if (r.error) { if (!dicho) throw r.error; }
      else if (r.data && r.data !== 'pendiente') { rol = r.data; break; }
      else if (!r.data) { await sb.auth.signOut({ scope: 'local' }); marca.sacar(); ingreso(listo); $('g_err').textContent = 'Ese usuario ya no está habilitado.'; $('g_err').hidden = false; return; }
      else if (!dicho) { dicho = true; pant('<p><b>Tu usuario ya está creado.</b></p><p>Falta que quien administra el sistema te habilite. Dejá esta pantalla abierta: vas a entrar solo apenas lo haga.</p>' + vuelve); $('g_alt').textContent = 'Salir'; $('g_alt').onclick = salir; }
      await espera(5000);
    }
    marca.poner(); $('pf').innerHTML = '<form><p>Abriendo…</p></form>'; listo();
  }
  async function salir() { marca.sacar(); await sb.auth.signOut({ scope: 'local' }); location.reload(); }
  async function entrar() {
    const llave = /^#llave=([\w-]{20,})$/.exec(location.hash)?.[1]; if (llave) history.replaceState(null, '', location.pathname);
    await new Promise(async listo => {
      const s = (await sb.auth.getSession()).data.session; yo = s?.user.id || null;
      if (s && !llave && marca.ok() && (await sb.auth.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel === 'aal2') { try { return await habilitado(listo); } catch { } }
      if (s) await sb.auth.signOut({ scope: 'local' }); marca.sacar(); llave ? alta(listo, llave) : ingreso(listo);
    });
    for (let k = 0; ; k++) try { await Promise.all([traer(true), traerGente()]); break; } catch (e) { if (k > 4) { $('pf').innerHTML = '<form><p>No se llega a los datos. Revisá internet y recargá la página.</p></form>'; throw e; } await espera(1000 * (k + 1)); }
    enVivo();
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
    const l = va(await sb.from('fichadas_personal').select('uid,usuario,rol,alta').order('alta')); gente = new Map(l.map(x => [x.uid, x])); nombre = gente.get(yo)?.usuario || nombre;
    const r = gente.get(yo)?.rol; if (rol && r !== rol && r !== undefined || rol && !gente.has(yo)) return location.reload();
    esperan(); if ($('usu')?.dataset.nube) usuarios($('usu'));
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
    if (ruta.startsWith('usuarios/')) return permiso(ruta.slice(9), 'quitar');
    datos = datos && JSON.parse(JSON.stringify(datos)); const v = docs.get(ruta), r = await sb.rpc('fichadas_guardar', { op, ruta, datos: datos ?? null });
    if (r.error) throw { code: ['42501', '22023', 'P0002'].includes(r.error.code) ? 'invalid_argument' : 'unavailable', message: r.error.code === '42501' ? 'No tenés permiso para cambiar esto.' : 'No se pudo guardar. Revisá internet y probá de nuevo.' };
    if (op === 'upd' && (!v || v.v !== r.data - 1)) { const x = va(await sb.from('fichadas_docs').select('ruta,datos,version,borrado,cambio').eq('ruta', ruta).single()); return anotar(x); }
    anotar({ ruta, datos: op === 'del' ? {} : op === 'upd' ? unir(v.d, datos) : datos, borrado: op === 'del', version: r.data });
  }
  const db = {
    collection: c => ({ get: async () => foto(c), onSnapshot: f => { subs.push([c, f]); setTimeout(() => f(foto(c)), 0); } }),
    doc: r => ({ get: async () => { if (r === 'usuarios/' + yo) return { exists: true, data: () => ({ usuario: nombre }) }; const x = docs.get(r); return { exists: !!x && !x.b, data: () => x?.d }; }, set: d => escribir('set', r, d), update: d => escribir('upd', r, d), delete: () => escribir('del', r) })
  };
  const user = { id: async () => yo, isOwner: async () => rol === 'admin', can: async () => rol === 'cargar' || rol === 'admin', profiles: async l => Object.fromEntries(l.map(i => [i, { name: gente.get(i)?.usuario || '' }])) };
  const downloads = { save: async ({ filename, data }) => { const a = document.createElement('a'), u = URL.createObjectURL(data); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); } };

  /* ---------- Usuarios: habilitar y quitar (solo quien administra) ---------- */
  const ROL = { pendiente: 'Sin habilitar', ver: 'Puede ver', cargar: 'Puede cargar y corregir', admin: 'Administra' };
  async function permiso(quien, p) { const r = await sb.rpc('fichadas_permiso', { quien, permiso: p }); if (r.error) throw { code: 'invalid_argument', message: r.error.code === '22023' ? r.error.message : 'No se pudo cambiar el permiso.' }; await traerGente(); }
  function esperan() { const n = rol === 'admin' ? [...gente.values()].filter(x => x.rol === 'pendiente').length : 0; $('esperan').hidden = !n; $('esperanT').textContent = n === 1 ? '1 persona espera que la habilites.' : n + ' personas esperan que las habilites.'; }
  function usuarios(el) {
    if (rol !== 'admin') return; el.dataset.nube = 1; if (el.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return;
    el.innerHTML = '<h3 style="margin-top:36px">Usuarios</h3><p class="nota">Cada persona crea su usuario desde el mismo enlace. Acá elegís qué puede hacer. Si alguien olvidó la contraseña o cambió de celular, quitalo y que lo cree de nuevo.</p><ul class="nu">' + [...gente.values()].map(x => `<li><b>${esc(x.usuario)}</b>${x.uid === yo ? '<span>Administra (vos)</span>' : `<select aria-label="Permiso de ${esc(x.usuario)}" data-nrol="${x.uid}">${Object.entries(ROL).map(([k, t]) => `<option value="${k}"${k === x.rol ? ' selected' : ''}>${t}</option>`).join('')}</select><button type="button" data-nquita="${x.uid}">Quitar</button>`}</li>`).join('') + '</ul><p id="nu_r" role="status"></p>';
    const di = t => { if ($('nu_r')) $('nu_r').textContent = t; };
    el.querySelectorAll('[data-nrol]').forEach(s => s.onchange = async e => { e.stopPropagation(); s.blur(); try { await permiso(s.dataset.nrol, s.value); di('Guardado.'); } catch (x) { usuarios(el); di(x.message); } });
    el.querySelectorAll('[data-nquita]').forEach(b => b.onclick = async e => { e.stopPropagation(); if (!b.dataset.seguro) { b.dataset.seguro = 1; b.textContent = '¿Seguro? Quitar'; return; } b.disabled = true; try { await permiso(b.dataset.nquita, 'quitar'); di('Usuario quitado.'); } catch (x) { b.disabled = false; di(x.message); } });
  }
  window.claude = { use: async n => ({ db, user, downloads })[n] ?? null };
  return { entrar, usuarios };
})();
