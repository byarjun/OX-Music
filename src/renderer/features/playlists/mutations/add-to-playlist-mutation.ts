import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AxiosError } from 'axios';

import { api } from '/@/renderer/api';
import { OX_CATALOG_SERVER_ID } from '/@/renderer/api/catalog/catalog-data-adapter';
import { useRecentPlaylists } from '/@/renderer/features/playlists/hooks/use-recent-playlists';
import {
    applyAddToPlaylistOptimisticUpdates,
    invalidatePlaylistQueries,
    PreviousQueryData,
    restorePlaylistQueryData,
} from '/@/renderer/features/playlists/mutations/playlist-optimistic-updates';
import { MutationHookArgs } from '/@/renderer/lib/react-query';
import { useCurrentServerId } from '/@/renderer/store';
import { AddToPlaylistArgs, AddToPlaylistResponse } from '/@/shared/types/domain-types';

export const useAddToPlaylist = (args: MutationHookArgs) => {
    const { options } = args || {};
    const queryClient = useQueryClient();
    const currentServerId = useCurrentServerId() || OX_CATALOG_SERVER_ID;

    const { addRecentPlaylist } = useRecentPlaylists(currentServerId);

    return useMutation<AddToPlaylistResponse, AxiosError, AddToPlaylistArgs, PreviousQueryData[]>({
        ...options,
        mutationFn: (mutationArgs) => {
            return api.controller.addToPlaylist({
                ...mutationArgs,
                apiClientProps: {
                    serverId: mutationArgs.apiClientProps.serverId || currentServerId,
                },
            });
        },
        onError: (err, _variables, context) => {
            if (context?.length) {
                restorePlaylistQueryData(queryClient, context);
            }
            options?.onError?.(err);
        },
        onMutate: (variables) => {
            const serverId = variables.apiClientProps.serverId || currentServerId;
            return applyAddToPlaylistOptimisticUpdates(queryClient, {
                ...variables,
                apiClientProps: { serverId },
            });
        },
        onSuccess: (_data, variables, context) => {
            const serverId = variables.apiClientProps.serverId || currentServerId;
            if (serverId) {
                invalidatePlaylistQueries(queryClient, serverId, variables.query.id);
                addRecentPlaylist(variables.query.id);
            }

            options?.onSuccess?.(_data, variables, context);
        },
    });
};
