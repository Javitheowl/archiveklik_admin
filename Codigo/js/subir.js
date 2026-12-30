const TIPOS = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  mp4: 'video/mp4',
  png: 'image/png',
  pdf: 'application/pdf',
  epub: 'application/epub+zip',
  mp3: 'audio/mpeg',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};
const MAXIMO_ARCHIVO = 50 * 1024 * 1024;
const MAXIMO_PORTADA = 2 * 1024 * 1024;
const etiquetas = new Set();

const extensionDe = (archivo) => archivo.name.split('.').pop().toLowerCase();

function pintarEtiquetas() {
  porId('etiquetas').replaceChildren(...[...etiquetas].map((texto) => {
    const item = crear('li');
    const quitar = crear('button', '', `${texto} ✕`);
    quitar.type = 'button';
    quitar.setAttribute('aria-label', `Quitar ${texto}`);
    quitar.addEventListener('click', () => { etiquetas.delete(texto); pintarEtiquetas(); });
    item.append(quitar);
    return item;
  }));
}

function agregarEtiqueta() {
  const campo = porId('etiqueta');
  const texto = campo.value.trim().toLowerCase();
  if (texto && etiquetas.size >= 10) return avisar('mensaje', 'Puedes añadir hasta 10 etiquetas.');
  if (texto) etiquetas.add(texto);
  campo.value = '';
  pintarEtiquetas();
}

function revisarFormulario(formulario) {
  const campos = [...formulario.querySelectorAll('[required]')];
  campos.forEach((campo) => {
    const valido = campo.checkValidity() && campo.value.trim() !== '';
    campo.classList.toggle('invalido', !valido);
    campo.setAttribute('aria-invalid', String(!valido));
  });
  const primero = campos.find((campo) => campo.classList.contains('invalido'));
  primero?.focus();
  if (primero) return 'Completa los campos marcados.';
  const archivo = porId('archivo').files[0];
  const portada = porId('portada').files[0];
  if (extensionDe(archivo).toUpperCase() !== porId('formato').value) return 'El formato no coincide con el archivo.';
  if (archivo.size > MAXIMO_ARCHIVO) return 'El archivo supera los 50 MB.';
  if (portada && !['png', 'jpg', 'jpeg'].includes(extensionDe(portada))) return 'La portada debe ser PNG o JPG.';
  if (portada && portada.size > MAXIMO_PORTADA) return 'La portada supera los 2 MB.';
  return '';
}

async function guardarEnAlmacen(archivo) {
  const extension = extensionDe(archivo);
  const ruta = `${sesion.user.id}/${crypto.randomUUID()}.${extension}`;
  const { error } = await db.storage.from('archivos')
    .upload(ruta, new Blob([archivo], { type: TIPOS[extension] }));
  if (error) throw error;
  return ruta;
}

async function subir(evento) {
  evento.preventDefault();
  const formulario = evento.target;
  const problema = revisarFormulario(formulario);
  if (problema) return avisar('mensaje', problema);
  const boton = formulario.querySelector('.enviar');
  const rutas = [];
  boton.disabled = true;
  avisar('mensaje', 'Subiendo…');
  try {
    const campos = new FormData(formulario);
    const portada = porId('portada').files[0];
    rutas.push(await guardarEnAlmacen(porId('archivo').files[0]));
    if (portada) rutas.push(await guardarEnAlmacen(portada));
    const { error } = await db.from('archivos').insert({
      usuario_id: sesion.user.id,
      autor_original: campos.get('autor').trim(),
      titulo: campos.get('titulo').trim(),
      descripcion: campos.get('descripcion').trim(),
      formato: porId('formato').value,
      forma: porId('forma').value,
      categoria_id: Number(porId('categoria').value),
      etiquetas: [...etiquetas],
      ruta: rutas[0],
      portada_ruta: rutas[1] ?? null,
    });
    if (error) throw error;
    formulario.reset();
    etiquetas.clear();
    pintarEtiquetas();
    avisar('mensaje', 'Archivo enviado. Se publicará cuando sea aprobado.');
  } catch (error) {
    if (rutas.length) await db.storage.from('archivos').remove(rutas);
    avisar('mensaje', traducirError(error));
  } finally {
    boton.disabled = false;
  }
}

porId('archivo').addEventListener('change', (evento) => {
  const elegido = evento.target.files[0];
  const formato = elegido && extensionDe(elegido).toUpperCase();
  if (FORMATOS.includes(formato)) porId('formato').value = formato;
});
porId('agregar').addEventListener('click', agregarEtiqueta);
porId('etiqueta').addEventListener('keydown', (evento) => {
  if (evento.key === 'Enter') { evento.preventDefault(); agregarEtiqueta(); }
});
porId('formulario').addEventListener('submit', subir);
