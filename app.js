/* Sistema de Gestión y Control de Citas - prototipo
   Los datos se guardan en el navegador (localStorage). */

const KEY = 'citas_db_v1';
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const ESTADOS = { pendiente: 'Pendiente', completada: 'Completada', tarde: 'Completada (llegó tarde)', noasistio: 'No asistió', cancelada: 'Cancelada' };
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const today = () => new Date().toISOString().slice(0, 10);
const toMin = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const toHM = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const money = n => '$' + Number(n).toLocaleString('es-CO');

let db = JSON.parse(localStorage.getItem(KEY) || 'null') || seed();
let me = null, view = '';

function seed() {
  const emp = (id, nombre, correo, esp, dias) => ({ id, nombre, correo, pass: 'Demo1234', rol: 'empleado', esp, activo: true, dias, inicio: '08:00', fin: '17:00', dIni: '12:00', dFin: '13:00', libres: '' });
  return {
    users: [
      { id: 'u1', nombre: 'Administrador', correo: 'admin@demo.com', pass: 'Admin123', rol: 'administrador' },
      emp('u2', 'Ana Gómez', 'ana@demo.com', 'Corte y peinado', [1, 2, 3, 4, 5, 6]),
      emp('u3', 'Carlos Ruiz', 'carlos@demo.com', 'Color y manicure', [1, 2, 3, 4, 5]),
      { id: 'u4', nombre: 'Cliente Demo', correo: 'cliente@demo.com', pass: 'Demo1234', rol: 'cliente', tel: '3001234567', doc: '1001' }
    ],
    servicios: [
      { id: 's1', nombre: 'Corte de cabello', desc: 'Corte clásico', precio: 25000, dur: 30, activo: true },
      { id: 's2', nombre: 'Tinte', desc: 'Coloración completa', precio: 80000, dur: 90, activo: true },
      { id: 's3', nombre: 'Manicure', desc: 'Manicure básico', precio: 20000, dur: 60, activo: true }
    ],
    citas: []
  };
}
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
const U = id => db.users.find(u => u.id === id);
const S = id => db.servicios.find(s => s.id === id);
const activos = rol => db.users.filter(u => u.rol === rol && !u.eliminado);

/* ---------- Avisos y ventanas ---------- */
function toast(msg, err) {
  const t = $('#toast'); t.textContent = msg; t.className = 'show' + (err ? ' err' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.className = '', 3200);
}
function modal(titulo, html, onOk, okText = 'Guardar') {
  const d = $('#dlg');
  d.innerHTML = `<form><h3>${titulo}</h3><div>${html}</div><div class="row end"><button type="button" class="btn ghost" id="mc">Cancelar</button><button class="btn" id="mo">${okText}</button></div></form>`;
  d.showModal();
  $('#mc').onclick = () => d.close();
  $('#mo').onclick = e => { e.preventDefault(); if (onOk() !== false) d.close(); };
}
const inp = (id, label, type = 'text', val = '', extra = '') => `<label>${label}<input id="${id}" type="${type}" value="${esc(val)}" ${extra}></label>`;
const sel = (id, label, opts, val) => `<label>${label}<select id="${id}">${opts.map(([v, l]) => `<option value="${v}" ${v === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;

/* ---------- Acceso: registro e inicio de sesión (HU-01, HU-02) ---------- */
function authTab(t) {
  $('#f-login').classList.toggle('hide', t !== 'login'); $('#f-reg').classList.toggle('hide', t !== 'reg');
  $('#t-login').classList.toggle('on', t === 'login'); $('#t-reg').classList.toggle('on', t === 'reg');
  $('#auth-msg').textContent = '';
}
function registrar(e) {
  e.preventDefault();
  const correo = $('#r-correo').value.trim().toLowerCase(), pass = $('#r-pass').value;
  const m = $('#auth-msg');
  if (db.users.some(u => u.correo === correo)) { m.textContent = 'Ese correo ya está registrado.'; return false; }
  if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass)) { m.textContent = 'La contraseña debe tener mínimo 8 caracteres, con letras y números.'; return false; }
  db.users.push({ id: uid(), nombre: $('#r-nombre').value.trim(), correo, pass, rol: 'cliente', tel: $('#r-tel').value.trim(), doc: '' });
  save(); e.target.reset(); authTab('login'); $('#l-correo').value = correo;
  toast('Cuenta creada. Ya puedes iniciar sesión.'); return false;
}
function login(e) {
  e.preventDefault();
  const u = db.users.find(x => x.correo === $('#l-correo').value.trim().toLowerCase() && x.pass === $('#l-pass').value && !x.eliminado);
  if (!u || (u.rol === 'empleado' && !u.activo)) { $('#auth-msg').textContent = 'Correo o contraseña incorrectos.'; return false; }
  me = u; $('#auth').classList.add('hide'); $('#app').classList.remove('hide');
  $('#quien').textContent = `${me.nombre} · ${me.rol}`;
  menu(); recordatorio(); return false;
}
function logout() { me = null; $('#app').classList.add('hide'); $('#auth').classList.remove('hide'); $('#f-login').reset(); $('#auth-msg').textContent = ''; }

