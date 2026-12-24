-- Migración: Campo cuenta_pagar en personal y tablas del módulo de Nóminas
-- Seguro de ejecutar múltiples veces mediante scripts/migrate_nominas.mjs

ALTER TABLE personal
  ADD COLUMN cuenta_pagar TEXT NULL AFTER direccion;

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
);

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
);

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
);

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
);
