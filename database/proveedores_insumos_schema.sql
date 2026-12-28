-- Migración: Módulos de Proveedores e Insumos
-- Seguro de ejecutar múltiples veces mediante scripts/migrate_proveedores_insumos.mjs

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
);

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
);
