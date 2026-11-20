'use client';
export function PrintButton({ label }: { label: string }) {
  return <button type="button" onClick={() => window.print()} className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">{label}</button>;
}
