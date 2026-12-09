export default function Footer() {
  return (
    <footer className="border-t border-line px-6 py-12">
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <div className="font-display text-paper">HIVE-FL</div>
          <p className="text-xs text-fog mt-1 max-w-md leading-relaxed">
            Interactive design-space exploration for federated vision on a heterogeneous edge cluster.
          </p>
        </div>
      </div>
    </footer>
  );
}
