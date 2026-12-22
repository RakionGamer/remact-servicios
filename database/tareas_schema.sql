-- Módulo de Tareas
-- Idempotente: seguro de ejecutar múltiples veces

CREATE TABLE IF NOT EXISTS tareas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    titulo VARCHAR(255) NOT NULL,
    descripcion TEXT NULL,
    fecha DATE NOT NULL,
    fecha_realizacion DATE NULL,
    status ENUM('PENDIENTE', 'EN_CURSO', 'COMPLETADA', 'CANCELADA') NOT NULL DEFAULT 'PENDIENTE',
    prioridad ENUM('BAJA', 'MEDIA', 'ALTA') NOT NULL DEFAULT 'MEDIA',
    asignado_id INT NULL,
    asignado_nombre VARCHAR(255) NULL,
    creado_por INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_tareas_fecha (fecha),
    INDEX idx_tareas_fecha_realizacion (fecha_realizacion),
    INDEX idx_tareas_status (status),
    INDEX idx_tareas_asignado (asignado_id),
    FOREIGN KEY (asignado_id) REFERENCES usuarios(id) ON DELETE SET NULL,
    FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
);
