# RutaMoto — Organizador de Rodadas

**RutaMoto** es una aplicación web para planificar y administrar rodadas en motocicleta. Ofrece un panel con estadísticas, búsqueda por nombre o destino y operaciones de creación, consulta, actualización y eliminación. Los datos se guardan en SQLite y el backend informa las operaciones exitosas al **EPN Event Manager**, un sistema independiente de registro de eventos.

Proyecto académico de la asignatura **Construcción y Evolución de Software**.

## Objetivo

Facilitar la organización de rodadas mediante una interfaz web que permita registrar su destino, punto de encuentro, fecha, distancia y estado; consultar las rutas existentes y mantener su información actualizada. La aplicación conserva los registros entre reinicios del servidor.

## Tecnologías

| Componente | Tecnología | Uso |
| --- | --- | --- |
| Interfaz | HTML5, CSS3 y JavaScript | Panel adaptable, formulario y consumo de la API con `fetch()` |
| Servidor | Node.js 22 o posterior y Express 5 | API REST y archivos estáticos |
| Datos | SQLite mediante `better-sqlite3` | Persistencia local de rodadas |
| Integración | `fetch()` nativo de Node.js | Envío HTTP de eventos al EPN Event Manager |
| Configuración | `dotenv` | Lectura opcional de variables desde `.env` |
| Acceso HTTP | `cors` | Configuración de CORS en el servidor |

El código del backend utiliza módulos **CommonJS**. No se necesita un framework de frontend ni un servicio de base de datos separado.

## Estructura del proyecto

```text
RutaMoto-CRUD/
├── public/
│   ├── index.html       # Panel y formulario
│   ├── styles.css       # Diseño adaptable y tema oscuro
│   └── app.js           # Interacción con la API y renderizado
├── data/
│   └── rodadas.sqlite   # Base de datos creada al iniciar (archivo de ejecución)
├── database.js          # Conexión SQLite e inicialización de la tabla
├── server.js            # Servidor Express y endpoints REST
├── eventClient.js       # Cliente HTTP del EPN Event Manager
├── .env.example         # Valores de configuración de ejemplo
├── .gitignore           # Exclusión de datos y archivos locales
├── package.json         # Dependencias y script de inicio
└── package-lock.json    # Versiones resueltas de dependencias
```

`database.js` crea `data/` y `data/rodadas.sqlite` si aún no existen, activa el modo WAL y crea la tabla `rodadas` sin borrar registros previos. `node_modules/`, `.env` y los archivos SQLite de ejecución están excluidos mediante `.gitignore`.

## Datos de una rodada

| Campo | Tipo | Regla aplicada |
| --- | --- | --- |
| `id` | Entero | Clave primaria autoincremental; la API exige identificadores positivos y seguros. |
| `nombre` | Texto | Obligatorio, no vacío, máximo 100 caracteres. |
| `destino` | Texto | Obligatorio, no vacío, máximo 100 caracteres. |
| `punto_encuentro` | Texto | Obligatorio, no vacío, máximo 150 caracteres. |
| `fecha_hora` | Texto | Obligatorio; fecha real en formato `YYYY-MM-DDTHH:mm`, compatible con `datetime-local`. |
| `distancia_km` | Número | Obligatorio, finito y mayor que cero. |
| `dificultad` | Texto | Obligatorio: `facil`, `media` o `dificil`. |
| `estado` | Texto | Obligatorio: `planificada`, `completada` o `cancelada`. |
| `descripcion` | Texto | Opcional, máximo 500 caracteres; toma `""` si se omite. |
| `created_at` | Texto | Fecha y hora de creación generadas automáticamente. |
| `updated_at` | Texto | Fecha y hora generadas automáticamente y actualizadas al editar mediante la API. |

Los valores de `dificultad` se almacenan sin tildes; la interfaz muestra **Fácil** y **Difícil**. La fecha de la rodada representa la hora local ingresada en el formulario y no incluye zona horaria. Los campos `created_at` y `updated_at` sí se guardan como marcas de tiempo UTC.

## Operaciones CRUD

- **Crear:** el formulario valida los datos y envía un `POST`. La respuesta incluye la rodada creada y su ID.
- **Consultar:** el panel obtiene las rodadas ordenadas por `fecha_hora` ascendente. El buscador consulta la API con `?buscar=` y filtra por nombre o destino. Las cuatro tarjetas del panel calculan sus cifras a partir de los registros obtenidos del backend.
- **Actualizar:** el mismo formulario carga los datos de una rodada y envía un `PUT` con todos los campos requeridos. La API actualiza `updated_at`.
- **Eliminar:** la interfaz solicita confirmación antes de enviar `DELETE` y actualiza el listado tras una eliminación exitosa.

Los datos se validan en el servidor antes de crear o actualizar. Las consultas SQL usan parámetros para los valores proporcionados por el usuario. La interfaz muestra mensajes de carga, confirmación, error y ausencia de resultados.

## API REST

Todas las rutas siguientes pertenecen a **RutaMoto**, que usa el puerto **3001** de forma predeterminada.

| Método | Ruta | Función | Respuesta exitosa |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Comprueba la aplicación y la conectividad con SQLite mediante una consulta real. | `200`, objeto de estado |
| `GET` | `/api/rodadas` | Lista las rodadas por fecha ascendente; acepta `?buscar=texto`. | `200`, arreglo JSON |
| `GET` | `/api/rodadas/:id` | Obtiene una rodada por ID. | `200`, objeto JSON |
| `POST` | `/api/rodadas` | Crea una rodada. | `201`, rodada creada |
| `PUT` | `/api/rodadas/:id` | Reemplaza los datos editables de una rodada. | `200`, rodada actualizada |
| `DELETE` | `/api/rodadas/:id` | Elimina una rodada. | `200`, confirmación JSON |

