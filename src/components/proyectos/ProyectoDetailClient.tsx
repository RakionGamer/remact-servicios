'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { io as ClientIO } from 'socket.io-client';
import {
  CATEGORIAS_ITEMS,
  ESTADOS_PAGO,
  ItemCategoria,
  KANBAN_COLUMNS,
  ProyectoDetalle,
  ProyectoEstado,
  ProyectoFactura,
  ProyectoItem,
  calcularRentabilidadProyecto,
  formatCLP,
  formatDateCL,
  formatMonedaProyecto,
} from '@/types/proyectos';
import {
  createProyectoItem,
  deleteProyecto,
  deleteProyectoFactura,
  deleteProyectoItem,
  registrarPagoFactura,
  toggleArchivarProyecto,
  toggleProyectoItemCompletado,
  updateProyectoEstado,
  updateProyectoItem,
} from '@/actions/proyectos';
import {
  ProyectoFormModal,
  SimpleCliente,
  SimplePresupuesto,
  SimpleUsuario,
} from '@/components/proyectos/ProyectoFormModal';
import { ProyectoFacturaModal } from '@/components/proyectos/ProyectoFacturaModal';
import { DatePickerField } from '@/components/proyectos/DatePickerField';
import { BancoSelector } from '@/components/nominas/BancoSelector';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Banknote,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  DollarSign,
  Edit,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

interface ProyectoDetailClientProps {
  proyecto: ProyectoDetalle;
  isAdmin: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  clientes: SimpleCliente[];
  usuarios: SimpleUsuario[];
  presupuestos: SimplePresupuesto[];
}

