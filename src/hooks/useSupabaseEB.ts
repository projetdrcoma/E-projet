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
    // Normalize incoming projectId to a positive integer or null
    const normalizeId = (val: any): number | null => {
      if (val === null || val === undefined) return null;
      const n = typeof val === 'number' ? val : Number(val);
      if (!Number.isFinite(n) || Number.isNaN(n)) return null;
      return n > 0 ? Math.trunc(n) : null;
    };

    const normalizedProjectId = normalizeId(payload.projectId as any);

    const toSend: any = {
      title: payload.title,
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
      project_id: normalizedProjectId,
    };
    // Debug: log payload sent to Supabase
    console.debug('[useSupabaseEB] createEB -> payload:', toSend);

    // Validate project_id exists if provided (avoid FK violation)
    if (toSend.project_id !== null && toSend.project_id !== undefined) {
      try {
        const { data: existingProject, error: checkError } = await supabase
          .from('projects')
          .select('id')
          .eq('id', toSend.project_id)
          .maybeSingle();
        
        if (checkError) {
          console.error('[useSupabaseEB] Error checking project existence:', checkError);
          throw new Error(`Erreur lors de la vérification du projet: ${checkError.message}`);
        }
        
        if (!existingProject) {
          throw new Error(`Le projet avec l'ID ${toSend.project_id} n'existe pas. Veuillez sélectionner un projet valide.`);
        }
        
        console.debug('[useSupabaseEB] Project validation OK, project exists:', existingProject);
      } catch (err: any) {
        console.error('[useSupabaseEB] Project validation failed:', err);
        throw err;
      }
    }

    // Insert first without requesting the related project in the same call.
    const { data: insertData, error: insertError } = await supabase
      .from('ebs')
      .insert([toSend])
      .select()
      .single();

    console.debug('[useSupabaseEB] createEB <- insert response:', { insertData, insertError });
    if (insertError) {
      console.error('[useSupabaseEB] createEB insert error', insertError);
      console.debug('Error details:', (insertError as any).details, (insertError as any).hint);
      throw insertError;
    }

    // If a project_id was provided, fetch the project separately (avoid cross-table select during insert)
    let projectRelation: any = null;
    try {
      if (insertData && insertData.project_id) {
        const { data: proj } = await supabase.from('projects').select('id, name').eq('id', insertData.project_id).maybeSingle();
        projectRelation = proj || null;
      }
    } catch (e) {
      console.warn('Could not fetch related project after insert:', e);
    }

    const normalized = camelizeKeys<any>({ ...insertData, project: projectRelation });
    setItems(prev => [
      { ...normalized, project: normalized.project ? { id: normalized.project.id, name: normalized.project.name } : null },
      ...prev,
    ] as EB[]);
    return normalized as EB;
  };

  const updateEB = async (id: string, patch: any) => {
    const toSend: any = {
      title: patch.title || patch.title,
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
    // Debug: log patch sent to Supabase
    console.debug('[useSupabaseEB] updateEB -> id:', id, 'patch:', toSend);

    const { data, error } = await supabase
      .from('ebs')
      .update(toSend)
      .eq('id', id)
      .select('*, project:projects(id,name)')
      .single();

    // Debug: log server response
    console.debug('[useSupabaseEB] updateEB <- response:', { data, error });

    if (error) {
      console.error('[useSupabaseEB] updateEB error', error);
      throw error;
    }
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
