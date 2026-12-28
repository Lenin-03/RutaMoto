const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const { createServer } = require('node:http');
const { mkdtempSync, rmSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const datosValidos = {
  nombre: 'Ruta al volcán',
  destino: 'Cotopaxi',
  punto_encuentro: 'Parque central',
  fecha_hora: '2027-02-10T08:30',
  distancia_km: 42,
  dificultad: 'media',
  estado: 'planificada',
  descripcion: 'Salida de prueba',
};

function escuchar(servidor) {
  return new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
}

function cerrar(servidor) {
  return new Promise((resolve, reject) => servidor.close((error) => error ? reject(error) : resolve()));
}

test('CRUD HTTP con SQLite temporal y Event Manager simulado', async (t) => {
  const carpeta = mkdtempSync(path.join(os.tmpdir(), 'rutamoto-test-'));
  const eventos = [];
  const eventManager = createServer(async (req, res) => {
    assert.equal(req.method, 'POST');
    assert.equal(req.url, '/events');
    assert.match(req.headers['content-type'], /application\/json/);
    const partes = [];
    for await (const parte of req) partes.push(parte);
    eventos.push(JSON.parse(Buffer.concat(partes).toString('utf8')));
    res.writeHead(201, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });

  await escuchar(eventManager);
  process.env.RUTAMOTO_DB_PATH = path.join(carpeta, 'rodadas.sqlite');
  process.env.EVENT_MANAGER_URL = `http://127.0.0.1:${eventManager.address().port}`;
  const app = require('../server');
  const db = require('../database');
  const servidor = createServer(app);
  await escuchar(servidor);
  const base = `http://127.0.0.1:${servidor.address().port}`;

  t.after(async () => {
    await cerrar(servidor);
    if (eventManager.listening) await cerrar(eventManager);
    db.close();
    rmSync(carpeta, { recursive: true, force: true });
    delete process.env.RUTAMOTO_DB_PATH;
    delete process.env.EVENT_MANAGER_URL;
  });

  async function solicitar(ruta, metodo = 'GET', datos) {
    const respuesta = await fetch(`${base}${ruta}`, {
      method: metodo,
      headers: datos === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: datos === undefined ? undefined : JSON.stringify(datos),
    });
    return { status: respuesta.status, body: await respuesta.json() };
  }

  let id;
  await t.test('CREATE registra la rodada y envía su evento', async () => {
    const { status, body } = await solicitar('/api/rodadas', 'POST', datosValidos);
    assert.equal(status, 201);
    assert.ok(Number.isSafeInteger(body.id));
    assert.equal(body.nombre, datosValidos.nombre);
    assert.equal(body.destino, datosValidos.destino);
    assert.equal(body.descripcion, datosValidos.descripcion);
    assert.ok(body.created_at);
    id = body.id;
    assert.deepEqual(eventos.at(-1), {
      source: 'rutamoto-lenin',
      entity: 'rodada',
      action: 'CREATE',
      title: 'Nueva rodada registrada',
      description: `Se registró una rodada hacia ${datosValidos.destino}.`,
      payload: { id, nombre: datosValidos.nombre, destino: datosValidos.destino, estado: datosValidos.estado },
    });
  });

  await t.test('QUERY lista, busca y consulta por ID con eventos', async () => {
    const lista = await solicitar('/api/rodadas');
    assert.equal(lista.status, 200);
    assert.deepEqual(lista.body.map((rodada) => rodada.id), [id]);
    assert.deepEqual(eventos.at(-1).payload, { tipo: 'listado', cantidad: 1 });
    assert.equal(eventos.at(-1).action, 'QUERY');

    const busqueda = await solicitar('/api/rodadas?buscar=Cotopaxi');
    assert.equal(busqueda.status, 200);
    assert.deepEqual(busqueda.body.map((rodada) => rodada.id), [id]);
    assert.equal(eventos.at(-1).query_term, 'Cotopaxi');
    assert.deepEqual(eventos.at(-1).payload, { tipo: 'listado', cantidad: 1 });

    const vacia = await solicitar('/api/rodadas?buscar=Inexistente');
    assert.deepEqual(vacia.body, []);
    assert.deepEqual(eventos.at(-1).payload, { tipo: 'listado', cantidad: 0 });

    const individual = await solicitar(`/api/rodadas/${id}`);
    assert.equal(individual.status, 200);
    assert.equal(individual.body.id, id);
    assert.deepEqual(eventos.at(-1).payload, { tipo: 'individual', id, cantidad: 1 });
  });

  await t.test('validaciones y errores 400 no registran eventos', async () => {
    const cantidad = eventos.length;
    for (const cambio of [
      { nombre: '   ' },
      { fecha_hora: '2027-02-30T08:30' },
      { distancia_km: 0 },
      { dificultad: 'extrema' },
      { estado: 'desconocida' },
      { descripcion: 'x'.repeat(501) },
    ]) {
      const resultado = await solicitar('/api/rodadas', 'POST', { ...datosValidos, ...cambio });
      assert.equal(resultado.status, 400);
      assert.ok(resultado.body.error);
    }
    assert.equal((await solicitar('/api/rodadas/0')).status, 400);
    assert.equal((await solicitar('/api/rodadas?buscar=a&buscar=b')).status, 400);
    const jsonInvalido = await fetch(`${base}/api/rodadas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    });
    assert.equal(jsonInvalido.status, 400);
    assert.equal(eventos.length, cantidad);
  });

  await t.test('errores 404 para recursos y rutas ausentes', async () => {
    const ausente = id + 1000;
    assert.equal((await solicitar(`/api/rodadas/${ausente}`)).status, 404);
    assert.equal((await solicitar(`/api/rodadas/${ausente}`, 'PUT', datosValidos)).status, 404);
    assert.equal((await solicitar(`/api/rodadas/${ausente}`, 'DELETE')).status, 404);
    assert.equal((await solicitar('/api/desconocido')).status, 404);
  });

  await t.test('UPDATE modifica la rodada y envía su evento', async () => {
    const cambios = { ...datosValidos, nombre: 'Ruta editada', estado: 'completada' };
    assert.equal((await solicitar(`/api/rodadas/${id}`, 'PUT', { ...cambios, distancia_km: -1 })).status, 400);
    const { status, body } = await solicitar(`/api/rodadas/${id}`, 'PUT', cambios);
    assert.equal(status, 200);
    assert.equal(body.nombre, cambios.nombre);
    assert.equal(body.estado, cambios.estado);
    assert.equal(eventos.at(-1).action, 'UPDATE');
    assert.deepEqual(eventos.at(-1).payload, {
      id, nombre: cambios.nombre, destino: cambios.destino, estado: cambios.estado,
    });
    assert.equal((await solicitar(`/api/rodadas/${id}`)).body.nombre, cambios.nombre);
  });

  await t.test('DELETE elimina la rodada y envía su evento', async () => {
    const { status, body } = await solicitar(`/api/rodadas/${id}`, 'DELETE');
    assert.equal(status, 200);
    assert.deepEqual(body, { mensaje: 'Rodada eliminada correctamente.', id });
    assert.equal(eventos.at(-1).action, 'DELETE');
    assert.deepEqual(eventos.at(-1).payload, { id, nombre: 'Ruta editada', destino: datosValidos.destino });
    assert.equal((await solicitar(`/api/rodadas/${id}`)).status, 404);
  });

  await t.test('CRUD continúa cuando Event Manager está desconectado', async () => {
    await cerrar(eventManager);
    const originalWarn = console.warn;
    const advertencias = [];
    console.warn = (mensaje) => advertencias.push(mensaje);
    try {
      const creada = await solicitar('/api/rodadas', 'POST', datosValidos);
      assert.equal(creada.status, 201);
      const nuevoId = creada.body.id;
      assert.equal((await solicitar('/api/rodadas')).status, 200);
      assert.equal((await solicitar(`/api/rodadas/${nuevoId}`)).status, 200);
      assert.equal((await solicitar(`/api/rodadas/${nuevoId}`, 'PUT', { ...datosValidos, estado: 'cancelada' })).status, 200);
      assert.equal((await solicitar(`/api/rodadas/${nuevoId}`, 'DELETE')).status, 200);
      assert.equal((await solicitar(`/api/rodadas/${nuevoId}`)).status, 404);
    } finally {
      console.warn = originalWarn;
    }
    assert.equal(advertencias.length, 5);
    for (const advertencia of advertencias) assert.match(advertencia, /\[Event Manager\] No se registró/);
  });
});
