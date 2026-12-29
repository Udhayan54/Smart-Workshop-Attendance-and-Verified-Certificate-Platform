import { ReactNode, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';

export const CHART_COLORS = {
  present: '#16A34A', // Green
  absent: '#DC2626', // Red
  excused: '#FF6A1F', // Orange
  late: '#FF6A1F', // Orange
  pending: '#EAB308', // Yellow
  verified: '#013230', // Deep Teal
  returned: '#64748B', // Gray
  tealAccent: '#0A524F',
};

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

interface ChartCardProps {
  title: string;
  description: string;
  isEmpty?: boolean;
  emptyMessage?: string;
  children: ReactNode;
}

export function ChartCard({
  title,
  description,
  isEmpty = false,
  emptyMessage = 'No data available for the selected period.',
  children,
}: ChartCardProps) {
  return (
    <section className="card flex flex-col p-5" aria-label={title}>
      <div className="mb-4">
        <h3 className="text-base font-semibold text-teal-deep">{title}</h3>
        <p className="mt-0.5 text-xs text-teal-muted">{description}</p>
      </div>
      {isEmpty ? (
        <div className="flex h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-surface-gray bg-cream-light/50 px-4 text-center">
          <BarChart3 className="h-7 w-7 text-teal-muted/60" />
          <p className="mt-2 text-xs text-teal-muted">{emptyMessage}</p>
        </div>
      ) : (
        <div className="h-[260px] w-full">{children}</div>
      )}
    </section>
  );
}

export interface DonutSlice {
  name: string;
  value: number;
  color: string;
}

interface DonutChartCardProps {
  title: string;
  description: string;
  data: DonutSlice[];
  emptyMessage?: string;
}

export function DonutChartCard({
  title,
  description,
  data,
  emptyMessage,
}: DonutChartCardProps) {
  const reducedMotion = usePrefersReducedMotion();
  const total = data.reduce((sum, d) => sum + d.value, 0);

  return (
    <ChartCard
      title={title}
      description={description}
      isEmpty={total === 0}
      emptyMessage={emptyMessage}
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data.filter((d) => d.value > 0)}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="46%"
            innerRadius={52}
            outerRadius={82}
            paddingAngle={3}
            isAnimationActive={!reducedMotion}
          >
            {data
              .filter((d) => d.value > 0)
              .map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: '#FFFFFF',
              borderColor: '#E8EAE7',
              borderRadius: '12px',
              fontSize: '12px',
            }}
            formatter={(value, name) => {
              const num = Number(value ?? 0);
              return [
                `${num} (${total > 0 ? Math.round((num / total) * 100) : 0}%)`,
                String(name ?? ''),
              ];
            }}
          />
          <Legend verticalAlign="bottom" height={32} wrapperStyle={{ fontSize: '12px' }} />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export interface TrendPoint {
  label: string;
  value: number;
  secondary?: number;
}

interface TrendLineChartCardProps {
  title: string;
  description: string;
  data: TrendPoint[];
  valueLabel?: string;
  unit?: string;
  color?: string;
  emptyMessage?: string;
}

export function TrendLineChartCard({
  title,
  description,
  data,
  valueLabel = 'Attendance %',
  unit = '%',
  color = CHART_COLORS.verified,
  emptyMessage,
}: TrendLineChartCardProps) {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <ChartCard
      title={title}
      description={description}
      isEmpty={data.length === 0}
      emptyMessage={emptyMessage}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E8EAE7" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: '#4A6866' }}
            tickLine={false}
          />
          <YAxis
            domain={unit === '%' ? [0, 100] : [0, 'auto']}
            tick={{ fontSize: 11, fill: '#4A6866' }}
            tickLine={false}
            unit={unit}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#FFFFFF',
              borderColor: '#E8EAE7',
              borderRadius: '12px',
              fontSize: '12px',
            }}
            formatter={(val) => [`${Number(val ?? 0)}${unit}`, valueLabel]}
          />
          <Legend wrapperStyle={{ fontSize: '12px' }} />
          <Line
            type="monotone"
            dataKey="value"
            name={valueLabel}
            stroke={color}
            strokeWidth={2.5}
            dot={{ r: 4, fill: color }}
            activeDot={{ r: 6 }}
            isAnimationActive={!reducedMotion}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export interface BarSeriesItem {
  key: string;
  label: string;
  color: string;
}

interface ComparisonBarChartCardProps {
  title: string;
  description: string;
  data: Array<Record<string, string | number>>;
  series: BarSeriesItem[];
  unit?: string;
  stacked?: boolean;
  emptyMessage?: string;
}

export function ComparisonBarChartCard({
  title,
  description,
  data,
  series,
  unit = '',
  stacked = false,
  emptyMessage,
}: ComparisonBarChartCardProps) {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <ChartCard
      title={title}
      description={description}
      isEmpty={data.length === 0}
      emptyMessage={emptyMessage}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E8EAE7" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: '#4A6866' }}
            tickLine={false}
          />
          <YAxis
            domain={unit === '%' ? [0, 100] : [0, 'auto']}
            tick={{ fontSize: 11, fill: '#4A6866' }}
            tickLine={false}
            unit={unit}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#FFFFFF',
              borderColor: '#E8EAE7',
              borderRadius: '12px',
              fontSize: '12px',
            }}
          />
          <Legend wrapperStyle={{ fontSize: '12px' }} />
          {series.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={s.color}
              stackId={stacked ? 'stack' : undefined}
              radius={stacked ? undefined : [6, 6, 0, 0]}
              isAnimationActive={!reducedMotion}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
