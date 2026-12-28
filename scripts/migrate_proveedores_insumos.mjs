import mysql from 'mysql2/promise';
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
    database: process.env.DB_NAME || 'remactservicios',
    multipleStatements: true,
  });

  try {
    console.log('1. Creando tabla proveedores...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS proveedores (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nombre VARCHAR(255) NOT NULL,
        rut VARCHAR(20) NULL,
        direccion TEXT NOT NULL,
        telefono VARCHAR(50) NULL,
        correo VARCHAR(255) NULL,
        cuenta_pagar TEXT NULL,
        creado_por INT NULL,
        eliminado TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_proveedores_eliminado (eliminado),
        INDEX idx_proveedores_nombre (nombre),
        FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
      )
    `);

    console.log('2. Creando tabla insumos...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS insumos (
        id INT AUTO_INCREMENT PRIMARY KEY,
        material_servicio VARCHAR(255) NOT NULL,
        precio DECIMAL(12,2) NOT NULL DEFAULT 0,
        proveedor_id INT NULL,
        proveedor_nombre VARCHAR(255) NOT NULL,
        nota TEXT NULL,
        creado_por INT NULL,
        creado_por_nombre VARCHAR(255) NULL,
        fecha_registro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        eliminado TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_insumos_eliminado (eliminado),
        INDEX idx_insumos_proveedor (proveedor_id),
        INDEX idx_insumos_fecha (fecha_registro),
        FOREIGN KEY (proveedor_id) REFERENCES proveedores(id) ON DELETE SET NULL,
        FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
      )
    `);

    const dbName = process.env.DB_NAME || 'remactservicios';
    const [tables] = await connection.query(
      "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN ('proveedores', 'insumos')",
      [dbName]
    );
    console.log('Tablas verificadas:', tables.map((row) => row.TABLE_NAME).join(', '));
    console.log('Migración de Proveedores e Insumos completada con éxito.');
  } catch (error) {
    console.error('Error durante la migración:', error);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

migrate();
