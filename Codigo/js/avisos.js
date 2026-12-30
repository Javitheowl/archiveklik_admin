async function mostrarAvisos() {
  avisar('avisos-estado', db ? 'Cargando…' : AVISO_SIN_CONEXION);
  if (!db) return;
  const { data, error } = await db.from('avisos').select('*').order('creado_en', { ascending: false }).limit(30);
  if (error) return avisar('avisos-estado', traducirError(error));
  porId('avisos').replaceChildren(...data.map(crearAviso));
  avisar('avisos-estado', data.length ? '' : 'Aún no hay eventos publicados.');
}
