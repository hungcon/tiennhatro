import { paymentAccount } from './vietqr'

const width = 600
const padding = 28
const contentWidth = width - padding * 2
const scale = 2
const fontFamily = 'Arial, sans-serif'

function wrapText(context, text, maxWidth) {
  const lines = []
  let line = ''
  for (const word of text.trim().split(/\s+/u)) {
    const candidate = line ? `${line} ${word}` : word
    if (context.measureText(candidate).width <= maxWidth) {
      line = candidate
      continue
    }

    if (line) lines.push(line)
    line = ''
    for (const char of word) {
      if (context.measureText(line + char).width > maxWidth) {
        lines.push(line)
        line = ''
      }
      line += char
    }
  }
  if (line) lines.push(line)
  return lines
}

async function loadQrImage(svg, size) {
  const copy = svg.cloneNode(true)
  copy.setAttribute('width', size)
  copy.setAttribute('height', size)
  const image = new Image()
  const source = new XMLSerializer().serializeToString(copy)
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`
  await image.decode()
  return image
}

export async function downloadReceiptImage({ period, name, room, paid, rows, total, purpose, qr, manualQr }) {
  const modules = qr?.viewBox.baseVal.width
  const qrSize = modules ? Math.floor(216 / modules) * modules : 0
  const qrImage = qrSize ? await loadQrImage(qr, qrSize * scale) : null
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas unavailable')

  const font = (size, bold = false) => `${bold ? 'bold ' : ''}${size}px ${fontFamily}`
  const text = (value, x, y, size, color = '#18243d', bold = false) => {
    context.font = font(size, bold)
    context.fillStyle = color
    context.fillText(value, x, y)
  }

  context.font = font(18)
  const tenantLines = wrapText(context, `Phòng ${room} · ${name}`, contentWidth)
  context.font = font(15)
  const items = rows.map(row => ({ ...row, lines: row.detail ? wrapText(context, row.detail, contentWidth - 172) : [] }))
  const detailWidth = contentWidth - 32 - (qrImage ? qrSize + 18 : 0)
  const paymentFields = purpose ? [
    ['Ngân hàng', paymentAccount.bankName],
    ['Chủ tài khoản', paymentAccount.holder],
    ['Số tài khoản', paymentAccount.number],
    [manualQr ? 'Nội dung gợi ý' : 'Nội dung', purpose],
  ] : []
  context.font = font(17, true)
  const fields = paymentFields.map(([label, value]) => ({ label, lines: wrapText(context, value, detailWidth) }))
  const detailsHeight = fields.reduce((height, field) => height + 23 + field.lines.length * 21, 27)
  const paymentHeight = purpose ? Math.max(qrSize, detailsHeight) + 32 : 0
  const rowsHeight = items.reduce((height, row) => height + 38 + row.lines.length * 19, 0)
  const headerHeight = 124 + tenantLines.length * 23
  const totalHeight = 52
  const height = headerHeight + rowsHeight + 14 + totalHeight + padding + (purpose ? 14 + paymentHeight : 0)

  canvas.width = width * scale
  canvas.height = height * scale
  context.scale(scale, scale)
  context.textBaseline = 'top'
  context.fillStyle = '#fff'
  context.fillRect(0, 0, width, height)
  context.fillStyle = '#5365e8'
  context.fillRect(0, 0, width, 6)
  text('PHIẾU THANH TOÁN', padding, 29, 15, '#5365e8', true)
  text(`Tháng ${period}`, padding, 53, 32, '#18243d', true)
  tenantLines.forEach((line, index) => text(line, padding, 91 + index * 23, 18))
  text(paid ? 'ĐÃ THANH TOÁN' : 'CHỜ THANH TOÁN', padding, 99 + tenantLines.length * 23,
    13, paid ? '#18744a' : '#946510', true)

  let y = headerHeight
  for (const row of items) {
    context.fillStyle = '#e6ebf2'
    context.fillRect(padding, y, contentWidth, 1)
    text(row.label, padding, y + 10, 18, '#18243d', true)
    context.textAlign = 'right'
    text(row.amount, width - padding, y + 10, 18, '#18243d', true)
    context.textAlign = 'left'
    row.lines.forEach((line, index) => text(line, padding, y + 32 + index * 19, 15, '#4d6680'))
    y += 38 + row.lines.length * 19
  }

  y += 14
  context.fillStyle = '#5365e8'
  context.fillRect(padding, y, contentWidth, totalHeight)
  text('Tổng tiền cần thanh toán', padding + 16, y + 17, 17, '#fff')
  context.textAlign = 'right'
  text(total, width - padding - 16, y + 14, 23, '#fff', true)
  context.textAlign = 'left'

  if (purpose) {
    y += totalHeight + 14
    context.fillStyle = '#eff7ff'
    context.fillRect(padding, y, contentWidth, paymentHeight)
    const paymentX = padding + 16
    if (qrImage) context.drawImage(qrImage, paymentX, y + Math.floor((paymentHeight - qrSize) / 2), qrSize, qrSize)
    const detailsX = paymentX + (qrImage ? qrSize + 18 : 0)
    let detailsY = y + 16
    const paymentTitle = qrImage ? (manualQr ? 'VietQR nhập tay' : 'Quét VietQR') : 'Thông tin chuyển khoản'
    text(paymentTitle, detailsX, detailsY, 19, '#145b92', true)
    detailsY += 27
    for (const field of fields) {
      text(field.label, detailsX, detailsY, 14, '#4d6680')
      detailsY += 18
      for (const line of field.lines) {
        text(line, detailsX, detailsY, 17, '#18243d', true)
        detailsY += 21
      }
      detailsY += 5
    }
  }

  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Could not create receipt image')
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const tenantSlug = name.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').slice(0, 60).replace(/^-+|-+$/g, '')
  link.download = ['phieu', period.replace('/', '-'), tenantSlug, manualQr && purpose ? 'nhap-tay' : ''].filter(Boolean).join('-') + '.png'
  link.href = url
  document.body.appendChild(link)
  try {
    link.click()
  } finally {
    link.remove()
    // Keep the URL alive while the browser starts the download.
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
}
