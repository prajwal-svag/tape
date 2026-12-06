// Private song inbox: a-Shell uploads downloaded songs to a private GitHub repo
// ("tape-inbox"); Tape pulls them in by itself and then removes them from the inbox.
const API = 'https://api.github.com';
const REPO = 'tape-inbox';
const TOKEN_KEY = 'tape.inboxToken';
const OWNER_KEY = 'tape.inboxOwner';

export const inbox = {
  get token() { return localStorage.getItem(TOKEN_KEY) || ''; },
  set token(v) {
    localStorage.removeItem(OWNER_KEY);
    if (v) localStorage.setItem(TOKEN_KEY, v); else localStorage.removeItem(TOKEN_KEY);
  },
};

async function gh(path, opts = {}) {
  const res = await fetch(API + path, {
    ...opts,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${inbox.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.headers || {}),
    },
  });
  if (!res.ok) {
    const err = new Error(`GitHub answered ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res;
}

const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');

async function owner() {
  let o = localStorage.getItem(OWNER_KEY);
  if (!o) {
    o = (await (await gh('/user')).json()).login;
    localStorage.setItem(OWNER_KEY, o);
  }
  return o;
}

// Throws if the key is wrong or can't see the inbox repo.
export async function checkInbox() {
  const o = await owner();
  await gh(`/repos/${o}/${REPO}/contents/`);
  return o;
}

export async function listInbox() {
  const o = await owner();
  try {
    const items = await (await gh(`/repos/${o}/${REPO}/contents/inbox`)).json();
    return Array.isArray(items) ? items.filter((i) => i.type === 'file') : [];
  } catch (e) {
    if (e.status === 404) return []; // folder doesn't exist = empty inbox
    throw e;
  }
}

export async function fetchSong(item) {
  const o = await owner();
  const res = await gh(`/repos/${o}/${REPO}/contents/${encodePath(item.path)}`, { headers: { Accept: 'application/vnd.github.raw' } });
  return res.arrayBuffer();
}

export async function removeSong(item) {
  const o = await owner();
  await gh(`/repos/${o}/${REPO}/contents/${encodePath(item.path)}`, {
    method: 'DELETE',
    body: JSON.stringify({ message: `Imported ${item.name}`, sha: item.sha }),
  });
}

// Start the inbox's history over, so songs that were already imported
// don't keep taking up space in the repo.
export async function resetHistory() {
  const o = await owner();
  const post = async (path, body, method = 'POST') => (await gh(`/repos/${o}/${REPO}${path}`, { method, body: JSON.stringify(body) })).json();
  const tree = await post('/git/trees', {
    tree: [{ path: 'README.md', mode: '100644', type: 'blob', content: '# Tape inbox\n\nSongs wait here until Tape imports them.\n' }],
  });
  const commit = await post('/git/commits', { message: 'Empty inbox', tree: tree.sha, parents: [] });
  await post('/git/refs/heads/main', { sha: commit.sha, force: true }, 'PATCH');
}

// Puts a debug log next to the inbox (logs/), for troubleshooting.
export async function uploadLog(text) {
  const o = await owner();
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  await gh(`/repos/${o}/${REPO}/contents/logs/debug-${Date.now()}.txt`, {
    method: 'PUT',
    body: JSON.stringify({ message: 'Debug log', content: btoa(bin) }),
  });
}

// a-Shell adds "<time>__" to the front of each name to keep them unique.
export const originalName = (name) => name.replace(/^\d+__/, '');
