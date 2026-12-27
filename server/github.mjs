import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const execute = promisify(execFile);

export function githubRepository(value) {
 const name = String(value || '').trim().replace(/^(?:https?:\/\/github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)/i, '').replace(/\/$/, '').replace(/\.git$/i, '');
 if (!/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/i.test(name) || /\/\.{1,2}$/.test(name)) {
  throw Error('Enter a GitHub repository as owner/repo or a github.com repository URL');
 }
 return name;
}

export async function githubItems(repository) {
 const read = async kind => {
  const {stdout} = await execute('gh', [kind, 'list', '--repo', 'github.com/' + repository, '--limit', '20', '--json', 'number,title,body,url'], {
   timeout: 15000, maxBuffer: 2_000_000, windowsHide: true,
   env: {...process.env, GH_PROMPT_DISABLED: '1'}
  });
  return JSON.parse(stdout).map(({number,title,body,url}) => ({number,title,body:body.slice(0,6000),url,kind}));
 };
 const [pulls, issues] = await Promise.allSettled([read('pr'), read('issue')]);
 if (pulls.status==='rejected'&&issues.status==='rejected') throw Error('GitHub could not load this repository. Check repository access and sign in with gh auth login.');
 return {
  items:[...(pulls.value || []), ...(issues.value || [])],
  partial:pulls.status==='rejected'?'Pull requests':issues.status==='rejected'?'Issues':null
 };
}
