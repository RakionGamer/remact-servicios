'use client';

import Link from 'next/link';
import {
  KANBAN_COLUMNS,
  ProyectoCard,
  ProyectoEstado,
  calcularRentabilidadProyecto,
  formatCLP,
  formatDateCL,
  formatMonedaProyecto,
} from '@/types/proyectos';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Calendar,
  CheckSquare,
  ExternalLink,
  Eye,
  FileText,
  GripVertical,
  MapPin,
  Pencil,
  Receipt,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface ProyectoKanbanCardProps {
  proyecto: ProyectoCard;
  isAdmin: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onStatusChange: (proyectoId: number, nuevoEstado: ProyectoEstado) => void;
  onEdit: (proyecto: ProyectoCard) => void;
  onFacturar: (proyecto: ProyectoCard) => void;
  onDelete?: (proyecto: ProyectoCard) => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, proyectoId: number) => void;
  onDragEnd: () => void;
  onCardDragOver: (
    e: React.DragEvent<HTMLDivElement>,
    targetCardId: number,
    position: 'before' | 'after'
  ) => void;
  onCardDrop: (
    e: React.DragEvent<HTMLDivElement>,
    targetEstado: ProyectoEstado,
    targetCardId: number,
    position: 'before' | 'after'
  ) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  dropPosition?: 'before' | 'after' | null;
  isDragging?: boolean;
  todayIso?: string;
}

