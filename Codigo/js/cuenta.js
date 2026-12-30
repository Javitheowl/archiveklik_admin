const direccionBase = () => location.origin + location.pathname;

async function mostrarCuenta() {
  porId('acceso').hidden = Boolean(sesion);
  porId('perfil').hidden = !sesion;
  if (!db) return avisar('cuenta-mensaje', AVISO_SIN_CONEXION);
  if (!sesion) return;
  avisar('perfil-correo', sesion.user.email);
  const { data, error } = await db.from('archivos').select('*')
    .eq('usuario_id', sesion.user.id).order('creado_en', { ascending: false });
  if (error) return avisar('cuenta-mensaje', traducirError(error));
  porId('mis-archivos').replaceChildren(...data.map(crearFilaPropia));
  porId('sin-archivos').hidden = data.length > 0;
}

function crearFilaPropia(archivo) {
  const fila = crear('li');
  const motivo = archivo.motivo_rechazo ? `: ${archivo.motivo_rechazo}` : '';
  fila.append(crear('span', '', `${archivo.titulo} (${archivo.estado}${motivo})`));
  if (archivo.estado !== 'aprobado') {
    fila.append(crearBoton('Eliminar', async () => {
      if (!confirm(`¿Eliminar "${archivo.titulo}"?`)) return;
      try {
        await borrarArchivo(archivo);
        await mostrarCuenta();
      } catch (error) {
        avisar('cuenta-mensaje', traducirError(error));
      }
    }));
  }
  return fila;
}

async function ejecutarAcceso(accion) {
  if (!db) return avisar('cuenta-mensaje', AVISO_SIN_CONEXION);
  const correo = porId('correo').value.trim();
  const clave = porId('clave').value;
  if (!porId('correo').checkValidity() || !correo) return avisar('cuenta-mensaje', 'Escribe un correo válido.');
  if (clave.length < 8) {
    return avisar('cuenta-mensaje', 'La contraseña debe tener al menos 8 caracteres.');
  }
  const nombre = porId('nombre').value.trim();
  if (accion === 'registrar' && !nombre) return avisar('cuenta-mensaje', 'Escribe tu nombre de usuario.');
  avisar('cuenta-mensaje', 'Procesando…');
  const acciones = {
    ingresar: () => db.auth.signInWithPassword({ email: correo, password: clave }),
    registrar: () => db.auth.signUp({
      email: correo, password: clave, options: { data: { nombre }, emailRedirectTo: direccionBase() },
    }),
  };
  const { error } = await acciones[accion]();
  if (error) return avisar('cuenta-mensaje', traducirError(error));
  const exito = {
    ingresar: '',
    registrar: 'Revisa tu correo y abre el enlace para confirmar la cuenta.',
  };
  avisar('cuenta-mensaje', exito[accion]);
  porId('clave').value = '';
}

async function pedirRecuperacion(evento) {
  evento.preventDefault();
  if (!db) return avisar('recuperar-mensaje', AVISO_SIN_CONEXION);
  const campo = porId('correo-recuperar');
  if (!campo.value.trim() || !campo.checkValidity()) return avisar('recuperar-mensaje', 'Escribe un correo válido.');
  avisar('recuperar-mensaje', 'Enviando…');
  const { error } = await db.auth.resetPasswordForEmail(campo.value.trim(), {
    redirectTo: `${direccionBase()}?recuperar=1`,
  });
  avisar('recuperar-mensaje', error ? traducirError(error) : 'Si el correo está registrado, recibirás un enlace.');
}

async function cambiarClave(evento) {
  evento.preventDefault();
  const clave = porId('clave-nueva').value;
  if (clave.length < 8) return avisar('clave-mensaje', 'La contraseña debe tener al menos 8 caracteres.');
  const { error } = await db.auth.updateUser({ password: clave });
  if (error) return avisar('clave-mensaje', traducirError(error));
  history.replaceState(null, '', `${direccionBase()}#cuenta`);
  mostrarPantalla();
}

function actualizarSesion(nueva) {
  sesion = nueva;
  porId('nav-cuenta').textContent = sesion ? 'Mi cuenta' : 'Ingresar';
}

async function iniciar() {
  const parametros = new URLSearchParams(location.search);
  const errorEnlace = parametros.get('error_description');
  if (db) {
    const { data } = await db.auth.getSession();
    actualizarSesion(data.session);
    db.auth.onAuthStateChange((evento, nueva) => {
      const cambio = sesion?.user.id !== nueva?.user.id;
      actualizarSesion(nueva);
      if (cambio) setTimeout(mostrarPantalla);
    });
    await cargarCategorias();
    if (parametros.has('recuperar') && sesion) location.hash = 'nueva-clave';
  }
  window.addEventListener('hashchange', mostrarPantalla);
  mostrarPantalla();
  if (errorEnlace) avisar('cuenta-mensaje', 'El enlace no es válido o ya venció.');
}

porId('acceso').addEventListener('submit', (evento) => {
  evento.preventDefault();
  ejecutarAcceso('ingresar');
});
porId('registrar').addEventListener('click', () => ejecutarAcceso('registrar'));
porId('form-recuperar').addEventListener('submit', pedirRecuperacion);
porId('salir').addEventListener('click', () => db.auth.signOut());
porId('form-clave').addEventListener('submit', cambiarClave);
iniciar();
