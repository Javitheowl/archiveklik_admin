async function mostrarQuejas(idElegido) {
  const selector = porId('queja-obra');
  avisar('queja-mensaje', db ? 'Cargando…' : AVISO_SIN_CONEXION);
  if (!db) return;
  const { data, error } = await db.from('archivos').select('id, titulo, autor_original')
    .eq('estado', 'aprobado').order('titulo');
  if (error) return avisar('queja-mensaje', traducirError(error));
  selector.replaceChildren(
    new Option('Elegir', ''),
    ...data.map((obra) => new Option(`${obra.titulo} (${obra.autor_original})`, obra.id)),
  );
  if (data.some((obra) => obra.id === idElegido)) selector.value = idElegido;
  avisar('queja-mensaje', data.length ? '' : 'Todavía no hay obras publicadas.');
}

async function enviarQueja(evento) {
  evento.preventDefault();
  const formulario = evento.target;
  const detalle = porId('queja-detalle').value.trim();
  if (!porId('queja-obra').value || !porId('queja-motivo').value) {
    return avisar('queja-mensaje', 'Elige la obra y el motivo.');
  }
  if (detalle.length < 10) return avisar('queja-mensaje', 'Explica tu queja con al menos 10 caracteres.');
  const boton = formulario.querySelector('.boton');
  boton.disabled = true;
  avisar('queja-mensaje', 'Enviando…');
  const { error } = await db.from('quejas').insert({
    archivo_id: porId('queja-obra').value,
    usuario_id: sesion.user.id,
    motivo: porId('queja-motivo').value,
    detalle,
  });
  boton.disabled = false;
  if (error) {
    return avisar('queja-mensaje', error.code === '23505'
      ? 'Ya tienes una queja abierta sobre esta obra.' : traducirError(error));
  }
  formulario.reset();
  avisar('queja-mensaje', 'Queja enviada. La administradora la revisará.');
}

porId('form-queja').addEventListener('submit', enviarQueja);