export function ProyectoDetailClient({
  proyecto,
  isAdmin,
  canEdit = true,
  canDelete = isAdmin,
  clientes,
  usuarios,
  presupuestos,
}: ProyectoDetailClientProps) {
  const router = useRouter();

  const [estado, setEstado] = useState<ProyectoEstado>(proyecto.estado);
  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  // Requerimientos / Costos
  const [catFilter, setCatFilter] = useState<'ALL' | ItemCategoria>('ALL');
  const [newItemCat, setNewItemCat] = useState<ItemCategoria>('MATERIALES');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemCosto, setNewItemCosto] = useState('');
  const [newItemNotas, setNewItemNotas] = useState('');
  const [addingItem, setAddingItem] = useState(false);

  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editItemCat, setEditItemCat] = useState<ItemCategoria>('MATERIALES');
  const [editItemDesc, setEditItemDesc] = useState('');
  const [editItemCosto, setEditItemCosto] = useState('');
  const [editItemNotas, setEditItemNotas] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  // Facturas (ADMIN)
  const [facturaModalOpen, setFacturaModalOpen] = useState(false);
  const [editingFactura, setEditingFactura] = useState<ProyectoFactura | null>(null);
  const [pagoDialogFactura, setPagoDialogFactura] = useState<ProyectoFactura | null>(null);
  const [pagoMontoInput, setPagoMontoInput] = useState('');
  const [pagoBancoInput, setPagoBancoInput] = useState<string>('SANTANDER');
  const [pagoFechaInput, setPagoFechaInput] = useState('');
  const [pagoRegistrarFlujo, setPagoRegistrarFlujo] = useState<boolean>(true);
  const [pagoNotasInput, setPagoNotasInput] = useState('');
  const [savingPago, setSavingPago] = useState(false);

  const notifyBoard = () => {
    try {
      const socket = ClientIO(process.env.NEXT_PUBLIC_SITE_URL || undefined, {
        path: '/api/socket/io',
        addTrailingSlash: false,
        transports: ['websocket'],
      });
      socket.on('connect', () => {
        socket.emit('proyecto-updated', { roomId: 'proyectos-board', action: 'detail_updated' });
        setTimeout(() => socket.disconnect(), 100);
      });
    } catch {
      // ignore socket errors
    }
  };

  const handleEstadoChange = async (nuevoEstado: ProyectoEstado) => {
    const prev = estado;
    setEstado(nuevoEstado);
    const res = await updateProyectoEstado(proyecto.id, nuevoEstado);
    if (!res.success) {
      setEstado(prev);
      toast.error(res.error || 'Error cambiando el estado');
      return;
    }
    const label = KANBAN_COLUMNS.find((c) => c.id === nuevoEstado)?.label || nuevoEstado;
    toast.success(`Estado actualizado a ${label}`);
    notifyBoard();
    router.refresh();
  };

  const handleToggleArchivar = async () => {
    const res = await toggleArchivarProyecto(proyecto.id, !proyecto.archivado);
    if (!res.success) {
      toast.error(res.error || 'No se pudo actualizar');
      return;
    }
    toast.success(proyecto.archivado ? 'Proyecto restaurado al tablero' : 'Proyecto archivado');
    notifyBoard();
    router.refresh();
  };

  const handleDeleteProject = async () => {
    setDeletingProject(true);
    const res = await deleteProyecto(proyecto.id);
    setDeletingProject(false);
    if (!res.success) {
      toast.error(res.error || 'No se pudo eliminar el proyecto');
      return;
    }
    toast.success('Proyecto eliminado');
    notifyBoard();
    router.push('/dashboard/proyectos');
  };

  // --- Handlers Requerimientos ---
  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemDesc.trim()) return;
    setAddingItem(true);
    const res = await createProyectoItem(proyecto.id, {
      categoria: newItemCat,
      descripcion: newItemDesc.trim(),
      costo: isAdmin ? parseFloat(newItemCosto) || 0 : 0,
      notas: newItemNotas.trim() || null,
    });
    setAddingItem(false);
    if (!res.success) {
      toast.error(res.error || 'Error agregando requerimiento');
      return;
    }
    setNewItemDesc('');
    setNewItemCosto('');
    setNewItemNotas('');
    toast.success('Requerimiento agregado');
    notifyBoard();
    router.refresh();
  };

  const handleToggleItem = async (item: ProyectoItem) => {
    const res = await toggleProyectoItemCompletado(item.id, proyecto.id, !item.completado);
    if (!res.success) {
      toast.error(res.error || 'Error actualizando estado');
      return;
    }
    notifyBoard();
    router.refresh();
  };

  const startEditItem = (item: ProyectoItem) => {
    setEditingItemId(item.id);
    setEditItemCat(item.categoria);
    setEditItemDesc(item.descripcion);
    setEditItemCosto(item.costo !== null ? String(item.costo) : '0');
    setEditItemNotas(item.notas || '');
  };

  const handleSaveEditItem = async (itemId: number) => {
    setSavingItem(true);
    const payload: any = {
      categoria: editItemCat,
      descripcion: editItemDesc.trim(),
      notas: editItemNotas.trim() || null,
    };
    if (isAdmin) {
      payload.costo = parseFloat(editItemCosto) || 0;
    }
    const res = await updateProyectoItem(itemId, proyecto.id, payload);
    setSavingItem(false);
    if (!res.success) {
      toast.error(res.error || 'Error actualizando ítem');
      return;
    }
    setEditingItemId(null);
    toast.success('Ítem actualizado');
    notifyBoard();
    router.refresh();
  };

  const handleDeleteItem = async (itemId: number) => {
    const res = await deleteProyectoItem(itemId, proyecto.id);
    if (!res.success) {
      toast.error(res.error || 'Error eliminando ítem');
      return;
    }
    toast.success('Ítem eliminado');
    notifyBoard();
    router.refresh();
  };

  // --- Handlers Facturas (ADMIN) ---
  const openPagoDialog = (f: ProyectoFactura) => {
    setPagoDialogFactura(f);
    setPagoMontoInput(String(f.total));
    setPagoBancoInput(f.banco_pago === 'EFECTIVO' ? 'EFECTIVO' : 'SANTANDER');
    setPagoFechaInput(new Date().toISOString().substring(0, 10));
    setPagoRegistrarFlujo(
      f.flujo_movimiento_id ? true : f.monto_pagado > 0 ? false : true
    );
    setPagoNotasInput(f.notas || '');
  };

  const handleConfirmPago = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pagoDialogFactura) return;
    const montoNum = parseFloat(pagoMontoInput) || 0;
    setSavingPago(true);
    const res = await registrarPagoFactura(
      pagoDialogFactura.id,
      proyecto.id,
      montoNum,
      pagoNotasInput,
      {
        banco_pago: montoNum > 0 ? pagoBancoInput : null,
        fecha_pago: montoNum > 0 ? pagoFechaInput : null,
        registrar_en_flujo: montoNum > 0 ? pagoRegistrarFlujo : false,
      }
    );
    setSavingPago(false);
    if (!res.success) {
      toast.error(res.error || 'Error registrando pago');
      return;
    }
    setPagoDialogFactura(null);
    toast.success('Pago actualizado correctamente');
    notifyBoard();
    router.refresh();
  };

  const handleDeleteFactura = async (facturaId: number) => {
    const res = await deleteProyectoFactura(facturaId, proyecto.id);
    if (!res.success) {
      toast.error(res.error || 'Error eliminando factura');
      return;
    }
    toast.success('Factura eliminada');
    notifyBoard();
    router.refresh();
  };

  // Cálculos derivados
  const filteredItems = useMemo(() => {
    if (catFilter === 'ALL') return proyecto.items;
    return proyecto.items.filter((i) => i.categoria === catFilter);
  }, [proyecto.items, catFilter]);

  const checklistPct =
    proyecto.items_total > 0
      ? Math.round((proyecto.items_completados / proyecto.items_total) * 100)
      : 0;

  const costosPorCategoria = useMemo(() => {
    if (!isAdmin) return null;
    const map: Record<ItemCategoria, number> = {
      MATERIALES: 0,
      PERSONAL: 0,
      PERMISOS: 0,
      OTROS: 0,
    };
    for (const it of proyecto.items) {
      map[it.categoria] += Number(it.costo || 0);
    }
    return map;
  }, [proyecto.items, isAdmin]);

  const rentabilidad = useMemo(() => {
    if (!isAdmin) return null;
    return calcularRentabilidadProyecto({
      moneda: proyecto.moneda,
      valor_uf: proyecto.valor_uf,
      monto_neto: proyecto.monto_neto,
      costo_total: Number(proyecto.costo_total || 0),
    });
  }, [isAdmin, proyecto]);

  const proyectoNetoClp =
    proyecto.moneda === 'CLP'
      ? proyecto.monto_neto
      : proyecto.valor_uf
      ? Math.round(proyecto.monto_neto * proyecto.valor_uf)
      : 0;

  const proyectoTotalClp =
    proyecto.moneda === 'CLP'
      ? proyecto.total
      : proyecto.valor_uf
      ? Math.round(proyecto.total * proyecto.valor_uf)
      : 0;

  const facturasTotales = useMemo(() => {
    return proyecto.facturas.reduce(
      (acc, f) => ({
        neto: acc.neto + f.monto_neto,
        iva: acc.iva + f.iva_monto,
        total: acc.total + f.total,
        pagado:
          acc.pagado +
          (f.estado_pago === 'PAGADO'
            ? Math.max(f.total, f.monto_pagado)
            : f.monto_pagado),
        pendiente:
          acc.pendiente + (f.estado_pago !== 'PAGADO' ? Math.max(f.total - f.monto_pagado, 0) : 0),
      }),
      { neto: 0, iva: 0, total: 0, pagado: 0, pendiente: 0 }
    );
  }, [proyecto.facturas]);

  const saldoNetoPorFacturar = Math.max(proyectoNetoClp - facturasTotales.neto, 0);
  const faltaPorFacturarTotal = Math.max(proyectoTotalClp - facturasTotales.total, 0);

  return (
    <div className="space-y-6 pb-12">
      {/* Header superior */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <Button variant="ghost" size="sm" asChild className="-ml-2 h-8 px-2 text-zinc-600">
              <Link href="/dashboard/proyectos">
                <ArrowLeft className="w-4 h-4 mr-1" />
                Tablero Kanban
              </Link>
            </Button>
            <span>/</span>
            <span className="font-medium text-zinc-700">Proyecto #{proyecto.id}</span>
            {proyecto.archivado && (
              <span className="px-2 py-0.5 rounded bg-zinc-200 text-zinc-700 text-xs font-medium">
                Archivado
              </span>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">{proyecto.nombre}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select value={estado} onValueChange={(v) => handleEstadoChange(v as ProyectoEstado)}>
            <SelectTrigger className="w-[180px] bg-white font-medium">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KANBAN_COLUMNS.map((col) => (
                <SelectItem key={col.id} value={col.id}>
                  <span className="inline-flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${col.dotColor}`} />
                    {col.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {canEdit && (
            <Button variant="outline" onClick={() => setEditProjectOpen(true)}>
              <Edit className="w-4 h-4 mr-2 text-zinc-500" />
              Editar
            </Button>
          )}

          {canEdit && (
            <Button variant="outline" onClick={handleToggleArchivar}>
              {proyecto.archivado ? (
                <>
                  <ArchiveRestore className="w-4 h-4 mr-2 text-zinc-600" />
                  Restaurar
                </>
              ) : (
                <>
                  <Archive className="w-4 h-4 mr-2 text-zinc-600" />
                  Archivar
                </>
              )}
            </Button>
          )}

          {canDelete && (
            <Button
              variant="outline"
              className="text-zinc-600 border-zinc-200 hover:bg-zinc-100 hover:text-zinc-900"
              onClick={() => setDeleteProjectOpen(true)}
              title="Eliminar proyecto"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Layout 2 columnas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* COLUMNA IZQUIERDA (2/3) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Información general */}
          <Card className="shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Información del Proyecto</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                <div className="flex items-start gap-2.5">
                  <Building2 className="w-4 h-4 text-zinc-400 mt-0.5 shrink-0" />
                  <div>
                    <span className="text-xs text-zinc-500 block">Cliente</span>
                    <span className="font-semibold text-zinc-900">
                      {proyecto.cliente_nombre || 'No especificado'}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <User className="w-4 h-4 text-zinc-400 mt-0.5 shrink-0" />
                  <div>
                    <span className="text-xs text-zinc-500 block">Encargado del proyecto</span>
                    <span className="font-semibold text-zinc-900">
                      {proyecto.encargado_nombre || 'Sin asignar'}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <FileText className="w-4 h-4 text-zinc-400 mt-0.5 shrink-0" />
                  <div>
                    <span className="text-xs text-zinc-500 block">Cotización asociada</span>
                    {proyecto.presupuesto_id ? (
                      <Link
                        href={`/dashboard/presupuestos/${proyecto.presupuesto_id}`}
                        className="font-semibold text-zinc-900 underline underline-offset-2 decoration-zinc-300 hover:decoration-zinc-900 inline-flex items-center gap-1"
                      >
                        Cotización #{proyecto.presupuesto_id}
                        <ExternalLink className="w-3.5 h-3.5 text-zinc-500" />
                      </Link>
                    ) : (
                      <span className="text-zinc-500 font-medium">N/A (Sin cotización)</span>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-zinc-400 mt-0.5 shrink-0" />
                  <div>
                    <span className="text-xs text-zinc-500 block">Dirección</span>
                    <span className="font-medium text-zinc-800">
                      {proyecto.direccion || 'No especificada'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="border border-zinc-200 rounded-lg grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 bg-zinc-50/50 overflow-hidden text-sm">
                <div className="px-3.5 py-2.5">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Solicitud
                  </span>
                  <span className="font-semibold text-zinc-900 block mt-0.5 tabular-nums">
                    {formatDateCL(proyecto.fecha_solicitud)}
                  </span>
                </div>
                <div className="px-3.5 py-2.5">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Inicio trabajo
                  </span>
                  <span className="font-semibold text-zinc-900 block mt-0.5 tabular-nums">
                    {formatDateCL(proyecto.fecha_inicio)}
                  </span>
                </div>
                <div className="px-3.5 py-2.5">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Fin trabajo
                  </span>
                  <span className="font-semibold text-zinc-900 block mt-0.5 tabular-nums">
                    {formatDateCL(proyecto.fecha_fin)}
                  </span>
                </div>
              </div>

              {proyecto.notas && (
                <div className="pt-3 border-t border-zinc-100">
                  <span className="text-xs text-zinc-500 block mb-1">Notas / Observaciones</span>
                  <p className="text-sm text-zinc-700 whitespace-pre-line bg-zinc-50 rounded-lg p-3">
                    {proyecto.notas}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Qué se necesita para el proyecto (Requerimientos + Costos) */}
          <Card className="shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-zinc-500" />
                    Qué se necesita para el proyecto
                  </CardTitle>
                  <CardDescription>
                    {isAdmin
                      ? 'Materiales, personal, permisos y costos asociados (se suman automáticamente al costo del proyecto).'
                      : 'Checklist operativo de materiales, personal y permisos requeridos.'}
                  </CardDescription>
                </div>
                <div className="text-right text-xs font-semibold text-zinc-600 tabular-nums">
                  {proyecto.items_completados} / {proyecto.items_total} listos ({checklistPct}%)
                </div>
              </div>
              {proyecto.items_total > 0 && (
                <div className="h-1.5 w-full bg-zinc-100 rounded-full overflow-hidden mt-2">
                  <div
                    className={`h-full rounded-full transition-all ${
                      checklistPct === 100 ? 'bg-zinc-800' : 'bg-zinc-500'
                    }`}
                    style={{ width: `${checklistPct}%` }}
                  />
                </div>
              )}
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Filtro por categoría */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCatFilter('ALL')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    catFilter === 'ALL'
                      ? 'bg-zinc-900 text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  Todos ({proyecto.items.length})
                </button>
                {CATEGORIAS_ITEMS.map((c) => {
                  const cnt = proyecto.items.filter((i) => i.categoria === c.value).length;
                  return (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setCatFilter(c.value)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                        catFilter === c.value
                          ? 'bg-zinc-900 text-white'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                      }`}
                    >
                      {c.label} ({cnt})
                    </button>
                  );
                })}
              </div>

              {/* Formulario rápido inline */}
              {canEdit && (
                <form
                  onSubmit={handleAddItem}
                  className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-3">
                      <Select
                        value={newItemCat}
                        onValueChange={(v) => setNewItemCat(v as ItemCategoria)}
                      >
                        <SelectTrigger className="bg-white h-9 w-full text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CATEGORIAS_ITEMS.map((c) => (
                            <SelectItem key={c.value} value={c.value} className="text-xs">
                              {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className={isAdmin ? 'sm:col-span-5' : 'sm:col-span-7'}>
                      <Input
                        value={newItemDesc}
                        onChange={(e) => setNewItemDesc(e.target.value)}
                        placeholder="Ej. Pintura esmalte, 2 maestros, permiso administración..."
                        className="bg-white h-9 text-sm"
                      />
                    </div>

                    {isAdmin && (
                      <div className="sm:col-span-2">
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={newItemCosto}
                          onChange={(e) => setNewItemCosto(e.target.value)}
                          placeholder="Costo $"
                          className="bg-white h-9 text-sm"
                        />
                      </div>
                    )}

                    <div className="sm:col-span-2">
                      <Button
                        type="submit"
                        disabled={addingItem || !newItemDesc.trim()}
                        className="w-full h-9 bg-zinc-900 hover:bg-zinc-800 text-white text-xs"
                      >
                        {addingItem ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5 mr-1" /> Agregar
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                  <Input
                    value={newItemNotas}
                    onChange={(e) => setNewItemNotas(e.target.value)}
                    placeholder="Nota opcional (proveedor, cantidad, responsable)..."
                    className="bg-white h-8 text-xs"
                  />
                </form>
              )}

              {/* Lista de ítems */}
              {filteredItems.length === 0 ? (
                <div className="text-center py-8 text-sm text-zinc-400 border border-dashed rounded-lg">
                  No hay requerimientos registrados en esta vista.
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 border rounded-xl overflow-hidden">
                  {filteredItems.map((item) => {
                    const catCfg = CATEGORIAS_ITEMS.find((c) => c.value === item.categoria);
                    const isEditingThis = editingItemId === item.id;

                    if (isEditingThis) {
                      return (
                        <div key={item.id} className="p-3 bg-zinc-50 space-y-2">
                          <div className="grid sm:grid-cols-12 gap-2">
                            <div className="sm:col-span-3">
                              <Select
                                value={editItemCat}
                                onValueChange={(v) => setEditItemCat(v as ItemCategoria)}
                              >
                                <SelectTrigger className="bg-white h-8 text-xs w-full">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {CATEGORIAS_ITEMS.map((c) => (
                                    <SelectItem key={c.value} value={c.value} className="text-xs">
                                      {c.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className={isAdmin ? 'sm:col-span-6' : 'sm:col-span-9'}>
                              <Input
                                value={editItemDesc}
                                onChange={(e) => setEditItemDesc(e.target.value)}
                                className="bg-white h-8 text-sm"
                              />
                            </div>
                            {isAdmin && (
                              <div className="sm:col-span-3">
                                <Input
                                  type="number"
                                  min="0"
                                  step="1"
                                  value={editItemCosto}
                                  onChange={(e) => setEditItemCosto(e.target.value)}
                                  className="bg-white h-8 text-sm"
                                  placeholder="Costo CLP"
                                />
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <Input
                              value={editItemNotas}
                              onChange={(e) => setEditItemNotas(e.target.value)}
                              placeholder="Nota opcional..."
                              className="bg-white h-8 text-xs flex-1"
                            />
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8"
                              onClick={() => setEditingItemId(null)}
                              disabled={savingItem}
                            >
                              <X className="w-4 h-4" />
                            </Button>
                            <Button
                              size="sm"
                              className="h-8 bg-zinc-900 text-white"
                              onClick={() => handleSaveEditItem(item.id)}
                              disabled={savingItem}
                            >
                              {savingItem ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-4 h-4" />
                              )}
                            </Button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={item.id}
                        className={`p-3 flex items-center justify-between gap-3 hover:bg-zinc-50/70 transition-colors ${
                          item.completado ? 'bg-zinc-50/50' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={item.completado}
                            disabled={!canEdit}
                            onChange={() => handleToggleItem(item)}
                            className="mt-1 h-4 w-4 rounded border-zinc-300 accent-zinc-900 cursor-pointer shrink-0 disabled:cursor-not-allowed disabled:opacity-60"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium border bg-zinc-100 text-zinc-700 border-zinc-200">
                                {catCfg?.label || item.categoria}
                              </span>
                              <span
                                className={`text-sm font-medium ${
                                  item.completado ? 'line-through text-zinc-400' : 'text-zinc-900'
                                }`}
                              >
                                {item.descripcion}
                              </span>
                            </div>
                            {item.notas && (
                              <p className="text-xs text-zinc-500 mt-0.5">{item.notas}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isAdmin && (
                            <span className="text-sm font-semibold text-zinc-800 min-w-[85px] text-right tabular-nums">
                              {item.costo && item.costo > 0 ? formatCLP(item.costo) : '—'}
                            </span>
                          )}
                          {canEdit && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-zinc-400 hover:text-zinc-900"
                                onClick={() => startEditItem(item)}
                                title="Editar ítem"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-zinc-400 hover:text-zinc-900"
                                onClick={() => handleDeleteItem(item.id)}
                                title="Eliminar ítem"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Facturación y Cobranza (Solo ADMIN) */}
          {isAdmin && (
            <Card className="shadow-xs">
              <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-zinc-500" />
                    Facturación y Cobranza
                  </CardTitle>
                  <CardDescription>
                    Control de facturas emitidas, abonos parciales (ej. 50%) y pagos recibidos.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingFactura(null);
                    setFacturaModalOpen(true);
                  }}
                  className="bg-zinc-900 hover:bg-zinc-800 text-white shrink-0"
                >
                  <Plus className="w-4 h-4 mr-1.5" />
                  Registrar Factura / Cobro
                </Button>
              </CardHeader>

              <CardContent>
                {proyecto.facturas.length === 0 ? (
                  <div className="text-center py-8 text-sm text-zinc-400 border border-dashed rounded-lg">
                    Aún no hay facturas o cobros registrados para este proyecto.
                  </div>
                ) : (
                  <div className="overflow-x-auto border rounded-xl">
                    <Table>
                      <TableHeader className="bg-zinc-50">
                        <TableRow>
                          <TableHead>Factura</TableHead>
                          <TableHead>Fecha</TableHead>
                          <TableHead className="text-right">Neto</TableHead>
                          <TableHead className="text-right">IVA</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                          <TableHead className="text-right">Pendiente</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {proyecto.facturas.map((f) => {
                          const saldo =
                            f.estado_pago === 'PAGADO'
                              ? 0
                              : Math.max(f.total - f.monto_pagado, 0);
                          const stCfg = ESTADOS_PAGO.find((e) => e.value === f.estado_pago);

                          return (
                            <TableRow key={f.id}>
                              <TableCell>
                                <div className="font-semibold text-zinc-900">
                                  {f.numero_factura || (
                                    <span className="text-zinc-400 italic font-normal">Sin N°</span>
                                  )}
                                </div>
                                {f.descripcion && (
                                  <div className="text-xs text-zinc-500">{f.descripcion}</div>
                                )}
                                {f.notas && (
                                  <div className="text-[11px] text-zinc-500 mt-0.5">{f.notas}</div>
                                )}
                              </TableCell>
                              <TableCell className="text-xs whitespace-nowrap tabular-nums">
                                {formatDateCL(f.fecha_emision)}
                              </TableCell>
                              <TableCell className="text-right text-xs tabular-nums">
                                {formatCLP(f.monto_neto)}
                              </TableCell>
                              <TableCell className="text-right text-xs text-zinc-500 tabular-nums">
                                {formatCLP(f.iva_monto)}
                              </TableCell>
                              <TableCell className="text-right text-xs font-semibold tabular-nums">
                                {formatCLP(f.total)}
                              </TableCell>
                              <TableCell className="text-right text-xs font-semibold text-zinc-900 tabular-nums">
                                {formatCLP(saldo)}
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col items-start gap-1">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${
                                      stCfg?.badgeClass || ''
                                    }`}
                                  >
                                    {stCfg?.label || f.estado_pago}
                                  </span>
                                  {(f.estado_pago === 'PARCIAL' || f.estado_pago === 'PAGADO') &&
                                    f.banco_pago && (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-zinc-200 bg-zinc-50 text-[10px] font-medium text-zinc-700 whitespace-nowrap">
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
                                </div>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="inline-flex items-center gap-1">
                                  {f.estado_pago !== 'PAGADO' && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
                                      onClick={() => openPagoDialog(f)}
                                      title="Registrar pago / abono"
                                    >
                                      <DollarSign className="w-3.5 h-3.5" />
                                    </Button>
                                  )}
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-zinc-500 hover:text-zinc-900"
                                    onClick={() => {
                                      setEditingFactura(f);
                                      setFacturaModalOpen(true);
                                    }}
                                    title="Editar factura"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-zinc-400 hover:text-zinc-900"
                                    onClick={() => handleDeleteFactura(f.id)}
                                    title="Eliminar factura"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}

                        {/* Fila Totales */}
                        <TableRow className="bg-zinc-100/80 font-bold tabular-nums">
                          <TableCell colSpan={2} className="text-xs uppercase text-zinc-600">
                            Totales
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {formatCLP(facturasTotales.neto)}
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {formatCLP(facturasTotales.iva)}
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {formatCLP(facturasTotales.total)}
                          </TableCell>
                          <TableCell className="text-right text-xs text-zinc-900">
                            {formatCLP(facturasTotales.pendiente)}
                          </TableCell>
                          <TableCell colSpan={2}></TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* COLUMNA DERECHA (1/3) */}
        <div className="space-y-6">
          {/* Resumen Económico */}
          <Card className="shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Resumen Económico</CardTitle>
                <span className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-700 text-xs font-bold">
                  {proyecto.moneda}
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-zinc-500">Monto Neto</span>
                <span className="font-semibold text-zinc-900 tabular-nums">
                  {formatMonedaProyecto(proyecto.monto_neto, proyecto.moneda)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">
                  {proyecto.aplica_iva ? `IVA (${proyecto.iva_porcentaje}%)` : 'IVA (Exento)'}
                </span>
                <span className="font-medium text-zinc-700 tabular-nums">
                  {formatMonedaProyecto(proyecto.iva_monto, proyecto.moneda)}
                </span>
              </div>
              <div className="flex justify-between pt-2.5 border-t border-zinc-200 text-base">
                <span className="font-semibold text-zinc-900">Total Proyecto</span>
                <span className="font-bold text-zinc-900 tabular-nums">
                  {formatMonedaProyecto(proyecto.total, proyecto.moneda)}
                </span>
              </div>

              {proyecto.moneda === 'UF' && (
                <div className="pt-2 border-t border-dashed border-zinc-200 text-xs text-zinc-600 space-y-1 tabular-nums">
                  {proyecto.valor_uf ? (
                    <>
                      <div className="flex justify-between">
                        <span>Valor UF ref.:</span>
                        <span className="font-semibold">{formatCLP(proyecto.valor_uf)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Neto aprox. CLP:</span>
                        <span className="font-semibold">{formatCLP(proyectoNetoClp)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Total aprox. CLP:</span>
                        <span className="font-semibold">{formatCLP(proyectoTotalClp)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-start gap-1.5 text-zinc-700 bg-zinc-50 p-2.5 rounded-md border border-zinc-200">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-500" />
                      <span>
                        Edita el proyecto para ingresar un <strong>Valor UF</strong> si deseas ver la equivalencia y rentabilidad en CLP.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Costos y Rentabilidad (Solo ADMIN) */}
          {isAdmin && rentabilidad && costosPorCategoria && (
            <Card className="shadow-xs border-zinc-200">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-zinc-500" />
                  Costos y Ganancia
                </CardTitle>
                <CardDescription>
                  Cálculo sobre Ingreso Neto (sin IVA) menos costos de requerimientos.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="space-y-1.5 text-xs bg-zinc-50 border border-zinc-200/70 rounded-lg p-3 tabular-nums">
                  {CATEGORIAS_ITEMS.map((c) => (
                    <div key={c.value} className="flex justify-between text-zinc-600">
                      <span>{c.label}</span>
                      <span className="font-medium text-zinc-800">
                        {formatCLP(costosPorCategoria[c.value])}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-2 mt-1 border-t border-zinc-200 font-semibold text-zinc-900 text-sm">
                    <span>Cuánto cuesta (Costo Total)</span>
                    <span>{formatCLP(rentabilidad.costoTotalClp)}</span>
                  </div>
                </div>

                {rentabilidad.requiereValorUf ? (
                  <div className="text-xs text-zinc-700 bg-zinc-50 p-2.5 rounded-lg border border-zinc-200">
                    Ingresa el <strong>Valor UF</strong> en Editar proyecto para calcular la ganancia en CLP.
                  </div>
                ) : (
                  <div className="space-y-2 pt-1 tabular-nums">
                    <div className="flex justify-between text-xs text-zinc-500">
                      <span>Ingreso Neto (CLP)</span>
                      <span className="font-semibold text-zinc-800">
                        {formatCLP(rentabilidad.ingresoNetoClp)}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-zinc-500">
                      <span>(-) Costo del proyecto</span>
                      <span className="font-semibold text-zinc-700">
                        -{formatCLP(rentabilidad.costoTotalClp)}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-zinc-200 bg-zinc-50 flex items-center justify-between">
                      <div>
                        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 block">
                          Ganancia Neta
                        </span>
                        <span className="text-xs text-zinc-500">
                          Margen: {rentabilidad.margenPorcentaje}%
                        </span>
                      </div>
                      <span className="text-xl font-semibold tracking-tight text-zinc-900">
                        {formatCLP(rentabilidad.gananciaClp)}
                      </span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Resumen de Cobranza del Proyecto (Solo ADMIN) */}
          {isAdmin && (
            <Card className="shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Estado de Cobranza</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-sm tabular-nums">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Facturado</span>
                  <span className="font-semibold text-zinc-900">
                    {formatCLP(facturasTotales.total)}
                  </span>
                </div>
                {proyectoTotalClp > 0 && (
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-500">Por facturar vs proyecto</span>
                    <span className="font-medium text-zinc-700">
                      {formatCLP(faltaPorFacturarTotal)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-zinc-500">Cobrado / Pagado</span>
                  <span className="font-semibold text-zinc-800">
                    {formatCLP(facturasTotales.pagado)}
                  </span>
                </div>
                <div className="mt-2 p-3 rounded-lg border border-zinc-200 bg-zinc-50 flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Pendiente por pago
                  </span>
                  <span className="text-lg font-semibold text-zinc-900">
                    {formatCLP(facturasTotales.pendiente)}
                  </span>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Modal Editar Proyecto */}
      <ProyectoFormModal
        open={editProjectOpen}
        onOpenChange={setEditProjectOpen}
        proyecto={proyecto}
        clientes={clientes}
        usuarios={usuarios}
        presupuestos={presupuestos}
        onSaved={() => {
          notifyBoard();
          router.refresh();
        }}
      />

      {/* Modal Factura (Solo ADMIN) */}
      {isAdmin && (
        <ProyectoFacturaModal
          open={facturaModalOpen}
          onOpenChange={setFacturaModalOpen}
          proyectoId={proyecto.id}
          proyectoNetoClp={proyectoNetoClp}
          saldoNetoPorFacturar={saldoNetoPorFacturar}
          factura={editingFactura}
          onSaved={() => {
            notifyBoard();
            router.refresh();
          }}
        />
      )}

      {/* Modal Registrar Pago / Abono rápido (Solo ADMIN) */}
      {isAdmin && (
        <Dialog
          open={Boolean(pagoDialogFactura)}
          onOpenChange={(o) => !o && !savingPago && setPagoDialogFactura(null)}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Registrar Pago / Abono</DialogTitle>
              <DialogDescription>
                Factura {pagoDialogFactura?.numero_factura || 'Sin N°'} — Total:{' '}
                <strong>{formatCLP(pagoDialogFactura?.total)}</strong>
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleConfirmPago} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-zinc-700">
                    Monto total pagado (CLP)
                  </label>
                  <div className="flex items-center gap-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        pagoDialogFactura &&
                        setPagoMontoInput(String(Math.round(pagoDialogFactura.total * 0.5)))
                      }
                      className="text-zinc-600 font-semibold hover:text-zinc-900 hover:underline"
                    >
                      50%
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        pagoDialogFactura && setPagoMontoInput(String(pagoDialogFactura.total))
                      }
                      className="text-zinc-700 font-semibold hover:underline inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Completar 100%
                    </button>
                  </div>
                </div>
                <Input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={pagoMontoInput}
                  onChange={(e) => setPagoMontoInput(e.target.value)}
                />
              </div>

              {(parseFloat(pagoMontoInput) || 0) > 0 && (
                <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-zinc-700 block">
                      ¿Dónde ingresó el pago? <span className="text-rose-500">*</span>
                    </label>
                    <BancoSelector value={pagoBancoInput} onChange={setPagoBancoInput} />
                  </div>

                  <button
                    type="button"
                    onClick={() => setPagoRegistrarFlujo((prev) => !prev)}
                    className="w-full flex items-center gap-2.5 p-2 rounded-md border border-zinc-200 bg-white text-left"
                  >
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        pagoRegistrarFlujo
                          ? 'bg-zinc-900 border-zinc-900 text-white'
                          : 'bg-white border-zinc-300'
                      }`}
                    >
                      {pagoRegistrarFlujo && <Check className="w-3 h-3" />}
                    </span>
                    <span className="text-xs font-medium text-zinc-800">
                      Sumar ingreso en Flujo de Caja
                    </span>
                  </button>

                  {pagoRegistrarFlujo && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-zinc-600">
                        Fecha del ingreso en Flujo de Caja
                      </label>
                      <DatePickerField
                        value={pagoFechaInput}
                        onChange={setPagoFechaInput}
                        placeholder="Fecha de pago"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Nota de pago</label>
                <Input
                  value={pagoNotasInput}
                  onChange={(e) => setPagoNotasInput(e.target.value)}
                  placeholder="Ej. Transferencia recibida el 20/12"
                />
              </div>

              <DialogFooter className="flex flex-row justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPagoDialogFactura(null)}
                  disabled={savingPago}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={savingPago}
                  className="bg-zinc-900 hover:bg-zinc-800 text-white"
                >
                  {savingPago && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Guardar Pago
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Modal Confirmar Eliminación Proyecto */}
      {canDelete && (
        <Dialog
          open={deleteProjectOpen}
          onOpenChange={(o) => !o && !deletingProject && setDeleteProjectOpen(false)}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Eliminar Proyecto</DialogTitle>
              <DialogDescription>
                ¿Estás seguro de eliminar <strong>{proyecto.nombre}</strong>? También se eliminarán sus requerimientos y facturas asociadas. Esta acción no se puede deshacer.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex flex-row justify-end gap-2 mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteProjectOpen(false)}
                disabled={deletingProject}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleDeleteProject}
                disabled={deletingProject}
              >
                {deletingProject && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Eliminar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
