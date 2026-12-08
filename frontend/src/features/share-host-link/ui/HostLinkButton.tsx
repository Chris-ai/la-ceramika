import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { QRCodeSVG } from 'qrcode.react'
import { Button } from '@/shared/ui/button'
import './HostLinkButton.css'

function positionDropdown(dropdown: HTMLElement, trigger: HTMLButtonElement) {
  const gap = 12
  const triggerRect = trigger.getBoundingClientRect()
  const viewportWidth = document.documentElement.clientWidth
  const width = Math.min(340, viewportWidth - gap * 2)
  const spaceAbove = triggerRect.top - gap * 2
  const spaceBelow = window.innerHeight - triggerRect.bottom - gap * 2
  const opensAbove = spaceAbove > spaceBelow

  dropdown.style.width = `${width}px`
  dropdown.style.left = `${Math.max(gap, Math.min(triggerRect.left, viewportWidth - width - gap))}px`
  dropdown.style.top = opensAbove ? 'auto' : `${triggerRect.bottom + gap}px`
  dropdown.style.bottom = opensAbove ? `${window.innerHeight - triggerRect.top + gap}px` : 'auto'
  dropdown.style.maxHeight = `${Math.max(0, opensAbove ? spaceAbove : spaceBelow)}px`
}

export function HostLinkButton({ gameId }: { gameId: string }) {
  const dropdown = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const dropdownId = useId()
  const [copyStatus, setCopyStatus] = useState('')
  const hostUrl = new URL(`/game/host/${encodeURIComponent(gameId)}`, window.location.origin).href

  useEffect(() => {
    function reposition() {
      if (dropdown.current?.matches(':popover-open') && trigger.current)
        positionDropdown(dropdown.current, trigger.current)
    }

    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    return () => {
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
    }
  }, [])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(hostUrl)
      setCopyStatus('Link skopiowany.')
    } catch {
      setCopyStatus(`Skopiuj adres ręcznie: ${hostUrl}`)
    }
  }

  return (
    <>
      <Button
        popoverTarget={dropdownId}
        onClick={(event) => {
          trigger.current = event.currentTarget
          if (!dropdown.current || dropdown.current.matches(':popover-open')) return
          positionDropdown(dropdown.current, event.currentTarget)
          setCopyStatus('')
        }}
      >
        Panel hosta
      </Button>
      {createPortal(
        <div ref={dropdown} id={dropdownId} popover="auto" className="host-link-dropdown">
          <QRCodeSVG value={hostUrl} marginSize={4} title="Kod QR do panelu hosta" />
          <div className="host-link-dropdown__actions">
            <button type="button" className="host-link-dropdown__action" onClick={() => void copyLink()}>
              Kopiuj adres
            </button>
            <a
              className="host-link-dropdown__action"
              href={hostUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="Otwórz panel hosta w nowej karcie"
              title="Otwórz w nowej karcie"
            >
              Otwórz
            </a>
          </div>
          <p className="host-link-dropdown__status" role="status">
            {copyStatus}
          </p>
        </div>,
        document.body,
      )}
    </>
  )
}
