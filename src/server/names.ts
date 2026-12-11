/** The crew seat an agent speaks from: its own id if it gave one, else the default editor seat. */
export const seatOf = (members: { id: string; agent: string; inbox: boolean | number }[], agent?: string, by?: string) => by ?? members.find((m) => m.inbox && m.agent === agent)?.id ?? 'editor-1';

/** Plain names for the people and agents in a crew, shared by the studio and the command line. */
export function nameOf(id: string) {
  if (id === 'person') return 'You';
  if (id === 'all') return 'Everyone';
  if (id === 'agent') return 'Unnamed agent';
  const m = /^([a-z]+)(?:-(\d+))?$/.exec(id);
  if (!m) return id;
  const base = m[1] === 'crew' ? 'All-round agent' : m[1].charAt(0).toUpperCase() + m[1].slice(1);
  return m[2] && m[2] !== '1' ? `${base} ${m[2]}` : base;
}
