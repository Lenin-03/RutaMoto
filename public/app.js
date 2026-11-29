const elementos = {
  nueva: document.querySelector('#nueva-rodada'),
  buscar: document.querySelector('#buscar'),
  limpiar: document.querySelector('#limpiar-busqueda'),
  cargando: document.querySelector('#cargando'),
  lista: document.querySelector('#lista-rodadas'),
  vacio: document.querySelector('#estado-vacio'),
  vacioTitulo: document.querySelector('#vacio-titulo'),
  vacioTexto: document.querySelector('#vacio-texto'),
  vacioAccion: document.querySelector('#vacio-accion'),
  conteo: document.querySelector('#resultado-conteo'),
  total: document.querySelector('#total-rodadas'),
  planificadas: document.querySelector('#total-planificadas'),
  completadas: document.querySelector('#total-completadas'),
  canceladas: document.querySelector('#total-canceladas'),
  mensaje: document.querySelector('#mensaje'),
  dialogo: document.querySelector('#form-dialog'),
  formulario: document.querySelector('#rodada-form'),
  tituloFormulario: document.querySelector('#form-title'),
  subtituloFormulario: document.querySelector('#form-subtitle'),
  errorFormulario: document.querySelector('#form-error'),
  guardar: document.querySelector('#guardar-rodada'),
  descripcionConteo: document.querySelector('#descripcion-conteo'),
};

const etiquetasEstado = { planificada: 'Planificada', completada: 'Completada', cancelada: 'Cancelada' };
const etiquetasDificultad = { facil: 'Fácil', media: 'Media', dificil: 'Difícil' };
const iconoUbicacion = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="10" r="2.3" stroke="currentColor" stroke-width="1.8"/></svg>';
const iconoReloj = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const iconoRuta = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 18c3-8 8-3 10-10 1-3 3-3 4-3M5 18h.01M19 5h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

let todasLasRodadas = [];
let editandoId = null;
let temporizadorBusqueda;
let temporizadorMensaje;
let solicitudLista = 0;

async function solicitar(url, opciones) {
  let respuesta;
  try {
    respuesta = await fetch(url, opciones);
  } catch {
    throw new Error('No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.');
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    const mensajes = { 400: 'Revisa los datos ingresados.', 404: 'La rodada ya no existe.', 500: 'El servidor tuvo un problema. Inténtalo de nuevo.' };
    throw new Error(datos.error || mensajes[respuesta.status] || 'No se pudo completar la solicitud.');
  }
  return datos;
}

function mostrarMensaje(texto, esError = false) {
  clearTimeout(temporizadorMensaje);
  elementos.mensaje.textContent = texto;
  elementos.mensaje.classList.toggle('is-error', esError);
  elementos.mensaje.hidden = false;
  temporizadorMensaje = setTimeout(() => { elementos.mensaje.hidden = true; }, 5000);
}

function actualizarEstadisticas() {
  elementos.total.textContent = todasLasRodadas.length;
  for (const estado of ['planificada', 'completada', 'cancelada']) {
    const destino = { planificada: 'planificadas', completada: 'completadas', cancelada: 'canceladas' }[estado];
    elementos[destino].textContent = todasLasRodadas.filter((rodada) => rodada.estado === estado).length;
  }
}

