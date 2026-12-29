let vista = 'pendiente';
let avisoEnEdicion = null;

const fecha = (valor) => new Date(valor).toLocaleString('es-CL');

async function ejecutar(accion) {
  try {
    await accion();
    await cargar();
  } catch (error) {
    avisar('aviso', traducirError(error));
  }
}

async function revisar(archivo, estado, motivo = null) {
  const { error } = await db.from('archivos').update({ estado, motivo_rechazo: motivo }).eq('id', archivo.id);
  if (error) throw error;
}

async function abrir(archivo) {
  const { data, error } = await db.storage.from('archivos')
    .createSignedUrl(archivo.ruta, 60, { download: true });
  if (error) return avisar('aviso', traducirError(error));
  location.assign(data.signedUrl);
}

function crearFilaArchivo(archivo) {
  const fila = crear('li');
  const datos = crear('div', 'datos');
  datos.append(
    crear('h2', '', archivo.titulo),
    crear('div', '', `Autor original: ${archivo.autor_original}`),
    crear('div', '', `${archivo.perfiles.nombre} · ${archivo.forma} · ${archivo.formato} · ${archivo.categorias.nombre} · ${(archivo.tamano / 1048576).toFixed(2)} MB · ${fecha(archivo.creado_en)}`),
    crear('p', '', archivo.descripcion),
    crear('div', '', archivo.etiquetas.join(', ')),
  );
  const acciones = crear('div', 'pestanas');
  acciones.append(crearBoton('Revisar archivo', () => abrir(archivo)));
  if (archivo.estado !== 'aprobado') {
    acciones.append(crearBoton('Aprobar', () => ejecutar(() => revisar(archivo, 'aprobado'))));
  }
  if (archivo.estado !== 'rechazado') {
    acciones.append(crearBoton('Rechazar', () => {
      const motivo = prompt('Motivo del rechazo (lo verá quien lo subió):');
      if (motivo !== null) ejecutar(() => revisar(archivo, 'rechazado', motivo.trim().slice(0, 300) || null));
    }));
  }
  acciones.append(crearBoton('Eliminar', () => {
    if (confirm(`¿Eliminar "${archivo.titulo}" para siempre?`)) ejecutar(() => borrarArchivo(archivo));
  }));
  fila.append(datos, acciones);
  return fila;
}

async function resolverQueja(queja) {
  const { error } = await db.from('quejas').update({ estado: 'resuelta' }).eq('id', queja.id);
  if (error) throw error;
}

function crearFilaQueja(queja) {
  const fila = crear('li');
  const datos = crear('div', 'datos');
  datos.append(
    crear('h2', '', queja.archivo_titulo),
    crear('div', '', `${queja.motivo} · ${queja.perfiles.nombre} · ${fecha(queja.creado_en)} · ${queja.estado}`),
    crear('p', '', queja.detalle),
  );
  const obra = queja.archivos;
  if (obra) datos.append(crear('div', '', `Autor original: ${obra.autor_original} · Subida por ${obra.perfiles.nombre}`));
  else datos.append(crear('div', '', 'La obra ya fue eliminada.'));
  const acciones = crear('div', 'pestanas');
  if (obra) {
    acciones.append(
      crearBoton('Revisar archivo', () => abrir(obra)),
      crearBoton('Eliminar obra', () => {
        if (!confirm(`¿Eliminar "${obra.titulo}" para siempre?`)) return;
        ejecutar(async () => {
          await borrarArchivo(obra);
          await resolverQueja(queja);
        });
      }),
    );
  }
  if (queja.estado === 'abierta') {
    acciones.append(crearBoton('Marcar como resuelta', () => ejecutar(() => resolverQueja(queja))));
  }
  fila.append(datos, acciones);
  return fila;
}

async function cargarQuejas() {
  const { data, error } = await db.from('quejas')
    .select('*, perfiles(nombre), archivos(*, perfiles(nombre))')
    .order('estado').order('creado_en', { ascending: false }).limit(200);
  if (error) throw error;
  return data.map(crearFilaQueja);
}

function editarAviso(aviso) {
  avisoEnEdicion = aviso?.id ?? null;
  porId('aviso-tipo').value = aviso?.tipo ?? 'Aviso';
  porId('aviso-titulo').value = aviso?.titulo ?? '';
  porId('aviso-contenido').value = aviso?.contenido ?? '';
  porId('aviso-fecha').value = aviso?.fecha ?? '';
  porId('form-aviso').querySelector('.boton').textContent = aviso ? 'Guardar cambios' : 'Publicar';
}

