import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Animación al pasar del último hábito al primero, o al revés. Coloca el que se
 * va junto al que llega, para que se vea como un paso más y no como un recorrido
 * por todos.
 */
export function useWrapAnimation(index: number, count: number, direction: RefObject<number>) {
  const track = useRef<HTMLDivElement>(null);
  const previous = useRef(index);
  const stop = useRef<() => void>(undefined);

  useLayoutEffect(() => {
    const element = track.current;
    const from = previous.current;
    const by = direction.current;
    previous.current = index;
    direction.current = 0;
    if (!element || index === from) return;
    stop.current?.();
    // Solo es una vuelta si el índice se mueve en contra de la flecha.
    if (by * (index - from) >= 0) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const at = (slides: number) => ({ transform: `translateX(${slides * 100}%)` });
    const options = { duration: 200, easing: "ease-out" };
    const moving = [
      element.children[from].animate([at(-by * count), at(-by * count)], options),
      element.animate([at(by - index), at(-index)], options),
    ];
    // La transición normal recorrería todas las diapositivas.
    element.style.transition = "none";
    stop.current = () => {
      stop.current = undefined;
      for (const animation of moving) animation.cancel();
      // Si ya se ha pedido otro paso, su transición debe salir de donde acaba este.
      const target = element.style.transform;
      element.style.transform = at(-index).transform;
      void element.offsetWidth;
      element.style.transition = "";
      element.style.transform = target;
    };
    moving[1].onfinish = () => stop.current?.();
  }, [index, count, direction]);

  return track;
}
