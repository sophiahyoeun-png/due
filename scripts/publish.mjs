// Puts "Due" online at https://due-app-f82f6.web.app
// Run it by double-clicking publish.bat (Windows). Safe to run again after any change.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const PROJECT = 'due-app-f82f6';
const ADDRESS = `https://${PROJECT}.web.app`;
const OWN_DOMAIN = 'https://duuue.com'; // works after the domain is bought and connected in Firebase Hosting

function say(msg) { console.log(`\n=== ${msg}\n`); }
function run(cmd, { quiet = false } = {}) {
  const r = spawnSync(cmd, { shell: true, stdio: quiet ? 'pipe' : 'inherit', encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout || '') + (r.stderr || '') };
}
function stop(msg) {
  console.log(`\n*** STOPPED: ${msg}\n`);
  process.exit(1);
}

say('Step 1 of 5: installing parts (first time takes a few minutes)');
if (!existsSync('node_modules/.bin') || !existsSync('node_modules/firebase-tools')) {
  if (!run('npm install').ok) stop('npm install failed. Check the internet connection and try again.');
} else {
  console.log('Already installed.');
}

say('Step 2 of 5: signing in to Google (a browser window may open)');
if (!run('npx firebase login').ok) stop('Google sign-in did not finish. Run publish.bat again.');

say('Step 3 of 5: checking the Firebase web app');
const list = run(`npx firebase apps:list WEB --project ${PROJECT} --json`, { quiet: true });
let apps = [];
try { apps = JSON.parse(list.out.slice(list.out.indexOf('{'))).result || []; } catch { /* handled below */ }
if (!list.ok) stop(`Could not open the project "${PROJECT}". Are you signed in with the Google account that owns it?\n${list.out}`);
if (apps.length === 0) {
  console.log('No web app yet, making one…');
  if (!run(`npx firebase apps:create WEB "Due web" --project ${PROJECT}`).ok) stop('Could not create the web app.');
} else {
  console.log(`Found: ${apps[0].displayName || apps[0].appId}`);
}

say('Step 4 of 5: building the website');
if (!run('npm run build').ok) stop('The build failed. Copy the red text above and send it to Claude.');

say('Step 5 of 5: putting it online (website + security rules)');
if (!run(`npx firebase deploy --only hosting,firestore --project ${PROJECT}`).ok) {
  stop('Upload failed. If it mentions Firestore, create the Firestore database in the Firebase console first.');
}

say(`DONE. Your website: ${OWN_DOMAIN}  (also ${ADDRESS})`);
console.log('Send this address to your friends. On iPhone: open it in Safari > Share > Add to Home Screen.');
run(process.platform === 'win32' ? `start "" "${ADDRESS}"` : `open "${ADDRESS}" || xdg-open "${ADDRESS}"`, { quiet: true });
