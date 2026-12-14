import { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { FileDiffItem, SingleFileAction } from '../types/diff';

const IMAGE_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  avif: 'image/avif',
  svg: 'image/svg+xml',
};

export function isImageFilePath(path: string): boolean {
  const dot = path.lastIndexOf('.');
  if (dot < 0) return false;
  return Boolean(IMAGE_MIME[path.slice(dot + 1).toLowerCase()]);
}

function getMimeType(path: string): string {
  const dot = path.lastIndexOf('.');
  if (dot < 0) return 'application/octet-stream';
  return IMAGE_MIME[path.slice(dot + 1).toLowerCase()] ?? 'application/octet-stream';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

type ImageCompareMode = 'side-by-side' | 'slider' | 'onion';

interface ImageDiffViewProps {
  file: FileDiffItem;
  fileAction?: SingleFileAction;
  onSetSingleFileAction: (path: string, action: SingleFileAction) => void;
}

export function ImageDiffView({
  file,
  fileAction,
  onSetSingleFileAction,
}: ImageDiffViewProps) {
  const [mode, setMode] = useState<ImageCompareMode>('side-by-side');
  const [sliderPos, setSliderPos] = useState(50);
  const [onionOpacity, setOnionOpacity] = useState(50);
  const [incDims, setIncDims] = useState<string>('');
  const [curDims, setCurDims] = useState<string>('');

  const mime = getMimeType(file.path);

  const incomingUrl = useMemo(() => {
    if (!file.incoming) return null;
    if (file.incoming.bytes) {
      const copy = new Uint8Array(file.incoming.bytes.byteLength);
      copy.set(file.incoming.bytes);
      return URL.createObjectURL(new Blob([copy], { type: mime }));
    }
    if (file.incoming.text) {
      return URL.createObjectURL(new Blob([file.incoming.text], { type: mime }));
    }
    return null;
  }, [file.incoming, mime]);

  const currentUrl = useMemo(() => {
    if (!file.current) return null;
    if (file.current.bytes) {
      const copy = new Uint8Array(file.current.bytes.byteLength);
      copy.set(file.current.bytes);
      return URL.createObjectURL(new Blob([copy], { type: mime }));
    }
    if (file.current.text) {
      return URL.createObjectURL(new Blob([file.current.text], { type: mime }));
    }
    return null;
  }, [file.current, mime]);

  useEffect(() => {
    return () => {
      if (incomingUrl) URL.revokeObjectURL(incomingUrl);
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [incomingUrl, currentUrl]);

  const hasBoth = Boolean(incomingUrl && currentUrl);

  return (
    <div className="image-diff-wrap">
      <div className="file-action-banner">
        <div>
          <div className="banner-title">Visual Image Diff — {file.name}</div>
          <div className="banner-desc">
            Incoming: {file.incoming ? `${formatBytes(file.incoming.size)}${incDims ? ` (${incDims})` : ''}` : 'Tidak ada'}{' '}
            · Current: {file.current ? `${formatBytes(file.current.size)}${curDims ? ` (${curDims})` : ''}` : 'Tidak ada'}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {hasBoth && (
            <div className="segmented" role="tablist" aria-label="Mode visual gambar">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'side-by-side'}
                className={mode === 'side-by-side' ? 'active' : ''}
                onClick={() => setMode('side-by-side')}
              >
                Side-by-Side
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'slider'}
                className={mode === 'slider' ? 'active' : ''}
                onClick={() => setMode('slider')}
              >
                Slider
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'onion'}
                className={mode === 'onion' ? 'active' : ''}
                onClick={() => setMode('onion')}
              >
                Onion Skin
              </button>
            </div>
          )}

          {file.incoming && (
            <button
              type="button"
              className={`btn btn-sm ${fileAction === 'incoming' ? 'active' : ''}`}
              onClick={() => onSetSingleFileAction(file.path, 'incoming')}
            >
              Gunakan Incoming
            </button>
          )}
          {file.current && (
            <button
              type="button"
              className={`btn btn-sm ${fileAction === 'current' ? 'active' : ''}`}
              onClick={() => onSetSingleFileAction(file.path, 'current')}
            >
              Pertahankan Current
            </button>
          )}
          {file.status === 'removed' && (
            <button
              type="button"
              className={`btn btn-sm btn-danger ${fileAction === 'delete' ? 'active' : ''}`}
              onClick={() => onSetSingleFileAction(file.path, 'delete')}
            >
              <Trash2 size={12} />
              Hapus
            </button>
          )}
        </div>
      </div>

      {(!hasBoth || mode === 'side-by-side') && (
        <div className="image-side-grid">
          <div className="image-panel">
            <div className="image-panel-label">
              <span className="folder-dot incoming" aria-hidden="true" />
              Incoming (Left)
            </div>
            <div className="image-stage checkerboard">
              {incomingUrl ? (
                <img
                  src={incomingUrl}
                  alt={`Incoming ${file.name}`}
                  onLoad={(e) =>
                    setIncDims(`${e.currentTarget.naturalWidth}×${e.currentTarget.naturalHeight}`)
                  }
                />
              ) : (
                <span className="image-missing">Tidak ada di Incoming</span>
              )}
            </div>
          </div>

          <div className="image-panel">
            <div className="image-panel-label">
              <span className="folder-dot current" aria-hidden="true" />
              Current (Right)
            </div>
            <div className="image-stage checkerboard">
              {currentUrl ? (
                <img
                  src={currentUrl}
                  alt={`Current ${file.name}`}
                  onLoad={(e) =>
                    setCurDims(`${e.currentTarget.naturalWidth}×${e.currentTarget.naturalHeight}`)
                  }
                />
              ) : (
                <span className="image-missing">Tidak ada di Current</span>
              )}
            </div>
          </div>
        </div>
      )}

      {hasBoth && mode === 'slider' && incomingUrl && currentUrl && (
        <div className="image-overlay-box">
          <div className="image-range-bar">
            <span>Incoming (Left)</span>
            <input
              type="range"
              min={0}
              max={100}
              value={sliderPos}
              onChange={(e) => setSliderPos(Number(e.target.value))}
              aria-label="Geser batas perbandingan gambar"
            />
            <span>Current (Right)</span>
          </div>
          <div className="image-overlay-stage checkerboard">
            <img src={currentUrl} alt={`Current ${file.name}`} className="overlay-base" />
            <img
              src={incomingUrl}
              alt={`Incoming ${file.name}`}
              className="overlay-top"
              style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
            />
            <div className="slider-divider" style={{ left: `${sliderPos}%` }} />
          </div>
        </div>
      )}

      {hasBoth && mode === 'onion' && incomingUrl && currentUrl && (
        <div className="image-overlay-box">
          <div className="image-range-bar">
            <span>Current (0%)</span>
            <input
              type="range"
              min={0}
              max={100}
              value={onionOpacity}
              onChange={(e) => setOnionOpacity(Number(e.target.value))}
              aria-label="Opasitas gambar Incoming"
            />
            <span>Incoming ({onionOpacity}%)</span>
          </div>
          <div className="image-overlay-stage checkerboard">
            <img src={currentUrl} alt={`Current ${file.name}`} className="overlay-base" />
            <img
              src={incomingUrl}
              alt={`Incoming ${file.name}`}
              className="overlay-top"
              style={{ opacity: onionOpacity / 100 }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
