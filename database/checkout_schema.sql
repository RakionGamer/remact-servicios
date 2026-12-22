-- Módulo de Checkout (Visitas)
-- Idempotente: seguro de ejecutar múltiples veces

CREATE TABLE IF NOT EXISTS checkout_visitas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id INT NULL,
    cliente_nombre VARCHAR(255) NOT NULL,
    direccion TEXT NOT NULL,
    telefono_contacto VARCHAR(50) NULL,
    persona_asignada_id INT NULL,
    persona_asignada_nombre VARCHAR(255) NULL,
    fecha DATE NOT NULL,
    status ENUM('PENDIENTE', 'EN_CURSO', 'COMPLETADO', 'CANCELADO') NOT NULL DEFAULT 'PENDIENTE',
    candado TINYINT(1) NOT NULL DEFAULT 0,
    precio DECIMAL(15, 2) NOT NULL DEFAULT 0,
    pagado TINYINT(1) NOT NULL DEFAULT 0,
    banco_pago VARCHAR(100) NULL,
    flujo_movimiento_id INT NULL,
    notas TEXT NULL,
    creado_por INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_checkout_fecha (fecha),
    INDEX idx_checkout_status (status),
    FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL,
    FOREIGN KEY (persona_asignada_id) REFERENCES usuarios(id) ON DELETE SET NULL,
    FOREIGN KEY (flujo_movimiento_id) REFERENCES flujo_movimientos(id) ON DELETE SET NULL,
    FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
);
