import type { AuthUser } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase-server';
import { TEAM_VISIBLE_STATUSES } from '@/lib/project-access';
import {
  LEGACY_PROJECT_COLUMNS,
  getProjectReadColumns,
  normalizeProjectSchema,
  recordProjectSchemaResult,
} from '@/lib/project-schema-compat';
import type { KpiFormula, Project } from '@/types';

/**
 * Load every project the given user is allowed to read.
 * Mirrors the access rules used by GET /api/projects.
 */
export async function loadReadableProjects(user: AuthUser): Promise<Project[]> {
  const admin = getSupabaseAdmin();
  const buildQuery = (columns: string) => {
    let query = admin.from('projects').select(columns);
    if (user.role !== 'admin') {
      query = query.or(
        'submitted_by.eq.' + user.dbUserId + ',status.in.(' + TEAM_VISIBLE_STATUSES.join(',') + ')',
      );
    }
    return query.order('created_at', { ascending: false });
  };

  let result = await buildQuery(getProjectReadColumns());
  if (recordProjectSchemaResult(result.error)) result = await buildQuery(LEGACY_PROJECT_COLUMNS);
  if (result.error) throw result.error;

  return (result.data ?? []).map((project) =>
    normalizeProjectSchema(project as unknown as Record<string, unknown>),
  ) as unknown as Project[];
}

export async function loadActiveKpiFormulas(): Promise<KpiFormula[]> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('kpi_formulas')
    .select('*')
    .eq('is_active', true)
    .order('category', { ascending: true });
  if (error) throw error;
  return (data ?? []) as KpiFormula[];
}
