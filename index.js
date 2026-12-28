/* dsh-blocks host half: register the bundled generation guide as a runtime skill,
 * and keep a short always-on trigger in the system prompt so structured replies
 * appear natively without the model having to remember to invoke a skill.
 * The rendering lives entirely in the client half (client.js). */
import { readFileSync } from 'node:fs';
import { readSettings, registerSettingsApi } from './src/settings-api.mjs';

export const inject = ['skills', 'systemPrompt'];

const SKILL_URL = new URL('./guides/SKILL.md', import.meta.url);
const SKILL_DESCRIPTION = 'When a chat reply needs a compact structured visual block (callout, metrics, chart, comparison, timeline, steps, progress bars, key-value facts, four-quadrant matrix, or an enhanced table) in the dsh-blocks format.';
const SKILL_WHEN = 'Use when a reply would be clearer with a small structured block: a highlighted conclusion, two to six key numbers, a short trend, a two-option comparison, a short timeline or numbered procedure, progress toward a goal, key-value facts, a 2x2 decision matrix, or a captioned table that needs to scroll on phones.';

/* Kept small on purpose: full syntax lives in the dsh-blocks skill, which the
 * model can load on demand. Two high-frequency mistakes are called out here
 * because they account for nearly all renderer fallbacks. */
const TRIGGER_SECTION = `Structured reply blocks (dsh-blocks):
When a chat reply is mainly a highlighted conclusion, 2–6 key numbers, a short trend, a two-option comparison, a short timeline or numbered procedure, progress toward a goal, a 2x2 matrix, key-value facts, or a captioned table, put the main payload in ONE \`\`\`dsh-block fenced block instead of a long Markdown wall.
Syntax: first line \`type: <callout|metrics|chart|compare|timeline|steps|progress|facts|matrix|table>\` followed by that type's YAML fields, then close the fence. Only \`callout\` and \`table\` have a \`---\` separator before their body; all other types must NOT contain \`---\`. Keep to at most 12 blocks per reply and stay within each type's item/character limits. Load the \`dsh-blocks\` skill for exact fields before composing a complex block.`;

function triggerText(settings) {
  const types = settings.enabledBlocks.join('|');
  return TRIGGER_SECTION
    .replace('<callout|metrics|chart|compare|timeline|steps|progress|facts|matrix|table>', `<${types}>`)
    .replace('at most 12 blocks', `at most ${settings.maxBlocksPerReply} blocks`);
}

function loadSkillContent() {
  // Read on every apply: the guide can change on disk while this module instance stays cached.
  try {
    const raw = readFileSync(SKILL_URL, 'utf8');
    return raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
  } catch (error) {
    return '';
  }
}

/**
 * Register dsh-blocks' bundled skill when the host exposes the skills service.
 * A profile without that service simply gets no skill: the client renderer does not depend on it.
 */
export function apply(ctx) {
  try {
    if (!ctx || typeof ctx.inject !== 'function') return;
    registerSettingsApi(ctx);
    const settings = readSettings();
    ctx.inject(['skills'], (scoped) => {
      const content = loadSkillContent();
      if (!settings.installSkill || !content || !scoped.skills || typeof scoped.skills.register !== 'function') return;
      scoped.effect(() => scoped.skills.register({
        name: 'dsh-blocks',
        description: SKILL_DESCRIPTION,
        whenToUse: SKILL_WHEN,
        source: 'bundled',
        path: 'guides/SKILL.md',
        content,
        invocation: { modelInvocable: true, userInvocable: true },
      }), 'dsh-blocks: bundled generation guide');
    });
    ctx.inject(['systemPrompt'], (scoped) => {
      const systemPrompt = scoped.systemPrompt;
      if (!settings.injectTrigger || !systemPrompt || typeof systemPrompt.section !== 'function') return;
      scoped.effect(() => systemPrompt.section({
        name: 'ui:dsh-blocks-trigger',
        order: typeof systemPrompt.getSectionOrder === 'function'
          ? systemPrompt.getSectionOrder('DELIVERABLE_FILE_REFERENCES') - 1
          : 8999,
        text: triggerText(settings),
        retirement: 'The instructions for ui:dsh-blocks-trigger no longer apply.',
      }), 'dsh-blocks: always-on structured reply trigger');
    });
  } catch (error) {
    try { console.error('dsh-blocks: host apply failed', error); } catch (ignored) { /* noop */ }
  }
}