/* Recordatorio simulado (HU-14): avisa al cliente de citas de hoy o mañana */
function recordatorio() {
  if (me.rol !== 'cliente') return;
  const man = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const c = db.citas.filter(x => x.clienteId === me.id && x.estado === 'pendiente' && (x.fecha === today() || x.fecha === man));
  if (c.length) toast(`Recordatorio: tienes ${c.length} cita(s) próxima(s). La primera es el ${c[0].fecha} a las ${c[0].hora}.`);
}

/* ---------- Menú por rol (HU-03) ---------- */
const MENU = {
  administrador: [['panel', 'Panel'], ['citas', 'Citas'], ['clientes', 'Clientes'], ['empleados', 'Empleados'], ['servicios', 'Servicios'], ['horarios', 'Horarios'], ['reportes', 'Reportes'], ['roles', 'Roles']],
  empleado: [['citas', 'Mis citas'], ['servicios', 'Servicios']],
  cliente: [['agendar', 'Agendar cita'], ['mis', 'Mis citas'], ['servicios', 'Servicios']]
};
function menu() { go(MENU[me.rol][0][0]); }
function go(v) {
  view = v;
  $('#menu').innerHTML = MENU[me.rol].map(([k, l]) => `<button class="${k === v ? 'on' : ''}" onclick="go('${k}')">${l}</button>`).join('');
  $('#main').innerHTML = VIEWS[v]();
}
const refresh = () => go(view);

/* ---------- Disponibilidad (HU-07, HU-12) ---------- */
function slots(empId, serv, fecha, ignorar) {
  const e = U(empId); if (!e || !serv || !fecha) return [];
  if (!e.dias.includes(new Date(fecha + 'T00:00').getDay())) return [];
  if ((e.libres || '').split(',').map(x => x.trim()).includes(fecha)) return [];
  const ocup = db.citas.filter(c => c.empId === empId && c.fecha === fecha && c.estado !== 'cancelada' && c.id !== ignorar);
  const ahora = fecha === today() ? new Date().getHours() * 60 + new Date().getMinutes() : -1;
  const r = [];
  for (let t = toMin(e.inicio); t + serv.dur <= toMin(e.fin); t += 30) {
    if (t <= ahora) continue;
    if (e.dIni && t < toMin(e.dFin) && t + serv.dur > toMin(e.dIni)) continue;
    if (ocup.some(c => t < toMin(c.hora) + S(c.servId).dur && t + serv.dur > toMin(c.hora))) continue;
    r.push(toHM(t));
  }
  return r;
}