export function ProyectoKanbanCard({
  proyecto,
  isAdmin,
  canEdit = true,
  canDelete = isAdmin,
  onStatusChange,
  onEdit,
  onFacturar,
  onDelete,
  onDragStart,
  onDragEnd,
  onCardDragOver,
  onCardDrop,
  onMoveUp,
  onMoveDown,
  canMoveUp = false,
  canMoveDown = false,
  dropPosition = null,
  isDragging = false,
  todayIso = '',
}: ProyectoKanbanCardProps) {
  const initials = (proyecto.encargado_nombre || 'SA')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');

  const isOverdue =
    Boolean(todayIso) &&
    Boolean(proyecto.fecha_fin) &&
    proyecto.fecha_fin! < todayIso &&
    (proyecto.estado === 'EN_PROCESO' || proyecto.estado === 'STAND_BY');

  const checklistPct =
    proyecto.items_total > 0
      ? Math.round((proyecto.items_completados / proyecto.items_total) * 100)
      : 0;

  const rentabilidad =
    isAdmin && proyecto.costo_total !== null
      ? calcularRentabilidadProyecto({
          moneda: proyecto.moneda,
          valor_uf: proyecto.valor_uf,
          monto_neto: proyecto.monto_neto,
          costo_total: proyecto.costo_total,
        })
      : null;

  const computeDropPos = (e: React.DragEvent<HTMLDivElement>): 'before' | 'after' => {
    const rect = e.currentTarget.getBoundingClientRect();
    const midpoint = rect.top + rect.height / 2;
    return e.clientY < midpoint ? 'before' : 'after';
  };

  // Formateo inteligente de fechas (sin duplicar si inicio === fin)
  const fechaLabel = (() => {
    if (proyecto.fecha_inicio && proyecto.fecha_fin) {
      if (proyecto.fecha_inicio === proyecto.fecha_fin) {
        return formatDateCL(proyecto.fecha_inicio);
      }
      return `${formatDateCL(proyecto.fecha_inicio)} → ${formatDateCL(proyecto.fecha_fin)}`;
    }
    if (proyecto.fecha_inicio) return `Inicio: ${formatDateCL(proyecto.fecha_inicio)}`;
    if (proyecto.fecha_fin) return `Fin: ${formatDateCL(proyecto.fecha_fin)}`;
    if (proyecto.fecha_solicitud) return `Sol: ${formatDateCL(proyecto.fecha_solicitud)}`;
    return null;
  })();

  const hasFacturas = proyecto.facturas_count > 0;
  const hasPendiente = (proyecto.pendiente_pago || 0) > 0;
  const totalPagado = Number(proyecto.total_pagado || 0);
  const hasPagadoParcial = totalPagado > 0 && hasPendiente;
  const proyectoTotalClp =
    proyecto.moneda === 'CLP'
      ? proyecto.total
      : proyecto.valor_uf
      ? Math.round(proyecto.total * proyecto.valor_uf)
      : 0;
  const porFacturar = Math.max(proyectoTotalClp - Number(proyecto.total_facturado || 0), 0);

  return (
    <div
      className="relative"
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onCardDragOver(e, proyecto.id, computeDropPos(e));
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onCardDrop(e, proyecto.estado, proyecto.id, computeDropPos(e));
      }}
    >
      {/* Línea indicadora superior al arrastrar */}
      {dropPosition === 'before' && !isDragging && (
        <div className="h-1.5 -mt-1.5 mb-1.5 rounded-full bg-zinc-700 shadow-xs transition-all" />
      )}

      <div
        draggable
        onDragStart={(e) => onDragStart(e, proyecto.id)}
        onDragEnd={onDragEnd}
        className={`group bg-white rounded-xl border border-zinc-200/90 shadow-xs hover:shadow-md hover:border-zinc-300 transition-all overflow-hidden cursor-grab active:cursor-grabbing ${
          isDragging ? 'opacity-40 scale-[0.98] ring-2 ring-zinc-400 border-zinc-400' : ''
        } ${proyecto.archivado ? 'opacity-75 bg-zinc-50' : ''}`}
      >
        <div className="p-3.5 space-y-3">
          {/* Fila superior: ID + Cotización + Reordenar */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              <span className="text-[11px] font-bold text-zinc-400">#{proyecto.id}</span>
              {proyecto.presupuesto_id ? (
                <Link
                  href={`/dashboard/presupuestos/${proyecto.presupuesto_id}`}
                  onClick={(e) => e.stopPropagation()}
                  draggable={false}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 border border-zinc-200 hover:bg-zinc-200/80 text-[11px] font-semibold transition-colors"
                  title={`Ver cotización #${proyecto.presupuesto_id}`}
                >
                  <FileText className="w-3 h-3 text-zinc-500" />
                  Cot. #{proyecto.presupuesto_id}
                  <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                </Link>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-500 text-[11px] font-medium">
                  Sin cotización
                </span>
              )}
              {proyecto.archivado && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-zinc-200 text-zinc-700 text-[10px] font-semibold">
                  Archivado
                </span>
              )}
            </div>

            <div
              className="flex items-center gap-0.5 shrink-0"
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {(canMoveUp || canMoveDown) && (
                <div className="flex items-center">
                  <button
                    type="button"
                    disabled={!canMoveUp}
                    onClick={onMoveUp}
                    title="Subir tarjeta"
                    className="p-1 rounded text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 disabled:opacity-25 disabled:pointer-events-none"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canMoveDown}
                    onClick={onMoveDown}
                    title="Bajar tarjeta"
                    className="p-1 rounded text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 disabled:opacity-25 disabled:pointer-events-none"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <span
                className="p-1 text-zinc-300 group-hover:text-zinc-500 cursor-grab"
                title="Arrastra para mover o reordenar"
              >
                <GripVertical className="w-4 h-4" />
              </span>
            </div>
          </div>

          {/* Título + Cliente + Dirección */}
          <div className="space-y-1.5">
            <h3 className="font-bold text-[15px] text-zinc-900 leading-snug line-clamp-2">
              {proyecto.nombre}
            </h3>

            <div className="space-y-1 text-xs text-zinc-600">
              {proyecto.cliente_nombre && (
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span className="truncate font-semibold text-zinc-700">
                    {proyecto.cliente_nombre}
                  </span>
                </div>
              )}
              {proyecto.direccion && (
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span className="truncate text-zinc-500">{proyecto.direccion}</span>
                </div>
              )}
            </div>
          </div>

          {/* Meta: Encargado + Fecha */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0">
              <div
                className="w-6 h-6 rounded-full bg-zinc-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0"
                title={proyecto.encargado_nombre || 'Sin encargado'}
              >
                {initials}
              </div>
              <span className="text-xs font-medium text-zinc-700 truncate">
                {proyecto.encargado_nombre || 'Sin asignar'}
              </span>
            </div>

            {fechaLabel && (
              <div
                className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md font-medium shrink-0 ${
                  isOverdue
                    ? 'bg-zinc-200/80 text-zinc-900 border border-zinc-300 font-semibold'
                    : 'bg-zinc-100 text-zinc-600'
                }`}
              >
                <Calendar className="w-3 h-3 shrink-0" />
                <span>{fechaLabel}</span>
              </div>
            )}
          </div>

          {/* Progreso de requerimientos (si existen) */}
          {proyecto.items_total > 0 && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-zinc-500">
                <span className="inline-flex items-center gap-1 font-medium">
                  <CheckSquare className="w-3 h-3 text-zinc-400" />
                  Requerimientos
                </span>
                <span className="font-semibold text-zinc-700">
                  {proyecto.items_completados}/{proyecto.items_total}
                </span>
              </div>
              <div className="h-1.5 w-full bg-zinc-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    checklistPct === 100 ? 'bg-zinc-800' : 'bg-zinc-500'
                  }`}
                  style={{ width: `${checklistPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Bloque Financiero etiquetado con claridad */}
          <div
            className={`rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 grid gap-2 ${
              isAdmin ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400 block">
                Total Proyecto
              </span>
              <span className="text-sm font-bold text-zinc-900">
                {formatMonedaProyecto(proyecto.total, proyecto.moneda)}
              </span>
            </div>

            {isAdmin && (
              <div className="text-right">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400 block">
                  Ganancia Neta
                </span>
                {rentabilidad && rentabilidad.gananciaClp !== null ? (
                  <span
                    className={`inline-flex items-center justify-end gap-1 text-sm font-bold ${
                      rentabilidad.gananciaClp >= 0 ? 'text-zinc-900' : 'text-zinc-600'
                    }`}
                    title={`Margen: ${rentabilidad.margenPorcentaje}%`}
                  >
                    <TrendingUp className="w-3.5 h-3.5 text-zinc-500" />
                    {formatCLP(rentabilidad.gananciaClp)}
                  </span>
                ) : (
                  <span className="text-xs text-zinc-500 font-medium">Falta Valor UF</span>
                )}
              </div>
            )}

            {isAdmin && (
              <div className="col-span-2 pt-2 border-t border-zinc-200/70 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                <span className="text-zinc-500 font-medium truncate">
                  {hasFacturas
                    ? proyecto.numeros_factura
                      ? `Fact. ${proyecto.numeros_factura}`
                      : `${proyecto.facturas_count} factura(s)`
                    : 'Sin facturas registradas'}
                </span>
                <div className="flex flex-wrap items-center justify-end gap-1 ml-auto">
                  {hasFacturas ? (
                    hasPagadoParcial ? (
                      <>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold shrink-0 tabular-nums">
                          Cobrado: {formatCLP(totalPagado)}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold shrink-0 tabular-nums">
                          Pend: {formatCLP(proyecto.pendiente_pago)}
                        </span>
                      </>
                    ) : hasPendiente ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold shrink-0 tabular-nums">
                        Pend: {formatCLP(proyecto.pendiente_pago)}
                      </span>
                    ) : porFacturar > 100 ? (
                      <>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold shrink-0 tabular-nums">
                          Cobrado: {formatCLP(totalPagado)}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold shrink-0 tabular-nums">
                          Por fact: {formatCLP(porFacturar)}
                        </span>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold shrink-0">
                        Pagado
                      </span>
                    )
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold shrink-0">
                      Por facturar
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Barra inferior de acciones explícitas + cambio de estado */}
        <div
          className="px-3.5 py-2.5 bg-zinc-50/90 border-t border-zinc-200/80 space-y-2"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              asChild
              className="h-8 text-xs font-semibold bg-white flex-1 min-w-[95px] text-zinc-700 hover:text-zinc-900"
            >
              <Link href={`/dashboard/proyectos/${proyecto.id}`} draggable={false}>
                <Eye className="w-3.5 h-3.5 mr-1.5 text-zinc-500" />
                Ver detalle
              </Link>
            </Button>

            {isAdmin && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onFacturar(proyecto)}
                className="h-8 text-xs font-semibold border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 flex-1 min-w-[95px]"
              >
                <Receipt className="w-3.5 h-3.5 mr-1.5 text-zinc-500" />
                {hasFacturas ? `Facturas (${proyecto.facturas_count})` : '+ Facturar'}
              </Button>
            )}

            {canEdit && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => onEdit(proyecto)}
                className="h-8 w-8 bg-white text-zinc-600 hover:text-zinc-900 shrink-0"
                title="Editar proyecto"
              >
                <Pencil className="w-3.5 h-3.5" />
              </Button>
            )}

            {canDelete && onDelete && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => onDelete(proyecto)}
                className="h-8 w-8 bg-white text-zinc-500 hover:text-zinc-900 shrink-0"
                title="Eliminar proyecto"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>

          <Select
            value={proyecto.estado}
            onValueChange={(val) => onStatusChange(proyecto.id, val as ProyectoEstado)}
          >
            <SelectTrigger className="h-7 text-[11px] bg-white border-zinc-200 w-full text-zinc-700">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KANBAN_COLUMNS.map((col) => (
                <SelectItem key={col.id} value={col.id} className="text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-zinc-400" />
                    {col.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Línea indicadora inferior al arrastrar */}
      {dropPosition === 'after' && !isDragging && (
        <div className="h-1.5 mt-1.5 -mb-1.5 rounded-full bg-zinc-700 shadow-xs transition-all" />
      )}
    </div>
  );
}
