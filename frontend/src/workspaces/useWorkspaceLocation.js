import { useSearchParams } from 'react-router-dom';

export default function useWorkspaceLocation(views, defaultView = 'overview') {
  const [params, setParams] = useSearchParams();
  const requested = params.get('view') || defaultView;
  const view = views.includes(requested) ? requested : defaultView;
  const setView = (next, changes = {}) => {
    if (!views.includes(next)) throw new Error('This workspace section is not available');
    setParams(previous => {
      const updated = new URLSearchParams(previous);
      if (next === defaultView) updated.delete('view');
      else updated.set('view', next);
      if (next !== view) updated.delete('attempt');
      Object.entries(changes).forEach(([key, value]) => {
        if (value === null || value === undefined || value === '') updated.delete(key);
        else updated.set(key, value);
      });
      return updated;
    });
  };
  return { view, setView, params, invalidView: requested !== view };
}
