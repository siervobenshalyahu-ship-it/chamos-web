// Chamos Web - GPL-3.0-or-later
// Pantallas. Todo el texto de otras personas se pone con textContent (nunca con innerHTML).

export function el(tag, props = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const h of hijos.flat()) if (h != null) e.append(h.nodeType ? h : document.createTextNode(String(h)));
  return e;
}

const COLORES = ['#29c5ff', '#b388ff', '#3d7bff', '#8c6bff', '#5ad1ff', '#a06bff'];
function color(t) { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORES[h % COLORES.length]; }
const cacheFotos = {};
export function aplicarTema(t) {
  document.documentElement.dataset.tema = t;
  try { localStorage.setItem('chamos-tema', t); } catch (e) {}
}
try { aplicarTema(localStorage.getItem('chamos-tema') === 'azul' ? 'azul' : 'violeta'); } catch (e) {}
let urlFoto = null;
export function avatar(nombre, mxc) {
  const c = color(nombre || '?');
  const a = el('div', { class: 'avatar' }, (nombre || '?').trim().charAt(0).toUpperCase());
  a.style.background = c; a.style.color = '#001018'; a.style.boxShadow = '0 0 10px ' + c;
  if (mxc && urlFoto) {
    const poner = (u) => { if (u) { a.style.background = 'center / cover no-repeat url("' + u + '")'; a.textContent = ''; } };
    if (cacheFotos[mxc]) poner(cacheFotos[mxc]);
    else Promise.resolve(urlFoto(mxc, 96, 96)).then(u => { if (u) { cacheFotos[mxc] = u; poner(u); } }).catch(() => {});
  }
  return a;
}
const hora = (ts) => {
  if (!ts) return '';
  const d = new Date(ts), h = new Date();
  return d.toDateString() === h.toDateString() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { day: '2-digit', month: '2-digit' });
};

/* ---------- acceso ---------- */
export function pantallaAcceso(raiz, onEntrar, onCuenta, avisoInicial) {
  raiz.replaceChildren();
  const usuario = el('input', { class: 'campo', placeholder: 'Usuario (por ejemplo @tunombre:matrix.org)', autocomplete: 'username', autocapitalize: 'none' });
  const clave = el('input', { class: 'campo', type: 'password', placeholder: 'Contraseña', autocomplete: 'current-password' });
  const error = el('p', { class: 'msg-error' });
  const boton = el('button', { class: 'boton', type: 'submit' }, 'Entrar');
  const form = el('form', {}, usuario, clave, error, boton);
  const errorCuenta = el('p', { class: 'msg-error' }, avisoInicial || '');
  const botonCuenta = el('button', { class: 'boton', type: 'button' }, 'Continuar con matrix.org');
  botonCuenta.addEventListener('click', async () => {
    botonCuenta.disabled = true; errorCuenta.textContent = '';
    try { await onCuenta(); }
    catch (er) { errorCuenta.textContent = 'No se pudo abrir matrix.org. Revisa tu conexión e inténtalo otra vez.'; botonCuenta.disabled = false; }
  });
  const otraForma = el('details', { style: 'margin-top:14px' }, el('summary', { class: 'suave', style: 'font-size:.82rem' }, 'Entrar con usuario y contraseña'), form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!usuario.value.trim() || !clave.value) { error.textContent = 'Escribe tu usuario y tu contraseña.'; return; }
    boton.disabled = true; error.textContent = '';
    try { await onEntrar(usuario.value, clave.value); }
    catch (er) { error.textContent = mensajeError(er); boton.disabled = false; }
  });
  raiz.append(el('div', { class: 'acceso' },
    el('img', { class: 'logo-grande', src: '/img/icono-chamos.png', alt: 'Chamos' }),
    el('h1', { class: 'neon-titulo' }, 'Chamos'),
    el('p', { class: 'sub suave' }, 'Tus chats, ahora también en la web.'),
    el('div', { class: 'tarjeta' }, botonCuenta, errorCuenta, otraForma,
      el('p', { class: 'suave', style: 'margin:14px 0 0;font-size:.82rem' },
        'Usa la misma cuenta que en la app Chamos. Por seguridad, la web nunca restablece tu identidad: eso solo se hace desde la app.')),
    el('img', { class: 'sello-grande', src: '/img/sello-benshalyahu.webp', alt: 'Sello del desarrollador' }),
    el('p', { class: 'suave', style: 'text-align:center;font-size:.8rem;margin-top:16px' },
      el('a', { href: 'https://chamos.pages.dev/privacidad.html', target: '_blank', rel: 'noopener' }, 'Privacidad'), ' · Código abierto GPL-3.0')));
}
function mensajeError(e) {
  const c = e && (e.errcode || e.name);
  if (c === 'M_FORBIDDEN') return 'Usuario o contraseña incorrectos.';
  if (c === 'M_LIMIT_EXCEEDED') return 'Demasiados intentos. Espera un momento.';
  if (c === 'M_USER_DEACTIVATED') return 'Esta cuenta está desactivada.';
  if (e && (e.httpStatus === 400 || e.httpStatus === 405 || c === 'M_UNRECOGNIZED' || c === 'M_UNKNOWN'))
    return 'matrix.org no aceptó el inicio de sesión con contraseña desde la web. Avísanos para activar el inicio por cuenta Matrix.';
  return 'No se pudo conectar. Revisa tu internet e intenta otra vez.';
}

