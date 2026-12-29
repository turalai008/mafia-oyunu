// Oyunun şifrəli surəti. Pulsuz serverin diski yoxdur, ona görə surət aparıcının brauzerində saxlanır:
// server yenidən başlayanda onu geri alır. Açar yalnız serverdədir, aparıcı surəti nə oxuya, nə də dəyişə bilər.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { Room } from './room.js';

const FORMAT = 1, MAX_AGE = 6 * 3_600_000;
const SKIP = new Set(['images', 'random', 'version', 'lost', 'restored', 'claims', 'emptyAt', 'sentVersion', 'sentChat', 'savedVersion', 'savedSeq', 'savedAt']); // şəkilləri telefonlar özləri yenidən göndərir
export const keyOf = (secret) => (secret ? createHash('sha256').update(secret).digest() : null);

export function seal(room, key, at = Date.now()) {
  const data = Object.fromEntries(Object.entries(room).filter(([k]) => !SKIP.has(k)));
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(gzipSync(JSON.stringify({ format: FORMAT, at, data }))), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}

// Yad, dəyişdirilmiş və ya köhnə surətdən null qayıdır.
export function unseal(text, key, now = Date.now()) {
  try {
    const raw = Buffer.from(text, 'base64'), d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(raw.subarray(12, 28));
    const { format, at, data } = JSON.parse(gunzipSync(Buffer.concat([d.update(raw.subarray(28)), d.final()]), { maxOutputLength: 4_000_000 }));
    if (format !== FORMAT || now - at > MAX_AGE) return null;
    const room = new Room(data.code);
    room.restore(data, now);
    return room;
  } catch { return null; }
}
