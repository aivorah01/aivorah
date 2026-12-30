import { CSS_LOOPS, cssLoop } from '../../../../utils/cssLoop';
import React, { useEffect, useMemo } from 'react';
import { View, Animated, Easing } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../theme';

const SHIMMER = cssLoop({ '0%': { opacity: 0.3 }, '50%': { opacity: 1 }, '100%': { opacity: 0.3 } }, 1200);

export default function ThinkingIndicator({ colors }: { colors: AppColors }) {
  const shimmer = useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    if (CSS_LOOPS) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
        Animated.timing(shimmer, { toValue: 0.3, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, []);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 4 }}>
      <Animated.View style={[{ width: 18, height: 18, borderRadius: 9, backgroundColor: colors.accentYellow }, SHIMMER ?? { opacity: shimmer }]}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="zap" size={10} color={colors.onPrimary} />
        </View>
      </Animated.View>
      <Animated.Text style={[{ fontSize: 13, color: colors.textMuted, fontWeight: '500' }, SHIMMER ?? { opacity: shimmer }]}>
        Aivorah is thinking...
      </Animated.Text>
    </View>
  );
}
