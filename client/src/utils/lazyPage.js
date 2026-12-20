import { lazy } from "react";

const RELOADED = "socconsult_page_reloaded";

// Pages are downloaded the first time they are opened, so the first visit stays small.
// A tab opened before a new version was published asks for files that are gone; one reload gets the new ones.
export default function lazyPage(load) {
  return lazy(() => load().then((page) => {
    sessionStorage.removeItem(RELOADED);
    return page;
  }).catch((error) => {
    if (navigator.onLine && !sessionStorage.getItem(RELOADED)) {
      sessionStorage.setItem(RELOADED, "1");
      window.location.reload();
      return new Promise(() => {});
    }
    throw Object.assign(error, { pageNotDownloaded: true });
  }));
}
