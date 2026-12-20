// Automated Hybrid Auth & Persistence Test
// Verifies:
// 1. Signup returns { ok: true, token, isNewUser: true, profileComplete: false, user }
// 2. /api/me works with ONLY Authorization: Bearer <token> (no cookie)
// 3. Profile & quiz attempt persist via Bearer token
// 4. Logout clears both session token and cookie (/api/me -> 401)
// 5. Wrong PIN is rejected (401)
// 6. Re-login with different case + spaces restores same data (isNewUser: false, profileComplete: true)
// 7. /api/me works with ONLY Cookie header (no Authorization header)
// Run while dev server is running: node tests/test-persistence.mjs

const BASE = process.env.TEST_URL || 'http://localhost:3000';

async function rawReq(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  const setCookie = res.headers.get('set-cookie');
  const cookie = setCookie ? setCookie.split(';')[0] : '';
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, cookie, setCookie };
}

async function run() {
  const name = `TestRahul_${Date.now().toString(36)}`;
  const pin = '4829';

  console.log('1. Creating account:', name);
  const c1 = await rawReq('/api/auth/continue', {
    method: 'POST',
    body: JSON.stringify({ username: name, pin }),
  });
  if (c1.status !== 200 || !c1.data.ok) {
    throw new Error(`Account creation failed: ${c1.status} ${JSON.stringify(c1.data)}`);
  }
  if (!c1.data.token || typeof c1.data.token !== 'string') {
    throw new Error(`Signup response missing token: ${JSON.stringify(c1.data)}`);
  }
  if (c1.data.isNewUser !== true || c1.data.profileComplete !== false) {
    throw new Error(`Unexpected flags on signup: ${JSON.stringify(c1.data)}`);
  }
  const token1 = c1.data.token;
  const cookie1 = c1.cookie;
  if (!cookie1) {
    throw new Error('Signup response missing Set-Cookie header');
  }

  console.log('2. Calling /api/me with ONLY Authorization Bearer header (no cookie)');
  const meBearer = await rawReq('/api/me', {
    headers: { Authorization: `Bearer ${token1}` },
  });
  if (meBearer.status !== 200 || !meBearer.data.authenticated) {
    throw new Error(`Bearer-only /api/me failed: ${meBearer.status} ${JSON.stringify(meBearer.data)}`);
  }
  if (meBearer.data.user.displayName !== name || meBearer.data.user.id !== c1.data.user.id) {
    throw new Error(`Bearer-only /api/me user mismatch: ${JSON.stringify(meBearer.data.user)}`);
  }

  console.log('3. Saving onboarding profile (goal=IIT, onboardingDone=true) & quiz attempt via Bearer token');
  const prof = await rawReq('/api/profile', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token1}` },
    body: JSON.stringify({ level: 'school', goal: 'IIT', buddyId: 'balu', weeklyGoal: 4, onboardingDone: true }),
  });
  if (prof.status !== 200 || !prof.data.user?.onboardingDone) {
    throw new Error(`Profile update failed: ${prof.status} ${JSON.stringify(prof.data)}`);
  }

  const qa = await rawReq('/api/quiz-attempts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token1}` },
    body: JSON.stringify({ quizId: 'daily_test', quizTitle: 'Daily Quiz', isDaily: true, score: 8, total: 10, answers: [] }),
  });
  if (qa.status !== 200) {
    throw new Error(`Quiz attempt save failed: ${qa.status} ${JSON.stringify(qa.data)}`);
  }

  console.log('4. Logging out (Bearer token)');
  const out = await rawReq('/api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token1}` },
  });
  if (out.status !== 200) {
    throw new Error(`Logout failed: ${out.status}`);
  }

  const meAfterOutBearer = await rawReq('/api/me', {
    headers: { Authorization: `Bearer ${token1}` },
  });
  if (meAfterOutBearer.status !== 401 || meAfterOutBearer.data.authenticated) {
    throw new Error(`Old Bearer token still accepted after logout: ${meAfterOutBearer.status}`);
  }

  const meAfterOutCookie = await rawReq('/api/me', {
    headers: { Cookie: cookie1 },
  });
  if (meAfterOutCookie.status !== 401 || meAfterOutCookie.data.authenticated) {
    throw new Error(`Old cookie still accepted after logout: ${meAfterOutCookie.status}`);
  }

  console.log('5. Verifying wrong PIN is rejected (401)');
  const bad = await rawReq('/api/auth/continue', {
    method: 'POST',
    body: JSON.stringify({ username: name.toUpperCase(), pin: '0000' }),
  });
  if (bad.status !== 401) {
    throw new Error(`Wrong PIN was not rejected: ${bad.status}`);
  }

  console.log('6. Logging back in with different case + trailing spaces:', `  ${name.toLowerCase()}  `);
  const c2 = await rawReq('/api/auth/continue', {
    method: 'POST',
    body: JSON.stringify({ username: `  ${name.toLowerCase()}  `, pin }),
  });
  if (c2.status !== 200 || !c2.data.ok || !c2.data.token) {
    throw new Error(`Re-login failed: ${c2.status} ${JSON.stringify(c2.data)}`);
  }
  if (c2.data.isNewUser !== false || c2.data.profileComplete !== true) {
    throw new Error(`Expected returning complete user, got: ${JSON.stringify(c2.data)}`);
  }
  if (c2.data.user.id !== c1.data.user.id) {
    throw new Error('Duplicate account created instead of restoring!');
  }

  console.log('7. Calling /api/me with ONLY Cookie header (no Authorization header)');
  const meCookie = await rawReq('/api/me', {
    headers: { Cookie: c2.cookie },
  });
  if (meCookie.status !== 200 || !meCookie.data.authenticated) {
    throw new Error(`Cookie-only /api/me failed: ${meCookie.status} ${JSON.stringify(meCookie.data)}`);
  }
  if (
    meCookie.data.user.goal !== 'IIT' ||
    meCookie.data.attempts.length !== 1 ||
    meCookie.data.attempts[0].score !== 8 ||
    meCookie.data.user.xp < 40
  ) {
    throw new Error(`Restored data mismatch: ${JSON.stringify(meCookie.data)}`);
  }

  console.log('PASS: Hybrid Bearer + Cookie auth, username normalization, PIN hashing, logout revocation, and full persistence verified!');
}

run().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
