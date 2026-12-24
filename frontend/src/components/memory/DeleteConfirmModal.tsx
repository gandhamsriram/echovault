import { AnimatePresence, motion } from 'framer-motion';
import { Trash2, X } from 'lucide-react';
import { Button } from '../common/Button';

interface DeleteConfirmModalProps {
  open: boolean;
  fileName: string;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteConfirmModal({
  open,
  fileName,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteConfirmModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#252923]/25 backdrop-blur-[1px]"
            onClick={() => !isDeleting && onCancel()}
          />
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="relative z-10 w-full max-w-md rounded-lg border border-[#EAE9E3] bg-white p-6 shadow-xl shadow-[#252923]/10"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-memory-title"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#E6D1CE] bg-[#F8F0EF] text-[#9B3D3D]">
                <Trash2 className="h-4 w-4" />
              </div>
              <button
                type="button"
                onClick={onCancel}
                disabled={isDeleting}
                className="rounded p-1 text-[#8C9088] hover:bg-[#F3F2EE] hover:text-[#252923] disabled:opacity-40 cursor-pointer"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 id="delete-memory-title" className="mt-4 text-base font-semibold text-[#252923]">
              Delete file permanently?
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#666B63]">
              <span className="font-medium text-[#252923]">{fileName}</span> will be removed from
              your Memory Vault and private storage. This action cannot be undone.
            </p>

            <div className="mt-6 flex items-center justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={onCancel} disabled={isDeleting}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={onConfirm} disabled={isDeleting}>
                {isDeleting ? 'Deleting…' : 'Delete file'}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
