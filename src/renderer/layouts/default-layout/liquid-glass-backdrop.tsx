import { type CSSProperties, memo, type RefObject, useEffect, useState } from 'react';

import { computeLiquidGlassDisplacementField, computeLiquidGlassParams } from './liquid-glass-math';
import styles from './player-bar.module.css';

export const LIQUID_GLASS_FILTER_ID = 'ox-liquid-glass-filter';

const BAR_BORDER_RADIUS_PX = 20;

interface FilterState {
    dataUrl: string;
    height: number;
    width: number;
}

interface LiquidGlassBackdropProps {
    amount: number;
    isDark: boolean;
    targetRef: RefObject<HTMLDivElement | null>;
}

function renderDisplacementDataUrl(width: number, height: number, bezelPx: number): string {
    const safeW = Math.max(16, Math.round(width));
    const safeH = Math.max(16, Math.round(height));
    const field = computeLiquidGlassDisplacementField(safeW, safeH, BAR_BORDER_RADIUS_PX, bezelPx);

    const canvas = document.createElement('canvas');
    canvas.width = field.width;
    canvas.height = field.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        return '';
    }
    const imageData = ctx.createImageData(field.width, field.height);
    imageData.data.set(field.data);
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
}

export const LiquidGlassBackdrop = memo(
    ({ amount, isDark, targetRef }: LiquidGlassBackdropProps) => {
        const [size, setSize] = useState<{ height: number; width: number }>({
            height: 80,
            width: 0,
        });
        const [filterState, setFilterState] = useState<FilterState | null>(null);
        const params = computeLiquidGlassParams(amount, isDark, size.height);

        useEffect(() => {
            const el = targetRef.current;
            if (!el) {
                return undefined;
            }

            const updateSize = () => {
                const rect = el.getBoundingClientRect();
                const nextW = Math.round(rect.width);
                const nextH = Math.round(rect.height);
                if (nextW < 4 || nextH < 4) {
                    return;
                }
                setSize((prev) =>
                    prev.width === nextW && prev.height === nextH
                        ? prev
                        : { height: nextH, width: nextW },
                );
            };

            updateSize();
            const observer = new ResizeObserver(updateSize);
            observer.observe(el);
            return () => observer.disconnect();
        }, [targetRef]);

        useEffect(() => {
            if (size.width < 4 || size.height < 4) {
                return;
            }
            const dataUrl = renderDisplacementDataUrl(size.width, size.height, params.bezelPx);
            if (!dataUrl) {
                return;
            }
            setFilterState({
                dataUrl,
                height: size.height,
                width: size.width,
            });
        }, [params.bezelPx, size.height, size.width]);

        const overlayStyle = {
            '--lg-edge-highlight': params.edgeHighlight,
            '--lg-sheen-opacity': params.sheenOpacity,
        } as CSSProperties;

        return (
            <>
                {filterState && (
                    <svg aria-hidden="true" className={styles.liquidGlassSvg} height={0} width={0}>
                        <defs>
                            <filter
                                colorInterpolationFilters="sRGB"
                                filterUnits="userSpaceOnUse"
                                height={filterState.height}
                                id={LIQUID_GLASS_FILTER_ID}
                                primitiveUnits="userSpaceOnUse"
                                width={filterState.width}
                                x={0}
                                y={0}
                            >
                                <feGaussianBlur
                                    in="SourceGraphic"
                                    result="soft"
                                    stdDeviation={params.blurStdDev}
                                />
                                <feImage
                                    height={filterState.height}
                                    href={filterState.dataUrl}
                                    preserveAspectRatio="none"
                                    result="rawMap"
                                    width={filterState.width}
                                    x={0}
                                    y={0}
                                />
                                {/* Soften only the displacement field so glass curvature is silky */}
                                <feGaussianBlur in="rawMap" result="map" stdDeviation="1.4" />
                                {params.dispersionPx > 0 ? (
                                    <>
                                        <feDisplacementMap
                                            in="soft"
                                            in2="map"
                                            result="dispR"
                                            scale={params.scaleR}
                                            xChannelSelector="R"
                                            yChannelSelector="G"
                                        />
                                        <feColorMatrix
                                            in="dispR"
                                            result="chR"
                                            type="matrix"
                                            values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                                        />
                                        <feDisplacementMap
                                            in="soft"
                                            in2="map"
                                            result="dispG"
                                            scale={params.scaleG}
                                            xChannelSelector="R"
                                            yChannelSelector="G"
                                        />
                                        <feColorMatrix
                                            in="dispG"
                                            result="chG"
                                            type="matrix"
                                            values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                                        />
                                        <feDisplacementMap
                                            in="soft"
                                            in2="map"
                                            result="dispB"
                                            scale={params.scaleB}
                                            xChannelSelector="R"
                                            yChannelSelector="G"
                                        />
                                        <feColorMatrix
                                            in="dispB"
                                            result="chB"
                                            type="matrix"
                                            values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                                        />
                                        <feBlend in="chR" in2="chG" mode="screen" result="chRG" />
                                        <feBlend in="chRG" in2="chB" mode="screen" />
                                    </>
                                ) : (
                                    <feDisplacementMap
                                        in="soft"
                                        in2="map"
                                        scale={params.scaleG}
                                        xChannelSelector="R"
                                        yChannelSelector="G"
                                    />
                                )}
                            </filter>
                        </defs>
                    </svg>
                )}
                <div aria-hidden="true" className={styles.liquidGlassSheen} style={overlayStyle} />
            </>
        );
    },
);

LiquidGlassBackdrop.displayName = 'LiquidGlassBackdrop';
