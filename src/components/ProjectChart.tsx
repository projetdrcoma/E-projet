import React, { useState } from 'react';
import { computeProjectProgressWeighted } from '@/lib/projectUtils';
import useLocalStorage from '@/hooks/useLocalStorage';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LabelList, ReferenceLine, ReferenceArea } from 'recharts';

export function ProjectChart({ project, selectedSlippageId, showMetrics = false }: { project: any; selectedSlippageId?: number | null; showMetrics?: boolean }) {
  // Use the same configurable phase weights as the rest of the app for consistency
  const [weights] = useLocalStorage<Partial<Record<string, number>>>('pg:phaseWeights', {});
  if (!project) return null;
  const progressHistory = project.progressHistory || project.progress_history || [];
  const slippages = project.slippages || project.slippages || [];

  const startDate = project.plannedStartDate ? new Date(project.plannedStartDate) : (project.planned_start_date ? new Date(project.planned_start_date) : null);
  const endDate = project.plannedEndDate ? new Date(project.plannedEndDate) : (project.planned_end_date ? new Date(project.planned_end_date) : null);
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

  // Prepare slippages: parse dates, sort by new end date, and compute chained segments
  const parsedSlippages = (slippages || []).map((s: any) => {
    const newEnd = s.newEndDate ? new Date(s.newEndDate) : (s.new_end ? new Date(s.new_end) : (s.newEnd ? new Date(s.newEnd) : null));
    return { raw: s, newEnd };
  }).filter((x: any) => x.newEnd && !isNaN(x.newEnd.getTime())).sort((a: any, b: any) => a.newEnd.getTime() - b.newEnd.getTime());

  // Build chained segments: start from planned end and chain through each slippage newEnd
  const slippageSegments: Array<{ from: Date; to: Date; days: number; raw: any }> = [];
  let prevEndForChain: Date = endDate;
  parsedSlippages.forEach((p: any) => {
    if (p.newEnd.getTime() > prevEndForChain.getTime()) {
      const days = Math.max(0, Math.ceil((p.newEnd.getTime() - prevEndForChain.getTime()) / msPerDay));
      slippageSegments.push({ from: new Date(prevEndForChain), to: new Date(p.newEnd), days, raw: p.raw });
      prevEndForChain = p.newEnd;
    }
  });

  // Color palette for slippage segments (can be adjusted to project chart colors)
  const areaFills = [
    'rgba(249,115,22,0.08)', // orange
    'rgba(59,130,246,0.06)', // blue
    'rgba(16,185,129,0.06)', // green
    'rgba(236,72,153,0.06)', // pink
    'rgba(167,139,250,0.06)', // purple
  ];
  const lineStrokes = ['#f97316', '#3b82f6', '#10b981', '#ec4899', '#a78bfa'];

  // total cumulative slippage days (sum of segment extensions)
  const totalSlippageDays = slippageSegments.reduce((s, seg) => s + (seg.days || 0), 0);

  // last slippage end if present
  const lastSlippageEnd = parsedSlippages.length ? parsedSlippages[parsedSlippages.length - 1].newEnd : null;

  // effective end date extends to last slippage end if it's later than planned end
  const effectiveEndDate = lastSlippageEnd && lastSlippageEnd.getTime() > endDate.getTime() ? lastSlippageEnd : endDate;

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
  'GlissementLine': 0,
  });
  chartMap.set(isoKey(effectiveEndDate), {
    dateKey: isoKey(effectiveEndDate),
    dateLabel: formatLabel(effectiveEndDate),
  'Progrès Prévu': effectiveEndDate.getTime() === endDate.getTime() ? 100 : null,
    'Progrès Réel': null,
  'GlissementLine': 100,
  });

  // Ensure Planning Direct is anchored at the planned end date (project.plannedEndDate) at 100%
  chartMap.set(isoKey(endDate), {
    dateKey: isoKey(endDate),
    dateLabel: formatLabel(endDate),
    'Progrès Prévu': 100,
    'Progrès Réel': null,
    'PlannedDirect': 100,
  });
  // Add chart anchors for each slippage segment end so the X axis includes them
  slippageSegments.forEach(seg => {
    const key = isoKey(seg.to);
    if (!chartMap.has(key)) {
      chartMap.set(key, {
        dateKey: key,
        dateLabel: formatLabel(seg.to),
        'Progrès Prévu': null,
        'Progrès Réel': null,
        'Glissement': 100,
      });
    } else {
      const obj = chartMap.get(key);
      obj['Glissement'] = 100;
    }
  });

  // Merge progress history into map, calculating planned progress for those dates
  progressHistory.forEach((p: any) => {
    const d = new Date(p.date || p.date_at || p.day || p.dateKey);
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
        // Inject current progress based on tasks so the chart reflects KPI value
        'Progrès Réel': Math.max(0, Math.min(100, Math.round(computeProjectProgressWeighted(project, weights) || 0))),
      });
    } else {
      // If today's bucket exists without a real value, set it from current computed progress
      const obj = chartMap.get(todayKey);
      if (obj && (obj['Progrès Réel'] === null || obj['Progrès Réel'] === undefined)) {
        obj['Progrès Réel'] = Math.max(0, Math.min(100, Math.round(computeProjectProgressWeighted(project, weights) || 0)));
      }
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

  // 'GlissementLine' is anchored at start (0) and at effectiveEndDate (100) above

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

  return (
    <div className="w-full h-[520px]">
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

          {/* Zone ombrée pour chaque glissement (chained segments) */}
          {slippageSegments && slippageSegments.length > 0 ? (
            slippageSegments.map((seg, idx) => {
              const fill = areaFills[idx % areaFills.length];
              const stroke = lineStrokes[idx % lineStrokes.length];
              return (
                <React.Fragment key={`seg-${idx}`}>
                  <ReferenceArea
                    x1={formatLabel(seg.from)}
                    x2={formatLabel(seg.to)}
                    strokeOpacity={0}
                    fill={fill}
                    label={{ position: 'insideTop', value: `${seg.days} jours de glissement` }}
                  />
                  <ReferenceLine x={formatLabel(seg.to)} stroke={stroke} strokeDasharray="2 2" label={{ position: 'top', value: `Fin glissement (${formatLabel(seg.to)})` }} />
                </React.Fragment>
              );
            })
          ) : null}
          {/* Marqueur : début prévu (toujours) */}
          <ReferenceLine x={formatLabel(startDate)} stroke="hsl(var(--muted-foreground))" strokeDasharray="2 2" label={{ position: 'top', value: 'Début prévu' }} />

          {/* (Fin glissement markers rendered above per segment) */}
          <YAxis domain={[0, 100]} className="text-xs" tick={{ fontSize: 12 }} label={{ value: 'Progrès (%)', angle: -90, position: 'insideLeft' }} />
          <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px', color: 'hsl(var(--card-foreground))' }} />
          <Legend />
          {/* Planning direct (début prévu -> fin prévue) */}
          <Line type="monotone" dataKey="PlannedDirect" name="Planning Direct" stroke="#3b82f6" strokeDasharray="4 4" strokeWidth={2} dot={{ fill: '#3b82f6', r: 3 }} connectNulls={true} />
          {/* Glissement line (straight line from start -> last slippage end) */}
          <Line type="linear" dataKey="GlissementLine" name="Glissement" stroke="#f97316" strokeDasharray="3 3" strokeWidth={2} dot={false} connectNulls={true} />
          <Line type="monotone" dataKey="Progrès Réel" stroke="hsl(var(--primary))" strokeWidth={1.5} dot={{ fill: 'hsl(var(--primary))', strokeWidth: 1, r: 3 }} connectNulls={true}>
            <LabelList dataKey="Progrès Réel" position="top" />
          </Line>
        </LineChart>
      </ResponsiveContainer>
      {/* debug UI removed - chart now matches details page behavior */}

      {/* Additional metrics and slippage details below the chart (shown only when showMetrics true) */}
      {showMetrics ? (
        <div className="mt-4 p-4 bg-white border rounded">
        {/* Compute some metrics */}
        {
          (() => {
            // current progress is the last known real progress up to today
            const todayKeyLocal = isoKey(new Date());
            let currentProgress = 0;
            for (let i = chartData.length - 1; i >= 0; i--) {
              const it = chartData[i];
              if (it.dateKey <= todayKeyLocal && it['Progrès Réel'] != null) {
                currentProgress = Number(it['Progrès Réel']);
                break;
              }
            }

            // consumed delay: days elapsed since planned end if past, otherwise days from plannedStart to today vs planned duration
            const now = new Date();
            const plannedDurationDays = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / msPerDay));
            const elapsedDaysSinceStart = Math.max(0, Math.ceil((now.getTime() - startDate.getTime()) / msPerDay));
            const consumedDelayDays = Math.max(0, Math.ceil((now.getTime() - endDate.getTime()) / msPerDay));

            // average delivery duration: compute average actual duration of tasks in project.tasks if available
            let avgPlannedTaskDays: number | null = null;
            let avgActualTaskDays: number | null = null;
            if (project.tasks && project.tasks.length > 0) {
              let plannedSum = 0;
              let actualSum = 0;
              let actualCount = 0;
              project.tasks.forEach((t: any) => {
                const psVal = t.plannedStartDate || t.planned_start_date;
                const peVal = t.plannedEndDate || t.planned_end_date;
                if (psVal && peVal) {
                  const ps = new Date(psVal);
                  const pe = new Date(peVal);
                  if (!isNaN(ps.getTime()) && !isNaN(pe.getTime())) plannedSum += Math.max(0, Math.ceil((pe.getTime() - ps.getTime()) / msPerDay));
                }
                const aSVal = t.actualStartDate || t.actual_start_date;
                const aEVal = t.actualEndDate || t.actual_end_date;
                if (aSVal && aEVal) {
                  const aS = new Date(aSVal);
                  const aE = new Date(aEVal);
                  if (!isNaN(aS.getTime()) && !isNaN(aE.getTime())) {
                    actualSum += Math.max(0, Math.ceil((aE.getTime() - aS.getTime()) / msPerDay));
                    actualCount += 1;
                  }
                }
              });
              if (plannedSum > 0) avgPlannedTaskDays = Math.round((plannedSum / project.tasks.length) * 10) / 10;
              if (actualCount > 0) avgActualTaskDays = Math.round((actualSum / actualCount) * 10) / 10;
            }

            // Build slippage list with days
            const slippageDetails = (slippages || []).map((s: any) => {
              const origVal = s.origEndDate || s.orig_end || s.origEnd;
              const orig = origVal ? new Date(origVal) : endDate;
              const n = s.newEndDate ? new Date(s.newEndDate) : (s.new_end ? new Date(s.new_end) : (s.newEnd ? new Date(s.newEnd) : null));
              const days = n ? Math.max(0, Math.ceil((n.getTime() - orig.getTime()) / msPerDay)) : 0;
              return {
                id: s.id,
                title: s.title || s.reason || 'Glissement',
                orig: orig,
                newEnd: n,
                days,
              };
            });

            return (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <h4 className="text-sm font-semibold">Taux d'avancement actuel</h4>
                  <div className="text-2xl font-bold">{currentProgress}%</div>
                  <div className="text-xs text-muted-foreground">(valeur réelle au {formatLabel(new Date())})</div>
                </div>
                <div>
                  <h4 className="text-sm font-semibold">Délai consommé</h4>
                  <div className="text-2xl font-bold">{consumedDelayDays} j</div>
                  <div className="text-xs text-muted-foreground">Durée planifiée: {plannedDurationDays} j · Écoulés depuis le début: {elapsedDaysSinceStart} j</div>
                </div>
                <div>
                  <h4 className="text-sm font-semibold">Durée moyenne de livraison</h4>
                  <div className="text-base">
                    <div>Planifié: {avgPlannedTaskDays != null ? `${avgPlannedTaskDays} j` : '—'}</div>
                    <div>Réel: {avgActualTaskDays != null ? `${avgActualTaskDays} j` : '—'}</div>
                  </div>
                  <div className="text-xs text-muted-foreground">(moyenne par tâche sur les tâches ayant des dates)</div>
                </div>
                <div className="md:col-span-3">
                  <h4 className="text-sm font-semibold mt-2">Glissements</h4>
                  {slippageDetails.length === 0 ? (
                    <div className="text-xs text-muted-foreground">Aucun glissement enregistré</div>
                  ) : (
                    <ul className="mt-2 space-y-2 text-sm">
                      {slippageDetails.map((s: any) => (
                        <li key={s.id} className="flex items-center justify-between p-2 border rounded">
                          <div>
                            <div className="font-medium">{s.title}</div>
                            <div className="text-xs text-muted-foreground">Orig: {formatLabel(s.orig)} {s.newEnd ? `→ Fin: ${formatLabel(s.newEnd)}` : ''}</div>
                          </div>
                          <div className="text-sm font-semibold">{s.days} j</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            );
          })()
        }
        </div>
      ) : null}
    </div>
  );
}

// Note: debug UI is only shown when toggle is enabled in the chart component above.
