// Acceso: Google o correo y contraseña (CU-01 a CU-05)
(async function () {
  const $ = id => document.getElementById(id);
  const { esc, busy } = UI;
  const show = (t, cls) => { $('msg').innerHTML = t ? '<div class="alert ' + (cls || 'err') + '" role="alert">' + esc(t) + '</div>' : ''; };
  const go = () => location.replace('app.html');
  const recovery = location.search.includes('recovery=1');
  $('dom').textContent = '@' + Auth.dominio;
  const accion = (id, fn) => { $(id).onclick = async e => {
    e.preventDefault(); show(''); const fin = busy(e.currentTarget);
    try { await fn(); } catch (err) { if (!recovery) await Auth.logout(); show(err.message); }
    await fin();
  }; };
  const correo = () => { const v = $('mail').value.trim().toLowerCase(); if (!v) throw new Error('Escribe tu correo.'); return v; };
  const clave = () => { const v = $('pass').value; if (v.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.'); return v; };
  if (!Auth.REAL) return show('Falta conectar Supabase en js/config.js.');
  accion('btn-google', () => Auth.loginGoogle());
  accion('btn-entrar', async () => {
    if (recovery) { await Auth.cambiarClave(clave()); return go(); }
    await Auth.loginPassword(correo(), $('pass').value); await Auth.current(); go();
  });
  accion('btn-crear', async () => { await Auth.registrar(correo(), clave()); show('Revisa tu correo para confirmar la cuenta. Si ya existía, usa "Olvidé mi contraseña".', 'info'); });
  accion('btn-olvide', async () => { await Auth.recuperar(correo()); show('Si la cuenta existe, te llegará un enlace.', 'info'); });
  const err = new URLSearchParams(location.hash.slice(1)).get('error_description');
  if (err) show('No se pudo ingresar. Usa una cuenta institucional @' + Auth.dominio + '.');
  if (recovery) { $('mail-box').hidden = $('btn-google').hidden = $('extra').hidden = true; $('btn-entrar').textContent = 'Guardar nueva contraseña'; return; }
  try { const m = sessionStorage.getItem('certus_msg'); sessionStorage.removeItem('certus_msg'); if (m) show(m, 'info'); } catch (e) { /* noop */ }
  try { if (await Auth.current()) go(); } catch (e) { await Auth.logout(); show(e.message); }
})();
