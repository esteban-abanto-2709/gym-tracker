import http from 'k6/http';
import { check } from 'k6';

const API = __ENV.API_URL || 'http://api:4000';
const EXERCISE_ID = __ENV.EXERCISE_ID;

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    'http_req_duration{name:sheet}': ['p(95)>=0'],
    'http_req_duration{name:sessions}': ['p(95)>=0'],
    checks: ['rate==1'],
  },
};

export function setup() {
  if (!EXERCISE_ID) throw new Error('EXERCISE_ID is required');
  const res = http.post(
    `${API}/auth/login`,
    JSON.stringify({
      email: 'bench@gym-tracker.test',
      password: 'bench-password',
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (res.status !== 201) throw new Error(`login failed: ${res.status}`);
  return { token: res.cookies.token[0].value };
}

export default function ({ token }) {
  const params = (name) => ({
    headers: { Cookie: `token=${token}` },
    tags: { name },
  });
  const sheet = http.get(
    `${API}/workouts/sheet?exerciseId=${EXERCISE_ID}`,
    params('sheet'),
  );
  const sessions = http.get(`${API}/sessions`, params('sessions'));
  check(sheet, { 'sheet 200': (r) => r.status === 200 });
  check(sessions, { 'sessions 200': (r) => r.status === 200 });
}
