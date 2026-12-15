import { redirect } from 'next/navigation';
import { getAuthUser } from '@/lib/auth';
import { loadReadableProjects } from '@/lib/project-data';
import { RepositoryClient } from './repository-client';

export default async function RepositoryPage() {
  const user = await getAuthUser();
  if (!user) redirect('/login');
  const projects = await loadReadableProjects(user).catch(() => []);
  return <RepositoryClient initialProjects={projects} />;
}