/* ---------- aplicación ---------- */
export function pantallaApp(raiz, B, salir) {
  raiz.replaceChildren();
  urlFoto = (m, w, h) => B.urlMedia(m, w, h);
  let pestana = 'chats', salaAbierta = null, salas = [], cuentaVerificada = true, bannerCerrado = false;
  // Botón "atrás" del teléfono: se queda dentro de Chamos (cierra el chat o vuelve a Chats) y nunca saca de la sesión.
  const ir = (p, sala) => { pestana = p; salaAbierta = sala; chatActual = null; respondiendo = null; history.pushState({ p, s: sala }, ''); todo(); };
  try {
    history.replaceState({ tope: 'base' }, '');
    history.pushState({ p: 'chats', s: null }, '');
  } catch (e) {}
  window.onpopstate = (e) => {
    const st = e.state;
    if (st && st.p) { pestana = st.p; salaAbierta = st.s || null; chatActual = null; respondiendo = null; todo(); return; }
    // llegó al tope: se vuelve a poner un paso para no salir de la cuenta
    pestana = 'chats'; salaAbierta = null; chatActual = null; respondiendo = null;
    try { history.pushState({ p: 'chats', s: null }, ''); } catch (er) {}
    todo();
  };
  const salirDeVerdad = salir;
  salir = (...a) => { window.onpopstate = null; return salirDeVerdad(...a); };

  const cab = el('div', { class: 'cabecera' },
    el('div', { class: 'marca' }, el('img', { class: 'logo', src: '/img/icono-chamos.png', alt: 'Chamos' }), el('h2', { class: 'neon-titulo' }, 'Chamos', el('small', { class: 'ver' }, ' v3')), el('img', { class: 'sello', src: '/img/sello-benshalyahu.webp', alt: 'Sello del desarrollador' })),
    el('button', { class: 'icono tema', title: 'Cambiar color: violeta o azul', onclick: () => { const nuevo = document.documentElement.dataset.tema === 'azul' ? 'violeta' : 'azul'; aplicarTema(nuevo); } }, '🎨'),
    el('button', { class: 'icono tel' + (pestana === 'telefono' ? ' on' : ''), title: 'Mi teléfono', onclick: () => { if (pestana !== 'telefono') ir('telefono', null); } }, 'Mi teléfono'),
    el('button', { class: 'icono cerrar', title: 'Cerrar sesión', onclick: () => { if (confirm('¿Cerrar sesión en este navegador? Tendrás que volver a entrar con tu cuenta.')) salir(); } }, 'Cerrar sesión'));
  const banda = el('div');
  const centro = el('div', { class: 'cuerpo sin-chat' });
  const barra = el('div', { class: 'barra' });
  raiz.append(cab, barra, banda, centro);

  const PESTANAS = [['chats', 'Chats'], ['estados', 'Estados'], ['videos', 'Videos'], ['muro', 'Muro']];
  function pintarBarra() {
    barra.replaceChildren(...PESTANAS.map(([id, t]) => el('button', { class: id === pestana ? 'on' : '', onclick: () => { if (id !== pestana || salaAbierta) ir(id, null); } }, t)));
  }
  function pintarBanda() {
    banda.replaceChildren();
    if (!cuentaVerificada && !bannerCerrado && !B.demo || (B.demo && !bannerCerrado)) {
      banda.append(el('div', { class: 'aviso-banda' },
        'Este dispositivo aún no está verificado: los mensajes cifrados viejos no se pueden leer.',
        el('button', { onclick: () => ir('verificar', null) }, 'Cómo verificar')));
    }
  }

  async function pintarChats() {
    centro.className = 'cuerpo ' + (salaAbierta ? 'con-chat' : 'sin-chat');
    const lista = el('div', { class: 'col-lista' });
    if (!salas.length) lista.append(el('div', { class: 'vacio' }, 'Todavía no hay chats. Abre la app Chamos para crear uno.'));
    for (const s of salas) {
      lista.append(el('div', { class: 'sala' + (s.id === salaAbierta ? ' activa' : ''), onclick: () => abrirSala(s.id) },
        avatar(s.nombre, s.foto),
        el('div', { class: 'datos' }, el('div', { class: 'nombre' }, s.nombre), el('div', { class: 'ultimo' }, s.ultimo || '')),
        el('div', {}, el('div', { class: 'hora' }, hora(s.ts)), s.noLeidos ? el('div', { class: 'insignia' }, s.noLeidos > 99 ? '99+' : s.noLeidos) : null)));
    }
    const chat = el('div', { class: 'col-chat' });
    centro.replaceChildren(lista, chat);
    if (salaAbierta) await pintarSala(chat); else chat.append(el('div', { class: 'vacio' }, 'Elige un chat para empezar.'));
  }

  const EMOJIS = ['😀','😂','🤣','😊','😍','😘','😎','🤔','😢','😭','😡','🥳','😴','🤗','🙄','😅','👍','👎','👏','🙏','💪','🔥','❤️','💔','🎉','✨','⭐','🇻🇪','🌴','☀️','🍺','🍕','🎶','⚽','🚗','🏠','📞','💬','👀','🤝','🙌','😇','🤩','😜','🥺','😱','🤯','🫡'];
  const REACCIONES = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
  const PUNITO = '\uD83D\uDC4A Puñito';
  let respondiendo = null, panelEmoji = false, chatActual = null;
  const borradores = {};
  let grab = null; // {rec, flujo, trozos, t0}

  async function pintarSala(chat) {
    const s = salas.find(x => x.id === salaAbierta); if (!s) return;
    const lista = el('div', { class: 'mensajes' });
    let abierto = null;
    const refrescar = () => todo();
    const llenar = (msgs) => {
    lista.replaceChildren();
    lista.append(el('button', { class: 'cargar', onclick: async () => { await B.masAntiguos(salaAbierta); todo(); } }, 'Cargar mensajes anteriores'));
    let ultimoDe = null; abierto = null;
    for (const m of msgs) {
      if (m.tipo === 'texto' && m.texto.trim() === PUNITO) {
        lista.append(el('div', { class: 'punito' + (m.yo ? ' yo' : '') }, el('span', {}, '\uD83D\uDC4A'), el('div', {}, (m.yo ? 'Mandaste un puñito' : m.nombreDe + ' te mandó un puñito')), el('div', { class: 'h' }, hora(m.ts))));
        continue;
      }
      const b = el('div', { class: 'burbuja' + (m.yo ? ' yo' : '') + (m.tipo === 'cifrado' ? ' cifrado' : '') + (m.tipo === 'borrado' ? ' cifrado' : '') });
      if (!m.yo && !s.directo && m.de !== ultimoDe) b.append(el('div', { class: 'quien' }, m.nombreDe));
      if (m.responde) b.append(el('div', { class: 'cita' }, el('b', {}, m.responde.quien || 'Mensaje'), ' ', m.responde.texto));
      if (m.tipo === 'borrado') b.append('Mensaje borrado.');
      else if (m.tipo === 'cifrado') b.append('Mensaje cifrado. Verifica este dispositivo para leerlo.');
      else if (m.tipo === 'imagen' || m.tipo === 'video' || m.tipo === 'audio') { if (m.tipo === 'audio') b.classList.add('solo-audio'); cuerpoMedia(b, m); }
      else if (m.tipo === 'archivo') cuerpoArchivo(b, m);
      else b.append(m.texto);
      if (m.editado) b.append(el('span', { class: 'suave', style: 'font-size:.7rem' }, ' (editado)'));
      if (m.reacciones && m.reacciones.length) {
        b.append(el('div', { class: 'reacs' }, m.reacciones.map(r => el('button', { class: 'reac' + (r.mio ? ' mio' : ''), onclick: async (e) => { e.stopPropagation(); try { await B.reaccionar(salaAbierta, m.id, r.emoji, r.miId); } catch (er) {} refrescar(); } }, r.emoji + ' ' + r.n))));
      }
      b.append(el('div', { class: 'h' }, hora(m.ts)));
      if (m.tipo !== 'borrado' && m.tipo !== 'cifrado') {
        b.addEventListener('click', (e) => {
          if (e.target.closest('button, a, audio, video, img')) return;
          if (abierto) { abierto.remove(); abierto = null; if (b.dataset.menu) { delete b.dataset.menu; return; } }
          const menu = el('div', { class: 'menu-msg' },
            el('button', { onclick: () => { respondiendo = { id: m.id, quien: m.nombreDe, texto: m.tipo === 'texto' ? m.texto : '[' + m.tipo + ']' }; todo(); } }, 'Responder'),
            REACCIONES.map(em => el('button', { onclick: async () => { const ya = (m.reacciones || []).find(x => x.emoji === em && x.mio); try { await B.reaccionar(salaAbierta, m.id, em, ya && ya.miId); } catch (er) {} refrescar(); } }, em)),
            m.yo ? el('button', { class: 'peligro', onclick: async () => { if (confirm('¿Borrar este mensaje para todos?')) { try { await B.borrar(salaAbierta, m.id); } catch (er) { alert('No se pudo borrar.'); } refrescar(); } } }, 'Borrar') : null);
          b.append(menu); abierto = menu; b.dataset.menu = '1';
        });
      }
      lista.append(b); ultimoDe = m.de;
    }
    };
    llenar(await B.mensajes(salaAbierta));
    const caja = el('textarea', { rows: '1', placeholder: 'Escribe un mensaje', autocomplete: 'off' });
    caja.value = borradores[salaAbierta] || '';
    caja.addEventListener('input', () => { borradores[salaAbierta] = caja.value; });
    const aviso = el('div', { class: 'msg-error', style: 'padding:0 12px;margin:0' });
    const enviar = async () => {
      const t = caja.value.trim(); if (!t) return; caja.value = ''; borradores[salaAbierta] = '';
      const r = respondiendo;
      try { await B.enviar(salaAbierta, t, r && r.id); respondiendo = null; } catch (e) { alert('No se pudo enviar el mensaje.'); caja.value = t; borradores[salaAbierta] = t; }
      if (r) { await todo(); } else { await chatActual.refrescar(); caja.focus(); }
    };
    caja.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } });

    const entrada = el('input', { type: 'file', style: 'display:none', multiple: true });
    entrada.addEventListener('change', async () => {
      const r = respondiendo; respondiendo = null;
      for (const f of entrada.files) {
        aviso.textContent = 'Enviando ' + f.name + '…';
        try { await B.enviarArchivo(salaAbierta, f, r && r.id); aviso.textContent = ''; } catch (e) { aviso.textContent = 'No se pudo enviar ' + f.name + '.'; }
      }
      entrada.value = ''; if (r) await todo(); else await chatActual.refrescar();
    });
    const bVoz = el('button', { class: 'icono', title: 'Nota de voz' }, '🎤');
    bVoz.addEventListener('click', async () => {
      if (!grab) {
        if (!navigator.mediaDevices || !window.MediaRecorder) { aviso.textContent = 'Este navegador no puede grabar audio.'; return; }
        try {
          const flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
          const tipo = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
          const rec = new MediaRecorder(flujo, tipo ? { mimeType: tipo } : {});
          grab = { rec, flujo, trozos: [], t0: Date.now() };
          rec.ondataavailable = (e) => { if (e.data && e.data.size) grab && grab.trozos.push(e.data); };
          rec.start(); bVoz.textContent = '⏹'; bVoz.classList.add('grabando'); aviso.textContent = 'Grabando… toca ⏹ para enviar, o ✖ para cancelar.';
          cancelarVoz.style.display = '';
        } catch (e) { aviso.textContent = 'Permite el micrófono para grabar notas de voz.'; }
      } else {
        const g = grab; grab = null; bVoz.textContent = '🎤'; bVoz.classList.remove('grabando'); cancelarVoz.style.display = 'none';
        const blob = await new Promise((res) => { g.rec.onstop = () => { g.flujo.getTracks().forEach(t => t.stop()); res(new Blob(g.trozos, { type: g.rec.mimeType || 'audio/webm' })); }; g.rec.stop(); });
        const ms = Date.now() - g.t0;
        if (ms < 700) { aviso.textContent = 'Muy corta. Mantén la grabación un poco más.'; return; }
        const r = respondiendo; respondiendo = null; aviso.textContent = 'Enviando nota de voz…';
        try { await B.enviarVoz(salaAbierta, blob, ms, r && r.id); aviso.textContent = ''; } catch (e) { aviso.textContent = 'No se pudo enviar la nota de voz.'; }
        todo();
      }
    });
    const cancelarVoz = el('button', { class: 'icono', title: 'Cancelar grabación', style: 'display:none' }, '✖');
    cancelarVoz.addEventListener('click', () => {
      if (!grab) return; const g = grab; grab = null; g.rec.onstop = () => g.flujo.getTracks().forEach(t => t.stop()); try { g.rec.stop(); } catch (e) {}
      bVoz.textContent = '🎤'; bVoz.classList.remove('grabando'); cancelarVoz.style.display = 'none'; aviso.textContent = '';
    });
    const bPunito = el('button', { class: 'icono', title: 'Mandar un puñito', onclick: async () => { try { await B.enviar(salaAbierta, PUNITO); } catch (e) { aviso.textContent = 'No se pudo mandar el puñito.'; } todo(); } }, '\uD83D\uDC4A');
    const panel = el('div', { class: 'panel-emoji', style: panelEmoji ? '' : 'display:none' },
      EMOJIS.map(e => el('button', { onclick: () => { caja.value += e; caja.focus(); } }, e)));
    const bEmoji = el('button', { class: 'icono', title: 'Emojis', onclick: () => { panelEmoji = !panelEmoji; panel.style.display = panelEmoji ? '' : 'none'; } }, '😀');
    const cita = respondiendo ? el('div', { class: 'cita-compo' }, el('div', {}, el('b', {}, 'Respondiendo a ' + (respondiendo.quien || 'mensaje')), el('div', { class: 'suave' }, String(respondiendo.texto).slice(0, 90))),
      el('button', { class: 'icono', onclick: () => { respondiendo = null; todo(); } }, '✖')) : null;
    chat.append(
      el('div', { class: 'chat-cab' }, avatar(s.nombre, s.foto), el('div', { class: 'nombre' }, s.nombre)),
      lista, ...[cita, aviso, panel].filter(Boolean),
      el('div', { class: 'compositor' }, el('button', { class: 'icono', title: 'Adjuntar foto, video o archivo', onclick: () => entrada.click() }, '📎'), entrada, bEmoji, bPunito, caja, bVoz, cancelarVoz, el('button', { class: 'boton', type: 'button', onmousedown: (e) => e.preventDefault(), onclick: enviar }, 'Enviar')));
    lista.scrollTop = lista.scrollHeight;
    chatActual = { id: salaAbierta, async refrescar() { const bajo = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 80; llenar(await B.mensajes(salaAbierta)); if (bajo) lista.scrollTop = lista.scrollHeight; } };
    B.marcarLeido(salaAbierta);
  }

  function cargarMedia(b, m, marca) { cuerpoMedia(b, m, marca); }
  function cuerpoMedia(b, m, marca0) {
    if (!m.mxc && !m.archivo) { b.append('No se puede mostrar este archivo.'); return; }
    const marca = marca0 || el('div', { class: 'suave' }, 'Cargando…'); if (!marca0) b.append(marca);
    const ext = (String(m.texto).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1];
    const porExt = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', heic: 'image/heic', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', '3gp': 'video/3gpp', mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4', wav: 'audio/wav', aac: 'audio/aac' };
    const mimeOk = (m.mime && m.mime !== 'application/octet-stream') ? m.mime : (porExt[ext] || (m.tipo === 'imagen' ? 'image/jpeg' : m.tipo === 'video' ? 'video/mp4' : 'audio/mpeg'));
    const pedir = m.archivo ? B.urlMediaCifrado(m.archivo, mimeOk) : B.urlMedia(m.mxc, m.tipo === 'imagen' ? 480 : 0, m.tipo === 'imagen' ? 480 : 0);
    Promise.resolve(pedir).then(u => {
      if (!u) { marca.textContent = 'No se pudo cargar.'; return; }
      marca.replaceWith(m.tipo === 'imagen' ? el('img', { src: u, alt: m.texto, onerror: (ev) => { const im = ev.currentTarget; if (im.dataset.reintento || m.archivo) return; im.dataset.reintento = '1'; Promise.resolve(B.urlMedia(m.mxc, 0, 0)).then(x => { if (x) im.src = x; }); } }) : m.tipo === 'video' ? el('video', { src: u, controls: true, preload: 'metadata' }) : el('audio', { src: u, controls: true }));
    }).catch((er) => { marca.textContent = 'No se pudo cargar (' + ((er && er.message) || 'error') + '). Toca para reintentar.'; marca.style.cursor = 'pointer'; marca.onclick = () => { marca.onclick = null; marca.textContent = 'Cargando…'; cargarMedia(b, m, marca); }; });
  }
  function cuerpoArchivo(b, m) {
    b.append(el('div', {}, '📄 ' + m.texto));
    b.append(el('button', { class: 'icono', onclick: async (e) => {
      const btn = e.currentTarget; btn.textContent = 'Descargando…';
      try {
        const u = m.archivo ? await B.urlMediaCifrado(m.archivo, m.mime) : await B.urlMedia(m.mxc, 0, 0);
        if (!u) throw new Error('x');
        const a = el('a', { href: u, download: m.texto }); document.body.append(a); a.click(); a.remove(); btn.textContent = 'Descargar';
      } catch (er) { btn.textContent = 'No se pudo. Reintentar'; }
    } }, 'Descargar'));
  }

  async function abrirSala(id) { ir('chats', id); }

  function pintarPronto(titulo, texto) {
    centro.className = 'cuerpo';
    centro.replaceChildren(el('div', { class: 'pronto' }, el('div', { class: 'tarjeta' }, el('h3', { class: 'neon-titulo' }, titulo), el('p', { class: 'suave' }, texto))));
  }
  let verifCtl = null;
  function pintarVerificar() {
    centro.className = 'cuerpo';
    const tarjeta = el('div', { class: 'tarjeta', style: 'text-align:left' });
    centro.replaceChildren(el('div', { class: 'pronto' }, tarjeta));
    const volver = () => { if (verifCtl) { verifCtl.cancelar(); verifCtl = null; } ir('chats', null); };
    const pie = el('p', { class: 'suave', style: 'font-size:.82rem' }, 'Si no puedes verificar: restablece tu identidad desde la aplicación o crea una cuenta nueva. La web nunca la restablece.');
    const btnVolver = () => el('button', { class: 'boton sec', onclick: volver }, 'Volver');

    function inicio() {
      tarjeta.replaceChildren(
        el('h3', { class: 'neon-titulo' }, 'Verificar este dispositivo'),
        el('p', {}, 'Para leer tus mensajes cifrados viejos, elige una forma:'),
        el('button', { class: 'boton', onclick: conOtroDispositivo }, 'Con otro dispositivo (QR o emojis)'),
        el('button', { class: 'boton sec', style: 'margin-top:10px', onclick: conClave }, 'Con mi clave de recuperación'),
        pie, btnVolver());
    }

    function conClave() {
      const campo = el('input', { class: 'campo', type: 'password', placeholder: 'Clave, contraseña o PIN de recuperación', autocomplete: 'off', autocapitalize: 'none' });
      const msg = el('p', { class: 'msg-error' });
      const ok = el('button', { class: 'boton', type: 'submit' }, 'Verificar');
      const form = el('form', {}, campo, msg, ok);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!campo.value.trim()) { msg.textContent = 'Escribe tu clave de recuperación.'; return; }
        ok.disabled = true; msg.textContent = 'Verificando…';
        try {
          const r = await B.usarClaveRecuperacion(campo.value);
          campo.value = '';
          if (r.ok) { cuentaVerificada = true; await terminado(); } else { msg.textContent = r.mensaje; ok.disabled = false; }
        } catch (er) { msg.textContent = 'No se pudo verificar. Inténtalo otra vez.'; ok.disabled = false; }
      });
      tarjeta.replaceChildren(el('h3', { class: 'neon-titulo' }, 'Clave de recuperación'),
        el('p', {}, 'Escribe la clave larga con espacios, o la contraseña o PIN de recuperación que elegiste en la app.'),
        form, pie, el('button', { class: 'boton sec', style: 'margin-top:10px', onclick: inicio }, 'Atrás'));
    }

    async function terminado() {
      tarjeta.replaceChildren(el('h3', { class: 'neon-titulo' }, 'Dispositivo verificado'),
        el('p', {}, 'Listo. Ya puedes leer tus mensajes cifrados.'), btnVolver());
      cuentaVerificada = true; pintarBanda();
    }

    async function conOtroDispositivo() {
      tarjeta.replaceChildren(el('h3', { class: 'neon-titulo' }, 'Con otro dispositivo'), el('p', { class: 'suave' }, 'Enviando la solicitud…'));
      const pintar = async (e) => {
        if (e.fase === 'hecho') return terminado();
        if (e.fase === 'cancelado') {
          verifCtl = null;
          tarjeta.replaceChildren(el('h3', { class: 'neon-titulo' }, 'Verificación cancelada'), el('p', {}, 'No se completó. Puedes intentarlo otra vez.'),
            el('button', { class: 'boton', onclick: conOtroDispositivo }, 'Intentar de nuevo'), btnVolver());
          return;
        }
        if (e.fase === 'emoji') {
          const fila = el('div', { style: 'display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin:14px 0' },
            e.emojis.map(([em, nombre]) => el('div', { style: 'text-align:center;min-width:60px' }, el('div', { style: 'font-size:2rem' }, em), el('div', { class: 'suave', style: 'font-size:.72rem' }, nombre))));
          tarjeta.replaceChildren(el('h3', { class: 'neon-titulo' }, 'Compara los emojis'),
            el('p', {}, 'Deben ser los mismos, en el mismo orden, que los de tu otro dispositivo.'), fila,
            el('button', { class: 'boton', onclick: () => verifCtl && verifCtl.confirmar() }, 'Son iguales'),
            el('button', { class: 'boton sec', style: 'margin-top:10px', onclick: () => verifCtl && verifCtl.noCoinciden() }, 'No coinciden'));
          return;
        }
        if (e.fase === 'confirmar-qr') {
          tarjeta.replaceChildren(el('h3', { class: 'neon-titulo' }, 'Código escaneado'),
            el('p', {}, 'Tu otro dispositivo escaneó el código. Confirma para terminar.'),
            el('button', { class: 'boton', onclick: () => verifCtl && verifCtl.confirmar() }, 'Confirmar'),
            el('button', { class: 'boton sec', style: 'margin-top:10px', onclick: volver }, 'Cancelar'));
          return;
        }
        if (e.fase === 'listo') {
          const lienzo = el('canvas', { style: 'display:block;margin:12px auto;background:#fff;border-radius:12px' });
          tarjeta.replaceChildren(el('h3', { class: 'neon-titulo' }, 'Escanea el código'),
            el('p', {}, 'En tu teléfono abre Chamos, acepta la solicitud de verificación y escanea este código.'),
            e.qr ? lienzo : el('p', { class: 'suave' }, 'No se pudo generar el código. Usa los emojis.'),
            el('button', { class: 'boton sec', onclick: () => verifCtl && verifCtl.usarEmojis() }, 'Comparar emojis en su lugar'),
            el('button', { class: 'boton sec', style: 'margin-top:10px', onclick: volver }, 'Cancelar'));
          if (e.qr) { try { const Q = (await import('qrcode')).default; await Q.toCanvas(lienzo, [{ data: e.qr, mode: 'byte' }], { margin: 2, width: 240 }); } catch (er) { lienzo.replaceWith(el('p', { class: 'suave' }, 'No se pudo dibujar el código. Usa los emojis.')); } }
          return;
        }
        tarjeta.replaceChildren(el('h3', { class: 'neon-titulo' }, 'Con otro dispositivo'),
          el('p', {}, 'Abre Chamos en tu teléfono y acepta la solicitud de verificación. Puede tardar unos segundos.'),
          el('button', { class: 'boton sec', onclick: volver }, 'Cancelar'));
      };
      try { verifCtl = await B.verificarConOtroDispositivo(pintar); }
      catch (er) { tarjeta.replaceChildren(el('h3', { class: 'neon-titulo' }, 'No se pudo empezar'), el('p', {}, 'Revisa tu conexión e inténtalo otra vez.'), el('button', { class: 'boton sec', onclick: inicio }, 'Atrás')); }
    }
    inicio();
  }

  async function todo() {
    pintarBarra(); pintarBanda();
    const bt = cab.querySelector('.tel'); if (bt) bt.classList.toggle('on', pestana === 'telefono');
    if (pestana === 'chats') { salas = await B.salas(); await pintarChats(); }
    else if (pestana === 'verificar') pintarVerificar();
    else if (pestana === 'estados') pintarPronto('Estados', 'Aquí verás los estados de tus contactos. Está en preparación.');
    else if (pestana === 'videos') pintarPronto('Videos', 'Los videos de Chamos llegarán a la web muy pronto.');
    else if (pestana === 'muro') pintarPronto('Muro', 'El Muro, la red social de Chamos, llegará a la web muy pronto.');
    else if (pestana === 'telefono') pintarPronto('Mi teléfono', 'Aquí podrás ver dónde está tu teléfono y hacerlo sonar. Está en preparación.');
  }
  B.alCambiar(() => {
    if (pestana !== 'chats') return;
    if (salaAbierta && chatActual && chatActual.id === salaAbierta) chatActual.refrescar(); else todo();
  });
  B.verificado().then(v => { cuentaVerificada = v; pintarBanda(); });
  todo();
}
