'use client';

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
} from '@/components/ui/chart';

const chartConfig = {
  ingresos: {
    label: 'Ingresos',
    color: '#10b981',
  },
  egresos: {
    label: 'Egresos',
    color: '#f43f5e',
  },
};

export function FlujoChart({
  data,
}: {
  data: { month: string; ingresos: number; egresos: number }[];
}) {
  const chartData =
    data.length > 0 ? data : [{ month: 'Sin datos', ingresos: 0, egresos: 0 }];

  return (
    <ChartContainer config={chartConfig} className="h-[320px] w-full">
      <BarChart accessibilityLayer data={chartData}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="month"
          tickLine={false}
          tickMargin={10}
          axisLine={false}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={68}
          tickFormatter={(v) =>
            new Intl.NumberFormat('es-CL', {
              notation: 'compact',
              maximumFractionDigits: 1,
            }).format(Number(v || 0))
          }
        />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="ingresos" fill="var(--color-ingresos)" radius={4} />
        <Bar dataKey="egresos" fill="var(--color-egresos)" radius={4} />
      </BarChart>
    </ChartContainer>
  );
}
