import { useCallback, useEffect, useRef, useState } from 'react';
import { Project } from '../core/schema.ts';

interface State { project: Project | null; past: Project[]; future: Project[] }

/** Project state with undo, autosave to disk and live reload of edits made by an agent. */
export function useProject() {
  const [state, setState] = useState<State>({ project: null, past: [], future: [] });
  const [status, setStatus] = useState('');
  const rev = useRef('');
  const dirty = useRef<Project | null>(null);
  const saving = useRef(false);
  const timer = useRef<number>(undefined);
  const lastEdit = useRef({ key: '', at: 0 });

  const replace = useCallback((project: Project) => {
    setState((s) => ({ project, past: s.project ? [...s.past.slice(-99), s.project] : [], future: [] }));
  }, []);

  const pull = useCallback(async () => {
    const data = await (await fetch('/api/project')).json();
    if (data.error) return setStatus(data.error);
    if (data.rev === rev.current) return;
    rev.current = data.rev;
    dirty.current = null;
    lastEdit.current.key = '';
    replace(data.project);
    setStatus('');
  }, [replace]);

  const flush = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      while (dirty.current) {
        const project = dirty.current;
        dirty.current = null;
        const response = await fetch('/api/project', { method: 'PUT', body: JSON.stringify({ rev: rev.current, project }) });
        const data = await response.json();
        if (response.ok) { rev.current = data.rev; setStatus('Saved'); }
        else if (response.status === 409) {
          rev.current = data.rev;
          dirty.current = null;
          replace(data.project);
          setStatus('Changed by agent; reloaded. Undo restores your version.');
        } else setStatus(`Not saved: ${data.error}`);
      }
    } catch { setStatus('Not saved: editor server unreachable'); }
    finally { saving.current = false; }
  }, [replace]);

  const queue = useCallback((project: Project) => {
    dirty.current = project;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 250);
  }, [flush]);

  /** Edits sharing a `key` in quick succession (typing, dragging) become one undo step. */
  const edit = useCallback((change: (p: Project) => Project, key = '') => {
    const now = Date.now();
    const merge = key !== '' && lastEdit.current.key === key && now - lastEdit.current.at < 800;
    lastEdit.current = { key, at: now };
    setState((s) => {
      if (!s.project) return s;
      const parsed = Project.safeParse(change(s.project));
      if (!parsed.success) { setStatus(parsed.error.issues[0].message); return s; }
      queue(parsed.data);
      return { project: parsed.data, past: merge ? s.past : [...s.past.slice(-99), s.project], future: [] };
    });
  }, [queue]);

  const step = useCallback((direction: 'undo' | 'redo') => {
    lastEdit.current.key = '';
    setState((s) => {
      const from = direction === 'undo' ? s.past : s.future;
      const project = from.at(-1);
      if (!project || !s.project) return s;
      queue(project);
      return direction === 'undo'
        ? { project, past: s.past.slice(0, -1), future: [...s.future, s.project] }
        : { project, past: [...s.past, s.project], future: s.future.slice(0, -1) };
    });
  }, [queue]);

  useEffect(() => {
    void pull();
    const events = new EventSource('/api/events');
    events.onmessage = () => { if (!saving.current && !dirty.current) void pull(); };
    events.onopen = () => { if (!saving.current && !dirty.current) void pull(); };
    return () => events.close();
  }, [pull]);

  return { project: state.project, canUndo: state.past.length > 0, canRedo: state.future.length > 0, edit, step, status, setStatus };
}
