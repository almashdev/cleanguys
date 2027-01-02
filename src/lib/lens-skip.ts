// Lens (REQ-103): CleanGuys's private pages on top of the kit's list (kit lens/model.ts lensSkip). The recorder and /api/lens both use it.
export const LENS_SKIP = /^\/(invoice|my-request|call|review|refer|tip|link-expired|q|document|get|wl|subcontractor|become-a-subcontractor|staff-restore|notes)(\/|$)/i;
