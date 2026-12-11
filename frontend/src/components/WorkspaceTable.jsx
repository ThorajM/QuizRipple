import React, { useEffect, useRef, useState } from 'react';

export default function WorkspaceTable({ label, children }) {
  const container = useRef(null);
  const table = useRef(null);
  const [scrollable, setScrollable] = useState(false);

  useEffect(() => {
    const region = container.current;
    const measure = () => setScrollable(region.scrollWidth > region.clientWidth + 1);
    measure();
    if (typeof ResizeObserver !== 'function') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    observer.observe(table.current);
    return () => observer.disconnect();
  }, []);

  return <>
    {scrollable && <p className="school-table-hint">Scroll sideways to see more columns.</p>}
    <div className="school-table" ref={container} tabIndex={scrollable ? 0 : undefined}
      role={scrollable ? 'region' : undefined} aria-label={scrollable ? label : undefined}
      onKeyDown={event => {
        if (!scrollable || event.target !== event.currentTarget || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        event.currentTarget.scrollBy({ left: event.key === 'ArrowLeft' ? -48 : 48 });
      }}>
      <table ref={table}>{children}</table>
    </div>
  </>;
}
