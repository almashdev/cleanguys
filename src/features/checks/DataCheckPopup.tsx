// The data check pop-up (REQ-029) is the kit's (@almash/kit/data-checks/popup, kit 0.42.0): it names exactly what looks
// wrong on a record and how to fix it. A blocking issue cannot be put off; a warning can be closed for now (the forms
// passed as children answer "later" or "it is correct").
import '@almash/kit/data-checks/data-checks.css';
export { DataCheckPopup } from '@almash/kit/data-checks/popup';
export type { DataIssue as Issue } from '@almash/kit/data-checks';
