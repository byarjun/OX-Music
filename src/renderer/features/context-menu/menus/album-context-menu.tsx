import { useMemo } from 'react';

import { isOxAlbumFavorite } from '/@/renderer/api/catalog/catalog-controller';
import { OX_CATALOG_SERVER_ID } from '/@/renderer/api/catalog/catalog-data-adapter';
import { AddToPlaylistAction } from '/@/renderer/features/context-menu/actions/add-to-playlist-action';
import { DownloadAction } from '/@/renderer/features/context-menu/actions/download-action';
import { EditMetadataAction } from '/@/renderer/features/context-menu/actions/edit-metadata-action';
import { GetInfoAction } from '/@/renderer/features/context-menu/actions/get-info-action';
import { GoToAction } from '/@/renderer/features/context-menu/actions/go-to-action';
import { PlayAction } from '/@/renderer/features/context-menu/actions/play-action';
import { PlayAlbumRadioAction } from '/@/renderer/features/context-menu/actions/play-album-radio-action';
import { SetFavoriteAction } from '/@/renderer/features/context-menu/actions/set-favorite-action';
import { SetRatingAction } from '/@/renderer/features/context-menu/actions/set-rating-action';
import { ShareAction } from '/@/renderer/features/context-menu/actions/share-action';
import { ContextMenuPreview } from '/@/renderer/features/context-menu/components/context-menu-preview';
import { useCurrentServerId } from '/@/renderer/store';
import { ContextMenu } from '/@/shared/components/context-menu/context-menu';
import { Album, LibraryItem } from '/@/shared/types/domain-types';

interface AlbumContextMenuProps {
    context?: 'home' | 'madeForYou';
    items: Album[];
    type: LibraryItem.ALBUM;
}

export const AlbumContextMenu = ({ context, items, type }: AlbumContextMenuProps) => {
    const serverId = useCurrentServerId();
    const isOxCatalog = !serverId || serverId === OX_CATALOG_SERVER_ID;

    const { ids, isFavorite } = useMemo(() => {
        const ids = items.map((item) => item.id);
        const isFavorite =
            items.length > 0 &&
            items.every((item) =>
                isOxCatalog ? isOxAlbumFavorite(item.id) : Boolean(item.userFavorite),
            );
        return { ids, isFavorite };
    }, [isOxCatalog, items]);

    if (context === 'home' || context === 'madeForYou') {
        return (
            <ContextMenu.Content>
                <PlayAction ids={ids} itemType={LibraryItem.ALBUM} />
                {context === 'home' && <GoToAction items={items} />}
                <GetInfoAction disabled={items.length === 0} items={items} />
            </ContextMenu.Content>
        );
    }

    return (
        <ContextMenu.Content
            bottomStickyContent={<ContextMenuPreview items={items} itemType={type} />}
        >
            <PlayAction ids={ids} itemType={LibraryItem.ALBUM} />
            <PlayAlbumRadioAction album={items[0]} disabled={items.length > 1} />
            <ContextMenu.Divider />
            <AddToPlaylistAction items={ids} itemType={LibraryItem.ALBUM} />
            <ContextMenu.Divider />
            <SetFavoriteAction ids={ids} isFavorite={isFavorite} itemType={LibraryItem.ALBUM} />
            <SetRatingAction ids={ids} itemType={LibraryItem.ALBUM} />
            {!isOxCatalog && (
                <>
                    <ContextMenu.Divider />
                    <DownloadAction ids={ids} />
                    <ShareAction ids={ids} itemType={LibraryItem.ALBUM} />
                </>
            )}
            <ContextMenu.Divider />
            <GoToAction items={items} />
            <ContextMenu.Divider />
            {!isOxCatalog && <EditMetadataAction albumIds={ids} />}
            <GetInfoAction disabled={items.length === 0} items={items} />
        </ContextMenu.Content>
    );
};
