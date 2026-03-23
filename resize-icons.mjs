import { Jimp } from 'jimp';
import path from 'path';

const MASTER_LOGO = 'C:/Users/USER/.gemini/antigravity/brain/2d335dfc-8a4c-4669-b29d-aa2ecb06c872/kb_pwa_logo_1774166747642.png';
const PUBLIC_DIR = 'g:/BongoDemy/Initiative/POS for Riaz Bhai/GitHub/M-S-Kashem-Brothers-main/M-S-Kashem-Brothers-main/public';

async function resize() {
  const image = await Jimp.read(MASTER_LOGO);
  
  // 192x192
  await image.clone().resize({ w: 192, h: 192 }).write(path.join(PUBLIC_DIR, 'pwa-192x192.png'));
  console.log('Generated pwa-192x192.png');
  
  // 512x512
  await image.clone().resize({ w: 512, h: 512 }).write(path.join(PUBLIC_DIR, 'pwa-512x512.png'));
  console.log('Generated pwa-512x512.png');
  
  // 180x180 (Apple Touch Icon)
  await image.clone().resize({ w: 180, h: 180 }).write(path.join(PUBLIC_DIR, 'apple-touch-icon.png'));
  console.log('Generated apple-touch-icon.png');

  // 32x32 (Favicon)
  await image.clone().resize({ w: 32, h: 32 }).write(path.join(PUBLIC_DIR, 'favicon.png'));
  console.log('Generated favicon.png');
}

resize().catch(err => {
  console.error(err);
  process.exit(1);
});