function crearElemento(etiqueta, clase, texto) {
  const elemento = document.createElement(etiqueta);
  if (clase) elemento.className = clase;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

function crearDato(icono, texto) {
  const dato = crearElemento('span');
  dato.insertAdjacentHTML('afterbegin', icono); // Solo se insertan SVG constantes del código.
  dato.append(document.createTextNode(texto));
  return dato;
}

function crearTarjeta(rodada) {
  const tarjeta = crearElemento('article', 'ride-card');
  const fecha = new Date(`${rodada.fecha_hora}:00`);
  const fechaValida = !Number.isNaN(fecha.getTime());
  const dia = fechaValida ? String(fecha.getDate()).padStart(2, '0') : '--';
  const mes = fechaValida ? new Intl.DateTimeFormat('es', { month: 'short' }).format(fecha).replace('.', '') : '---';
  const hora = fechaValida ? new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit', hour12: false }).format(fecha) : rodada.fecha_hora;

  const fechaVisual = crearElemento('div', 'ride-date');
  fechaVisual.append(crearElemento('span', 'ride-date-day', dia), crearElemento('span', 'ride-date-month', mes));
  const contenido = crearElemento('div', 'ride-content');
  const tituloFila = crearElemento('div', 'ride-title-row');
  tituloFila.append(crearElemento('h3', 'ride-title', rodada.nombre));
  const claseEstado = Object.hasOwn(etiquetasEstado, rodada.estado) ? rodada.estado : 'planificada';
  tituloFila.append(crearElemento('span', `badge badge-${claseEstado}`, etiquetasEstado[rodada.estado] || rodada.estado));
  const metadatos = crearElemento('div', 'ride-meta');
  metadatos.append(
    crearDato(iconoUbicacion, rodada.destino),
    crearDato(iconoReloj, `${dia} ${mes} · ${hora}`),
    crearDato(iconoRuta, `${rodada.distancia_km} km · ${etiquetasDificultad[rodada.dificultad] || rodada.dificultad}`),
  );
  contenido.append(tituloFila, metadatos);
  if (rodada.punto_encuentro) contenido.append(crearElemento('p', 'ride-description', `Encuentro: ${rodada.punto_encuentro}`));
  if (rodada.descripcion) contenido.append(crearElemento('p', 'ride-description', rodada.descripcion));

  const acciones = crearElemento('div', 'ride-actions');
  const editar = crearElemento('button', 'action-button', 'Editar');
  editar.type = 'button';
  editar.setAttribute('aria-label', `Editar ${rodada.nombre}`);
  editar.addEventListener('click', () => abrirFormulario(rodada));
  const eliminar = crearElemento('button', 'action-button action-delete', 'Eliminar');
  eliminar.type = 'button';
  eliminar.setAttribute('aria-label', `Eliminar ${rodada.nombre}`);
  eliminar.addEventListener('click', () => eliminarRodada(rodada));
  acciones.append(editar, eliminar);
  tarjeta.append(fechaVisual, contenido, acciones);
  return tarjeta;
}

function mostrarListado(rodadas) {
  elementos.lista.replaceChildren(...rodadas.map(crearTarjeta));
  elementos.conteo.textContent = rodadas.length;
  elementos.cargando.hidden = true;
  elementos.lista.hidden = rodadas.length === 0;
  elementos.vacio.hidden = rodadas.length !== 0;
  const buscando = Boolean(elementos.buscar.value.trim());
  elementos.limpiar.hidden = !buscando;
  elementos.vacioTitulo.textContent = buscando ? 'No encontramos esa ruta' : 'Tu próxima aventura te espera';
  elementos.vacioTexto.textContent = buscando
    ? 'Prueba con otro nombre o destino para encontrar tu rodada.'
    : 'Aún no tienes rodadas. Crea la primera y empieza a planear el camino.';
  elementos.vacioAccion.textContent = buscando ? 'Limpiar búsqueda' : 'Crear mi primera rodada';
}

async function cargarListado() {
  const secuencia = ++solicitudLista;
  const buscar = elementos.buscar.value.trim();
  elementos.cargando.hidden = false;
  elementos.lista.hidden = true;
  elementos.vacio.hidden = true;
  elementos.limpiar.hidden = !buscar;
  try {
    const url = buscar ? `/api/rodadas?buscar=${encodeURIComponent(buscar)}` : '/api/rodadas';
    const rodadas = await solicitar(url);
    if (secuencia !== solicitudLista) return;
    if (!buscar) {
      todasLasRodadas = rodadas;
      actualizarEstadisticas();
    }
    mostrarListado(rodadas);
  } catch (error) {
    if (secuencia !== solicitudLista) return;
    elementos.cargando.hidden = true;
    mostrarMensaje(error.message, true);
  }
}

async function refrescarDespuesDeCambio() {
  const buscar = elementos.buscar.value.trim();
  if (!buscar) return cargarListado();
  try {
    todasLasRodadas = await solicitar('/api/rodadas');
    actualizarEstadisticas();
  } catch (error) {
    mostrarMensaje(error.message, true);
  }
  return cargarListado();
}

function abrirFormulario(rodada = null) {
  editandoId = rodada?.id ?? null;
  elementos.formulario.reset();
  elementos.errorFormulario.hidden = true;
  elementos.descripcionConteo.textContent = '0';
  elementos.tituloFormulario.textContent = rodada ? 'Editar rodada' : 'Nueva rodada';
  elementos.subtituloFormulario.textContent = rodada ? 'Ajusta los detalles de tu ruta.' : 'Los mejores viajes empiezan con un buen plan.';
  elementos.guardar.textContent = rodada ? 'Guardar cambios' : 'Guardar rodada';
  if (rodada) {
    for (const campo of ['nombre', 'destino', 'punto_encuentro', 'fecha_hora', 'distancia_km', 'dificultad', 'estado', 'descripcion']) {
      elementos.formulario.elements[campo].value = rodada[campo] ?? '';
    }
    elementos.descripcionConteo.textContent = elementos.formulario.elements.descripcion.value.length;
  }
  elementos.dialogo.showModal();
  elementos.formulario.elements.nombre.focus();
}

function cerrarFormulario() {
  elementos.dialogo.close();
  editandoId = null;
}

function validarFecha(valor) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(valor);
  if (!partes) return false;
  const [, anio, mes, dia, hora, minuto] = partes.map(Number);
  const calendario = new Date(0);
  calendario.setUTCFullYear(anio, mes, 0);
  return anio >= 1 && mes >= 1 && mes <= 12 && dia >= 1 && dia <= calendario.getUTCDate() && hora <= 23 && minuto <= 59;
}

