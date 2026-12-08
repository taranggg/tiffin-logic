import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { layoutFor, scaled, type Layout } from '../logic';

export type LayoutInfo = Layout & {
  isPhone: boolean;
  /** Scales a phone-design size for this screen (identity on phones). */
  s: (n: number) => number;
};

/** Phone, tablet or web, from the window width. Re-renders on rotate / resize. */
export function useLayout(): LayoutInfo {
  const { width } = useWindowDimensions();
  const layout = layoutFor(width);
  return useMemo(
    () => ({ ...layout, isPhone: layout.formFactor === 'phone', s: (n: number) => scaled(n, layout.scale) }),
    // layout is derived from formFactor alone
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout.formFactor],
  );
}
