import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Cargar .env y .env.local si existen
dotenv.config({ path: path.join(rootDir, '.env') });
dotenv.config({ path: path.join(rootDir, '.env.local'), override: true });

async function migrate() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'remact_servicios',
    multipleStatements: true,
  });

  try {
    const sqlPath = path.join(rootDir, 'database', 'proyectos_schema.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    console.log('Ejecutando migración de tablas del módulo de Proyectos...');
    await connection.query(sql);

    const addColumnIfMissing = async (columnSql, columnName) => {
      try {
        await connection.query(`ALTER TABLE proyecto_facturas ADD COLUMN ${columnSql}`);
        console.log(`Columna proyecto_facturas.${columnName} agregada.`);
      } catch (err) {
        if (err?.code === 'ER_DUP_FIELDNAME') {
          console.log(`La columna proyecto_facturas.${columnName} ya existe.`);
        } else {
          throw err;
        }
      }
    };

    await addColumnIfMissing('banco_pago VARCHAR(100) NULL AFTER estado_pago', 'banco_pago');
    await addColumnIfMissing('flujo_movimiento_id INT NULL AFTER banco_pago', 'flujo_movimiento_id');

    const [tables] = await connection.query(`
      SHOW TABLES LIKE 'proyecto%'
    `);
    console.log('Tablas verificadas:', tables.map((row) => Object.values(row)[0]).join(', '));
    console.log('Migración completada con éxito.');
  } catch (error) {
    console.error('Error durante la migración de Proyectos:', error);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

migrate();
