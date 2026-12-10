// Arranque: sesión, menú por rol, enrutador con validación de permisos (RF2) y protección de sesión
(async function () {
  const { icon, $, esc, toast, busy } = UI;
  const { ROUTES, MENUS, ROLES, denegado } = Views;

  async function salir(msg) {
    await Auth.logout();
    try { if (msg) sessionStorage.setItem('certus_msg', msg); } catch (e) { /* noop */ }
    location.replace('index.html');
  }

  let user = null;
  try { user = await Auth.current(); } catch (e) { return salir(e.message); }
  if (!user) return salir();

  // Cabecera y menú
  $('#u-nombre').textContent = user.nombre; $('#u-mail').textContent = user.email; $('#u-rol').textContent = ROLES[user.rol];
  $('#btn-logout').innerHTML = icon('logout') + 'Cerrar sesión';
  $('#burger').innerHTML = icon('menu');
  $('#nav').innerHTML = ['inicio', ...MENUS[user.rol]].map(id => '<a href="#/' + id + '" data-r="' + id + '">' + icon(ROUTES[id].icon) + esc(ROUTES[id].title) + '</a>').join('');
  $('#btn-logout').onclick = async e => { const fin = busy(e.currentTarget); await new Promise(r => setTimeout(r, 500)); await salir('Sesión cerrada correctamente.'); await fin(); };
  const shell = $('#shell'), side = $('#side');
  const toggleNav = open => { const v = open === undefined ? !side.classList.contains('open') : open; side.classList.toggle('open', v); shell.classList.toggle('nav-open', v); };
  $('#burger').onclick = () => toggleNav();
  $('#nav').onclick = () => toggleNav(false);
  shell.addEventListener('click', e => { if (e.target === shell) toggleNav(false); });

  /* ---- Protección de sesión ---- */
  // 1) Cierre por inactividad (15 min, aviso a los 14)
  const IDLE = 15 * 60 * 1000; let tAviso, tSalir, ultimo = 0;
  const reiniciar = () => {
    const ahora = Date.now(); if (ahora - ultimo < 1000) return; ultimo = ahora;
    clearTimeout(tAviso); clearTimeout(tSalir);
    tAviso = setTimeout(() => toast('Tu sesión se cerrará en 1 minuto por inactividad.'), IDLE - 60000);
    tSalir = setTimeout(() => salir('Tu sesión se cerró por inactividad. Vuelve a ingresar.'), IDLE);
  };
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => window.addEventListener(ev, reiniciar, { passive: true }));
  reiniciar();
  // 2) Revalidar cuenta y rol contra el servidor (si el Administrador cambia o quita tu rol)
  const revalidar = async () => {
    try {
      const u = await Auth.current();
      if (!u) return salir('Tu sesión expiró. Vuelve a ingresar.');
      if (u.rol !== user.rol) return salir('Tus permisos cambiaron. Vuelve a ingresar.');
    } catch (e) { salir(e.message); }
  };
  if (Auth.REAL) { setInterval(revalidar, 5 * 60 * 1000); document.addEventListener('visibilitychange', () => { if (!document.hidden) revalidar(); }); }

  async function route() {
    const id = location.hash.replace(/^#\/?/, '') || 'inicio';
    const r = ROUTES[id] || ROUTES.inicio;
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.r === (ROUTES[id] ? id : 'inicio')));
    $('#titulo').textContent = r.title;
    document.title = r.title + ' | Gestión Docente CERTUS';
    const view = $('#view');
    view.classList.remove('enter');
    if (!r.roles.includes(user.rol)) { api.denegado(id).then(() => {}); toast('No tiene permisos para realizar esta acción.', 'err'); location.hash = '#/inicio'; return; }   // CU-09 / CU-10
    view.innerHTML = '<div class="skeleton"><i></i><i></i><i></i></div>';
    try { await r.render(view, user); UI.limit(view); view.focus({ preventScroll: true }); }
    catch (e) { console.error(e); view.innerHTML = '<div class="card"><div class="alert err">No se pudo cargar esta pantalla. Intenta de nuevo.</div></div>'; }
    anima(view);
  }
  function anima(v) { void v.offsetWidth; v.classList.add('enter'); window.scrollTo({ top: 0 }); }
  window.addEventListener('hashchange', route);
  route();
})();
