import { useEffect, useRef, type PropsWithChildren } from 'react'
import { Platform, View } from 'react-native'
import { useRecyclingState } from '@shopify/flash-list'
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable'
import { useAnimatedReaction, useSharedValue, type SharedValue } from 'react-native-reanimated'
import { AppButton } from '../../components/AppButton'
import { useTheme } from '../../design/ThemeProvider'
import { useI18n } from '../i18n'

const actionWidth = 72
// ReanimatedSwipeable forwards dataSet to its animated container, not the testID wrapper.
const webSwipeSurface = { dataSet: { readerSwipeSurface: '' } }

type SwipeablePartProps = PropsWithChildren<{
  partLabel: string; testID: string; onSwipeStart(): void; onOpen(): void
}>

export function SwipeablePart({ children, partLabel, testID, onSwipeStart, onOpen }: SwipeablePartProps) {
  // Rows are memoized and recycled; the latest callbacks ride a ref so rerenders don't restamp them.
  const actions = useRef({ onSwipeStart, onOpen })
  useEffect(() => { actions.current = { onSwipeStart, onOpen } }, [onSwipeStart, onOpen])
  const swipeable = useRef<SwipeableMethods | null>(null)
  const maxProgress = useSharedValue(0)
  const width = useRef(0)
  // Reusing a recycled row for another part must start closed, not mid-swipe.
  const [revealed, setRevealed] = useRecyclingState(false, [testID], () => {
    swipeable.current?.reset()
    maxProgress.value = 0
  })
  const beginDrag = () => {
    // eslint-disable-next-line react-hooks/immutability -- writing .value is Reanimated's SharedValue update API
    maxProgress.value = 0
    actions.current.onSwipeStart()
  }
  return <View testID={testID} onLayout={event => { width.current = event.nativeEvent.layout.width }}>
    {/* The gesture surface keeps the "-gesture" suffix the old PanResponder view established, so row
        queries and gesture queries stay distinct testIDs on device. */}
    <ReanimatedSwipeable ref={swipeable} testID={`${testID}-gesture`}
      {...(Platform.OS === 'web' ? webSwipeSurface : {})}
      renderRightActions={progress => <PartActionsTray progress={progress} maxProgress={maxProgress}
        partLabel={partLabel} revealed={revealed} onPress={() => {
          swipeable.current?.reset()
          setRevealed(false, true)
          actions.current.onOpen()
        }} />}
      onSwipeableOpenStartDrag={beginDrag}
      onSwipeableCloseStartDrag={beginDrag}
      onSwipeableWillOpen={() => {
        // Progress is linear in drag distance with the default overshootFriction of 1; the
        // threshold in progress units is the old pixel threshold divided by the tray width.
        const fullSwipe = maxProgress.value >= Math.max(actionWidth * 2, width.current / 2) / actionWidth
        // eslint-disable-next-line react-hooks/immutability -- writing .value is Reanimated's SharedValue update API
        maxProgress.value = 0
        if (fullSwipe) {
          swipeable.current?.reset()
          setRevealed(false, true)
          actions.current.onOpen()
        } else {
          setRevealed(true, true)
        }
      }}
      onSwipeableWillClose={() => {
        // eslint-disable-next-line react-hooks/immutability -- writing .value is Reanimated's SharedValue update API
        maxProgress.value = 0
        setRevealed(false, true)
      }}>
      {children}
    </ReanimatedSwipeable>
  </View>
}

function PartActionsTray({ progress, maxProgress, partLabel, revealed, onPress }: {
  progress: SharedValue<number>; maxProgress: SharedValue<number>; partLabel: string; revealed: boolean; onPress(): void
}) {
  const { colors } = useTheme()
  const { t } = useI18n()
  // Track the highest progress reached during a drag so the full-swipe trigger can read it on the JS thread.
  useAnimatedReaction(() => progress.value, value => {
    // eslint-disable-next-line react-hooks/immutability -- worklet writes back to the parent's shared value
    if (value > maxProgress.value) maxProgress.value = value
  })
  // Keep the action visible during a drag, but outside web focus and accessibility
  // traversal until it opens. Pointer events alone do not prevent Tab or Enter.
  return <View {...(Platform.OS === 'web' ? { inert: !revealed } : {})} pointerEvents={revealed ? 'auto' : 'none'} accessibilityElementsHidden={!revealed}
    importantForAccessibility={revealed ? 'auto' : 'no-hide-descendants'}
    style={{ width: actionWidth, height: '100%', backgroundColor: colors.secondary, alignItems: 'center', justifyContent: 'center' }}>
    <AppButton icon="details" iconOnly variant="quiet" accessibilityLabel={t('partList.viewDetails', { part: partLabel })} onPress={onPress}>{t('partList.details')}</AppButton>
  </View>
}