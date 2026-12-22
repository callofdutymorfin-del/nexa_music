import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileAudio,
  FolderOpen,
  UploadCloud,
  X,
} from 'lucide-react';
import { DiskMediaFileRef, getDesktopBridge } from '../desktop/windowBridge';

interface ImportMusicModalProps {
  isOpen: boolean;
  accentColor: string;
  isImporting: boolean;
  lastImportMessage: string | null;
  onImportFiles: (files: FileList | File[]) => Promise<void>;
  onImportDiskRefs: (refs: DiskMediaFileRef[]) => Promise<void>;
  onClose: () => void;
}

export function ImportMusicModal({
  isOpen,
  accentColor,
  isImporting,
  lastImportMessage,
  onImportFiles,
  onImportDiskRefs,
  onClose,
}: ImportMusicModalProps) {
  const [isDragging, setIsDragging] = useState(false);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleInputChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = input.files;
    if (files && files.length > 0) {
      await onImportFiles(files);
    }
    input.value = '';
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      await onImportFiles(event.dataTransfer.files);
    }
  };

  const handleChooseFolder = async () => {
    const nativeRefs = await getDesktopBridge().pickMusicFolderNative();
    if (nativeRefs === null) {
      folderInputRef.current?.click();
      return;
    }
    if (nativeRefs.length > 0) {
      await onImportDiskRefs(nativeRefs);
    }
  };

  const handleChooseFiles = async () => {
    const nativeRefs = await getDesktopBridge().pickMusicFilesNative();
    if (nativeRefs === null) {
      filesInputRef.current?.click();
      return;
    }
    if (nativeRefs.length > 0) {
      await onImportDiskRefs(nativeRefs);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import Local Music"
        data-testid="import-music-modal"
        className="w-full max-w-[520px] rounded-3xl border border-white/16 bg-[#0b111c]/92 p-6 shadow-[0_32px_90px_rgba(0,0,0,0.78)] backdrop-blur-2xl sm:p-7"
        style={{
          backgroundImage:
            'linear-gradient(145deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.01) 48%, rgba(4, 8, 15, 0.25) 100%)',
        }}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="text-base font-bold tracking-tight text-white">
              Import Local Music
            </h2>
            <p className="mt-0.5 text-xs text-white/55">
              Select a Windows music folder or individual audio files
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Import Music"
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Hidden native folder & file inputs */}
        <input
          ref={folderInputRef}
          type="file"
          multiple
          webkitdirectory=""
          onChange={handleInputChange}
          aria-label="Select music folder"
          className="sr-only"
        />
        <input
          ref={filesInputRef}
          type="file"
          multiple
          accept=".mp3,.wav,.flac,.ogg,.m4a,audio/mpeg,audio/wav,audio/flac,audio/ogg,audio/mp4"
          onChange={handleInputChange}
          aria-label="Select audio files"
          className="sr-only"
        />

        {/* Drag & Drop + Action Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed px-5 py-8 text-center transition-colors ${
            isDragging
              ? 'border-white/50 bg-white/10'
              : 'border-white/20 bg-black/25'
          }`}
        >
          <span
            className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.06]"
            style={{ color: accentColor }}
          >
            <UploadCloud className="h-6 w-6" />
          </span>
          <p className="mt-3 text-sm font-semibold text-white">
            {isImporting
              ? 'Reading tags, duration & cover art...'
              : 'Drop audio files here or choose below'}
          </p>
          <p className="mt-1 text-xs text-white/50">
            Supports MP3 · WAV · FLAC · OGG · M4A · Streams directly from disk without copying files
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isImporting}
              onClick={() => void handleChooseFolder()}
              className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-[#061214] transition-transform hover:scale-[1.03] active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap"
              style={{ backgroundColor: accentColor }}
            >
              <FolderOpen className="h-4 w-4" />
              <span>Import Folder</span>
            </button>

            <button
              type="button"
              disabled={isImporting}
              onClick={() => void handleChooseFiles()}
              className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.16] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-white/70 whitespace-nowrap"
            >
              <FileAudio className="h-4 w-4" />
              <span>Import Files</span>
            </button>
          </div>
        </div>

        {/* Live status feedback */}
        {lastImportMessage && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2.5 rounded-2xl border border-white/12 bg-white/[0.05] px-4 py-3 text-xs font-medium text-white/85"
          >
            <CheckCircle2
              className="h-4 w-4 shrink-0"
              style={{ color: accentColor }}
            />
            <span>{lastImportMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
}
