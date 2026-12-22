import type { UnfinishedService } from '@/pages/rollout-list/api/rollouts';
import { Alert } from '@cloudscape-design/components';
import routing from '@routing';
import { Link } from 'react-router';

function stateOf(service: UnfinishedService): string {
  if (service.stopped) {
    return service.pending ? 'stopped, files may be half-written' : 'stopped';
  }
  return 'files are written, the process may be older';
}

/** What one-off runs have left behind: no rollout from git shows it. */
export default function UnfinishedAlert({ services }: { services: UnfinishedService[] }) {
  const isStopped = services.some((service) => service.stopped);
  const runs = [...new Set(services.map((service) => service.runId))];
  return (
    <Alert
      type={isStopped ? 'error' : 'warning'}
      header={isStopped ? 'A one-off rollout has left services stopped' : 'A one-off rollout is not finished'}
    >
      {runs.map((runId) => {
        const ofRun = services.filter((service) => service.runId === runId);
        return (
          <div key={runId}>
            <Link to={routing.rolloutRun.replace(':runId', runId)}>{ofRun[0].runTitle}</Link>
            {': '}
            {ofRun.map((service) => `${service.appName} on ${service.host} — ${stateOf(service)}`).join('; ')}
          </div>
        );
      })}
    </Alert>
  );
}
