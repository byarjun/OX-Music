import type { ImgHTMLAttributes } from 'react';

import { useEffect, useState } from 'react';

import { refreshLocalBackendToken } from '/@/shared/utils/local-backend-url';
import { useSmartCoverUrl } from '/@/shared/utils/smart-cover-crop';

interface SmartCoverImgProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
    src: null | string | undefined;
}

/**
 * Drop-in `<img>` replacement that automatically removes baked-in YouTube
 * black letterbox bars and solid colored pillarbox sidebars before display.
 */
export function SmartCoverImg({
    alt = '',
    className,
    onError,
    src,
    style,
    ...props
}: SmartCoverImgProps) {
    const tokenizedSrc = src ? refreshLocalBackendToken(src) : src;
    const resolvedSrc = useSmartCoverUrl(tokenizedSrc);
    const [failedSrc, setFailedSrc] = useState<string>('');

    useEffect(() => {
        setFailedSrc('');
    }, [resolvedSrc]);

    if (!resolvedSrc || failedSrc === resolvedSrc) {
        return <span aria-hidden="true" className={className} style={style} />;
    }

    return (
        <img
            alt={alt}
            className={className}
            onError={(event) => {
                setFailedSrc(resolvedSrc);
                onError?.(event);
            }}
            src={resolvedSrc}
            style={style}
            {...props}
        />
    );
}
