const FORMATOS = ['DOCX', 'PDF', 'EPUB', 'PNG', 'MP3', 'MP4'];
const CONSULTA = '*, perfiles(nombre), categorias(nombre)';
let sesion = null;
let archivos = [];
let miniaturas = new Map();

const rutaVista = (archivo) => archivo.portada_ruta
  ?? (archivo.forma === 'Fanart' && archivo.formato === 'PNG' ? archivo.ruta : null);

function crearImagen(url, texto) {
  const imagen = crear('img');
  imagen.src = url;
  imagen.alt = texto;
  return imagen;
}

function crearTarjeta(archivo) {
  const tarjeta = crear('li', 'tarjeta');
  const miniatura = crear('div', 'miniatura');
  const url = miniaturas.get(rutaVista(archivo));
  if (url) miniatura.append(crearImagen(url, ''));
  const datos = crear('div', 'datos');
  const tags = crear('ul', 'etiquetas');
  tags.append(...archivo.etiquetas.map((texto) => crear('li', '', texto)));
  datos.append(
    crear('h2', '', archivo.titulo),
    crear('span', '', `${archivo.formato} · ${archivo.categorias.nombre}`),
    tags,
  );
  const enlace = crear('a', 'boton', 'entrar');
  enlace.href = `#detalle/${archivo.id}`;
  tarjeta.append(miniatura, datos, enlace);
  return tarjeta;
}

function filtrar() {
  const texto = porId('busqueda').value.trim().toLowerCase();
  const formato = porId('filtro-formato').value;
  const forma = porId('filtro-forma').value;
  const categoria = porId('filtro-categoria').value;
  const etiqueta = porId('filtro-etiqueta').value;
  const visibles = archivos.filter((archivo) =>
    [archivo.titulo, archivo.autor_original, ...archivo.etiquetas].some((valor) => valor.toLowerCase().includes(texto))
    && (!formato || archivo.formato === formato)
    && (!forma || archivo.forma === forma)
    && (!etiqueta || archivo.etiquetas.includes(etiqueta))
    && (!categoria || String(archivo.categoria_id) === categoria));
  porId('lista').replaceChildren(...visibles.map(crearTarjeta));
  avisar('estado-lista', visibles.length ? ''
    : archivos.length ? 'No hay archivos que coincidan con la búsqueda.' : 'Todavía no hay archivos publicados.');
}

async function cargarEtiquetas() {
  if (!db) return;
  const { data } = await db.from('etiquetas').select('nombre').order('nombre');
  const nombres = (data ?? []).map(({ nombre }) => nombre);
  const selector = porId('filtro-etiqueta');
  const elegida = selector.value;
  selector.replaceChildren(new Option('Todas', ''), ...nombres.map((nombre) => new Option(nombre)));
  selector.value = nombres.includes(elegida) ? elegida : '';
  porId('etiquetas-existentes').replaceChildren(...nombres.map((nombre) => new Option(nombre)));
}

async function cargarBiblioteca() {
  if (!db) return avisar('estado-lista', AVISO_SIN_CONEXION);
  avisar('estado-lista', 'Cargando…');
  await cargarEtiquetas();
  const { data, error } = await db.from('archivos').select(CONSULTA)
    .eq('estado', 'aprobado').order('creado_en', { ascending: false }).limit(200);
  if (error) return avisar('estado-lista', traducirError(error));
  archivos = data;
  miniaturas = await firmarRutas(data.map(rutaVista).filter(Boolean));
  filtrar();
}

async function descargar(archivo) {
  if (!sesion) {
    location.hash = 'cuenta';
    return;
  }
  const nombre = `${archivo.titulo.replace(/[^\p{L}\p{N} _-]/gu, '')}.${archivo.formato.toLowerCase()}`;
  const { data, error } = await db.storage.from('archivos').createSignedUrl(archivo.ruta, 60, { download: nombre });
  if (error) return avisar('detalle-mensaje', traducirError(error));
  if (archivo.estado === 'aprobado') await db.rpc('registrar_descarga', { id_archivo: archivo.id });
  location.assign(data.signedUrl);
}

