-- Migración consolidada para Producción: Módulos de Proyectos y Checkout
-- Idempotente: seguro de ejecutar sobre la base de datos de producción sin afectar datos existentes.

USE remact_servicios;

-- ==========================================
-- 1. MÓDULO DE PROYECTOS (Kanban + Costos + Facturación)
-- ==========================================

CREATE TABLE IF NOT EXISTS proyectos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(255) NOT NULL,
    estado ENUM('COTIZADO', 'EN_PROCESO', 'STAND_BY', 'CULMINADO', 'FACTURADO', 'COBRADO') NOT NULL DEFAULT 'COTIZADO',
    orden_kanban INT NOT NULL DEFAULT 0,
    encargado_id INT NULL,
    encargado_nombre VARCHAR(255) NULL,
    presupuesto_id INT NULL,
    cliente_id INT NULL,
    cliente_nombre VARCHAR(255) NULL,
    direccion TEXT NULL,
    fecha_solicitud DATE NULL,
    fecha_inicio DATE NULL,
    fecha_fin DATE NULL,
    moneda ENUM('CLP', 'UF') NOT NULL DEFAULT 'CLP',
    valor_uf DECIMAL(12,2) NULL,
    monto_neto DECIMAL(14,2) NOT NULL DEFAULT 0,
    aplica_iva TINYINT(1) NOT NULL DEFAULT 1,
    iva_porcentaje DECIMAL(5,2) NOT NULL DEFAULT 19.00,
    iva_monto DECIMAL(14,2) NOT NULL DEFAULT 0,
    total DECIMAL(14,2) NOT NULL DEFAULT 0,
    notas TEXT NULL,
    archivado TINYINT(1) NOT NULL DEFAULT 0,
    creado_por INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_proyectos_estado (estado, archivado),
    INDEX idx_proyectos_cliente (cliente_id),
    INDEX idx_proyectos_presupuesto (presupuesto_id),
    FOREIGN KEY (encargado_id) REFERENCES usuarios(id) ON DELETE SET NULL,
    FOREIGN KEY (presupuesto_id) REFERENCES presupuestos(id) ON DELETE SET NULL,
    FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL,
    FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS proyecto_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    proyecto_id INT NOT NULL,
    categoria ENUM('MATERIALES', 'PERSONAL', 'PERMISOS', 'OTROS') NOT NULL DEFAULT 'MATERIALES',
    descripcion VARCHAR(255) NOT NULL,
    completado TINYINT(1) NOT NULL DEFAULT 0,
    costo DECIMAL(14,2) NOT NULL DEFAULT 0,
    notas VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_proyecto_items_proyecto (proyecto_id),
    FOREIGN KEY (proyecto_id) REFERENCES proyectos(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS proyecto_facturas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    proyecto_id INT NOT NULL,
    numero_factura VARCHAR(100) NULL,
    descripcion VARCHAR(255) NULL,
    fecha_emision DATE NULL,
    monto_neto DECIMAL(14,2) NOT NULL DEFAULT 0,
    aplica_iva TINYINT(1) NOT NULL DEFAULT 1,
    iva_monto DECIMAL(14,2) NOT NULL DEFAULT 0,
    total DECIMAL(14,2) NOT NULL DEFAULT 0,
    monto_pagado DECIMAL(14,2) NOT NULL DEFAULT 0,
    estado_pago ENUM('PENDIENTE', 'EN_ESPERA', 'PARCIAL', 'PAGADO') NOT NULL DEFAULT 'PENDIENTE',
    banco_pago VARCHAR(100) NULL,
    flujo_movimiento_id INT NULL,
    notas TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_proyecto_facturas_proyecto (proyecto_id),
    INDEX idx_proyecto_facturas_estado (estado_pago),
    FOREIGN KEY (proyecto_id) REFERENCES proyectos(id) ON DELETE CASCADE
);

-- ==========================================
-- 2. MÓDULO DE CHECKOUT (Visitas)
-- ==========================================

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
    notas TEXT NULL,
    creado_por INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_checkout_fecha (fecha),
    INDEX idx_checkout_status (status),
    FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL,
    FOREIGN KEY (persona_asignada_id) REFERENCES usuarios(id) ON DELETE SET NULL,
    FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
);
