// Guide me in CleanGuys (0059; kit guide-me, as the Almash site has it): one step file a workflow (flows/*.json). The
// steps name data-guide="..." elements on the live screens; flows.test.ts checks every name is there.
// docs/guide-me-coverage.md lists the coverage.
import type { Flow } from '@almash/kit/guide-me';
import sendQuote from './flows/cg-send-quote.json';
import scheduleJob from './flows/cg-schedule-job.json';
import reportBug from './flows/cg-report-bug.json';
import triageBug from './flows/cg-triage-bug.json';
import clientRequest from './flows/cg-client-request.json';
import clientJob from './flows/cg-client-job.json';

export const FLOWS: Flow[] = [sendQuote, scheduleJob, reportBug, triageBug, clientRequest, clientJob] as Flow[];
