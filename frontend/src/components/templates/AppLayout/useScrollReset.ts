import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "wouter";

/** Starts a newly opened screen at its top. Going back keeps the position the browser restores. */
export function useScrollReset() {
  const [path] = useLocation();
  const goingBack = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      goingBack.current = true;
      // a step that stays on the same screen changes no path
      setTimeout(() => (goingBack.current = false));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useLayoutEffect(() => {
    if (!goingBack.current) window.scrollTo(0, 0);
  }, [path]);
}
