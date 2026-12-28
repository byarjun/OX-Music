import { useMemo } from 'react';

import { isOxSongFavorite } from '/@/renderer/api/catalog/catalog-controller';
import { OX_CATALOG_SERVER_ID } from '/@/renderer/api/catalog/catalog-data-adapter';
import { AddToPlaylistAction } from '/@/renderer/features/context-menu/actions/add-to-playlist-action';
import { DownloadAction } from '/@/renderer/features/context-menu/actions/download-action';
import { GetInfoAction } from '/@/renderer/features/context-menu/actions/get-info-action';
import { GoToAction } from '/@/renderer/features/context-menu/actions/go-to-action';
import { PlayAction } from '/@/renderer/features/context-menu/actions/play-action';
import { RemoveFromPlaylistAction } from '/@/renderer/features/context-menu/actions/remove-from-playlist-action';
import { SetFavoriteAction } from '/@/renderer/features/context-menu/actions/set-favorite-action';
import { useCurrentServerId } from '/@/renderer/store';
import { ContextMenu } from '/@/shared/components/context-menu/context-menu';
import { LibraryItem, Song } from '/@/shared/types/domain-types';

interface PlaylistSongContextMenuProps {
    hideAddToPlaylist?: boolean;
    items: Song[];
    type: LibraryItem.PLAYLIST_SONG;
}

export const PlaylistSongContextMenu = ({
    hideAddToPlaylist,
    items,
    type,
}: PlaylistSongContextMenuProps) => {
    const serverId = useCurrentServerId();
    const isOxCatalog = !serverId || serverId === OX_CATALOG_SERVER_ID;

    const { ids, isFavorite } = useMemo(() => {
        const ids = items.map((item) => item.id);
        const isFavorite =
            items.length > 0 &&
            items.every((item) =>
                isOxCatalog ? isOxSongFavorite(item.id) : Boolean(item.userFavorite),
            );
        return { ids, isFavorite };
    }, [isOxCatalog, items]);

    return (
        <ContextMenu.Content>
            <PlayAction ids={ids} itemType={type} songs={items} />
            <ContextMenu.Divider />
            <RemoveFromPlaylistAction items={items} />
            {!hideAddToPlaylist && <AddToPlaylistAction items={ids} itemType={type} />}
            <ContextMenu.Divider />
            <SetFavoriteAction ids={ids} isFavorite={isFavorite} itemType={type} />
            <ContextMenu.Divider />
            <DownloadAction ids={ids} />
            <ContextMenu.Divider />
            <GoToAction items={items} />
            <GetInfoAction disabled={items.length === 0} items={items} />
        </ContextMenu.Content>
    );
};
