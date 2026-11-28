import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { formatCurrency } from '@/lib/utils'

const COLORS = [
  '#6366f1', // primary (indigo)
  '#ec4899', // pink
  '#10b981', // emerald
  '#f59e0b', // amber
  '#3b82f6', // blue
  '#8b5cf6', // violet
  '#ef4444', // red
  '#14b8a6', // teal
]

// Custom tooltip wrapper
const CustomTooltip = ({ active, payload, label, formatter }) => {
  if (!active || !payload || !payload.length) return null

  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-3">
      <p className="text-sm font-medium text-gray-900 mb-1">{label}</p>
      {payload.map((entry, index) => (
        <p
          key={index}
          className="text-sm"
          style={{ color: entry.color }}
        >
          {entry.name}: {formatter ? formatter(entry.value) : entry.value}
        </p>
      ))}
    </div>
  )
}

/**
 * Revenue Area Chart - Shows revenue trends over time
 */
export function RevenueAreaChart({ data, dataKey = 'revenue', xKey = 'date', height = 300, format, axisFormat }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
        <XAxis
          dataKey={xKey}
          tick={{ fontSize: 12 }}
          tickLine={false}
          axisLine={{ stroke: '#e5e7eb' }}
        />
        <YAxis
          tick={{ fontSize: 12 }}
          tickLine={false}
          axisLine={{ stroke: '#e5e7eb' }}
          tickFormatter={axisFormat || ((value) => `₹${(value / 1000).toFixed(0)}k`)}
        />
        <Tooltip
          content={<CustomTooltip formatter={format} />}
        />
        <Area
          type="monotone"
          dataKey={dataKey}
          stroke="#6366f1"
          strokeWidth={2}
          fill="url(#colorRevenue)"
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/**
 * Revenue Bar Chart - Compare revenue across categories
 */
export function RevenueBarChart({ data, dataKey = 'revenue', xKey = 'name', height = 300 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
        <XAxis
          dataKey={xKey}
          tick={{ fontSize: 12 }}
          tickLine={false}
          axisLine={{ stroke: '#e5e7eb' }}
        />
        <YAxis
          tick={{ fontSize: 12 }}
          tickLine={false}
          axisLine={{ stroke: '#e5e7eb' }}
          tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}k`}
        />
        <Tooltip
          content={<CustomTooltip formatter={(v) => formatCurrency(v)} />}
        />
        <Bar dataKey={dataKey} fill="#6366f1" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

/**
 * Simple Bar Chart - For count/quantity data (no currency formatting)
 */
export function SimpleBarChart({ data, dataKey = 'value', xKey = 'name', height = 300, color = '#6366f1', format }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
        <XAxis
          dataKey={xKey}
          tick={{ fontSize: 12 }}
          tickLine={false}
          axisLine={{ stroke: '#e5e7eb' }}
        />
        <YAxis
          tick={{ fontSize: 12 }}
          tickLine={false}
          axisLine={{ stroke: '#e5e7eb' }}
        />
        <Tooltip content={<CustomTooltip formatter={format} />} />
        <Bar dataKey={dataKey} fill={color} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

/**
 * Multi-Bar Chart - Compare multiple metrics
 */
export function MultiBarChart({ data, bars, xKey = 'name', height = 300 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
        <XAxis
          dataKey={xKey}
          tick={{ fontSize: 12 }}
          tickLine={false}
          axisLine={{ stroke: '#e5e7eb' }}
        />
        <YAxis
          tick={{ fontSize: 12 }}
          tickLine={false}
          axisLine={{ stroke: '#e5e7eb' }}
        />
        <Tooltip content={<CustomTooltip />} />
        <Legend />
        {bars.map((bar, index) => (
          <Bar
            key={bar.dataKey}
            dataKey={bar.dataKey}
            name={bar.name || bar.dataKey}
            fill={bar.color || COLORS[index % COLORS.length]}
            radius={[4, 4, 0, 0]}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

/**
 * Line Chart - Track trends over time
 */
export function TrendLineChart({ data, lines, xKey = 'date', height = 300, format }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
        <XAxis
          dataKey={xKey}
          tick={{ fontSize: 12 }}
          tickLine={false}
          axisLine={{ stroke: '#e5e7eb' }}
        />
        <YAxis
          tick={{ fontSize: 12 }}
          tickLine={false}
          axisLine={{ stroke: '#e5e7eb' }}
        />
        <Tooltip content={<CustomTooltip formatter={format} />} />
        <Legend />
        {lines.map((line, index) => (
          <Line
            key={line.dataKey}
            type="monotone"
            dataKey={line.dataKey}
            name={line.name || line.dataKey}
            stroke={line.color || COLORS[index % COLORS.length]}
            strokeWidth={2}
            dot={{ r: 4 }}
            activeDot={{ r: 6 }}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  )
}

// Share as text: 28%, 7.5%, 0.6% (small shares keep a decimal so they never read as 0%).
const pctText = (p) => `${p >= 10 ? Math.round(p) : Math.round(p * 10) / 10}%`

// Where each slice's label goes. Labels are lined up in a column on each side of the pie and pushed apart so none
// overlap, however many slices there are; each one is joined to its slice by an arrow.
const SLICE_GAP = 15
function layoutSliceLabels(data, dataKey, cx, cy, R) {
  const total = data.reduce((n, d) => n + Number(d[dataKey] || 0), 0)
  let cum = 0
  const items = data.map((d, i) => {
    const v = Number(d[dataKey] || 0)
    const rad = ((90 - 360 * ((cum + v / 2) / (total || 1))) * Math.PI) / 180 // clockwise from 12 o'clock
    cum += v
    const cos = Math.cos(rad), sin = Math.sin(rad)
    return { i, v, cos, sin, side: cos >= 0 ? 1 : -1, y: cy - (R + 24) * sin, share: total ? (v / total) * 100 : 0 }
  })
  const minY = 10                // labels may use the whole height of the chart
  const maxY = cy * 2 - 10
  for (const side of [1, -1]) {
    const col = items.filter((it) => it.side === side).sort((p, q) => p.y - q.y)
    if (!col.length) continue
    const wanted = col.reduce((n, it) => n + it.y, 0) / col.length
    col.forEach((it, k) => { if (k) it.y = Math.max(it.y, col[k - 1].y + SLICE_GAP) }) // push apart, downward
    const placed = col.reduce((n, it) => n + it.y, 0) / col.length
    col.forEach((it) => { it.y += wanted - placed })                                   // then re-centre on where the slices are
    if (col[0].y < minY) { const d = minY - col[0].y; col.forEach((it) => { it.y += d }) }
    const over = col[col.length - 1].y - maxY
    if (over > 0) { const d = Math.min(over, col[0].y - minY); col.forEach((it) => { it.y -= d }) }
  }
  return items
}

// Slice labels for showValue charts: "₹8,997 / 28%" with an arrow pointing at its slice, for every slice.
const valueSliceLabel = (format, data, dataKey) => function SliceLabel({ cx, cy, outerRadius: R, index }) {
  const it = layoutSliceLabels(data, dataKey, cx, cy, R)[index]
  if (!it || !it.v) return null
  const edge = [cx + (R - 3) * it.cos, cy - (R - 3) * it.sin]     // arrow tip, just inside the slice
  const elbow = [cx + (R + 12) * it.cos, cy - (R + 12) * it.sin]
  const end = [cx + it.side * (R + 30), it.y]                     // where the line meets the text
  const dx = edge[0] - elbow[0], dy = edge[1] - elbow[1]
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len, uy = dy / len
  const base = [edge[0] - ux * 6, edge[1] - uy * 6]
  const head = [[edge[0], edge[1]], [base[0] - uy * 3, base[1] + ux * 3], [base[0] + uy * 3, base[1] - ux * 3]]
  return (
    <g>
      <polyline points={`${edge[0]},${edge[1]} ${elbow[0]},${elbow[1]} ${end[0]},${end[1]}`} fill="none" stroke="#94a3b8" strokeWidth={1} />
      <polygon points={head.map((p) => p.join(',')).join(' ')} fill="#94a3b8" />
      <text x={end[0] + it.side * 4} y={end[1]} textAnchor={it.side > 0 ? 'start' : 'end'} dominantBaseline="central" fontSize={11} fontWeight={500} fill="#334155">
        {`${format(it.v)} / ${pctText(it.share)}`}
      </text>
    </g>
  )
}
// Under the pie when showValue: every slice listed as "● name   ₹8,997 / 28%", in two columns that wrap at any width.
function ValueLegend({ data, dataKey, nameKey, format }) {
  const total = data.reduce((n, d) => n + Number(d[dataKey] || 0), 0)
  return (
    <ul className="mt-2 grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
      {data.map((d, i) => {
        const v = Number(d[dataKey] || 0)
        return (
          <li key={i} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: d.color || COLORS[i % COLORS.length] }} />
            <span className="min-w-0 flex-1 truncate text-slate-600" title={d[nameKey]}>{d[nameKey]}</span>
            <span className="shrink-0 tabular-nums text-slate-800">
              <b className="font-semibold">{format(v)}</b> <span className="text-slate-400">/</span> {pctText(total ? (v / total) * 100 : 0)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Donut/Pie Chart - Show distribution
 */
// showValue: also print the amount (revenue or count) next to the percentage on each slice.
export function DonutChart({ data, dataKey = 'value', nameKey = 'name', height = 300, format = formatCurrency, showValue = false }) {
  const chart = (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          startAngle={showValue ? 90 : undefined}
          endAngle={showValue ? -270 : undefined}
          cx="50%"
          cy="50%"
          innerRadius={showValue ? 48 : 60}
          outerRadius={showValue ? 78 : 100}
          paddingAngle={2}
          dataKey={dataKey}
          nameKey={nameKey}
          label={showValue
            ? valueSliceLabel(format, data, dataKey)
            : ({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
          labelLine={showValue ? false : { stroke: '#94a3b8', strokeWidth: 1 }}
        >
          {data.map((entry, index) => (
            <Cell
              key={`cell-${index}`}
              fill={entry.color || COLORS[index % COLORS.length]}
            />
          ))}
        </Pie>
        <Tooltip
          content={<CustomTooltip formatter={(v) => format(v)} />}
        />
      </PieChart>
    </ResponsiveContainer>
  )
  return showValue ? (
    <div>
      {chart}
      <ValueLegend data={data} dataKey={dataKey} nameKey={nameKey} format={format} />
    </div>
  ) : chart
}

/**
 * Simple Pie Chart
 */
export function SimplePieChart({ data, dataKey = 'value', nameKey = 'name', height = 250, format, showValue = false }) {
  const chart = (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          startAngle={showValue ? 90 : undefined}
          endAngle={showValue ? -270 : undefined}
          cx="50%"
          cy="50%"
          outerRadius={80}
          dataKey={dataKey}
          nameKey={nameKey}
          label={showValue ? valueSliceLabel(format || String, data, dataKey) : ({ percent }) => `${(percent * 100).toFixed(0)}%`}
          labelLine={!showValue}
        >
          {data.map((entry, index) => (
            <Cell
              key={`cell-${index}`}
              fill={entry.color || COLORS[index % COLORS.length]}
            />
          ))}
        </Pie>
        <Tooltip content={<CustomTooltip formatter={format} />} />
        {!showValue && <Legend />}
      </PieChart>
    </ResponsiveContainer>
  )
  return showValue ? (
    <div>
      {chart}
      <ValueLegend data={data} dataKey={dataKey} nameKey={nameKey} format={format || String} />
    </div>
  ) : chart
}

/**
 * Horizontal Bar Chart - For rankings/comparisons
 */
export function HorizontalBarChart({ data, dataKey = 'value', nameKey = 'name', height = 300, format, yWidth = 70, leftMargin = 80 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 5, right: 30, left: leftMargin, bottom: 5 }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
        <XAxis
          type="number"
          tick={{ fontSize: 12 }}
          tickLine={false}
          axisLine={{ stroke: '#e5e7eb' }}
        />
        <YAxis
          type="category"
          dataKey={nameKey}
          tick={{ fontSize: 12 }}
          tickLine={false}
          axisLine={{ stroke: '#e5e7eb' }}
          width={yWidth}
        />
        <Tooltip content={<CustomTooltip formatter={format} />} />
        <Bar dataKey={dataKey} fill="#6366f1" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

/**
 * Mini Sparkline Chart - For dashboard cards
 */
export function SparklineChart({ data, dataKey = 'value', color = '#6366f1', height = 50 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`spark-${color}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={color} stopOpacity={0.3} />
            <stop offset="95%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area
          type="monotone"
          dataKey={dataKey}
          stroke={color}
          strokeWidth={2}
          fill={`url(#spark-${color})`}
          dot={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

// Export colors for external use
export { COLORS }
