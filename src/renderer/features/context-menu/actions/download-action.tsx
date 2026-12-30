import isElectron from 'is-electron';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '/@/renderer/api';
import { OX_CATALOG_SERVER_ID } from '/@/renderer/api/catalog/catalog-data-adapter';
import { useCurrentServer } from '/@/renderer/store';
import { isLocalSongId } from '/@/renderer/store/network.store';
import { logger } from '/@/renderer/utils/logger';
import { ContextMenu } from '/@/shared/components/context-menu/context-menu';
import { toast } from '/@/shared/components/toast/toast';

interface DownloadActionProps {
    ids: string[];
}

const utils = isElectron() ? window.api.utils : null;

const triggerBrowserDownload = (downloadUrl: string) => {
    try {
        const target = new URL(downloadUrl, window.location.href);
        if (target.origin === window.location.origin) {
            const link = document.createElement('a');
            link.href = target.toString();
            link.download = '';
            link.rel = 'noopener noreferrer';
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            return;
        }
    } catch {
        // Fallback to opening URL below
    }

    window.open(downloadUrl, '_blank', 'noopener,noreferrer');
};

export const startItemDownloads = (ids: string[], serverId?: string): number => {
    let startedCount = 0;
    for (const id of ids) {
        if (!id || isLocalSongId(id)) {
            continue;
        }
        const downloadUrl = api.controller.getDownloadUrl({
            apiClientProps: { serverId: serverId || OX_CATALOG_SERVER_ID },
            query: { id },
        });
        if (!downloadUrl) {
            continue;
        }

        if (isElectron()) {
            utils?.download(downloadUrl);
        } else {
            triggerBrowserDownload(downloadUrl);
        }
        startedCount += 1;
    }
    return startedCount;
};

export const DownloadAction = ({ ids }: DownloadActionProps) => {
    const { t } = useTranslation();
    const server = useCurrentServer();
    const hasLocalItem = ids.some((id) => isLocalSongId(id));

    const onSelect = useCallback(async () => {
        if (!ids.length || hasLocalItem) {
            return;
        }

        try {
            const startedCount = startItemDownloads(ids, server?.id);
            if (startedCount === 0) {
                return;
            }

            toast[isElectron() ? 'info' : 'success']({
                message: t('action.downloadStarted', {
                    count: startedCount,
                    postProcess: 'sentenceCase',
                }),
            });
        } catch (error) {
            logger.error('Failed to download items', { error, ids });
            toast.error({
                message: t('error.genericError', { postProcess: 'sentenceCase' }),
            });
        }
    }, [hasLocalItem, ids, server, t]);

    return (
        <ContextMenu.Item
            disabled={ids.length > 1 || hasLocalItem}
            leftIcon="download"
            onSelect={onSelect}
        >
            {t('page.contextMenu.download')}
        </ContextMenu.Item>
    );
};
