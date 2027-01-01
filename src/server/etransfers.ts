import 'server-only';
import { aiChat } from '@almash/kit/ai';
import { runEtransferJudge, type JudgeItem } from '@almash/kit/payments/etransfer-judge';
import { server } from '@/lib/db';
import { aiSpend } from './ai-spend';

/** e-Transfers the code could not place (REQ-150): the website's AI names a job or quote, the database checks it, then Finance gets a To do.
 *  The AI being away never stops the rest. */
export async function matchEtransfers(): Promise<Record<string, number>> {
  let ai = { asked: 0, recorded: 0 };
  try {
    ai = await runEtransferJudge({
      due: () => server<JudgeItem[]>('bank_receipt_ai_due'),
      ask: (c) => aiChat(process.env, c, { timeoutMs: 30_000, purpose: 'etransfer', spend: aiSpend }),
      said: (p) => server<boolean>('bank_receipt_ai_said', p)
    });
  } catch { /* the next minute asks again */ }
  const t = await server<{ recorded: number; asked: number }>('job_bank_receipts');
  return { ai_asked: ai.asked, ai_recorded: ai.recorded, recorded: t.recorded, to_people: t.asked };
}
