-- Módulo de Flujo de Caja (Saldo / Movimientos)
-- Idempotente: seguro de ejecutar múltiples veces

CREATE TABLE IF NOT EXISTS flujo_movimientos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    banco VARCHAR(100) NOT NULL DEFAULT 'SANTANDER',
    monto DECIMAL(15, 2) NOT NULL,
    movimiento ENUM('INGRESO', 'EGRESO') NOT NULL,
    detalle VARCHAR(500) NOT NULL,
    fecha DATE NOT NULL,
    destacado TINYINT(1) NOT NULL DEFAULT 0,
    numero_movimiento VARCHAR(64) NULL,
    numero_documento VARCHAR(64) NULL,
    sucursal VARCHAR(120) NULL,
    saldo_cartola DECIMAL(15, 2) NULL,
    creado_por INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_flujo_fecha (fecha),
    INDEX idx_flujo_banco (banco),
    INDEX idx_flujo_movimiento (movimiento),
    UNIQUE KEY uq_flujo_banco_num_mov (banco, numero_movimiento),
    FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
);
