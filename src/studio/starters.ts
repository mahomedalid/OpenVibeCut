export const PROMPT = 'watch the studio inbox and handle my requests; after each one keep watching until I tell you to stop';
export type AgentKind = 'Claude Code' | 'Codex' | 'Other';
export const KINDS: AgentKind[] = ['Claude Code', 'Codex', 'Other'];

/** What the person pastes into their terminal to put their own agent on a project. */
export function startCommand(kind: AgentKind, folder: string, task = `read AGENTS.md, then ${PROMPT}`) {
  const quoted = task.replace(/(["\\$`])/g, '\\$1');
  if (kind === 'Other') return `In the folder "${folder}": ${task}.`;
  return `cd "${folder}" && ${kind === 'Codex' ? 'codex' : 'claude'} "${quoted}"`;
}
