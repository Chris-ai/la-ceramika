import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import barsIcon from '@iconify-icons/heroicons/bars-3'
import { Icon } from '@iconify/react/offline'

function SortableAnswer({
  text,
  position,
  disabled,
  verdict,
  onRemove,
}: {
  text: string
  position: number
  disabled: boolean
  verdict?: 'correct' | 'wrong'
  onRemove(): void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: text, disabled })

  return (
    <div
      ref={setNodeRef}
      role="listitem"
      className={`quiz-order-slot quiz-order-slot--filled ${verdict ? `quiz-answer--${verdict}` : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 1 : undefined }}
    >
      <span>{position + 1}</span>
      <button
        type="button"
        className="quiz-order-remove"
        aria-label={`Usuń z kolejności: ${text}`}
        disabled={disabled}
        onClick={onRemove}
      >
        {text}
      </button>
      <button
        ref={setActivatorNodeRef}
        type="button"
        className="quiz-order-handle"
        disabled={disabled}
        {...attributes}
        {...listeners}
        aria-label={`Przesuń: ${text}`}
        title="Przeciągnij, aby zmienić kolejność"
      >
        <Icon icon={barsIcon} aria-hidden="true" />
      </button>
    </div>
  )
}

export function QuizOrderList({
  order,
  disabled,
  expectedOrder,
  onChange,
}: {
  order: string[]
  disabled: boolean
  expectedOrder?: string[]
  onChange(order: string[]): void
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function reorder({ active, over }: DragEndEvent) {
    if (disabled || !over || active.id === over.id) return
    const from = order.findIndex((text) => text === active.id)
    const to = order.findIndex((text) => text === over.id)
    if (from >= 0 && to >= 0) onChange(arrayMove(order, from, to))
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={reorder}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            'Naciśnij spację, aby podnieść element. Strzałkami zmień pozycję. Spacją upuść, a Escape anuluj.',
        },
      }}
    >
      <SortableContext items={order} strategy={verticalListSortingStrategy}>
        <div className="quiz-order-list" role="list" aria-label="Ustalona kolejność">
          {order.map((text, index) => (
            <SortableAnswer
              key={text}
              text={text}
              position={index}
              disabled={disabled}
              verdict={expectedOrder && (expectedOrder[index] === text ? 'correct' : 'wrong')}
              onRemove={() => onChange(order.filter((_, position) => position !== index))}
            />
          ))}
          {Array.from({ length: 4 - order.length }, (_, index) => (
            <div className="quiz-order-slot" role="listitem" key={index}>
              <span>{order.length + index + 1}</span>
              <strong>Wybierz element</strong>
            </div>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}
