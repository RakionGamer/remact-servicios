'use client';

import { useState, useMemo } from 'react';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { deleteProveedor, ProveedorRecord } from '@/actions/proveedores';
import { ProveedorFormModal } from './ProveedorFormModal';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Loader2,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

interface ProveedoresTableProps {
  initialProveedores: ProveedorRecord[];
  searchElement?: React.ReactNode;
  headerAction?: React.ReactNode;
  canEdit: boolean;
  canDelete: boolean;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ProveedoresTable({
  initialProveedores,
  searchElement,
  headerAction,
  canEdit,
  canDelete,
}: ProveedoresTableProps) {
  const router = useRouter();
  const [deletedIds, setDeletedIds] = useState<number[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | 'all'>(10);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const proveedores = useMemo(
    () => initialProveedores.filter((item) => !deletedIds.includes(item.id)),
    [initialProveedores, deletedIds]
  );

  const totalItems = proveedores.length;
  const isAll = pageSize === 'all';
  const totalPages = isAll ? 1 : Math.max(1, Math.ceil(totalItems / (pageSize as number)));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = isAll ? 0 : (safePage - 1) * (pageSize as number);
  const endIndex = isAll ? totalItems : startIndex + (pageSize as number);
  const currentProveedores = proveedores.slice(startIndex, endIndex);

  const handlePageSizeChange = (val: string) => {
    setPageSize(val === 'all' ? 'all' : Number(val));
    setCurrentPage(1);
  };

  const handleCopyCuenta = async (id: number, cuenta: string) => {
    const ok = await copyTextToClipboard(cuenta);
    if (ok) {
      setCopiedId(id);
      toast.success('Cuenta a pagar copiada al portapapeles');
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } else {
      toast.error('No se pudo copiar la cuenta');
    }
  };

  const handleConfirmDelete = async () => {
    if (deleteId === null) return;
    setIsDeleting(true);
    const res = await deleteProveedor(deleteId);
    if (res.success) {
      toast.success('Proveedor eliminado correctamente');
      setDeletedIds((prev) => [...prev, deleteId]);
      setDeleteId(null);
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo eliminar el proveedor');
    }
    setIsDeleting(false);
  };

  return (
    <TooltipProvider delayDuration={0}>
      <div className="space-y-4">
        {/* Encabezado estilo Presupuestos */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
          <div className="flex items-center gap-4 justify-between w-full sm:w-auto sm:justify-start">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Proveedores</h1>
              <p className="text-sm text-zinc-500 hidden sm:block">
                Directorio de proveedores, datos de contacto y cuentas de pago.
              </p>
            </div>
            <div className="flex sm:hidden items-center space-x-2 text-sm text-muted-foreground">
              <Select value={pageSize.toString()} onValueChange={handlePageSizeChange}>
                <SelectTrigger className="h-8 w-[70px]">
                  <SelectValue placeholder={pageSize.toString()} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5</SelectItem>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="20">20</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="all">Todos</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap w-full sm:w-auto justify-end">
            {headerAction}
          </div>
        </div>

        {/* Barra de búsqueda + selector de cantidad */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1">
          <div className="w-full sm:w-auto">{searchElement}</div>

          <div className="hidden sm:flex items-center gap-4 sm:gap-6 w-full sm:w-auto">
            <div className="flex items-center space-x-2 text-sm text-muted-foreground">
              <span className="hidden sm:inline">Mostrar</span>
              <Select value={pageSize.toString()} onValueChange={handlePageSizeChange}>
                <SelectTrigger className="h-8">
                  <SelectValue placeholder={pageSize.toString()} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5</SelectItem>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="20">20</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="all">Todos</SelectItem>
                </SelectContent>
              </Select>
              <span className="hidden sm:inline">registros</span>
            </div>
          </div>
        </div>

        {/* Vista Móvil (Tarjetas estilo Presupuestos) */}
        <div className="md:hidden space-y-4">
          {currentProveedores.length > 0 ? (
            currentProveedores.map((p) => (
              <div
                key={p.id}
                className="bg-white rounded-xl border border-zinc-200 shadow-sm p-5 space-y-4"
              >
                <div className="flex justify-between items-start gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs text-zinc-500 font-medium">#{p.id}</div>
                    <div className="font-bold text-base text-zinc-900 leading-tight">
                      {p.nombre}
                    </div>
                    {p.rut && (
                      <div className="text-xs font-medium text-zinc-500 tabular-nums">
                        RUT: {p.rut}
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-zinc-100 text-zinc-700 border border-zinc-200 tabular-nums">
                      <Package className="w-3 h-3" />
                      {p.insumos_count} {p.insumos_count === 1 ? 'insumo' : 'insumos'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 text-sm">
                  <div>
                    <span className="text-zinc-500 text-xs block mb-0.5">Dirección</span>
                    <span className="flex items-start gap-1.5 font-medium text-zinc-800 text-xs">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-400" />
                      <span>{p.direccion}</span>
                    </span>
                  </div>

                  {(p.telefono || p.correo) && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <span className="text-zinc-500 text-xs block mb-0.5">Teléfono</span>
                        <span className="flex items-center gap-1 font-medium text-zinc-800 text-xs tabular-nums">
                          <Phone className="w-3 h-3 shrink-0 text-zinc-400" />
                          <span className="truncate">{p.telefono || '—'}</span>
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 text-xs block mb-0.5">Correo</span>
                        <span className="flex items-center gap-1 font-medium text-zinc-800 text-xs">
                          <Mail className="w-3 h-3 shrink-0 text-zinc-400" />
                          <span className="truncate">{p.correo || '—'}</span>
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Cuenta a pagar con botón copiar */}
                {p.cuenta_pagar ? (
                  <div className="rounded-lg bg-zinc-50 border border-zinc-200/80 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600">
                        <CreditCard className="w-3.5 h-3.5 text-zinc-400" />
                        Cuenta a pagar
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopyCuenta(p.id, p.cuenta_pagar!)}
                        className="h-7 px-2.5 text-xs bg-white hover:bg-zinc-100 gap-1.5"
                      >
                        {copiedId === p.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-700 font-medium">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-zinc-600" />
                            <span>Copiar</span>
                          </>
                        )}
                      </Button>
                    </div>
                    <p className="text-xs text-zinc-800 whitespace-pre-line break-words leading-relaxed">
                      {p.cuenta_pagar}
                    </p>
                  </div>
                ) : (
                  <div className="text-xs text-zinc-400 italic">Sin cuenta a pagar registrada</div>
                )}

                {(canEdit || canDelete) && (
                  <div className="pt-3 border-t border-zinc-100 flex justify-end items-center">
                    <div className="flex items-center gap-1 bg-zinc-50 rounded-lg p-1 border border-zinc-100">
                      {canEdit && (
                        <ProveedorFormModal
                          proveedor={p}
                          trigger={
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Editar proveedor"
                              className="h-8 w-8 p-0 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/60"
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                          }
                        />
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteId(p.id)}
                          title="Eliminar proveedor"
                          className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))
          ) : (
            <div className="bg-white rounded-xl border p-8 text-center text-muted-foreground shadow-sm">
              No hay proveedores registrados.
            </div>
          )}
        </div>

        {/* Vista Desktop (Tabla estilo Presupuestos) */}
        <div className="hidden md:block bg-white rounded-md border shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[64px]">N°</TableHead>
                <TableHead>Proveedor</TableHead>
                <TableHead>Contacto</TableHead>
                <TableHead>Cuenta a pagar</TableHead>
                <TableHead className="text-center">Insumos</TableHead>
                {(canEdit || canDelete) && <TableHead className="text-right">Acciones</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {currentProveedores.length > 0 ? (
                currentProveedores.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium text-muted-foreground tabular-nums align-top">
                      #{p.id}
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-col max-w-[290px]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-zinc-900">{p.nombre}</span>
                          {p.rut && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 text-zinc-600 border border-zinc-200 tabular-nums">
                              {p.rut}
                            </span>
                          )}
                        </div>
                        <span
                          className="inline-flex items-start gap-1 text-xs text-zinc-500 mt-1"
                          title={p.direccion}
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-400" />
                          <span className="line-clamp-2">{p.direccion}</span>
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-col gap-1 text-xs">
                        {p.telefono ? (
                          <span className="inline-flex items-center gap-1.5 text-zinc-700 font-medium tabular-nums">
                            <Phone className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            <span>{p.telefono}</span>
                          </span>
                        ) : null}
                        {p.correo ? (
                          <span className="inline-flex items-center gap-1.5 text-zinc-600">
                            <Mail className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            <span className="truncate max-w-[200px]" title={p.correo}>
                              {p.correo}
                            </span>
                          </span>
                        ) : null}
                        {!p.telefono && !p.correo && (
                          <span className="text-zinc-400 italic">Sin contacto</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      {p.cuenta_pagar ? (
                        <div className="group flex items-start justify-between gap-2 max-w-[300px] rounded-md bg-zinc-50/90 border border-zinc-200/80 px-2.5 py-2">
                          <span
                            className="text-xs text-zinc-700 whitespace-pre-line line-clamp-3 leading-relaxed"
                            title={p.cuenta_pagar}
                          >
                            {p.cuenta_pagar}
                          </span>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleCopyCuenta(p.id, p.cuenta_pagar!)}
                                className="h-7 w-7 p-0 shrink-0 text-zinc-500 hover:text-zinc-900 hover:bg-white border border-transparent hover:border-zinc-200"
                                aria-label="Copiar cuenta a pagar"
                              >
                                {copiedId === p.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>{copiedId === p.id ? 'Copiado' : 'Copiar cuenta a pagar'}</p>
                            </TooltipContent>
                          </Tooltip>
                        </div>
                      ) : (
                        <span className="text-zinc-400 italic text-xs">No registrada</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center align-top">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border tabular-nums ${
                          p.insumos_count > 0
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                        }`}
                      >
                        {p.insumos_count}
                      </span>
                    </TableCell>
                    {(canEdit || canDelete) && (
                      <TableCell className="text-right align-top">
                        <div className="flex justify-end items-center gap-1">
                          {canEdit && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span>
                                  <ProveedorFormModal proveedor={p} />
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>Editar proveedor</p>
                              </TooltipContent>
                            </Tooltip>
                          )}
                          {canDelete && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setDeleteId(p.id)}
                                  className="px-2 text-red-500 hover:text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>Eliminar proveedor</p>
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={canEdit || canDelete ? 6 : 5}
                    className="h-24 text-center text-muted-foreground"
                  >
                    No hay proveedores registrados.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* Paginación estilo Presupuestos */}
        <div className="flex items-center justify-between px-2">
          <div className="text-xs text-muted-foreground">
            {totalItems} {totalItems === 1 ? 'proveedor' : 'proveedores'}
          </div>
          <div className="flex items-center space-x-4">
            <div className="flex items-center justify-center text-sm font-medium">
              Página {safePage} de {totalPages}
            </div>
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                className="h-8 w-8 p-0"
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={safePage <= 1}
              >
                <span className="sr-only">Anterior</span>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                className="h-8 w-8 p-0"
                onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                disabled={safePage >= totalPages || isAll}
              >
                <span className="sr-only">Siguiente</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        <Dialog
          open={deleteId !== null}
          onOpenChange={(open) => !open && !isDeleting && setDeleteId(null)}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Eliminar proveedor</DialogTitle>
              <DialogDescription>
                ¿Estás seguro de que deseas eliminar este proveedor? Los insumos ya registrados
                conservarán el nombre histórico del proveedor.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex flex-row justify-end gap-3 sm:gap-2 mt-4 sm:mt-0 w-full">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteId(null)}
                disabled={isDeleting}
                className="flex-1 sm:flex-none h-11 sm:h-10"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex-1 sm:flex-none h-11 sm:h-10"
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
    </TooltipProvider>
  );
}
