// Live preview in your terminal (uses your real SoSoValue key, posts nothing).
//   cp .env.example .env  -> fill SOSOVALUE_API_KEY  ->  npm run preview
import { buildBrief } from '../lib/brief.js';
const { text, failures } = await buildBrief();
console.log(text);
if (failures.length) console.log('\n[source errors]\n' + failures.join('\n'));
