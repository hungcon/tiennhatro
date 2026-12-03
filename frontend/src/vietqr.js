export const paymentAccount = {
  bankId: '970415',
  bankName: 'VietinBank',
  number: '104615666999',
  holder: 'PHUNG VAN CUONG',
  branch: 'CN Vĩnh Phúc · PGD Nam Vĩnh Yên',
}

const field = (id, value) => `${id}${String(value.length).padStart(2, '0')}${value}`

// NAPAS uses CRC-16/CCITT-FALSE over the payload up to and including "6304".
function checksum(payload) {
  let crc = 0xffff
  for (const byte of new TextEncoder().encode(payload)) {
    crc ^= byte << 8
    for (let bit = 0; bit < 8; bit++) {
      crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function billTransferPurpose(bill, household) {
  const prefix = 'TIEN TRO'
  const period = `${String(bill.month).padStart(2, '0')}/${bill.year}`
  const label = [household?.room, household?.name, bill.id]
    .map(value => String(value ?? '')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[đĐ]/g, 'D')
      .replace(/[^A-Z0-9]+/gi, ' ')
      .trim()
      .toUpperCase())
    .find(Boolean) || ''
  // NAPAS allows at most 25 characters for the transfer purpose.
  const labelLimit = 25 - prefix.length - period.length - 2
  return [prefix, label.slice(0, labelLimit).trimEnd(), period].filter(Boolean).join(' ')
}

function encodeVietQr({ bankId, number }, amountText, purpose) {
  const account = field('00', bankId) + field('01', number)
  const recipient = field('00', 'A000000727') + field('01', account) + field('02', 'QRIBFTTA')
  const payload = field('00', '01') + field('01', amountText ? '12' : '11') + field('38', recipient)
    + field('53', '704') + (amountText ? field('54', amountText) : '') + field('58', 'VN')
    + (purpose ? field('62', field('08', purpose)) : '') + '6304'
  return payload + checksum(payload)
}

export function createVietQr(account, amount, purpose) {
  const amountText = String(amount)
  if (!/^[1-9][0-9]{0,12}$/.test(amountText)) return null
  return encodeVietQr(account, amountText, purpose)
}

export function createAccountVietQr(account) {
  return encodeVietQr(account)
}
