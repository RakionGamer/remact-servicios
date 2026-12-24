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
    console.log('1. Agregando columna personal.cuenta_pagar...');
    try {
      await connection.query(`
        ALTER TABLE personal
        ADD COLUMN cuenta_pagar TEXT NULL AFTER direccion
      `);
    } catch (err) {
      if (err?.code === 'ER_DUP_FIELDNAME') {
        console.log('   La columna personal.cuenta_pagar ya existe.');
      } else {
        throw err;
      }
    }

    console.log('2. Creando tabla nominas...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS nominas (
        id INT AUTO_INCREMENT PRIMARY KEY,
        titulo VARCHAR(255) NOT NULL,
        tipo ENUM('SEMANAL', 'MENSUAL', 'CONTRATO') NOT NULL DEFAULT 'SEMANAL',
        modo_mensual ENUM('FIJO', 'POR_DIA') NOT NULL DEFAULT 'POR_DIA',
        fecha_inicio DATE NOT NULL,
        fecha_fin DATE NOT NULL,
        estado ENUM('BORRADOR', 'CERRADA', 'PAGADA') NOT NULL DEFAULT 'BORRADOR',
        notas TEXT NULL,
        creado_por INT NULL,
        eliminado TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_nominas_eliminado (eliminado),
        INDEX idx_nominas_fechas (fecha_inicio, fecha_fin),
        FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
      )
    `);

    console.log('3. Creando tabla nomina_detalles...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS nomina_detalles (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nomina_id INT NOT NULL,
        personal_id INT NOT NULL,
        sueldo_diario_snapshot DECIMAL(12,2) NOT NULL DEFAULT 0,
        sueldo_mensual_snapshot DECIMAL(12,2) NOT NULL DEFAULT 0,
        cuenta_pagar_snapshot TEXT NULL,
        dias_trabajados INT NOT NULL DEFAULT 0,
        subtotal_sueldo DECIMAL(12,2) NOT NULL DEFAULT 0,
        total_horas_extras_qty DECIMAL(8,2) NOT NULL DEFAULT 0,
        total_horas_extras_monto DECIMAL(12,2) NOT NULL DEFAULT 0,
        total_adicional DECIMAL(12,2) NOT NULL DEFAULT 0,
        monto_contrato DECIMAL(12,2) NOT NULL DEFAULT 0,
        total_pagar DECIMAL(12,2) NOT NULL DEFAULT 0,
        monto_pagado DECIMAL(12,2) NOT NULL DEFAULT 0,
        pagado TINYINT(1) NOT NULL DEFAULT 0,
        fecha_pago DATE NULL,
        banco_pago VARCHAR(50) NULL,
        flujo_movimiento_id INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_nomina_personal (nomina_id, personal_id),
        FOREIGN KEY (nomina_id) REFERENCES nominas(id) ON DELETE CASCADE,
        FOREIGN KEY (personal_id) REFERENCES personal(id) ON DELETE RESTRICT
      )
    `);

    console.log('4. Creando tabla nomina_asistencia_diaria...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS nomina_asistencia_diaria (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nomina_detalle_id INT NOT NULL,
        fecha DATE NOT NULL,
        asistio TINYINT(1) NOT NULL DEFAULT 0,
        horas_extras DECIMAL(8,2) NOT NULL DEFAULT 0,
        monto_horas_extras DECIMAL(12,2) NOT NULL DEFAULT 0,
        adicional DECIMAL(12,2) NOT NULL DEFAULT 0,
        nota VARCHAR(255) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_detalle_fecha (nomina_detalle_id, fecha),
        FOREIGN KEY (nomina_detalle_id) REFERENCES nomina_detalles(id) ON DELETE CASCADE
      )
    `);

    console.log('5. Actualizando columnas para contratos y abonos (idempotente)...');
    await connection.query(`
      ALTER TABLE nominas
      MODIFY COLUMN tipo ENUM('SEMANAL', 'MENSUAL', 'CONTRATO') NOT NULL DEFAULT 'SEMANAL'
    `);
    for (const alterSql of [
      'ALTER TABLE nomina_detalles ADD COLUMN monto_contrato DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER total_adicional',
      'ALTER TABLE nomina_detalles ADD COLUMN monto_pagado DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER total_pagar',
    ]) {
      try {
        await connection.query(alterSql);
      } catch (err) {
        if (err?.code !== 'ER_DUP_FIELDNAME') throw err;
      }
    }

    console.log('6. Creando tabla nomina_pagos...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS nomina_pagos (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nomina_detalle_id INT NOT NULL,
        monto DECIMAL(12,2) NOT NULL,
        fecha_pago DATE NOT NULL,
        banco VARCHAR(50) NOT NULL DEFAULT 'SANTANDER',
        nota TEXT NULL,
        flujo_movimiento_id INT NULL,
        creado_por INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (nomina_detalle_id) REFERENCES nomina_detalles(id) ON DELETE CASCADE,
        FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
      )
    `);

    const [tables] = await connection.query("SHOW TABLES LIKE 'nomina%'");
    console.log('Tablas verificadas:', tables.map((row) => Object.values(row)[0]).join(', '));
    console.log('Migración de Nóminas completada con éxito.');
  } catch (error) {
    console.error('Error durante la migración:', error);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

migrate();
