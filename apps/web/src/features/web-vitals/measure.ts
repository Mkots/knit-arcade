/**
 * Measures how the visitor experiences the page. Everything for that is loaded when the page has nothing else to do, and a failure
 * is nobody's concern. Type and device are those of the loaded document, whatever the visitor opens until then.
 */
export function measureVisit(): void {
  const { pathname } = location;
  const device = innerWidth < 768 ? "phone" : "desktop";
  const collect = async (): Promise<void> => {
    try {
      const { collectVisit } = await import("./collect-visit.ts");
      collectVisit(pathname, device);
    } catch {
      // This visit is not measured.
    }
  };
  // Safari has no idle callbacks.
  const wait = globalThis.requestIdleCallback ?? setTimeout;
  const start = () => wait(() => void collect());
  if (document.readyState === "complete") start();
  else addEventListener("load", start, { once: true });
}
