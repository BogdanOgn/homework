import { randomUUID } from 'crypto';

export function changeFileName(mimetype: string): string {
  const extension = mimetype === 'image/jpeg' ? '.jpg' : '.png';
  return `${randomUUID()}${extension}`;
}
