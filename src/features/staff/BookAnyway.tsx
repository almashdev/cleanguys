const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2 font-normal';
/** Book a crew over something in its calendar (0271): the tick and the reason, which stays on the job and in the audit log. */
export function BookAnyway() {
  return (
    <>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="force" className="h-5 w-5" />Book anyway</label>
      <label className="text-sm font-semibold">Why (only when you book anyway)<input name="force_reason" maxLength={300} className={`${input} w-64 max-w-full`} /></label>
    </>
  );
}
