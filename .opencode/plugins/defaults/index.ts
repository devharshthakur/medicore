// Keep the `defaults` skill active in every MedCore session.
// Root sessions: pin it as a session instruction entry, so compaction never drops it.
// The key deliberately avoids the global `skill-attach` plugin's `skill.<id>` keys,
// which it replaces whenever a command runs. Subagent sessions: inject the skill into
// the system prompt on every request.

import { Plugin } from '@opencode/plugin';
import { dirname, isAbsolute } from 'node:path';

const SKILL_ID = 'defaults';
const MARKER = 'medcore.defaults';

export default Plugin.define({
  id: 'medcore.defaults',
  async setup(ctx) {
    const isChild = async (sessionID: string) =>
      Boolean((await ctx.session.get({ sessionID })).parentID);

    const skillContent = async () => {
      const { data } = await ctx.skill.list();
      return data.find((item) => item.id === SKILL_ID);
    };

    const formatSkill = (content: string, path: string) => {
      const body = content.replace(/^---\n[\s\S]*?\n---\n/, '').trim();
      return isAbsolute(path)
        ? `${body}\n\nBase directory for this skill: ${dirname(path)}\nRelative paths in this skill are relative to this base directory.`
        : body;
    };

    // Root sessions: pin on any prompt where the entry is missing (first prompt, or
    // after anything removed it).
    const promptHook = await ctx.session.hook('prompt', async (event) => {
      try {
        if (await isChild(event.sessionID)) return;
        const entries = await ctx.session.instructions.entry.list({
          sessionID: event.sessionID,
        });
        if (entries.some((entry) => entry.key === MARKER)) return;

        const skill = await skillContent();
        if (!skill) {
          console.error('medcore.defaults: skill not found', SKILL_ID);
          return;
        }
        await ctx.session.instructions.entry.put({
          sessionID: event.sessionID,
          key: MARKER,
          value: `# Skill: ${SKILL_ID}\n\n${formatSkill(skill.content, skill.path)}`,
        });
      } catch (error) {
        console.error('medcore.defaults: failed to pin skill', error);
      }
    });

    // Subagent sessions: inject the skill content into the system prompt on every request.
    const contextHook = await ctx.session.hook('context', async (event) => {
      if (event.system.some((part) => part.metadata?.[MARKER])) return;
      if (!(await isChild(event.sessionID))) return;

      const skill = await skillContent();
      if (!skill) return;

      event.system.push({
        type: 'text',
        text: `<skill_content name="${skill.name}">\n${formatSkill(skill.content, skill.path)}\n</skill_content>`,
        metadata: { [MARKER]: true },
      });
    });

    return async () => {
      await Promise.all([promptHook.dispose(), contextHook.dispose()]);
    };
  },
});
