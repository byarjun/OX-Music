import clsx from 'clsx';
import { t } from 'i18next';
import { MouseEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './create-playlist-form.module.css';

import { cacheOxSongs } from '/@/renderer/api/catalog/catalog-controller';
import { OX_CATALOG_SERVER_ID } from '/@/renderer/api/catalog/catalog-data-adapter';
import {
    PlaylistQueryBuilder,
    PlaylistQueryBuilderRef,
} from '/@/renderer/features/playlists/components/playlist-query-builder';
import { useAddToPlaylist } from '/@/renderer/features/playlists/mutations/add-to-playlist-mutation';
import { useCreatePlaylist } from '/@/renderer/features/playlists/mutations/create-playlist-mutation';
import { useUploadPlaylistImage } from '/@/renderer/features/playlists/mutations/upload-playlist-image-mutation';
import { convertQueryGroupToNDQuery } from '/@/renderer/features/playlists/utils';
import { useCurrentServer } from '/@/renderer/store';
import { hasFeature } from '/@/shared/api/utils';
import { DragDropZone } from '/@/shared/components/drag-drop-zone/drag-drop-zone';
import { FileButton } from '/@/shared/components/file-button/file-button';
import { Icon } from '/@/shared/components/icon/icon';
import { closeAllModals, openModal } from '/@/shared/components/modal/modal';
import { Stack } from '/@/shared/components/stack/stack';
import { Switch } from '/@/shared/components/switch/switch';
import { Text } from '/@/shared/components/text/text';
import { toast } from '/@/shared/components/toast/toast';
import { useForm } from '/@/shared/hooks/use-form';
import {
    CreatePlaylistBody,
    ServerListItem,
    ServerType,
    Song,
    SongListSort,
} from '/@/shared/types/domain-types';
import { ServerFeature } from '/@/shared/types/features-types';

const MAX_NAME_LENGTH = 80;

interface CreatePlaylistFormProps {
    onCancel: () => void;
    songs?: Song[];
}

export const CreatePlaylistForm = ({ onCancel, songs }: CreatePlaylistFormProps) => {
    const { t } = useTranslation();

    const createPlaylistMutation = useCreatePlaylist({});
    const addToPlaylistMutation = useAddToPlaylist({});
    const uploadImageMutation = useUploadPlaylistImage({});

    const server = useCurrentServer();
    const queryBuilderRef = useRef<PlaylistQueryBuilderRef>(null);

    const form = useForm<CreatePlaylistBody>({
        initialValues: {
            comment: '',
            name: '',
            public: false,
            queryBuilderRules: undefined,
        },
    });
    const [isSmartPlaylist, setIsSmartPlaylist] = useState(false);
    const [step, setStep] = useState<1 | 2>(1);
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [pendingPreviewUrl, setPendingPreviewUrl] = useState<null | string>(null);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (!pendingFile) {
            setPendingPreviewUrl(null);
            return;
        }
        const url = URL.createObjectURL(pendingFile);
        setPendingPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [pendingFile]);

    const isPrefilledPlaylist = !!songs && songs.length > 0;

    const handleSubmit = form.onSubmit(async (values) => {
        if (!server) return;

        // If creating a smart playlist and we're on the first step, advance to step 2
        // to configure the query instead of submitting immediately.
        if (isSmartPlaylist && step === 1) {
            setStep(2);
            return;
        }

        const smartPlaylist = queryBuilderRef.current?.getFilters();

        const sortValue =
            isSmartPlaylist && smartPlaylist?.extraFilters?.sortBy?.[0]
                ? smartPlaylist.extraFilters.sortBy[0]
                : undefined;

        const rules =
            isSmartPlaylist && smartPlaylist?.filters
                ? {
                      ...convertQueryGroupToNDQuery(smartPlaylist.filters),
                      limit: smartPlaylist.extraFilters.limit,
                      limitPercent: smartPlaylist.extraFilters.limitPercent,
                      sort: sortValue || '+dateAdded',
                  }
                : undefined;

        setIsSaving(true);
        try {
            const data = await createPlaylistMutation.mutateAsync({
                apiClientProps: { serverId: server.id },
                body: {
                    ...values,
                    comment: values.comment?.trim() || undefined,
                    name: values.name.trim(),
                    ...(rules ? { queryBuilderRules: rules } : {}),
                },
            });

            let hadPartialError = false;
            if (pendingFile && data?.id) {
                try {
                    const buffer = await pendingFile.arrayBuffer();
                    await uploadImageMutation.mutateAsync({
                        apiClientProps: { serverId: server.id },
                        body: { image: new Uint8Array(buffer) },
                        query: { id: data.id },
                    });
                } catch (uploadErr: any) {
                    hadPartialError = true;
                    toast.error({
                        message: uploadErr?.message,
                        title: t('error.genericError'),
                    });
                }
            }

            if (songs && songs.length > 0 && data?.id) {
                try {
                    cacheOxSongs(songs);
                    await addToPlaylistMutation.mutateAsync({
                        apiClientProps: { serverId: server.id },
                        body: { songId: songs.map((song) => song.id) },
                        query: { id: data.id },
                    });
                } catch (addErr: any) {
                    hadPartialError = true;
                    toast.error({
                        message: addErr?.message,
                        title: t('error.genericError'),
                    });
                }
            }

            if (!hadPartialError) {
                toast.success({
                    message: t('form.createPlaylist.success'),
                });
            }

            onCancel();
        } catch (err: any) {
            toast.error({
                message: err?.message,
                title: t('error.genericError'),
            });
        } finally {
            setIsSaving(false);
        }
    });

    const isPublicDisplayed = hasFeature(server, ServerFeature.PUBLIC_PLAYLIST);
    const isCoverImageDisplayed =
        hasFeature(server, ServerFeature.PLAYLIST_IMAGE_UPLOAD) ||
        server?.id === OX_CATALOG_SERVER_ID;
    const isDescriptionDisplayed =
        !server?.type ||
        server.type === ServerType.NAVIDROME ||
        server.type === ServerType.SUBSONIC ||
        server.id === OX_CATALOG_SERVER_ID;
    const isSmartSwitchDisplayed =
        server?.type === ServerType.NAVIDROME &&
        hasFeature(server, ServerFeature.PLAYLISTS_SMART) &&
        !isPrefilledPlaylist;
    const hasSwitches = isPublicDisplayed || isSmartSwitchDisplayed;
    const nameValue = form.values.name ?? '';
    const isSubmitDisabled = !nameValue.trim() || isSaving;

    const handleFileSelect = (file: File | null) => {
        if (!file) return;
        setPendingFile(file);
    };

    const nameLabel = t('form.createPlaylist.input', { context: 'name' });
    const descLabel = t('form.createPlaylist.input', { context: 'description' });

    const fieldNodes = (
        <div className={styles.fields}>
            <div className={styles.fieldGroup}>
                <div className={styles.fieldLabelRow}>
                    <label className={styles.fieldLabel} htmlFor="ox-create-playlist-name">
                        {nameLabel}
                    </label>
                    {nameValue.length > 0 && (
                        <span className={styles.fieldMeta}>
                            {nameValue.length}/{MAX_NAME_LENGTH}
                        </span>
                    )}
                </div>
                <input
                    autoComplete="off"
                    className={styles.input}
                    data-autofocus
                    id="ox-create-playlist-name"
                    maxLength={MAX_NAME_LENGTH}
                    onChange={(e) => form.setFieldValue('name', e.currentTarget.value)}
                    placeholder="Late night mix"
                    required
                    type="text"
                    value={nameValue}
                />
            </div>

            {isDescriptionDisplayed && (
                <div className={clsx(styles.fieldGroup, styles.fieldGroupGrow)}>
                    <div className={styles.fieldLabelRow}>
                        <label className={styles.fieldLabel} htmlFor="ox-create-playlist-desc">
                            {descLabel}
                        </label>
                        <span className={styles.fieldMeta}>{t('common.optional', 'Optional')}</span>
                    </div>
                    <textarea
                        className={styles.textarea}
                        id="ox-create-playlist-desc"
                        onChange={(e) => form.setFieldValue('comment', e.currentTarget.value)}
                        placeholder="Add a short note or mood..."
                        value={form.values.comment ?? ''}
                    />
                </div>
            )}
        </div>
    );

    return (
        <form className={styles.form} onSubmit={handleSubmit}>
            <p className={styles.subtitle}>
                {isPrefilledPlaylist
                    ? `Save ${songs.length} selected ${songs.length === 1 ? 'track' : 'tracks'} into a new playlist.`
                    : 'Give your playlist a cover, name, and optional note.'}
            </p>

            {step === 1 &&
                (isCoverImageDisplayed ? (
                    <div className={styles.grid}>
                        <div
                            className={clsx(
                                styles.coverShell,
                                pendingPreviewUrl && styles.coverShellFilled,
                            )}
                        >
                            <DragDropZone
                                accept="image/*"
                                className={styles.coverDropzone}
                                mode="file"
                                onFileSelected={handleFileSelect}
                            >
                                {pendingPreviewUrl ? (
                                    <>
                                        <img
                                            alt=""
                                            className={styles.coverPreviewImg}
                                            src={pendingPreviewUrl}
                                        />
                                        <div className={styles.coverOverlay}>
                                            <FileButton
                                                accept="image/*"
                                                onChange={handleFileSelect}
                                            >
                                                {({ onClick }: { onClick: () => void }) => (
                                                    <button
                                                        className={styles.coverOverlayBtn}
                                                        onClick={onClick}
                                                        type="button"
                                                    >
                                                        <Icon icon="edit" size={14} />
                                                        <span>Change</span>
                                                    </button>
                                                )}
                                            </FileButton>
                                            <button
                                                aria-label="Remove cover"
                                                className={clsx(
                                                    styles.coverOverlayBtn,
                                                    styles.coverOverlayBtnDanger,
                                                )}
                                                onClick={() => setPendingFile(null)}
                                                type="button"
                                            >
                                                <Icon icon="delete" size={14} />
                                            </button>
                                        </div>
                                    </>
                                ) : (
                                    <FileButton accept="image/*" onChange={handleFileSelect}>
                                        {({ onClick }: { onClick: () => void }) => (
                                            <button
                                                className={styles.coverEmptyBtn}
                                                onClick={onClick}
                                                type="button"
                                            >
                                                <span className={styles.coverIconBadge}>
                                                    <Icon icon="uploadImage" size={20} />
                                                </span>
                                                <span className={styles.coverCta}>Add cover</span>
                                                <span className={styles.coverHint}>
                                                    Click or drop image
                                                </span>
                                            </button>
                                        )}
                                    </FileButton>
                                )}
                            </DragDropZone>
                        </div>

                        {fieldNodes}
                    </div>
                ) : (
                    <div className={styles.gridSingle}>{fieldNodes}</div>
                ))}

            {step === 1 && hasSwitches && (
                <div className={styles.switchesBar}>
                    {isPublicDisplayed && (
                        <Switch
                            label={t('form.createPlaylist.input', {
                                context: 'public',
                            })}
                            {...form.getInputProps('public', {
                                type: 'checkbox',
                            })}
                        />
                    )}
                    {isSmartSwitchDisplayed && (
                        <Switch
                            checked={isSmartPlaylist}
                            label="Smart playlist"
                            onChange={(e) => {
                                const next = e.currentTarget.checked;
                                setIsSmartPlaylist(next);
                                if (!next) {
                                    setStep(1);
                                }
                            }}
                        />
                    )}
                </div>
            )}

            {isSmartPlaylist && step === 2 && (
                <Stack pt="0.25rem">
                    <Text fw={600} size="sm">
                        Query Editor
                    </Text>
                    <PlaylistQueryBuilder
                        limit={undefined}
                        query={undefined}
                        ref={queryBuilderRef}
                        sortBy={[SongListSort.ALBUM]}
                        sortOrder="asc"
                    />
                </Stack>
            )}

            <div className={styles.footer}>
                <div className={styles.footerMeta}>
                    {isSmartPlaylist ? (
                        <span>Step {step} of 2</span>
                    ) : isPrefilledPlaylist ? (
                        <>
                            <Icon icon="library" size={14} />
                            <span>
                                {songs.length} {songs.length === 1 ? 'track' : 'tracks'}
                            </span>
                        </>
                    ) : null}
                </div>

                <div className={styles.footerActions}>
                    {isSmartPlaylist && step === 2 && (
                        <button
                            className={styles.btnCancel}
                            disabled={isSaving}
                            onClick={() => setStep(1)}
                            type="button"
                        >
                            Back
                        </button>
                    )}
                    <button
                        className={styles.btnCancel}
                        disabled={isSaving}
                        onClick={onCancel}
                        type="button"
                    >
                        {t('common.cancel')}
                    </button>
                    <button className={styles.btnSubmit} disabled={isSubmitDisabled} type="submit">
                        {isSaving
                            ? 'Creating...'
                            : isSmartPlaylist && step === 1
                              ? 'Next'
                              : t('common.create')}
                    </button>
                </div>
            </div>
        </form>
    );
};

