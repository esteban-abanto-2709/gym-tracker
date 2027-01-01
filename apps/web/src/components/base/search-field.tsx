import { Search } from "lucide-react";

export function SearchField({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div className="flex shrink-0 items-center rounded-2xl border-2 border-input bg-muted focus-within:border-primary">
      <Search className="ml-4 size-5 shrink-0 text-muted-foreground" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        aria-label={label}
        autoComplete="off"
        enterKeyHint="search"
        className="min-w-0 flex-1 bg-transparent px-3 py-3 text-lg text-foreground outline-none placeholder:text-muted-foreground"
      />
    </div>
  );
}
