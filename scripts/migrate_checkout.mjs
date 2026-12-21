import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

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
    const sqlPath = path.join(rootDir, 'database', 'checkout_schema.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    console.log('Ejecutando migración de tabla checkout_visitas...');
    await connection.query(sql);

    const [tables] = await connection.query("SHOW TABLES LIKE 'checkout_visitas'");
    console.log('Tabla verificada:', tables.map((row) => Object.values(row)[0]).join(', '));
    console.log('Migración de Checkout completada con éxito.');
  } catch (error) {
    console.error('Error durante la migración de Checkout:', error);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

migrate();
