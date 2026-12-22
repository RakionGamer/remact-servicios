-- Migración: Roles (SUPERVISOR, EMPLEADO), columna permisos en usuarios y tabla personal
-- Seguro de ejecutar múltiples veces mediante scripts/migrate_personal_y_permisos.mjs

ALTER TABLE usuarios
  MODIFY COLUMN rol ENUM('ADMIN', 'SUPERVISOR', 'VENDEDOR', 'EMPLEADO', 'CLIENTE') NOT NULL DEFAULT 'EMPLEADO';

-- Nota: si la columna permisos ya existe, el script de migración ignora ER_DUP_FIELDNAME
ALTER TABLE usuarios
  ADD COLUMN permisos JSON NULL AFTER rol;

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
);
