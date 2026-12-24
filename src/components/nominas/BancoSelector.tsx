'use client';

import { Banknote } from 'lucide-react';

interface BancoSelectorProps {
  value: string;
  onChange: (banco: string) => void;
}

const BANCOS = [
  {
    id: 'SANTANDER',
    label: 'Santander',
    icon: <img src="/santander.svg" alt="Santander" className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'EFECTIVO',
    label: 'Efectivo',
    icon: <Banknote className="w-4 h-4 text-emerald-500 shrink-0" />,
  },
] as const;

export function BancoSelector({ value, onChange }: BancoSelectorProps) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {BANCOS.map((b) => {
        const active = value === b.id;
        return (
          <button
            key={b.id}
            type="button"
            onClick={() => onChange(b.id)}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-md text-xs font-medium border transition-colors ${
              active
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
            }`}
          >
            {b.icon}
            <span>{b.label}</span>
          </button>
        );
      })}
    </div>
  );
}
