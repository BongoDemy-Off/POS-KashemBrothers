import { translations } from './src/translations.ts';

const bnKeys = Object.keys(translations.bn);
const enKeys = Object.keys(translations.en);

function findDuplicates(keys) {
  const counts = {};
  keys.forEach(k => counts[k] = (counts[k] || 0) + 1);
  return Object.keys(counts).filter(k => counts[k] > 1);
}

console.log('BN Duplicates:', findDuplicates(bnKeys));
console.log('EN Duplicates:', findDuplicates(enKeys));
