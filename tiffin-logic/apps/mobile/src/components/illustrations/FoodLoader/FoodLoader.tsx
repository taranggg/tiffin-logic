/**
 * The app's one loader: a line drawing of food, sketched stroke by stroke,
 * six dishes in turn. Redrawn from assets/loading/Restaurant Food Loading.svg.
 *
 * That file animates with SVG <animate> (SMIL), which react-native-svg cannot
 * play, so the same timing is driven here in JS and works on phones and web:
 * each dish draws in (0.75 s), holds (0.5 s), wipes away (0.75 s), then the
 * next one starts. Path lengths are measured from the file once, ahead of time.
 */
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { loaderFrame } from '../../../logic';
import { colors } from '../../../theme';

const DISHES = [
  { m: 'matrix(5.36 0 0 5.36 249.756 248.569)', len: 369.85, d: 'M26.443,-15.33C26.443,-15.33,20.698,-34.351,1.422,-34.351C-15.046,-34.351,-28.34,-24.139,-28.34,-6.011C-28.34,-6.011,30.107,-6.011,30.107,-6.011C33.643,-6.011,36.51,-3.143,36.51,0.394C36.51,3.496,33.995,6.011,30.893,6.011C30.893,6.011,-30.893,6.011,-30.893,6.011C-33.995,6.011,-36.51,8.524,-36.51,11.627C-36.51,14.729,-33.995,17.244,-30.893,17.244C-30.893,17.244,28.085,17.244,28.085,17.244C28.085,17.244,28.085,22.606,28.085,22.606C28.085,29.092,22.826,34.351,16.34,34.351C16.34,34.351,-19.66,34.351,-19.66,34.351C-24.736,34.351,-28.85,30.236,-28.85,25.16' },
  { m: 'matrix(5.36 0 0 5.36 249.325 248.569)', len: 284.93, d: 'M11.657,-27.149C11.657,-27.149,-0.561,-29.593,0.084,-39.575C0.084,-39.575,-16.939,-35.66,-10.641,-23.915C-4.405,-12.286,23.736,-27.131,23.742,-10.979C23.747,2.578,2.482,-12.061,-10.454,-12.571C-17.301,-12.842,-23.747,-11.489,-23.577,-4.511C-23.407,2.468,-13.364,3.15,-9.449,2.979C-5.535,2.81,18.466,3.001,18.466,3.001C18.466,3.001,18.466,8.001,18.466,8.001C18.466,11.432,15.683,14.213,12.253,14.213C12.253,14.213,-15.407,14.213,-15.407,14.213C-15.407,14.213,-7.918,26.128,-7.918,39.575C-7.918,39.575,7.061,39.575,7.061,39.575C7.061,39.575,10.976,23.404,10.976,23.404' },
  { m: 'matrix(5.36 0 0 5.36 242.689 243.681)', len: 235.99, d: 'M30.966,-21.476C30.966,-21.476,33.264,-31.349,15.008,-33.27C-7.747,-35.666,-33.263,-30.455,-27.63,-19.355C-23.29,-10.803,-8.226,-20.76,8.113,-21.398C21.684,-21.928,30.709,-18.206,25.22,-7.994C19.731,2.219,2.004,35.666,2.004,35.666C2.004,35.666,-22.396,-5.185,-22.396,-5.185' },
  { m: 'matrix(5.36 0 0 5.36 249.756 248.564)', len: 260.89, d: 'M15.645,-41.021C15.645,-41.021,11.148,-4.936,11.148,-4.936C11.148,-4.936,-21.447,-4.936,-21.447,-4.936C-24.409,-4.936,-26.809,-7.336,-26.809,-10.297C-26.809,-13.258,-24.409,-15.66,-21.447,-15.66C-21.447,-15.66,21.447,-15.66,21.447,-15.66C24.408,-15.66,26.809,-13.258,26.809,-10.297C26.809,-7.336,24.408,-4.936,21.447,-4.936C21.447,-4.936,20.34,-4.936,20.34,-4.936C20.34,-4.936,15.247,41.021,15.247,41.021C15.247,41.021,-15.724,41.021,-15.724,41.021C-15.724,41.021,-20.777,4.342,-20.777,4.342' },
  { m: 'matrix(5.36 0 0 5.36 249.756 252.668)', len: 216.17, d: 'M-2.588,10.6C-2.588,10.6,-4.439,10.587,-4.439,10.587C-6.365,9.342,-21.702,-2.1,-21.702,-18.385C-21.702,-33.364,-12.51,-41.956,0,-41.956C13.022,-41.956,21.702,-32.513,21.702,-20.257C21.702,-5.96,13.703,2.381,5.192,9.531C5.192,9.531,5.192,27.232,5.192,27.232C5.192,27.232,10.808,29.616,10.808,34.381C10.808,39.101,7.49,41.956,0,39.148C0,39.148,-4.047,40.872,-7.064,40.316C-9.702,39.829,-11.177,37.103,-11.234,34.891C-11.333,31.026,-8.237,27.26,-5.192,27.26C-5.192,27.26,-5.192,20.934,-5.192,20.934' },
  { m: 'matrix(5.36 0 0 5.36 249.758 248.569)', len: 231.6, d: 'M-15.319,38.68C-15.319,38.68,-1.787,38.68,-1.787,38.68C-1.787,38.68,-8.043,31.405,-8.043,31.405C-8.043,31.405,-8.043,12.51,-8.043,12.51C-8.043,12.51,18,-21.191,18,-21.191C18,-21.191,-32.298,-21.191,-32.298,-21.191C-32.298,-21.191,-13.915,1.786,-13.915,1.786C-13.915,1.786,21.32,-38.68,21.32,-38.68C21.32,-38.68,32.298,-30.637,32.298,-30.637' },
];

export function FoodLoader({ size = 160, color = colors.red, style }: { size?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const [ms, setMs] = useState(0);
  const [still, setStill] = useState(false);

  useEffect(() => {
    // Respect "reduce motion": show one finished drawing instead of animating.
    AccessibilityInfo.isReduceMotionEnabled?.().then(setStill).catch(() => {});
  }, []);

  useEffect(() => {
    if (still) return;
    let raf = 0;
    const start = Date.now();
    const tick = () => {
      setMs(Date.now() - start);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [still]);

  const { dish, from, to } = still ? { dish: 0, from: 0, to: 1 } : loaderFrame(ms);
  const { m, len, d } = DISHES[dish];
  const visible = (to - from) * len;

  return (
    <View style={[{ width: size, height: size }, style]} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 500 500" fill="none">
        {visible > 0.5 ? (
          <G transform={m}>
            <Path
              d={d}
              stroke={color}
              strokeWidth={5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={[visible, len + 1]}
              strokeDashoffset={-from * len}
            />
          </G>
        ) : null}
      </Svg>
    </View>
  );
}
