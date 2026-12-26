import 'server-only';
import { payments } from '@/integrations/payments';
import { owedOf, type OwedData, type OwedItem } from '@/features/pay/owed';
import { dollars } from '@/lib/money';
import { facts } from '@/server/facts';

export const cardsOff = (): boolean => { try { return payments().provider === 'off'; } catch { return true; } };
/** The open amounts the database gave (client_account, client_job), as the website and the app show them. */
export async function owedList(data: readonly OwedData[] | undefined): Promise<OwedItem[]> {
  return data?.length ? owedOf(data, { cardsOff: cardsOff(), email: (await facts()).etransfer_email, money: dollars }) : [];
}
