const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const dataDir = path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'rodadas.sqlite'));
db.pragma('journal_mode = WAL');

// El esquema se crea una sola vez; los registros existentes se conservan.
db.exec(`
  CREATE TABLE IF NOT EXISTS rodadas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 100),
    destino TEXT NOT NULL CHECK (length(trim(destino)) BETWEEN 1 AND 100),
    punto_encuentro TEXT NOT NULL CHECK (length(trim(punto_encuentro)) BETWEEN 1 AND 150),
    fecha_hora TEXT NOT NULL,
    distancia_km REAL NOT NULL CHECK (distancia_km > 0),
    dificultad TEXT NOT NULL CHECK (dificultad IN ('facil', 'media', 'dificil')),
    estado TEXT NOT NULL CHECK (estado IN ('planificada', 'completada', 'cancelada')),
    descripcion TEXT NOT NULL DEFAULT '' CHECK (length(descripcion) <= 500),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
`);

module.exports = db;
