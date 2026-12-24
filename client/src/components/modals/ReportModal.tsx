import { useState } from 'react';
import { X } from 'lucide-react';
import type { ChatMessageDTO } from '@rookzen/shared';
import { apiFetch } from '../../lib/api';

interface ReportModalProps {
  gamePublicId: string;
  message: ChatMessageDTO | null;
  reportedUserId?: string | null;
  onClose: () => void;
  onSubmitted: () => void;
}

const REASONS = [
  { value: 'profanity', label: 'Profanity or slurs' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'spam', label: 'Spam' },
  { value: 'cheating', label: 'Suspected engine use' },
  { value: 'other', label: 'Other' },
] as const;

export function ReportModal({
  gamePublicId,
  message,
  reportedUserId,
  onClose,
  onSubmitted,
}: ReportModalProps) {
  const [reason, setReason] = useState<(typeof REASONS)[number]['value']>(
    message ? 'profanity' : 'cheating',
  );
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          gameId: gamePublicId,
          messageId: message?.id,
          reportedUserId: message?.senderId ?? reportedUserId ?? undefined,
          reason,
          details,
        }),
      });
      onSubmitted();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Report player or message"
      onClick={onClose}
    >
      <div className="rz-card w-full max-w-[380px] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-medium text-ink">
            {message ? 'Report message' : 'Report player'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="rz-btn-ghost rounded-[6px] p-1"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {message && (
          <blockquote className="mb-3 rounded-[8px] border border-line bg-deep px-3 py-2 text-xs text-ink-2">
            <span className="font-medium text-ink">{message.senderHandle}:</span> {message.text}
          </blockquote>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs text-ink-2">Reason</span>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as (typeof REASONS)[number]['value'])}
              className="w-full rounded-[8px] border border-line bg-deep px-3 py-2 text-sm text-ink"
            >
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-ink-2">Additional details (optional)</span>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={500}
              rows={3}
              className="w-full rounded-[8px] border border-line bg-deep px-3 py-2 text-xs text-ink placeholder:text-ink-3"
              placeholder="What happened?"
            />
          </label>

          {error && <p className="text-xs text-danger">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rz-btn-secondary rounded-[8px] px-3 py-1.5 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rz-btn-primary rounded-[8px] px-3.5 py-1.5 text-xs font-medium"
            >
              {submitting ? 'Sending…' : 'Submit report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
