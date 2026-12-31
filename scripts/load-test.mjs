// Simulates signed-in users browsing at the same time (SRS NFR-3 and NFR-19).
// Point it at a local or staging copy, never at production.
//
//   LOAD_EMAIL=... LOAD_PASSWORD=... node scripts/load-test.mjs
//
// Optional: LOAD_URL (default http://localhost:4000), LOAD_USERS (50), LOAD_SECONDS (30).
// One sign-in is shared by all users, so raise RATE_LIMIT_MAX on the target first.
const base = (process.env.LOAD_URL ?? "http://localhost:4000").replace(/\/$/, "");
const users = Number(process.env.LOAD_USERS ?? 50);
const seconds = Number(process.env.LOAD_SECONDS ?? 30);
const { LOAD_EMAIL: email, LOAD_PASSWORD: password } = process.env;
if (!email || !password) {
  console.error("Set LOAD_EMAIL and LOAD_PASSWORD to a business owner's test account.");
  process.exit(2);
}

const TARGETS_MS = {
  "/products?search=product&pageSize=50": 2000,
  "/stock": 3000,
  "/orders?pageSize=50": 3000,
  "/dashboard/summary": 3000,
  "/reports/sales": 3000,
};

const login = await fetch(`${base}/api/v1/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email, password }),
});
if (!login.ok) {
  console.error(`Sign-in failed (${login.status}).`);
  process.exit(2);
}
const cookies = new Map();
const remember = (response) => {
  for (const cookie of response.headers.getSetCookie()) {
    const [pair] = cookie.split(";");
    cookies.set(pair.slice(0, pair.indexOf("=")), pair);
  }
};
remember(login);

const results = Object.fromEntries(Object.keys(TARGETS_MS).map((path) => [path, []]));
let errors = 0;
const until = Date.now() + seconds * 1000;

async function browse(user) {
  const paths = Object.keys(TARGETS_MS);
  for (let step = user; Date.now() < until; step += 1) {
    const path = paths[step % paths.length];
    const started = performance.now();
    try {
      const response = await fetch(`${base}/api/v1${path}`, {
        headers: { Cookie: [...cookies.values()].join("; ") },
      });
      await response.arrayBuffer();
      remember(response);
      if (response.ok) results[path].push(performance.now() - started);
      else errors += 1;
    } catch {
      errors += 1;
    }
    // People read the screen before opening the next one.
    await new Promise((resolve) => setTimeout(resolve, 500 + Math.random() * 1000));
  }
}
await Promise.all(Array.from({ length: users }, (_, user) => browse(user)));

let failed = errors > 0;
const at = (sorted, share) => Math.round(sorted[Math.ceil(sorted.length * share) - 1] ?? NaN);
console.log(`${users} users for ${seconds} s, ${errors} failed requests`);
console.table(
  Object.entries(results).map(([path, times]) => {
    times.sort((a, b) => a - b);
    const slowest = at(times, 1);
    if (!(slowest <= TARGETS_MS[path])) failed = true;
    return {
      path,
      requests: times.length,
      "median ms": at(times, 0.5),
      "p95 ms": at(times, 0.95),
      "slowest ms": slowest,
      "target ms": TARGETS_MS[path],
    };
  }),
);
process.exit(failed ? 1 : 0);
