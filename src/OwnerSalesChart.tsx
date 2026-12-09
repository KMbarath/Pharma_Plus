import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatOwnerCurrency } from './owner/format'

export type OwnerSalesPoint = {
  bucket: string
  label: string
  grossSales: number
  collectedPayments: number
}

export default function OwnerSalesChart({
  data,
  range,
}: {
  data: OwnerSalesPoint[]
  range: 'today' | 'week' | 'month'
}) {
  const dateLabels = new Map(data.map((point) => [point.bucket, point.label]))

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} barCategoryGap="25%" barGap={4} margin={{ top: 12, right: 12, bottom: 4, left: 2 }}>
        <CartesianGrid stroke="var(--owner-border)" strokeDasharray="3 5" vertical={false} />
        <XAxis
          xAxisId="sales-date"
          dataKey="bucket"
          type="category"
          scale="band"
          padding={{ left: 12, right: 12 }}
          allowDuplicatedCategory={false}
          axisLine={{ stroke: 'var(--owner-border)' }}
          tickLine={false}
          tick={{ fill: 'var(--owner-muted)', fontSize: 12 }}
          interval={range === 'today' ? 2 : range === 'month' ? 4 : 0}
          minTickGap={12}
          tickFormatter={(bucket: string) => dateLabels.get(bucket) ?? ''}
        />
        <YAxis
          width={62}
          axisLine={false}
          tickLine={false}
          tick={{ fill: 'var(--owner-muted)', fontSize: 12 }}
          tickFormatter={(value: number) => value >= 1000 ? `₹${(value / 1000).toLocaleString('en-IN')}k` : `₹${value}`}
        />
        <Tooltip
          cursor={{ fill: 'var(--surface-hover)' }}
          labelFormatter={(bucket) => dateLabels.get(String(bucket)) ?? ''}
          formatter={(value, name) => [
            formatOwnerCurrency(Number(value)),
            name === 'grossSales' ? 'Gross order value' : 'Collected payments',
          ]}
          contentStyle={{ border: '1px solid var(--owner-border)', borderRadius: 10, color: 'var(--owner-text)', backgroundColor: 'var(--owner-surface)', boxShadow: '0 8px 24px rgb(20 45 28 / 10%)', fontSize: 13 }}
        />
        <Bar xAxisId="sales-date" dataKey="grossSales" name="Gross order value" fill="var(--brand-racing-blue)" radius={[4, 4, 0, 0]} maxBarSize={24} />
        <Bar xAxisId="sales-date" dataKey="collectedPayments" name="Collected payments" fill="var(--accent-emerald)" radius={[4, 4, 0, 0]} maxBarSize={24} />
      </BarChart>
    </ResponsiveContainer>
  )
}
