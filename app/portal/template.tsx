/** Re-mounts on every portal navigation, so each portal page fades in. */
export default function PortalTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
