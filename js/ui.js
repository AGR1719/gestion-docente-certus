// Utilidades de interfaz
(function () {
  const ICONS = {
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    userplus: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    check: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    chart: '<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    clip: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    menu: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>'
  };
  const icon = n => '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[n] || ICONS.file) + '</svg>';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = d => { if (!d) return '—'; const [y, m, dd] = String(d).slice(0, 10).split('-'); return dd + '/' + m + '/' + y; };
  const num = (v, n) => (v == null || isNaN(v)) ? '—' : Number(v).toFixed(n == null ? 1 : n);

  function toast(msg, type) {
    const t = document.createElement('div');
    t.className = 'toast ' + (type || ''); t.textContent = msg;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 4200);
  }

  // Límite de longitud en campos de texto que no lo definen (defensa contra entradas desmedidas)
  function limit(root) {
    root.querySelectorAll('input:not([type]),input[type=text],input[type=email],input[type=tel],input[type=search],textarea').forEach(i => { if (i.maxLength < 0) i.maxLength = i.tagName === 'TEXTAREA' ? 1000 : 150; });
  }
  function openModal(title, html, onMount) {
    const d = $('#dlg');
    d.innerHTML = '<div class="dlg-h"><h2>' + esc(title) + '</h2><button class="x" type="button" aria-label="Cerrar">&times;</button></div><div class="dlg-b">' + html + '</div>';
    $('.x', d).onclick = () => d.close();
    limit(d);
    if (!d.open) d.showModal();
    if (onMount) onMount(d);
    return d;
  }
  const closeModal = () => { const d = $('#dlg'); if (d.open) d.close(); };

  function confirmBox(msg, okLabel) {
    return new Promise(res => {
      const d = openModal('Confirmar', '<p>' + esc(msg) + '</p><div style="display:flex;gap:.6rem;justify-content:flex-end"><button class="btn ghost" id="c-no" type="button">Cancelar</button><button class="btn danger" id="c-si" type="button">' + esc(okLabel || 'Aceptar') + '</button></div>');
      let done = false; const fin = v => { if (!done) { done = true; res(v); } };
      $('#c-si', d).onclick = () => { fin(true); d.close(); };
      $('#c-no', d).onclick = () => { fin(false); d.close(); };
      d.addEventListener('close', () => fin(false), { once: true });
    });
  }

  const opts = (list, val, lab, sel, ph) =>
    (ph ? '<option value="">' + esc(ph) + '</option>' : '') +
    list.map(x => '<option value="' + esc(val(x)) + '"' + (String(val(x)) === String(sel) ? ' selected' : '') + '>' + esc(lab(x)) + '</option>').join('');

  function table(cols, rows, vacio) {
    if (!rows.length) return '<div class="empty">' + esc(vacio || 'Sin registros.') + '</div>';
    return '<div class="tbl-wrap"><table><thead><tr>' + cols.map(c => '<th>' + esc(c.h) + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(r => '<tr>' + cols.map(c => '<td>' + c.f(r) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  }

  const scoreBadge = v => { const c = v >= 16 ? 'ok' : v >= 13 ? 'warn' : 'bad'; return '<span class="badge ' + c + '">' + num(v) + '</span>'; };
  const surveyBadge = v => { const c = v >= 4.2 ? 'ok' : v >= 3.5 ? 'warn' : 'bad'; return '<span class="badge ' + c + '">' + num(v) + ' / 5</span>'; };
  const avg = a => a.length ? a.reduce((s, x) => s + Number(x), 0) / a.length : null;
  const formData = f => Object.fromEntries(new FormData(f).entries());

  // Botón con estado de carga: muestra spinner y bloquea reenvíos. Devuelve la función que lo restaura.
  function busy(btn) {
    if (!btn || btn.dataset.busy) return () => Promise.resolve();
    btn.dataset.busy = '1'; btn.setAttribute('aria-busy', 'true'); btn.classList.add('loading');
    const sp = document.createElement('span'); sp.className = 'spin'; sp.setAttribute('aria-hidden', 'true'); btn.prepend(sp);
    return () => { sp.remove(); btn.classList.remove('loading'); btn.removeAttribute('aria-busy'); delete btn.dataset.busy; return Promise.resolve(); };
  }
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Contadores animados para los indicadores del dashboard
  function countUp(root) {
    root.querySelectorAll('[data-count]').forEach(el => {
      const to = parseFloat(el.dataset.count); if (isNaN(to)) return; const dec = +el.dataset.dec || 0;
      if (reduceMotion()) { el.textContent = to.toFixed(dec); return; }
      const t0 = performance.now(), D = 900;
      const step = t => { const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3); el.textContent = (to * e).toFixed(dec); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  window.UI = { icon, $, esc, fmtDate, num, toast, openModal, closeModal, confirmBox, opts, table, scoreBadge, surveyBadge, avg, formData, busy, countUp, sleep, limit };
})();
