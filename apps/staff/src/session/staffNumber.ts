import { useCallback, useState } from 'react';
import { parseStaffNumber } from '@paincheck/shared/domain/visit';

const KEY = 'painStaff.number';

/**
 * The staff number this device logs visits with, asked once and kept in localStorage. With one shared staff key this
 * is a label for the record, not proof of who did it.
 */
export function useStaffNumber(storage: Storage = window.localStorage): [string | null, (n: string) => void] {
  const [value, setValue] = useState<string | null>(() => {
    try { return parseStaffNumber(storage.getItem(KEY) ?? ''); } catch { return null; }
  });
  const save = useCallback((n: string) => {
    try { storage.setItem(KEY, n); } catch { /* still used for this session */ }
    setValue(n);
  }, [storage]);
  return [value, save];
}
