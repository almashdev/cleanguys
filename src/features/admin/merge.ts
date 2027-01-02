// What the merge page and the app's screen read (app.account_merges, app.account_merge_preview, 0247).
export interface MergeSide { id: string; name: string | null; email: string; phone: string | null; city: string | null; company: string | null; since: string; jobs: number; addresses: string[] }
export interface MergePreview { keep: MergeSide; gone: MergeSide; moves: Array<{ label: string; n: number }>; fills: string[]; warnings: string[]; fingerprint: string }
export interface Merges {
  pairs: Array<{ keep: MergeSide; gone: MergeSide; why: string }>; found: MergeSide[];
  merges: Array<{ id: string; kept: string; gone: string; name: string | null; at: string; by: string | null; rows: number; undone_at: string | null; undone_by: string | null; can_undo: boolean }>;
}
