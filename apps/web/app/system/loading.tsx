export default function Loading() {
  return (
    <main aria-busy="true">
      <h1>System status</h1>
      <p>Checking services…</p>
      <div className="skeleton" />
    </main>
  );
}
