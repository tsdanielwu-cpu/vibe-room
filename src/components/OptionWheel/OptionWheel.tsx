import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import './OptionWheel.css';

export interface OptionWheelProps {
  items: string[]; defaultSelected?: number; onChange?: (index: number, item: string) => void;
  textColor?: string; activeColor?: string; side?: 'left' | 'right'; fontSize?: number;
  spacing?: number; curve?: number; tilt?: number; blur?: number; fade?: number;
  minOpacity?: number; smoothing?: number; inset?: number; loop?: boolean; draggable?: boolean;
  soundUrl?: string; soundVolume?: number; className?: string;
}

export function OptionWheel({
  items, defaultSelected = 0, onChange, textColor = '#A99CAD', activeColor = '#F7F1FA',
  side = 'left', fontSize = 3, spacing = 1.35, curve = 0.9, tilt = 7, blur = 1.5,
  fade = 0.28, minOpacity = 0.08, smoothing = 220, inset = 76, loop = false,
  draggable = true, soundUrl = '', soundVolume = 0.5, className = '',
}: OptionWheelProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const positionRef = useRef(defaultSelected);
  const targetRef = useRef(defaultSelected);
  const frameRef = useRef<number | null>(null);
  const lastRef = useRef(0);
  const wheelTimerRef = useRef<number | undefined>(undefined);
  const dragRef = useRef<{ y: number; start: number; id: number } | null>(null);
  const dragMovedRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastTickRef = useRef(0);
  const [selectedIndex, setSelectedIndex] = useState(defaultSelected);
  const [dragging, setDragging] = useState(false);
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderFrame = useCallback((now: number) => {
    const rootFont = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const rowHeight = Math.max(fontSize * spacing * rootFont, 1);
    const tau = Math.max(reducedMotion ? 1 : smoothing, 1) / 1000;
    const dt = Math.min((now - lastRef.current) / 1000, 0.05);
    const factor = 1 - Math.exp(-dt / tau);
    const target = targetRef.current;
    let next = positionRef.current + (target - positionRef.current) * factor;
    const settled = Math.abs(target - next) < 0.001;
    if (settled) next = target;
    positionRef.current = next;
    const tiltRadians = tilt * Math.PI / 180;
    const radius = tiltRadians > 0.0005 ? rowHeight / tiltRadians : 0;
    const mirror = side === 'right' ? -1 : 1;

    itemRefs.current.forEach((element, index) => {
      if (!element) return;
      let delta = index - next;
      if (loop && items.length > 1) {
        delta = ((delta % items.length) + items.length) % items.length;
        if (delta > items.length / 2) delta -= items.length;
      }
      const distance = Math.abs(delta);
      let x = 0; let y = delta * rowHeight; let rotate = 0;
      if (radius > 0) {
        const angle = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, delta * tiltRadians));
        y = radius * Math.sin(angle);
        x = -mirror * radius * (1 - Math.cos(angle)) * curve;
        rotate = mirror * angle * 180 / Math.PI;
      }
      element.style.transform = `translate(${x.toFixed(2)}px, calc(${y.toFixed(2)}px - 50%)) rotate(${rotate.toFixed(3)}deg)`;
      element.style.opacity = String(Math.max(minOpacity, 1 - distance * fade));
      element.style.filter = !reducedMotion && blur > 0 ? `blur(${(distance * blur).toFixed(2)}px)` : 'none';
      element.style.setProperty('--ow-p', Math.max(0, 1 - Math.min(distance, 1)).toFixed(4));
    });
    frameRef.current = settled ? null : requestAnimationFrame(renderFrame);
  }, [blur, curve, fade, fontSize, items.length, loop, minOpacity, reducedMotion, side, smoothing, spacing, tilt]);

  const startLoop = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    lastRef.current = performance.now();
    frameRef.current = requestAnimationFrame(renderFrame);
  }, [renderFrame]);

  const playTick = useCallback(() => {
    if (!soundUrl || performance.now() - lastTickRef.current < 70) return;
    lastTickRef.current = performance.now();
    audioRef.current ??= new Audio(soundUrl);
    audioRef.current.volume = Math.min(Math.max(soundVolume, 0), 1);
    audioRef.current.currentTime = 0;
    void audioRef.current.play().catch(() => undefined);
  }, [soundUrl, soundVolume]);

  const applyTarget = useCallback((value: number, snap: boolean) => {
    let next = loop ? value : Math.min(Math.max(value, 0), Math.max(items.length - 1, 0));
    if (snap) next = Math.round(next);
    targetRef.current = next;
    const index = ((Math.round(next) % items.length) + items.length) % items.length;
    if (index !== selectedIndex) {
      setSelectedIndex(index); onChange?.(index, items[index]); playTick();
    }
    startLoop();
  }, [items, loop, onChange, playTick, selectedIndex, startLoop]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rootFont = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const rowHeight = fontSize * spacing * rootFont;
      const delta = event.deltaMode === 1 ? event.deltaY * 24 : event.deltaY;
      applyTarget(targetRef.current + Math.max(-1, Math.min(1, delta / rowHeight)), false);
      window.clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = window.setTimeout(() => applyTarget(targetRef.current, true), 140);
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => { root.removeEventListener('wheel', onWheel); window.clearTimeout(wheelTimerRef.current); };
  }, [applyTarget, fontSize, spacing]);

  useEffect(() => { startLoop(); return () => { if (frameRef.current !== null) cancelAnimationFrame(frameRef.current); audioRef.current?.pause(); }; }, [startLoop]);

  return <div ref={rootRef} role="listbox" tabIndex={0} aria-label="特效强度"
    className={`option-wheel ${side === 'right' ? 'option-wheel--right' : ''} ${dragging ? 'option-wheel--dragging' : ''} ${className}`}
    style={{ '--ow-text-color': textColor, '--ow-active-color': activeColor, '--ow-font-size': `${fontSize}rem`, '--ow-inset': `${inset}px` } as CSSProperties}
    onPointerDown={(event) => { if (!draggable) return; dragRef.current = { y: event.clientY, start: targetRef.current, id: event.pointerId }; dragMovedRef.current = false; setDragging(true); }}
    onPointerMove={(event) => { const drag = dragRef.current; if (!drag) return; const dy = event.clientY - drag.y; if (!dragMovedRef.current && Math.abs(dy) > 4) { dragMovedRef.current = true; rootRef.current?.setPointerCapture(drag.id); } if (dragMovedRef.current) applyTarget(drag.start - dy / (fontSize * spacing * 16), false); }}
    onPointerUp={() => { if (!dragRef.current) return; dragRef.current = null; setDragging(false); applyTarget(targetRef.current, true); }}
    onPointerCancel={() => { dragRef.current = null; setDragging(false); }}
    onKeyDown={(event) => { const delta = ['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : 0; if (!delta) return; event.preventDefault(); applyTarget(Math.round(targetRef.current) + delta, true); }}>
    {items.map((label, index) => <div key={label} ref={(element) => { itemRefs.current[index] = element; }} role="option" aria-selected={selectedIndex === index}
      className={`option-wheel__item ${selectedIndex === index ? 'option-wheel__item--selected' : ''}`}
      onClick={() => { if (!dragMovedRef.current) applyTarget(index, true); }}>{label}</div>)}
  </div>;
}
