// Pantallas del sistema (una por caso de uso resumido, CUS-003 a CUS-016)
(function () {
  const { icon, $, esc, fmtDate, num, toast, openModal, closeModal, confirmBox, opts, table, scoreBadge, surveyBadge, avg, formData } = UI;
  const ROLES = { administrador: 'Administrador', supervisor: 'Supervisor Pedagógico', docente: 'Docente' };
  const nom = d => d ? d.apellidos + ', ' + d.nombres : '—';
  // Ejecuta una acción con botón de carga, evita doble envío y muestra errores sin romper la pantalla
  const safe = fn => async (...a) => {
    const ev = a[0]; let btn = null;
    if (ev && typeof ev.preventDefault === 'function') {
      btn = ev.submitter || (ev.currentTarget && ev.currentTarget.tagName === 'BUTTON' ? ev.currentTarget : null) || (ev.target && ev.target.closest ? ev.target.closest('button') : null);
      if (btn && btn.dataset.busy) { ev.preventDefault(); return; }
    }
    const fin = UI.busy(btn);
    try { await Promise.all([fn(...a), btn ? UI.sleep(450) : 0]); }
    catch (e) { console.error(e); toast(e.message || 'Ocurrió un error inesperado.', 'err'); }
    finally { fin(); }
  };
  const nul = v => (v === '' || v === undefined) ? null : v;
  const domRe = () => new RegExp('^[^\\s@]+@' + Auth.dominio.replace(/\./g, '\\.') + '$', 'i');
  const S = { docenteId: '', periodoId: '', estado: '' };   // filtros recordados

  // Estado del legajo: en la base se guarda 'Activo' / 'Inactivo'; en pantalla se muestra Habilitado / Deshabilitado
  const habil = d => d.estado === 'Activo';
  const estadoBadge = d => '<span class="badge ' + (habil(d) ? 'ok' : 'bad') + '">' + (habil(d) ? 'Habilitado' : 'Deshabilitado') + '</span>';
  const estadoOpts = sel => opts([['', 'Todos'], ['Activo', 'Habilitados'], ['Inactivo', 'Deshabilitados']], x => x[0], x => x[1], sel);
  const porEstado = (docs, e) => e ? docs.filter(d => d.estado === e) : docs;
  const conteoEstado = docs => docs.filter(habil).length + ' habilitados · ' + docs.filter(d => !habil(d)).length + ' deshabilitados';
  // Lista de docentes para formularios: los deshabilitados SE MUESTRAN (marcados y no seleccionables)
  const docOpts = (docs, ph) => '<option value="">' + esc(ph) + '</option>' +
    [...docs.filter(habil), ...docs.filter(d => !habil(d))].map(d => '<option value="' + esc(d.id) + '"' + (habil(d) ? '' : ' disabled') + '>' + esc(nom(d)) + (habil(d) ? '' : ' (Deshabilitado)') + '</option>').join('');

  async function refs() {
    const [docentes, periodos] = await Promise.all([api.list('docentes'), api.list('periodos')]);
    docentes.sort((a, b) => nom(a).localeCompare(nom(b), 'es'));
    periodos.sort((a, b) => b.codigo.localeCompare(a.codigo));
    return { docentes, periodos, D: Object.fromEntries(docentes.map(d => [d.id, d])), P: Object.fromEntries(periodos.map(p => [p.id, p])) };
  }
  const miDocente = (u, r) => r.docentes.find(d => d.correo.toLowerCase() === u.email.toLowerCase());
  const sinLegajo = root => { root.innerHTML = '<div class="card empty">Aún no existe un legajo asociado a tu cuenta. Solicítalo al Administrador.</div>'; };
  const pageHead = (t, sub) => '<div style="margin-bottom:14px">' + (sub ? '<p style="color:var(--muted);margin:0">' + esc(sub) + '</p>' : '') + '</div>';

  // Descarga de documentos (CU-20) — un único listener global
  const descargar = safe(async e => {
    const b = e.target.closest('[data-dl]');
    const doc = (await api.list('documentos')).find(x => x.id === b.dataset.dl);
    if (!doc) throw new Error('Documento no encontrado.');
    await api.downloadDocumento(doc);
  });
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-dl]')) descargar(e); });

  /* ======================= INICIO ======================= */
  async function vInicio(root, u) {
    const items = MENUS[u.rol].map(id => ROUTES[id]);
    root.innerHTML = '<div class="card"><h2>Hola, ' + esc(u.nombre.split(' ')[0]) + '</h2><p style="color:var(--muted);margin:0">Sesión iniciada como <b>' + ROLES[u.rol] + '</b>. Estas son las funciones disponibles para tu rol.</p></div>' +
      '<div class="grid g-cards">' + MENUS[u.rol].map(id => '<a class="tile" href="#/' + id + '">' + icon(ROUTES[id].icon) + '<div><b>' + esc(ROUTES[id].title) + '</b><span>' + esc(ROUTES[id].desc) + '</span></div></a>').join('') + '</div>';
  }

  /* ======================= ROLES (CUS-003) ======================= */
  // El acceso de la cuenta (perfiles.activo) y el estado del legajo (docentes.estado) deben coincidir:
  // el supervisor solo puede leer docentes.estado, así que el administrador mantiene ambos al día.
  const estadoDe = activo => activo ? 'Activo' : 'Inactivo';
  async function sincDocente(correo, activo) {
    const d = (await api.list('docentes')).find(x => x.correo.toLowerCase() === String(correo).toLowerCase());
    if (d && d.estado !== estadoDe(activo)) { await api.update('docentes', d.id, { estado: estadoDe(activo) }); return true; }
    return false;
  }
  async function vRoles(root, u) {
    const render = async () => {
      const perfiles = await api.list('perfiles'); perfiles.sort((a, b) => a.correo.localeCompare(b.correo));
      // Reconciliación: corrige legajos de docentes cuyo acceso ya estaba deshabilitado/habilitado en Roles
      try {
        const docs = await api.list('docentes'); let n = 0;
        for (const p of perfiles) {
          if (p.rol !== 'docente') continue;
          const d = docs.find(x => x.correo.toLowerCase() === p.correo.toLowerCase());
          if (d && d.estado !== estadoDe(p.activo)) { await api.update('docentes', d.id, { estado: estadoDe(p.activo) }); n++; }
        }
        if (n) toast('Se sincronizó el estado de ' + n + ' legajo(s) con el acceso de usuario.', 'ok');
      } catch (e) { console.error(e); }
      root.innerHTML = '<div class="toolbar"><div class="grow"><input id="qr" type="search" aria-label="Buscar usuario" placeholder="Buscar por nombre, correo o rol"></div><button class="btn accent" id="nuevo" type="button">' + icon('userplus') + 'Asignar rol a usuario</button></div><div class="card">' +
        table([
          { h: 'Nombre', f: p => esc(p.nombre) },
          { h: 'Correo', f: p => esc(p.correo) },
          { h: 'Rol', f: p => '<span class="badge">' + esc(ROLES[p.rol] || 'Sin rol') + '</span>' },
          { h: 'Acceso', f: p => p.activo ? '<span class="badge ok">Habilitado</span>' : '<span class="badge bad">Deshabilitado</span>' },
          { h: '', f: p => '<button class="btn ghost sm" data-e="' + p.id + '" type="button">' + icon('edit') + 'Modificar</button>' }
        ], perfiles) + '</div>';
      $('#nuevo', root).onclick = () => form();
      $('#qr', root).oninput = e => root.querySelectorAll('tbody tr').forEach(tr => { tr.hidden = !tr.textContent.toLowerCase().includes(e.target.value.toLowerCase()); });
      root.querySelectorAll('[data-e]').forEach(b => b.onclick = () => form(perfiles.find(p => p.id === b.dataset.e)));
    };
    const form = p => {
      const yo = p && p.correo.toLowerCase() === u.email.toLowerCase();
      const d = openModal(p ? 'Modificar usuario' : 'Asignar rol a usuario',
        '<form class="form" id="f-rol">' +
        '<div class="full"><label for="r-correo">Correo institucional</label><input id="r-correo" name="correo" type="email" required placeholder="nombre@' + esc(Auth.dominio) + '" value="' + esc(p ? p.correo : '') + '"' + (p ? ' readonly' : '') + '></div>' +
        '<div class="full"><label for="r-nombre">Nombre completo</label><input id="r-nombre" name="nombre" required value="' + esc(p ? p.nombre : '') + '"></div>' +
        '<div><label for="r-rol">Rol</label><select id="r-rol" name="rol" required' + (yo ? ' disabled' : '') + '>' + opts(Object.keys(ROLES), k => k, k => ROLES[k], p ? p.rol : 'docente') + '</select></div>' +
        '<div><label for="r-act">Acceso</label><select id="r-act" name="activo"' + (yo ? ' disabled' : '') + '><option value="1"' + (!p || p.activo ? ' selected' : '') + '>Habilitado</option><option value="0"' + (p && !p.activo ? ' selected' : '') + '>Deshabilitado</option></select></div>' +
        (yo ? '<p class="hint full">No puedes cambiar tu propio rol ni deshabilitar tu propio acceso.</p>' : '') +
        '<div class="actions"><button class="btn accent" type="submit">Guardar</button><button class="btn ghost" type="button" id="cancel">Cancelar</button></div></form>');
      $('#cancel', d).onclick = closeModal;
      $('#f-rol', d).onsubmit = safe(async e => {
        e.preventDefault(); const v = formData(e.target);
        const correo = (p ? p.correo : v.correo).trim().toLowerCase();
        if (!domRe().test(correo)) throw new Error('El correo debe pertenecer al dominio @' + Auth.dominio + '.');
        if (p && v.nombre.trim() === p.nombre && (yo || (v.rol === p.rol && (v.activo === '1') === p.activo))) throw new Error('No hay cambios.');
        if (p) { if (!yo) await api.update('perfiles', p.id, { nombre: v.nombre.trim(), rol: v.rol, activo: v.activo === '1' }); else await api.update('perfiles', p.id, { nombre: v.nombre.trim() }); }
        else {
          const ya = (await api.list('perfiles')).some(x => x.correo.toLowerCase() === correo);
          if (ya) throw new Error('Ese usuario ya existe. Usa "Modificar" para cambiar su rol.');
          await api.insert('perfiles', { correo, nombre: v.nombre.trim(), rol: v.rol, activo: v.activo === '1' });
        }
        if (!yo && v.rol === 'docente') await sincDocente(correo, v.activo === '1');
        closeModal(); toast('Usuario guardado.', 'ok'); await render();
      });
    };
    await render();
  }

  /* ======================= LEGAJO: datos personales ======================= */
  function docenteForm(d, modo) {
    d = d || {}; const ro = modo === 'propio';
    const f = (n, l, t, ex, lock) => '<div><label for="d-' + n + '">' + l + '</label><input id="d-' + n + '" name="' + n + '" type="' + (t || 'text') + '" value="' + esc(d[n] || '') + '" ' + (ex || '') + (lock && ro ? ' disabled' : '') + '></div>';
    return '<form class="form" id="f-doc">' +
      f('nombres', 'Nombres', 'text', 'required', 1) + f('apellidos', 'Apellidos', 'text', 'required', 1) +
      f('dni', 'DNI', 'text', 'required inputmode="numeric" maxlength="8" pattern="\\d{8}"', 1) +
      f('correo', 'Correo institucional', 'email', 'required placeholder="nombre@' + esc(Auth.dominio) + '"', 1) +
      f('telefono', 'Teléfono', 'tel', 'inputmode="numeric" maxlength="9" placeholder="9XXXXXXXX"') +
      f('fecha_nacimiento', 'Fecha de nacimiento', 'date') +
      '<div class="full"><label for="d-direccion">Dirección</label><input id="d-direccion" name="direccion" value="' + esc(d.direccion || '') + '"></div>' +
      f('especialidad', 'Especialidad / área', 'text', 'required', 1) +
      '<div><label for="d-condicion">Condición laboral</label><select id="d-condicion" name="condicion"' + (ro ? ' disabled' : '') + '>' + opts(['Tiempo completo', 'Tiempo parcial'], x => x, x => x, d.condicion || 'Tiempo completo') + '</select></div>' +
      f('fecha_ingreso', 'Fecha de ingreso', 'date', '', 1) +
      '<div><label for="d-estado">Estado</label><select id="d-estado" name="estado"' + (ro ? ' disabled' : '') + '>' + opts(['Activo', 'Inactivo'], x => x, x => x === 'Activo' ? 'Habilitado' : 'Deshabilitado', d.estado || 'Activo') + '</select></div>' +
      (ro ? '<p class="hint full">Solo puedes modificar teléfono, dirección y fecha de nacimiento. Para otros cambios contacta al Administrador.</p>' : '') +
      '<div class="actions"><button class="btn accent" type="submit">Guardar</button>' + (modo === 'nuevo' ? '' : '<button class="btn ghost" type="button" id="cancel">Cancelar</button>') + '</div></form>';
  }
  function leerDocente(form, modo) {
    const v = formData(form); const tel = (v.telefono || '').trim();
    if (tel && !/^9\d{8}$/.test(tel)) throw new Error('El teléfono debe tener 9 dígitos y empezar con 9.');
    const base = { telefono: nul(tel), direccion: nul((v.direccion || '').trim()), fecha_nacimiento: nul(v.fecha_nacimiento) };
    if (modo === 'propio') return base;
    if (!/^\d{8}$/.test((v.dni || '').trim())) throw new Error('El DNI debe tener 8 dígitos.');
    if (!domRe().test((v.correo || '').trim())) throw new Error('El correo debe ser del dominio @' + Auth.dominio + '.');
    return { ...base, nombres: v.nombres.trim(), apellidos: v.apellidos.trim(), dni: v.dni.trim(), correo: v.correo.trim().toLowerCase(), especialidad: v.especialidad.trim(), condicion: v.condicion, fecha_ingreso: nul(v.fecha_ingreso), estado: v.estado };
  }

  // CUS-004 Registrar legajo docente
  async function vLegajoNuevo(root) {
    root.innerHTML = '<div class="card"><h2>Datos del nuevo docente</h2>' + docenteForm(null, 'nuevo') + '</div>';
    $('#f-doc', root).onsubmit = safe(async e => {
      e.preventDefault(); const row = leerDocente(e.target, 'admin');
      const actuales = await api.list('docentes');
      if (actuales.some(d => d.dni === row.dni)) throw new Error('Ya existe un legajo con ese DNI.');
      if (actuales.some(d => d.correo === row.correo)) throw new Error('Ya existe un legajo con ese correo.');
      await api.insert('docentes', row);
      const perfiles = await api.list('perfiles');
      if (!perfiles.some(p => p.correo.toLowerCase() === row.correo)) await api.insert('perfiles', { correo: row.correo, nombre: row.nombres + ' ' + row.apellidos, rol: 'docente', activo: row.estado === 'Activo' });
      toast('Legajo registrado. Ya puedes adjuntar sus documentos.', 'ok'); location.hash = '#/documentos';
    });
  }

  // CUS-005 Actualizar datos personales (Administrador)
  async function vLegajoEditar(root) {
    const render = async () => {
      const r = await refs();
      root.innerHTML = '<div class="card"><div class="toolbar"><div class="grow"><label for="q">Buscar docente</label><input id="q" type="search" placeholder="Nombre, DNI o especialidad"></div><div><label for="fe">Estado</label><select id="fe">' + estadoOpts(S.estado) + '</select></div></div><p class="hint" id="cnt">' + conteoEstado(r.docentes) + '</p><div id="tb"></div></div>';
      const pintar = () => {
        const q = $('#q', root).value.trim().toLowerCase(); S.estado = $('#fe', root).value;
        const l = porEstado(r.docentes, S.estado).filter(d => (nom(d) + ' ' + d.dni + ' ' + d.especialidad).toLowerCase().includes(q));
        $('#tb', root).innerHTML = table([
          { h: 'Docente', f: d => '<b>' + esc(nom(d)) + '</b><br><small style="color:var(--muted)">' + esc(d.correo) + '</small>' },
          { h: 'DNI', f: d => esc(d.dni) }, { h: 'Especialidad', f: d => esc(d.especialidad) },
          { h: 'Estado', f: d => estadoBadge(d) },
          { h: '', f: d => '<button class="btn ghost sm" data-e="' + d.id + '" type="button">' + icon('edit') + 'Editar</button>' }
        ], l, 'Sin resultados.');
        root.querySelectorAll('[data-e]').forEach(b => b.onclick = () => editar(r.D[b.dataset.e]));
      };
      $('#q', root).oninput = pintar; $('#fe', root).onchange = pintar; pintar();
    };
    const editar = d => {
      const dlg = openModal('Actualizar datos de ' + nom(d), docenteForm(d, 'admin'));
      $('#cancel', dlg).onclick = closeModal;
      $('#f-doc', dlg).onsubmit = safe(async e => {
        e.preventDefault(); const row = leerDocente(e.target, 'admin');
        const otros = (await api.list('docentes')).filter(x => x.id !== d.id);
        if (otros.some(x => x.dni === row.dni)) throw new Error('Otro docente ya tiene ese DNI.');
        if (otros.some(x => x.correo === row.correo)) throw new Error('Otro docente ya tiene ese correo.');
        await api.update('docentes', d.id, row);
        const perf = (await api.list('perfiles')).find(x => x.correo.toLowerCase() === row.correo && x.rol === 'docente');
        if (perf && perf.activo !== (row.estado === 'Activo')) await api.update('perfiles', perf.id, { activo: row.estado === 'Activo' });
        closeModal(); toast('Datos actualizados.', 'ok'); await render();
      });
    };
    await render();
  }

  // CUS-005 (Docente) Actualizar mis datos
  async function vMisDatos(root, u) {
    const r = await refs(); const d = miDocente(u, r); if (!d) return sinLegajo(root);
    root.innerHTML = '<div class="card"><h2>Mis datos personales</h2>' + docenteForm(d, 'propio') + '</div>';
    const c = $('#cancel', root); if (c) c.onclick = () => { location.hash = '#/mi-legajo'; };
    $('#f-doc', root).onsubmit = safe(async e => {
      e.preventDefault(); await api.update('docentes', d.id, leerDocente(e.target, 'propio')); toast('Tus datos fueron actualizados.', 'ok');
    });
  }

  /* ======================= DOCUMENTOS (CUS-006) ======================= */
  const TIPOS_DOC = ['CV', 'Certificación', 'Expediente'];
  function docsTabla(docs, editable) {
    return table([
      { h: 'Tipo', f: x => '<span class="badge">' + esc(x.tipo) + '</span>' },
      { h: 'Archivo', f: x => esc(x.nombre) }, { h: 'Fecha', f: x => fmtDate(x.fecha) },
      { h: '', f: x => '<button class="btn ghost sm" data-dl="' + x.id + '" type="button">' + icon('download') + 'Descargar</button>' + (editable ? ' <button class="btn ghost sm" data-del="' + x.id + '" type="button" aria-label="Eliminar">' + icon('trash') + '</button>' : '') }
    ], docs, 'Sin documentos registrados.');
  }
  async function vDocumentos(root) {
    const r = await refs();
    root.innerHTML = '<div class="card"><label for="sel">Docente</label><select id="sel">' + opts(r.docentes, d => d.id, nom, S.docenteId, 'Selecciona un docente…') + '</select></div><div id="cont"></div>';
    const pintar = async () => {
      const cont = $('#cont', root); S.docenteId = $('#sel', root).value;
      if (!S.docenteId) { cont.innerHTML = '<div class="card empty">Selecciona un docente para gestionar sus documentos.</div>'; return; }
      const docs = (await api.list('documentos')).filter(x => x.docente_id === S.docenteId).sort((a, b) => b.fecha.localeCompare(a.fecha));
      cont.innerHTML = '<div class="card"><h2>Agregar documento</h2><form class="form" id="f-up"><div><label for="u-t">Tipo</label><select id="u-t" name="tipo">' + opts(TIPOS_DOC, x => x, x => x) + '</select></div>' +
        '<div><label for="u-f">Archivo (PDF, Word o imagen · máx. ' + CERTUS_CONFIG.MAX_MB + ' MB)</label><input id="u-f" name="f" type="file" required accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"></div><div class="actions"><button class="btn accent" type="submit">Subir documento</button></div></form></div>' +
        '<div class="card"><h2>Documentos del legajo</h2>' + docsTabla(docs, true) + '</div>';
      $('#f-up', cont).onsubmit = safe(async e => {
        e.preventDefault(); const f = $('#u-f', cont).files[0]; if (!f) throw new Error('Selecciona un archivo.');
        const tipo = $('#u-t', cont).value, previos = tipo === 'CV' ? docs.filter(x => x.tipo === 'CV') : [];
        if (previos.length && !(await confirmBox('Ya hay un CV. ¿Reemplazarlo?', 'Reemplazar'))) return;
        await api.addDocumento(S.docenteId, tipo, f); for (const x of previos) await api.removeDocumento(x); toast('Documento agregado.', 'ok'); await pintar();
      });
      cont.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
        const doc = docs.find(x => x.id === b.dataset.del);
        if (!(await confirmBox('¿Eliminar "' + doc.nombre + '" del legajo? Esta acción no se puede deshacer.', 'Eliminar'))) return;
        await safe(async () => { await api.removeDocumento(doc); toast('Documento eliminado.', 'ok'); await pintar(); })({ preventDefault() {}, currentTarget: b });
      });
    };
    $('#sel', root).onchange = safe(pintar); await pintar();
  }

  /* ======================= CONSULTAR LEGAJO (CUS-007) ======================= */
  async function legajoHTML(d) {
    const docs = (await api.list('documentos')).filter(x => x.docente_id === d.id).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const kv = (k, v) => '<dt>' + k + '</dt><dd>' + (v ? esc(v) : '—') + '</dd>';
    return '<div class="card"><div style="display:flex;gap:.8rem;align-items:center;margin-bottom:1rem"><span class="avatar" style="width:46px;height:46px">' + esc(d.nombres[0] + d.apellidos[0]) + '</span><div><h2 style="margin:0">' + esc(d.nombres + ' ' + d.apellidos) + '</h2>' + estadoBadge(d) + ' <span class="badge">' + esc(d.condicion) + '</span></div></div><dl>' +
      kv('DNI', d.dni) + kv('Correo', d.correo) + kv('Teléfono', d.telefono) + kv('Dirección', d.direccion) + kv('Nacimiento', fmtDate(d.fecha_nacimiento)) + kv('Especialidad', d.especialidad) + kv('Ingreso', fmtDate(d.fecha_ingreso)) +
      '</dl></div><div class="card"><h2>Documentos</h2>' + docsTabla(docs, false) + '</div>';
  }
  async function vLegajo(root) {
    const r = await refs();
    root.innerHTML = '<div class="split"><div class="card"><label for="q">Buscar docente</label><input id="q" type="search" placeholder="Nombre, DNI o especialidad"><label for="fe" style="margin-top:.6rem">Estado</label><select id="fe">' + estadoOpts(S.estado) + '</select><p class="hint">' + conteoEstado(r.docentes) + '</p><div class="list" id="lst" style="margin-top:.4rem"></div></div><div id="det"><div class="card empty">Selecciona un docente para ver su legajo.</div></div></div>';
    let sel = S.docenteId;
    const pintar = () => {
      const q = $('#q', root).value.trim().toLowerCase(); S.estado = $('#fe', root).value;
      const l = porEstado(r.docentes, S.estado).filter(d => (nom(d) + ' ' + d.dni + ' ' + d.especialidad).toLowerCase().includes(q));
      $('#lst', root).innerHTML = l.length ? l.map(d => '<button type="button" data-id="' + d.id + '" class="' + (d.id === sel ? 'sel' : '') + '">' + esc(nom(d)) + ' ' + estadoBadge(d) + '<small>DNI ' + esc(d.dni) + ' · ' + esc(d.especialidad) + '</small></button>').join('') : '<div class="empty">Sin resultados.</div>';
    };
    const abrir = safe(async id => { sel = id; S.docenteId = id; pintar(); $('#det', root).innerHTML = await legajoHTML(r.D[id]); });
    $('#q', root).oninput = pintar; $('#fe', root).onchange = pintar; $('#lst', root).onclick = e => { const b = e.target.closest('[data-id]'); if (b) abrir(b.dataset.id); };
    pintar(); if (sel && r.D[sel]) abrir(sel);
  }
  async function vMiLegajo(root, u) {
    const r = await refs(); const d = miDocente(u, r); if (!d) return sinLegajo(root);
    root.innerHTML = await legajoHTML(d);
  }

  /* ======================= PERIODOS (CUS-008) ======================= */
  async function vPeriodos(root) {
    const render = async () => {
      const r = await refs();
      root.innerHTML = '<div class="toolbar"><div class="grow"></div><button class="btn accent" id="nuevo" type="button">' + icon('calendar') + 'Nuevo periodo</button></div><div class="card">' +
        table([
          { h: 'Código', f: p => '<b>' + esc(p.codigo) + '</b>' }, { h: 'Nombre', f: p => esc(p.nombre) },
          { h: 'Inicio', f: p => fmtDate(p.fecha_inicio) }, { h: 'Fin', f: p => fmtDate(p.fecha_fin) },
          { h: 'Estado', f: p => '<span class="badge ' + (p.estado === 'Abierto' ? 'ok' : '') + '">' + esc(p.estado) + '</span>' },
          { h: '', f: p => '<button class="btn ghost sm" data-e="' + p.id + '" type="button">' + icon('edit') + 'Editar</button>' }
        ], r.periodos) + '</div>';
      $('#nuevo', root).onclick = () => form(null, r);
      root.querySelectorAll('[data-e]').forEach(b => b.onclick = () => form(r.P[b.dataset.e], r));
    };
    const form = (p, r) => {
      const d = openModal(p ? 'Editar periodo' : 'Nuevo periodo',
        '<form class="form" id="f-per"><div><label for="p-c">Código (ej. 2026-I)</label><input id="p-c" name="codigo" required pattern="\\d{4}-(I|II)" placeholder="2026-I" value="' + esc(p ? p.codigo : '') + '"></div>' +
        '<div><label for="p-e">Estado</label><select id="p-e" name="estado">' + opts(['Abierto', 'Cerrado'], x => x, x => x, p ? p.estado : 'Abierto') + '</select></div>' +
        '<div class="full"><label for="p-n">Nombre</label><input id="p-n" name="nombre" required value="' + esc(p ? p.nombre : '') + '"></div>' +
        '<div><label for="p-i">Fecha de inicio</label><input id="p-i" name="fecha_inicio" type="date" required value="' + esc(p ? p.fecha_inicio : '') + '"></div>' +
        '<div><label for="p-f">Fecha de fin</label><input id="p-f" name="fecha_fin" type="date" required value="' + esc(p ? p.fecha_fin : '') + '"></div>' +
        '<p class="hint full">Solo los periodos "Abiertos" se pueden elegir al registrar evaluaciones, encuestas y supervisiones.</p>' +
        '<div class="actions"><button class="btn accent" type="submit">Guardar</button><button class="btn ghost" type="button" id="cancel">Cancelar</button></div></form>');
      $('#cancel', d).onclick = closeModal;
      $('#f-per', d).onsubmit = safe(async e => {
        e.preventDefault(); const v = formData(e.target); v.codigo = v.codigo.trim().toUpperCase();
        if (!/^\d{4}-(I|II)$/.test(v.codigo)) throw new Error('El código debe ser como 2026-I o 2026-II.');
        if (v.fecha_fin <= v.fecha_inicio) throw new Error('La fecha de fin debe ser posterior a la de inicio.');
        if (r.periodos.some(x => x.codigo === v.codigo && (!p || x.id !== p.id))) throw new Error('Ya existe un periodo con ese código.');
        if (p) await api.update('periodos', p.id, v); else await api.insert('periodos', v);
        closeModal(); toast('Periodo guardado.', 'ok'); await render();
      });
    };
    await render();
  }

  /* ======================= EVALUACIONES (CUS-009, CUS-010) ======================= */
  async function vEvalNueva(root, u) {
    const r = await refs(); const abiertos = r.periodos.filter(p => p.estado === 'Abierto');
    if (!abiertos.length) { root.innerHTML = '<div class="card empty">No hay periodos académicos abiertos. Solicita al Administrador abrir uno.</div>'; return; }
    root.innerHTML = '<div class="card"><h2>Registrar evaluación semestral</h2><form class="form" id="f-ev">' +
      '<div><label for="e-d">Docente</label><select id="e-d" name="docente_id" required>' + docOpts(r.docentes, 'Selecciona…') + '</select></div>' +
      '<div><label for="e-p">Periodo académico</label><select id="e-p" name="periodo_id" required>' + opts(abiertos, p => p.id, p => p.codigo + ' · ' + p.nombre) + '</select></div>' +
      '<div><label for="e-c">Calificación (0 a 20)</label><input id="e-c" name="calificacion" type="number" min="0" max="20" step="0.1" required></div><div></div>' +
      '<div class="full"><label for="e-o">Observaciones</label><textarea id="e-o" name="observaciones" maxlength="600"></textarea></div>' +
      '<div class="actions"><button class="btn accent" type="submit">Guardar evaluación</button></div></form></div>';
    $('#f-ev', root).onsubmit = safe(async e => {
      e.preventDefault(); const v = formData(e.target); const c = Number(v.calificacion);
      if (isNaN(c) || c < 0 || c > 20) throw new Error('La calificación debe estar entre 0 y 20.');
      const ya = (await api.list('evaluaciones')).find(x => x.docente_id === v.docente_id && x.periodo_id === v.periodo_id);
      if (ya) throw new Error('Ya existe una evaluación de este docente en ese periodo. Modifícala desde "Evaluaciones semestrales".');
      await api.insert('evaluaciones', { docente_id: v.docente_id, periodo_id: v.periodo_id, calificacion: c, observaciones: nul(v.observaciones.trim()), registrado_por: u.email, fecha: new Date().toISOString().slice(0, 10) });
      toast('Evaluación registrada.', 'ok'); e.target.reset();
    });
  }
  async function vEvaluaciones(root, u, propio) {
    const r = await refs(); const yo = propio ? miDocente(u, r) : null; if (propio && !yo) return sinLegajo(root);
    const render = async () => {
      let all = await api.list('evaluaciones'); if (yo) all = all.filter(x => x.docente_id === yo.id);
      const fd = $('#fd', root) ? $('#fd', root).value : S.docenteId, fp = $('#fp', root) ? $('#fp', root).value : S.periodoId;
      S.docenteId = fd || ''; S.periodoId = fp || '';
      let rows = all.filter(x => (!S.docenteId || x.docente_id === S.docenteId) && (!S.periodoId || x.periodo_id === S.periodoId));
      rows.sort((a, b) => (r.P[b.periodo_id] ? r.P[b.periodo_id].codigo : '').localeCompare(r.P[a.periodo_id] ? r.P[a.periodo_id].codigo : '') || nom(r.D[a.docente_id]).localeCompare(nom(r.D[b.docente_id])));
      root.innerHTML = '<div class="card"><div class="toolbar">' +
        (yo ? '' : '<div class="grow"><label for="fd">Docente</label><select id="fd">' + opts(r.docentes, d => d.id, nom, S.docenteId, 'Todos') + '</select></div>') +
        '<div class="grow"><label for="fp">Periodo</label><select id="fp">' + opts(r.periodos, p => p.id, p => p.codigo, S.periodoId, 'Todos') + '</select></div>' +
        '<div class="kpi" style="padding:8px 14px"><span>Promedio</span><b style="font-size:1.3rem">' + num(avg(rows.map(x => x.calificacion))) + '</b></div></div>' +
        table([
          ...(yo ? [] : [{ h: 'Docente', f: x => esc(nom(r.D[x.docente_id])) }]),
          { h: 'Periodo', f: x => esc((r.P[x.periodo_id] || {}).codigo) }, { h: 'Calificación', f: x => scoreBadge(x.calificacion) },
          { h: 'Observaciones', f: x => esc(x.observaciones || '—') }, { h: 'Fecha', f: x => fmtDate(x.fecha) + (x.modificado ? '<br><small>Modificado ' + fmtDate(x.modificado.slice(0, 10)) + '</small>' : '') },
          ...(yo ? [] : [{ h: '', f: x => !(x.autor === u.email.toLowerCase()) ? '' : '<button class="btn ghost sm" data-e="' + x.id + '" type="button">' + icon('edit') + 'Modificar</button>' }])
        ], rows, 'No hay evaluaciones para los filtros elegidos.') + '</div>';
      root.querySelectorAll('select').forEach(s => s.onchange = safe(render));
      root.querySelectorAll('[data-e]').forEach(b => b.onclick = () => editar(all.find(x => x.id === b.dataset.e)));
    };
    const editar = ev => {
      const d = openModal('Modificar evaluación · ' + nom(r.D[ev.docente_id]) + ' · ' + r.P[ev.periodo_id].codigo,
        '<form class="form" id="f-me"><div><label for="m-c">Calificación (0 a 20)</label><input id="m-c" name="calificacion" type="number" min="0" max="20" step="0.1" required value="' + esc(ev.calificacion) + '"></div><div></div>' +
        '<div class="full"><label for="m-o">Observaciones</label><textarea id="m-o" name="observaciones" maxlength="600">' + esc(ev.observaciones || '') + '</textarea></div>' +
        '<div class="actions"><button class="btn accent" type="submit">Guardar</button><button class="btn ghost" type="button" id="cancel">Cancelar</button></div></form>');
      $('#cancel', d).onclick = closeModal;
      $('#f-me', d).onsubmit = safe(async e => {
        e.preventDefault(); const v = formData(e.target); const c = Number(v.calificacion);
        if (isNaN(c) || c < 0 || c > 20) throw new Error('La calificación debe estar entre 0 y 20.');
        await api.update('evaluaciones', ev.id, { calificacion: c, observaciones: nul(v.observaciones.trim()) }); closeModal(); toast('Evaluación actualizada.', 'ok'); await render();
      });
    };
    await render();
  }

  /* ======================= ENCUESTAS (CUS-011, CUS-012) ======================= */
  async function vEncuestaNueva(root) {
    const r = await refs(); const abiertos = r.periodos.filter(p => p.estado === 'Abierto');
    if (!abiertos.length) { root.innerHTML = '<div class="card empty">No hay periodos académicos abiertos. Abre uno en "Periodos académicos".</div>'; return; }
    root.innerHTML = '<div class="card"><h2>Registrar resultados de encuesta estudiantil</h2><form class="form" id="f-en">' +
      '<div><label for="n-d">Docente</label><select id="n-d" name="docente_id" required>' + docOpts(r.docentes, 'Selecciona…') + '</select></div>' +
      '<div><label for="n-p">Periodo académico</label><select id="n-p" name="periodo_id" required>' + opts(abiertos, p => p.id, p => p.codigo + ' · ' + p.nombre) + '</select></div>' +
      '<div class="full"><label for="n-c">Curso</label><input id="n-c" name="curso" required></div>' +
      '<div><label for="n-n">N.º de estudiantes encuestados</label><input id="n-n" name="nro_estudiantes" type="number" min="1" step="1" required></div>' +
      '<div><label for="n-s">Puntaje promedio (1 a 5)</label><input id="n-s" name="puntaje" type="number" min="1" max="5" step="0.1" required></div>' +
      '<div class="full"><label for="n-m">Comentarios destacados</label><textarea id="n-m" name="comentarios" maxlength="600"></textarea></div>' +
      '<div class="actions"><button class="btn accent" type="submit">Guardar resultados</button></div></form></div>';
    $('#f-en', root).onsubmit = safe(async e => {
      e.preventDefault(); const v = formData(e.target); const s = Number(v.puntaje), n = Number(v.nro_estudiantes);
      if (isNaN(s) || s < 1 || s > 5) throw new Error('El puntaje debe estar entre 1 y 5.');
      if (!Number.isInteger(n) || n < 1) throw new Error('El número de estudiantes debe ser un entero mayor a 0.');
      const fila = { docente_id: v.docente_id, periodo_id: v.periodo_id, curso: v.curso.trim(), nro_estudiantes: n, puntaje: s, comentarios: nul(v.comentarios.trim()) };
      const ya = (await api.list('encuestas')).find(x => x.docente_id === fila.docente_id && x.periodo_id === fila.periodo_id && x.curso.toLowerCase() === fila.curso.toLowerCase());
      if (ya && !(await confirmBox('Ya hay resultados de ese docente, curso y periodo. ¿Reemplazarlos?', 'Reemplazar'))) return;
      if (ya) await api.update('encuestas', ya.id, fila); else await api.insert('encuestas', fila);
      toast('Resultados de encuesta registrados.', 'ok'); e.target.reset();
    });
  }
  async function vEncuestas(root) {
    const r = await refs(); const all = await api.list('encuestas');
    const render = () => {
      const fd = $('#fd', root) ? $('#fd', root).value : S.docenteId, fp = $('#fp', root) ? $('#fp', root).value : S.periodoId; S.docenteId = fd || ''; S.periodoId = fp || '';
      const rows = all.filter(x => (!S.docenteId || x.docente_id === S.docenteId) && (!S.periodoId || x.periodo_id === S.periodoId))
        .sort((a, b) => r.P[b.periodo_id].codigo.localeCompare(r.P[a.periodo_id].codigo));
      root.innerHTML = '<div class="card"><div class="toolbar"><div class="grow"><label for="fd">Docente</label><select id="fd">' + opts(r.docentes, d => d.id, nom, S.docenteId, 'Todos') + '</select></div>' +
        '<div class="grow"><label for="fp">Periodo</label><select id="fp">' + opts(r.periodos, p => p.id, p => p.codigo, S.periodoId, 'Todos') + '</select></div>' +
        '<div class="kpi" style="padding:8px 14px"><span>Promedio</span><b style="font-size:1.3rem">' + num(avg(rows.map(x => x.puntaje))) + ' / 5</b></div></div>' +
        table([{ h: 'Docente', f: x => esc(nom(r.D[x.docente_id])) }, { h: 'Periodo', f: x => esc(r.P[x.periodo_id].codigo) }, { h: 'Curso', f: x => esc(x.curso) },
          { h: 'Encuestados', f: x => esc(x.nro_estudiantes) }, { h: 'Puntaje', f: x => surveyBadge(x.puntaje) }, { h: 'Comentarios', f: x => esc(x.comentarios || '—') }], rows, 'No hay resultados para los filtros elegidos.') + '</div>';
      root.querySelectorAll('select').forEach(s => s.onchange = render);
    };
    render();
  }

  /* ======================= FEEDBACK DE SUPERVISIÓN (CUS-013, CUS-014) ======================= */
  function fbForm(r, f, abiertos) {
    f = f || {};
    return '<form class="form" id="f-fb">' +
      (f.id ? '' : '<div><label for="b-d">Docente</label><select id="b-d" name="docente_id" required>' + docOpts(r.docentes, 'Selecciona…') + '</select></div>' +
        '<div><label for="b-p">Periodo académico</label><select id="b-p" name="periodo_id" required>' + opts(abiertos, p => p.id, p => p.codigo + ' · ' + p.nombre) + '</select></div>') +
      '<div><label for="b-f">Fecha de la visita</label><input id="b-f" name="fecha_visita" type="date" required max="' + new Date().toISOString().slice(0, 10) + '" value="' + esc(f.fecha_visita || new Date().toLocaleDateString('sv')) + '"></div>' +
      '<div><label for="b-c">Curso observado</label><input id="b-c" name="curso" required value="' + esc(f.curso || '') + '"></div>' +
      '<div><label for="b-g">Grupo</label><input id="b-g" name="grupo" required value="' + esc(f.grupo || '') + '"></div>' +
      '<div class="full"><label for="b-a">Aspectos observados</label><textarea id="b-a" name="aspectos" required>' + esc(f.aspectos || '') + '</textarea></div>' +
      '<div class="full"><label for="b-1">Fortalezas</label><textarea id="b-1" name="fortalezas" required>' + esc(f.fortalezas || '') + '</textarea></div>' +
      '<div class="full"><label for="b-2">Aspectos a mejorar</label><textarea id="b-2" name="mejoras" required>' + esc(f.mejoras || '') + '</textarea></div>' +
      '<div class="full"><label for="b-3">Recomendaciones</label><textarea id="b-3" name="recomendaciones">' + esc(f.recomendaciones || '') + '</textarea></div>' +
      '<div class="actions"><button class="btn accent" type="submit">Guardar feedback</button>' + (f.id ? '<button class="btn ghost" type="button" id="cancel">Cancelar</button>' : '') + '</div></form>';
  }
  async function vFbNuevo(root, u) {
    const r = await refs(); const abiertos = r.periodos.filter(p => p.estado === 'Abierto');
    if (!abiertos.length) { root.innerHTML = '<div class="card empty">No hay periodos académicos abiertos.</div>'; return; }
    root.innerHTML = '<div class="card"><h2>Registrar feedback de supervisión de clase</h2>' + fbForm(r, null, abiertos) + '</div>';
    $('#f-fb', root).onsubmit = safe(async e => {
      e.preventDefault(); const v = formData(e.target);
      await api.insert('supervisiones', { docente_id: v.docente_id, periodo_id: v.periodo_id, fecha_visita: v.fecha_visita, curso: v.curso.trim(), grupo: v.grupo.trim(), aspectos: v.aspectos.trim(), fortalezas: v.fortalezas.trim(), mejoras: v.mejoras.trim(), recomendaciones: nul(v.recomendaciones.trim()), supervisor: u.nombre });
      toast('Feedback registrado.', 'ok'); e.target.reset();
    });
  }
  async function vFeedbacks(root, u, propio) {
    const r = await refs(); const yo = propio ? miDocente(u, r) : null; if (propio && !yo) return sinLegajo(root);
    const render = async () => {
      let all = await api.list('supervisiones'); if (yo) all = all.filter(x => x.docente_id === yo.id);
      const fd = $('#fd', root) ? $('#fd', root).value : S.docenteId, fp = $('#fp', root) ? $('#fp', root).value : S.periodoId; S.docenteId = fd || ''; S.periodoId = fp || '';
      const rows = all.filter(x => (!S.docenteId || x.docente_id === S.docenteId) && (!S.periodoId || x.periodo_id === S.periodoId)).sort((a, b) => b.fecha_visita.localeCompare(a.fecha_visita));
      root.innerHTML = '<div class="card"><div class="toolbar">' + (yo ? '' : '<div class="grow"><label for="fd">Docente</label><select id="fd">' + opts(r.docentes, d => d.id, nom, S.docenteId, 'Todos') + '</select></div>') +
        '<div class="grow"><label for="fp">Periodo</label><select id="fp">' + opts(r.periodos, p => p.id, p => p.codigo, S.periodoId, 'Todos') + '</select></div></div></div>' +
        (rows.length ? rows.map(x => '<div class="card"><div style="display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap"><div><h3 style="margin:0">' + (yo ? '' : esc(nom(r.D[x.docente_id])) + ' · ') + esc(x.curso) + '</h3><small style="color:var(--muted)">Visita del ' + fmtDate(x.fecha_visita) + ' · ' + esc((r.P[x.periodo_id] || {}).codigo) + ' · Supervisor: ' + esc(x.supervisor) + '</small></div>' +
          (yo || !(x.autor === u.email.toLowerCase()) ? '' : '<button class="btn ghost sm" data-e="' + x.id + '" type="button">' + icon('edit') + 'Modificar</button>') + '</div>' +
          '<dl style="margin-top:.8rem"><dt>Grupo</dt><dd>' + esc(x.grupo || '—') + '</dd><dt>Aspectos observados</dt><dd>' + esc(x.aspectos || '—') + '</dd><dt>Fortalezas</dt><dd>' + esc(x.fortalezas) + '</dd><dt>A mejorar</dt><dd>' + esc(x.mejoras) + '</dd><dt>Recomendaciones</dt><dd>' + esc(x.recomendaciones || '—') + '</dd></dl></div>').join('') : '<div class="card empty">No hay feedback registrado para los filtros elegidos.</div>');
      root.querySelectorAll('select').forEach(s => s.onchange = safe(render));
      root.querySelectorAll('[data-e]').forEach(b => b.onclick = () => editar(all.find(x => x.id === b.dataset.e)));
    };
    const editar = f => {
      const d = openModal('Modificar feedback · ' + nom(r.D[f.docente_id]), fbForm(r, f));
      $('#cancel', d).onclick = closeModal;
      $('#f-fb', d).onsubmit = safe(async e => {
        e.preventDefault(); const v = formData(e.target);
        await api.update('supervisiones', f.id, { fecha_visita: v.fecha_visita, curso: v.curso.trim(), grupo: v.grupo.trim(), aspectos: v.aspectos.trim(), fortalezas: v.fortalezas.trim(), mejoras: v.mejoras.trim(), recomendaciones: nul(v.recomendaciones.trim()) });
        closeModal(); toast('Feedback actualizado.', 'ok'); await render();
      });
    };
    await render();
  }

  /* ======================= FICHA PDF (CUS-015) ======================= */
  async function datosDocente(id) {
    const [ev, en, su, dc] = await Promise.all(['evaluaciones', 'encuestas', 'supervisiones', 'documentos'].map(t => api.list(t)));
    const f = a => a.filter(x => x.docente_id === id);
    return { ev: f(ev), en: f(en), su: f(su), dc: f(dc) };
  }
  async function fichaPDF(d, r) {
    if (!window.jspdf) throw new Error('No se pudo cargar la librería de PDF. Revisa tu conexión a internet.');
    const x = await datosDocente(d.id); const per = id => (r.P[id] || {}).codigo || '';
    const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210, M = 16, CW = W - 2 * M; let y = 40;
    const need = h => { if (y + h > 280) { doc.addPage(); y = 20; } };
    doc.setFillColor(58, 118, 166); doc.rect(0, 0, W, 28, 'F');
    doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.text('CERTUS', M, 13);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text('Ficha completa del docente', M, 21);
    doc.text('Generada el ' + fmtDate(new Date().toISOString()), W - M, 21, { align: 'right' });
    doc.setTextColor(27, 35, 51); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(d.nombres + ' ' + d.apellidos, M, y); y += 6;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(93, 103, 121); doc.text(d.especialidad + ' · ' + d.condicion + ' · ' + d.estado, M, y); y += 9;
    const sec = t => { need(16); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(58, 118, 166); doc.text(t, M, y); y += 2; doc.setDrawColor(58, 118, 166); doc.setLineWidth(.6); doc.line(M, y, M + 22, y); y += 6; doc.setFontSize(9.5); };
    const kv = (k, v) => { const l = doc.splitTextToSize(v || '—', CW - 42); need(l.length * 5 + 2); doc.setFont('helvetica', 'normal'); doc.setTextColor(93, 103, 121); doc.text(k, M, y); doc.setTextColor(27, 35, 51); doc.text(l, M + 42, y); y += l.length * 5 + 1.5; };
    const tbl = (heads, widths, rows) => {
      if (!rows.length) { doc.setTextColor(93, 103, 121); doc.setFont('helvetica', 'italic'); doc.text('Sin registros.', M, y); y += 8; return; }
      const row = (cells, head) => {
        const ls = cells.map((c, i) => doc.splitTextToSize(String(c == null ? '' : c), widths[i] - 3)); const h = Math.max(...ls.map(l => l.length)) * 4.6 + 3;
        need(h); if (head) { doc.setFillColor(238, 241, 247); doc.rect(M, y - 4, CW, h, 'F'); }
        doc.setFont('helvetica', head ? 'bold' : 'normal'); doc.setTextColor(27, 35, 51); let cx = M + 1.5;
        ls.forEach((l, i) => { doc.text(l, cx, y); cx += widths[i]; }); y += h; doc.setDrawColor(223, 228, 238); doc.setLineWidth(.2); doc.line(M, y - 4, M + CW, y - 4);
      };
      row(heads, true); rows.forEach(rw => row(rw)); y += 4;
    };
    sec('Datos personales');
    kv('DNI', d.dni); kv('Correo', d.correo); kv('Teléfono', d.telefono); kv('Dirección', d.direccion); kv('Fecha de nacimiento', fmtDate(d.fecha_nacimiento)); kv('Fecha de ingreso', fmtDate(d.fecha_ingreso)); y += 3;
    sec('Documentos del legajo'); tbl(['Tipo', 'Archivo', 'Fecha'], [32, 110, 32], x.dc.map(z => [z.tipo, z.nombre, fmtDate(z.fecha)]));
    const evs = x.ev.sort((a, b) => per(b.periodo_id).localeCompare(per(a.periodo_id)));
    sec('Evaluaciones semestrales' + (evs.length ? '  (promedio ' + num(avg(evs.map(e => e.calificacion))) + ' / 20)' : '')); tbl(['Periodo', 'Nota', 'Observaciones'], [26, 20, 128], evs.map(e => [per(e.periodo_id), num(e.calificacion), e.observaciones || '—']));
    const ens = x.en.sort((a, b) => per(b.periodo_id).localeCompare(per(a.periodo_id)));
    sec('Encuestas estudiantiles' + (ens.length ? '  (promedio ' + num(avg(ens.map(e => e.puntaje))) + ' / 5)' : '')); tbl(['Periodo', 'Curso', 'Encuestados', 'Puntaje'], [26, 78, 38, 32], ens.map(e => [per(e.periodo_id), e.curso, e.nro_estudiantes, num(e.puntaje) + ' / 5']));
    sec('Feedback de supervisión de clase'); tbl(['Fecha', 'Curso', 'Fortalezas', 'A mejorar', 'Recomendaciones'], [22, 28, 42, 42, 40], x.su.sort((a, b) => b.fecha_visita.localeCompare(a.fecha_visita)).map(s => [fmtDate(s.fecha_visita), s.curso, s.fortalezas, s.mejoras, s.recomendaciones || '—']));
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(140); doc.text('Sistema de Gestión del Legajo Docente · CERTUS', M, 291); doc.text('Página ' + i + ' de ' + n, W - M, 291, { align: 'right' }); }
    doc.save('Ficha_' + d.apellidos.split(' ')[0] + '_' + d.nombres.split(' ')[0] + '.pdf');
  }
  async function vFicha(root) {
    const r = await refs();
    root.innerHTML = '<div class="card"><h2>Generar ficha completa del docente</h2><p style="color:var(--muted)">Incluye datos personales, documentos, evaluaciones, encuestas y feedback de supervisión.</p><div class="toolbar"><div class="grow"><label for="sel">Docente</label><select id="sel">' + opts(r.docentes, d => d.id, nom, S.docenteId, 'Selecciona un docente…') + '</select></div><button class="btn accent" id="gen" type="button">' + icon('download') + 'Descargar PDF</button></div></div>';
    $('#sel', root).onchange = e => { S.docenteId = e.target.value; };
    $('#gen', root).onclick = safe(async () => {
      const id = $('#sel', root).value; if (!id) throw new Error('Selecciona un docente.');
      await fichaPDF(r.D[id], r); toast('Ficha generada.', 'ok');
    });
  }

  /* ======================= DASHBOARD (CUS-016) ======================= */
  const bar = (label, v, max, txt) => { const p = Math.max(0, Math.min(100, v / max * 100)); const c = p >= 80 ? 'hi' : p >= 65 ? 'mid' : 'low'; return '<div class="bar"><span title="' + esc(label) + '" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(label) + '</span><div class="track" role="img" aria-label="' + esc(label + ': ' + txt) + '"><div class="fill ' + c + '" style="width:' + p + '%"></div></div><b>' + txt + '</b></div>'; };
  async function vDashboard(root) {
    const r = await refs(); const [ev, en, su] = await Promise.all(['evaluaciones', 'encuestas', 'supervisiones'].map(t => api.list(t)));
    if (!S.periodoId || !r.P[S.periodoId]) { const c = r.periodos.find(p => ev.some(e => e.periodo_id === p.id)) || r.periodos[0]; S.periodoId = c ? c.id : ''; }
    const render = () => {
      S.periodoId = $('#fp', root) ? $('#fp', root).value : S.periodoId; const pid = S.periodoId;
      const f = a => S.dash ? a.filter(x => x.docente_id === S.dash) : a;
      const activos = r.docentes.filter(d => d.estado === 'Activo' && (!S.dash || d.id === S.dash));
      const evP = f(ev).filter(e => e.periodo_id === pid), enP = f(en).filter(e => e.periodo_id === pid), suP = f(su).filter(e => e.periodo_id === pid);
      const porDoc = Object.fromEntries(activos.map(d => [d.id, evP.find(e => e.docente_id === d.id)]));
      const rank = activos.filter(d => porDoc[d.id]).sort((a, b) => porDoc[b.id].calificacion - porDoc[a.id].calificacion);
      const aten = activos.filter(d => !porDoc[d.id] || porDoc[d.id].calificacion < 13);
      const periodosAsc = [...r.periodos].sort((a, b) => a.codigo.localeCompare(b.codigo));
      root.innerHTML = '<div class="toolbar"><div><label for="fp">Periodo</label><select id="fp">' + opts(r.periodos, p => p.id, p => p.codigo + ' · ' + p.estado, pid) + '</select></div><div><label for="fdd">Docente</label><select id="fdd">' + opts(r.docentes, d => d.id, nom, S.dash, 'Todos') + '</select></div></div>' +
        '<div class="grid g-cards" style="margin-bottom:18px">' +
        '<div class="kpi"><span>Docentes activos</span><b>' + kpi(activos.length, 0) + '</b></div>' +
        '<div class="kpi"><span>Promedio de evaluación</span><b>' + kpi(avg(evP.map(e => e.calificacion)), 1) + '<small style="font-size:.9rem;color:var(--muted)"> / 20</small></b></div>' +
        '<div class="kpi"><span>Satisfacción estudiantil</span><b>' + kpi(avg(enP.map(e => e.puntaje)), 1) + '<small style="font-size:.9rem;color:var(--muted)"> / 5</small></b></div>' +
        '<div class="kpi"><span>Supervisiones realizadas</span><b>' + kpi(suP.length, 0) + '</b></div></div>' +
        '<div class="grid g-2"><div class="card"><h2>Promedio de evaluación por periodo</h2><div class="bars">' +
        (periodosAsc.map(p => { const a = avg(f(ev).filter(e => e.periodo_id === p.id).map(e => e.calificacion)); return a == null ? '' : bar(p.codigo, a, 20, num(a)); }).join('') || '<div class="empty">Sin datos.</div>') + '</div></div>' +
        '<div class="card"><h2>Satisfacción estudiantil por docente</h2><div class="bars">' +
        (activos.map(d => ({ d, a: avg(enP.filter(e => e.docente_id === d.id).map(e => e.puntaje)) })).filter(z => z.a != null).sort((a, b) => b.a - a.a).map(z => bar(nom(z.d), z.a, 5, num(z.a))).join('') || '<div class="empty">Sin datos en este periodo.</div>') + '</div></div></div>' +
        '<div class="card"><h2>Ranking de evaluación · ' + esc((r.P[pid] || {}).codigo || '') + '</h2><div class="bars">' +
        (rank.map(d => bar(nom(d), porDoc[d.id].calificacion, 20, num(porDoc[d.id].calificacion))).join('') || '<div class="empty">Sin evaluaciones en este periodo.</div>') + '</div></div>' +
        '<div class="card"><h2>Requieren atención</h2><p style="color:var(--muted);margin-top:0">Docentes sin evaluación en el periodo o con nota menor a 13.</p>' +
        table([{ h: 'Docente', f: d => esc(nom(d)) }, { h: 'Especialidad', f: d => esc(d.especialidad) }, { h: 'Situación', f: d => porDoc[d.id] ? '<span class="badge bad">Nota ' + num(porDoc[d.id].calificacion) + '</span>' : '<span class="badge warn">Sin evaluación</span>' }], aten, 'Todos los docentes activos tienen una evaluación satisfactoria.') + '</div>';
      $('#fp', root).onchange = render; $('#fdd', root).onchange = e => { S.dash = e.target.value; render(); }; UI.countUp(root);
    };
    render();
  }
  const kpi = (v, dec) => v == null ? '—' : '<span data-count="' + Number(v) + '" data-dec="' + dec + '">' + Number(v).toFixed(dec) + '</span>';

  /* ======================= Acceso denegado (CU-10) ======================= */
  function denegado(root) {
    root.innerHTML = '<div class="card empty" role="alert"><h2>Acceso no autorizado</h2><p>Tu rol no tiene permiso para usar esta función.</p><a class="btn" href="#/inicio">Volver al inicio</a></div>';
  }

  /* ======================= Rutas y menús ======================= */
  const ROUTES = {
    inicio: { title: 'Inicio', icon: 'home', desc: '', roles: ['administrador', 'supervisor', 'docente'], render: vInicio },
    roles: { title: 'Gestionar roles de usuario', icon: 'users', desc: 'Asigna y modifica roles y accesos', roles: ['administrador'], render: vRoles },
    periodos: { title: 'Periodos académicos', icon: 'calendar', desc: 'Crea y administra los semestres', roles: ['administrador'], render: vPeriodos },
    'legajo-nuevo': { title: 'Registrar legajo docente', icon: 'userplus', desc: 'Crea el legajo de un nuevo docente', roles: ['administrador'], render: vLegajoNuevo },
    'legajo-editar': { title: 'Actualizar datos del docente', icon: 'edit', desc: 'Modifica los datos personales', roles: ['administrador'], render: vLegajoEditar },
    documentos: { title: 'Documentos del legajo', icon: 'folder', desc: 'CV, certificaciones y expediente', roles: ['administrador'], render: vDocumentos },
    legajo: { title: 'Consultar legajo docente', icon: 'search', desc: 'Busca y revisa legajos completos', roles: ['administrador', 'supervisor'], render: vLegajo },
    'encuesta-nueva': { title: 'Registrar encuesta', icon: 'clip', desc: 'Resultados de encuestas estudiantiles', roles: ['administrador'], render: vEncuestaNueva },
    encuestas: { title: 'Resultados de encuestas', icon: 'clip', desc: 'Consulta la satisfacción estudiantil', roles: ['administrador', 'supervisor'], render: vEncuestas },
    ficha: { title: 'Ficha PDF del docente', icon: 'file', desc: 'Descarga la ficha completa en PDF', roles: ['administrador'], render: vFicha },
    dashboard: { title: 'Dashboard consolidado', icon: 'chart', desc: 'Indicadores y gráficos del periodo', roles: ['administrador'], render: vDashboard },
    'evaluacion-nueva': { title: 'Registrar evaluación semestral', icon: 'star', desc: 'Califica el desempeño de un docente', roles: ['supervisor'], render: vEvalNueva },
    evaluaciones: { title: 'Evaluaciones semestrales', icon: 'check', desc: 'Consulta y corrige evaluaciones', roles: ['supervisor'], render: (r, u) => vEvaluaciones(r, u, false) },
    'feedback-nuevo': { title: 'Registrar feedback de supervisión', icon: 'msg', desc: 'Observaciones de visitas de clase', roles: ['supervisor'], render: vFbNuevo },
    feedbacks: { title: 'Feedback de supervisión', icon: 'msg', desc: 'Consulta el feedback registrado', roles: ['supervisor'], render: (r, u) => vFeedbacks(r, u, false) },
    'mi-legajo': { title: 'Mi legajo', icon: 'user', desc: 'Tus datos y documentos', roles: ['docente'], render: vMiLegajo },
    'mis-datos': { title: 'Actualizar mis datos', icon: 'edit', desc: 'Corrige tu teléfono y dirección', roles: ['docente'], render: vMisDatos },
    'mis-evaluaciones': { title: 'Mis evaluaciones', icon: 'check', desc: 'Tus evaluaciones semestrales', roles: ['docente'], render: (r, u) => vEvaluaciones(r, u, true) },
    'mi-feedback': { title: 'Mi feedback de supervisión', icon: 'msg', desc: 'Observaciones de tus visitas de clase', roles: ['docente'], render: (r, u) => vFeedbacks(r, u, true) }
  };
  const MENUS = {
    administrador: ['roles', 'periodos', 'legajo-nuevo', 'legajo-editar', 'documentos', 'legajo', 'encuesta-nueva', 'encuestas', 'ficha', 'dashboard'],
    supervisor: ['legajo', 'evaluacion-nueva', 'evaluaciones', 'encuestas', 'feedback-nuevo', 'feedbacks'],
    docente: ['mi-legajo', 'mis-datos', 'mis-evaluaciones', 'mi-feedback']
  };
  window.Views = { ROUTES, MENUS, ROLES, denegado };
})();
