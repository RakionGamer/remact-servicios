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
    database: process.env.DB_NAME || 'remact_servicios',
    multipleStatements: true,
  });

  try {
    console.log('1. Ampliando enum usuarios.rol...');
    await connection.query(`
      ALTER TABLE usuarios
      MODIFY COLUMN rol ENUM('ADMIN', 'SUPERVISOR', 'VENDEDOR', 'EMPLEADO', 'CLIENTE') NOT NULL DEFAULT 'EMPLEADO'
    `);

    console.log('2. Agregando columna usuarios.permisos...');
    try {
      await connection.query(`
        ALTER TABLE usuarios
        ADD COLUMN permisos JSON NULL AFTER rol
      `);
    } catch (err) {
      if (err?.code === 'ER_DUP_FIELDNAME') {
        console.log('   La columna usuarios.permisos ya existe.');
      } else {
        throw err;
      }
    }

    console.log('3. Creando tabla personal...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS personal (
        id INT AUTO_INCREMENT PRIMARY KEY,
        usuario_id INT NULL UNIQUE,
        nombre VARCHAR(255) NOT NULL,
        telefono VARCHAR(50) NULL,
        correo VARCHAR(255) NULL,
        direccion TEXT NULL,
        sueldo_diario DECIMAL(12,2) NOT NULL DEFAULT 0,
        sueldo_mensual DECIMAL(12,2) NOT NULL DEFAULT 0,
        activo TINYINT(1) NOT NULL DEFAULT 1,
        eliminado TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_personal_eliminado (eliminado),
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
      )
    `);

    const [tables] = await connection.query("SHOW TABLES LIKE 'personal'");
    console.log('Tabla verificada:', tables.map((row) => Object.values(row)[0]).join(', '));
    console.log('Migración de Personal y Permisos completada con éxito.');
  } catch (error) {
    console.error('Error durante la migración:', error);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

migrate();