async function guardarAviso(evento) {
  evento.preventDefault();
  const datos = {
    tipo: porId('aviso-tipo').value,
    titulo: porId('aviso-titulo').value.trim(),
    contenido: porId('aviso-contenido').value.trim(),
    fecha: porId('aviso-fecha').value || null,
  };
  if (!datos.titulo || !datos.contenido) return avisar('aviso', 'Escribe el título y el contenido.');
  await ejecutar(async () => {
    const consulta = avisoEnEdicion
      ? db.from('avisos').update(datos).eq('id', avisoEnEdicion)
      : db.from('avisos').insert(datos);
    const { error } = await consulta;
    if (error) throw error;
    editarAviso(null);
  });
}

function crearFilaAviso(aviso) {
  const fila = crearAviso(aviso);
  const acciones = crear('div', 'pestanas');
  acciones.append(
    crearBoton('Editar', () => {
      editarAviso(aviso);
      porId('aviso-titulo').focus();
    }),
    crearBoton('Eliminar', () => {
      if (!confirm(`¿Eliminar "${aviso.titulo}"?`)) return;
      ejecutar(async () => {
        const { error } = await db.from('avisos').delete().eq('id', aviso.id);
        if (error) throw error;
        if (avisoEnEdicion === aviso.id) editarAviso(null);
      });
    }),
  );
  fila.append(acciones);
  return fila;
}

async function cargarAvisos() {
  const { data, error } = await db.from('avisos').select('*').order('creado_en', { ascending: false }).limit(200);
  if (error) throw error;
  return data.map(crearFilaAviso);
}

async function cargarActividad() {
  const [{ data, error }, { data: perfiles }] = await Promise.all([
    db.from('actividad').select('*').order('creado_en', { ascending: false }).limit(200),
    db.from('perfiles').select('id, nombre'),
  ]);
  if (error) throw error;
  const nombres = new Map(perfiles?.map((perfil) => [perfil.id, perfil.nombre]));
  return data.map((evento) => crear('li', '', [
    fecha(evento.creado_en), evento.accion, nombres.get(evento.usuario_id) ?? 'Cuenta eliminada', evento.detalle,
  ].filter(Boolean).join(' · ')));
}

async function cargarArchivos() {
  const { data, error } = await db.from('archivos').select('*, perfiles(nombre), categorias(nombre)')
    .eq('estado', vista).order('creado_en').limit(200);
  if (error) throw error;
  return data.map(crearFilaArchivo);
}

async function contar(tabla, columna, valor) {
  let consulta = db.from(tabla).select('*', { count: 'exact', head: true });
  if (columna) consulta = consulta.eq(columna, valor);
  const { count, error } = await consulta;
  if (error) throw error;
  return count;
}

async function cargar() {
  avisar('aviso', 'Cargando…');
  document.querySelectorAll('[data-vista]').forEach((boton) => {
    boton.setAttribute('aria-pressed', String(boton.dataset.vista === vista));
  });
  const cargadores = { actividad: cargarActividad, quejas: cargarQuejas, avisos: cargarAvisos };
  porId('form-aviso').hidden = vista !== 'avisos';
  const [filas, cuentas, pendientes, quejas, descargas] = await Promise.all([
    (cargadores[vista] ?? cargarArchivos)(),
    contar('perfiles'),
    contar('archivos', 'estado', 'pendiente'),
    contar('quejas', 'estado', 'abierta'),
    contar('actividad', 'accion', 'descarga'),
  ]);
  porId('filas').replaceChildren(...filas);
  avisar('resumen', `${cuentas} cuentas · ${pendientes} pendientes · ${quejas} quejas abiertas · ${descargas} descargas`);
  avisar('aviso', filas.length ? '' : 'No hay elementos en esta sección.');
}

async function mostrarSesion() {
  porId('panel').hidden = true;
  porId('acceso').hidden = false;
  const { data } = await db.auth.getSession();
  if (!data.session) return avisar('aviso');
  const { data: esAdministradora, error } = await db.rpc('es_administradora');
  if (error || !esAdministradora) {
    await db.auth.signOut();
    return avisar('aviso', 'Esta cuenta no tiene permisos de administración.');
  }
  porId('acceso').hidden = true;
  porId('panel').hidden = false;
  await ejecutar(async () => {});
}

porId('acceso').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  if (!db) return avisar('aviso', AVISO_SIN_CONEXION);
  const { error } = await db.auth.signInWithPassword({
    email: porId('correo').value.trim(), password: porId('clave').value,
  });
  if (error) return avisar('aviso', traducirError(error));
  porId('clave').value = '';
  await mostrarSesion();
});
porId('form-aviso').addEventListener('submit', guardarAviso);
porId('form-aviso').addEventListener('reset', (evento) => { evento.preventDefault(); editarAviso(null); });
porId('pestanas').addEventListener('click', (evento) => {
  if (!evento.target.dataset.vista) return;
  vista = evento.target.dataset.vista;
  ejecutar(async () => {});
});
porId('salir').addEventListener('click', async () => {
  await db.auth.signOut();
  porId('filas').replaceChildren();
  await mostrarSesion();
});
if (db) mostrarSesion();
else avisar('aviso', AVISO_SIN_CONEXION);
