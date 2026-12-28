'use client';

import { useState, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCLP, formatDateCL } from '@/types/proyectos';
import { Ban, Calendar, CheckCircle2, FileText, Search } from 'lucide-react';

export interface SimplePresupuesto {
  id: number;
  cliente_nombre?: string;
  motivo_servicio?: string;
  estado?: string;
  proyecto_id?: number | null;
  total?: number;
  fecha_emision?: string | null;
}

interface PresupuestoSelectionModalProps {
  presupuestos: SimplePresupuesto[];
  selectedId: number | null;
  onSelectPresupuesto: (presupuesto: SimplePresupuesto | null) => void;
  triggerButton?: React.ReactNode;
}

type FiltroEstadoPresupuesto = 'TODAS' | 'APROBADO' | 'OTRAS';

export function PresupuestoSelectionModal({
  presupuestos,
  selectedId,
  onSelectPresupuesto,
  triggerButton,
}: PresupuestoSelectionModalProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [filterEstado, setFilterEstado] = useState<FiltroEstadoPresupuesto>('TODAS');

  const filtered = useMemo(() => {
    let list = presupuestos;

    if (filterEstado === 'APROBADO') {
      list = list.filter((p) => p.estado === 'APROBADO');
    } else if (filterEstado === 'OTRAS') {
      list = list.filter((p) => p.estado !== 'APROBADO');
    }

    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          String(p.id).includes(q) ||
          `#${p.id}`.includes(q) ||
          (p.cliente_nombre || '').toLowerCase().includes(q) ||
          (p.motivo_servicio || '').toLowerCase().includes(q)
      );
    }

    return list.slice(0, 80);
  }, [presupuestos, query, filterEstado]);

  const handleChoose = (item: SimplePresupuesto | null) => {
    onSelectPresupuesto(item);
    setOpen(false);
    setTimeout(() => setQuery(''), 150);
  };

  const getEstadoBadge = (estado?: string, proyectoId?: number | null) => {
    const label = proyectoId
      ? 'Proyecto en marcha'
      : estado === 'APROBADO'
      ? 'Cotización'
      : estado === 'RECHAZADO'
      ? 'Rechazada'
      : estado === 'ESPERANDO_APROBACION'
      ? 'En autorización'
      : 'Pre-venta Borrador';

    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-100 text-zinc-700 border border-zinc-200">
        {label}
      </span>
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        setOpen(isOpen);
        if (!isOpen) setTimeout(() => setQuery(''), 150);
      }}
    >
      <DialogTrigger asChild>
        {triggerButton || (
          <Button
            type="button"
            variant="outline"
            className="w-full justify-start text-left font-normal bg-white"
          >
            <Search className="w-4 h-4 mr-2 text-zinc-400 shrink-0" />
            <span>Buscar cotización...</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-2xl p-0 overflow-hidden flex flex-col max-h-[85vh] bg-white">
        <div className="px-6 py-4 border-b border-zinc-200 shrink-0">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-zinc-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-zinc-500" />
              Buscar cotización asociada
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-500">
              Busca por N° de cotización, cliente o motivo del servicio.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 mt-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <Input
                placeholder="Ej. 674, Costavita, pintura..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9 h-9 bg-white"
                autoFocus
              />
            </div>

            <div className="inline-flex items-center p-1 bg-zinc-100 border border-zinc-200 rounded-lg shrink-0">
              {(
                [
                  { id: 'TODAS', label: 'Todas' },
                  { id: 'APROBADO', label: 'Cotizaciones' },
                  { id: 'OTRAS', label: 'Otras' },
                ] as { id: FiltroEstadoPresupuesto; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterEstado(tab.id)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    filterEstado === tab.id
                      ? 'bg-zinc-900 text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 min-h-0">
          {/* Opción N/A siempre visible arriba */}
          <button
            type="button"
            onClick={() => handleChoose(null)}
            className={`w-full text-left flex items-center justify-between gap-3 px-6 py-3.5 transition-colors ${
              selectedId === null ? 'bg-zinc-50' : 'bg-white hover:bg-zinc-50/80'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Ban className="w-4 h-4 text-zinc-400 shrink-0" />
              <div className="min-w-0">
                <p className="font-medium text-sm text-zinc-900">N/A — Sin cotización asociada</p>
                <p className="text-xs text-zinc-500 truncate">
                  Trabajos directos o sin presupuesto previo
                </p>
              </div>
            </div>
            {selectedId === null && (
              <CheckCircle2 className="w-4 h-4 text-zinc-900 shrink-0" />
            )}
          </button>

          {filtered.length === 0 ? (
            <div className="text-center py-12 text-zinc-500 text-sm">
              No se encontraron cotizaciones que coincidan con &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((p) => {
              const isSelected = selectedId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleChoose(p)}
                  className={`w-full text-left flex items-start justify-between gap-4 px-6 py-3.5 transition-colors ${
                    isSelected ? 'bg-zinc-100/80' : 'bg-white hover:bg-zinc-50'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-zinc-900 tabular-nums">
                        #{p.id}
                      </span>
                      {getEstadoBadge(p.estado, p.proyecto_id)}
                      {p.fecha_emision && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 tabular-nums">
                          <Calendar className="w-3 h-3" />
                          {formatDateCL(p.fecha_emision)}
                        </span>
                      )}
                    </div>
                    <p className="font-medium text-sm text-zinc-800 truncate">
                      {p.cliente_nombre || 'Sin cliente'}
                    </p>
                    <p className="text-xs text-zinc-500 line-clamp-1">
                      {p.motivo_servicio || 'Sin motivo especificado'}
                    </p>
                  </div>

                  <div className="text-right shrink-0 space-y-1">
                    <span className="font-semibold text-sm text-zinc-900 tabular-nums block">
                      {formatCLP(p.total)}
                    </span>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-700">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Seleccionada
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
