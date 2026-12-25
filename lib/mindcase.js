import { createHash } from 'node:crypto';
const API = process.env.MINDCASE_API_URL || 'https://api.mindcase.co/v1';

export class Pending extends Error {}
export class OutOfCredits extends Error {}
export class ApiError extends Error {}

const sleep = ms => new Promise(r => setTimeout(r, ms));
function uuidFrom(text) {
  const h = createHash('sha256').update(text).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/**
 * Runs one Mindcase API and returns its rows. `stamp` ties retries of the same
 * request together, so asking again resumes the job instead of paying twice.
 */
export async function run(id, params, { stamp, deadline }) {
  const headers = {
    Authorization: `Bearer ${process.env.MINDCASE_API_KEY}`,
    'Content-Type': 'application/json',
  };
  const read = async r => {
    const j = await r.json().catch(() => ({}));
    if (r.status === 402) throw new OutOfCredits('Mindcase balance is empty');
    if (r.status === 429 || (!r.ok && j.error?.retryable)) return { retry: true };
    if (!r.ok) throw new ApiError(`${id}: ${r.status} ${j.error?.code || ''} ${j.error?.message || ''}`);
    return j;
  };
  const left = () => deadline - Date.now();
  const request = async (path, options) => {
    if (left() < 1500) throw new Pending();
    try {
      return await read(await fetch(API + path, { ...options, headers: { ...headers, ...options?.headers }, signal: AbortSignal.timeout(left()) }));
    } catch (e) {
      if (e.name === 'TimeoutError') throw new Pending();
      throw e;
    }
  };
  const start = () => request(
    `/data/${id}/run?wait=true&wait_timeout=${Math.max(1, Math.min(25, Math.floor(left() / 1000) - 3))}`,
    { method: 'POST', headers: { 'Idempotency-Key': uuidFrom(id + JSON.stringify(params) + stamp) }, body: JSON.stringify({ params }) });

  let j = await start();
  while (j.retry) { await sleep(2500); j = await start(); }
  const job = j.job_id;
  while (j.retry || j.status === 'queued' || j.status === 'running') {
    await sleep(2000);
    j = await request(`/jobs/${encodeURIComponent(job)}/results`);
  }
  if (j.status === 'rejected_balance') throw new OutOfCredits('Mindcase balance is empty');
  if (j.status !== 'completed') throw new ApiError(`${id}: ${j.status} ${j.error_code || ''}`);
  return j.data || [];
}
