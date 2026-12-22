import type { UnfinishedService } from '@/pages/rollout-list/api/rollouts';
import { Alert } from '@cloudscape-design/components';
import routing from '@routing';
import { Link } from 'react-router';

function stateOf(service: UnfinishedService): string {
  if (service.stopped) {
    return service.pending
      ? 'was told to stop and may still be stopped, its files may be half-written'
      : 'was told to stop and may still be stopped';
  }
  return 'files may be new, and the process older than them';
}

/** What one-off runs may have left behind: it is noted before the change itself, so "may" is all that is known. */
export default function UnfinishedAlert({ services }: { services: UnfinishedService[] }) {
  const isStopped = services.some((service) => service.stopped);
  const runs = [...new Set(services.map((service) => service.runId))];
  return (
    <Alert
      type={isStopped ? 'error' : 'warning'}
      header={isStopped ? 'A one-off rollout may have left services stopped' : 'A one-off rollout is not finished'}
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
