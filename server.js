require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./database');
const { sendEvent } = require('./eventClient');

const app = express();
const DIFICULTADES = new Set(['facil', 'media', 'dificil']);
const ESTADOS = new Set(['planificada', 'completada', 'cancelada']);

app.use(cors());
app.use(express.json({ limit: '64kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Las consultas se preparan una vez para reutilizarlas y mantener los datos parametrizados.
const consultas = {
  listar: db.prepare('SELECT * FROM rodadas ORDER BY fecha_hora ASC, id ASC'),
  buscar: db.prepare('SELECT * FROM rodadas WHERE nombre LIKE ? OR destino LIKE ? ORDER BY fecha_hora ASC, id ASC'),
  obtener: db.prepare('SELECT * FROM rodadas WHERE id = ?'),
  crear: db.prepare(`
    INSERT INTO rodadas (nombre, destino, punto_encuentro, fecha_hora, distancia_km, dificultad, estado, descripcion)
    VALUES (@nombre, @destino, @punto_encuentro, @fecha_hora, @distancia_km, @dificultad, @estado, @descripcion)
  `),
  actualizar: db.prepare(`
    UPDATE rodadas SET nombre = @nombre, destino = @destino, punto_encuentro = @punto_encuentro,
      fecha_hora = @fecha_hora, distancia_km = @distancia_km, dificultad = @dificultad,
      estado = @estado, descripcion = @descripcion, updated_at = @updated_at
    WHERE id = @id
  `),
  eliminar: db.prepare('DELETE FROM rodadas WHERE id = ?'),
  comprobar: db.prepare('SELECT 1 AS ok'),
};

function validarId(req, res, next) {
  const { id } = req.params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    return res.status(400).json({ error: 'El ID debe ser un entero positivo seguro.' });
  }
  req.rodadaId = Number(id);
  next();
}

function validarRodada(datos) {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    return { error: 'El cuerpo debe ser un objeto JSON.' };
  }

  const rodada = {};
  for (const [campo, maximo] of [['nombre', 100], ['destino', 100], ['punto_encuentro', 150]]) {
    if (typeof datos[campo] !== 'string' || !datos[campo].trim() || datos[campo].trim().length > maximo) {
      return { error: `${campo} debe ser un texto no vacío de máximo ${maximo} caracteres.` };
    }
    rodada[campo] = datos[campo].trim();
  }

  const fecha = typeof datos.fecha_hora === 'string'
    ? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(datos.fecha_hora)
    : null;
  if (!fecha) {
    return { error: 'fecha_hora debe tener el formato YYYY-MM-DDTHH:mm.' };
  }
  const [, anio, mes, dia, hora, minuto] = fecha.map(Number);
  const fechaCalendario = new Date(0);
  fechaCalendario.setUTCFullYear(anio, mes, 0);
  const diasDelMes = mes >= 1 && mes <= 12 ? fechaCalendario.getUTCDate() : 0;
  if (anio < 1 || dia < 1 || dia > diasDelMes || hora > 23 || minuto > 59) {
    return { error: 'fecha_hora debe ser una fecha y hora válidas.' };
  }
  rodada.fecha_hora = datos.fecha_hora;

  if (typeof datos.distancia_km !== 'number' || !Number.isFinite(datos.distancia_km) || datos.distancia_km <= 0) {
    return { error: 'distancia_km debe ser un número finito mayor que cero.' };
  }
  rodada.distancia_km = datos.distancia_km;

  if (!DIFICULTADES.has(datos.dificultad)) {
    return { error: 'dificultad debe ser facil, media o dificil.' };
  }
  rodada.dificultad = datos.dificultad;

  if (!ESTADOS.has(datos.estado)) {
    return { error: 'estado debe ser planificada, completada o cancelada.' };
  }
  rodada.estado = datos.estado;

  if (datos.descripcion !== undefined && (typeof datos.descripcion !== 'string' || datos.descripcion.length > 500)) {
    return { error: 'descripcion debe ser un texto de máximo 500 caracteres.' };
  }
  rodada.descripcion = datos.descripcion ?? '';
  return { rodada };
}

// Los handlers mantienen cada operación aislada para añadir eventClient.js después.
app.get('/api/health', (req, res) => {
  try {
    consultas.comprobar.get();
    res.json({ status: 'ok', aplicacion: 'RutaMoto', database: 'SQLite' });
  } catch (error) {
    res.status(503).json({ status: 'error', aplicacion: 'RutaMoto', database: 'no disponible' });
  }
});

app.get('/api/rodadas', async (req, res) => {
  if (req.query.buscar !== undefined && typeof req.query.buscar !== 'string') {
    return res.status(400).json({ error: 'buscar debe ser un texto.' });
  }
  const buscar = req.query.buscar?.trim();
  const rodadas = buscar ? consultas.buscar.all(`%${buscar}%`, `%${buscar}%`) : consultas.listar.all();
  await sendEvent({
    action: 'QUERY',
    title: 'Listado de rodadas consultado',
    description: buscar ? `Se consultó el listado de rodadas con un término de búsqueda.` : 'Se consultó el listado de rodadas.',
    payload: { tipo: 'listado', cantidad: rodadas.length },
    ...(buscar ? { query_term: buscar.slice(0, 150) } : {}),
  });
  res.json(rodadas);
});

app.get('/api/rodadas/:id', validarId, async (req, res) => {
  const rodada = consultas.obtener.get(req.rodadaId);
  if (!rodada) return res.status(404).json({ error: 'Rodada no encontrada.' });
  await sendEvent({
    action: 'QUERY',
    title: 'Rodada individual consultada',
    description: `Se consultó la rodada ${rodada.id}: ${rodada.nombre}.`,
    payload: { tipo: 'individual', id: rodada.id, cantidad: 1 },
  });
  res.json(rodada);
});

app.post('/api/rodadas', async (req, res) => {
  const { rodada, error } = validarRodada(req.body);
  if (error) return res.status(400).json({ error });
  const resultado = consultas.crear.run(rodada);
  const creada = consultas.obtener.get(resultado.lastInsertRowid);
  await sendEvent({
    action: 'CREATE',
    title: 'Nueva rodada registrada',
    description: `Se registró una rodada hacia ${creada.destino}.`,
    payload: { id: creada.id, nombre: creada.nombre, destino: creada.destino, estado: creada.estado },
  });
  res.status(201).json(creada);
});

app.put('/api/rodadas/:id', validarId, async (req, res) => {
  const existente = consultas.obtener.get(req.rodadaId);
  if (!existente) return res.status(404).json({ error: 'Rodada no encontrada.' });
  const { rodada, error } = validarRodada(req.body);
  if (error) return res.status(400).json({ error });

  // Garantiza que updated_at avance incluso si la edición ocurre en el mismo milisegundo.
  const ahora = Date.now();
  const anterior = Date.parse(existente.updated_at);
  const updated_at = new Date(Math.max(ahora, Number.isFinite(anterior) ? anterior + 1 : ahora)).toISOString();
  consultas.actualizar.run({ ...rodada, id: req.rodadaId, updated_at });
  const actualizada = consultas.obtener.get(req.rodadaId);
  await sendEvent({
    action: 'UPDATE',
    title: 'Rodada actualizada',
    description: `Se actualizó la rodada ${actualizada.id}: ${actualizada.nombre}.`,
    payload: { id: actualizada.id, nombre: actualizada.nombre, destino: actualizada.destino, estado: actualizada.estado },
  });
  res.json(actualizada);
});

app.delete('/api/rodadas/:id', validarId, async (req, res) => {
  const existente = consultas.obtener.get(req.rodadaId);
  if (!existente) return res.status(404).json({ error: 'Rodada no encontrada.' });
  const resultado = consultas.eliminar.run(req.rodadaId);
  if (!resultado.changes) return res.status(404).json({ error: 'Rodada no encontrada.' });
  await sendEvent({
    action: 'DELETE',
    title: 'Rodada eliminada',
    description: `Se eliminó la rodada ${existente.id}: ${existente.nombre}.`,
    payload: { id: existente.id, nombre: existente.nombre, destino: existente.destino },
  });
  res.json({ mensaje: 'Rodada eliminada correctamente.', id: req.rodadaId });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint no encontrado.' }));

app.use((error, req, res, next) => {
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El cuerpo JSON no es válido.' });
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: 'El cuerpo supera el límite de 64 KB.' });
  }
  console.error('Error del servidor:', error);
  res.status(500).json({ error: 'Error interno del servidor.' });
});

if (require.main === module) {
  const port = process.env.PORT || 3001;
  app.listen(port, () => console.log(`RutaMoto disponible en http://localhost:${port}`));
}

module.exports = app;
