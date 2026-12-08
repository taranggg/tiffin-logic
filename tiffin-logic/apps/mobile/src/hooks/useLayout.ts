import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { layoutFor, type Layout } from '../logic';

export type LayoutInfo = Layout & { isPhone: boolean };

/** Phone, tablet or web, from the window width. Re-renders on rotate / resize. */
export function useLayout(): LayoutInfo {
  const { width } = useWindowDimensions();
  const layout = layoutFor(width);
  return useMemo(
    () => ({ ...layout, isPhone: layout.formFactor === 'phone' }),
    // layout is derived from formFactor and split alone
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout.formFactor, layout.split],
  );
}
