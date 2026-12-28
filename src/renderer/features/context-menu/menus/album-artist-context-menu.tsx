import { useMemo } from 'react';

import { isOxArtistFavorite } from '/@/renderer/api/catalog/catalog-controller';
import { OX_CATALOG_SERVER_ID } from '/@/renderer/api/catalog/catalog-data-adapter';
import { GetInfoAction } from '/@/renderer/features/context-menu/actions/get-info-action';
import { PlayAction } from '/@/renderer/features/context-menu/actions/play-action';
import { SetFavoriteAction } from '/@/renderer/features/context-menu/actions/set-favorite-action';
import { useCurrentServerId, useShowFavorites } from '/@/renderer/store';
import { ContextMenu } from '/@/shared/components/context-menu/context-menu';
import { AlbumArtist, Artist, LibraryItem } from '/@/shared/types/domain-types';

interface AlbumArtistContextMenuProps {
    items: (AlbumArtist | Artist)[];
    type: LibraryItem.ALBUM_ARTIST | LibraryItem.ARTIST;
}

export const AlbumArtistContextMenu = ({ items, type }: AlbumArtistContextMenuProps) => {
    const serverId = useCurrentServerId();
    const showFavorites = useShowFavorites();
    const isOxCatalog = !serverId || serverId === OX_CATALOG_SERVER_ID;

    const { ids, isFavorite } = useMemo(() => {
        const ids = items.map((item) => item.id);
        const isFavorite =
            items.length > 0 &&
            items.every((item) =>
                isOxCatalog ? isOxArtistFavorite(item.id) : Boolean(item.userFavorite),
            );
        return { ids, isFavorite };
    }, [isOxCatalog, items]);

    return (
        <ContextMenu.Content>
            <PlayAction ids={ids} itemType={type} />
            {showFavorites && (
                <>
                    <ContextMenu.Divider />
                    <SetFavoriteAction ids={ids} isFavorite={isFavorite} itemType={type} />
                </>
            )}
            <ContextMenu.Divider />
            <GetInfoAction disabled={items.length === 0} items={items} />
        </ContextMenu.Content>
    );
};
