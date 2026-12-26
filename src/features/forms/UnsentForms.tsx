'use client';
import { useEffect } from 'react';
import { forgetUnsent, LeadsSetup } from '@almash/kit/leads/capture';
import { cookieChoice } from '@/features/track/ids';

const onlyNeeded = () => cookieChoice() === 'essential';
/** Once, around every public page: a form with a CaptureForm in it keeps the contact of a person who leaves before sending. Not for a
 *  visitor who chose only what is needed: what they typed before that choice is deleted. */
export function UnsentForms() {
  useEffect(() => {
    const chose = () => { if (onlyNeeded()) forgetUnsent(); };
    window.addEventListener('almash:consent', chose);
    return () => window.removeEventListener('almash:consent', chose);
  }, []);
  return <LeadsSetup brand="CleanGuys" endpoint="/api/lead/typed" allowed={() => !onlyNeeded()} />;
}
