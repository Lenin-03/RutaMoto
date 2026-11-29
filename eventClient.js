const EVENT_MANAGER_URL = (process.env.EVENT_MANAGER_URL || 'http://localhost:3000')
  .trim()
  .replace(/\/+$/, '');
const EVENT_ENDPOINT = `${EVENT_MANAGER_URL}/events`;
const TIMEOUT_MS = 3000;

// Envía un único evento. Un fallo externo se informa, pero nunca interrumpe el CRUD local.
async function sendEvent({ action, title, description, payload, query_term }) {
  const evento = {
    source: 'rutamoto-lenin',
    entity: 'rodada',
    action,
    title,
    description,
    payload,
  };
  if (query_term !== undefined) evento.query_term = query_term;

  try {
    const respuesta = await fetch(EVENT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(evento),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!respuesta.ok) {
      console.warn(`[Event Manager] No se registró ${action}: HTTP ${respuesta.status}.`);
      return { ok: false, status: respuesta.status };
    }

    const resultado = await respuesta.json().catch(() => null);
    if (resultado?.ok === false) {
      console.warn(`[Event Manager] Rechazó el evento ${action}.`);
      return { ok: false, status: respuesta.status };
    }
    return { ok: true, status: respuesta.status };
  } catch (error) {
    const motivo = error.name === 'TimeoutError' || error.name === 'AbortError'
      ? `tiempo de espera agotado (${TIMEOUT_MS} ms)`
      : error.message;
    console.warn(`[Event Manager] No se registró ${action}: ${motivo}.`);
    return { ok: false, error: motivo };
  }
}

module.exports = { sendEvent };
