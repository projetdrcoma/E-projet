export function computeProjectProgress(project: any): number {
  const tasks = project?.tasks || [];
  if (!Array.isArray(tasks) || tasks.length === 0) return 0;
  const totalProgress = tasks.reduce((sum: number, task: any) => sum + (Number(task.progress) || 0), 0);
  return Math.round(totalProgress / tasks.length);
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
