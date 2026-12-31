"use client";
import { Search } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useRouter } from "@/components/progress";
import { useTransition } from "react";
import { Button } from "./ui/button";
import { Input, Select } from "./ui/field";
/** One dropdown or date box in the filter bar. */
export interface FilterField {
  name: string;
  label: string;
  options?: [string, string][];
  type?: "date";
  value?: string;
}
/** Filters live in the URL, so a filtered list can be bookmarked and the back button works. */
export function FilterBar({ search, fields = [] }: { search?: string; fields?: FilterField[] }) {
  const router = useRouter();
  const path = usePathname();
  const q = useSearchParams();
  const [busy, start] = useTransition();
  /** Copies the form into the address bar, which reloads the filtered list. */
  const apply = (form: HTMLFormElement) => {
    const p = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (v) p.set(k, String(v));
    start(() => router.push(`${path}${p.size ? `?${p}` : ""}`));
  };
  const any = [...q.keys()].some((k) => k !== "page");
  return (
    <form
      key={q.toString()}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        apply(e.currentTarget);
      }}
      className="mb-5 grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap"
      aria-busy={busy}
    >
      {search && (
        <label className="col-span-2 min-w-56 flex-1">
          <span className="mb-1.5 block text-sm font-medium">Search</span>
          <span className="relative block">
            <Search size={17} className="absolute left-3 top-3.5 text-mute-ink" aria-hidden />
            <Input
              name="q"
              type="search"
              defaultValue={q.get("q") ?? ""}
              placeholder={search}
              className="pl-9.5"
            />
          </span>
        </label>
      )}
      {fields.map((f) => (
        <label key={f.name} className="sm:min-w-36">
          <span className="mb-1.5 block text-sm font-medium">{f.label}</span>
          {f.options ? (
            <Select
              name={f.name}
              defaultValue={q.get(f.name) ?? ""}
              onChange={(e) => apply(e.currentTarget.form!)}
            >
              {f.options.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          ) : (
            <Input name={f.name} type="date" defaultValue={q.get(f.name) ?? f.value ?? ""} />
          )}
        </label>
      ))}
      <Button type="submit" variant="dark" busy={busy}>
        Apply
      </Button>
      {any && (
        <Button variant="ghost" onClick={() => router.push(path)}>
          Clear
        </Button>
      )}
    </form>
  );
}