const createModalClassNames = {
    body: styles.modalBody,
    close: styles.modalClose,
    content: styles.modalContent,
    header: styles.modalHeader,
    title: styles.modalTitle,
};

const getCreateModalSize = (server?: ServerListItem) => {
    if (server?.type === ServerType.NAVIDROME) return 'xl';
    if (
        hasFeature(server ?? null, ServerFeature.PLAYLIST_IMAGE_UPLOAD) ||
        !server ||
        server.id === OX_CATALOG_SERVER_ID
    ) {
        return 568;
    }
    return 'sm';
};

export const openCreatePlaylistModal = (
    server?: ServerListItem,
    e?: MouseEvent<HTMLButtonElement>,
) => {
    e?.stopPropagation();

    openModal({
        children: <CreatePlaylistForm onCancel={() => closeAllModals()} />,
        classNames: createModalClassNames,
        size: getCreateModalSize(server),
        title: t('form.createPlaylist.title'),
    });
};

export const openCreatePrefilledPlaylistModal = (
    server?: ServerListItem,
    songs?: Song[],
    e?: MouseEvent<HTMLButtonElement>,
) => {
    e?.stopPropagation();

    openModal({
        children: <CreatePlaylistForm onCancel={() => closeAllModals()} songs={songs} />,
        classNames: createModalClassNames,
        size: getCreateModalSize(server),
        title: t('form.createPrefilledPlaylist.title'),
    });
};