/* ---------- Citas (HU-08 a HU-13) ---------- */
function citaForm(id, servId) {
  const c = id ? db.citas.find(x => x.id === id) : null;
  const emps = activos('empleado').filter(e => e.activo), servs = db.servicios.filter(s => s.activo);
  if (!emps.length || !servs.length) return toast('Faltan empleados o servicios activos.', true);
  const staff = me.rol !== 'cliente';
  const html = (staff && !c ? sel('f_c', 'Cliente', activos('cliente').map(u => [u.id, u.nombre])) : '') +
    sel('f_s', 'Servicio', servs.map(s => [s.id, `${s.nombre} (${s.dur} min · ${money(s.precio)})`]), c?.servId || servId) +
    sel('f_e', 'Empleado', emps.map(e => [e.id, `${e.nombre} · ${e.esp}`]), c?.empId) +
    inp('f_f', 'Fecha', 'date', c?.fecha || today(), `min="${today()}"`) +
    `<label>Hora disponible<select id="f_h"></select></label>`;
  modal(c ? 'Modificar cita' : 'Agendar cita', html, () => {
    const hora = $('#f_h').value, servId2 = $('#f_s').value, empId = $('#f_e').value, fecha = $('#f_f').value;
    if (!hora || !slots(empId, S(servId2), fecha, id).includes(hora)) { toast('Ese horario ya no está disponible. Elige otro.', true); return false; }
    let cita = c;
    if (c) Object.assign(c, { servId: servId2, empId, fecha, hora });
    else { cita = { id: uid(), clienteId: staff ? $('#f_c').value : me.id, servId: servId2, empId, fecha, hora, estado: 'pendiente' }; db.citas.push(cita); }
    save(); setTimeout(() => { confirmacion(cita, !!c); refresh(); }, 0);
  }, 'Confirmar');
  const upd = () => {
    const hs = slots($('#f_e').value, S($('#f_s').value), $('#f_f').value, id);
    $('#f_h').innerHTML = hs.length ? hs.map(h => `<option ${c && c.hora === h ? 'selected' : ''}>${h}</option>`).join('') : '<option value="">Sin horarios disponibles ese día</option>';
  };
  ['f_s', 'f_e', 'f_f'].forEach(i => $('#' + i).onchange = upd); upd();
}
function confirmacion(c, edit) {
  modal(edit ? 'Cita actualizada' : 'Cita confirmada',
    `<p>Cliente: <b>${esc(U(c.clienteId).nombre)}</b><br>Servicio: <b>${esc(S(c.servId).nombre)}</b><br>Empleado: <b>${esc(U(c.empId).nombre)}</b><br>Fecha y hora: <b>${c.fecha} a las ${c.hora}</b><br>Estado: <b>${ESTADOS[c.estado]}</b></p>`, () => { }, 'Aceptar');
  $('#mc').classList.add('hide');
}
function cancelar(id) {
  if (!confirm('¿Seguro que quieres cancelar esta cita?')) return;
  db.citas.find(c => c.id === id).estado = 'cancelada'; save(); refresh(); toast('Cita cancelada. El horario quedó libre.');
}
function estado(id, e) { db.citas.find(c => c.id === id).estado = e; save(); refresh(); toast('Estado actualizado.'); }

function tablaCitas(lista, modo) {
  if (!lista.length) return '<div class="empty">No hay citas para mostrar.</div>';
  const filas = lista.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).map(c => {
    let acc = '';
    if (modo === 'staff' && c.estado === 'pendiente') acc = `<button class="btn sm" onclick="estado('${c.id}','completada')">Asistió</button><button class="btn ghost sm" onclick="estado('${c.id}','tarde')">Llegó tarde</button><button class="btn ghost sm" onclick="estado('${c.id}','noasistio')">No asistió</button><button class="btn ghost sm" onclick="cancelar('${c.id}')">Cancelar</button>`;
    if (modo === 'cliente' && c.estado === 'pendiente') acc = `<button class="btn ghost sm" onclick="citaForm('${c.id}')">Modificar</button><button class="btn ghost sm" onclick="cancelar('${c.id}')">Cancelar</button>`;
    return `<tr><td>${c.fecha}</td><td>${c.hora}</td><td>${esc(U(c.clienteId).nombre)}</td><td>${esc(S(c.servId).nombre)}</td><td>${esc(U(c.empId).nombre)}</td><td><span class="badge b-${c.estado}">${ESTADOS[c.estado]}</span></td>${modo ? `<td>${acc}</td>` : ''}</tr>`;
  }).join('');
  return `<table><tr><th>Fecha</th><th>Hora</th><th>Cliente</th><th>Servicio</th><th>Empleado</th><th>Estado</th>${modo ? '<th>Acciones</th>' : ''}</tr>${filas}</table>`;
}
const citasDe = () => me.rol === 'empleado' ? db.citas.filter(c => c.empId === me.id) : db.citas;
function listaCitas() {
  const f = $('#fd')?.value;
  return tablaCitas(citasDe().filter(c => !f || c.fecha === f), 'staff');
}

