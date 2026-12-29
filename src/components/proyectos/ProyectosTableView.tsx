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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Eye, Pencil, Receipt, Trash2 } from 'lucide-react';

interface ProyectosTableViewProps {
  proyectos: ProyectoCard[];
  isAdmin: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onStatusChange: (proyectoId: number, nuevoEstado: ProyectoEstado) => void;
  onEdit: (proyecto: ProyectoCard) => void;
  onFacturar: (proyecto: ProyectoCard) => void;
  onDelete?: (proyecto: ProyectoCard) => void;
}

export function ProyectosTableView({
  proyectos,
  isAdmin,
  canEdit = true,
  canDelete = isAdmin,
  onStatusChange,
  onEdit,
  onFacturar,
  onDelete,
}: ProyectosTableViewProps) {
  const totales = proyectos.reduce(
    (acc, p) => {
      const totalClp =
        p.moneda === 'CLP'
          ? p.total
          : p.valor_uf
          ? Math.round(p.total * p.valor_uf)
          : 0;
      const costoClp = isAdmin ? Number(p.costo_total || 0) : 0;
      const rent =
        isAdmin && p.costo_total !== null
          ? calcularRentabilidadProyecto({
              moneda: p.moneda,
              valor_uf: p.valor_uf,
              monto_neto: p.monto_neto,
              costo_total: p.costo_total,
            })
          : null;
      return {
        totalClp: acc.totalClp + totalClp,
        costoClp: acc.costoClp + costoClp,
        gananciaClp: acc.gananciaClp + (rent?.gananciaClp || 0),
        pendienteClp: acc.pendienteClp + Number(p.pendiente_pago || 0),
      };
    },
    { totalClp: 0, costoClp: 0, gananciaClp: 0, pendienteClp: 0 }
  );

  const countLabel = `${proyectos.length} ${proyectos.length === 1 ? 'proyecto' : 'proyectos'}`;

  if (proyectos.length === 0) {
    return (
      <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center text-sm text-zinc-500">
        No hay proyectos que coincidan con los filtros seleccionados.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Vista Móvil y Tablet (< lg): lista ordenada sin scroll horizontal */}
      <div className="lg:hidden bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-200 overflow-hidden">
        {proyectos.map((p) => {
          const rent =
            isAdmin && p.costo_total !== null
              ? calcularRentabilidadProyecto({
                  moneda: p.moneda,
                  valor_uf: p.valor_uf,
                  monto_neto: p.monto_neto,
                  costo_total: p.costo_total,
                })
              : null;
          const hasFacturas = p.facturas_count > 0;
          const hasPendiente = (p.pendiente_pago || 0) > 0;

          return (
            <div key={p.id} className="p-4 space-y-3 hover:bg-zinc-50/50 transition-colors">
              {/* Fila 1: Identificación + Título + Monto principal */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-zinc-500 tabular-nums">
                    <span className="font-semibold text-zinc-700">#{p.id}</span>
                    <span>·</span>
                    {p.presupuesto_id ? (
                      <Link
                        href={`/dashboard/presupuestos/${p.presupuesto_id}`}
                        className="underline underline-offset-2 decoration-zinc-300 hover:text-zinc-900"
                      >
                        Cot. #{p.presupuesto_id}
                      </Link>
                    ) : (
                      <span>Cot. N/A</span>
                    )}
                    <span>·</span>
                    <span>
                      {p.fecha_fin
                        ? formatDateCL(p.fecha_fin)
                        : p.fecha_inicio
                        ? formatDateCL(p.fecha_inicio)
                        : formatDateCL(p.fecha_solicitud)}
                    </span>
                  </div>

                  <Link
                    href={`/dashboard/proyectos/${p.id}`}
                    className="font-semibold text-[15px] text-zinc-900 hover:underline block leading-snug"
                  >
                    {p.nombre}
                  </Link>

                  <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {p.cliente_nombre && (
                      <span className="font-medium text-zinc-700">{p.cliente_nombre}</span>
                    )}
                    {p.cliente_nombre && p.encargado_nombre && <span>·</span>}
                    <span>{p.encargado_nombre || 'Sin encargado'}</span>
                    {p.direccion && (
                      <>
                        <span>·</span>
                        <span className="truncate max-w-[260px]">{p.direccion}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Bloque de cifras alineado */}
                <div className="sm:text-right shrink-0 flex sm:flex-col items-baseline sm:items-end justify-between gap-2 pt-1 sm:pt-0">
                  <div>
                    <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400 block">
                      Total
                    </span>
                    <span className="text-base font-semibold text-zinc-900 tabular-nums">
                      {formatMonedaProyecto(p.total, p.moneda)}
                    </span>
                  </div>
                  {isAdmin && rent && rent.gananciaClp !== null && (
                    <div className="text-xs text-zinc-500 tabular-nums">
                      Ganancia:{' '}
                      <strong className="text-zinc-800">{formatCLP(rent.gananciaClp)}</strong>
                    </div>
                  )}
                </div>
              </div>

              {/* Fila 2: Estado + Cobranza + Acciones */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-zinc-100">
                <div className="flex items-center gap-3 flex-wrap">
                  <Select
                    value={p.estado}
                    onValueChange={(val) => onStatusChange(p.id, val as ProyectoEstado)}
                  >
                    <SelectTrigger className="h-8 text-xs bg-white w-[160px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {KANBAN_COLUMNS.map((col) => (
                        <SelectItem key={col.id} value={col.id} className="text-xs">
                          <span className="inline-flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full ${col.dotColor}`} />
                            {col.label}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {isAdmin && (
                    <span className="text-xs text-zinc-500 tabular-nums">
                      {hasFacturas
                        ? hasPendiente
                          ? Number(p.total_pagado || 0) > 0
                            ? `Fact. ${p.numeros_factura || p.facturas_count} · Cobrado: ${formatCLP(
                                p.total_pagado
                              )} · Pend: ${formatCLP(p.pendiente_pago)}`
                            : `Fact. ${p.numeros_factura || p.facturas_count} · Pend: ${formatCLP(
                                p.pendiente_pago
                              )}`
                          : `Fact. ${p.numeros_factura || p.facturas_count} · Pagado`
                        : 'Por facturar'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-auto">
                  <Button variant="outline" size="sm" asChild className="h-8 text-xs bg-white">
                    <Link href={`/dashboard/proyectos/${p.id}`}>
                      <Eye className="w-3.5 h-3.5 mr-1.5 text-zinc-500" />
                      Detalle
                    </Link>
                  </Button>
                  {isAdmin && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs bg-white"
                      onClick={() => onFacturar(p)}
                    >
                      <Receipt className="w-3.5 h-3.5 mr-1.5 text-zinc-500" />
                      Facturar
                    </Button>
                  )}
                  {canEdit && (
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 bg-white text-zinc-600 hover:text-zinc-900"
                      onClick={() => onEdit(p)}
                      title="Editar"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  {canDelete && onDelete && (
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 bg-white text-zinc-500 hover:text-zinc-900"
                      onClick={() => onDelete(p)}
                      title="Eliminar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Resumen al pie en móvil/tablet */}
        <div className="px-4 py-3 bg-zinc-50 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold tabular-nums">
          <span className="uppercase tracking-wider text-zinc-500">{countLabel}</span>
          <div className="flex flex-wrap items-center gap-4 text-zinc-900">
            <span>Total: {formatCLP(totales.totalClp)}</span>
            {isAdmin && <span>Ganancia: {formatCLP(totales.gananciaClp)}</span>}
            {isAdmin && <span>Pendiente: {formatCLP(totales.pendienteClp)}</span>}
          </div>
        </div>
      </div>

      {/* Vista Desktop (>= lg): Tabla compacta de 6 columnas bien jerarquizada */}
      <div className="hidden lg:block bg-white border border-zinc-200 rounded-xl overflow-hidden">
        <Table>
          <TableHeader className="bg-zinc-50/80">
            <TableRow>
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Proyecto / Cliente
              </TableHead>
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[190px]">
                Responsable / Fechas
              </TableHead>
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[155px]">
                Estado
              </TableHead>
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-right w-[150px]">
                {isAdmin ? 'Total / Ganancia' : 'Total'}
              </TableHead>
              {isAdmin && (
                <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[165px]">
                  Cobranza
                </TableHead>
              )}
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-right w-[125px]">
                Acciones
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {proyectos.map((p) => {
              const rent =
                isAdmin && p.costo_total !== null
                  ? calcularRentabilidadProyecto({
                      moneda: p.moneda,
                      valor_uf: p.valor_uf,
                      monto_neto: p.monto_neto,
                      costo_total: p.costo_total,
                    })
                  : null;

              const hasFacturas = p.facturas_count > 0;
              const hasPendiente = (p.pendiente_pago || 0) > 0;

              return (
                <TableRow key={p.id} className="hover:bg-zinc-50/60">
                  <TableCell className="align-middle py-3">
                    <div className="flex items-center gap-2 text-[11px] text-zinc-500 tabular-nums mb-0.5">
                      <span className="font-semibold text-zinc-700">#{p.id}</span>
                      <span>·</span>
                      {p.presupuesto_id ? (
                        <Link
                          href={`/dashboard/presupuestos/${p.presupuesto_id}`}
                          className="underline underline-offset-2 decoration-zinc-300 hover:text-zinc-900"
                        >
                          Cot. #{p.presupuesto_id}
                        </Link>
                      ) : (
                        <span>Cot. N/A</span>
                      )}
                    </div>
                    <Link
                      href={`/dashboard/proyectos/${p.id}`}
                      className="font-semibold text-sm text-zinc-900 hover:underline line-clamp-1"
                    >
                      {p.nombre}
                    </Link>
                    <div className="text-xs text-zinc-500 line-clamp-1 mt-0.5">
                      <span className="font-medium text-zinc-700">
                        {p.cliente_nombre || 'Sin cliente'}
                      </span>
                      {p.direccion ? ` · ${p.direccion}` : ''}
                    </div>
                  </TableCell>

                  <TableCell className="align-middle py-3">
                    <div className="text-xs font-medium text-zinc-800">
                      {p.encargado_nombre || <span className="text-zinc-400">Sin asignar</span>}
                    </div>
                    <div className="text-[11px] text-zinc-500 tabular-nums mt-0.5">
                      {p.fecha_inicio || p.fecha_fin ? (
                        p.fecha_fin && p.fecha_fin !== p.fecha_inicio ? (
                          `${formatDateCL(p.fecha_inicio)} → ${formatDateCL(p.fecha_fin)}`
                        ) : (
                          formatDateCL(p.fecha_inicio || p.fecha_fin)
                        )
                      ) : (
                        formatDateCL(p.fecha_solicitud)
                      )}
                    </div>
                  </TableCell>

                  <TableCell className="align-middle py-3">
                    <Select
                      value={p.estado}
                      onValueChange={(val) => onStatusChange(p.id, val as ProyectoEstado)}
                    >
                      <SelectTrigger className="h-8 text-xs bg-white border-zinc-200 w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {KANBAN_COLUMNS.map((col) => (
                          <SelectItem key={col.id} value={col.id} className="text-xs">
                            <span className="inline-flex items-center gap-1.5">
                              <span className={`w-2 h-2 rounded-full ${col.dotColor}`} />
                              {col.label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>

                  <TableCell className="align-middle py-3 text-right tabular-nums">
                    <div className="text-sm font-semibold text-zinc-900">
                      {formatMonedaProyecto(p.total, p.moneda)}
                    </div>
                    {isAdmin && (
                      <div className="text-[11px] text-zinc-500 mt-0.5">
                        {rent && rent.gananciaClp !== null ? (
                          <>Gan: {formatCLP(rent.gananciaClp)}</>
                        ) : (
                          'Falta UF'
                        )}
                      </div>
                    )}
                  </TableCell>

                  {isAdmin && (
                    <TableCell className="align-middle py-3 text-xs tabular-nums">
                      {hasFacturas ? (
                        <div>
                          <span className="font-medium text-zinc-800 block">
                            {p.numeros_factura
                              ? `Fact. ${p.numeros_factura}`
                              : `${p.facturas_count} fact.`}
                          </span>
                          {hasPendiente ? (
                            <div className="space-y-0.5">
                              {Number(p.total_pagado || 0) > 0 && (
                                <span className="text-[11px] text-emerald-700 font-medium block">
                                  Cobrado: {formatCLP(p.total_pagado)}
                                </span>
                              )}
                              <span className="text-[11px] text-rose-600 block">
                                Pend: {formatCLP(p.pendiente_pago)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-emerald-700 font-medium">
                              Pagado
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-zinc-400">Por facturar</span>
                      )}
                    </TableCell>
                  )}

                  <TableCell className="align-middle py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        asChild
                        className="h-8 w-8 text-zinc-500 hover:text-zinc-900"
                        title="Ver detalle"
                      >
                        <Link href={`/dashboard/proyectos/${p.id}`}>
                          <Eye className="w-4 h-4" />
                        </Link>
                      </Button>
                      {isAdmin && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-zinc-500 hover:text-zinc-900"
                          onClick={() => onFacturar(p)}
                          title="Registrar factura"
                        >
                          <Receipt className="w-4 h-4" />
                        </Button>
                      )}
                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-zinc-500 hover:text-zinc-900"
                          onClick={() => onEdit(p)}
                          title="Editar proyecto"
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                      )}
                      {canDelete && onDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-zinc-400 hover:text-zinc-900"
                          onClick={() => onDelete(p)}
                          title="Eliminar proyecto"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}

            {/* Fila de totales */}
            <TableRow className="bg-zinc-50 border-t border-zinc-200 font-semibold tabular-nums">
              <TableCell colSpan={3} className="text-xs uppercase tracking-wider text-zinc-500 py-3">
                Totales ({countLabel})
              </TableCell>
              <TableCell className="text-right py-3">
                <div className="text-xs text-zinc-900">{formatCLP(totales.totalClp)}</div>
                {isAdmin && (
                  <div className="text-[11px] font-medium text-zinc-500">
                    Gan: {formatCLP(totales.gananciaClp)}
                  </div>
                )}
              </TableCell>
              {isAdmin && (
                <TableCell className="text-xs text-zinc-900 py-3">
                  Pend: {formatCLP(totales.pendienteClp)}
                </TableCell>
              )}
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
