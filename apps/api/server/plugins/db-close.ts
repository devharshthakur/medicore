import { closeDatabase } from '@medcore/db';
import { definePlugin } from 'nitro';

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook('close', async () => {
    await closeDatabase(3);
  });
});