function datosFormulario() {
  const campos = elementos.formulario.elements;
  const datos = {
    nombre: campos.nombre.value.trim(),
    destino: campos.destino.value.trim(),
    punto_encuentro: campos.punto_encuentro.value.trim(),
    fecha_hora: campos.fecha_hora.value,
    distancia_km: Number(campos.distancia_km.value),
    dificultad: campos.dificultad.value,
    estado: campos.estado.value,
    descripcion: campos.descripcion.value,
  };
  for (const [campo, maximo] of [['nombre', 100], ['destino', 100], ['punto_encuentro', 150]]) {
    if (!datos[campo] || datos[campo].length > maximo) throw new Error(`${campo.replace('_', ' ')} debe tener entre 1 y ${maximo} caracteres.`);
  }
  if (!validarFecha(datos.fecha_hora)) throw new Error('Selecciona una fecha y hora válidas.');
  if (!campos.distancia_km.value || !Number.isFinite(datos.distancia_km) || datos.distancia_km <= 0) throw new Error('La distancia debe ser mayor que cero.');
  if (!Object.hasOwn(etiquetasDificultad, datos.dificultad)) throw new Error('Selecciona una dificultad válida.');
  if (!Object.hasOwn(etiquetasEstado, datos.estado)) throw new Error('Selecciona un estado válido.');
  if (datos.descripcion.length > 500) throw new Error('La descripción admite máximo 500 caracteres.');
  return datos;
}

async function guardarRodada(evento) {
  evento.preventDefault();
  elementos.errorFormulario.hidden = true;
  try {
    const datos = datosFormulario();
    const editar = editandoId !== null;
    elementos.guardar.disabled = true;
    elementos.guardar.textContent = 'Guardando...';
    await solicitar(editar ? `/api/rodadas/${editandoId}` : '/api/rodadas', {
      method: editar ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
    });
    cerrarFormulario();
    mostrarMensaje(editar ? 'Rodada actualizada correctamente.' : 'Rodada registrada correctamente.');
    await refrescarDespuesDeCambio();
  } catch (error) {
    elementos.errorFormulario.textContent = error.message;
    elementos.errorFormulario.hidden = false;
    if (elementos.dialogo.open) elementos.errorFormulario.scrollIntoView({ block: 'nearest' });
  } finally {
    elementos.guardar.disabled = false;
    elementos.guardar.textContent = editandoId === null ? 'Guardar rodada' : 'Guardar cambios';
  }
}

async function eliminarRodada(rodada) {
  if (!window.confirm(`¿Eliminar la rodada “${rodada.nombre}”? Esta acción no se puede deshacer.`)) return;
  try {
    await solicitar(`/api/rodadas/${rodada.id}`, { method: 'DELETE' });
    mostrarMensaje('Rodada eliminada correctamente.');
    await refrescarDespuesDeCambio();
  } catch (error) {
    mostrarMensaje(error.message, true);
  }
}

elementos.nueva.addEventListener('click', () => abrirFormulario());
elementos.vacioAccion.addEventListener('click', () => {
  if (elementos.buscar.value.trim()) {
    elementos.buscar.value = '';
    cargarListado();
    elementos.buscar.focus();
  } else abrirFormulario();
});
elementos.limpiar.addEventListener('click', () => {
  clearTimeout(temporizadorBusqueda);
  elementos.buscar.value = '';
  cargarListado();
  elementos.buscar.focus();
});
elementos.buscar.addEventListener('input', () => {
  clearTimeout(temporizadorBusqueda);
  elementos.limpiar.hidden = !elementos.buscar.value.trim();
  temporizadorBusqueda = setTimeout(cargarListado, 300);
});
document.querySelector('#cerrar-formulario').addEventListener('click', cerrarFormulario);
document.querySelector('#cancelar-formulario').addEventListener('click', cerrarFormulario);
elementos.dialogo.addEventListener('close', () => { editandoId = null; });
elementos.formulario.elements.descripcion.addEventListener('input', (evento) => {
  elementos.descripcionConteo.textContent = evento.target.value.length;
});
elementos.formulario.addEventListener('submit', guardarRodada);

cargarListado();
