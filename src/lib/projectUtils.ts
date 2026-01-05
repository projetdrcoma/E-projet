import { Project, Task } from '../types/project';

interface Slippage {
  newEndDate?: string;
  new_end?: string;
  newEnd?: string;
}

export function computeProjectProgress(project: Partial<Project> | null | undefined): number {
  const tasks: Task[] = (project?.tasks as Task[]) || [];
  if (!Array.isArray(tasks) || tasks.length === 0) return 0;
  const totalProgress = tasks.reduce((sum: number, task: Task) => sum + (Number(task.progress) || 0), 0);
  return Math.round(totalProgress / tasks.length);
}

// Default weights (summing to 100)
export const defaultPhaseWeights = {
  conception: 20,
  development: 45,
  testing: 20,
  deployment: 15,
};

/**
 * Compute project progress as weighted sum of phase averages.
 * Phases are determined by task.phase string matching rules used elsewhere.
 * weights: object with conception/development/testing/deployment in percent (sum not required, will be normalized)
 */
export function computeProjectProgressWeighted(project: Partial<Project> | null | undefined, weights?: Partial<Record<string, number>>): number {
  const tasks: Task[] = (project?.tasks as Task[]) || [];
  if (!Array.isArray(tasks) || tasks.length === 0) return 0;

  const w = { ...defaultPhaseWeights, ...(weights || {}) } as Record<string, number>;
  const totalWeight = Object.values(w).reduce((s, n) => s + (Number(n) || 0), 0) || 100;

  // bucket tasks into phases using same normalization used in other UI code
  const buckets: Record<string, number[]> = { Conception: [], Développement: [], 'Test/Correction': [], Déploiement: [] };
  const mapPhaseLabel = (raw: string) => {
    const s = (raw || '').toString().toLowerCase();
    if (s.includes('concep') || s.includes('design')) return 'Conception';
    if (s.includes('dev') || s.includes('dévelop') || s.includes('developp')) return 'Développement';
    if (s.includes('test') || s.includes('corr') || s.includes('correction')) return 'Test/Correction';
    if (s.includes('déploy') || s.includes('deploy') || s.includes('deploi')) return 'Déploiement';
    return 'Conception'; // fallback to conception for unknown phases to avoid empty buckets
  };

  tasks.forEach((t: Task) => {
    const phase = mapPhaseLabel((t.phase as string) || (t as any).phaseRaw || '');
    const prog = Number(t.progress || 0);
    if (!buckets[phase]) buckets[phase] = [];
    buckets[phase].push(prog);
  });

  const avg = (arr: number[]) => (arr.length ? arr.reduce((s, n) => s + n, 0) / arr.length : 0);

  const phaseAvgs = {
    conception: avg(buckets['Conception'] || []),
    development: avg(buckets['Développement'] || []),
    testing: avg(buckets['Test/Correction'] || []),
    deployment: avg(buckets['Déploiement'] || []),
  } as Record<string, number>;

  // Only consider weights for phases that actually have tasks to avoid empty-phase bias
  const phaseHasTasks = {
    conception: (buckets['Conception'] || []).length > 0,
    development: (buckets['Développement'] || []).length > 0,
    testing: (buckets['Test/Correction'] || []).length > 0,
    deployment: (buckets['Déploiement'] || []).length > 0,
  };
  const activeWeight = (phaseHasTasks.conception ? (Number(w.conception) || 0) : 0)
    + (phaseHasTasks.development ? (Number(w.development) || 0) : 0)
    + (phaseHasTasks.testing ? (Number(w.testing) || 0) : 0)
    + (phaseHasTasks.deployment ? (Number(w.deployment) || 0) : 0);

  const denom = activeWeight || totalWeight || 100;
  const weightedSum = (Number(phaseAvgs.conception || 0) * (phaseHasTasks.conception ? (Number(w.conception) || 0) : 0)
    + Number(phaseAvgs.development || 0) * (phaseHasTasks.development ? (Number(w.development) || 0) : 0)
    + Number(phaseAvgs.testing || 0) * (phaseHasTasks.testing ? (Number(w.testing) || 0) : 0)
    + Number(phaseAvgs.deployment || 0) * (phaseHasTasks.deployment ? (Number(w.deployment) || 0) : 0)) / denom;

  return Math.round(weightedSum);
}

export function computeTimeConsumed(project: any): number {
  // Base planned dates
  const p = project as Partial<Project> | undefined | null;
  const plannedStartVal = p?.plannedStartDate || p?.planned_start_date;
  const plannedEndVal = p?.plannedEndDate || p?.planned_end_date;
  if (!plannedStartVal) return 0;

  const start = new Date(plannedStartVal);
  if (isNaN(start.getTime())) return 0;

  // Choose effective end date: planned end, extended by the latest slippage if present
  let effectiveEnd: Date | null = null;
  const baseEnd = plannedEndVal ? new Date(plannedEndVal) : null;
  if (baseEnd && !isNaN(baseEnd.getTime())) effectiveEnd = baseEnd;

  // If slippages exist, pick the max new end date (latest)
  const slippages = (p?.slippages as Slippage[]) || [];
  if (Array.isArray(slippages) && slippages.length > 0) {
    let latest: Date | null = null;
    slippages.forEach((s: Slippage) => {
      const raw = s.newEndDate || s.new_end || s.newEnd; // support multiple casings
      if (!raw) return;
      const d = new Date(raw);
      if (isNaN(d.getTime())) return;
      if (latest === null || d.getTime() > latest.getTime()) latest = d;
    });
    if (latest) {
      if (!effectiveEnd || latest.getTime() > effectiveEnd.getTime()) effectiveEnd = latest;
    }
  }

  if (!effectiveEnd) return 0; // cannot compute without an end

  const now = new Date();
  if (now < start) return 0;
  if (now > effectiveEnd) return 100;
  const totalDuration = Math.max(1, effectiveEnd.getTime() - start.getTime());
  const elapsed = Math.max(0, now.getTime() - start.getTime());
  return Math.round((elapsed / totalDuration) * 100);
}

