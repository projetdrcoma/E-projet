export function computeProjectProgress(project: any): number {
  const tasks = project?.tasks || [];
  if (!Array.isArray(tasks) || tasks.length === 0) return 0;
  const totalProgress = tasks.reduce((sum: number, task: any) => sum + (Number(task.progress) || 0), 0);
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
export function computeProjectProgressWeighted(project: any, weights?: Partial<Record<string, number>>): number {
  const tasks = project?.tasks || [];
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

  tasks.forEach((t: any) => {
    const phase = mapPhaseLabel(t.phase || t.phaseRaw || '');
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

  // weighted sum normalized to 100
  const weightedSum = (Number(phaseAvgs.conception || 0) * (Number(w.conception) || 0)
    + Number(phaseAvgs.development || 0) * (Number(w.development) || 0)
    + Number(phaseAvgs.testing || 0) * (Number(w.testing) || 0)
    + Number(phaseAvgs.deployment || 0) * (Number(w.deployment) || 0)) / (totalWeight || 100);

  return Math.round(weightedSum);
}

export function computeTimeConsumed(project: any): number {
  const plannedStartVal = project?.plannedStartDate || project?.planned_start_date;
  const plannedEndVal = project?.plannedEndDate || project?.planned_end_date;
  if (!plannedStartVal || !plannedEndVal) return 0;
  const now = new Date();
  const start = new Date(plannedStartVal);
  const end = new Date(plannedEndVal);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return 0;
  if (now < start) return 0;
  if (now > end) return 100;
  const totalDuration = end.getTime() - start.getTime();
  const elapsed = now.getTime() - start.getTime();
  return Math.round((elapsed / totalDuration) * 100);
}

export function getOverdueTasks(project: any): number {
  const tasks = project?.tasks || [];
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

export function getMinActualStartDate(project: any): string | null {
  const tasks = project?.tasks || [];
  let minTs: number | null = null;
  for (const t of tasks) {
    const v = (t && (t.actualStartDate || t.actual_start_date)) || null;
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
