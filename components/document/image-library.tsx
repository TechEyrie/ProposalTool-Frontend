'use client';

import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { Button, Modal, useToast } from '@/components/ui';
import { api, ApiError, uploadImage, type LibraryImage } from '@/lib/api';

/**
 * The workspace's uploaded images. Picking one writes its URL into the image
 * block; uploads made here are indexed just like uploads from the block.
 */
export function ImageLibrary({
  workspaceId,
  open,
  onClose,
  onSelect,
}: {
  workspaceId: string;
  open: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const library = useQuery<{ images: LibraryImage[] }, ApiError>({
    queryKey: ['image-library', workspaceId],
    queryFn: () => api(`/workspaces/${workspaceId}/uploads/library`),
    enabled: open,
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      api(`/workspaces/${workspaceId}/uploads/library/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['image-library', workspaceId] }),
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const image = await uploadImage(workspaceId, file);
      await queryClient.invalidateQueries({ queryKey: ['image-library', workspaceId] });
      onSelect(image.url);
      onClose();
    } catch (err) {
      toast.push((err as ApiError).message, 'error');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Image library"
      description="Every image uploaded to this workspace. Pick one, or add a new file."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button
            size="sm"
            icon={<ImagePlus className="size-3.5" />}
            loading={uploading}
            onClick={() => inputRef.current?.click()}
          >
            Upload new
          </Button>
        </>
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(event) => upload(event.target.files?.[0])}
      />

      {library.isPending ? (
        <p className="flex items-center gap-2 py-10 text-[12.5px] text-mute">
          <Loader2 className="size-4 animate-spin" /> Loading images…
        </p>
      ) : null}

      {library.isError ? (
        <p className="rounded-[8px] border border-[#e3bdb4] bg-[#fbeeea] px-3 py-2 text-[12.5px] text-[#8f3220]">
          {(library.error as ApiError).message}
        </p>
      ) : null}

      {!library.isPending && (library.data?.images.length ?? 0) === 0 ? (
        <div className="rounded-[10px] border border-dashed border-line px-4 py-10 text-center">
          <p className="text-[13px] font-medium text-ink">No images yet</p>
          <p className="mt-1 text-[12px] text-mute">
            Upload a logo or photograph here and it becomes reusable across every proposal.
          </p>
        </div>
      ) : null}

      <div className="grid max-h-[52vh] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
        {(library.data?.images ?? []).map((image) => (
          <div key={image.id} className="group relative overflow-hidden rounded-[8px] border border-line">
            <button
              type="button"
              onClick={() => {
                onSelect(image.url);
                onClose();
              }}
              className="block w-full"
              title={image.name}
            >
              <img
                src={image.thumbnailUrl || image.url}
                alt={image.name}
                className="aspect-[4/3] w-full object-cover transition group-hover:scale-[1.02]"
                loading="lazy"
              />
              <span className="block truncate bg-paper px-2 py-1 text-left text-[12px] text-ink-soft">
                {image.name}
              </span>
            </button>
            <button
              type="button"
              aria-label={`Remove ${image.name} from the library`}
              title="Remove from library"
              onClick={() => remove.mutate(image.id)}
              className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-[5px] bg-paper/90 text-mute opacity-0 shadow-sm transition hover:text-[#a8432f] group-hover:opacity-100"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
