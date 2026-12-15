import { definePlugin } from 'nitro';

import { runExpiryScan, runReminderScan } from '#services/notifications.ts';

// Single-process scheduler (accepted limit: multi-instance deployments would
// need a shared queue). Runs reminder checks every minute and the expiry
// scan once per calendar day per process.
export default definePlugin((nitroApp) => {
  let lastExpiryDay = '';

  const tick = async () => {
    try {
      await runReminderScan();
    } catch {
      // Scan failures must not crash the API process.
    }
    const today = new Date().toISOString().slice(0, 10);
    if (today !== lastExpiryDay) {
      lastExpiryDay = today;
      try {
        await runExpiryScan();
      } catch {
        // Same guard as reminders.
      }
    }
  };

  const timer = setInterval(() => {
    void tick();
  }, 60_000);
  timer.unref?.();

  nitroApp.hooks.hook('close', async () => {
    clearInterval(timer);
  });
});
