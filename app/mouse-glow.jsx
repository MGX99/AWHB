'use client';

import { useEffect } from 'react';

/**
 * Sets CSS variables --mx/--my so the global spotlight (app-shell::before)
 * follows the mouse cursor smoothly.
 */
export default function MouseGlow(){
  useEffect(()=>{
    const root = document.documentElement;
    let raf = 0;
    let lastX = window.innerWidth * 0.35;
    let lastY = window.innerHeight * 0.15;

    function apply(x, y){
      root.style.setProperty('--mx', `${x}px`);
      root.style.setProperty('--my', `${y}px`);
    }

    function onMove(e){
      lastX = e.clientX;
      lastY = e.clientY;
      if(raf) return;
      raf = requestAnimationFrame(()=>{
        raf = 0;
        apply(lastX, lastY);
      });
    }

    // initial position
    apply(lastX, lastY);
    window.addEventListener('mousemove', onMove, { passive:true });
    return ()=>{
      window.removeEventListener('mousemove', onMove);
      if(raf) cancelAnimationFrame(raf);
    };
  }, []);

  return null;
}
