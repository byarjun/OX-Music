import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, useRef } from 'react';
import { useLocation, useParams } from 'react-router';

import { getCachedOxAlbumDetail } from '/@/renderer/api/catalog/catalog-controller';
import { OX_CATALOG_SERVER_ID } from '/@/renderer/api/catalog/catalog-data-adapter';
import { useItemImageUrl } from '/@/renderer/components/item-image/item-image';
import { NativeScrollArea } from '/@/renderer/components/native-scroll-area/native-scroll-area';
import { albumQueries } from '/@/renderer/features/albums/api/album-api';
import { AlbumDetailContent } from '/@/renderer/features/albums/components/album-detail-content';
import { AlbumDetailHeader } from '/@/renderer/features/albums/components/album-detail-header';
import { OxAlbumPageView } from '/@/renderer/features/albums/components/ox-album-page-view';
import { AnimatedPage } from '/@/renderer/features/shared/components/animated-page';
import {
    LibraryBackgroundImage,
    LibraryBackgroundOverlay,
} from '/@/renderer/features/shared/components/library-background-overlay';
import { LibraryContainer } from '/@/renderer/features/shared/components/library-container';
import { PageErrorBoundary } from '/@/renderer/features/shared/components/page-error-boundary';
import { DetailPageSkeleton } from '/@/renderer/features/shared/components/page-skeletons';
import { useFastAverageColor } from '/@/renderer/hooks';
import { useAlbumBackground, useCurrentServer, useCurrentServerId } from '/@/renderer/store';
import { Album, LibraryItem } from '/@/shared/types/domain-types';

const ALBUM_DETAIL_BG_FALLBACK = 'var(--theme-colors-foreground-muted)';

const OxAlbumDetailRouteContent = ({ albumId }: { albumId: string }) => {
    const scrollAreaRef = useRef<HTMLDivElement>(null);
    const serverId = useCurrentServerId();
    const location = useLocation();
    const locationAlbum = (location.state as null | { item?: Partial<Album> })?.item;
    const seedAlbum =
        locationAlbum && locationAlbum.id === albumId ? (locationAlbum as Album) : undefined;

    const detailQuery = useQuery({
        ...albumQueries.detail({ query: { id: albumId }, serverId }),
        initialData: () => getCachedOxAlbumDetail(albumId),
        placeholderData: seedAlbum,
    });

    return (
        <AnimatedPage key={`album-detail-${albumId}`}>
            <NativeScrollArea hideScrollbars noHeader ref={scrollAreaRef}>
                <OxAlbumPageView
                    album={detailQuery.data}
                    albumId={albumId}
                    isLoading={detailQuery.isLoading}
                    isLoadingTracks={detailQuery.isPlaceholderData && detailQuery.isFetching}
                    onRetry={() => void detailQuery.refetch()}
                />
            </NativeScrollArea>
        </AnimatedPage>
    );
};

const StandardAlbumDetailRoute = () => {
    const scrollAreaRef = useRef<HTMLDivElement>(null);
    const headerRef = useRef<HTMLDivElement>(null);
    const { albumBackgroundBlur } = useAlbumBackground();

    const { albumId } = useParams() as { albumId: string };
    const serverId = useCurrentServerId();

    const detailQuery = useSuspenseQuery({
        ...albumQueries.detail({ query: { id: albumId }, serverId }),
    });

    const fallbackImageUrl = useItemImageUrl({
        id: detailQuery?.data?.imageId || undefined,
        itemType: LibraryItem.ALBUM,
        type: 'itemCard',
    });

    const effectiveImageUrl = detailQuery?.data?.imageUrl || fallbackImageUrl || '';

    const { background: backgroundColor } = useFastAverageColor({
        id: albumId,
        src: effectiveImageUrl,
        srcLoaded: true,
    });

    const background = backgroundColor ?? ALBUM_DETAIL_BG_FALLBACK;

    const showBlurredImage = Boolean(effectiveImageUrl);

    return (
        <AnimatedPage key={`album-detail-${albumId}`}>
            <NativeScrollArea hideScrollbars noHeader ref={scrollAreaRef}>
                {showBlurredImage ? (
                    <LibraryBackgroundImage
                        blur={albumBackgroundBlur || 2.5}
                        headerRef={headerRef}
                        imageUrl={effectiveImageUrl}
                    />
                ) : (
                    <LibraryBackgroundOverlay backgroundColor={background} headerRef={headerRef} />
                )}
                <LibraryContainer>
                    <AlbumDetailHeader ref={headerRef as React.Ref<HTMLDivElement>} />
                    <AlbumDetailContent />
                </LibraryContainer>
            </NativeScrollArea>
        </AnimatedPage>
    );
};

const AlbumDetailRoute = () => {
    const server = useCurrentServer();
    const { albumId } = useParams() as { albumId: string };

    if (!server || server.id === OX_CATALOG_SERVER_ID) {
        return <OxAlbumDetailRouteContent albumId={albumId} key={`ox-album-${albumId}`} />;
    }

    return (
        <Suspense fallback={<DetailPageSkeleton />} key={`album-detail-suspense-${albumId}`}>
            <StandardAlbumDetailRoute />
        </Suspense>
    );
};

const AlbumDetailRouteWithBoundary = () => {
    return (
        <PageErrorBoundary>
            <AlbumDetailRoute />
        </PageErrorBoundary>
    );
};

export default AlbumDetailRouteWithBoundary;
