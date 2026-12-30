import type { ImgHTMLAttributes } from 'react';

import { useSmartCoverUrl } from '/@/shared/utils/smart-cover-crop';

interface SmartCoverImgProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
    src: null | string | undefined;
}

/**
 * Drop-in `<img>` replacement that automatically removes baked-in YouTube
 * black letterbox bars and solid colored pillarbox sidebars before display.
 */
export function SmartCoverImg({ alt = '', className, src, style, ...props }: SmartCoverImgProps) {
    const resolvedSrc = useSmartCoverUrl(src);

    if (!resolvedSrc) {
        return <span aria-hidden="true" className={className} style={style} />;
    }

    return <img alt={alt} className={className} src={resolvedSrc} style={style} {...props} />;
}
