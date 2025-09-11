import React, { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LabelList, ReferenceLine, ReferenceArea } from 'recharts';

export function ProjectChart({ project, selectedSlippageId }: { project: any; selectedSlippageId?: number | null }) {
  if (!project) return null;
  const progressHistory = project.progressHistory || [];
  const slippages = project.slippages || [];

  const startDate = project.plannedStartDate ? new Date(project.plannedStartDate) : null;
  const endDate = project.plannedEndDate ? new Date(project.plannedEndDate) : null;
  if (!startDate || !endDate) return null;

  const msPerDay = 1000 * 60 * 60 * 24;

  const formatLabel = (d: Date) => d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });

  // Use ISO date keys (YYYY-MM-DD) for stable sorting and mapping
  const isoKey = (d: Date) => d.toISOString().slice(0, 10);

  const chartMap = new Map();

  // Add start and end planned points
  chartMap.set(isoKey(startDate), {
    dateKey: isoKey(startDate),
    dateLabel: formatLabel(startDate),
    'Progrès Prévu': 0,
    'Progrès Réel': null,
  });
  chartMap.set(isoKey(endDate), {
    dateKey: isoKey(endDate),
    dateLabel: formatLabel(endDate),
    'Progrès Prévu': 100,
    'Progrès Réel': null,
  });

  // Determine chosen slippage (explicit id) or fallback to latest
  let chosenSlippage: any = null;
  if (selectedSlippageId) {
    chosenSlippage = slippages.find((s: any) => Number(s.id) === Number(selectedSlippageId)) || null;
  }
  if (!chosenSlippage && slippages.length > 0) {
    chosenSlippage = slippages[slippages.length - 1];
  }

  let slippageEndDate: Date | null = null;
  if (chosenSlippage && chosenSlippage.newEndDate) {
    const d = new Date(chosenSlippage.newEndDate);
    if (!isNaN(d.getTime())) slippageEndDate = d;
  }

  // effective end date extends to slippage end if it's later than planned end
  const effectiveEndDate = slippageEndDate && slippageEndDate.getTime() > endDate.getTime() ? slippageEndDate : endDate;

  // compute slippage days (positive if slippageEndDate > planned endDate)
  const slippageDays = slippageEndDate ? Math.max(0, Math.ceil((slippageEndDate.getTime() - endDate.getTime()) / msPerDay)) : 0;

  // Now that we know the effective end date, compute totalDays over that range
  const totalDays = Math.max(1, Math.ceil((effectiveEndDate.getTime() - startDate.getTime()) / msPerDay));

  // ensure start and effective end points exist in the map for planned and glissement
  chartMap.set(isoKey(startDate), {
    dateKey: isoKey(startDate),
    dateLabel: formatLabel(startDate),
  'Progrès Prévu': 0,
    'Progrès Réel': null,
  'Glissement': 0,
  'PlannedDirect': 0,
  });
  chartMap.set(isoKey(effectiveEndDate), {
    dateKey: isoKey(effectiveEndDate),
    dateLabel: formatLabel(effectiveEndDate),
  'Progrès Prévu': effectiveEndDate.getTime() === endDate.getTime() ? 100 : null,
    'Progrès Réel': null,
  });

  // Ensure Planning Direct is anchored at the planned end date (project.plannedEndDate) at 100%
  chartMap.set(isoKey(endDate), {
    dateKey: isoKey(endDate),
    dateLabel: formatLabel(endDate),
    'Progrès Prévu': 100,
    'Progrès Réel': null,
    'PlannedDirect': 100,
  });

  if (slippageEndDate) {
    const slKey = isoKey(slippageEndDate);
    if (!chartMap.has(slKey)) {
      chartMap.set(slKey, {
        dateKey: slKey,
        dateLabel: formatLabel(slippageEndDate),
        'Progrès Prévu': null,
        'Progrès Réel': null,
        'Glissement': 100,
      });
    } else {
      const obj = chartMap.get(slKey);
      obj['Glissement'] = 100;
    }
  }

  // Merge progress history into map, calculating planned progress for those dates
  progressHistory.forEach((p: any) => {
    const d = new Date(p.date);
    if (isNaN(d.getTime())) return; // invalid date
  if (d < startDate || d > effectiveEndDate) return; // out of range
    const key = isoKey(d);
    const daysSinceStart = Math.ceil((d.getTime() - startDate.getTime()) / msPerDay);
    const plannedProgress = Math.min(100, Math.round((daysSinceStart / totalDays) * 100));

    if (chartMap.has(key)) {
      const obj = chartMap.get(key);
      obj['Progrès Réel'] = p.progress;
      obj['isRealPoint'] = true;
      // ensure we have planned value (overwrite start/end if necessary)
      obj['Progrès Prévu'] = plannedProgress;
    } else {
      chartMap.set(key, {
        dateKey: key,
        dateLabel: formatLabel(d),
        'Progrès Prévu': plannedProgress,
        'Progrès Réel': p.progress,
        'isRealPoint': true,
      });
    }
  });

  // Build array and sort by ISO date (will be recomputed after we possibly add today's point)

  // Today's label (formatted like the x axis labels)
  const today = new Date();
  const todayInRange = startDate <= today && today <= effectiveEndDate;
  const todayLabel = formatLabel(today);

  // Custom label renderer for realized points: render labels for any displayed real value up to today
  const renderRealLabel = (props: any) => {
    const { x, y, value, payload } = props;
    if (value === null || value === undefined) return null;
    if (!payload) return null;
    // Prefer ISO date key for comparison; if present and after today, hide label
    if (payload.dateKey && typeof payload.dateKey === 'string') {
      if (payload.dateKey > todayKey) return null;
    }
    // If no dateKey, fall back to showing the label (avoid false negatives due to parsing)
    return (
      <text x={x} y={y - 12} fill="#111827" fontSize={13} fontWeight={600} textAnchor="middle">
        {`${value}%`}
      </text>
    );
  };

  // If today is within the planned range but not already in the map, add it so the ReferenceLine can align
  if (todayInRange) {
    const todayKey = isoKey(today);
    if (!chartMap.has(todayKey)) {
      const daysSinceStart = Math.ceil((today.getTime() - startDate.getTime()) / msPerDay);
      const plannedProgress = Math.min(100, Math.round((daysSinceStart / totalDays) * 100));
      chartMap.set(todayKey, {
        dateKey: todayKey,
        dateLabel: todayLabel,
        'Progrès Prévu': plannedProgress,
        'Progrès Réel': null,
      });
    }
  }

  // Build array and sort by ISO date (after any additions)
  const chartData = Array.from(chartMap.values()).sort((a: any, b: any) => a.dateKey.localeCompare(b.dateKey));

  // Fill any missing 'Progrès Prévu' values so the planned line is continuous.
  // We compute a fractional planned progress (1 decimal) based on days since start / totalDays.
  chartData.forEach((item: any) => {
    if (item['Progrès Prévu'] === null || item['Progrès Prévu'] === undefined) {
      const d = new Date(item.dateKey);
      if (!isNaN(d.getTime())) {
        const daysSinceStart = Math.ceil((d.getTime() - startDate.getTime()) / msPerDay);
        const planned = Math.min(100, (daysSinceStart / totalDays) * 100);
        // keep one decimal for a smoother visual curve
        item['Progrès Prévu'] = Math.round(planned * 10) / 10;
      }
    }
  });

  // Forward-fill 'Progrès Réel' so the real progress line is continuous.
  // Start from 0% at project start if no earlier real point exists.
  let lastReal: number | null = null;
  if (chartData.length > 0) {
    lastReal = chartData[0]['Progrès Réel'] != null ? chartData[0]['Progrès Réel'] : 0;
  }
  const todayKey = isoKey(today);
  chartData.forEach((item: any) => {
    // If the date is after today, we do not show real progress (stop at today)
    if (item.dateKey > todayKey) {
      item['Progrès Réel'] = null;
      return;
    }
    if (item['Progrès Réel'] === null || item['Progrès Réel'] === undefined) {
      // fill with last known value (hold)
      item['Progrès Réel'] = lastReal;
      // do not mark as real point; it's interpolated/filled
    } else {
      lastReal = item['Progrès Réel'];
    }
  });

  const [showDebug, setShowDebug] = useState(false);

  return (
    <div className="w-full h-96">
      <ResponsiveContainer width="100%" height="100%">
  <LineChart data={chartData} margin={{ top: 40, right: 30, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
          <XAxis dataKey="dateLabel" className="text-xs" tick={{ fontSize: 12 }} />
          {todayInRange ? (
            <ReferenceLine
              x={todayLabel}
              stroke="#ef4444"
              strokeWidth={2}
              strokeDasharray="3 3"
              label={{ position: 'top', value: `Aujourd'hui (${todayLabel})` }}
            />
          ) : null}

          {/* Marqueur : fin prévue (toujours) */}
          <ReferenceLine x={formatLabel(endDate)} stroke="hsl(var(--muted-foreground))" strokeDasharray="2 2" label={{ position: 'top', value: 'Fin prévue' }} />

          {/* Zone ombrée entre fin prévue et fin glissement (si glissement prolonge) */}
          {slippageEndDate && slippageEndDate.getTime() > endDate.getTime() ? (
            <ReferenceArea
              x1={formatLabel(endDate)}
              x2={formatLabel(slippageEndDate)}
              strokeOpacity={0}
              fill="rgba(249,115,22,0.08)"
              label={{ position: 'insideTop', value: `${slippageDays} jours de glissement` }}
            />
          ) : null}
          {/* Marqueur : début prévu (toujours) */}
          <ReferenceLine x={formatLabel(startDate)} stroke="hsl(var(--muted-foreground))" strokeDasharray="2 2" label={{ position: 'top', value: 'Début prévu' }} />

          {/* Marqueur : fin du glissement sélectionné (si présent) */}
          {slippageEndDate ? (
            <ReferenceLine x={formatLabel(slippageEndDate)} stroke="hsl(var(--warning))" strokeDasharray="2 2" label={{ position: 'top', value: 'Fin glissement' }} />
          ) : null}
          <YAxis domain={[0, 100]} className="text-xs" tick={{ fontSize: 12 }} label={{ value: 'Progrès (%)', angle: -90, position: 'insideLeft' }} />
          <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px', color: 'hsl(var(--card-foreground))' }} />
          <Legend />
          {/* Planning direct (début prévu -> fin prévue) */}
          <Line type="monotone" dataKey="PlannedDirect" name="Planning Direct" stroke="#3b82f6" strokeDasharray="4 4" strokeWidth={2} dot={{ fill: '#3b82f6', r: 3 }} connectNulls={true} />

          {slippageEndDate ? (
            <Line
              type="monotone"
              dataKey="Glissement"
              stroke="#f97316"
              strokeDasharray="4 4"
              strokeWidth={2}
              dot={{ fill: '#f97316', r: 4 }}
              connectNulls={true}
            />
          ) : null}
          <Line type="monotone" dataKey="Progrès Réel" stroke="hsl(var(--primary))" strokeWidth={1.5} dot={{ fill: 'hsl(var(--primary))', strokeWidth: 1, r: 3 }} connectNulls={true}>
            <LabelList dataKey="Progrès Réel" position="top" />
          </Line>
        </LineChart>
      </ResponsiveContainer>
      <div className="mt-2">
        <button type="button" onClick={() => setShowDebug(s => !s)} className="px-2 py-1 text-sm border rounded">
          {showDebug ? 'Masquer debug' : 'Afficher debug'}
        </button>
        {showDebug && (
          <pre className="mt-2 p-2 bg-gray-100 text-xs overflow-auto" style={{ maxHeight: 240 }}>
            {JSON.stringify(chartData, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}

// Note: debug UI is only shown when toggle is enabled in the chart component above.
