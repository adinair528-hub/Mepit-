import { redirect } from 'next/navigation';
import { getAuthUser } from '@/lib/auth';
import { loadActiveKpiFormulas, loadReadableProjects } from '@/lib/project-data';
import { KpiEngineClient } from './kpi-engine-client';

export default async function KpiEnginePage() {
  const user = await getAuthUser();
  if (!user) redirect('/login');
  const [projects, formulas] = await Promise.all([
    loadReadableProjects(user).catch(() => []),
    loadActiveKpiFormulas().catch(() => []),
  ]);
  return (
    <KpiEngineClient
      initialProjects={projects.filter((project) => project.status === 'approved')}
      initialFormulas={formulas}
    />
  );
}
