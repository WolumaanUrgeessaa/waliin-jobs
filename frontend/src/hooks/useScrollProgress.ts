'use client';

import { useEffect, useState } from 'react';

interface ScrollProgress {
  /** True when page has scrolled more than 300px */
  scrolled:  boolean;
  /** 0–1 representing how far the user has scrolled through the document */
  progress:  number;
}

export function useScrollProgress(): ScrollProgress {
  const [state, setState] = useState<ScrollProgress>({ scrolled: false, progress: 0 });

  useEffect(() => {
    function update() {
      const scrollY     = window.scrollY;
      const docHeight   = document.documentElement.scrollHeight;
      const winHeight   = window.innerHeight;
      const scrollable  = docHeight - winHeight;
      const progress    = scrollable > 0 ? Math.min(scrollY / scrollable, 1) : 0;
      setState({ scrolled: scrollY > 300, progress });
    }

    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return state;
}
