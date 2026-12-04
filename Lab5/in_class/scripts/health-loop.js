'use strict';

/**
 * Exercise 1 helper: call GET /health N times and print the pid of the worker
 * that answered each time. Under PM2 cluster mode with 4 instances you should
 * see up to 4 different pids.
 *
 * Usage: node scripts/health-loop.js [count] [url]
 */

const count = Number(process.argv[2] || 20);
const url = process.argv[3] || 'http://localhost:4000/api/v1/health';

(async () => {
  const pids = new Map();

  for (let i = 1; i <= count; i += 1) {
    try {
      const response = await fetch(url);
      const body = await response.json();
      pids.set(body.pid, (pids.get(body.pid) || 0) + 1);
      console.log(
        `#${String(i).padStart(2, '0')}  pid=${body.pid}  uptime=${Number(body.uptime).toFixed(2)}s`
      );
    } catch (error) {
      console.error(`#${i} request failed:`, error.message);
    }
  }

  console.log('\n--- Requests per worker ---');
  for (const [pid, hits] of pids) console.log(`pid ${pid}: ${hits} request(s)`);
  console.log(`Distinct workers that answered: ${pids.size}`);
})();
