const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const dbPath = process.env.RUTAMOTO_DB_PATH || path.join(__dirname, 'data', 'rodadas.sqlite');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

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
