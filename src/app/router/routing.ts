const routing = {
  apps: '/',
  app: '/apps/:appName',
  rollouts: '/rollouts',
  // a rollout may be called `one-off` or `runs`, hence the prefix; `one-off` is a contract with links that agents build
  rollout: '/rollouts/git/:name',
  rolloutOneOff: '/rollouts/one-off',
  rolloutRun: '/rollouts/runs/:runId',
  services: '/services',
  service: '/services/:host/:serviceName',
  git: '/git',
  logs: '/logs',
  test: '/test',
  agents: '/dc-agents',
  agent: '/dc-agents/:name',
  commands: '/commands',
  commandCreate: '/commands/create',
  command: '/commands/:host/:name',
  commandEdit: '/commands/:host/:name/edit',
};

export default routing;
