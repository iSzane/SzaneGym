/** Tab-Symbol „Muskeln“: angespannter Arm (Bizeps) – Stil wie lucide: 24er-Raster, 2 px Strich. */
export function MuscleIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      {/* Oberarm mit Bizeps-Beule, Unterarm nach oben, Faust */}
      <path d="M4 21H15A4 4 0 0 0 19 17C19 14 18.4 11.5 17.2 9.5V5.5A2.5 2.5 0 0 0 12.2 5.5V9.2C12.2 10.6 11.6 11.6 10.4 12C8.8 10 6.6 9.8 5.4 11.4C4.2 12.8 3.8 14.8 4 17V21Z" />
      {/* Finger */}
      <path d="M12.2 7.6H17.2" />
    </svg>
  )
}
