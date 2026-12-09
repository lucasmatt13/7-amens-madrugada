import fs from 'fs';

const envPath = 'C:/Users/LUCAS/Downloads/Catalago/.env.local';
const env = Object.fromEntries(
  fs.readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i), l.slice(i + 1)];
    })
);

const base = env.COOLIFY_URL;
const tok = env.COOLIFY_TOKEN;
const h = {
  Authorization: 'Bearer ' + tok,
  Accept: 'application/json',
  'Content-Type': 'application/json'
};

async function api(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: h,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, text, json };
}

const serverUuid = 'tt3y38vh4xnmkqcxm2cn4gqw';
const destinationUuid = 'gczfgj8ybhhgfqnkl1lk2bgy';

console.log('1) Creating project...');
let projectUuid;
const existing = await api('GET', '/api/v1/projects');
const found = (existing.json || []).find((p) => p.name === 'poder');
if (found) {
  projectUuid = found.uuid;
  console.log('project exists', projectUuid);
} else {
  const created = await api('POST', '/api/v1/projects', {
    name: 'poder',
    description: '7 Amens da Madrugada - area de membros'
  });
  console.log('project create', created.status, created.text);
  projectUuid = created.json?.uuid;
  if (!projectUuid) process.exit(1);
}

console.log('2) Creating application...');
const appBody = {
  project_uuid: projectUuid,
  server_uuid: serverUuid,
  destination_uuid: destinationUuid,
  environment_name: 'production',
  git_repository: 'https://github.com/lucasmatt13/7-amens-madrugada.git',
  git_branch: 'main',
  build_pack: 'dockerfile',
  ports_exposes: '80',
  name: '7-amens-madrugada',
  description: 'PWA 7 Améns da Madrugada',
  domains: 'https://acesso.poderdaoracao.com',
  dockerfile_location: '/Dockerfile',
  is_force_https_enabled: true,
  health_check_enabled: true,
  health_check_path: '/',
  health_check_port: '80',
  health_check_method: 'GET',
  health_check_return_code: 200,
  health_check_scheme: 'http'
};

const createdApp = await api('POST', '/api/v1/applications/public', appBody);
console.log('app create', createdApp.status, createdApp.text);
const appUuid = createdApp.json?.uuid;
if (!appUuid) process.exit(1);

fs.writeFileSync(
  new URL('./coolify-app.json', import.meta.url),
  JSON.stringify({ projectUuid, appUuid, domain: 'https://acesso.poderdaoracao.com' }, null, 2)
);

console.log('2b) Persistent volume /app/data...');
const storages = await api('GET', `/api/v1/applications/${appUuid}/storages`);
const list = storages.json?.persistent_storages || [];
if (!list.some((s) => s.mount_path === '/app/data')) {
  const vol = await api('POST', `/api/v1/applications/${appUuid}/storages`, {
    type: 'persistent',
    name: 'amens-data',
    mount_path: '/app/data'
  });
  console.log('volume', vol.status, vol.text);
} else {
  console.log('volume already exists');
}

console.log('3) Deploying...');
const dep = await api('POST', `/api/v1/deploy?uuid=${appUuid}&force=true`);
console.log('deploy', dep.status, dep.text);
const deploymentUuid = dep.json?.deployments?.[0]?.deployment_uuid;
if (!deploymentUuid) {
  console.log('No deployment uuid; exiting with app created.');
  process.exit(0);
}

for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 10000));
  const st = await api('GET', `/api/v1/deployments/${deploymentUuid}`);
  const status = st.json?.status || st.text;
  console.log(new Date().toISOString().slice(11, 19), status);
  if (String(status).toLowerCase().includes('finished') || String(status).toLowerCase().includes('failed')) {
    break;
  }
}

const app = await api('GET', `/api/v1/applications/${appUuid}`);
console.log('FQDN', app.json?.fqdn);
console.log('STATUS', app.json?.status);
console.log('DONE', appUuid);
