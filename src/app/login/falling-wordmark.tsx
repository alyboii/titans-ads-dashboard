"use client";

import { useEffect, useRef } from "react";
import { Wordmark } from "@/components/wordmark";
import type { Letter } from "./letter-drop";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/**
 * The wordmark, dropped from above letter by letter. The real text stays in the
 * page the whole time. Copies of the letters fall on top of it, and once they
 * have landed they are removed and the real text takes over.
 */
export function FallingWordmark({ className }: { className?: string }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let stop = () => {};
    let cancelled = false;

    async function play(element: HTMLElement) {
      if (window.matchMedia(REDUCED_MOTION).matches) return;
      // The physics engine only loads here, and never delays the form.
      const [{ createLetterDrop }] = await Promise.all([import("./letter-drop"), document.fonts.ready]);
      if (!cancelled) stop = dropLetters(element, createLetterDrop);
    }

    play(element)
      .catch(() => {}) // Without the animation, the plain wordmark is still right.
      .finally(() => {
        if (!cancelled) element.dataset.ready = "true";
      });

    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  return (
    <div ref={root} className="falling-wordmark">
      <Wordmark className={className} />
    </div>
  );
}

function dropLetters(
  root: HTMLElement,
  createLetterDrop: typeof import("./letter-drop").createLetterDrop,
): () => void {
  const wordmark = root.firstElementChild as HTMLElement;
  const { letters, characters } = measure(wordmark);
  const fontSize = parseFloat(getComputedStyle(wordmark).fontSize);
  const drop = createLetterDrop(letters, wordmark.getBoundingClientRect().top / fontSize);

  const layer = wordmark.cloneNode(false) as HTMLElement;
  layer.setAttribute("aria-hidden", "true");
  layer.dataset.falling = "";
  const pieces = letters.map((letter, index) => {
    const piece = document.createElement("span");
    piece.textContent = characters[index];
    piece.style.cssText = `position:absolute;left:${letter.x}em;top:${letter.y}em;width:${letter.width}em`;
    return piece;
  });
  layer.append(...pieces);

  const draw = () => {
    drop.offsets().forEach(({ x, y, angle }, index) => {
      pieces[index].style.transform = `translate(${x}em, ${y}em) rotate(${angle}rad)`;
    });
  };
  draw();
  root.append(layer);

  let frame = 0;
  let last = performance.now();
  let waiting = 0;
  const finish = () => {
    cancelAnimationFrame(frame);
    layer.remove();
  };
  const tick = (now: number) => {
    // Fixed steps keep the fall the same on 60 Hz and 120 Hz screens. The cap
    // stops it from jumping ahead after a slow frame or a hidden tab.
    waiting += Math.min(now - last, 50);
    last = now;
    while (waiting >= drop.stepMs) {
      waiting -= drop.stepMs;
      if (!drop.step()) return finish();
    }
    draw();
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return finish;
}

/** Reads each letter's place from the browser, so kerning stays exactly as set. */
function measure(wordmark: HTMLElement): { letters: Letter[]; characters: string[] } {
  const style = getComputedStyle(wordmark);
  const fontSize = parseFloat(style.fontSize);
  const lineHeight = parseFloat(style.lineHeight) / fontSize;
  const box = wordmark.getBoundingClientRect();
  const letters: Letter[] = [];
  const characters: string[] = [];

  const walker = document.createTreeWalker(wordmark, NodeFilter.SHOW_TEXT);
  for (let row = 0; walker.nextNode(); row++) {
    const text = walker.currentNode as Text;
    for (let i = 0; i < text.data.length; i++) {
      const range = document.createRange();
      range.setStart(text, i);
      range.setEnd(text, i + 1);
      const rect = range.getBoundingClientRect();
      letters.push({
        x: (rect.left - box.left) / fontSize,
        y: row * lineHeight,
        width: rect.width / fontSize,
        height: lineHeight,
      });
      characters.push(text.data[i]);
    }
  }
  return { letters, characters };
}
