export default function Brand({ light = false }) {
  return (
    <div className="flex items-center">
      <span
        className={`font-display text-lg font-bold tracking-[-0.04em] ${light ? "text-white" : "text-ink"}`}
      >
        SOC<span className={light ? "text-gold-300" : "text-gold-600"}>Consult</span>
      </span>
    </div>
  );
}
