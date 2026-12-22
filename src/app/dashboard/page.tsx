import Link from 'next/link';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Briefcase,
  DollarSign,
  FileText,
  Landmark,
  ListTodo,
  Users,
  Wallet,
} from 'lucide-react';
import { getDashboardStats } from '@/actions/dashboard';
import { getCurrentUserAuth } from '@/actions/auth';
import { OverviewChart } from '@/components/dashboard/OverviewChart';
import { FlujoChart } from '@/components/dashboard/FlujoChart';
import { formatCLP, formatDateCL } from '@/types/proyectos';

export const dynamic = 'force-dynamic';

export default async function DashboardInicio() {
  const auth = await getCurrentUserAuth();
  const isAdmin = Boolean(auth?.isAdmin || auth?.permisos.inicio.ver_finanzas);

  const result = await getDashboardStats(isAdmin);

  const stats =
    result.success && result.data
      ? result.data
      : {
          ingresos: 0,
          clientes: 0,
          servicios: 0,
          presupuestos: 0,
          chartData: [] as any[],
          tareasPendientes: 0,
          tareasAtrasadas: 0,
          proximasTareas: [] as any[],
          flujo: {
            saldoTotal: 0,
            saldoSantander: 0,
            saldoEfectivo: 0,
            ingresosMes: 0,
            egresosMes: 0,
            flujoChartData: [] as any[],
            ultimosMovimientos: [] as any[],
          },
        };

  const overviewChartData =
    stats.chartData.length > 0
      ? stats.chartData
      : [{ month: 'Sin datos', presupuestos: 0, ingresos: 0 }];

  const flujoMesNeto = stats.flujo.ingresosMes - stats.flujo.egresosMes;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900">Inicio</h1>
          <p className="text-sm text-zinc-500">
            Resumen general de saldos, operación comercial y tareas pendientes.
          </p>
        </div>
      </div>

      {/* Sección 1: Saldos y Flujo de Caja (Solo ADMIN) */}
      {isAdmin && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
              Saldos y Flujo de Caja
            </h2>
            <Link
              href="/dashboard/flujo"
              className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-700 hover:text-zinc-900 hover:underline"
            >
              Ver Flujo de Caja
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card className="border-zinc-900/15 bg-zinc-900 text-white">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-zinc-200">
                  Saldo Total
                </CardTitle>
                <Wallet className="h-4 w-4 text-zinc-300" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">
                  {formatCLP(stats.flujo.saldoTotal)}
                </div>
                <p className="text-xs text-zinc-400">
                  Santander + Efectivo acumulado
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Saldo Santander</CardTitle>
                <img src="/santander.svg" alt="Santander" className="h-5 w-5" />
              </CardHeader>
              <CardContent>
                <div
                  className={`text-2xl font-bold tabular-nums ${
                    stats.flujo.saldoSantander < 0 ? 'text-rose-600' : 'text-zinc-900'
                  }`}
                >
                  {formatCLP(stats.flujo.saldoSantander)}
                </div>
                <p className="text-xs text-muted-foreground">Cuenta bancaria</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Saldo Efectivo</CardTitle>
                <Banknote className="h-5 w-5 text-emerald-600" />
              </CardHeader>
              <CardContent>
                <div
                  className={`text-2xl font-bold tabular-nums ${
                    stats.flujo.saldoEfectivo < 0 ? 'text-rose-600' : 'text-zinc-900'
                  }`}
                >
                  {formatCLP(stats.flujo.saldoEfectivo)}
                </div>
                <p className="text-xs text-muted-foreground">Caja física</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Flujo del Mes</CardTitle>
                {flujoMesNeto >= 0 ? (
                  <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                ) : (
                  <ArrowDownLeft className="h-4 w-4 text-rose-600" />
                )}
              </CardHeader>
              <CardContent>
                <div
                  className={`text-2xl font-bold tabular-nums ${
                    flujoMesNeto >= 0 ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {formatCLP(flujoMesNeto)}
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  +{formatCLP(stats.flujo.ingresosMes)} / -{formatCLP(stats.flujo.egresosMes)}
                </p>
              </CardContent>
            </Card>
          </div>
        </section>
      )}

      {/* Sección 2: Resumen Comercial y Operativo */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
          Resumen Operativo
        </h2>
        <div
          className={`grid gap-4 md:grid-cols-2 ${
            isAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          }`}
        >
          {isAdmin && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  Presupuestado Histórico
                </CardTitle>
                <DollarSign className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">
                  {formatCLP(stats.ingresos)}
                </div>
                <p className="text-xs text-muted-foreground">
                  Total en presupuestos emitidos
                </p>
              </CardContent>
            </Card>
          )}

          {isAdmin && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Clientes Registrados</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.clientes}</div>
                <p className="text-xs text-muted-foreground">En base de datos</p>
              </CardContent>
            </Card>
          )}

          {!isAdmin && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Servicios en Catálogo</CardTitle>
                <Briefcase className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.servicios}</div>
                <p className="text-xs text-muted-foreground">Opciones configuradas</p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Presupuestos Emitidos</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.presupuestos}</div>
              <p className="text-xs text-muted-foreground">
                {stats.servicios} servicios en catálogo
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Tareas Pendientes</CardTitle>
              <ListTodo className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.tareasPendientes}</div>
              <p className="text-xs text-muted-foreground">
                {stats.tareasAtrasadas > 0 ? (
                  <span className="text-rose-600 font-semibold">
                    {stats.tareasAtrasadas} atrasada(s)
                  </span>
                ) : (
                  'Al día sin atrasos'
                )}
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Sección 3: Gráficas */}
      <section
        className={`grid gap-4 ${isAdmin ? 'lg:grid-cols-2' : 'grid-cols-1'}`}
      >
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle>Flujo de Caja (Últimos 6 meses)</CardTitle>
              <CardDescription>
                Comparativa mensual de ingresos vs egresos registrados.
              </CardDescription>
            </CardHeader>
            <CardContent className="pl-2">
              <FlujoChart data={stats.flujo.flujoChartData} />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>
              {isAdmin
                ? 'Rendimiento de Presupuestos'
                : 'Evolución de Presupuestos'}
            </CardTitle>
            <CardDescription>
              {isAdmin
                ? 'Comparativa de presupuestos emitidos vs monto presupuestado (últimos 6 meses).'
                : 'Presupuestos emitidos en los últimos 6 meses.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="pl-2">
            <OverviewChart data={overviewChartData} hideIngresos={!isAdmin} />
          </CardContent>
        </Card>
      </section>

      {/* Sección 4: Últimos Movimientos y Próximas Tareas */}
      <section
        className={`grid gap-4 ${isAdmin ? 'lg:grid-cols-2' : 'grid-cols-1'}`}
      >
        {isAdmin && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-base">Últimos Movimientos</CardTitle>
                <CardDescription>Movimientos recientes en Flujo de Caja</CardDescription>
              </div>
              <Link
                href="/dashboard/flujo"
                className="text-xs font-semibold text-zinc-700 hover:text-zinc-900 hover:underline"
              >
                Ver todos
              </Link>
            </CardHeader>
            <CardContent>
              {stats.flujo.ultimosMovimientos.length === 0 ? (
                <p className="text-sm text-zinc-500 py-6 text-center">
                  No hay movimientos registrados aún.
                </p>
              ) : (
                <div className="divide-y divide-zinc-100">
                  {stats.flujo.ultimosMovimientos.map((m) => (
                    <div
                      key={m.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-900 truncate">
                          {m.detalle}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {m.banco} · {formatDateCL(m.fecha)}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-semibold tabular-nums shrink-0 ${
                          m.movimiento === 'INGRESO'
                            ? 'text-emerald-700'
                            : 'text-rose-600'
                        }`}
                      >
                        {m.movimiento === 'INGRESO' ? '+' : '-'}
                        {formatCLP(m.monto)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Próximas Tareas</CardTitle>
              <CardDescription>Pendientes y en curso por realizar</CardDescription>
            </div>
            <Link
              href="/dashboard/tareas"
              className="text-xs font-semibold text-zinc-700 hover:text-zinc-900 hover:underline"
            >
              Ver todas
            </Link>
          </CardHeader>
          <CardContent>
            {stats.proximasTareas.length === 0 ? (
              <p className="text-sm text-zinc-500 py-6 text-center">
                No hay tareas pendientes.
              </p>
            ) : (
              <div className="divide-y divide-zinc-100">
                {stats.proximasTareas.map((t) => (
                  <div
                    key={t.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-900 truncate">
                        {t.titulo}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {t.asignado_nombre || 'Sin asignar'} ·{' '}
                        {t.fecha_realizacion
                          ? `Para ${formatDateCL(t.fecha_realizacion)}`
                          : `Creada ${formatDateCL(t.fecha)}`}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${
                        t.status === 'EN_CURSO'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-zinc-100 text-zinc-700 border-zinc-200'
                      }`}
                    >
                      {t.status === 'EN_CURSO' ? 'En curso' : 'Pendiente'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