/* ---------- Clientes (HU-04, HU-16) ---------- */
function listaClientes() {
  const q = ($('#q')?.value || '').toLowerCase();
  const l = activos('cliente').filter(u => (u.nombre + ' ' + (u.doc || '')).toLowerCase().includes(q));
  if (!l.length) return '<div class="empty">No se encontraron clientes.</div>';
  return `<table><tr><th>Nombre</th><th>Documento</th><th>Teléfono</th><th>Correo</th><th>Acciones</th></tr>${l.map(u => `<tr><td>${esc(u.nombre)}</td><td>${esc(u.doc)}</td><td>${esc(u.tel)}</td><td>${esc(u.correo)}</td><td><button class="btn ghost sm" onclick="historial('${u.id}')">Historial</button><button class="btn ghost sm" onclick="clienteForm('${u.id}')">Editar</button><button class="btn ghost sm" onclick="eliminar('${u.id}')">Eliminar</button></td></tr>`).join('')}</table>`;
}
function clienteForm(id) {
  const u = id ? U(id) : {};
  modal(id ? 'Editar cliente' : 'Nuevo cliente', inp('c_n', 'Nombre', 'text', u.nombre) + inp('c_d', 'Número de identificación', 'text', u.doc) + inp('c_t', 'Teléfono', 'text', u.tel) + inp('c_c', 'Correo', 'email', u.correo), () => {
    const v = { nombre: $('#c_n').value.trim(), doc: $('#c_d').value.trim(), tel: $('#c_t').value.trim(), correo: $('#c_c').value.trim().toLowerCase() };
    if (!v.nombre || !v.correo) { toast('Nombre y correo son obligatorios.', true); return false; }
    if (db.users.some(x => x.correo === v.correo && x.id !== id)) { toast('Ese correo ya está registrado.', true); return false; }
    if (id) Object.assign(u, v); else db.users.push({ id: uid(), rol: 'cliente', pass: 'Cliente123', ...v });
    save(); refresh();
  });
}
function historial(id) {
  modal('Historial de ' + esc(U(id).nombre), tablaCitas(db.citas.filter(c => c.clienteId === id)), () => { }, 'Cerrar'); $('#mc').classList.add('hide');
}
/* Borrado lógico: se conserva el historial de citas */
function eliminar(id) {
  if (!confirm('¿Eliminar este registro? Su historial de citas se conserva.')) return;
  U(id).eliminado = true; db.citas.forEach(c => { if (c.empId === id && c.estado === 'pendiente') c.estado = 'cancelada'; }); save(); refresh();
}

