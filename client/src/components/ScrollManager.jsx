import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

// Opens each page at the top, or at the section named after # in the address.
// Back and Forward are left to the browser, which remembers where the reader was.
export default function ScrollManager() {
  const { pathname, hash, key } = useLocation();
  const type = useNavigationType();
  const previous = useRef(null);
  useEffect(() => {
    const first = previous.current === null;
    const changed = previous.current !== pathname;
    previous.current = pathname;
    if (type === "POP" && !first) return;
    const section = hash && document.getElementById(hash.slice(1));
    if (section) { section.scrollIntoView(); return; }
    if (changed && !first) window.scrollTo({ top: 0, behavior: "instant" });
    if (!hash) return;
    // The page may still be downloading, so look for its section again for a short while.
    let tries = 0;
    const timer = setInterval(() => {
      const late = document.getElementById(hash.slice(1));
      late?.scrollIntoView();
      if (late || ++tries === 50) clearInterval(timer);
    }, 100);
    return () => clearInterval(timer);
  }, [key]);
  return null;
}
