import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { exportProgressKey, importProgressKey } from '../engine/storage';
import { sound } from '../engine/sound';
import type { UserProgress } from '../types/game';

interface SaveKeyPopoverProps {
  progress: UserProgress;
  onRestore: (next: UserProgress) => void;
  onClose: () => void;
}

export function SaveKeyPopover({ progress, onRestore, onClose }: SaveKeyPopoverProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const currentKey = useMemo(() => exportProgressKey(progress), [progress]);

  const [copied, setCopied] = useState(false);
  const [inputKey, setInputKey] = useState('');
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        // Ignore clicks on the toggle button itself (handled by parent)
        const target = e.target as HTMLElement;
        if (target.closest('[data-savekey-trigger="true"]')) return;
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [onClose]);

  const handleCopy = async () => {
    sound.tap();
    try {
      await navigator.clipboard.writeText(currentKey);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback: select input text
      const el = panelRef.current?.querySelector<HTMLInputElement>('[data-current-key="true"]');
      el?.select();
      document.execCommand('copy');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleRestore = () => {
    const res = importProgressKey(inputKey);
    if (!res.ok) {
      sound.wrong();
      setStatus({ kind: 'err', text: res.error });
      return;
    }
    sound.correct();
    onRestore(res.progress);
    setInputKey('');
    setStatus({ kind: 'ok', text: '記録を復元しました' });
  };

  return (
    <div className="savekey-popover" ref={panelRef} role="dialog" aria-label="進捗保存キー">
      <div className="savekey-header">
        <strong>保存キー</strong>
        <button type="button" className="quiet-icon-btn" onClick={onClose} aria-label="閉じる">
          <X size={15} />
        </button>
      </div>

      <div className="savekey-section">
        <label className="savekey-label" htmlFor="current-save-key">
          現在のキー
        </label>
        <div className="savekey-row">
          <input
            id="current-save-key"
            data-current-key="true"
            type="text"
            className="savekey-input mono"
            value={currentKey}
            readOnly
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className="btn-primary" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? '済' : 'コピー'}</span>
          </button>
        </div>
      </div>

      <div className="savekey-divider" />

      <div className="savekey-section">
        <label className="savekey-label" htmlFor="restore-save-key">
          キーから復元
        </label>
        <div className="savekey-row">
          <input
            id="restore-save-key"
            type="text"
            className="savekey-input mono"
            placeholder="MNT1-..."
            value={inputKey}
            onChange={(e) => {
              setInputKey(e.target.value);
              if (status) setStatus(null);
            }}
          />
          <button
            type="button"
            className="btn-secondary"
            disabled={inputKey.trim().length === 0}
            onClick={handleRestore}
          >
            復元
          </button>
        </div>
        <div className={`savekey-feedback ${status ? `is-${status.kind}` : ''}`}>
          {status?.text ?? ''}
        </div>
      </div>
    </div>
  );
}
