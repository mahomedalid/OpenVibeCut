import { nameOf } from './names.ts';

// Who a message is for. Shared by the studio (to say so before sending) and the server (to deliver it).
export interface Seat { id: string; roles: string[]; online: boolean; task: number | null }
const ROLE_NAMES = ['writer', 'director', 'builder', 'editor', 'critic'];
// For a change to the video, the roles best placed to make it come first.
const PREFERENCE = ['editor', 'builder', 'director', 'writer', 'critic'];

/** Only names that exist count, so an "@handle" meant as on-screen text stays text. */
export function mentions(text: string, seats: Seat[]) {
  const found: string[] = [];
  for (const m of text.matchAll(/(?<![\w@.])@([a-z]+(?:-\d+)?)(?![\w-])/gi)) {
    let name = m[1].toLowerCase();
    if (name === 'everyone') name = 'all';
    if ((name === 'all' || ROLE_NAMES.includes(name) || seats.some((s) => s.id === name)) && !found.includes(name)) found.push(name);
  }
  return found;
}

export interface Route { broadcast: boolean; target: string | null; role: string; told: string[] }
/** A change request has exactly one doer, so several agents never make the same edit. */
export function route(text: string, seats: Seat[]): Route {
  const named = mentions(text, seats);
  if (named.includes('all')) return { broadcast: true, target: null, role: '', told: ['all'] };
  const online = seats.filter((s) => s.online);
  const rank = (s: Seat) => Math.min(...s.roles.map((r) => PREFERENCE.indexOf(r)));
  const best = (list: Seat[]) => [...list].sort((a, b) => Number(a.task !== null) - Number(b.task !== null) || rank(a) - rank(b) || a.id.localeCompare(b.id))[0];
  const roleOf = (s: Seat) => PREFERENCE.find((r) => s.roles.includes(r))!;
  const [first, ...told] = named;
  if (first && ROLE_NAMES.includes(first)) {
    const pick = best(online.filter((s) => s.roles.includes(first)));
    return { broadcast: false, target: null, role: first, told: pick ? told.filter((t) => t !== pick.id) : told };
  }
  const pick = first ? seats.find((s) => s.id === first)! : best(online);
  return { broadcast: false, target: pick?.id ?? null, role: pick ? roleOf(pick) : 'editor', told };
}

export const namesOf = (list: string) => list.split(',').map(nameOf).join(', ');

/** One sentence on what will happen when this is sent. */
export function preview(text: string, seats: Seat[]) {
  const r = route(text, seats);
  if (r.broadcast) return 'Tells every agent. Nobody is assigned to edit.';
  const seat = seats.find((s) => s.id === r.target);
  const doer = r.target ? nameOf(r.target) : `The first free ${r.role}`;
  const wait = seat && !seat.online ? ' (not connected, so another agent with that role may take it)' : seat && seat.task !== null ? ' after the current task' : '';
  const nobody = !r.target && !seats.some((s) => s.online && s.roles.includes(r.role)) ? ` No ${r.role} is connected yet.` : '';
  return `${doer} will do it${wait}.${r.told.length ? ` Also tells ${namesOf(r.told.join(','))}.` : ''}${nobody}`;
}
