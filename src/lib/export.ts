import { jsPDF } from 'jspdf'
import html2canvas from 'html2canvas-pro'

const PAGE_MM = {
  A4: { portrait: [210, 297], landscape: [297, 210] },
  A5: { portrait: [148, 210], landscape: [210, 148] },
} as const

/**
 * Renders the given element to a PDF whose page matches the selected paper.
 * Uses html2canvas-pro so Tailwind v4 (oklch) colors render correctly.
 */
export async function exportElementToPdf(
  element: HTMLElement,
  filename: string,
  size: keyof typeof PAGE_MM = 'A4',
  orientation: 'portrait' | 'landscape' = 'portrait',
) {
  const [pw, ph] = PAGE_MM[size][orientation]

  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false,
  })

  const pdf = new jsPDF({ orientation, unit: 'mm', format: [pw, ph], compress: true })
  const margin = 6
  const maxW = pw - margin * 2
  const maxH = ph - margin * 2
  const ratio = Math.min(maxW / canvas.width, maxH / canvas.height)
  const imgW = canvas.width * ratio
  const imgH = canvas.height * ratio
  const x = (pw - imgW) / 2
  const y = margin

  const dataUrl = canvas.toDataURL('image/jpeg', 0.95)
  pdf.addImage(dataUrl, 'JPEG', x, y, imgW, imgH)
  pdf.save(filename)
}

export function printArea(size: 'A4' | 'A5', orientation: 'portrait' | 'landscape') {
  const styleId = 'sina-print-page-style'
  document.getElementById(styleId)?.remove()
  const style = document.createElement('style')
  style.id = styleId
  style.textContent = `@media print { @page { size: ${size} ${orientation}; margin: 8mm; } }`
  document.head.appendChild(style)
  window.setTimeout(() => window.print(), 80)
}
