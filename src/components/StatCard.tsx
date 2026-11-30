import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string;
  subtext?: string;
  icon: LucideIcon;
  tone?: 'neutral' | 'blue' | 'green' | 'orange';
}

export function StatCard({ label, value, subtext, icon: Icon, tone = 'neutral' }: StatCardProps) {
  const toneClasses: Record<string, { iconBg: string; iconColor: string; valueColor: string }> = {
    neutral: {
      iconBg: 'bg-slate-100',
      iconColor: 'text-slate-700',
      valueColor: 'text-slate-900',
    },
    blue: {
      iconBg: 'bg-blue-50',
      iconColor: 'text-blue-700',
      valueColor: 'text-slate-900',
    },
    green: {
      iconBg: 'bg-emerald-50',
      iconColor: 'text-emerald-700',
      valueColor: 'text-emerald-700',
    },
    orange: {
      iconBg: 'bg-amber-50',
      iconColor: 'text-amber-700',
      valueColor: 'text-amber-700',
    },
  };

  const styles = toneClasses[tone];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium text-slate-600 truncate">{label}</div>
          <div className={`mt-2 font-mono-num text-2xl font-bold tracking-tight ${styles.valueColor}`}>
            {value}
          </div>
          {subtext && <div className="mt-1 text-xs text-slate-500">{subtext}</div>}
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${styles.iconBg}`}>
          <Icon className={`h-5 w-5 ${styles.iconColor}`} />
        </div>
      </div>
    </div>
  );
}
