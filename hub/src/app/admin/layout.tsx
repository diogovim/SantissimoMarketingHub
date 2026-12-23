// The admin area depends on the session and runtime configuration: never prerender it at build time.
export const dynamic = "force-dynamic";
export default function AdminRoot({ children }: { children: React.ReactNode }) { return children; }
