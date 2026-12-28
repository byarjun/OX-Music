import { useId } from 'react';
import { useLocation } from 'react-router';

import { OxSearchView } from '/@/renderer/features/search/components/ox-search-view';
import { AnimatedPage } from '/@/renderer/features/shared/components/animated-page';
import { PageErrorBoundary } from '/@/renderer/features/shared/components/page-error-boundary';
import { ScrollArea } from '/@/shared/components/scroll-area/scroll-area';

const SearchRoute = () => {
    const { state: locationState } = useLocation();
    const localNavigationId = useId();
    const navigationId = locationState?.navigationId || localNavigationId;

    return (
        <AnimatedPage key={`search-${navigationId}`}>
            <ScrollArea allowDragScroll scrollY style={{ height: '100%', width: '100%' }}>
                <OxSearchView />
            </ScrollArea>
        </AnimatedPage>
    );
};

const SearchRouteWithBoundary = () => {
    return (
        <PageErrorBoundary>
            <SearchRoute />
        </PageErrorBoundary>
    );
};

export default SearchRouteWithBoundary;
