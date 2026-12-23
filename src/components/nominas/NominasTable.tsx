'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { deleteNomina } from '@/actions/nominas';
import { NOMINA_ESTADOS, NominaRecord, NominaTipo } from '@/types/nominas';
import { formatCLP } from '@/types/proyectos';
import { Calendar, Eye, Loader2, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';

interface NominasTableProps {
  initialNominas: NominaRecord[];
  canDelete: boolean;
}

function formatDateCL(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function NominasTable({ initialNominas, canDelete }: NominasTableProps) {
  const router = useRouter();
  const [deletedIds, setDeletedIds] = useState<number[]>([]);
  const [filterTipo, setFilterTipo] = useState<'TODAS' | NominaTipo>('TODAS');
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const nominas = initialNominas.filter((n) => !deletedIds.includes(n.id));

  const filtered = nominas.filter((n) =>
    filterTipo === 'TODAS' ? true : n.tipo === filterTipo
  );

  const handleConfirmDelete = async () => {
    if (deleteId === null) return;
    setIsDeleting(true);
    const res = await deleteNomina(deleteId);
    if (res.success) {
      toast.success('Nómina eliminada');
      setDeletedIds((prev) => [...prev, deleteId]);
      setDeleteId(null);
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo eliminar la nómina');
    }
    setIsDeleting(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        {(['TODAS', 'SEMANAL', 'MENSUAL'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilterTipo(tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              filterTipo === tab
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50'
            }`}
          >
            {tab === 'TODAS' ? 'Todas' : tab === 'SEMANAL' ? 'Semanales' : 'Mensuales'}
          </button>
        ))}
      </div>

      {/* Vista Móvil */}
      <div className="md:hidden space-y-3">
        {filtered.length > 0 ? (
          filtered.map((n) => {
            const estadoMeta = NOMINA_ESTADOS[n.estado];
            return (
              <div
                key={n.id}
                className="bg-white rounded-xl border border-zinc-200 shadow-sm p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-zinc-900">{n.titulo}</div>
                    <div className="text-xs text-zinc-500 flex items-center gap-1 mt-0.5">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatDateCL(n.fecha_inicio)} — {formatDateCL(n.fecha_fin)}
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${estadoMeta.badgeClass}`}
                  >
                    {estadoMeta.label}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm pt-2 border-t border-zinc-100">
                  <div className="flex items-center gap-1.5 text-zinc-600 text-xs">
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      {n.total_pagados ?? 0}/{n.total_trabajadores ?? 0} pagados
                    </span>
                  </div>
                  <span className="font-bold text-zinc-900 tabular-nums">
                    {formatCLP(n.monto_total ?? 0)}
                  </span>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
                  <Button asChild size="sm" variant="outline" className="h-8">
                    <Link href={`/dashboard/nominas/${n.id}`}>
                      <Eye className="w-3.5 h-3.5 mr-1.5" />
                      Abrir
                    </Link>
                  </Button>
                  {canDelete && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteId(n.id)}
                      className="h-8 w-8 p-0 text-zinc-500 hover:text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="bg-white rounded-xl border p-8 text-center text-muted-foreground shadow-sm">
            No hay nóminas registradas.
          </div>
        )}
      </div>

      {/* Vista Desktop */}
      <div className="hidden md:block bg-white rounded-md border shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Período</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Rango de Fechas</TableHead>
              <TableHead>Personal / Pagos</TableHead>
              <TableHead className="text-right">Total Nómina</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length > 0 ? (
              filtered.map((n) => {
                const estadoMeta = NOMINA_ESTADOS[n.estado];
                return (
                  <TableRow key={n.id}>
                    <TableCell className="font-semibold text-zinc-900">
                      <Link href={`/dashboard/nominas/${n.id}`} className="hover:underline">
                        {n.titulo}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold border ${
                          n.tipo === 'SEMANAL'
                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                            : 'bg-violet-50 text-violet-700 border-violet-200'
                        }`}
                      >
                        {n.tipo === 'SEMANAL' ? 'Semanal' : 'Mensual'}
                      </span>
                    </TableCell>
                    <TableCell className="text-zinc-600 text-sm tabular-nums">
                      {formatDateCL(n.fecha_inicio)} — {formatDateCL(n.fecha_fin)}
                    </TableCell>
                    <TableCell className="text-zinc-600 text-sm tabular-nums">
                      {n.total_pagados ?? 0} / {n.total_trabajadores ?? 0} pagados
                    </TableCell>
                    <TableCell className="text-right font-bold text-zinc-900 tabular-nums">
                      {formatCLP(n.monto_total ?? 0)}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${estadoMeta.badgeClass}`}
                      >
                        {estadoMeta.label}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end items-center gap-1">
                        <Button asChild size="sm" variant="outline" className="h-8">
                          <Link href={`/dashboard/nominas/${n.id}`}>
                            <Eye className="w-3.5 h-3.5 mr-1.5" />
                            Gestionar
                          </Link>
                        </Button>
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleteId(n.id)}
                            className="px-2 text-zinc-500 hover:text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                  No hay nóminas registradas. Crea la primera con el botón &quot;Nueva Nómina&quot;.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={deleteId !== null}
        onOpenChange={(open) => !open && !isDeleting && setDeleteId(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar nómina</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar esta nómina? Los movimientos ya registrados en
              Flujo de Caja no se eliminarán automáticamente.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-row justify-end gap-3 sm:gap-2 mt-4 sm:mt-0 w-full">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteId(null)}
              disabled={isDeleting}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
            >
              {isDeleting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
