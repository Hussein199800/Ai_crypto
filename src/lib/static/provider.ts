import type { LiveProvider } from "@/lib/providers/live";

let provider: LiveProvider | undefined;

export async function getBrowserProvider() {
  if (provider) return provider;
  const [{ LiveProvider }, { BrowserSnapshotStore }] = await Promise.all([
    import("@/lib/providers/live"),
    import("./browser-snapshots"),
  ]);
  return provider ??= new LiveProvider({ snapshots: new BrowserSnapshotStore() });
}
