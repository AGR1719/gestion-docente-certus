// Capa de datos y autenticación.
// Expone window.api (CRUD genérico + archivos) y window.Auth (sesión).
// Supabase: Auth, PostgreSQL y Storage.
(function () {
  const C = window.CERTUS_CONFIG;
  const REAL = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY && window.supabase);
  const sb = REAL ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY) : null;

  const uid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'id' + Math.random().toString(36).slice(2) + Date.now());
  const fail = (code, msg) => { const e = new Error(msg); e.code = code; return e; };

  const TABLAS = ['perfiles', 'docentes', 'periodos', 'evaluaciones', 'encuestas', 'supervisiones', 'documentos'];
  const chk = t => { if (!TABLAS.includes(t)) throw new Error('Tabla no válida: ' + t); };
  // Solo se envían columnas conocidas (evita inyectar campos inesperados)
  const COLS = {
    perfiles: ['correo', 'nombre', 'rol', 'activo'],
    docentes: ['dni', 'nombres', 'apellidos', 'correo', 'telefono', 'direccion', 'fecha_nacimiento', 'especialidad', 'condicion', 'fecha_ingreso', 'estado'],
    periodos: ['codigo', 'nombre', 'fecha_inicio', 'fecha_fin', 'estado'],
    evaluaciones: ['docente_id', 'periodo_id', 'calificacion', 'observaciones', 'registrado_por', 'fecha'],
    encuestas: ['docente_id', 'periodo_id', 'curso', 'nro_estudiantes', 'puntaje', 'comentarios'],
    supervisiones: ['docente_id', 'periodo_id', 'fecha_visita', 'curso', 'fortalezas', 'mejoras', 'recomendaciones', 'supervisor', 'grupo', 'aspectos'],
    documentos: ['docente_id', 'tipo', 'nombre', 'ruta', 'fecha']
  };
  const pick = (t, o) => Object.fromEntries(Object.entries(o).filter(([k]) => COLS[t].includes(k) && (REAL ? k !== 'data' : true)));
  const EXT_OK = ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png'];
  const MIME_OK = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/jpeg', 'image/png'];
  const limpio = n => String(n).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120);

  const api = {
    REAL,
    async list(t) {
      chk(t);
      const { data, error } = await sb.from(t).select('*'); if (error) throw error; return data;
    },
    async insert(t, obj) {
      chk(t);
      obj = pick(t, obj);
      const { data, error } = await sb.from(t).insert(obj).select().single(); if (error) throw error; return data;
    },
    async update(t, id, obj) {
      chk(t); obj = pick(t, obj);
      const { data, error } = await sb.from(t).update(obj).eq('id', id).select().single(); if (error) throw error; return data;
    },
    async remove(t, id) {
      chk(t);
      const { error } = await sb.from(t).delete().eq('id', id); if (error) throw error;
    },
    // Archivos del legajo (CU-21: Supabase Storage)
    async addDocumento(docenteId, tipo, file) {
      const max = C.MAX_MB * 1024 * 1024;
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      if (!EXT_OK.includes(ext) || (file.type && !MIME_OK.includes(file.type))) throw new Error('Tipo de archivo no permitido. Usa PDF, Word (doc/docx) o imagen (jpg/png).');
      if (file.size === 0) throw new Error('El archivo está vacío.');
      if (file.size > max) throw new Error('El archivo supera ' + C.MAX_MB + ' MB.');
      if (!['CV', 'Certificación', 'Expediente'].includes(tipo)) throw new Error('Tipo de documento no válido.');
      const fecha = new Date().toISOString().slice(0, 10);
      const ruta = docenteId + '/' + Date.now() + '_' + file.name.replace(/[^\w.\-]/g, '_');
      const up = await sb.storage.from(C.BUCKET).upload(ruta, file); if (up.error) throw up.error;
      try { return await api.insert('documentos', { docente_id: docenteId, tipo, nombre: limpio(file.name), fecha, ruta }); }
      catch (e) { await sb.storage.from(C.BUCKET).remove([ruta]); throw e; }
    },
    async removeDocumento(doc) {
      if (REAL && doc.ruta) await sb.storage.from(C.BUCKET).remove([doc.ruta]);
      await api.remove('documentos', doc.id);
    },
    async downloadDocumento(doc) {
      const { data, error } = await sb.storage.from(C.BUCKET).createSignedUrl(doc.ruta, 60, { download: limpio(doc.nombre) });
      if (error) throw error; window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    },
  };

  /* ---------------- Autenticación (RF1, RF2) ---------------- */
  const domRe = new RegExp('^[^\\s@]+@' + C.DOMINIO.replace(/\./g, '\\.') + '$', 'i');
  const base = () => location.origin + location.pathname.replace(/[^/]*$/, '');

  // CU-02 Validar dominio + identificar rol
  async function resolve(email, nombre) {
    if (!email || !domRe.test(email.trim())) throw fail('DOMINIO', 'La cuenta ' + (email || '') + ' no pertenece al dominio institucional @' + C.DOMINIO + '. Acceso rechazado.');
    let p;
    {
      const { data, error } = await sb.from('perfiles').select('*').ilike('correo', email.trim()).maybeSingle();
      if (error) throw error; p = data;
    }
    if (!p || !p.activo || !p.rol) throw fail('SIN_ROL', 'Tu cuenta no tiene acceso habilitado o un rol asignado. Solicita acceso al Administrador.');
    return { email: p.correo, nombre: p.nombre || nombre || email, rol: p.rol, perfilId: p.id };
  }

  const Auth = {
    REAL,
    dominio: C.DOMINIO,
    // CU-01 / CU-03: inicia el flujo de Google (Supabase Auth)
    async loginGoogle() {
      const redirectTo = location.href.replace(/[^/]*$/, '') + 'index.html';
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { hd: C.DOMINIO, prompt: 'select_account' } } });
      if (error) throw error;
    },
    async loginPassword(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
            if (error) throw new Error(error.message);
    },
    async registrar(email, password) {
      if (!domRe.test(email)) throw new Error('Usa tu correo @' + C.DOMINIO + '.');
      const { error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: base() + 'index.html' } });
      if (error) throw error;
    },
    async recuperar(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: base() + 'index.html?recovery=1' });
      if (error) throw error;
    },
    async cambiarClave(password) { const { error } = await sb.auth.updateUser({ password }); if (error) throw error; },
    // Devuelve el usuario con sesión activa o null. Lanza error si la cuenta no es válida.
    async current() {
      if (!sb) return null;
      const { data } = await sb.auth.getSession();
      const s = data && data.session; if (!s) return null;
      return resolve(s.user.email, s.user.user_metadata && s.user.user_metadata.full_name);
    },
    // CU-04: invalida la sesión y elimina datos del navegador
    async logout() {
      if (REAL) { try { await sb.auth.signOut(); } catch (e) { /* noop */ } }
    },
  };

  api.denegado = ruta => sb.from('auditoria').insert({ accion: 'ACCESO_DENEGADO', detalle: ruta });
  window.api = api;
  window.Auth = Auth;
})();
