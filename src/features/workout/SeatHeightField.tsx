/** Eingabe der Sitzhöhe. Speichert beim Tippen: Auf dem iPhone verliert ein Feld beim Schließen des Fensters nicht sicher den Fokus. */
export function SeatHeightField({ value, onSave }: { value: string | undefined; onSave: (value: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted uppercase">Sitzhöhe / Einstellung</span>
      <input
        defaultValue={value ?? ''}
        onChange={(e) => onSave(e.target.value.trim())}
        maxLength={60}
        placeholder="z. B. 4"
        className="h-11 w-full rounded-xl bg-surface-2 px-3 text-base outline-none"
      />
    </label>
  )
}
