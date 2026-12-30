import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const setStoreMock = vi.fn();
let mockOverlayState = {
    expanded: false,
    videoExpanded: false,
    visualizerExpanded: false,
};

vi.mock('motion/react', () => ({ motion: { div: 'div' } }));
vi.mock('react-router', () => ({ Outlet: () => null }));
vi.mock('/@/renderer/components/item-list/expanded-list-container', () => ({
    ExpandedListContainer: () => null,
}));
vi.mock('/@/renderer/components/item-list/expanded-list-item', () => ({
    ExpandedListItem: () => null,
}));
vi.mock('/@/renderer/features/player/context/player-context', () => ({
    usePlayer: () => ({ mediaPause: vi.fn() }),
}));
vi.mock('/@/renderer/features/shared/components/page-skeletons', () => ({
    PageContainerSkeleton: () => null,
}));
vi.mock('/@/renderer/layouts/default-layout/full-screen-visualizer-overlay', () => ({
    FullScreenVisualizerOverlay: () => null,
}));
vi.mock('/@/renderer/layouts/default-layout/left-sidebar', () => ({
    LeftSidebar: () => null,
}));
vi.mock('/@/renderer/layouts/default-layout/right-sidebar', () => ({
    RightSidebar: () => null,
}));
vi.mock('/@/renderer/store', () => ({
    useFullScreenPlayerStore: {
        getState: () => ({
            ...mockOverlayState,
            actions: { setStore: setStoreMock },
        }),
    },
    useGlobalExpanded: () => null,
    usePlayerStatus: () => 'paused',
    useSidebarRightExpanded: () => false,
}));
vi.mock('/@/renderer/store/access.store', () => ({
    useAccessStore: { getState: () => ({ setAccessState: vi.fn() }) },
}));
vi.mock('/@/renderer/store/settings.store', () => ({
    useRightPanelCurveStyle: () => 'joined',
}));
vi.mock('/@/shared/components/button/button', () => ({ Button: () => null }));
vi.mock('/@/shared/components/icon/icon', () => ({ Icon: () => null }));
vi.mock('/@/shared/types/types', () => ({ PlayerStatus: { PLAYING: 'playing' } }));

import { collapseFullScreenOverlaysIfOpen } from '../src/renderer/layouts/default-layout/main-content';

const read = (relPath: string) => readFileSync(resolve(process.cwd(), relPath), 'utf8');

describe('H2 access-blocking recovery and fullscreen visibility', () => {
    it('collapses fullscreen lyrics, video, and visualizer overlays when any is open', () => {
        setStoreMock.mockClear();
        mockOverlayState = { expanded: false, videoExpanded: false, visualizerExpanded: false };
        expect(collapseFullScreenOverlaysIfOpen()).toBe(false);
        expect(setStoreMock).not.toHaveBeenCalled();

        mockOverlayState = { expanded: true, videoExpanded: true, visualizerExpanded: true };
        expect(collapseFullScreenOverlaysIfOpen()).toBe(true);
        expect(setStoreMock).toHaveBeenCalledWith({
            expanded: false,
            videoExpanded: false,
            visualizerExpanded: false,
        });
    });

    it('hides all three fullscreen overlays while accessDisabled is true', () => {
        const defaultLayout = read('src/renderer/layouts/default-layout.tsx');
        const mainContent = read('src/renderer/layouts/default-layout/main-content.tsx');
        const responsiveLayout = read('src/renderer/layouts/responsive-layout.tsx');

        expect(defaultLayout).toContain('{!accessDisabled && (');
        expect(defaultLayout).toContain('<FullScreenOverlay />');
        expect(mainContent).toContain('{!accessDisabled && <FullScreenVisualizerOverlay />}');
        expect(mainContent).toContain('collapseFullScreenOverlaysIfOpen();');
        expect(responsiveLayout).toContain('{!shell && !accessDisabled && (');
        expect(responsiveLayout).toContain('<FullScreenVideoOverlay />');
        expect(responsiveLayout).toContain('if (shell || accessDisabled) return;');
    });
});
