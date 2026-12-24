'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { getOrCreateCurrentWeekNomina } from '@/actions/nominas';
import { CalendarDays, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export function QuickWeekButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    const res = await getOrCreateCurrentWeekNomina();
    if (res.success && res.nominaId) {
      if (res.created) {
        toast.success('Semana actual generada');
      }
      router.push(`/dashboard/nominas/${res.nominaId}`);
    } else {
      toast.error(res.error || 'No se pudo abrir la semana actual');
    }
    setLoading(false);
  };

  return (
    <Button
      type="button"
      onClick={handleClick}
      disabled={loading}
      className="bg-zinc-900 hover:bg-zinc-800 text-white h-9 px-3.5 text-sm font-medium"
    >
      {loading ? (
        <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
      ) : (
        <CalendarDays className="w-4 h-4 mr-1.5" />
      )}
      Semana Actual
    </Button>
  );
}
