const db = window.supabase && CONFIG.supabaseUrl && CONFIG.supabaseKey
  ? window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, { auth: { flowType: 'pkce' } })
  : null;

const AVISO_SIN_CONEXION = window.supabase
  ? 'Falta configurar Supabase en js/config.js.'
  : 'No se pudo cargar la librería de Supabase. Revisa tu conexión a internet.';

const porId = (id) => document.getElementById(id);

function crear(tipo, clase, texto) {
  const elemento = document.createElement(tipo);
  if (clase) elemento.className = clase;
  if (texto) elemento.textContent = texto;
  return elemento;
}

function crearBoton(texto, accion) {
  const boton = crear('button', 'boton', texto);
  boton.type = 'button';
  boton.addEventListener('click', accion);
  return boton;
}

function avisar(id, texto = '') {
  porId(id).textContent = texto;
}

function traducirError({ message = '' }) {
  const traducciones = [
    ['Invalid login credentials', 'Correo o contraseña incorrectos.'],
    ['Email not confirmed', 'Confirma tu correo antes de ingresar.'],
    ['rate limit', 'Se alcanzó el límite de envíos. Inténtalo más tarde.'],
    ['not authorized', 'El servidor de correo no puede enviar a esta dirección.'],
    ['Password should', 'La contraseña no cumple los requisitos mínimos.'],
    ['exceeded the maximum', 'El archivo supera el tamaño máximo.'],
    ['row-level security', 'No tienes permiso para esta acción.'],
    ['Failed to fetch', 'No hay conexión con el servidor.'],
  ];
  const encontrada = traducciones.find(([clave]) => message.includes(clave));
  return encontrada ? encontrada[1] : message || 'Ocurrió un error.';
}

function crearAviso(aviso) {
  const fila = crear('li');
  const datos = crear('div', 'datos');
  const dia = aviso.fecha ? ` · ${new Date(`${aviso.fecha}T00:00`).toLocaleDateString('es-CL')}` : '';
  datos.append(
    crear('h3', '', aviso.titulo),
    crear('small', '', `${aviso.tipo}${dia}`),
    crear('p', 'texto-aviso', aviso.contenido),
  );
  fila.append(datos);
  return fila;
}

async function firmarRutas(rutas) {
  if (!rutas.length) return new Map();
  const { data } = await db.storage.from('archivos').createSignedUrls(rutas, 3600);
  return new Map((data ?? []).filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl]));
}

async function borrarArchivo(archivo) {
  const { data, error } = await db.from('archivos').delete().eq('id', archivo.id).select('id');
  if (error) throw error;
  if (!data.length) throw new Error('No tienes permiso para eliminar este archivo.');
  const { error: errorAlmacen } = await db.storage.from('archivos')
    .remove([archivo.ruta, archivo.portada_ruta].filter(Boolean));
  if (errorAlmacen) throw errorAlmacen;
}
