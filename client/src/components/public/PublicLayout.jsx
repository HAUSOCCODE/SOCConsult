import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowUpRight, Menu, X } from "lucide-react";
import Brand from "../Brand";
import useStartLink from "../../hooks/useStartLink";

// Keeps small links at least 44px tall and wide on phones (below md) and on any touch
// screen (coarse pointer), without changing the desktop mouse layout.
const touchTarget = "max-md:min-h-11 max-md:min-w-11 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11";

const navLinks = [
  ["Home", "/#home"],
  ["About", "/#about"],
  ["Features", "/#features"],
];

export function AnnouncementBar() {
  return (
    <div className="bg-ink text-white">
      <p className="container-page flex min-h-[34px] flex-wrap items-center justify-center gap-x-2.5 gap-y-1 py-1.5 text-center text-xs font-medium leading-4 text-white/85">
        <span className="rounded-[3px] bg-gold-deep px-1.5 py-0.5 text-xs font-bold tracking-[0.06em] text-ink">
          HAU
        </span>
        <span className="min-w-0 break-words">
          Faculty–Student Consultation and Appointment Scheduling System ·
          School of Computing
        </span>
      </p>
    </div>
  );
}

export function Navbar() {
  const [open, setOpen] = useState(false);
  const { pathname, hash } = useLocation();
  const { to, label: startLabel, signedIn, checking } = useStartLink();
  const isCurrent = (href) =>
    pathname === "/" && (hash ? href === `/${hash}` : href === "/#home");
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-cream/95 backdrop-blur-sm">
      <div className="container-page flex h-[4.25rem] items-center justify-between gap-4 md:grid md:grid-cols-[1fr_auto_1fr] lg:max-w-[75rem]">
        <Link
          to="/"
          aria-label="SOCConsult home"
          onClick={() => setOpen(false)}
          className="flex min-h-11 items-center gap-2.5 justify-self-start"
        >
          <span
            aria-hidden="true"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-[4px] bg-maroon-800 font-display text-xs font-bold text-gold-300"
          >
            S
          </span>
          <Brand />
        </Link>
        <nav
          className="hidden items-center gap-8 text-sm font-medium text-stone-600 md:flex"
          aria-label="Primary navigation"
        >
          {navLinks.map(([label, href]) => (
            <Link
              key={label}
              aria-current={isCurrent(href) ? "location" : undefined}
              className={`relative inline-flex min-h-11 items-center transition-colors hover:text-ink ${isCurrent(href) ? "text-ink after:absolute after:inset-x-0 after:-bottom-0.5 after:mx-auto after:h-0.5 after:w-7 after:bg-gold-500" : ""}`}
              to={href}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className={`hidden items-center justify-self-end gap-5 md:flex ${checking ? "invisible" : ""}`}>
          {!signedIn && (
            <Link
              to="/get-started"
              className="inline-flex min-h-11 items-center text-sm font-medium text-ink transition-colors hover:text-maroon-800"
            >
              Sign in
            </Link>
          )}
          <Link to={to} className={`btn-brand ${touchTarget}`}>
            {startLabel}
          </Link>
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="grid h-11 w-11 place-items-center rounded-md text-ink transition-colors hover:bg-white focus-visible:ring-2 focus-visible:ring-maroon-200 md:hidden"
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      {open && (
        <nav
          className="container-page border-t border-line bg-cream py-3 md:hidden"
          aria-label="Mobile navigation"
        >
          {navLinks.map(([label, href]) => (
            <Link
              key={label}
              aria-current={isCurrent(href) ? "location" : undefined}
              className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-stone-700 transition-colors hover:bg-white hover:text-maroon-800"
              to={href}
              onClick={() => setOpen(false)}
            >
              {label}
            </Link>
          ))}
          <div className="mt-2 grid gap-2 border-t border-line pt-3">
            {!signedIn && (
              <Link
                className="btn-brand-secondary min-h-11 w-full"
                to="/get-started"
                onClick={() => setOpen(false)}
              >
                Sign in
              </Link>
            )}
            <Link
              className="btn-brand min-h-11 w-full"
              to={to}
              onClick={() => setOpen(false)}
            >
              {startLabel}
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="bg-cream text-ink">
      <div aria-hidden="true" className="pixel-divider" />
      <div className="container-page pb-24 pt-12 sm:pt-14 md:pb-10">
        <div className="mx-auto max-w-5xl min-w-0 sm:px-6">
          <div className="flex min-w-0 flex-col gap-10 md:flex-row md:justify-between">
            <div className="min-w-0 max-w-sm">
              <Brand />
              <p className="mt-3 break-words text-sm leading-6 text-stone-600">
                Faculty–student consultation made organized, accessible, and
                secure.
              </p>
            </div>
            <div className="grid min-w-0 grid-cols-2 gap-10 text-sm sm:gap-14">
              <div className="min-w-0">
                <p className="font-semibold text-ink">Pages</p>
                <ul className="mt-3 space-y-2 max-md:mt-1 max-md:space-y-0">
                  {navLinks.map(([label, href]) => (
                    <li key={label}>
                      <Link
                        to={href}
                        className={`inline-flex items-center text-stone-600 transition-colors hover:text-maroon-800 ${touchTarget}`}
                      >
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-ink">School of Computing</p>
                <ul className="mt-3 space-y-2 max-md:mt-1 max-md:space-y-0">
                  <li className="text-stone-600 max-md:flex max-md:min-h-11 max-md:items-center">
                    Holy Angel University
                  </li>
                  <li>
                    <a
                      href="https://www.facebook.com/haucictofficial"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Visit HAU School of Computing on Facebook"
                      className={`inline-flex items-center gap-1 text-stone-600 transition-colors hover:text-maroon-800 ${touchTarget}`}
                    >
                      Facebook <ArrowUpRight size={13} aria-hidden="true" />
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://www.instagram.com/haucscsoc/"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Visit HAU School of Computing Student Council on Instagram"
                      className={`inline-flex items-center gap-1 text-stone-600 transition-colors hover:text-maroon-800 ${touchTarget}`}
                    >
                      Student Council Instagram{" "}
                      <ArrowUpRight size={13} className="shrink-0" aria-hidden="true" />
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>
          <p className="mt-12 border-t border-line pt-5 text-xs text-stone-500">
            © {new Date().getFullYear()} SOCConsult. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
