import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import type { Box, TextAlign } from '../domain/canvas'

export type TextEditorStyle = {
  fontFamily: string
  fontSize: number
  lineHeightPx: number
  color: string
  textAlign: TextAlign
  opacity: number
  wrap: boolean
}

export function ActiveObjectEditor({
  box,
  text,
  variant = 'note',
  zoom = 1,
  shapeKind,
  textStyle,
  onChange,
  onFinish,
}: {
  box: Box
  text: string
  variant?: 'note' | 'shape' | 'text'
  zoom?: number
  shapeKind?: 'rectangle' | 'ellipse'
  textStyle?: TextEditorStyle
  onChange(text: string): void
  onFinish(confirm: boolean): void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  function syncSize(element: HTMLTextAreaElement) {
    if (variant === 'text' && textStyle) {
      if (!textStyle.wrap) {
        element.style.width = '1px'
        element.style.width = Math.max(box.width, element.scrollWidth + 6) + 'px'
      }
      element.style.height = '1px'
      element.style.height = Math.max(box.height, element.scrollHeight) + 'px'
      return
    }
    if (variant === 'shape') {
      const lineHeight = 18 * zoom
      const lines = Math.max(1, element.value.split('\n').length)
      const contentHeight = lines * lineHeight
      const padX = shapeKind === 'ellipse' ? Math.max(14 * zoom, Math.round(box.width * 0.14)) : 12 * zoom
      const padY = Math.max(8 * zoom, (box.height - contentHeight) / 2)
      element.style.padding = `${padY}px ${padX}px ${Math.max(8 * zoom, box.height - contentHeight - padY)}px`
    }
  }

  useLayoutEffect(() => {
    if (ref.current) syncSize(ref.current)
  }, [variant, zoom, shapeKind, textStyle?.fontSize, textStyle?.lineHeightPx, textStyle?.fontFamily, textStyle?.wrap, box.width, box.height])

  let style: CSSProperties
  if (variant === 'text' && textStyle) {
    style = {
      left: box.x,
      top: box.y,
      width: box.width,
      height: box.height,
      fontFamily: textStyle.fontFamily,
      fontSize: textStyle.fontSize,
      fontWeight: 500,
      lineHeight: `${textStyle.lineHeightPx}px`,
      color: textStyle.color,
      textAlign: textStyle.textAlign,
      opacity: textStyle.opacity / 100,
      whiteSpace: textStyle.wrap ? 'pre-wrap' : 'pre',
    }
  } else if (variant === 'shape') {
    style = {
      left: box.x,
      top: box.y,
      width: box.width,
      height: box.height,
      fontWeight: 500,
      fontSize: 14 * zoom,
      lineHeight: `${18 * zoom}px`,
      borderRadius: shapeKind === 'ellipse' ? '50%' : `${Math.min(8 * zoom, box.width / 2, box.height / 2)}px`,
    }
  } else {
    style = {
      left: box.x,
      top: box.y,
      width: box.width,
      height: box.height,
      fontWeight: 500,
      fontSize: 14 * zoom,
      lineHeight: `${18 * zoom}px`,
      padding: `${10 * zoom}px ${12 * zoom}px`,
      borderRadius: `${Math.min(8 * zoom, box.width / 2, box.height / 2)}px`,
    }
  }

  const className = variant === 'text' ? 'text-editor' : variant === 'shape' ? 'shape-editor' : 'note-editor'
  const ariaLabel = variant === 'text' ? 'Texto no canvas' : variant === 'shape' ? 'Texto da forma' : 'Texto da nota'

  return (
    <textarea
      ref={ref}
      className={className}
      aria-label={ariaLabel}
      autoFocus
      spellCheck={false}
      style={style}
      defaultValue={text}
      onChange={(event) => {
        syncSize(event.currentTarget)
        onChange(event.target.value)
      }}
      onBlur={(event) => {
        if (event.relatedTarget || document.hasFocus()) onFinish(true)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
          event.preventDefault()
          event.stopPropagation()
          onFinish(event.key !== 'Escape')
        }
      }}
    />
  )
}
