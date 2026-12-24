import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { getEntityTypeMeta, type LiveEntityNodeData } from '../../utils/entityStyles';
import { cn } from '../../utils/helpers';

export function EntityNode({ data, selected }: NodeProps<Node<LiveEntityNodeData>>) {
  const meta = getEntityTypeMeta(data.entityType);
  const Icon = meta.icon;
  const dimmed = Boolean(data.dimmed);
  const confPct =
    typeof data.confidence === 'number' ? Math.round(data.confidence * 100) : null;

  return (
    <div
      className={cn(
        'w-[210px] overflow-hidden rounded-md border bg-white transition-all duration-150',
        selected
          ? 'border-[#879B83] ring-2 ring-[#879B83]/30 shadow-md'
          : 'border-[#EAE9E3] hover:border-[#879B83]/70 shadow-[0_1px_2px_rgba(37,41,35,0.05)]',
        dimmed && 'opacity-30',
      )}
    >
      <div className={cn('h-[3px] w-full', meta.accent)} />
      <Handle
        type="target"
        position={Position.Top}
        className="!h-1.5 !w-1.5 !bg-[#8C9088] !border-white"
      />
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <div className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded', meta.softBg)}>
          <Icon className={cn('h-3.5 w-3.5', meta.color)} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] font-semibold tracking-[-0.01em] text-[#252923]">
            {data.label}
          </p>
          <p className="text-[10px] text-[#8C9088] tabular-nums">
            {meta.label.toLowerCase()} · {data.memoryCount}{' '}
            {data.memoryCount === 1 ? 'file' : 'files'}
            {confPct !== null ? ` · ${confPct}%` : ''}
          </p>
        </div>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-1.5 !w-1.5 !bg-[#879B83] !border-white"
      />
    </div>
  );
}
