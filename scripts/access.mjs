import { randomBytes } from 'node:crypto';
import { groupPattern, issueInvitation, participantPattern, roundPattern, tokenHash } from '../src/access.js';

const [action, ...args] = process.argv.slice(2);
try {
  if (action === 'invite-secret') {
    console.log(randomBytes(32).toString('hex'));
  } else if (action === 'export-token') {
    const token = 'ibm_export_' + randomBytes(32).toString('hex');
    console.log('下载令牌  ' + token);
    console.log('配置哈希  ' + await tokenHash(token));
  } else if (action === 'invite') {
    const [site, inputPid, arm, session, days = '30'] = args;
    const base = new URL(site);
    const pid = inputPid?.toUpperCase();
    const secret = process.env.IBM_INVITE_SECRET;
    if (!secret || !pid || !participantPattern.test(pid) || !groupPattern.test(arm) || !roundPattern.test(session) ||
        !/^[1-9]\d{0,2}$/.test(days)) throw new Error('请检查邀请密钥、被试编号、组别、轮次和有效天数。');
    const url = new URL(arm === 'ibm' ? '/experiment/' : '/control/', base);
    const expires = Date.now() + Number(days) * 86400000;
    const invitation = await issueInvitation({ pid, arm, session, expires }, secret);
    url.search = new URLSearchParams({ pid, session, invite: invitation }).toString();
    console.log(url.href);
  } else {
    throw new Error('用法  node scripts/access.mjs <invite-secret|export-token|invite>');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