La API devuelve `400` para datos o identificadores inválidos y `404` cuando no encuentra la rodada solicitada. Los errores internos se comunican con `500`. Si falla la comprobación de SQLite, `/api/health` devuelve `503`.

Ejemplo de cuerpo JSON para `POST` o `PUT`:

```json
{
  "nombre": "Ruta a Papallacta",
  "destino": "Papallacta",
  "punto_encuentro": "Entrada principal de la EPN",
  "fecha_hora": "2026-12-12T08:30",
  "distancia_km": 65.5,
  "dificultad": "media",
  "estado": "planificada",
  "descripcion": "Parada de descanso en el trayecto"
}
```

## Instalación y ejecución

### Requisitos

- Node.js **22 o posterior** y npm.
- Una terminal PowerShell, CMD o equivalente.
- Para registrar eventos, el **EPN Event Manager** instalado como proyecto independiente.

En una terminal, desde `C:\Proyectos\RutaMoto-CRUD`:

```powershell
cd C:\Proyectos\RutaMoto-CRUD
npm.cmd ci
Copy-Item .env.example .env
npm.cmd start
```

`Copy-Item` es opcional si se aceptan los valores predeterminados. En PowerShell, `npm.cmd` evita conflictos con políticas que bloqueen `npm.ps1`; en otras terminales puede usarse `npm`. El script de inicio ejecuta `node server.js`. Abra **http://localhost:3001** para usar la interfaz y **http://localhost:3001/api/health** para comprobar el backend.

### Variables de entorno

El archivo `.env.example` contiene:

```env
PORT=3001
EVENT_MANAGER_URL=http://localhost:3000
```

| Variable | Valor predeterminado | Descripción |
| --- | --- | --- |
| `PORT` | `3001` | Puerto HTTP de RutaMoto. |
| `EVENT_MANAGER_URL` | `http://localhost:3000` | URL base del Event Manager; el cliente agrega `/events`. |

Ninguna de las dos variables es obligatoria si se usan esos valores. El archivo `.env` es local y no debe incluirse en el control de versiones.

## Integración con el EPN Event Manager

El **Event Manager** es otro servidor y usa el puerto **3000** de forma predeterminada. Tras una operación exitosa, `server.js` llama a `eventClient.js`, que envía una solicitud `POST` con JSON a `http://localhost:3000/events` o a la URL configurada en `EVENT_MANAGER_URL`. Los eventos usan siempre `source: "rutamoto-lenin"` y `entity: "rodada"`.

| Operación en RutaMoto | Evento | Información resumida enviada |
| --- | --- | --- |
| `POST /api/rodadas` | `CREATE` | ID, nombre, destino y estado de la nueva rodada. |
| `GET /api/rodadas` y `GET /api/rodadas/:id` | `QUERY` | Tipo de consulta, cantidad de resultados y, para una consulta individual, ID. La búsqueda agrega `query_term`. |
| `PUT /api/rodadas/:id` | `UPDATE` | ID, nombre, destino y estado actualizados. |
| `DELETE /api/rodadas/:id` | `DELETE` | ID, nombre y destino de la rodada eliminada. |

Una consulta del listado sin resultados también genera `QUERY`. Las validaciones rechazadas y las consultas de una rodada inexistente no generan eventos de éxito. La ruta `/api/health` no genera eventos.

El cliente espera hasta **3 segundos**, informa los fallos en la consola del servidor y no realiza reintentos automáticos. Si el Event Manager está desconectado o rechaza un evento, la operación local de RutaMoto conserva su respuesta y sus cambios en SQLite. Por ello, una respuesta CRUD exitosa indica que la operación local se completó, pero no garantiza por sí sola que el evento externo se haya almacenado.

## Comprobación de ambos sistemas

1. En una primera terminal, inicie el Event Manager desde su propio proyecto. En la disposición local utilizada para este trabajo:

   ```powershell
   cd C:\Proyectos\Event-Manager\epn-event-manager
   npm.cmd ci
   npm.cmd start
   ```

   Compruebe **http://localhost:3000/health**. El Event Manager debe estar en el puerto **3000**.

2. En otra terminal, inicie RutaMoto con `npm.cmd start` desde `C:\Proyectos\RutaMoto-CRUD`. Compruebe **http://localhost:3001/api/health** y abra **http://localhost:3001**.

3. En la interfaz de RutaMoto, cree una rodada, consulte el listado, busque por nombre o destino, edítela y elimínela. Observe que el listado y las tarjetas estadísticas se actualicen. La búsqueda debe generar un evento `QUERY` con `query_term`.

4. Consulte los eventos filtrados por origen y las estadísticas del Event Manager:

   ```powershell
   Invoke-RestMethod http://localhost:3000/events/source/rutamoto-lenin
   Invoke-RestMethod http://localhost:3000/stats
   ```

   Verifique que aparezcan `CREATE`, `QUERY`, `UPDATE` y `DELETE`. El endpoint de estadísticas permite revisar sus cantidades.

5. Como comprobación de tolerancia a fallos, detenga temporalmente el Event Manager y repita una operación en RutaMoto. El CRUD local debe continuar y la consola de RutaMoto debe mostrar una advertencia sobre el evento no registrado. Reinicie el Event Manager para seguir comprobando la integración.

Las pruebas de creación y eliminación realizadas desde la interfaz modifican la base de datos local. Use una rodada identificada como prueba si desea retirarla al finalizar.
