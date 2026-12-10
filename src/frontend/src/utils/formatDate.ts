/** Định dạng ngày theo kiểu Việt Nam (dd/MM/yyyy); giá trị thiếu hoặc không phải ngày hiển thị "—". */
export function formatDate(value: string | Date): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/** Định dạng ngày và giờ theo kiểu Việt Nam (HH:mm dd/MM/yyyy); giá trị thiếu hiển thị "—". */
export function formatDateTime(value: string | Date): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  const time = date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${formatDate(date)} ${time}`;
}
