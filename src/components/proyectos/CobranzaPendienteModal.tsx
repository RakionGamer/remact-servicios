'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getCobranzaGlobal } from '@/actions/proyectos';
import {
  CobranzaResumenRow,
  ESTADOS_PAGO,
  formatCLP,
  formatDateCL,
} from '@/types/proyectos';
import { Banknote, DollarSign, Download, ExternalLink, FileText, Loader2, Receipt, Search } from 'lucide-react';
import { toast } from 'sonner';

interface CobranzaPendienteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type FiltroCobranza = 'PENDIENTES' | 'EN_ESPERA' | 'PAGADO' | 'TODAS';

export function CobranzaPendienteModal({ open, onOpenChange }: CobranzaPendienteModalProps) {
  const [filtro, setFiltro] = useState<FiltroCobranza>('PENDIENTES');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<CobranzaResumenRow[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = async (selectedFiltro: FiltroCobranza) => {
    setLoading(true);
    const res = await getCobranzaGlobal(selectedFiltro);
    if (res.success) {
      setRows(res.data || []);
    } else {
      toast.error(res.error || 'No se pudo cargar la cobranza');
    }
    setLoading(false);
  };

  useEffect(() => {
    if (open) {
      loadData(filtro);
    }
  }, [open, filtro]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        (r.numero_factura || '').toLowerCase().includes(q) ||
        (r.cliente_nombre || '').toLowerCase().includes(q) ||
        (r.proyecto_nombre || '').toLowerCase().includes(q) ||
        (r.descripcion || '').toLowerCase().includes(q) ||
        (r.notas || '').toLowerCase().includes(q)
    );
  }, [rows, query]);

  const totals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => ({
        neto: acc.neto + r.monto_neto,
        iva: acc.iva + r.iva_monto,
        total: acc.total + r.total,
        pagado:
          acc.pagado +
          (r.estado_pago === 'PAGADO'
            ? Math.max(r.total, r.monto_pagado)
            : r.monto_pagado),
        pendiente: acc.pendiente + r.saldo_pendiente,
      }),
      { neto: 0, iva: 0, total: 0, pagado: 0, pendiente: 0 }
    );
  }, [filteredRows]);

  const handleExportExcel = () => {
    window.open(`/api/proyectos/export-cobranza?filtro=${filtro}`, '_blank');
  };

  const getEstadoBadge = (estado: string, bancoPago?: string | null) => {
    const cfg = ESTADOS_PAGO.find((e) => e.value === estado);
    const showBanco = (estado === 'PARCIAL' || estado === 'PAGADO') && Boolean(bancoPago);
    return (
      <div className="flex flex-col items-start gap-1">
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
            cfg?.badgeClass || 'bg-zinc-100 text-zinc-700 border-zinc-200'
          }`}
        >
          {cfg?.label || estado}
        </span>
        {showBanco && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-zinc-200 bg-zinc-50 text-[10px] font-medium text-zinc-700 whitespace-nowrap">
            {bancoPago === 'EFECTIVO' ? (
              <Banknote className="w-3 h-3 text-emerald-500 shrink-0" />
            ) : (
              <img src="/santander.svg" alt="Santander" className="w-3 h-3 shrink-0" />
            )}
            {bancoPago === 'EFECTIVO' ? 'Efectivo' : 'Santander'}
          </span>
        )}
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-6xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <div className="px-6 py-4 border-b bg-zinc-50/70 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:pr-8">
            <DialogHeader>
              <DialogTitle className="text-xl">Cobranza y Facturación de Proyectos</DialogTitle>
              <DialogDescription>
                Resumen consolidado de facturas emitidas, abonos parciales y saldos pendientes por pago.
              </DialogDescription>
            </DialogHeader>
            <Button
              type="button"
              onClick={handleExportExcel}
              className="bg-zinc-900 hover:bg-zinc-800 text-white shrink-0"
            >
              <Download className="w-4 h-4 mr-2" />
              Exportar Excel (.xlsx)
            </Button>
          </div>

          <div className="mt-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 bg-zinc-200/70 rounded-lg w-fit flex-wrap gap-1">
              {(
                [
                  { id: 'PENDIENTES', label: 'Pendientes por pago' },
                  { id: 'EN_ESPERA', label: 'En espera' },
                  { id: 'PAGADO', label: 'Pagadas' },
                  { id: 'TODAS', label: 'Todas' },
                ] as { id: FiltroCobranza; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFiltro(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    filtro === tab.id
                      ? 'bg-zinc-900 text-white shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar factura, cliente, nota..."
                className="pl-9 h-9 bg-white"
              />
            </div>
          </div>

          {/* Tarjetas estilo Inicio / Dashboard */}
          <div className="grid gap-3 sm:gap-4 sm:grid-cols-3 mt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Pendiente por Pago</CardTitle>
                <Receipt className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">{formatCLP(totals.pendiente)}</div>
                <p className="text-xs text-muted-foreground">Saldo pendiente en vista</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Cobrado</CardTitle>
                <DollarSign className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">{formatCLP(totals.pagado)}</div>
                <p className="text-xs text-muted-foreground">Pagos y abonos recibidos</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Emitido</CardTitle>
                <FileText className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">{formatCLP(totals.total)}</div>
                <p className="text-xs text-muted-foreground tabular-nums truncate">
                  Neto {formatCLP(totals.neto)} + IVA {formatCLP(totals.iva)}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overflow-x-hidden min-h-0">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-zinc-500 gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              Cargando cobranza...
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="text-center py-16 text-zinc-500 text-sm">
              No hay facturas registradas para este filtro.
            </div>
          ) : (
            <>
              {/* Vista móvil / angosta (< md): tarjetas sin scroll horizontal */}
              <div className="md:hidden divide-y divide-zinc-200">
                {filteredRows.map((r) => (
                  <div key={r.id} className="px-4 py-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-zinc-500 tabular-nums">
                          <span className="font-semibold text-sm text-zinc-900">
                            {r.numero_factura ? `Fact. ${r.numero_factura}` : 'Sin N°'}
                          </span>
                          <span>·</span>
                          <span>{r.fecha_emision ? formatDateCL(r.fecha_emision) : 'Sin fecha'}</span>
                        </div>
                        <div className="font-semibold text-sm text-zinc-900 truncate mt-0.5">
                          {r.cliente_nombre || 'Sin cliente'}
                        </div>
                        <div className="text-xs text-zinc-500 truncate">
                          {r.proyecto_nombre}
                          {r.descripcion ? ` · ${r.descripcion}` : ''}
                        </div>
                        {r.notas && (
                          <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                            Nota: {r.notas}
                          </div>
                        )}
                      </div>

                      <Button variant="ghost" size="icon" asChild className="h-8 w-8 shrink-0">
                        <Link
                          href={`/dashboard/proyectos/${r.proyecto_id}`}
                          onClick={() => onOpenChange(false)}
                          title="Abrir proyecto"
                        >
                          <ExternalLink className="w-4 h-4 text-zinc-500" />
                        </Link>
                      </Button>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1">
                      <div>{getEstadoBadge(r.estado_pago, r.banco_pago)}</div>
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-semibold text-zinc-900">
                          Pend. {formatCLP(r.saldo_pendiente)}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          Total {formatCLP(r.total)} (Neto {formatCLP(r.monto_neto)})
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Vista desktop (>= md): tabla compacta fija de 6 columnas con subtítulos, sin scroll X */}
              <div className="hidden md:block w-full">
                <table className="w-full table-fixed caption-bottom text-sm">
                  <TableHeader className="bg-zinc-50 sticky top-0 z-10">
                    <TableRow>
                      <TableHead className="w-[104px] pl-6">Factura</TableHead>
                      <TableHead>Cliente / Proyecto</TableHead>
                      <TableHead className="w-[196px] text-right">Total / Desglose</TableHead>
                      <TableHead className="w-[122px] text-right">Pendiente</TableHead>
                      <TableHead className="w-[144px]">Status</TableHead>
                      <TableHead className="w-[48px] pr-4"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRows.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="pl-6 align-top py-3">
                          <div className="font-semibold text-zinc-900 truncate">
                            {r.numero_factura || (
                              <span className="text-zinc-400 italic font-normal">Sin N°</span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-500 tabular-nums mt-0.5">
                            {r.fecha_emision ? formatDateCL(r.fecha_emision) : 'Sin fecha'}
                          </div>
                        </TableCell>

                        <TableCell className="align-top py-3 whitespace-normal min-w-0">
                          <div className="font-semibold text-zinc-900 leading-snug truncate">
                            {r.cliente_nombre || 'Sin cliente'}
                          </div>
                          <div className="text-xs text-zinc-500 truncate mt-0.5">
                            {r.proyecto_nombre}
                            {r.descripcion ? ` · ${r.descripcion}` : ''}
                          </div>
                          {r.notas && (
                            <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                              Nota: {r.notas}
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="text-right align-top py-3 tabular-nums">
                          <div className="text-sm font-semibold text-zinc-900">
                            {formatCLP(r.total)}
                          </div>
                          <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                            Neto {formatCLP(r.monto_neto)}
                            {r.aplica_iva ? ` · IVA ${formatCLP(r.iva_monto)}` : ' · Exento'}
                          </div>
                        </TableCell>

                        <TableCell className="text-right align-top py-3 tabular-nums">
                          <div
                            className={`text-sm font-semibold ${
                              r.saldo_pendiente === 0 ? 'text-emerald-700' : 'text-zinc-900'
                            }`}
                          >
                            {formatCLP(r.saldo_pendiente)}
                          </div>
                          {r.monto_pagado > 0 && r.estado_pago !== 'PAGADO' && (
                            <div className="text-[11px] text-emerald-700 truncate mt-0.5">
                              Abono {formatCLP(r.monto_pagado)}
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="align-top py-3">
                          {getEstadoBadge(r.estado_pago, r.banco_pago)}
                        </TableCell>

                        <TableCell className="align-top py-2.5 pr-4 text-right">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button variant="ghost" size="icon" asChild className="h-8 w-8">
                                <Link
                                  href={`/dashboard/proyectos/${r.proyecto_id}`}
                                  onClick={() => onOpenChange(false)}
                                >
                                  <ExternalLink className="w-4 h-4 text-zinc-500" />
                                </Link>
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Abrir proyecto</p>
                            </TooltipContent>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </table>
              </div>
            </>
          )}
        </div>

        {filteredRows.length > 0 && (
          <div className="px-6 py-3 border-t bg-zinc-100/80 shrink-0 flex flex-wrap items-center justify-between gap-4 text-sm font-semibold">
            <span className="text-zinc-600">
              {filteredRows.length} {filteredRows.length === 1 ? 'registro' : 'registros'}
            </span>
            <div className="flex flex-wrap items-center gap-5 tabular-nums">
              <span>
                Neto: <strong className="text-zinc-900">{formatCLP(totals.neto)}</strong>
              </span>
              <span>
                IVA: <strong className="text-zinc-900">{formatCLP(totals.iva)}</strong>
              </span>
              <span>
                Emitido: <strong className="text-zinc-900">{formatCLP(totals.total)}</strong>
              </span>
              <span className="text-zinc-900">
                Pendiente: <strong>{formatCLP(totals.pendiente)}</strong>
              </span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
