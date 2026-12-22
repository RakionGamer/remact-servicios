'use client';

import { useState } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface DatePickerFieldProps {
  value: string; // 'yyyy-MM-dd' o ''
  onChange: (isoDate: string) => void;
  placeholder?: string;
  allowClear?: boolean;
}

function parseIsoToLocalDate(iso: string): Date | undefined {
  if (!iso) return undefined;
  const parts = iso.split('-');
  if (parts.length !== 3) return undefined;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!y || !m || !d) return undefined;
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function DatePickerField({
  value,
  onChange,
  placeholder = 'Elegir fecha',
  allowClear = true,
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false);
  const selectedDate = parseIsoToLocalDate(value);

  return (
    <div className="flex items-center gap-1 w-full min-w-0">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className={cn(
              'flex-1 min-w-0 justify-start text-left font-normal bg-white h-9 px-3',
              !selectedDate && 'text-muted-foreground'
            )}
          >
            <CalendarIcon className="mr-2 h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <span className="truncate text-sm">
              {selectedDate ? format(selectedDate, 'PP', { locale: es }) : placeholder}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={selectedDate}
            defaultMonth={selectedDate}
            onSelect={(d) => {
              onChange(d ? format(d, 'yyyy-MM-dd') : '');
              setOpen(false);
            }}
            locale={es}
          />
        </PopoverContent>
      </Popover>

      {allowClear && value && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-8 text-zinc-400 hover:text-zinc-900 shrink-0"
          onClick={() => onChange('')}
          title="Limpiar fecha"
        >
          <X className="w-3.5 h-3.5" />
        </Button>
      )}
    </div>
  );
}