async function mostrarDetalle(id) {
  const vista = porId('detalle-vista');
  const boton = porId('descargar');
  boton.disabled = true;
  vista.replaceChildren();
  porId('detalle-queja').hidden = true;
  ['detalle-titulo', 'detalle-autor', 'detalle-descripcion'].forEach((campo) => avisar(campo));
  if (!db) return avisar('detalle-mensaje', AVISO_SIN_CONEXION);
  avisar('detalle-mensaje', 'Cargando…');
  const { data, error } = await db.from('archivos').select(CONSULTA).eq('id', id).maybeSingle();
  if (error || !data) return avisar('detalle-mensaje', 'El archivo no está disponible.');
  const ruta = rutaVista(data);
  const url = (await firmarRutas(ruta ? [ruta] : [])).get(ruta);
  if (location.hash !== `#detalle/${id}`) return;
  avisar('detalle-titulo', data.titulo);
  avisar('detalle-autor', `Autor original: ${data.autor_original} · Subido por ${data.perfiles.nombre} · ${data.forma} · ${data.categorias.nombre}`);
  avisar('detalle-descripcion', data.descripcion);
  vista.append(url ? crearImagen(url, data.titulo) : crear('span', '', data.formato));
  avisar('detalle-mensaje', sesion ? '' : 'Inicia sesión para descargar.');
  boton.textContent = sesion ? 'Descargar' : 'Ingresar para descargar';
  boton.disabled = false;
  boton.onclick = () => descargar(data);
  porId('detalle-queja').href = `#quejas/${data.id}`;
  porId('detalle-queja').hidden = data.estado !== 'aprobado';
}

function mostrarPantalla() {
  const [nombre, id] = location.hash.slice(1).split('/');
  let destino = document.querySelector(`main > section[id="${nombre}"]`) ?? porId('inicio');
  if (['subir', 'quejas', 'nueva-clave'].includes(destino.id) && !sesion) destino = porId('cuenta');
  document.querySelectorAll('main > section').forEach((seccion) => {
    seccion.hidden = seccion !== destino;
    seccion.classList.remove('voltear');
  });
  document.querySelectorAll('.navegacion a').forEach((enlace) => {
    enlace.toggleAttribute('aria-current', enlace.hash === `#${destino.id}`);
  });
  if (destino.id === 'informacion') {
    destino.classList.add('voltear');
    mostrarAvisos();
  }
  if (destino.id === 'subir') cargarEtiquetas();
  if (destino.id === 'biblioteca') cargarBiblioteca();
  if (destino.id === 'detalle') mostrarDetalle(id);
  if (destino.id === 'cuenta') mostrarCuenta();
  if (destino.id === 'quejas') mostrarQuejas(id);
  window.scrollTo(0, 0);
}

async function cargarCategorias() {
  if (!db) return;
  const { data } = await db.from('categorias').select('id, nombre').order('id');
  for (const selector of [porId('categoria'), porId('filtro-categoria')]) {
    selector.append(...(data ?? []).map(({ id, nombre }) => new Option(nombre, id)));
  }
}

for (const selector of [porId('formato'), porId('filtro-formato')]) {
  selector.append(...FORMATOS.map((formato) => new Option(formato)));
}
porId('filtro-forma').append(...[...porId('forma').options].slice(1).map((opcion) => new Option(opcion.text)));
porId('busqueda').addEventListener('input', filtrar);
document.querySelector('.filtro-menu').addEventListener('change', filtrar);
document.querySelector('.filtro-menu').addEventListener('reset', () => setTimeout(filtrar));
document.querySelector('.buscador').addEventListener('submit', (evento) => { evento.preventDefault(); filtrar(); });
