/** Plain functional heading for a Studio panel. */
export default function SectionLabel({ title, hint }: { title: string; hint?: string }) {
  return (
    <div>
      <h2 className="font-display text-lg text-paper">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-mist">{hint}</p>}
    </div>
  );
}
