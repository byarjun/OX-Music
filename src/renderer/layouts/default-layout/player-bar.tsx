import clsx from 'clsx';
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';

import { LIQUID_GLASS_FILTER_ID, LiquidGlassBackdrop } from './liquid-glass-backdrop';
import { computeLiquidGlassParams } from './liquid-glass-math';
import styles from './player-bar.module.css';

import { Playerbar } from '/@/renderer/features/player/components/playerbar';
import {
    usePlayerbarLiquidGlass,
    usePlayerbarLiquidGlassAmount,
    usePlayerbarOpenDrawer,
    useVisualEffects,
} from '/@/renderer/store';
import { useColorScheme } from '/@/renderer/themes/use-app-theme';

interface PlayerBarProps {
    className?: string;
    covered?: boolean;
    floating?: boolean;
    visible?: boolean;
}

const SLIDE_SETTLE_MS = 400;

export const PlayerBar = ({
    className,
    covered = false,
    floating,
    visible = true,
}: PlayerBarProps) => {
    const barRef = useRef<HTMLDivElement | null>(null);
    const playerbarOpenDrawer = usePlayerbarOpenDrawer();
    const visualEffects = useVisualEffects();
    const liquidGlassEnabled = usePlayerbarLiquidGlass();
    const liquidGlassAmount = usePlayerbarLiquidGlassAmount();
    const isDark = useColorScheme() === 'dark';
    const prevVisibleRef = useRef(visible);
    const [isSliding, setIsSliding] = useState(false);

    useEffect(() => {
        if (prevVisibleRef.current === visible) {
            return undefined;
        }
        prevVisibleRef.current = visible;
        setIsSliding(true);
        const timer = setTimeout(() => {
            setIsSliding(false);
        }, SLIDE_SETTLE_MS);
        return () => clearTimeout(timer);
    }, [visible]);

    const showLiquidGlass = Boolean(floating && visualEffects && liquidGlassEnabled && visible);
    const liquidGlassActive = showLiquidGlass && !isSliding && !covered;

    const glassStyle = useMemo<CSSProperties | undefined>(() => {
        if (!showLiquidGlass) {
            return undefined;
        }
        const params = computeLiquidGlassParams(liquidGlassAmount, isDark);
        return {
            backdropFilter: liquidGlassActive
                ? `url(#${LIQUID_GLASS_FILTER_ID}) saturate(${params.saturation}) brightness(${params.brightness})`
                : undefined,
            background: params.tintBg,
        };
    }, [isDark, liquidGlassActive, liquidGlassAmount, showLiquidGlass]);

    return (
        <div
            aria-hidden={!visible}
            className={clsx(
                {
                    [styles.container]: true,
                    [styles.floating]: floating,
                    [styles.hidden]: !visible,
                    [styles.liquidGlass]: showLiquidGlass,
                    [styles.noBlur]: floating && !visualEffects,
                    [styles.openDrawer]: playerbarOpenDrawer,
                    [styles.sliding]: floating && isSliding,
                },
                className,
            )}
            id="player-bar"
            ref={barRef}
            style={glassStyle}
        >
            {showLiquidGlass && (
                <LiquidGlassBackdrop
                    amount={liquidGlassAmount}
                    isDark={isDark}
                    targetRef={barRef}
                />
            )}
            <div className={styles.playerbarContent}>
                <Playerbar />
            </div>
        </div>
    );
};
