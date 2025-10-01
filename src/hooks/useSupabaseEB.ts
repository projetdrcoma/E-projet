import { useEffect, useState } from 'react';
import supabase from '@/lib/supabase';
import { EB, EBStatus, EBRequestType } from '@/types/eb';
import { camelizeKeys } from '@/lib/utils';

export function useSupabaseEB() {
  const [items, setItems] = useState<EB[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchEBs = async () => {
    setLoading(true); setError(null);
    const { data, error } = await supabase
      .from('ebs')
      .select('*, project:projects(id,name)')
      .order('created_at', { ascending: false });
    if (error) setError(error.message);
    const list = camelizeKeys<any[]>(data || []).map((r:any) => ({
      ...r,
      project: r.project ? { id: r.project.id, name: r.project.name } : null,
    }));
    setItems(list as EB[]);
    setLoading(false);
  };

  const createEB = async (payload: Partial<EB>) => {
    const toSend: any = {
      department: payload.department,
      requester: payload.requester,
      description: payload.description,
      objective: payload.objective,
      impacted_tool: payload.impactedTool,
      impact_if_not_treated: payload.impactIfNotTreated,
      request_type: payload.requestType,
      status: payload.status ?? 'Soumise',
      validator_name: payload.validatorName,
      validator_role: payload.validatorRole,
      validation_date: payload.validationDate,
      submission_date: (payload as any).submissionDate,
      rejection_date: (payload as any).rejectionDate,
      implementation_date: (payload as any).implementationDate,
      project_id: payload.projectId ?? null,
    };
    const { data, error } = await supabase
      .from('ebs')
      .insert(toSend)
      .select('*, project:projects(id,name)')
      .single();
    if (error) throw error;
    const normalized = camelizeKeys<any>(data);
    setItems(prev => [
      { ...normalized, project: normalized.project ? { id: normalized.project.id, name: normalized.project.name } : null },
      ...prev,
    ] as EB[]);
    return normalized as EB;
  };

  const updateEB = async (id: string, patch: any) => {
    const toSend: any = {
      department: patch.department,
      requester: patch.requester,
      description: patch.description,
      objective: patch.objective,
      impacted_tool: patch.impacted_tool || patch.impactedTool,
      impact_if_not_treated: patch.impact_if_not_treated || patch.impactIfNotTreated,
      request_type: patch.request_type || patch.requestType,
      status: patch.status,
      validator_name: patch.validator_name || patch.validatorName,
      validator_role: patch.validator_role || patch.validatorRole,
      validation_date: patch.validation_date || patch.validationDate,
      submission_date: patch.submission_date || patch.submissionDate,
      rejection_date: patch.rejection_date || patch.rejectionDate,
      implementation_date: patch.implementation_date || patch.implementationDate,
      project_id: patch.project_id !== undefined ? patch.project_id : (patch.projectId ?? null),
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from('ebs')
      .update(toSend)
      .eq('id', id)
      .select('*, project:projects(id,name)')
      .single();
    if (error) throw error;
    const normalized = camelizeKeys<any>(data);
    setItems(prev => prev.map(it => it.id === id ? ({ ...normalized, project: normalized.project ? { id: normalized.project.id, name: normalized.project.name } : null }) : it) as EB[]);
    return normalized as EB;
  };

  const deleteEB = async (id: string) => {
    // Avoid 406 from PostgREST when no row is visible due to RLS by not requesting representation
    const { error } = await supabase
      .from('ebs')
      .delete()
      .eq('id', id);
    if (error) throw error;
    setItems(prev => prev.filter(it => String(it.id) !== String(id)) as EB[]);
    return { id } as any;
  };

  useEffect(() => { fetchEBs(); }, []);

  return { items, loading, error, fetchEBs, createEB, updateEB, deleteEB };
}
