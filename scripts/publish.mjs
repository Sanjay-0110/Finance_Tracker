// Puts the finished build in dist/ on the gh-pages branch, which GitHub Pages serves.
// It builds the commit directly, so your current branch and files are never touched.
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const index = resolve('node_modules/.publish-index');
// Reuse the address on main's first commit (GitHub's private one), so a personal email is never published.
const git = (args, env = {}) => execFileSync('git', args, { encoding: 'utf8', env: { ...process.env, ...env } }).trim();

if (!existsSync('dist/index.html')) throw new Error('Run "npm run build" first.');
writeFileSync('dist/.nojekyll', '');
rmSync(index, { force: true });

const root = git(['rev-list', '--max-parents=0', 'HEAD']).split('\n')[0];
const [name, email] = git(['log', '-1', '--format=%an%n%ae', root]).split('\n');
if (!email.endsWith('@users.noreply.github.com')) throw new Error('No private GitHub address found, so nothing was published.');

const tree = { GIT_INDEX_FILE: index, GIT_DIR: resolve('.git'), GIT_WORK_TREE: resolve('dist') };
git(['add', '--all', '--force', '.'], tree);
const id = git(['write-tree'], tree);
rmSync(index, { force: true });

const old = git(['ls-remote', '--heads', 'origin', 'gh-pages']).split('\t')[0];
if (old) git(['fetch', '--quiet', 'origin', 'gh-pages']);
const who = { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email };
const commit = git(['commit-tree', id, ...(old ? ['-p', old] : []), '-m', 'Publish app'], who);
git(['push', 'origin', `${commit}:refs/heads/gh-pages`]);
console.log(`Published ${commit.slice(0, 7)} to gh-pages.`);
