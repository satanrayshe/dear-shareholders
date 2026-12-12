// Drafts a letter for one account and prints it with timings. Run under `netlify dev:exec`
// so the AI Gateway variables are present: netlify dev:exec node scripts/draft.ts <login>
import { fetchYear } from "../src/github.ts";
import { computeStats } from "../src/stats.ts";
import { draftLetter, gatewayAvailable } from "../src/letter.ts";

const login = process.argv[2];
console.log("gateway configured:", gatewayAvailable());
const stats = computeStats(await fetchYear(login, process.env.GITHUB_TOKEN));
const started = Date.now();
const draft = await draftLetter(stats);
console.log("writer:", draft.writer, "ms:", Date.now() - started);
console.log(JSON.stringify(draft.letter, null, 2));
