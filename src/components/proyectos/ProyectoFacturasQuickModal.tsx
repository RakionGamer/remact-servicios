'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  deleteProyectoFactura,
  getProyectoById,
  registrarPagoFactura,
} from '@/actions/proyectos';
import { ProyectoFacturaModal } from '@/components/proyectos/ProyectoFacturaModal';
import { BancoSelector } from '@/components/nominas/BancoSelector';
import {
  ESTADOS_PAGO,
  ProyectoFactura,
  formatCLP,
  formatDateCL,
} from '@/types/proyectos';
import { Banknote, CheckCircle2, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface ProyectoFacturasQuickModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  proyectoId: number | null;
  proyectoNombre: string;
  proyectoNetoClp: number;
  aplicaIva: boolean;
  onUpdated: () => void;
}

export function ProyectoFacturasQuickModal({
  open,
  onOpenChange,
  proyectoId,
  proyectoNombre,
  proyectoNetoClp,
  onUpdated,
}: ProyectoFacturasQuickModalProps) {
  const [loading, setLoading] = useState(false);
  const [facturas, setFacturas] = useState<ProyectoFactura[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedFactura, setSelectedFactura] = useState<ProyectoFactura | null>(null);
  const [payingFacturaId, setPayingFacturaId] = useState<number | null>(null);
  const [quickBanco, setQuickBanco] = useState<string>('SANTANDER');
  const [quickMonto, setQuickMonto] = useState<string>('');

  const loadFacturas = useCallback(async () => {
    if (!proyectoId) return;
    setLoading(true);
    const res = await getProyectoById(proyectoId);
    setLoading(false);
    if (res.success && res.data) {
      setFacturas(res.data.facturas || []);
    } else {
      toast.error(res.error || 'No se pudieron cargar las facturas');
    }
  }, [proyectoId]);

  useEffect(() => {
    if (open && proyectoId) {
      loadFacturas();
    }
  }, [open, proyectoId, loadFacturas]);

  const totalNetoFacturado = facturas.reduce((acc, f) => acc + f.monto_neto, 0);
  const saldoNetoPorFacturar = Math.max(proyectoNetoClp - totalNetoFacturado, 0);

  const handleRegistrarPago = async (f: ProyectoFactura, montoVal: number, banco: string) => {
    if (!proyectoId) return;
    if (!Number.isFinite(montoVal) || montoVal <= 0) {
      toast.error('Ingresa un monto pagado mayor a $0');
      return;
    }
    setBusyId(f.id);
    const res = await registrarPagoFactura(f.id, proyectoId, montoVal, f.notas, {
      banco_pago: banco,
      fecha_pago: new Date().toISOString().substring(0, 10),
      registrar_en_flujo: f.flujo_movimiento_id ? true : f.monto_pagado > 0 ? false : true,
    });
    setBusyId(null);
    if (!res.success) {
      toast.error(res.error || 'No se pudo registrar el pago');
      return;
    }
    setPayingFacturaId(null);
    const esCompleto = montoVal >= f.total;
    toast.success(
      `Factura ${f.numero_factura || '#' + f.id}: ${
        esCompleto ? 'pagada completa' : `abono de ${formatCLP(montoVal)}`
      } (${banco === 'EFECTIVO' ? 'Efectivo' : 'Santander'})`
    );
    await loadFacturas();
    onUpdated();
  };

  const handleDelete = async (f: ProyectoFactura) => {
    if (!proyectoId) return;
    setBusyId(f.id);
    const res = await deleteProyectoFactura(f.id, proyectoId);
    setBusyId(null);
    if (!res.success) {
      toast.error(res.error || 'No se pudo eliminar la factura');
      return;
    }
    toast.success('Factura eliminada');
    await loadFacturas();
    onUpdated();
  };

  if (!proyectoId) return null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white">
          <div className="px-6 py-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <DialogHeader>
              <DialogTitle className="text-lg font-semibold text-zinc-900">
                Facturas — {proyectoNombre}
              </DialogTitle>
              <DialogDescription className="text-xs text-zinc-500">
                Edita la factura existente, márcala como pagada en 1 clic o agrega una nueva solo si corresponde.
              </DialogDescription>
            </DialogHeader>

            <Button
              type="button"
              size="sm"
              onClick={() => {
                setSelectedFactura(null);
                setEditModalOpen(true);
              }}
              className="bg-zinc-900 hover:bg-zinc-800 text-white shrink-0"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Nueva factura
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-zinc-200 min-h-0">
            {loading ? (
              <div className="flex items-center justify-center py-12 text-sm text-zinc-500 gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Cargando facturas...
              </div>
            ) : facturas.length === 0 ? (
              <div className="py-12 text-center text-sm text-zinc-500">
                No hay facturas registradas en este proyecto.
              </div>
            ) : (
              facturas.map((f) => {
                const stCfg = ESTADOS_PAGO.find((e) => e.value === f.estado_pago);
                const saldo =
                  f.estado_pago === 'PAGADO' ? 0 : Math.max(f.total - f.monto_pagado, 0);
                const isBusy = busyId === f.id;

                return (
                  <div
                    key={f.id}
                    className="px-6 py-3.5 space-y-2.5 hover:bg-zinc-50/70"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-zinc-900">
                            {f.numero_factura ? `Factura ${f.numero_factura}` : 'Sin N° de factura'}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              stCfg?.badgeClass || ''
                            }`}
                          >
                            {stCfg?.label || f.estado_pago}
                          </span>
                          {(f.estado_pago === 'PARCIAL' || f.estado_pago === 'PAGADO') &&
                            f.banco_pago && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-zinc-200 bg-zinc-50 text-[10px] font-medium text-zinc-700">
                                {f.banco_pago === 'EFECTIVO' ? (
                                  <Banknote className="w-3 h-3 text-emerald-500 shrink-0" />
                                ) : (
                                  <img
                                    src="/santander.svg"
                                    alt="Santander"
                                    className="w-3 h-3 shrink-0"
                                  />
                                )}
                                {f.banco_pago === 'EFECTIVO' ? 'Efectivo' : 'Santander'}
                              </span>
                            )}
                          {f.fecha_emision && (
                            <span className="text-xs text-zinc-500 tabular-nums">
                              {formatDateCL(f.fecha_emision)}
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-zinc-600 tabular-nums flex flex-wrap gap-x-3">
                          <span>
                            Total: <strong className="text-zinc-900">{formatCLP(f.total)}</strong>
                          </span>
                          {f.monto_pagado > 0 && f.estado_pago !== 'PAGADO' && (
                            <span className="text-emerald-700">
                              Cobrado: <strong>{formatCLP(f.monto_pagado)}</strong>
                            </span>
                          )}
                          {f.estado_pago !== 'PAGADO' && (
                            <span>
                              Pendiente: <strong className="text-zinc-900">{formatCLP(saldo)}</strong>
                            </span>
                          )}
                          {f.descripcion && <span className="text-zinc-500">· {f.descripcion}</span>}
                        </div>
                        {f.notas && <p className="text-xs text-zinc-500">{f.notas}</p>}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        {f.estado_pago !== 'PAGADO' && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => {
                              if (payingFacturaId === f.id) {
                                setPayingFacturaId(null);
                              } else {
                                setPayingFacturaId(f.id);
                                setQuickBanco(
                                  f.banco_pago === 'EFECTIVO' ? 'EFECTIVO' : 'SANTANDER'
                                );
                                setQuickMonto(String(f.total));
                              }
                            }}
                            className="h-8 text-xs bg-white font-medium"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 text-zinc-600" />
                                Registrar pago
                              </>
                            )}
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => {
                            setSelectedFactura(f);
                            setEditModalOpen(true);
                          }}
                          className="h-8 text-xs bg-white"
                        >
                          <Pencil className="w-3.5 h-3.5 mr-1.5 text-zinc-500" />
                          Editar
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={isBusy}
                          onClick={() => handleDelete(f)}
                          className="h-8 w-8 text-zinc-400 hover:text-zinc-900"
                          title="Eliminar factura"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    {payingFacturaId === f.id && f.estado_pago !== 'PAGADO' && (
                      <div className="rounded-lg border border-zinc-200 bg-zinc-50/90 p-3 space-y-3">
                        <div className="grid sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-zinc-700">
                                Monto total pagado (CLP)
                              </span>
                              <div className="flex items-center gap-2 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => setQuickMonto(String(Math.round(f.total * 0.5)))}
                                  className="font-semibold text-zinc-600 hover:text-zinc-900 hover:underline"
                                >
                                  50%
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickMonto(String(f.total))}
                                  className="font-semibold text-zinc-800 hover:underline"
                                >
                                  100%
                                </button>
                              </div>
                            </div>
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              value={quickMonto}
                              onChange={(e) => setQuickMonto(e.target.value)}
                              className="h-9 bg-white text-sm tabular-nums"
                            />
                          </div>

                          <div className="space-y-1">
                            <span className="text-[11px] font-semibold text-zinc-700 block">
                              ¿Dónde ingresó el pago?
                            </span>
                            <BancoSelector value={quickBanco} onChange={setQuickBanco} />
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => setPayingFacturaId(null)}
                            className="h-8 text-xs bg-white"
                          >
                            Cancelar
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isBusy}
                            onClick={() =>
                              handleRegistrarPago(f, parseFloat(quickMonto) || 0, quickBanco)
                            }
                            className="h-8 text-xs bg-zinc-900 hover:bg-zinc-800 text-white"
                          >
                            {isBusy && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                            Confirmar pago
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ProyectoFacturaModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        proyectoId={proyectoId}
        proyectoNetoClp={proyectoNetoClp}
        saldoNetoPorFacturar={saldoNetoPorFacturar}
        factura={selectedFactura}
        onSaved={async () => {
          await loadFacturas();
          onUpdated();
        }}
      />
    </>
  );
}