/* ---------- Empleados (HU-05) y horarios (HU-07) ---------- */
function empleadoForm(id) {
  const u = id ? U(id) : {};
  modal(id ? 'Editar empleado' : 'Nuevo empleado', inp('e_n', 'Nombre', 'text', u.nombre) + inp('e_c', 'Correo', 'email', u.correo) + inp('e_e', 'Especialidad', 'text', u.esp) + sel('e_a', 'Estado', [['1', 'Activo'], ['0', 'Inactivo']], u.activo === false ? '0' : '1'), () => {
    const v = { nombre: $('#e_n').value.trim(), correo: $('#e_c').value.trim().toLowerCase(), esp: $('#e_e').value.trim(), activo: $('#e_a').value === '1' };
    if (!v.nombre || !v.correo) { toast('Nombre y correo son obligatorios.', true); return false; }
    if (db.users.some(x => x.correo === v.correo && x.id !== id)) { toast('Ese correo ya está registrado.', true); return false; }
    if (id) Object.assign(u, v); else db.users.push({ id: uid(), rol: 'empleado', pass: 'Demo1234', dias: [1, 2, 3, 4, 5], inicio: '08:00', fin: '17:00', dIni: '12:00', dFin: '13:00', libres: '', ...v });
    save(); refresh();
  });
}
function horarioForm(id) {
  const e = U(id);
  modal('Horario de ' + esc(e.nombre),
    `<label>Días de atención<div class="checks">${DIAS.map((d, i) => `<label><input type="checkbox" class="dia" value="${i}" ${e.dias.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div></label>` +
    inp('h_i', 'Hora de inicio', 'time', e.inicio) + inp('h_f', 'Hora de fin', 'time', e.fin) + inp('h_di', 'Inicio del descanso', 'time', e.dIni) + inp('h_df', 'Fin del descanso', 'time', e.dFin) +
    `<label>Días libres<input id="h_l" value="${esc(e.libres)}" placeholder="2026-12-24, 2026-12-31"><small>Fechas separadas por coma (AAAA-MM-DD).</small></label>`, () => {
      if (toMin($('#h_i').value) >= toMin($('#h_f').value)) { toast('La hora de inicio debe ser menor que la de fin.', true); return false; }
      Object.assign(e, { dias: [...document.querySelectorAll('.dia:checked')].map(x => +x.value), inicio: $('#h_i').value, fin: $('#h_f').value, dIni: $('#h_di').value, dFin: $('#h_df').value, libres: $('#h_l').value });
      save(); refresh();
    });
}

/* ---------- Servicios (HU-06) ---------- */
function servicioForm(id) {
  const s = id ? S(id) : {};
  modal(id ? 'Editar servicio' : 'Nuevo servicio', inp('s_n', 'Nombre', 'text', s.nombre) + inp('s_d', 'Descripción', 'text', s.desc) + inp('s_p', 'Precio', 'number', s.precio, 'min="0"') + inp('s_u', 'Duración (minutos)', 'number', s.dur, 'min="15" step="15"'), () => {
    const v = { nombre: $('#s_n').value.trim(), desc: $('#s_d').value.trim(), precio: +$('#s_p').value, dur: +$('#s_u').value };
    if (!v.nombre || !(v.precio >= 0) || !(v.dur > 0)) { toast('Completa nombre, precio y duración.', true); return false; }
    if (id) Object.assign(s, v); else db.servicios.push({ id: uid(), activo: true, ...v });
    save(); refresh();
  });
}
function toggleServicio(id) { const s = S(id); s.activo = !s.activo; save(); refresh(); }

/* ---------- Roles (HU-03) ---------- */
function cambiarRol(id, rol) {
  const u = U(id); u.rol = rol;
  if (rol === 'empleado' && !u.dias) Object.assign(u, { esp: 'General', activo: true, dias: [1, 2, 3, 4, 5], inicio: '08:00', fin: '17:00', dIni: '12:00', dFin: '13:00', libres: '' });
  save(); toast('Rol actualizado.');
}

/* ---------- Reportes (HU-17) ---------- */
function reporte() {
  const d = $('#r-d')?.value || '', h = $('#r-h')?.value || '9999';
  const l = db.citas.filter(c => c.fecha >= d && c.fecha <= h);
  const n = e => l.filter(c => c.estado === e).length;
  const top = {}; l.filter(c => c.estado !== 'cancelada').forEach(c => top[c.servId] = (top[c.servId] || 0) + 1);
  const max = Math.max(1, ...Object.values(top));
  return `<div class="cards"><div class="card">Total de citas<b>${l.length}</b></div><div class="card">Realizadas<b>${n('completada') + n('tarde')}</b></div><div class="card">Canceladas<b>${n('cancelada')}</b></div><div class="card">No asistieron<b>${n('noasistio')}</b></div><div class="card">Llegaron tarde<b>${n('tarde')}</b></div></div>
  <h3>Servicios más pedidos</h3><div class="bars">${Object.entries(top).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div><span style="width:160px">${esc(S(k).nombre)}</span><i style="width:${v / max * 200}px"></i> ${v}</div>`).join('') || '<div class="empty">Sin datos en este periodo.</div>'}</div>`;
}

/* ---------- Pantallas ---------- */
const VIEWS = {
  panel() {
    const c = db.citas, hoy = c.filter(x => x.fecha === today());
    const prox = c.filter(x => x.estado === 'pendiente' && x.fecha >= today()).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).slice(0, 5);
    return `<h2>Panel principal</h2><div class="cards"><div class="card">Citas de hoy<b>${hoy.length}</b></div><div class="card">Pendientes<b>${c.filter(x => x.estado === 'pendiente').length}</b></div><div class="card">Completadas<b>${c.filter(x => x.estado === 'completada' || x.estado === 'tarde').length}</b></div><div class="card">Canceladas<b>${c.filter(x => x.estado === 'cancelada').length}</b></div></div><h3>Próximas citas</h3>${tablaCitas(prox)}`;
  },
  citas() {
    return `<h2>${me.rol === 'empleado' ? 'Mis citas' : 'Citas'}</h2><div class="bar"><label>Filtrar por fecha<input type="date" id="fd" onchange="$('#lc').innerHTML=listaCitas()"></label><button class="btn ghost" onclick="$('#fd').value='';$('#lc').innerHTML=listaCitas()">Ver todas</button>${me.rol === 'administrador' ? '<button class="btn" onclick="citaForm()">Nueva cita</button>' : ''}</div><div id="lc">${listaCitas()}</div>`;
  },
  clientes() {
    return `<h2>Clientes</h2><div class="bar"><label class="grow">Buscar por nombre o identificación<input id="q" oninput="$('#lcl').innerHTML=listaClientes()"></label><button class="btn" onclick="clienteForm()">Nuevo cliente</button></div><div id="lcl">${listaClientes()}</div>`;
  },
  empleados() {
    const l = activos('empleado');
    return `<h2>Empleados</h2><div class="bar"><button class="btn" onclick="empleadoForm()">Nuevo empleado</button></div>${l.length ? `<table><tr><th>Nombre</th><th>Especialidad</th><th>Correo</th><th>Estado</th><th>Acciones</th></tr>${l.map(e => `<tr><td>${esc(e.nombre)}</td><td>${esc(e.esp)}</td><td>${esc(e.correo)}</td><td><span class="badge ${e.activo ? 'b-completada' : 'b-cancelada'}">${e.activo ? 'Activo' : 'Inactivo'}</span></td><td><button class="btn ghost sm" onclick="empleadoForm('${e.id}')">Editar</button><button class="btn ghost sm" onclick="eliminar('${e.id}')">Eliminar</button></td></tr>`).join('')}</table>` : '<div class="empty">Aún no hay empleados.</div>'}`;
  },
  servicios() {
    const adm = me.rol === 'administrador', l = adm ? db.servicios : db.servicios.filter(s => s.activo);
    return `<h2>Servicios</h2>${adm ? '<div class="bar"><button class="btn" onclick="servicioForm()">Nuevo servicio</button></div>' : ''}<table><tr><th>Servicio</th><th>Descripción</th><th>Precio</th><th>Duración</th>${adm ? '<th>Estado</th><th>Acciones</th>' : ''}</tr>${l.map(s => `<tr><td>${esc(s.nombre)}</td><td>${esc(s.desc)}</td><td>${money(s.precio)}</td><td>${s.dur} min</td>${adm ? `<td><span class="badge ${s.activo ? 'b-completada' : 'b-cancelada'}">${s.activo ? 'Activo' : 'Desactivado'}</span></td><td><button class="btn ghost sm" onclick="servicioForm('${s.id}')">Editar</button><button class="btn ghost sm" onclick="toggleServicio('${s.id}')">${s.activo ? 'Desactivar' : 'Activar'}</button></td>` : ''}</tr>`).join('')}</table>`;
  },
  horarios() {
    return `<h2>Horarios de atención</h2><table><tr><th>Empleado</th><th>Días</th><th>Jornada</th><th>Descanso</th><th>Días libres</th><th></th></tr>${activos('empleado').map(e => `<tr><td>${esc(e.nombre)}</td><td>${e.dias.map(d => DIAS[d]).join(', ')}</td><td>${e.inicio} - ${e.fin}</td><td>${e.dIni} - ${e.dFin}</td><td>${esc(e.libres) || '—'}</td><td><button class="btn ghost sm" onclick="horarioForm('${e.id}')">Editar</button></td></tr>`).join('')}</table>`;
  },
  reportes() {
    const mes = today().slice(0, 8) + '01';
    return `<h2>Reportes</h2><div class="bar"><label>Desde<input type="date" id="r-d" value="${mes}" onchange="$('#rep').innerHTML=reporte()"></label><label>Hasta<input type="date" id="r-h" onchange="$('#rep').innerHTML=reporte()"></label></div><div id="rep">${reporte()}</div>`;
  },
  roles() {
    return `<h2>Roles y permisos</h2><table><tr><th>Usuario</th><th>Correo</th><th>Rol</th></tr>${db.users.filter(u => !u.eliminado).map(u => `<tr><td>${esc(u.nombre)}</td><td>${esc(u.correo)}</td><td><select ${u.id === me.id ? 'disabled' : ''} onchange="cambiarRol('${u.id}',this.value)">${['administrador', 'empleado', 'cliente'].map(r => `<option ${u.rol === r ? 'selected' : ''}>${r}</option>`).join('')}</select></td></tr>`).join('')}</table>`;
  },
  agendar() {
    return `<h2>Agendar cita</h2><p class="muted">Elige un servicio para ver los empleados y horarios disponibles.</p><div class="cards">${db.servicios.filter(s => s.activo).map(s => `<div class="card"><h3>${esc(s.nombre)}</h3><p class="muted">${esc(s.desc)}<br>${s.dur} min · ${money(s.precio)}</p><button class="btn" onclick="citaForm(null,'${s.id}')">Reservar</button></div>`).join('')}</div>`;
  },
  mis() {
    return `<h2>Mis citas</h2>${tablaCitas(db.citas.filter(c => c.clienteId === me.id), 'cliente')}`;
  }
};
