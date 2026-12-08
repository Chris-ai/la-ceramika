import { useEffect, useRef } from 'react'

export type ChallengeCompletion = { label: string; onClick: () => void } | null

export function ChallengeAction({
  className,
  label,
  disabled,
  onClick,
  type = 'button',
  completion,
}: {
  className?: string
  label: string
  disabled?: boolean
  onClick?: () => void
  type?: 'button' | 'submit'
  completion: ChallengeCompletion
}) {
  const button = useRef<HTMLButtonElement>(null)
  const completionLabel = completion?.label

  useEffect(() => {
    if (completionLabel) button.current?.focus()
  }, [completionLabel])

  return (
    <button
      ref={button}
      className={className}
      type={completion ? 'button' : type}
      disabled={!completion && disabled}
      onClick={completion ? completion.onClick : onClick}
    >
      {completionLabel ?? label}
    </button>
  )
}