export function getOverdueTasks(project: any): number {
  const tasks: Task[] = (project?.tasks as Task[]) || [];
  const now = new Date();
  return tasks.filter((task: any) => {
    if (!task) return false;
    const dueVal = task.dueDate || task.due_date;
    if (!dueVal) return false;
    const due = new Date(dueVal);
    const progress = Number(task.progress || 0);
    if (progress < 100 && due < now) return true;
    const endVal = task.actualEndDate || task.actual_end_date;
    if (progress >= 100 && endVal) {
      const end = new Date(endVal);
      return end > due;
    }
    return false;
  }).length;
}

/**
 * Compute project delay in days.
 * Definition: if there are slippages, use the latest slippage new end date; else use planned end date.
 * Delay = max(0, floor((today - effectiveEnd) in days)). If today is before or equal to effective end, returns 0.
 */
export function computeDelayDays(project: Partial<Project> | null | undefined): number {
  const p = project as Partial<Project> | undefined | null;
  const plannedEndVal = p?.plannedEndDate || p?.planned_end_date;
  const actualEndVal = p?.actualEndDate || p?.actual_end_date || p?.endDate || p?.end_date || p?.completedAt || p?.completed_at;

  // Determine effective reference end date: latest slippage new end if present, else planned end
  let effectiveEnd: Date | null = null;
  const slippages = (p?.slippages as Slippage[]) || [];
  if (Array.isArray(slippages) && slippages.length > 0) {
    let latest: Date | null = null;
    slippages.forEach((s:any) => {
      const raw = s.newEndDate || s.new_end || (s as Slippage).newEnd; // multiple casings
      if (!raw) return;
      const d = new Date(raw);
      if (isNaN(d.getTime())) return;
      if (latest === null || d.getTime() > latest.getTime()) latest = d;
    });
    if (latest) effectiveEnd = latest;
  }
  if (!effectiveEnd && plannedEndVal) {
    const pe = new Date(plannedEndVal);
    if (!isNaN(pe.getTime())) effectiveEnd = pe;
  }

  if (!effectiveEnd) return 0;
  const dayMs = 1000 * 60 * 60 * 24;

  // If project is finished, compute delay against actual end date
  if (actualEndVal) {
    const actualEnd = new Date(actualEndVal);
    if (!isNaN(actualEnd.getTime())) {
      const diffMs = actualEnd.getTime() - effectiveEnd.getTime();
      if (diffMs <= 0) return 0;
      return Math.floor(diffMs / dayMs);
    }
  }

  // Otherwise (ongoing project), compute delay vs today
  const now = new Date();
  const diffMs = now.getTime() - effectiveEnd.getTime();
  if (diffMs <= 0) return 0;
  return Math.floor(diffMs / dayMs);
}

export function getMinActualStartDate(project: any): string | null {
  const tasks: Task[] = (project?.tasks as Task[]) || [];
  let minTs: number | null = null;
  for (const t of tasks) {
    const v = (t && (t.actualStartDate || (t as any).actual_start_date)) || null;
    if (!v) continue;
    const d = new Date(v);
    if (isNaN(d.getTime())) continue;
    const ts = d.getTime();
    if (minTs === null || ts < minTs) minTs = ts;
  }
  return minTs !== null ? new Date(minTs).toISOString() : null;
}

// Persist the minimal actual_start_date from tasks into projects.actual_start_date
import supabase from './supabase';
export async function persistMinActualStartDate(projectId: number | string | null) {
  if (!projectId) return null;
  try {
    const pid = Number(projectId);
    // find earliest non-null actual_start_date for tasks in this project
    const { data: rows, error: selectErr } = await supabase
      .from('tasks')
      .select('actual_start_date')
      .eq('project_id', pid)
      .not('actual_start_date', 'is', null)
      .order('actual_start_date', { ascending: true })
      .limit(1);
    if (selectErr) {
      console.warn('persistMinActualStartDate: failed to query tasks', selectErr);
      return null;
    }
    const min = (rows && rows[0] && rows[0].actual_start_date) ? rows[0].actual_start_date : null;
    const { error: updErr } = await supabase
      .from('projects')
      .update({ actual_start_date: min })
      .eq('id', pid);
    if (updErr) console.warn('persistMinActualStartDate: failed to update project', updErr);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('project:actual_start_persisted', { detail: { projectId: pid, actualStartDate: min } }));
    return min;
  } catch (e) {
    console.warn('persistMinActualStartDate failed', e);
    return null;
  }
}
